# pyrefly: ignore [missing-import]
from django.apps import AppConfig


class ApiConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"  # pyrefly: ignore [inconsistent-override]
    name = "api"

    def ready(self):
        import os
        import sys
        import threading

        # Skip pre-warming and Mongo sync during management commands like migrate/makemigrations/check/test
        if any(cmd in sys.argv for cmd in ("makemigrations", "migrate", "collectstatic", "check", "shell", "test")):
            return
        if os.environ.get("RUN_MAIN") == "false":
            return

        def _warm_ocr():
            try:
                from .eo_extractor import get_rapidocr_reader
                get_rapidocr_reader()
            except Exception:
                pass

        def _sync_mongo():
            try:
                from .mongo_db import sync_all_from_mongo_to_django
                sync_all_from_mongo_to_django(min_interval_sec=10.0)
            except Exception:
                pass

        threading.Thread(target=_warm_ocr, name="ocr-prewarm", daemon=True).start()
        threading.Thread(target=_sync_mongo, name="mongo-startup-sync", daemon=True).start()
