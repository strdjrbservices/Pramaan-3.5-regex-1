# pyrefly: ignore [missing-import]
from django.apps import AppConfig


class ApiConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"  # pyrefly: ignore [inconsistent-override]
    name = "api"

    def ready(self):
        import os
        import sys
        import threading

        # Skip pre-warming during management commands like migrate/makemigrations/check
        if any(cmd in sys.argv for cmd in ("makemigrations", "migrate", "collectstatic", "check", "shell")):
            return
        if os.environ.get("RUN_MAIN") == "false":
            return

        def _warm_ocr():
            try:
                from .eo_extractor import get_rapidocr_reader
                get_rapidocr_reader()
            except Exception:
                pass

        threading.Thread(target=_warm_ocr, name="ocr-prewarm", daemon=True).start()
