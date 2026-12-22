import os
import json
import uuid
import logging
import threading
from datetime import datetime, timezone
from urllib.parse import quote_plus
import pymongo
from pymongo.errors import PyMongoError

logger = logging.getLogger(__name__)

# MongoDB Atlas credentials from D:\Json dump and field validation\connect.py
MONGO_USERNAME = os.environ.get("MONGO_USERNAME", "strdjrbservices_db_user")
MONGO_PASSWORD = os.environ.get("MONGO_PASSWORD", "Strdjrbservices@41$")
MONGO_CLUSTER = os.environ.get("MONGO_CLUSTER", "cluster0.qb6aw8z.mongodb.net")
MONGO_DB_NAME = os.environ.get("MONGO_DB_NAME", "Instruction")

MONGO_URI = os.environ.get(
    "MONGO_URI",
    f"mongodb+srv://{MONGO_USERNAME}:{quote_plus(MONGO_PASSWORD)}@{MONGO_CLUSTER}/"
)

_mongo_client = None

def get_mongo_client():
    """
    Returns a singleton MongoClient with robust connection and timeout settings.
    """
    global _mongo_client
    if _mongo_client is None:
        try:
            _mongo_client = pymongo.MongoClient(
                MONGO_URI,
                serverSelectionTimeoutMS=20000,
                connectTimeoutMS=20000,
                socketTimeoutMS=120000,
                retryWrites=True,
                connect=False,
                maxPoolSize=20,
            )
        except Exception as e:
            logger.error(f"Failed to create MongoClient: {e}")
            raise
    return _mongo_client

def get_mongo_db():
    """
    Returns the target database (defaults to 'Instruction').
    """
    client = get_mongo_client()
    return client[MONGO_DB_NAME]

def get_reports_collection():
    return get_mongo_db()["appraisal_reports"]

def get_report_photos_collection():
    return get_mongo_db()["appraisal_photos"]

def get_report_files_collection():
    return get_mongo_db()["appraisal_report_files"]


def mongo_save_report_file(report_id, file_kind, file_bytes, file_name=None, content_type=None, is_new=False):
    """
    Stores an uploaded XML or PDF file in MongoDB ('appraisal_report_files'),
    chunking into <= 8MB pieces so the 16MB BSON limit is never exceeded.
    """
    if not file_bytes:
        return False
    rid = str(report_id)
    kind = str(file_kind).lower().strip()
    col = get_report_files_collection()
    if not is_new:
        col.delete_many({"report_id": rid, "file_kind": kind})

    chunk_size = 8 * 1024 * 1024  # 8 MB per chunk
    total_size = len(file_bytes)
    num_chunks = max(1, (total_size + chunk_size - 1) // chunk_size)
    now = datetime.now(timezone.utc)
    docs = []
    for idx in range(num_chunks):
        chunk = file_bytes[idx * chunk_size:(idx + 1) * chunk_size]
        docs.append({
            "_id": f"{rid}:{kind}:{idx}",
            "report_id": rid,
            "file_kind": kind,
            "chunk_idx": idx,
            "total_chunks": num_chunks,
            "file_name": file_name,
            "content_type": content_type,
            "size": total_size,
            "data": chunk,
            "created_at": now,
        })
    col.insert_many(docs, ordered=False)
    return True


def mongo_get_report_file(report_id, file_kind):
    """
    Retrieves and reassembles a stored XML or PDF file from MongoDB.
    Returns dict {file_bytes, file_name, content_type} or None.
    """
    rid = str(report_id)
    kind = str(file_kind).lower().strip()
    col = get_report_files_collection()
    chunks = list(col.find({"report_id": rid, "file_kind": kind}).sort("chunk_idx", pymongo.ASCENDING))
    if not chunks:
        return None
    file_bytes = b"".join(bytes(c.get("data", b"")) for c in chunks)
    first = chunks[0]
    default_ct = {
        "xml": "application/xml",
        "pdf": "application/pdf",
        "html": "text/html",
        "engagement_letter": "application/pdf",
    }.get(kind, "application/octet-stream")
    return {
        "file_bytes": file_bytes,
        "file_name": first.get("file_name") or (f"report.{kind}"),
        "content_type": first.get("content_type") or default_ct,
    }

_reports_indexes_ensured = False

def ensure_reports_indexes(col=None):
    global _reports_indexes_ensured
    if not _reports_indexes_ensured:
        try:
            if col is None:
                col = get_reports_collection()
            col.create_index([("created_at", pymongo.DESCENDING)], background=True)
            col.create_index([("id", pymongo.ASCENDING)], background=True)
            _reports_indexes_ensured = True
            logger.info("Successfully ensured indexes on appraisal_reports (created_at: -1, id: 1)")
        except Exception as e:
            logger.warning(f"Could not ensure index on appraisal_reports: {e}")

def get_messages_collection():
    return get_mongo_db()["contact_messages"]

def get_users_collection():
    return get_mongo_db()["users"]


# ---------------------------------------------------------
# Appraisal Reports Operations
# ---------------------------------------------------------

def _estimate_blob_chars(val):
    if isinstance(val, str):
        return len(val)
    if isinstance(val, list):
        return sum(_estimate_blob_chars(x) for x in val)
    if isinstance(val, dict):
        return sum(_estimate_blob_chars(v) for v in val.values())
    return 0


def mongo_save_report(
    report_data,
    user_name=None,
    file_name=None,
    validation_log=None,
    status="Completed",
    report_id=None,
    clean_json=None,
    raw_text=None,
    extraction_source=None,
    form_type=None,
    has_xml_file=False,
    has_pdf_file=False,
    xml_file_name=None,
    pdf_file_name=None,
    html_data=None,
    engagement_letter_data=None,
    has_html_file=False,
    has_engagement_letter_file=False,
    html_file_name=None,
    engagement_letter_file_name=None,
    is_new=False,
):
    """
    Saves an appraisal report document into MongoDB (including clean JSON, raw/OCR text,
    validation logs, and extracted photos/exhibits). Heavy photo/exhibit blobs are
    offloaded to 'appraisal_photos' without full-payload JSON serialization or deepcopy.
    """
    if not report_id:
        rid = str(uuid.uuid4())
        is_new = True
    else:
        rid = str(report_id)
    now = datetime.now(timezone.utc)

    # Build lightweight photos/OCR summary for fast querying
    photos_list = []
    if isinstance(report_data, dict):
        photos_list = report_data.get("EXTRACTED_PHOTOS") or report_data.get("extracted_photos") or []
    photos_summary = {
        "count": len(photos_list) if isinstance(photos_list, list) else 0,
        "categories": sorted({
            str(p.get("category") or p.get("label") or "Uncategorized")
            for p in photos_list if isinstance(p, dict)
        }) if isinstance(photos_list, list) else [],
    }

    doc = {
        "_id": rid,
        "id": rid,
        "user_name": user_name,
        "file_name": file_name,
        "form_type": form_type or (report_data.get("form_type") or report_data.get("Form Type") if isinstance(report_data, dict) else None),
        "extraction_source": extraction_source,
        "report_data": report_data,
        "clean_json": clean_json,
        "raw_text": raw_text,
        "validation_log": validation_log,
        "photos_summary": photos_summary,
        "photos_offloaded": False,
        "has_xml_file": bool(has_xml_file),
        "has_pdf_file": bool(has_pdf_file),
        "xml_file_name": xml_file_name,
        "pdf_file_name": pdf_file_name,
        "html_data": html_data,
        "engagement_letter_data": engagement_letter_data,
        "has_html_file": bool(has_html_file),
        "has_engagement_letter_file": bool(has_engagement_letter_file),
        "html_file_name": html_file_name,
        "engagement_letter_file_name": engagement_letter_file_name,
        "status": status or "Completed",
        "created_at": now,
        "updated_at": now,
    }

    photos_col = get_report_photos_collection()
    if not is_new:
        photos_col.delete_many({"report_id": rid})

    # Fast size check on heavy photo/map fields only (avoids serializing 30MB+ via json.dumps)
    offloaded_items = []
    if isinstance(report_data, dict):
        heavy_keys = ("EXTRACTED_PHOTOS", "extracted_photos", "MAP_EXHIBITS_ANALYSIS", "map_exhibits_analysis")
        heavy_chars = sum(_estimate_blob_chars(report_data[k]) for k in heavy_keys if k in report_data)
        if heavy_chars > 2 * 1024 * 1024:
            slim_report = dict(report_data)

            for p_key in ("EXTRACTED_PHOTOS", "extracted_photos"):
                val = slim_report.pop(p_key, None)
                if isinstance(val, list) and val:
                    for idx, item in enumerate(val):
                        offloaded_items.append({
                            "_id": f"{rid}:{p_key}:{idx}",
                            "report_id": rid,
                            "key": p_key,
                            "idx": idx,
                            "data": item,
                        })

            for m_key in ("MAP_EXHIBITS_ANALYSIS", "map_exhibits_analysis"):
                val = slim_report.pop(m_key, None)
                if val is not None:
                    offloaded_items.append({
                        "_id": f"{rid}:{m_key}:0",
                        "report_id": rid,
                        "key": m_key,
                        "idx": 0,
                        "data": val,
                    })

            if offloaded_items:
                doc["report_data"] = slim_report
                doc["photos_offloaded"] = True

    col = get_reports_collection()
    if offloaded_items:
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_photos = pool.submit(photos_col.insert_many, offloaded_items, ordered=False)
            f_doc = pool.submit(
                col.insert_one if is_new else (lambda d: col.replace_one({"_id": rid}, d, upsert=True)),
                doc,
            )
            f_photos.result()
            f_doc.result()
    else:
        if is_new:
            col.insert_one(doc)
        else:
            col.replace_one({"_id": rid}, doc, upsert=True)
    return doc


def mongo_get_reports(limit=100, raise_on_error=False):
    """
    Retrieves summary report list for the history / reports table.
    Matches AppraisalReportListSerializer fields:
    ['id', 'user_name', 'file_name', 'report_data', 'created_at', 'status']
    """
    col = get_reports_collection()
    ensure_reports_indexes(col)
    projection = {
        "_id": 1,
        "id": 1,
        "user_name": 1,
        "file_name": 1,
        "status": 1,
        "created_at": 1,
        "report_data.totalTimeTaken": 1,
    }
    
    try:
        cursor = col.find({}, projection).sort("created_at", -1).allow_disk_use(True).limit(limit)
        results = []
        for doc in cursor:
            created_at_val = doc.get("created_at")
            if isinstance(created_at_val, datetime):
                created_at_str = created_at_val.isoformat()
            else:
                created_at_str = str(created_at_val) if created_at_val else None

            rep_data = doc.get("report_data") or {}
            total_time = "N/A"
            if isinstance(rep_data, str):
                try:
                    rep_data = json.loads(rep_data)
                except (ValueError, TypeError):
                    rep_data = {}
            if isinstance(rep_data, dict):
                total_time = rep_data.get("totalTimeTaken") or "N/A"

            results.append({
                "id": str(doc.get("id") or doc.get("_id")),
                "user_name": doc.get("user_name"),
                "file_name": doc.get("file_name"),
                "status": doc.get("status", "Completed"),
                "created_at": created_at_str,
                "report_data": {
                    "totalTimeTaken": total_time
                }
            })
        return results
    except Exception as e:
        logger.error(f"Error fetching reports from MongoDB: {e}")
        if raise_on_error:
            raise
        return []


def mongo_get_report_by_id(report_id):
    """
    Retrieves the full report by ID (matching _id or id).
    """
    col = get_reports_collection()
    rid = str(report_id)
    doc = col.find_one({"$or": [{"_id": rid}, {"id": rid}]})
    if not doc:
        return None

    created_at_val = doc.get("created_at")
    if isinstance(created_at_val, datetime):
        created_at_str = created_at_val.isoformat()
    else:
        created_at_str = str(created_at_val) if created_at_val else None

    report_data = doc.get("report_data", {})
    if doc.get("photos_offloaded") and isinstance(report_data, dict):
        try:
            photos_col = get_report_photos_collection()
            offloaded = list(photos_col.find({"report_id": rid}).sort("idx", pymongo.ASCENDING))
            grouped = {}
            for item in offloaded:
                k = item.get("key")
                if k in ("EXTRACTED_PHOTOS", "extracted_photos"):
                    grouped.setdefault(k, []).append(item.get("data"))
                elif k:
                    grouped[k] = item.get("data")
            report_data = {**report_data, **grouped}
        except Exception as re_err:
            logger.warning(f"Failed to rehydrate offloaded photos for {rid}: {re_err}")

    return {
        "id": str(doc.get("id") or doc.get("_id")),
        "user_name": doc.get("user_name"),
        "file_name": doc.get("file_name"),
        "form_type": doc.get("form_type"),
        "extraction_source": doc.get("extraction_source"),
        "report_data": report_data,
        "clean_json": doc.get("clean_json"),
        "raw_text": doc.get("raw_text"),
        "photos_summary": doc.get("photos_summary"),
        "validation_log": doc.get("validation_log"),
        "has_xml_file": bool(doc.get("has_xml_file")),
        "has_pdf_file": bool(doc.get("has_pdf_file")),
        "xml_file_name": doc.get("xml_file_name"),
        "pdf_file_name": doc.get("pdf_file_name"),
        "html_data": doc.get("html_data"),
        "engagement_letter_data": doc.get("engagement_letter_data"),
        "has_html_file": bool(doc.get("has_html_file")),
        "has_engagement_letter_file": bool(doc.get("has_engagement_letter_file")),
        "html_file_name": doc.get("html_file_name"),
        "engagement_letter_file_name": doc.get("engagement_letter_file_name"),
        "created_at": created_at_str,
        "status": doc.get("status", "Completed")
    }


def mongo_delete_report(report_id):
    """
    Deletes report by ID (and any offloaded photos/files). Returns True if deleted, False otherwise.
    """
    col = get_reports_collection()
    rid = str(report_id)
    res = col.delete_one({"$or": [{"_id": rid}, {"id": rid}]})
    try:
        get_report_photos_collection().delete_many({"report_id": rid})
        get_report_files_collection().delete_many({"report_id": rid})
    except Exception:
        pass
    return res.deleted_count > 0


def mongo_update_report(report_id, update_fields):
    """
    Updates status, report_data, and/or validation_log of an existing report.
    """
    col = get_reports_collection()
    rid = str(report_id)
    clean_updates = {}
    for k in ["status", "report_data", "validation_log"]:
        if k in update_fields:
            clean_updates[k] = update_fields[k]
    
    clean_updates["updated_at"] = datetime.now(timezone.utc)
    res = col.update_one({"$or": [{"_id": rid}, {"id": rid}]}, {"$set": clean_updates})
    return res.matched_count > 0


# ---------------------------------------------------------
# Contact Message Operations
# ---------------------------------------------------------

def mongo_save_contact_message(name, email, subject, message, send_copy=False):
    """
    Saves a contact message document into MongoDB.
    """
    mid = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    doc = {
        "_id": mid,
        "id": mid,
        "name": name,
        "email": email,
        "subject": subject,
        "message": message,
        "send_copy": bool(send_copy),
        "created_at": now
    }
    col = get_messages_collection()
    col.insert_one(doc)
    return doc


# ---------------------------------------------------------
# Users & Auth Operations
# ---------------------------------------------------------

def mongo_save_user(username, password_hash, email="", is_active=True, is_staff=False, is_superuser=False):
    """
    Saves or updates a user document in MongoDB.
    """
    col = get_users_collection()
    now = datetime.now(timezone.utc)
    update_data = {
        "username": username,
        "password": password_hash,
        "email": email or "",
        "is_active": is_active,
        "is_staff": is_staff,
        "is_superuser": is_superuser,
        "updated_at": now,
    }
    col.update_one(
        {"username": username},
        {"$set": update_data, "$setOnInsert": {"created_at": now}},
        upsert=True
    )
    return update_data


def mongo_get_user(username):
    """
    Retrieves user document by username from MongoDB.
    """
    col = get_users_collection()
    return col.find_one({"username": username})


def mongo_get_all_users():
    """
    Retrieves all user documents from MongoDB.
    """
    col = get_users_collection()
    return list(col.find({}))


def mongo_delete_user(username):
    """
    Deletes a user document by username from MongoDB.
    """
    col = get_users_collection()
    res = col.delete_one({"username": username})
    return res.deleted_count > 0


_LAST_USERS_SYNC = 0.0
_SYNC_USERS_LOCK = threading.Lock()


def sync_users_from_mongo_to_django(min_interval_sec=0.0):
    """
    Restores / synchronizes all users from MongoDB into local Django SQLite user table,
    and removes stale SQLite-only users that do not exist in MongoDB.
    Ensures default admin user 'strdjrbservices' exists.
    """
    global _LAST_USERS_SYNC
    import time
    with _SYNC_USERS_LOCK:
        now_ts = time.time()
        if min_interval_sec > 0 and (now_ts - _LAST_USERS_SYNC) < min_interval_sec:
            return 0
        _LAST_USERS_SYNC = now_ts

        try:
            from django.contrib.auth import get_user_model
            from django.contrib.auth.hashers import make_password
            User = get_user_model()
            
            # 1. Ensure default admin user is seeded into Mongo if not present
            default_admin_name = os.environ.get("ADMIN_USERNAME", "strdjrbservices")
            default_admin_pass = os.environ.get("ADMIN_PASSWORD", "Admin")
            default_admin_email = os.environ.get("ADMIN_EMAIL", "strdjrbservices@gmail.com")

            existing_admin = mongo_get_user(default_admin_name)
            if not existing_admin:
                logger.info(f"Seeding default admin '{default_admin_name}' into MongoDB...")
                mongo_save_user(
                    username=default_admin_name,
                    password_hash=make_password(default_admin_pass),
                    email=default_admin_email,
                    is_active=True,
                    is_staff=True,
                    is_superuser=True
                )

            # 2. Sync all Mongo users into local Django SQLite (only save changed/new rows)
            mongo_users = mongo_get_all_users()
            logger.info(f"Found {len(mongo_users)} user(s) in MongoDB to sync.")
            existing_users = User.objects.in_bulk(field_name="username")
            mongo_usernames = set()

            for m_user in mongo_users:
                try:
                    uname = m_user.get("username")
                    if not uname:
                        continue
                    mongo_usernames.add(uname)

                    pwd_hash = m_user.get("password") or ""
                    email = m_user.get("email") or ""
                    is_active = bool(m_user.get("is_active", True))
                    is_staff = bool(m_user.get("is_staff", False))
                    is_superuser = bool(m_user.get("is_superuser", False))

                    if pwd_hash and not pwd_hash.startswith("pbkdf2_") and not pwd_hash.startswith("argon2"):
                        pwd_hash = make_password(pwd_hash)

                    u = existing_users.get(uname)
                    if u is None:
                        u = User(username=uname)
                        u._skip_mongo_sync = True
                        u.email = email
                        if pwd_hash:
                            u.password = pwd_hash
                        else:
                            u.set_unusable_password()
                        u.is_active = is_active
                        u.is_staff = is_staff
                        u.is_superuser = is_superuser
                        u.save()
                        logger.info(f"Synchronized new user '{uname}' (active={is_active})")
                    else:
                        target_pwd = pwd_hash or u.password
                        changed = (
                            (u.email or "") != email
                            or (target_pwd and u.password != target_pwd)
                            or u.is_active != is_active
                            or u.is_staff != is_staff
                            or u.is_superuser != is_superuser
                        )
                        if changed:
                            u._skip_mongo_sync = True
                            u.email = email
                            if target_pwd:
                                u.password = target_pwd
                            elif not u.password:
                                u.set_unusable_password()
                            u.is_active = is_active
                            u.is_staff = is_staff
                            u.is_superuser = is_superuser
                            u.save()
                            logger.info(f"Updated synchronized user '{uname}' (active={is_active})")
                except Exception as u_err:
                    logger.warning(f"Skipping user sync error for {m_user.get('username')}: {u_err}")

            # 3. Prune stale local SQLite users that do not exist in MongoDB
            if mongo_usernames:
                stale_qs = User.objects.exclude(username__in=mongo_usernames)
                stale_count = stale_qs.count()
                if stale_count:
                    stale_names = list(stale_qs.values_list("username", flat=True))
                    stale_qs.delete()
                    logger.info(f"Pruned {stale_count} stale local user(s) not in MongoDB: {stale_names}")

        except Exception as e:
            logger.error(f"Error during sync_users_from_mongo_to_django: {e}")


def sync_all_from_mongo_to_django(min_interval_sec=10.0):
    """
    Synchronizes users, appraisal reports, and contact messages from MongoDB into local SQLite.
    """
    sync_users_from_mongo_to_django(min_interval_sec=min_interval_sec)
    sync_reports_from_mongo_to_django(min_interval_sec=min_interval_sec)
    sync_messages_from_mongo_to_django(min_interval_sec=min_interval_sec)


# ---------------------------------------------------------
# Django Authentication Backend for MongoDB
# ---------------------------------------------------------

from django.contrib.auth.backends import ModelBackend
from django.contrib.auth.hashers import check_password, make_password

class MongoAuthBackend(ModelBackend):
    """
    Custom Django Authentication Backend that treats MongoDB Atlas 'users'
    as the single source of truth, syncing authenticated users into local SQLite,
    with fallback to local SQLite only if MongoDB is unreachable.
    """
    def authenticate(self, request, username=None, password=None, **kwargs):
        if not username or not password:
            return None

        from django.contrib.auth import get_user_model
        User = get_user_model()

        # 1. Primary: Check MongoDB Atlas directly
        try:
            m_user = mongo_get_user(username)
            if not m_user:
                return None

            stored_pwd = m_user.get("password")
            if not stored_pwd:
                return None

            # Verify password
            is_valid = False
            if check_password(password, stored_pwd):
                is_valid = True
            elif stored_pwd == password:
                is_valid = True
                stored_pwd = make_password(password)
                mongo_save_user(
                    username=username,
                    password_hash=stored_pwd,
                    email=m_user.get("email", ""),
                    is_active=m_user.get("is_active", True),
                    is_staff=m_user.get("is_staff", False),
                    is_superuser=m_user.get("is_superuser", False)
                )

            if is_valid:
                # Sync into local SQLite cache
                u, _ = User.objects.get_or_create(username=username)
                u._skip_mongo_sync = True
                u.email = m_user.get("email", "")
                u.password = stored_pwd
                u.is_active = m_user.get("is_active", True)
                u.is_staff = m_user.get("is_staff", False)
                u.is_superuser = m_user.get("is_superuser", False)
                u.save()

                if u.is_active:
                    return u
                logger.warning(f"User '{username}' found in MongoDB but is marked inactive.")
                return None
            return None
        except Exception as e:
            logger.error(f"MongoAuthBackend authentication error (falling back to SQLite): {e}")

        # 2. Offline fallback: local Django SQLite authentication
        return super().authenticate(request, username=username, password=password, **kwargs)


# ---------------------------------------------------------
# Sync Appraisal Reports & Contact Messages from MongoDB -> Django Admin
# ---------------------------------------------------------

_LAST_REPORTS_SYNC = 0.0
_LAST_MESSAGES_SYNC = 0.0
_SYNC_REPORTS_LOCK = threading.Lock()
_SYNC_MESSAGES_LOCK = threading.Lock()


def _to_utc_dt(val):
    if not isinstance(val, datetime):
        return None
    if val.tzinfo is None:
        return val.replace(tzinfo=timezone.utc)
    return val.astimezone(timezone.utc)


def sync_reports_from_mongo_to_django(limit=200, min_interval_sec=0.0):
    """
    Incrementally syncs new or updated appraisal_reports from MongoDB Atlas
    into Django's AppraisalReport table without re-downloading unchanged blobs.
    """
    global _LAST_REPORTS_SYNC
    import time
    with _SYNC_REPORTS_LOCK:
        now_ts = time.time()
        if min_interval_sec > 0 and (now_ts - _LAST_REPORTS_SYNC) < min_interval_sec:
            return 0
        _LAST_REPORTS_SYNC = now_ts

        synced = 0
        try:
            from .models import AppraisalReport
            col = get_reports_collection()
            ensure_reports_indexes(col)

            # 1. Fetch lightweight metadata only
            meta_cursor = (
                col.find({}, {"_id": 1, "id": 1, "updated_at": 1, "created_at": 1})
                .sort("created_at", pymongo.DESCENDING)
                .limit(limit)
            )
            candidates = []
            for m in meta_cursor:
                raw_id = str(m.get("id") or m.get("_id") or "")
                if not raw_id:
                    continue
                try:
                    rid = uuid.UUID(raw_id)
                except ValueError:
                    rid = uuid.uuid5(uuid.NAMESPACE_DNS, raw_id)
                candidates.append((raw_id, rid, _to_utc_dt(m.get("updated_at"))))

            if not candidates:
                return 0

            # 2. Diff against local SQLite in one query
            local_map = {
                row_id: _to_utc_dt(row_updated)
                for row_id, row_updated in AppraisalReport.objects.filter(
                    id__in=[c[1] for c in candidates]
                ).values_list("id", "updated_at")
            }

            raw_ids_to_fetch = []
            for raw_id, rid, mongo_upd in candidates:
                local_upd = local_map.get(rid)
                if rid not in local_map:
                    raw_ids_to_fetch.append(raw_id)
                elif mongo_upd is not None and (local_upd is None or mongo_upd > local_upd):
                    raw_ids_to_fetch.append(raw_id)

            if not raw_ids_to_fetch:
                return 0

            # 3. Fetch only new/updated full documents
            cursor = col.find(
                {"$or": [{"id": {"$in": raw_ids_to_fetch}}, {"_id": {"$in": raw_ids_to_fetch}}]},
                {"clean_json": 0, "raw_text": 0, "html_data": 0, "engagement_letter_data": 0},
            )
            for doc in cursor:
                raw_id = str(doc.get("id") or doc.get("_id") or "")
                if not raw_id:
                    continue
                try:
                    rid = uuid.UUID(raw_id)
                except ValueError:
                    rid = uuid.uuid5(uuid.NAMESPACE_DNS, raw_id)

                report_data = doc.get("report_data")
                if not isinstance(report_data, (dict, list)):
                    report_data = {}
                validation_log = doc.get("validation_log")
                user_name = doc.get("user_name")
                file_name = doc.get("file_name")
                status_val = doc.get("status") or "Completed"
                created_at = _to_utc_dt(doc.get("created_at"))
                updated_at = _to_utc_dt(doc.get("updated_at"))

                obj, created = AppraisalReport.objects.update_or_create(
                    id=rid,
                    defaults={
                        "user_name": user_name,
                        "file_name": file_name,
                        "report_data": report_data,
                        "validation_log": validation_log,
                        "status": status_val,
                    },
                )
                update_ts = {}
                if created and created_at is not None:
                    update_ts["created_at"] = created_at
                if updated_at is not None:
                    update_ts["updated_at"] = updated_at
                if update_ts:
                    AppraisalReport.objects.filter(id=rid).update(**update_ts)
                synced += 1
            logger.info(f"Synced {synced} new/updated appraisal report(s) from MongoDB into Django.")
        except Exception as e:
            logger.warning(f"sync_reports_from_mongo_to_django note: {e}")
        return synced


def sync_messages_from_mongo_to_django(limit=200, min_interval_sec=0.0):
    """
    Syncs new contact_messages from MongoDB Atlas into Django's ContactMessage table.
    """
    global _LAST_MESSAGES_SYNC
    import time
    with _SYNC_MESSAGES_LOCK:
        now_ts = time.time()
        if min_interval_sec > 0 and (now_ts - _LAST_MESSAGES_SYNC) < min_interval_sec:
            return 0
        _LAST_MESSAGES_SYNC = now_ts

        synced = 0
        try:
            from .models import ContactMessage
            col = get_messages_collection()
            cursor = col.find().sort("created_at", pymongo.DESCENDING).limit(limit)
            docs = list(cursor)
            if not docs:
                return 0

            existing_keys = set(
                ContactMessage.objects.values_list("name", "email", "subject", "message")
            )
            to_create = []
            for doc in docs:
                name = doc.get("name") or ""
                email = doc.get("email") or ""
                subject = doc.get("subject") or ""
                message = doc.get("message") or ""
                send_copy = bool(doc.get("send_copy", False))
                key = (name, email, subject, message)
                if key in existing_keys:
                    continue
                existing_keys.add(key)
                to_create.append(
                    ContactMessage(
                        name=name,
                        email=email,
                        subject=subject,
                        message=message,
                        send_copy=send_copy,
                    )
                )
            if to_create:
                ContactMessage.objects.bulk_create(to_create)
                synced = len(to_create)
        except Exception as e:
            logger.warning(f"sync_messages_from_mongo_to_django note: {e}")
        return synced
