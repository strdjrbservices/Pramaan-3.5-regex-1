import threading
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.models import User
from .models import UploadedFile, AppraisalReport, ContactMessage
from django.utils.safestring import mark_safe
from django.utils.html import escape


def _run_mongo_sync(sync_fn, has_cached_rows, *args, **kwargs):
    """
    Runs MongoDB sync in a background daemon thread when local cache already has rows,
    so Admin pages render immediately without waiting on remote network round-trips.
    """
    if has_cached_rows:
        threading.Thread(target=sync_fn, args=args, kwargs=kwargs, daemon=True).start()
    else:
        sync_fn(*args, **kwargs)


try:
    admin.site.unregister(User)
except admin.sites.NotRegistered:
    pass


@admin.register(User)
class MongoSyncedUserAdmin(BaseUserAdmin):
    """
    User admin that auto-syncs all users from MongoDB Atlas on changelist/query
    and mirrors deletions back to MongoDB.
    """
    def get_queryset(self, request):
        try:
            from .mongo_db import sync_users_from_mongo_to_django
            _run_mongo_sync(
                sync_users_from_mongo_to_django,
                User.objects.exists(),
                min_interval_sec=60.0,
            )
        except Exception:
            pass
        return super().get_queryset(request)

    def delete_model(self, request, obj):
        username = obj.username
        super().delete_model(request, obj)
        try:
            from .mongo_db import mongo_delete_user
            mongo_delete_user(username)
        except Exception:
            pass

    def delete_queryset(self, request, queryset):
        usernames = [obj.username for obj in queryset]
        super().delete_queryset(request, queryset)
        try:
            from .mongo_db import mongo_delete_user
            for uname in usernames:
                mongo_delete_user(uname)
        except Exception:
            pass

@admin.register(UploadedFile)
class UploadedFileAdmin(admin.ModelAdmin):
    """
    Admin view for UploadedFile model.
    """
    list_display = ('user', 'file', 'uploaded_at')  # pyrefly: ignore [bad-override-mutable-attribute]  # type: ignore
    list_filter = ('user', 'uploaded_at')
    search_fields = ('user__username', 'file')
    readonly_fields = ('uploaded_at',)

    def get_queryset(self, request):
        return super().get_queryset(request).select_related('user')


@admin.register(AppraisalReport)
class AppraisalReportAdmin(admin.ModelAdmin):
    """
    Admin interface for viewing Appraisal Reports (synced with MongoDB Atlas).
    """
    list_display = ('user_name', 'file_name', 'status', 'created_at')  # pyrefly: ignore [bad-override-mutable-attribute]  # type: ignore
    list_filter = ('status', 'created_at', 'user_name')
    list_per_page = 25
    show_full_result_count = False
    search_fields = (
        'user_name',
        'file_name',
        'report_data__Subject__Property Address',
        'report_data__Subject__Borrower',
        'report_data__Lender/Client'
    )
    readonly_fields = ('id', 'created_at', 'updated_at', 'pretty_report_data', 'pretty_validation_log')

    def get_queryset(self, request):
        try:
            from .mongo_db import sync_reports_from_mongo_to_django
            _run_mongo_sync(
                sync_reports_from_mongo_to_django,
                AppraisalReport.objects.exists(),
                limit=200,
                min_interval_sec=60.0,
            )
        except Exception:
            pass
        qs = super().get_queryset(request)
        url_name = getattr(getattr(request, 'resolver_match', None), 'url_name', '')
        if url_name == 'api_appraisalreport_changelist':
            return qs.defer('report_data', 'validation_log')
        return qs

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        try:
            from .mongo_db import mongo_save_report
            mongo_save_report(
                report_data=obj.report_data,
                user_name=obj.user_name,
                file_name=obj.file_name,
                validation_log=obj.validation_log,
                status=obj.status,
                report_id=str(obj.id),
            )
        except Exception:
            pass

    def delete_model(self, request, obj):
        rid = str(obj.id)
        super().delete_model(request, obj)
        try:
            from .mongo_db import mongo_delete_report
            mongo_delete_report(rid)
        except Exception:
            pass

    def delete_queryset(self, request, queryset):
        rids = [str(obj.id) for obj in queryset]
        super().delete_queryset(request, queryset)
        try:
            from .mongo_db import mongo_delete_report
            for rid in rids:
                mongo_delete_report(rid)
        except Exception:
            pass

    fieldsets = (
        (None, {
            'fields': ('id', 'user_name', 'file_name', 'created_at', 'updated_at')
        }),
        ('Report Data', {
            'fields': ('pretty_report_data',),
            'classes': ('collapse',),
        }),
        ('Validation Log', {
            'fields': ('pretty_validation_log',),
            'classes': ('collapse',),
        }),
    )

    def _json_to_table(self, data, depth=0):
        """
        Recursively converts a dictionary or list to a readable HTML table/list,
        truncating massive strings/base64 blobs so detail pages render fast.
        """
        if depth > 8:
            return escape(str(data)[:300] + ("..." if len(str(data)) > 300 else ""))
        if isinstance(data, dict):
            parts = ['<table class="table table-bordered table-sm" style="width: 100%; margin-bottom: 0;">']
            for key, value in data.items():
                parts.append('<tr>')
                parts.append(
                    f'<th style="vertical-align: top; text-align: left; padding: 4px 8px; background-color: #f8f9fa;">{escape(str(key))}</th>'
                )
                if isinstance(value, (dict, list)):
                    parts.append(f'<td style="padding: 0;">{self._json_to_table(value, depth + 1)}</td>')
                else:
                    parts.append(
                        f'<td style="padding: 4px 8px; white-space: pre-wrap; word-break: break-word;">{self._json_to_table(value, depth + 1)}</td>'
                    )
                parts.append('</tr>')
            parts.append('</table>')
            return ''.join(parts)
        elif isinstance(data, list):
            if not data:
                return "[]"
            limit = 50
            parts = ['<ul>']
            for item in data[:limit]:
                parts.append(f'<li>{self._json_to_table(item, depth + 1)}</li>')
            if len(data) > limit:
                parts.append(f'<li><em>... {len(data) - limit} more items omitted</em></li>')
            parts.append('</ul>')
            return ''.join(parts)
        else:
            if data is None:
                return ""
            s = str(data)
            if s.startswith("data:image/") or (len(s) > 1000 and " " not in s[:200]):
                return escape(f"[binary/base64 data, {len(s):,} chars]")
            if len(s) > 800:
                return escape(s[:800] + f"... ({len(s):,} chars total)")
            return escape(s)

    @admin.display(description='Report Data')
    def pretty_report_data(self, instance):
        """
        Formats the JSONField data into a readable HTML table.
        """
        table_html = self._json_to_table(instance.report_data)
        return mark_safe(f'<div style="max-height: 800px; overflow: auto;">{table_html}</div>')

    @admin.display(description='Validation Log')
    def pretty_validation_log(self, instance):
        """
        Formats the validation_log JSON data into a readable HTML table.
        """
        if not instance.validation_log:
            return "-"
        table_html = self._json_to_table(instance.validation_log)
        return mark_safe(f'<div style="max-height: 600px; overflow: auto;">{table_html}</div>')

@admin.register(ContactMessage)
class ContactMessageAdmin(admin.ModelAdmin):
    """
    Admin view for ContactMessage model (synced with MongoDB Atlas).
    """
    list_display = ('name', 'email', 'subject', 'created_at', 'send_copy')  # pyrefly: ignore [bad-override-mutable-attribute]  # type: ignore
    list_filter = ('created_at', 'send_copy')

    def get_queryset(self, request):
        try:
            from .mongo_db import sync_messages_from_mongo_to_django
            _run_mongo_sync(
                sync_messages_from_mongo_to_django,
                ContactMessage.objects.exists(),
                limit=200,
                min_interval_sec=60.0,
            )
        except Exception:
            pass
        return super().get_queryset(request)
    search_fields = ('name', 'email', 'subject', 'message')
    readonly_fields = ('created_at',)
