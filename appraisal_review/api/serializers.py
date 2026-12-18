import json
import logging
from rest_framework import serializers, status
from rest_framework.exceptions import APIException
from django.contrib.auth.models import User
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.contrib.auth.hashers import make_password
from .models import AppraisalReport, ContactMessage
from .mongo_db import mongo_get_user, mongo_save_user

logger = logging.getLogger(__name__)


class DatabaseUnavailableError(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "Database is temporarily unavailable. Please try again."
    default_code = "service_unavailable"

class AppraisalReportSerializer(serializers.ModelSerializer):
    """
    Serializer for the AppraisalReport model.
    """
    class Meta:
        model = AppraisalReport
        fields = ['id', 'user_name', 'file_name', 'report_data', 'validation_log', 'created_at', 'status']
        read_only_fields = ['id', 'created_at']

class AppraisalReportListSerializer(serializers.ModelSerializer):
    """
    Serializer for listing AppraisalReports with reduced data payload.
    """
    report_data = serializers.SerializerMethodField()

    class Meta:
        model = AppraisalReport
        fields = ['id', 'user_name', 'file_name', 'report_data', 'created_at', 'status']
        read_only_fields = ['id', 'created_at']

    def get_report_data(self, obj):
        rep_data = obj.report_data
        if isinstance(rep_data, str):
            try:
                rep_data = json.loads(rep_data)
            except (ValueError, TypeError):
                return {}
        if isinstance(rep_data, dict):
            return {'totalTimeTaken': rep_data.get('totalTimeTaken') or 'N/A'}
        return {}

class ContactMessageSerializer(serializers.ModelSerializer):
    """
    Serializer for ContactMessage model.
    """
    sendCopy = serializers.BooleanField(source='send_copy', required=False)

    class Meta:
        model = ContactMessage
        fields = ['id', 'name', 'email', 'subject', 'message', 'sendCopy', 'created_at']
        read_only_fields = ['id', 'created_at']

class RegisterSerializer(serializers.ModelSerializer):
    # Validate uniqueness against MongoDB directly so local SQLite cannot drift out of sync.
    username = serializers.CharField(max_length=150, validators=[UnicodeUsernameValidator()])

    class Meta:
        model = User
        fields = ('username', 'email', 'password')
        extra_kwargs = {'password': {'write_only': True}}

    def validate_username(self, value):
        try:
            existing = mongo_get_user(value)
        except Exception as exc:
            logger.error(f"MongoDB username lookup failed during registration: {exc}")
            raise DatabaseUnavailableError()
        if existing:
            raise serializers.ValidationError("A user with that username already exists.")
        return value

    def create(self, validated_data):
        username = validated_data['username']
        email = validated_data.get('email', '') or ''
        password_hash = make_password(validated_data['password'])

        try:
            mongo_save_user(
                username=username,
                password_hash=password_hash,
                email=email,
                is_active=True,
                is_staff=False,
                is_superuser=False,
            )
        except Exception as exc:
            logger.error(f"MongoDB user save failed during registration: {exc}")
            raise DatabaseUnavailableError()

        user, _ = User.objects.get_or_create(username=username)
        user._skip_mongo_sync = True
        user.email = email
        user.password = password_hash
        user.is_active = True
        user.is_staff = False
        user.is_superuser = False
        user.save()
        return user