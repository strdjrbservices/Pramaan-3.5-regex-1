
"""
Map Extractor CLI (map_extractor_cli.py)
---------------------------------------
Automated Computer Vision and OCR Pipeline for Real Estate Appraisal Reports:
- Decodes Base64 PDFs from MISMO XML files or processes standard PDF files directly.
- Automatically identifies Location Map, Aerial Map, Comparable Sales Map, and Rental Map pages.
- Computer Vision Color Segmentation:
    * 🔴 Subject Property Callout / Pin (Red Hue Detection)
    * 🔵 Comparable Pins & Callouts (Blue Hue Detection)
- Extracts: Label, Property Address, Distance, Direction, Proximity, and Price.
- Exports structured results in CSV (comparables_summary.csv), JSON, and XML in a single run.
- Option `--save-images` writes annotated map overlays and cropped callout images.
"""

import os
import sys
import re
import csv
import json
import base64
import io
import tempfile
import argparse
import hashlib
import difflib
import threading
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from typing import List, Dict, Any, Optional, Tuple
import xml.etree.ElementTree as ET

try:
    import cv2
except ImportError:
    cv2: Any = None

try:
    import numpy as np
except ImportError:
    np: Any = None

try:
    from PIL import Image
except ImportError:
    Image: Any = None

try:
    import pymupdf as fitz
except ImportError:
    try:
        import fitz  # PyMuPDF
    except ImportError:
        fitz: Any = None

import warnings
import threading

_GLOBAL_EASYOCR_READER = None
_GLOBAL_RAPIDOCR_READER = None
_EASYOCR_LOCK = threading.Lock()
_RAPIDOCR_LOCK = threading.Lock()
_EXHIBIT_PREP_CACHE: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
_EXHIBIT_PREP_LOCK = threading.Lock()
_EXHIBIT_PREP_MAX = 8


def _map_file_sha256(path: str) -> str:
    try:
        h = hashlib.sha256()
        with open(path, "rb") as fh:
            for chunk in iter(lambda: fh.read(65536), b""):
                h.update(chunk)
        return h.hexdigest()
    except Exception:
        return ""

try:
    with warnings.catch_warnings():
        warnings.filterwarnings("ignore", category=UserWarning)
        warnings.filterwarnings("ignore", category=FutureWarning)
        import easyocr
except ImportError:
    easyocr: Any = None

try:
    import pytesseract
except ImportError:
    pytesseract: Any = None


_BLANK_PHOTO_SLOT_HDR_RE = re.compile(
    r'^\s*(Rental(?:\s+Comp(?:arable)?|\s+No\.?)?|Comparable\s+(?:Rent(?:al)?|Sale|Listing)|Listing|Comp)\s*#?\s*(\d{1,2})\b',
    re.I,
)
_PHOTO_META_LABEL_HINTS = (
    "proximity to subject", "prox. to subject", "adj. monthly rent", "monthly rent",
    "rental price", "sale price", "list price", "gross living area",
    "total rooms", "total bedrooms", "total bathrooms", "age/year built",
)
_NON_PHOTO_ADDENDUM_PAGE_HINTS = (
    "COMPARABLE RENT SCHEDULE",
    "SINGLE FAMILY COMPARABLE RENT SCHEDULE",
    "UNIFORM RESIDENTIAL APPRAISAL REPORT",
    "SALES COMPARISON APPROACH",
    "MARKET CONDITIONS ADDENDUM",
    "LOCATION MAP",
    "RENTAL MAP",
    "AERIAL MAP",
    "PLAT MAP",
    "FLOOD MAP",
    "APPRAISER CERTIFICATION",
    "SUPERVISORY APPRAISER CERTIFICATION",
)


def detect_blank_photo_slots_on_page(
    page,
    page_number: int,
    body_blocks: Optional[List[Any]] = None,
    existing_frames: Optional[List[Any]] = None,
    existing_items: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """
    Detects photo addendum slots (such as borderless ClickFORMS/SFREP 'Rental 6'
    or 'Comparable 6' placeholders) that have a slot title and empty metadata template
    labels on the page but NO embedded photograph.
    """
    try:
        full_txt_upper = (page.get_text("text") or "").upper()
    except Exception:
        return []

    is_explicit_photo_hdr = any(
        k in full_txt_upper[:400]
        for k in ("RENTAL PHOTO", "COMPARABLE PHOTO", "FORM DLSTRNT", "FORM PICPIX", "PHOTO ADDENDUM", "PHOTOGRAPH ADDENDUM")
    )
    if not is_explicit_photo_hdr and any(h in full_txt_upper for h in _NON_PHOTO_ADDENDUM_PAGE_HINTS):
        return []
    if "COMPARABLE RENT SCHEDULE" in full_txt_upper or "SINGLE FAMILY COMPARABLE RENT SCHEDULE" in full_txt_upper:
        return []

    if body_blocks is None:
        blocks = page.get_text("blocks") or []
        body_blocks = [b for b in blocks if b[1] >= 25 and b[3] <= page.rect.height - 25]

    frames = list(existing_frames or [])
    items = list(existing_items or [])

    existing_keys = set()
    for it in items:
        if not isinstance(it, dict):
            continue
        it_num = it.get("comp_num") or it.get("comp_number")
        if not it_num:
            m_it = re.search(r'\b(\d{1,2})\b', str(it.get("title") or it.get("caption") or ""))
            it_num = int(m_it.group(1)) if m_it else None
        it_cat = str(it.get("category") or "").lower()
        it_is_rental = bool(it.get("is_rental") or "rental" in it_cat or "rental" in str(it.get("title") or it.get("caption") or "").lower())
        if it_num:
            existing_keys.add(("rental" if it_is_rental else "comp", int(it_num)))

    detected: List[Dict[str, Any]] = []
    seen_slots = set()
    page_w = float(page.rect.width or 612.0)

    for b in body_blocks:
        raw_blk = str(b[4] or "")
        lines = [ln.strip() for ln in raw_blk.splitlines() if ln.strip()]
        if not lines:
            continue
        for li, line in enumerate(lines):
            m_hdr = _BLANK_PHOTO_SLOT_HDR_RE.match(line)
            if not m_hdr:
                continue
            prefix_raw = m_hdr.group(1).strip()
            slot_num = int(m_hdr.group(2))
            if slot_num < 1 or slot_num > 30:
                continue
            is_rental_slot = "rental" in prefix_raw.lower() or (
                any(k in full_txt_upper[:400] for k in ("RENTAL PHOTO", "DLSTRNT", "RENTAL COMPARABLE"))
                and "sale" not in prefix_raw.lower()
            )
            slot_kind = "rental" if is_rental_slot else "comp"
            if (slot_kind, slot_num) in existing_keys or (slot_kind, slot_num) in seen_slots:
                continue

            # Gather nearby text lines belonging to this slot band
            slot_y0 = max(25.0, float(b[1]) - 20.0)
            slot_y1 = min(float(page.rect.height) - 20.0, float(b[1]) + 220.0)
            nearby_blocks = [
                nb for nb in body_blocks
                if nb[1] >= slot_y0 and nb[1] <= slot_y1
                and abs(float(nb[0]) - float(b[0])) <= 180.0
            ]
            nearby_text_lower = "\n".join(str(nb[4] or "") for nb in nearby_blocks).lower()
            meta_label_hits = sum(1 for hint in _PHOTO_META_LABEL_HINTS if hint in nearby_text_lower)
            if meta_label_hits < 2 and not is_explicit_photo_hdr:
                continue

            # Ensure no actual image frame already sits in the photo slot region (left or directly above)
            has_overlapping_frame = False
            for fr in frames:
                if b[0] >= page_w * 0.42:
                    # Photo sits to the left of right-hand metadata column
                    if fr.x1 <= b[0] + 45.0 and not (fr.y1 < slot_y0 or fr.y0 > slot_y1):
                        has_overlapping_frame = True
                        break
                else:
                    # Photo sits above or overlaps this horizontal band
                    if not (fr.x1 < b[0] - 40.0 or fr.x0 > b[2] + 40.0) and not (fr.y1 < slot_y0 - 130.0 or fr.y0 > b[3] + 20.0):
                        has_overlapping_frame = True
                        break
            if has_overlapping_frame:
                continue

            # Verify no filled street address or numeric price/proximity sits in this slot
            non_label_vals = []
            for nb in nearby_blocks:
                for nln in str(nb[4] or "").splitlines():
                    s_ln = nln.strip()
                    if not s_ln:
                        continue
                    s_low = s_ln.lower().rstrip(":")
                    if _BLANK_PHOTO_SLOT_HDR_RE.match(s_ln):
                        continue
                    if any(hint in s_low for hint in _PHOTO_META_LABEL_HINTS) or s_low in ("location", "view", "condition", "site", "quality", "age"):
                        continue
                    if len(s_ln) >= 2:
                        non_label_vals.append(s_ln)
            if non_label_vals:
                continue

            seen_slots.add((slot_kind, slot_num))
            slot_title = f"Rental {slot_num}" if is_rental_slot else f"Comparable {slot_num}"
            detected.append({
                "title": slot_title,
                "caption": f"{slot_title} (Blank Slot / Missing Photo)",
                "comp_num": slot_num,
                "comp_number": slot_num,
                "category": "Rental" if is_rental_slot else "Comparable",
                "is_rental": is_rental_slot,
                "is_blank": True,
                "is_blank_slot": True,
                "is_missing_photo": True,
                "is_label_missing": False,
                "slot_status": "EMPTY_SLOT",
                "match_status": "empty_slot",
                "match_confidence": "low",
                "street": "",
                "address": "",
                "proximity": "",
                "sale_price": "",
                "monthly_rent": "",
                "rent_amount": "",
                "gla": "",
                "total_rooms": "",
                "bedrooms": "",
                "bathrooms": "",
                "location": "",
                "view": "",
                "site": "",
                "quality": "",
                "age": "",
                "metadata": {},
                "page": page_number,
                "thumbnail": "",
                "base64_preview": "",
                "image_data": "",
                "status": "Blank Slot / Missing Photo",
            })

    return detected


class MapExtractor:
    def __init__(self, output_dir: str = "map_output", save_images: bool = False, ocr_engine: str = "auto", dpi: int = 150):
        if fitz is None:
            raise RuntimeError("Missing required PDF dependency 'pymupdf' (fitz). Please run: pip install pymupdf")
        self.has_cv = (cv2 is not None and np is not None)
        if not self.has_cv:
            warnings.warn("OpenCV (cv2) or numpy is not installed. Map pages and sketches will be extracted, but pin detection is disabled. Install opencv-python-headless.")
        self.output_dir = output_dir
        self.save_images = save_images
        self.ocr_engine_type = ocr_engine.lower()
        self.dpi = dpi
        
        self.images_dir = os.path.join(output_dir, "images")
        os.makedirs(self.output_dir, exist_ok=True)
        if self.save_images:
            os.makedirs(self.images_dir, exist_ok=True)

        self._easyocr_reader = None
        self._rapidocr_reader = None
        self._init_ocr()

    def _get_rapidocr_reader(self):
        global _GLOBAL_RAPIDOCR_READER
        if _GLOBAL_RAPIDOCR_READER is None:
            with _RAPIDOCR_LOCK:
                if _GLOBAL_RAPIDOCR_READER is None:
                    try:
                        from rapidocr_onnxruntime import RapidOCR
                        _GLOBAL_RAPIDOCR_READER = RapidOCR()
                    except Exception:
                        _GLOBAL_RAPIDOCR_READER = False
        return _GLOBAL_RAPIDOCR_READER if _GLOBAL_RAPIDOCR_READER is not False else None

    def _get_easyocr_reader(self):
        global _GLOBAL_EASYOCR_READER
        if _GLOBAL_EASYOCR_READER is None and easyocr is not None:
            with _EASYOCR_LOCK:
                if _GLOBAL_EASYOCR_READER is None:
                    try:
                        cur_dir = os.path.dirname(os.path.abspath(__file__))
                        ws_dir = os.path.dirname(cur_dir)
                        cand_dirs = [
                            os.path.join(ws_dir, ".easyocr", "model"),
                            os.path.join(ws_dir, ".easyocr_models"),
                            os.path.join(os.path.dirname(ws_dir), ".easyocr_models"),
                            os.path.join(cur_dir, ".easyocr", "model"),
                            os.path.join(os.getcwd(), ".easyocr", "model"),
                            os.path.join(os.getcwd(), ".easyocr_models"),
                            os.path.join(os.path.expanduser("~"), ".EasyOCR", "model"),
                        ]
                        m_dir = next((d for d in cand_dirs if os.path.exists(d)), None)
                        with warnings.catch_warnings():
                            warnings.filterwarnings("ignore", category=UserWarning)
                            warnings.filterwarnings("ignore", category=FutureWarning)
                            if m_dir:
                                net_dir = os.path.join(os.path.dirname(m_dir), "user_network")
                                try:
                                    os.makedirs(net_dir, exist_ok=True)
                                except Exception:
                                    net_dir = os.path.join(tempfile.gettempdir(), ".easyocr_user_network")
                                    os.makedirs(net_dir, exist_ok=True)
                                _GLOBAL_EASYOCR_READER = easyocr.Reader(['en'], gpu=False, verbose=False, model_storage_directory=m_dir, user_network_directory=net_dir, download_enabled=False)
                            else:
                                temp_u = os.path.join(tempfile.gettempdir(), ".easyocr_user_network")
                                try:
                                    os.makedirs(temp_u, exist_ok=True)
                                except Exception:
                                    pass
                                _GLOBAL_EASYOCR_READER = easyocr.Reader(['en'], gpu=False, verbose=False, user_network_directory=temp_u)
                    except Exception as e:
                        print(f"Notice: EasyOCR initialization warning: {e}")
                        _GLOBAL_EASYOCR_READER = False
        return _GLOBAL_EASYOCR_READER if _GLOBAL_EASYOCR_READER is not False else None

    def _init_ocr(self):
        """Initializes available OCR engine (RapidOCR primary, EasyOCR or PyTesseract fallback). Reuses singleton to avoid memory overhead."""
        if self.ocr_engine_type == "auto":
            rapid = self._get_rapidocr_reader()
            if rapid is not None:
                self._rapidocr_reader = rapid
                self.active_engine = "rapidocr"
                return

        if self.ocr_engine_type in ["auto", "easyocr"] and easyocr is not None:
            reader = self._get_easyocr_reader()
            if reader is not None:
                self._easyocr_reader = reader
                self.active_engine = "easyocr"
                return

        if pytesseract is not None:
            common_tesseract_paths = [
                "/usr/bin/tesseract",
                "/usr/local/bin/tesseract",
                r"C:\Program Files\Tesseract-OCR\tesseract.exe",
                r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
                os.path.expanduser(r"~\AppData\Local\Programs\Tesseract-OCR\tesseract.exe")
            ]
            import shutil
            which_tess = shutil.which("tesseract")
            if which_tess:
                common_tesseract_paths.insert(0, which_tess)
            for p in common_tesseract_paths:
                if os.path.exists(p):
                    pytesseract.pytesseract.tesseract_cmd = p
                    break
            self.active_engine = "pytesseract"
        else:
            self.active_engine = "pymupdf_fallback"

    def run_ocr(self, img_bgr: Any) -> List[Tuple[str, float]]:
        """Runs OCR on an image crop, returning a list of (text, confidence) tuples."""
        if img_bgr is None or img_bgr.size == 0:
            return []

        h, w = img_bgr.shape[:2]
        if h < 40 or w < 80:
            scale = 2.0
            resized = cv2.resize(img_bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_CUBIC)
        else:
            resized = img_bgr

        if self._rapidocr_reader is not None:
            try:
                def _parse_rapid(res_obj):
                    out = []
                    confs = []
                    if res_obj:
                        for item in res_obj:
                            if len(item) >= 3:
                                txt_clean = str(item[1]).strip()
                                if txt_clean:
                                    c = float(item[2])
                                    out.append((txt_clean, c))
                                    confs.append(c)
                    avg_c = (sum(confs) / len(confs)) if confs else 0.0
                    return out, avg_c

                res, _ = self._rapidocr_reader(resized)
                results, avg_conf = _parse_rapid(res)
                if results and avg_conf >= 0.82 and len(results) >= 2:
                    return results

                gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
                clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
                enhanced = clahe.apply(gray)
                res_enh, _ = self._rapidocr_reader(enhanced)
                enh_results, enh_conf = _parse_rapid(res_enh)

                best_results, best_conf = results, avg_conf
                if enh_results and (enh_conf > best_conf + 0.03 or (not best_results) or (len(enh_results) > len(best_results) and enh_conf >= 0.72)):
                    best_results, best_conf = enh_results, enh_conf

                if best_conf < 0.82:
                    _, otsu = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
                    res_otsu, _ = self._rapidocr_reader(otsu)
                    otsu_results, otsu_conf = _parse_rapid(res_otsu)
                    if otsu_results and (otsu_conf > best_conf + 0.03 or (not best_results) or (len(otsu_results) > len(best_results) and otsu_conf >= 0.72)):
                        best_results, best_conf = otsu_results, otsu_conf

                if best_results and best_conf >= 0.72:
                    return best_results
                rapid_fallback = best_results
            except Exception:
                rapid_fallback = []
        else:
            rapid_fallback = []

        easy_reader = self._easyocr_reader or (self._get_easyocr_reader() if self.ocr_engine_type == "easyocr" else None)
        if easy_reader is not None:
            try:
                rgb = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB)
                res = easy_reader.readtext(rgb)
                results = []
                for _, text, prob in res:
                    txt_clean = text.strip()
                    if txt_clean:
                        results.append((txt_clean, float(prob)))
                if len(results) >= 2:
                    return results

                gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
                clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
                enhanced = clahe.apply(gray)
                res_enh = easy_reader.readtext(enhanced)
                enh_results = []
                for _, text, prob in res_enh:
                    txt_clean = text.strip()
                    if txt_clean:
                        enh_results.append((txt_clean, float(prob)))
                if len(enh_results) > len(results):
                    return enh_results
                if results:
                    return results
            except Exception:
                pass

        if pytesseract is not None:
            try:
                gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
                clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
                enhanced = clahe.apply(gray)
                _, thresh = cv2.threshold(enhanced, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
                thresh_inv = cv2.bitwise_not(thresh)

                raw_text = pytesseract.image_to_string(thresh, config='--psm 6 --oem 3').strip()
                if len(re.findall(r'[A-Za-z0-9]', raw_text)) < 4:
                    raw_text_inv = pytesseract.image_to_string(thresh_inv, config='--psm 6 --oem 3').strip()
                    if len(re.findall(r'[A-Za-z0-9]', raw_text_inv)) > len(re.findall(r'[A-Za-z0-9]', raw_text)):
                        raw_text = raw_text_inv

                if len(re.findall(r'[A-Za-z0-9]', raw_text)) < 4:
                    raw_text_gray = pytesseract.image_to_string(enhanced, config='--psm 11 --oem 3').strip()
                    if len(re.findall(r'[A-Za-z0-9]', raw_text_gray)) > len(re.findall(r'[A-Za-z0-9]', raw_text)):
                        raw_text = raw_text_gray

                lines = [l.strip() for l in raw_text.split("\n") if l.strip()]
                if lines:
                    return [(l, 0.85) for l in lines]
            except Exception:
                pass

        return rapid_fallback

    def run_ocr_boxes(self, img_bgr: Any) -> List[Tuple[List, str, float]]:
        """Runs OCR on an image, returning a list of (bbox, text, confidence) tuples."""
        if img_bgr is None or img_bgr.size == 0:
            return []

        if self._rapidocr_reader is not None:
            try:
                res, _ = self._rapidocr_reader(img_bgr)
                rapid_results = []
                if res:
                    for item in res:
                        if len(item) >= 3:
                            txt_clean = str(item[1]).strip()
                            if txt_clean:
                                rapid_results.append((item[0], txt_clean, float(item[2])))
                if rapid_results:
                    return rapid_results
            except Exception:
                pass

        easy_results = []
        easy_reader = self._easyocr_reader or (self._get_easyocr_reader() if self.ocr_engine_type == "easyocr" else None)
        if easy_reader is not None:
            try:
                rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
                res = easy_reader.readtext(rgb, min_size=10, text_threshold=0.5, low_text=0.3)
                for box, text, prob in res:
                    txt_clean = text.strip()
                    if txt_clean:
                        easy_results.append((box, txt_clean, float(prob)))
                if len(easy_results) >= 3:
                    return easy_results
            except Exception:
                pass

        tess_results = []
        if pytesseract is not None:
            try:
                gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
                data = pytesseract.image_to_data(gray, config='--psm 11 --oem 3', output_type=pytesseract.Output.DICT)
                lines_map = {}
                n_items = len(data.get('text', []))
                for i in range(n_items):
                    txt = (data['text'][i] or '').strip()
                    if not txt:
                        continue
                    try:
                        conf = float(data['conf'][i])
                    except Exception:
                        conf = -1.0
                    if conf < 20:
                        continue
                    key = (data['block_num'][i], data['par_num'][i], data['line_num'][i])
                    x, y, w, h = data['left'][i], data['top'][i], data['width'][i], data['height'][i]
                    lines_map.setdefault(key, []).append((x, y, x + w, y + h, txt, conf / 100.0))

                for words in lines_map.values():
                    words.sort(key=lambda w: w[0])
                    x0 = min(w[0] for w in words)
                    y0 = min(w[1] for w in words)
                    x1 = max(w[2] for w in words)
                    y1 = max(w[3] for w in words)
                    line_txt = " ".join(w[4] for w in words).strip()
                    avg_conf = sum(w[5] for w in words) / len(words)
                    if line_txt:
                        box = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
                        tess_results.append((box, line_txt, float(avg_conf)))
            except Exception:
                pass
        return tess_results if len(tess_results) > len(easy_results) else easy_results

    def get_pdf_doc(self, file_path: str):
        """Opens a PDF directly or decodes embedded PDF stream from a MISMO XML file."""
        if not fitz:
            raise RuntimeError("PyMuPDF (fitz) is required to process PDF / XML documents.")

        if not os.path.exists(file_path):
            raise FileNotFoundError(f"File not found: {file_path}")

        if file_path.lower().endswith(".xml"):
            try:
                tree = ET.parse(file_path)
                root = tree.getroot()
                doc_elem = None
                for elem in root.iter():
                    tag_u = elem.tag.upper()
                    if tag_u.endswith("DOCUMENT") or tag_u.endswith("EMBEDDED_FILE") or tag_u.endswith("OBJECTDATA"):
                        if elem.text and len(elem.text.strip()) > 1000:
                            doc_elem = elem
                            break
                if doc_elem is not None and doc_elem.text:
                    pdf_bytes = base64.b64decode(doc_elem.text.strip())
                    return fitz.open(stream=pdf_bytes, filetype="pdf"), True
            except Exception as e:
                print(f"Warning: Could not parse XML base64 document from {file_path}: {e}")

            xml_dir = os.path.dirname(os.path.abspath(file_path))
            xml_stem = os.path.splitext(os.path.basename(file_path))[0]
            cand_pdf = os.path.join(xml_dir, f"{xml_stem}.pdf")
            if os.path.exists(cand_pdf):
                try:
                    return fitz.open(cand_pdf), True
                except Exception:
                    pass

        ext = os.path.splitext(file_path)[1].lower()
        if ext in [".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"]:
            try:
                img_doc = fitz.open()
                with open(file_path, "rb") as f:
                    img_bytes = f.read()
                img_pix = fitz.Pixmap(img_bytes)
                page = img_doc.new_page(width=img_pix.width, height=img_pix.height)
                page.insert_image(fitz.Rect(0, 0, img_pix.width, img_pix.height), stream=img_bytes)
                return img_doc, False
            except Exception as e:
                print(f"Notice: Loading image document via fitz: {e}")

        return fitz.open(file_path), False

    def detect_map_pages(self, doc) -> List[Dict[str, Any]]:
        """Identifies pages containing Location, Aerial, Comparable Sales, or Rental Maps."""
        map_pages = []
        map_keywords = [
            ("Rentals Map", [
                r"\bRENTALS?\s+(?:LOCATION\s+)?MAP(?:\s+ADDENDUM)?\b",
                r"\bCOMPARABLE\s+RENTALS?\s+(?:LOCATION\s+)?MAP(?:\s+ADDENDUM)?\b",
                r"\bRENTALS?\s+MAP\b",
                r"\bRENTAL\s+LOCATION\s+MAP\b"
            ]),
            ("Aerial Map", [
                r"\bAERIAL\s+(?:MAP|VIEW|PHOTO)(?:\s+ADDENDUM)?\b",
                r"\bSATELLITE\s+(?:MAP|VIEW|PHOTO)(?:\s+ADDENDUM)?\b",
                r"\bAERIAL\s+LOCATION\s+MAP\b"
            ]),
            ("Plat Map", [
                r"\bPLAT\s+MAP\b",
                r"\bPARCEL\s+MAP\b",
                r"\bTAX\s+MAP\b"
            ]),
            ("Flood Map", [
                r"\bFLOOD\s+(?:HAZARD\s+)?(?:MAP|ADDENDUM)\b",
                r"\bFEMA\s+FLOOD\s+MAP\b"
            ]),
            ("Location Map", [
                r"\b(?:COMPARABLE\s+(?:SALES\s+)?)?LOCATION\s+MAP(?:\s+ADDENDUM)?\b",
                r"\bSALES\s+COMPARISON\s+(?:APPROACH\s+)?MAP\b",
                r"\bCOMPARABLE\s+SALES\s+MAP\b",
                r"\bSALES\s+COMPARABLES?\s+MAP\b",
                r"\bLAND\s+COMPARABLE\s+MAP\b",
                r"\bCOMP\s+MAP\b",
                r"\bLOCATION\s+MAP\b"
            ])
        ]

        if len(doc) == 1:
            first_txt = (doc[0].get_text() or "").upper()
            found_type = "Location Map"
            for map_name, patterns in map_keywords:
                if any(re.search(pat, first_txt, re.IGNORECASE) for pat in patterns):
                    found_type = map_name
                    break
            map_pages.append({
                "page_number": 1,
                "map_type": found_type,
                "page_obj": doc[0]
            })
            return map_pages
        disqualifiers = [
            "TABLE OF CONTENTS", "TABLE OF CONTENT", "INDEX OF EXHIBITS", "INDEX",
            "INVOICE", "LETTER OF TRANSMITTAL", "APPRAISER'S CERTIFICATION",
            "SUPERVISORY APPRAISER", "COMPARABLE RENT SCHEDULE", "RENTALS PHOTO",
            "SUBJECT PROPERTY PHOTO", "COMPARABLE PROPERTY PHOTO", "INTERIOR PHOTOS",
            "EXTERIOR PHOTOS", "SMALL RESIDENTIAL INCOME",
            "INDIVIDUAL CONDOMINIUM UNIT", "CONDONMINIUM UNIT APPRAISAL", "USPAP ADDENDUM"
        ]

        for p_idx, page in enumerate(doc):
            txt = (page.get_text() or "").upper()
            if not txt.strip():
                if len(page.get_images()) > 0:
                    try:
                        clip_top = fitz.Rect(0, 0, page.rect.width, min(page.rect.height, 130))
                        pix_top = page.get_pixmap(clip=clip_top, dpi=120)
                        top_img = np.frombuffer(pix_top.samples, dtype=np.uint8).reshape(pix_top.height, pix_top.width, pix_top.n)
                        if pix_top.n == 4:
                            top_img = cv2.cvtColor(top_img, cv2.COLOR_RGBA2BGR)
                        ocr_top = self.run_ocr(top_img)
                        txt = " ".join([t for t, _ in ocr_top]).upper()
                    except Exception:
                        pass
                if not txt.strip():
                    continue

            if any(k in txt for k in disqualifiers):
                continue

            if len(re.findall(r'\.{3,}\s*\d+', txt)) >= 2:
                continue

            has_images = len(page.get_images()) > 0
            has_drawings = len(page.get_drawings()) > 10
            if not has_images and not has_drawings:
                continue

            header_sample = txt[:500]
            found_type = None

            for map_name, patterns in map_keywords:
                matched = False
                for pat in patterns:
                    m = re.search(pat, header_sample, re.IGNORECASE)
                    if m:
                        after_match = header_sample[m.end():m.end() + 25]
                        if not re.match(r'^\s*[\.\-_]{2,}\s*\d+', after_match):
                            matched = True
                            break
                if matched:
                    found_type = map_name
                    break

            if not found_type:
                top_lines = [l.strip() for l in txt.split("\n") if l.strip()][:15]
                for line in top_lines:
                    if len(line) <= 40:
                        for map_name, patterns in map_keywords:
                            if any(re.search(pat, line, re.IGNORECASE) for pat in patterns):
                                found_type = map_name
                                break
                        if found_type:
                            break

            if found_type:
                map_pages.append({
                    "page_number": p_idx + 1,
                    "map_type": found_type,
                    "page_obj": page
                })

        return map_pages

    def detect_sketch_pages(self, doc) -> List[Dict[str, Any]]:
        """Identifies pages containing Building Sketch, Floor Plan, or Area Calculations."""
        sketch_pages = []
        sketch_disqualifiers = [
            "TABLE OF CONTENTS", "TABLE OF CONTENT", "INDEX OF EXHIBITS", "INDEX",
            "UNIFORM RESIDENTIAL APPRAISAL", "COVER PAGE", "INVOICE", "LETTER OF TRANSMITTAL",
            "APPRAISER'S CERTIFICATION", "SUPERVISORY APPRAISER", "COMPARABLE RENT SCHEDULE",
            "RENTALS PHOTOS", "SUBJECT PROPERTY PHOTO", "COMPARABLE PROPERTY PHOTO",
            "INTERIOR PHOTOS", "EXTERIOR PHOTOS"
        ]

        for p_idx, page in enumerate(doc):
            txt = (page.get_text() or "").upper()
            if not txt.strip():
                continue

            if any(k in txt for k in sketch_disqualifiers):
                continue
            if len(re.findall(r'\.{3,}\s*\d+', txt)) >= 2:
                continue

            is_sketch = False
            sketch_type = "Building Sketch"

            header_sample = txt[:350]
            if any(k in header_sample for k in ["BUILDING SKETCH", "FLOORPLAN SKETCH", "FLOOR PLAN", "SKETCH / FLOOR PLAN", "SKETCH ADDENDUM"]) \
               or ("SKETCH - PAGE" in header_sample) \
               or ("AREA CALCULATIONS SUMMARY" in txt and "UNIFORM RESIDENTIAL APPRAISAL" not in txt):
                is_sketch = True
                if "FLOOR PLAN" in header_sample or "FLOORPLAN" in header_sample:
                    sketch_type = "Floor Plan"

            if is_sketch:
                sketch_pages.append({
                    "page_number": p_idx + 1,
                    "sketch_type": sketch_type,
                    "page_obj": page
                })
        return sketch_pages

    def extract_sketch_room_labels(self, page, raw_text: str = "", custom_blocks: Optional[List] = None) -> Dict[str, Any]:
        """
        Extracts interior room labels, architectural features, and floor levels
        (Bedrooms, Bathrooms, Living, Kitchen, Dining, Laundry, Garage, Open to Below, etc.)
        from Building Sketch and Floor Plan exhibits.
        Supports both vector text PDFs and OCR on raster/scanned sketches.
        """
        LEVEL_PATTERNS = [
            (r'\blower\s*level\b', 'Lower Level'),
            (r'\bmain\s*level\b', 'Main Level'),
            (r'\bupper\s*level\b', 'Upper Level'),
            (r'\b(?:first|1st)\s*(?:floor|flcor|level)\b|\b(?:floor|flr|lvl|level)\s*1\b', '1st Floor'),
            (r'\b(?:second|2nd)\s*(?:floor|flcor|foor|level)\b|\b(?:floor|flr|lvl|level)\s*2\b', '2nd Floor'),
            (r'\b(?:third|3rd)\s*(?:floor|flcor|level)\b|\b(?:floor|flr|lvl|level)\s*3\b', '3rd Floor'),
            (r'\b(?:fourth|4th)\s*(?:floor|flcor|level)\b|\b(?:floor|flr|lvl|level)\s*4\b', '4th Floor'),
            (r'\bbasement\b', 'Basement'),
            (r'\battic\b', 'Attic'),
            (r'\b(?:adu|a\.d\.u\.|accessory\s+dwelling(?:\s+unit)?|accessory\s+unit|guest\s+house|in[\s-]*law\s+suite)\b', 'ADU'),
        ]

        ROOM_CATEGORIES = {
            'bedrooms': [
                (r'\b(?:main|master|primary|m)\.?\s*(?:bed(?:room)?|bed\s*room|bed\s*rm|bd\s*room|bd\s*rm|bdrm|bd|br|b\/r)\b', 'Main Bedroom'),
                (r'\bguest\s*(?:bed(?:room)?|bed\s*room|bed\s*rm|bd\s*room|bd\s*rm|bdrm|bd|br|b\/r)\b', 'Guest Bedroom'),
                (r'\b(?:mbr|pbr|mbd|mbdrm)\b', 'Main Bedroom'),
                (r'\b(?:bed\s*room|bed\s*rm|bedroom|bd\s*room|bd\s*rm|bdrm)\s*\d*\b', 'Bedroom'),
                (r'\b(?:be[cd]r[oc0-9]+m|eedroom|bacroom|becrcem|becrc-m)\b', 'Bedroom'),
                (r'\b(?:b\/r|b\-r|br|bd|bed)\s*\d*\b', 'Bedroom'),
                (r'\bbed\s*\d+\b', 'Bedroom'),
            ],
            'bathrooms': [
                (r'(?<![\d.])(?:0?\.5|1\/2)\s*(?:bath(?:room)?|bth\b|ba\b|b\b|hf\b|hb\b|hba\b)', 'Half Bath'),
                (r'(?<![\d.])1(?:\.0)?\s*(?:hb\b|h\/b\b|hba\b|h\/ba\b|half\s*b(?:ath)?\b|half\s*ba\b)', 'Half Bath'),
                (r'\b(?:half[\s-]*(?:bath(?:room)?|bth|ba|b)|h\/b|hb|hba|h\/ba)\b', 'Half Bath'),
                (r'\b(?:powder(?:\s*room|\s*rm)?|pw[\s\/\.]*d?(?:\s*hb|\s*ba)?|pwd)\b', 'Half Bath'),
                (r'\b(?:lav(?:atory)?|wc|w\.c\.)\b', 'Half Bath'),
                (r'\b(?:bath(?:room)?|bth|ba)\s*(?:\(\s*)?(?:half|1\/2|0?\.5)(?:\s*\))?', 'Half Bath'),

                (r'\b(?:main|master|primary|m)[\s.\-]*(?:bath(?:room)?|bthrm|bathrm|bth|ba|fb|f\/b)\b', 'Main Bath'),
                (r'\b(?:mba|mbth|mbath)\b', 'Main Bath'),
                (r'(?<![\d.])(?:[1-9](?:\.0)?)\s*(?:fb\b|f\/b\b|fba\b|f\/ba\b|full\s*b(?:ath)?\b|full\s*ba\b)', 'Full Bath'),
                (r'(?<![\d.])(?:[1-9](?:\.0)?)\s*(?:bath(?:room)?|bth|ba)\b', 'Full Bath'),
                (r'\b(?:full\s*bath(?:room)?|full\s*bth|full\s*ba|full\s*b)\b', 'Full Bath'),
                (r'\b(?:fb|f\/b|f\-b|fba|f\/ba)\s*\d*\b', 'Full Bath'),
                (r'\b(?:full\s+)?(?:bath(?:room)?|bthrm|bathrm)\s*\d*\b', 'Bath'),
                (r'(?<!fin\s)(?<!finished\s)(?<!unfin\s)(?<!unfinished\s)\b(?:bth|ba)\s*\d*\b', 'Bath'),
            ],
            'basement': [
                (r'\b(?:fin(?:ished)?\s*(?:basement|base|bsmt|bmst|ba))\b(?!\s*room)', 'Finished Basement'),
                (r'\b(?:unfin(?:ished)?\s*(?:basement|base|bsmt|bmst|ba))\b(?!\s*room)', 'Unfinished Basement'),
                (r'\b(?:walk[\s-]*out\s*basement|daylight\s*basement|cellar|basement|bsmt)\b(?!\s*room)', 'Basement'),
            ],
            'living': [
                (r'\b(?:bsmt|basement)\s*(?:rec\s*)?room\b', 'Rec Room'),
                (r'\b(?:formal\s+)?(?:living(?:\s*room|\s*rm|\s*r|\s*area)?|liv(?:\s*room|\s*rm|\s*r|\s*area)?|livira|lr\b|l\/r\b|l\.r\.?)\b', 'Living Room'),
                (r'\b(?:family(?:\s*room|\s*rm|\s*r|\s*area)?|fam(?:\s*room|\s*rm)?|fm\s*(?:room|rm)|fr\b|f\/r\b)\b', 'Family Room'),
                (r'\bgreat\s*room\b', 'Great Room'),
                (r'\b(?:rec(?:reation)?(?:\s*room|\s*rm)?)\b', 'Rec Room'),
                (r'\b(?:game\s*room|game\s*rm|media\s*room|theater|theatre|billiard\s*room|playing\s*room|play\s*room|playroom)\b', 'Game / Media Room'),
                (r'\b(?:den|study)\b', 'Den / Study'),
                (r'\bloft\b', 'Loft'),
                (r'\b(?:office|home\s*office|library|ofc)\b', 'Office'),
                (r'\b(?:sitting(?:\s*room|\s*rm|\s*area)?)\b', 'Sitting Area'),
                (r'\b(?:sun\s*room|sunroom)\b', 'Sun Room'),
                (r'\bbonus\s*(?:room|rm)\b', 'Bonus Room'),
                (r'\bconverted(?:\s+(?:area|garage|space|room|rm))?\b', 'Converted Area'),
                (r'\b(?:adu|a\.d\.u\.|accessory\s*dwelling(?:\s*unit)?)\b', 'ADU'),
            ],
            'kitchen_dining': [
                (r'\bkitchenette\b', 'Kitchenette'),
                (r'\b(?:kitchen|kitch|kitchn|kteten|kit|ki|kt)\b', 'Kitchen'),
                (r'\b(?:dining\s*area|dinning\s*area|din\s*area)\b', 'Dining Area'),
                (r'\b(?:formal\s+)?(?:dining(?:\s*room|\s*rm)?|dinning(?:\s*room|\s*rm)?|din(?:\s*room|\s*rm)?|diring|dr\b|d\/r\b|d\.r\.?)\b', 'Dining Room'),
                (r'\b(?:brkfst|brkfast|brkft|brkf|brkt|brhf|brfst|bkfst|bkft|bfast|break\s*fast|breakfast|brk)(?:\s*(?:room|rm|nook|area))?\b', 'Breakfast Room'),
                (r'\b(?:dining\s*nook|dinette|nook)\b', 'Dining Nook'),
                (r'\bpantry\b', 'Pantry'),
                (r'\b(?:wet\s*bar|wetbar|bar)\b', 'Bar'),
            ],
            'openings_outdoor': [
                (r'\bopen\s+to\s+below\b', 'Open to Below'),
                (r'\b(?:open\s*porch|op\s*,\s*ep|op\/ep)\b', 'Open Porch'),
                (r'\b(?:c(?:o)?v(?:ere)?d\s*p(?:o)?rc?h|cvd\s*porch|cov\s*porch|c\/p|cp)\b', 'Covered Porch'),
                (r'\b(?:closed\s*porch|uncover(?:ed)?\s*porch|screened?\s*porch|front\s*porch|rear\s*porch|porch)\b', 'Porch'),
                (r'\b(?:un(?:cov(?:ered)?|cvd)\s*deck)\b', 'Uncovered Deck'),
                (r'\b(?:wood(?:en)?|composite|trex)\s*deck\b', 'Wood Deck'),
                (r'\bdeck\b', 'Deck'),
                (r'\bpati+o+\b', 'Patio'),
                (r'\bbalcony\b', 'Balcony'),
                (r'\b(?:terrace|veranda|lanai)\b', 'Terrace / Lanai'),
                (r'\b(?:courtyard|breezeway)\b', 'Courtyard / Breezeway'),
                (r'\bworkshop\b', 'Workshop'),
                (r'\boutbuilding\b', 'Outbuilding'),
                (r'\blean[\s-]*to\b', 'Lean-to'),
                (r'\b(?:shed|storage\s*shed|tool\s*shed|barn)\b', 'Shed'),
            ],
            'garage_parking': [
                (r'\b1\s*car\s*(?:attached|att)(?:\s*(?:garage|gar))?\b', '1 Car Attached'),
                (r'\b2\s*car\s*(?:attached|att)(?:\s*(?:garage|gar))?\b', '2 Car Attached'),
                (r'\b3\s*car\s*(?:attached|att)(?:\s*(?:garage|gar))?\b', '3 Car Attached'),
                (r'\b1\s*car\s*(?:detached|de-?attached|det)(?:\s*(?:garage|gar))?\b', '1 Car Detached'),
                (r'\b2\s*car\s*(?:detached|de-?attached|det)(?:\s*(?:garage|gar))?\b', '2 Car Detached'),
                (r'\b3\s*car\s*(?:detached|de-?attached|det)(?:\s*(?:garage|gar))?\b', '3 Car Detached'),
                (r'\b(?:\d+\s*)?(?:car\s*built[\s-]*in|built[\s-]*in\s*(?:\d+\s*car\s*)?(?:garage|gar))\b', 'Built-in Garage'),
                (r'\b\d+[\s-]*car\s*(?:/|\s+)?(?:attached|att|detached|de-?attached|det)?\s*(?:car\s*port|garage|gar)?\b', 'Carport / Garage'),
                (r'\b\d+\s*car\s*(?:attached|att|detached|de-?attached|det)?(?:\s*(?:garage|gar))?\b', 'Car Garage'),
                (r'\b(?:car\s*(?:detached|de-?attached|det)|(?:detached|de-?attached|det)\s*car)\b', 'Car Detached'),
                (r'\b(?:car\s*(?:attached|att)|(?:attached|att)\s*car)\b', 'Car Attached'),
                (r'\b(?:attached|att|detached|de-?attached|det)\s*(?:garage|gar)\b', 'Garage'),
                (r'\b(?:garage|gar)\b', 'Garage'),
                (r'\bcar\s*port\b', 'Carport'),
            ],
            'utility_laundry': [
                (r'\b(?:w\s*\/\s*d(?:\s*area|\s*rm|\s*room)?|washer\s*(?:&|and|\/)?\s*dryer(?:\s*area)?)\b', 'W/D Area'),
                (r'\b(?:laundry(?:\s*room|\s*rm|\s*area)?|laundary|launda|laund|laun(?:\s*rm)?|lndry(?:\s*rm)?|lndy|ldy|la)\b', 'Laundry'),
                (r'\b(?:utility|util|utl)(?:\s*room|\s*rm|\s*area)?\b', 'Utility Room'),
                (r'\bmud\s*room|mudroom|mud\s*rm\b', 'Mud Room'),
                (r'\b(?:hall(?:way)?|corridor)\b', 'Hall'),
                (r'\b(?:foyer|foy|entry(?:way)?|vestibule)\b', 'Foyer / Entry'),
                (r'\b(?:entrance\s*stairs|entry\s*stairs|stairs|stairway|stair|staircase)\b', 'Stairs'),
                (r'\b(?:walk[\s-]*in\s*closet|wic)\b', 'Walk-in Closet'),
                (r'\bcl(?:o)?se[td]s?(?!\s*porch)\b', 'Closet'),
                (r'\battic\b', 'Attic'),
                (r'\bunfinished(?:\s+(?:area|space|room))?\b', 'Unfinished'),
                (r'\bfinished(?:\s+(?:area|space|room))?\b', 'Finished'),
                (r'\b(?:mech\.?|mechanical|furnace|hvac|boiler|storage)\b', 'Storage / Mech'),
            ]
        }

        ignore_patterns = [
            r'^\s*[\d\.\s\'\"x\=\-\+\/\[\]]+\s*$',
            r'^\s*(?:total\s*sketch|area\s*calculations|calculation\s*details|uniform\s*residential)\b',
            r'^\s*(?:borrower|file\s*no|property\s*address|case\s*no|fha\/va\s*case\s*no|lender|ice\s*lender|appraiser|client|scale|date|page\s*\d|sketch\s*by|comments|building\s*sketch|not\s*drawn\s*to\s*scale|form\s+[a-z0-9.]+)\b',
            r'^\s*(?:city|county|state|zip\s*code)\s*$',
            r'^\s*(?:living\s*area|non-living\s*area|total\s*living\s*area|gross\s*living\s*area|gla)\b',
            r'^\s*\d+(?:\.\d+)?\s*(?:ft|in|sq\s*ft|sf|ft2)\b',
            r'^\s*\d+(?:\.\d+)?\s*[\'\"]?\s*[x×]\s*\d+(?:\.\d+)?',
        ]

        def _is_dynamic_room_label(cleaned_txt: str) -> bool:
            if not cleaned_txt or len(cleaned_txt) < 2 or len(cleaned_txt) > 60:
                return False
            if len(cleaned_txt.split()) > 8:
                return False
            if not re.search(r'[a-zA-Z]{2,}', cleaned_txt):
                return False
            if any(re.search(pat, cleaned_txt, re.I) for pat in ignore_patterns):
                return False
            if any(re.search(lp, cleaned_txt, re.I) for lp, _ in LEVEL_PATTERNS):
                return False
            if re.match(r'^\d+\s+[A-Za-z]', cleaned_txt) or re.search(r'\b\d{5}(?:-\d{4})?\b', cleaned_txt):
                return False
            return True

        text_lines = [l.strip() for l in raw_text.split('\n') if l.strip()]

        def parse_lines_for_rooms(candidate_lines):
            c_level = "Main Level"
            b_level = {}
            b_cat = {c: [] for c in ROOM_CATEGORIES}
            b_cat['other'] = []
            labels = []

            merged_lines = []
            ci = 0
            cn = len(candidate_lines)
            while ci < cn:
                curr = candidate_lines[ci].strip()
                nxt = candidate_lines[ci + 1].strip() if ci + 1 < cn else ""

                is_curr_half = bool(re.match(r'^(?:1\/2|0?\.5|half)$', curr, re.I))
                is_nxt_bath = bool(re.match(r'^(?:bath(?:room)?|bth|ba)$', nxt, re.I))
                is_curr_bath = bool(re.match(r'^(?:bath(?:room)?|bth|ba)$', curr, re.I))
                is_nxt_half = bool(re.match(r'^(?:1\/2|0?\.5|half)$', nxt, re.I))

                if (is_curr_half and is_nxt_bath) or (is_curr_bath and is_nxt_half):
                    merged_lines.append(f"{curr} {nxt}")
                    ci += 2
                    continue

                merged_lines.append(curr)
                ci += 1

            for line in merged_lines:
                if any(re.search(pat, line, re.I) for pat in ignore_patterns):
                    continue

                cleaned = re.sub(r'\[?\s*\-?\d+(?:\.\d+)?\s*sq\s*ft\s*\]?', '', line, flags=re.I).strip()
                cleaned = re.sub(r'\s+\d+(?:\.\d+)?[\'\"]?\s*[x×]\s*\d+(?:\.\d+)?[\'\"]?$', '', cleaned, flags=re.I).strip()
                if not cleaned or re.match(r'^[\d\.\s\'\"x\=\-\+\/]+$', cleaned):
                    continue

                is_lvl = False
                for lvl_pat, lvl_name in LEVEL_PATTERNS:
                    if re.search(lvl_pat, cleaned, re.I):
                        c_level = lvl_name
                        if c_level not in b_level:
                            b_level[c_level] = []
                        if len(cleaned.split()) <= 3 and not re.search(r'\b(?:fin(?:ished)?|unfin(?:ished)?)\s*(?:basement|base|bsmt|bmst|ba)\b|\bbasement\b|\battic\b', cleaned, re.I):
                            is_lvl = True
                            break
                if is_lvl:
                    continue

                matched_any = False
                for cat, rules in ROOM_CATEGORIES.items():
                    matched = False
                    for pat, norm_name in rules:
                        if re.search(pat, cleaned, re.I):
                            item = {
                                'label': line,
                                'standard_name': norm_name,
                                'category': cat,
                                'level': c_level
                            }
                            if c_level not in b_level:
                                b_level[c_level] = []
                            b_level[c_level].append(item)
                            b_cat[cat].append(item)
                            labels.append(line)
                            matched = True
                            matched_any = True
                            break
                    if matched:
                        break

                if not matched_any and _is_dynamic_room_label(cleaned):
                    item = {
                        'label': line,
                        'standard_name': cleaned,
                        'category': 'other',
                        'level': c_level
                    }
                    if c_level not in b_level:
                        b_level[c_level] = []
                    b_level[c_level].append(item)
                    b_cat['other'].append(item)
                    labels.append(line)

            return b_cat, b_level, labels

        stop_pat = r'\b(?:area\s*calculations\s*summary|calculation\s*details)\b'
        filtered_lines = []
        for l in text_lines:
            if re.search(stop_pat, l, re.I):
                break
            filtered_lines.append(l)

        blocks = None
        cutoff_y = (page.rect.height - 20) if (page is not None and hasattr(page, "rect")) else 1000
        header_cutoff_y = 0.0
        if page is not None and hasattr(page, "get_text"):
            try:

                page_dict = page.get_text("dict")
                line_blocks = []
                for blk in page_dict.get("blocks", []):
                    if blk.get("type", 0) != 0:
                        continue
                    for ln in blk.get("lines", []):
                        spans = ln.get("spans", [])
                        txt_ln = "".join(sp.get("text", "") for sp in spans).strip()
                        bbox = ln.get("bbox")
                        if txt_ln and bbox:
                            line_blocks.append((bbox[0], bbox[1], bbox[2], bbox[3], txt_ln))
                blocks = line_blocks if line_blocks else page.get_text("blocks")

                top_txt = " ".join(b[4] for b in blocks if b[1] < 105).upper()
                if any(k in top_txt for k in ["BORROWER", "PROPERTY ADDRESS", "LENDER/CLIENT", "BUILDING SKETCH", "FHA/VA"]):
                    header_cutoff_y = 105.0

                for b in blocks:
                    if re.search(stop_pat, b[4], re.I):
                        cutoff_y = min(cutoff_y, b[1] - 5)
            except Exception:
                blocks = None
        elif custom_blocks:
            blocks = custom_blocks
            for b in blocks:
                if re.search(stop_pat, b[4], re.I):
                    cutoff_y = min(cutoff_y, b[1] - 5)

        if blocks:
            try:
                canvas_blocks = [b for b in blocks if header_cutoff_y <= b[1] < cutoff_y]

                anchors = []
                for b in canvas_blocks:
                    txt_block = b[4].strip()
                    matched_anchor_lvl = None
                    for lvl_pat, lvl_name in LEVEL_PATTERNS:
                        if re.search(lvl_pat, txt_block, re.I):
                            matched_anchor_lvl = lvl_name
                            break
                    if not matched_anchor_lvl:
                        for gar_lvl in ['2 Car Detached', 'Detached', 'Attached', 'Garage']:
                            if re.search(r'\b' + re.escape(gar_lvl) + r'\b', txt_block, re.I):
                                matched_anchor_lvl = 'Garage'
                                break
                    if matched_anchor_lvl:
                        anchors.append({
                            'level': matched_anchor_lvl,
                            'cx': (b[0] + b[2]) / 2,
                            'cy': (b[1] + b[3]) / 2,
                            'x0': b[0], 'y0': b[1], 'x1': b[2], 'y1': b[3]
                        })

                if any(a['level'] == '2nd Floor' for a in anchors) and not any(a['level'] == '1st Floor' for a in anchors):
                    min_x = min([a['cx'] for a in anchors if a['level'] == '2nd Floor'])
                    anchors.append({'level': '1st Floor', 'cx': min_x / 2, 'cy': 400, 'x0': min_x / 2, 'y0': 400, 'x1': min_x / 2, 'y1': 400})
                elif not anchors:
                    anchors.append({'level': '1st Floor', 'cx': 300, 'cy': 400, 'x0': 300, 'y0': 400, 'x1': 300, 'y1': 400})


                _ext_bridge_pat = r'^(?:wood\s*|covered\s*|open\s*|enclosed\s*|screened\s*)?(?:deck|porch|patio|shed|balcony|terrace|gazebo|breezeway|pool)\b'
                cand_blocks = []
                for b in canvas_blocks:
                    has_valid_line = False
                    for l in b[4].split('\n'):
                        cl = re.sub(r'\[?\s*\-?\d+(?:\.\d+)?\s*sq\s*ft\s*\]?', '', l, flags=re.I).strip()
                        cl = re.sub(r'\s+\d+(?:\.\d+)?[\'\"]?\s*[x×]\s*\d+(?:\.\d+)?[\'\"]?$', '', cl, flags=re.I).strip()
                        if cl and len(cl) <= 60 and not re.match(r'^[\d\.\s\'\"x\=\-\+\/]+$', cl) and not any(re.search(pat, cl, re.I) for pat in ignore_patterns) and not re.match(_ext_bridge_pat, cl, re.I):
                            has_valid_line = True
                            break
                    if has_valid_line:
                        cand_blocks.append(b)

                def _box_gap(b1, b2):
                    dx = max(0.0, max(b1[0], b2[0]) - min(b1[2], b2[2]))
                    dy = max(0.0, max(b1[1], b2[1]) - min(b1[3], b2[3]))
                    return (dx * dx + dy * dy) ** 0.5

                def _anchor_in_panel(cl_box, anc):
                    dx = max(0.0, max(cl_box[0], anc['x0']) - min(cl_box[2], anc['x1']))
                    dy = max(0.0, max(cl_box[1], anc['y0']) - min(cl_box[3], anc['y1']))
                    return dx <= 30.0 and dy <= 75.0

                n_cb = len(cand_blocks)
                parent = list(range(n_cb))
                def _find(x):
                    while parent[x] != x:
                        parent[x] = parent[parent[x]]
                        x = parent[x]
                    return x
                for i in range(n_cb):
                    for j in range(i + 1, n_cb):
                        if _box_gap(cand_blocks[i], cand_blocks[j]) <= 70.0:
                            ri, rj = _find(i), _find(j)
                            if ri != rj:
                                parent[rj] = ri

                clusters = {}
                for i in range(n_cb):
                    r = _find(i)
                    clusters.setdefault(r, []).append(cand_blocks[i])

                block_level_map = {}
                if len(clusters) > 1:
                    for _, cl_blocks in clusters.items():
                        cl_box = (
                            min(b[0] for b in cl_blocks),
                            min(b[1] for b in cl_blocks),
                            max(b[2] for b in cl_blocks),
                            max(b[3] for b in cl_blocks),
                        )
                        cl_anchors = [
                            anc for anc in anchors
                            if _anchor_in_panel(cl_box, anc)
                        ]
                        for b in cl_blocks:
                            if not cl_anchors and anchors:
                                cl_cx = (cl_box[0] + cl_box[2]) / 2
                                cl_cy = (cl_box[1] + cl_box[3]) / 2
                                best_a = min(anchors, key=lambda a: ((cl_cx - a['cx'])**2 + (cl_cy - a['cy'])**2)**0.5)
                                block_level_map[id(b)] = best_a['level']
                            elif not cl_anchors:
                                block_level_map[id(b)] = "1st Floor"
                            else:
                                cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
                                best_a = min(cl_anchors, key=lambda a: ((cx - a['cx'])**2 + (cy - a['cy'])**2)**0.5)
                                block_level_map[id(b)] = best_a['level']

                spatial_by_cat = {c: [] for c in ROOM_CATEGORIES}
                spatial_by_cat['other'] = []
                spatial_by_lvl = {}
                spatial_labels = []

                for b in canvas_blocks:
                    if True:
                        if id(b) in block_level_map:
                            best_lvl = block_level_map[id(b)]
                        else:
                            cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
                            best_lvl = "1st Floor"
                            min_dist = float("inf")
                            for anc in anchors:
                                d = ((cx - anc['cx'])**2 + (cy - anc['cy'])**2)**0.5
                                if d < min_dist:
                                    min_dist = d
                                    best_lvl = anc['level']

                        for l in b[4].split('\n'):
                            cleaned = re.sub(r'\[?\s*\-?\d+(?:\.\d+)?\s*sq\s*ft\s*\]?', '', l, flags=re.I).strip()
                            cleaned = re.sub(r'\s+\d+(?:\.\d+)?[\'\"]?\s*[x×]\s*\d+(?:\.\d+)?[\'\"]?$', '', cleaned, flags=re.I).strip()
                            if not cleaned or len(cleaned) > 60 or re.match(r'^[\d\.\s\'\"x\=\-\+\/]+$', cleaned):
                                continue
                            if any(re.search(pat, cleaned, re.I) for pat in ignore_patterns):
                                continue
                            if any(re.search(lp, cleaned, re.I) for lp, _ in LEVEL_PATTERNS) and len(cleaned.split()) <= 3:
                                continue

                            matched_any = False
                            for cat, rules in ROOM_CATEGORIES.items():
                                matched = False
                                for pat, norm_name in rules:
                                    if re.search(pat, cleaned, re.I):
                                        assigned_lvl = 'Exterior / Outdoor' if cat == 'openings_outdoor' else best_lvl
                                        item = {
                                            'label': l.strip(),
                                            'standard_name': norm_name,
                                            'category': cat,
                                            'level': assigned_lvl
                                        }
                                        spatial_by_lvl.setdefault(assigned_lvl, []).append(item)
                                        spatial_by_cat[cat].append(item)
                                        spatial_labels.append(l.strip())
                                        matched = True
                                        matched_any = True
                                        break
                                if matched:
                                    break

                            if not matched_any and _is_dynamic_room_label(cleaned):
                                item = {
                                    'label': l.strip(),
                                    'standard_name': cleaned,
                                    'category': 'other',
                                    'level': best_lvl
                                }
                                spatial_by_lvl.setdefault(best_lvl, []).append(item)
                                spatial_by_cat['other'].append(item)
                                spatial_labels.append(l.strip())

                if spatial_labels:
                    by_category, by_level, all_labels = spatial_by_cat, spatial_by_lvl, list(dict.fromkeys(spatial_labels))
                else:
                    by_category, by_level, all_labels = parse_lines_for_rooms(filtered_lines)
            except Exception:
                by_category, by_level, all_labels = parse_lines_for_rooms(filtered_lines)
        else:
            by_category, by_level, all_labels = parse_lines_for_rooms(filtered_lines)

        if len(all_labels) == 0 and page is not None and fitz is not None:
            try:
                clip_rect = fitz.Rect(10, 75, page.rect.width - 10, page.rect.height - 25)
                pix = page.get_pixmap(clip=clip_rect, dpi=150)
                img_np = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
                if pix.n == 4:
                    img_bgr = cv2.cvtColor(img_np, cv2.COLOR_RGBA2BGR)
                else:
                    img_bgr = cv2.cvtColor(img_np, cv2.COLOR_RGB2BGR)
                ocr_hits = self.run_ocr(img_bgr)
                ocr_lines = [t.strip() for t, prob in ocr_hits if prob > 0.25 and t.strip()]
                if ocr_lines:
                    by_category, by_level, all_labels = parse_lines_for_rooms(ocr_lines)
            except Exception as ocr_err:
                print(f"Notice: Sketch OCR fallback warning: {ocr_err}")

        def _is_bsmt_item(itm: Dict[str, Any]) -> bool:
            lvl = (itm.get('level') or '').lower()
            lbl = (itm.get('label') or '').lower()
            std = (itm.get('standard_name') or '').lower()
            bsmt_pat = r'\b(?:basement|bsmt|below\s*grade|lower\s*level|cellar)\b'
            return bool(re.search(bsmt_pat, lvl) or re.search(bsmt_pat, lbl) or re.search(bsmt_pat, std))

        above_beds = [b for b in by_category.get('bedrooms', []) if not _is_bsmt_item(b)]
        above_baths = [b for b in by_category.get('bathrooms', []) if not _is_bsmt_item(b)]
        above_living = [b for b in by_category.get('living', []) if not _is_bsmt_item(b)]
        above_kd = [b for b in by_category.get('kitchen_dining', []) if not _is_bsmt_item(b)]
        above_util = [b for b in by_category.get('utility_laundry', []) if not _is_bsmt_item(b)]

        bed_count = len(above_beds)
        full_baths = sum(1 for b in above_baths if b['standard_name'] != 'Half Bath')
        half_baths = sum(1 for b in above_baths if b['standard_name'] == 'Half Bath')
        bath_count = full_baths + (0.5 * half_baths)
        bath_display = f"{full_baths} Full" + (f", {half_baths} Half" if half_baths else "") if bath_count > 0 else "—"

        garage_labels = [g['label'] for g in by_category.get('garage_parking', [])]

        kitchen_items = [k for k in above_kd if 'kitchen' in (k.get('standard_name') or '').lower()]
        dining_room_items = [k for k in above_kd if 'dining' in (k.get('standard_name') or '').lower() or 'nook' in (k.get('standard_name') or '').lower()]
        breakfast_items = [k for k in above_kd if 'breakfast' in (k.get('standard_name') or '').lower()]
        has_kitchen = len(kitchen_items) > 0
        has_dining_room = len(dining_room_items) > 0
        has_breakfast = len(breakfast_items) > 0
        has_dining = has_dining_room or has_breakfast
        living_count = len(above_living)
        kitchen_count = len(kitchen_items)
        dining_count = len(dining_room_items) + len(breakfast_items)
        total_rooms = bed_count + living_count + kitchen_count + dining_count

        bsmt_beds = [b for b in by_category.get('bedrooms', []) if _is_bsmt_item(b)]
        bsmt_baths = [b for b in by_category.get('bathrooms', []) if _is_bsmt_item(b)]
        bsmt_living = [b for b in by_category.get('living', []) if _is_bsmt_item(b)]
        bsmt_kd = [b for b in by_category.get('kitchen_dining', []) if _is_bsmt_item(b)]
        bsmt_other_cat = [b for b in by_category.get('other', []) if _is_bsmt_item(b)]

        bsmt_rr = sum(1 for l in bsmt_living if re.search(r'rec|family|game|media|play', l.get('standard_name', ''), re.I))
        bsmt_non_rr_living = len(bsmt_living) - bsmt_rr
        bsmt_br = len(bsmt_beds)
        bsmt_full_ba = sum(1 for b in bsmt_baths if b['standard_name'] != 'Half Bath')
        bsmt_half_ba = sum(1 for b in bsmt_baths if b['standard_name'] == 'Half Bath')
        bsmt_ba = bsmt_full_ba + (0.5 * bsmt_half_ba)
        bsmt_o = len(bsmt_kd) + bsmt_non_rr_living + len(bsmt_other_cat)
        bsmt_ba_str = f"{bsmt_full_ba}.{bsmt_half_ba}" if (bsmt_full_ba or bsmt_half_ba) else "0"

        basement_rooms = {
            'rr': bsmt_rr,
            'br': bsmt_br,
            'ba': bsmt_ba,
            'full_ba': bsmt_full_ba,
            'half_ba': bsmt_half_ba,
            'o': bsmt_o,
            'uad': f"{bsmt_rr}rr{bsmt_br}br{bsmt_ba_str}ba{bsmt_o}o"
        }

        summary = {
            'bedroom_count': bed_count,
            'bathroom_count': bath_count,
            'bathroom_display': bath_display,
            'full_baths': full_baths,
            'half_baths': half_baths,
            'living_rooms_count': living_count,
            'kitchen_count': kitchen_count,
            'dining_count': dining_count,
            'has_kitchen': has_kitchen,
            'has_dining': has_dining,
            'has_laundry': len(above_util) > 0 and any('laundry' in u['standard_name'].lower() for u in above_util),
            'garage': garage_labels[0] if garage_labels else None,
            'total_rooms': total_rooms,
            'total_room_labels': len(all_labels),
            'basement_rooms': basement_rooms
        }

        level_order = {
            'Main Level': 0, '1st Floor': 1, '2nd Floor': 2, '3rd Floor': 3, '4th Floor': 4,
            'Upper Level': 5, 'Attic': 6, 'Lower Level': 7, 'Basement': 8,
            'Garage': 9, 'ADU': 10, 'Exterior / Outdoor': 11
        }
        by_level = dict(sorted(by_level.items(), key=lambda kv: (level_order.get(kv[0], 99), kv[0])))

        return {
            'all_labels': all_labels,
            'by_category': by_category,
            'by_level': by_level,
            'summary': summary
        }

    def _parse_sketch_areas_from_text(self, txt: str) -> Tuple[List[Dict[str, Any]], Optional[str]]:
        """Extracts structured area calculations and overall GLA directly from sketch text."""
        lines = [l.strip() for l in (txt or "").split("\n") if l.strip()]
        areas = []
        seen_area_names = set()
        in_summary = False
        is_non_living = False

        def is_noise(name: str) -> bool:
            if not name or len(name) < 2:
                return True
            if re.search(r'[*+=×]', name):
                return True
            if re.search(r'\b\d+[a-zA-Z]?\s*[*xX×+=]', name):
                return True
            if re.search(r'^\d+[a-zA-Z]?$', name):
                return True
            if re.search(r'^[0-9\s*xX×+=.*#?]+$', name):
                return True
            if '[' in name or ']' in name:
                return True
            if re.search(r'\b(?:sq\s*ft|ft[²27?]?|sf|sqft)\b', name, re.I):
                return True
            if re.search(r'\d+\s*(?:ft|sf|f)', name, re.I):
                return True
            if re.search(r'\barea\s*[:=0-9]', name, re.I):
                return True
            if name.lower() in ['bed', 'bath', 'kitchen', 'living', 'dining', 'closet', 'stair', 'rec room']:
                return True
            return False

        for i, line in enumerate(lines):
            line_clean = line.strip()
            if re.search(r'\b(?:area\s*calculations(?:\s*summary)?|calculation\s*details|area\s*summary|area\s*calculation)\b', line_clean, re.I):
                in_summary = True
                continue
            if re.search(r'\bnon[- ]*living\s*area\b', line_clean, re.I):
                in_summary = True
                is_non_living = True
                continue
            if re.search(r'\b(?:living\s*area|iving\s*area)\b', line_clean, re.I) and not re.search(r'total', line_clean, re.I):
                in_summary = True
                is_non_living = False
                continue

            if in_summary:
                m_sf = re.search(r'^([0-9,]+(?:\.[0-9]+)?)\s*(?:sq\s*ft|ft[²2]?|sf|f)\s*[:?\"\'#]?(?:\s+(.*))?$', line_clean, re.I)
                if m_sf:
                    num = float(m_sf.group(1).replace(',', ''))
                    inline_name = (m_sf.group(2) or "").strip()
                    name = ""
                    if inline_name and len(inline_name) < 40 and not is_noise(inline_name):
                        name = inline_name
                    else:
                        for back in range(1, 4):
                            if i - back >= 0:
                                cand = lines[i - back].strip()
                                if not re.search(r'(?:sq\s*ft|ft[²2]|sf|calculation\s*details|area\s*calculations)', cand, re.I) and not is_noise(cand) and len(cand) < 40:
                                    name = cand
                                    break
                    if name:
                        clean_name = re.sub(r'[:=-]+$', '', name).strip()
                        if is_noise(clean_name):
                            continue
                        is_tot = bool(re.search(r'total\s*(?:living|sketch|area)|gross\s*living|\bgla\b', clean_name, re.I))
                        if clean_name.lower() not in seen_area_names and len(clean_name) < 40:
                            is_non = bool(re.search(r'garage|carport|porch|deck|patio|balcony|basement|non[- ]*living|unfinished', clean_name, re.I)) or is_non_living
                            areas.append({
                                "name": clean_name,
                                "sqft": num,
                                "area": f"{num:,.1f}".rstrip('0').rstrip('.') + " Sq Ft",
                                "is_gla": (not is_non and not is_tot),
                                "is_total_gla": is_tot,
                                "is_non_living": is_non
                            })
                            seen_area_names.add(clean_name.lower())

        for i, line in enumerate(lines):
            m_comb = re.search(r'^([A-Za-z0-9\s/,-]+?)\s*\[\s*(?:Area:\s*)?([0-9,]+(?:\.[0-9]+)?)\s*(?:sq\s*ft|ft[²2]|sf|[#?\"\w]{1,3})?\s*\]', line, re.I)
            if m_comb:
                name = m_comb.group(1).strip()
                num = float(m_comb.group(2).replace(',', ''))
                clean_name = re.sub(r'[:=-]+$', '', name).strip()
                if is_noise(clean_name):
                    continue
                if clean_name.lower() not in seen_area_names:
                    is_non = bool(re.search(r'garage|carport|porch|deck|patio|balcony|basement|non[- ]*living|unfinished', clean_name, re.I))
                    is_tot = bool(re.search(r'total\s*(?:living|sketch|area)|gross\s*living|\bgla\b', clean_name, re.I))
                    areas.append({
                        "name": clean_name,
                        "sqft": num,
                        "area": f"{num:,.1f}".rstrip('0').rstrip('.') + " Sq Ft",
                        "is_gla": (not is_non and not is_tot),
                        "is_total_gla": is_tot,
                        "is_non_living": is_non
                    })
                    seen_area_names.add(clean_name.lower())
                continue

            m_brack = re.search(r'^\[\s*(?:Area:\s*)?([0-9,]+(?:\.[0-9]+)?)\s*(?:sq\s*ft|ft[²2]|sf|[#?\"\w]{1,3})?\s*\]', line, re.I)
            if m_brack:
                num = float(m_brack.group(1).replace(',', ''))
                name = ""
                for back in range(1, 4):
                    if i - back >= 0:
                        cand = lines[i - back].strip()
                        if not re.search(r'(?:sq\s*ft|ft[²2]|sf|calculation\s*details|area\s*calculations|property address|borrower|lender)', cand, re.I) and len(cand) < 40:
                            if is_noise(cand):
                                continue
                            if i - back - 1 >= 0 and lines[i - back - 1].strip().lower() in ['finished', 'unfinished']:
                                name = f"{lines[i - back - 1].strip()} {cand}"
                            else:
                                name = cand
                            break
                if name:
                    clean_name = re.sub(r'[:=-]+$', '', name).strip()
                    if is_noise(clean_name):
                        continue
                    if clean_name.lower() not in seen_area_names:
                        is_non = bool(re.search(r'garage|carport|porch|deck|patio|balcony|basement|non[- ]*living|unfinished', clean_name, re.I))
                        is_tot = bool(re.search(r'total\s*(?:living|sketch|area)|gross\s*living|\bgla\b', clean_name, re.I))
                        areas.append({
                            "name": clean_name,
                            "sqft": num,
                            "area": f"{num:,.1f}".rstrip('0').rstrip('.') + " Sq Ft",
                            "is_gla": (not is_non and not is_tot),
                            "is_total_gla": is_tot,
                            "is_non_living": is_non
                        })
                        seen_area_names.add(clean_name.lower())

        for line in lines:
            m_inv = re.search(r'^([0-9,]+(?:\.[0-9]+)?)\s*(?:f[\"?\'#]|ft[²2]?|sq\s*ft|sf)\s+([A-Za-z0-9\s/,-]+)$', line, re.I)
            if m_inv:
                num = float(m_inv.group(1).replace(',', ''))
                cand_name = m_inv.group(2).strip()
                if cand_name and cand_name.lower() not in ['sq ft', 'sf', 'sqft', 'sq']:
                    clean_name = re.sub(r'[:=-]+$', '', cand_name).strip()
                    if is_noise(clean_name):
                        continue
                    if clean_name.lower() not in seen_area_names and len(clean_name) < 40 and not re.search(r'total|living area|calculation', clean_name, re.I):
                        is_non = bool(re.search(r'garage|carport|porch|deck|patio|balcony|basement|non[- ]*living|unfinished', clean_name, re.I))
                        is_tot = bool(re.search(r'total\s*(?:living|sketch|area)|gross\s*living|\bgla\b', clean_name, re.I))
                        areas.append({
                            "name": clean_name,
                            "sqft": num,
                            "area": f"{num:,.1f}".rstrip('0').rstrip('.') + " Sq Ft",
                            "is_gla": (not is_non and not is_tot),
                            "is_total_gla": is_tot,
                            "is_non_living": is_non
                        })
                        seen_area_names.add(clean_name.lower())

        sketch_gla = None
        for ar in areas:
            if ar.get("is_total_gla"):
                sketch_gla = str(int(round(ar["sqft"])))
                break
        if not sketch_gla:
            living_sum = sum(ar["sqft"] for ar in areas if ar.get("is_gla"))
            if living_sum > 0:
                sketch_gla = str(int(round(living_sum)))
        if not sketch_gla:
            m_gla = re.search(r'(?:total\s*(?:living\s*area|sketch|area)|gross\s*living\s*area|gla)\s*[:=-]?\s*([0-9,]+(?:\.[0-9]+)?)\s*(?:sq\s*ft|sf)?', txt, re.I)
            if m_gla:
                sketch_gla = m_gla.group(1).replace(',', '')

        return areas, sketch_gla

    def _parse_sketch_areas_spatial(self, custom_blocks: List[Tuple]) -> List[Dict[str, Any]]:
        """
        Extracts structured areas from 2D OCR bounding boxes using spatial vertical proximity.
        Pairs area measurements (e.g. '[Area: 816 ft²]') directly with the floor/level heading
        positioned vertically above them.
        """
        if not custom_blocks:
            return []

        def is_noise(name: str) -> bool:
            if not name or len(name) < 2:
                return True
            if re.search(r'[*+=×]', name):
                return True
            if re.search(r'\b\d+[a-zA-Z]?\s*[*xX×+=]', name):
                return True
            if re.search(r'^\d+[a-zA-Z]?$', name):
                return True
            if re.search(r'^[0-9\s*xX×+=.*#?]+$', name):
                return True
            if '[' in name or ']' in name:
                return True
            if re.search(r'\b(?:sq\s*ft|ft[²27?]?|sf|sqft)\b', name, re.I):
                return True
            if name.lower() in ['bed', 'bath', 'kitchen', 'living', 'dining', 'closet', 'stair', 'rec room']:
                return True
            return False

        area_blocks = []
        for b in custom_blocks:
            txt = b[4].strip()
            m = re.search(r'\[\s*(?:Area\s*[:=]\s*)?([0-9]{2,5}(?:\.[0-9]+)?)\s*(?:sq\s*ft|ft[²27?*#f]|sf|[#?\"\w]{1,3})?\s*\]|\bArea\s*[:=]\s*([0-9]{2,5}(?:\.[0-9]+)?)\b', txt, re.I)
            if m:
                try:
                    sq_str = m.group(1) or m.group(2)
                    sqft = float(sq_str)
                    if 40 <= sqft <= 20000:
                        area_blocks.append((b, sqft))
                except (ValueError, TypeError):
                    pass

        if not area_blocks:
            return []

        LEVEL_KEYWORDS = [
            ('first floor', 'First Floor'),
            ('1st floor', 'First Floor'),
            ('second floor', 'Second Floor'),
            ('2nd floor', 'Second Floor'),
            ('third floor', 'Third Floor'),
            ('3rd floor', 'Third Floor'),
            ('finished basement', 'Finished Basement'),
            ('unfinished basement', 'Unfinished Basement'),
            ('basement', 'Basement'),
            ('lower level', 'Lower Level'),
            ('main level', 'Main Level'),
            ('upper level', 'Upper Level'),
            ('attic', 'Attic'),
            ('garage', 'Garage'),
            ('porch', 'Porch'),
            ('patio', 'Patio'),
            ('deck', 'Deck'),
            ('balcony', 'Balcony')
        ]

        areas = []
        seen_levels = set()

        for ab, sqft in area_blocks:
            ab_cx = (ab[0] + ab[2]) / 2.0
            ab_cy = (ab[1] + ab[3]) / 2.0

            cands = []
            for b in custom_blocks:
                if b == ab:
                    continue
                b_cx = (b[0] + b[2]) / 2.0
                b_cy = (b[1] + b[3]) / 2.0
                if b_cy < ab_cy and abs(b_cx - ab_cx) < 140 and (ab_cy - b_cy) < 120:
                    cands.append((b, b_cy, b[4].strip()))

            cands.sort(key=lambda c: ab_cy - c[1])

            matched_name = None
            near_text = " ".join(c[2].lower() for c in cands if not c[2].startswith('['))
            if 'basement' in near_text:
                if 'unfinished' in near_text:
                    matched_name = 'Unfinished Basement'
                elif 'finished' in near_text:
                    matched_name = 'Finished Basement'
                else:
                    matched_name = 'Basement'
            else:
                for c in cands:
                    c_txt_l = c[2].lower()
                    if c[2].startswith('[') or 'area' in c_txt_l:
                        continue
                    for kw, disp in LEVEL_KEYWORDS:
                        if re.search(r'\b' + re.escape(kw) + r'\b', c_txt_l):
                            matched_name = disp
                            break
                    if matched_name:
                        break

            if not matched_name and cands:
                for c in cands:
                    if not c[2].startswith('[') and not re.search(r'\barea\b', c[2], re.I) and not is_noise(c[2]):
                        matched_name = re.sub(r'[:=-]+$', '', c[2]).strip()
                        break

            if is_noise(matched_name):
                continue

            if not matched_name or len(matched_name) < 3:
                matched_name = f"Area {len(areas) + 1}"

            if matched_name in seen_levels:
                continue
            seen_levels.add(matched_name)

            is_non = bool(re.search(r'basement|garage|porch|patio|deck|balcony|unfinished|non[- ]*living', matched_name, re.I))
            is_tot = bool(re.search(r'total|gross\s*living|\bgla\b', matched_name, re.I))

            areas.append({
                "name": matched_name,
                "sqft": sqft,
                "area": f"{sqft:,.1f}".rstrip('0').rstrip('.') + " Sq Ft",
                "is_gla": (not is_non and not is_tot),
                "is_total_gla": is_tot,
                "is_non_living": is_non
            })

        return areas

    def process_sketch_page(self, page, page_num: int, sketch_type: str, source_filename: str) -> Dict[str, Any]:
        """Extracts square footage area calculations, exterior dimensions, and interior room labels from a sketch page."""
        txt = page.get_text() or ""
        lines = [l.strip() for l in txt.split("\n") if l.strip()]

        areas, sketch_gla = self._parse_sketch_areas_from_text(txt)

        dim_matches = re.findall(r"(?:^|\s)([0-9]{1,3}(?:\.[0-9]+)?\s*['\"])", txt)
        dimensions = list(dict.fromkeys(dim_matches))

        room_data = self.extract_sketch_room_labels(page, txt)

        clip_rect = fitz.Rect(10, 60, page.rect.width - 10, page.rect.height - 25) if fitz is not None else None
        pix = page.get_pixmap(clip=clip_rect, dpi=120) if clip_rect is not None else page.get_pixmap(dpi=120)
        try:
            _sk_jpg = pix.tobytes("jpeg", jpg_quality=80)
        except TypeError:
            _sk_jpg = pix.tobytes("jpeg")
        b64_img = base64.b64encode(_sk_jpg).decode("utf-8")

        has_images = bool(page.get_images(full=True)) if hasattr(page, "get_images") else False
        if not has_images and hasattr(page, "get_image_info"):
            try:
                has_images = bool(page.get_image_info())
            except Exception:
                pass
        def _real_room_cnt(rd: Dict[str, Any]) -> int:
            return sum(len(v) for k, v in (rd.get("by_category") or {}).items() if k != "other")

        vec_real_cnt = _real_room_cnt(room_data)
        need_area_ocr = (not areas) and (has_images or len(txt.strip()) < 40)
        need_room_ocr = (has_images and vec_real_cnt < 6) or (len(txt.strip()) < 40 and vec_real_cnt < 3)
        if (need_area_ocr or need_room_ocr) and fitz is not None:
            try:
                canvas_bottom_y = page.rect.height - 25
                try:
                    for blk in page.get_text("blocks"):
                        if re.search(r'\b(?:area\s*calculations\s*summary|calculation\s*details)\b', blk[4], re.I):
                            canvas_bottom_y = min(canvas_bottom_y, max(180.0, blk[1] - 4))
                except Exception:
                    pass

                if need_room_ocr:
                    canvas_rect = fitz.Rect(10, 65, page.rect.width - 10, canvas_bottom_y)
                    canvas_pix = page.get_pixmap(clip=canvas_rect, dpi=130, colorspace=fitz.csRGB)
                    c_rgb = np.frombuffer(canvas_pix.samples, dtype=np.uint8).reshape(canvas_pix.height, canvas_pix.width, canvas_pix.n)
                    c_bgr = cv2.cvtColor(c_rgb, cv2.COLOR_RGB2BGR)
                    if c_bgr is not None and c_bgr.size > 0:
                        c_boxes = self.run_ocr_boxes(c_bgr)
                        if c_boxes:
                            c_lines = []
                            c_blocks = []
                            sx = canvas_rect.width / c_bgr.shape[1]
                            sy = canvas_rect.height / c_bgr.shape[0]
                            for box, ocr_txt, prob in c_boxes:
                                c_lines.append(ocr_txt)
                                bx0 = min(p[0] for p in box) * sx + canvas_rect.x0
                                bx1 = max(p[0] for p in box) * sx + canvas_rect.x0
                                by0 = min(p[1] for p in box) * sy + canvas_rect.y0
                                by1 = max(p[1] for p in box) * sy + canvas_rect.y0
                                c_blocks.append((bx0, by0, bx1, by1, ocr_txt))
                            ocr_room_data = self.extract_sketch_room_labels(None, "\n".join(c_lines), custom_blocks=c_blocks)
                            if _real_room_cnt(ocr_room_data) > vec_real_cnt or len(ocr_room_data.get("all_labels", [])) > len(room_data.get("all_labels", [])):
                                room_data = ocr_room_data

                if need_area_ocr:
                    np_arr = np.frombuffer(pix.tobytes("jpeg"), np.uint8)
                    img_bgr = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
                    if img_bgr is not None and img_bgr.size > 0:
                        ocr_boxes = self.run_ocr_boxes(img_bgr)
                        if ocr_boxes:
                            ocr_lines = []
                            custom_blocks = []
                            scale_x = (clip_rect.width / img_bgr.shape[1]) if clip_rect else (page.rect.width / img_bgr.shape[1])
                            scale_y = (clip_rect.height / img_bgr.shape[0]) if clip_rect else (page.rect.height / img_bgr.shape[0])
                            offset_x = clip_rect.x0 if clip_rect else 0
                            offset_y = clip_rect.y0 if clip_rect else 0

                            for box, ocr_txt, prob in ocr_boxes:
                                ocr_lines.append(ocr_txt)
                                bx0 = min(p[0] for p in box) * scale_x + offset_x
                                bx1 = max(p[0] for p in box) * scale_x + offset_x
                                by0 = min(p[1] for p in box) * scale_y + offset_y
                                by1 = max(p[1] for p in box) * scale_y + offset_y
                                custom_blocks.append((bx0, by0, bx1, by1, ocr_txt))

                            ocr_full_text = "\n".join(ocr_lines)
                            spatial_areas = self._parse_sketch_areas_spatial(custom_blocks)
                            if spatial_areas:
                                areas = spatial_areas
                                gla_sum = sum(a["sqft"] for a in areas if a.get("is_gla"))
                                if gla_sum > 0:
                                    sketch_gla = f"{gla_sum:,.0f}".replace(",", "")
                            else:
                                ocr_areas, ocr_gla = self._parse_sketch_areas_from_text(ocr_full_text)
                                if ocr_areas:
                                    areas = ocr_areas
                                    sketch_gla = ocr_gla
            except Exception as ocr_err:
                print(f"Notice: Sketch OCR fallback error: {ocr_err}")

        return {
            "page_number": page_num,
            "sketch_type": sketch_type,
            "areas": areas,
            "gla": sketch_gla,
            "dimensions": dimensions[:25],
            "room_labels": room_data.get("all_labels", []),
            "rooms": room_data.get("by_category", {}),
            "rooms_by_category": room_data.get("by_category", {}),
            "rooms_by_level": room_data.get("by_level", {}),
            "room_summary": room_data.get("summary", {}),
            "raw_text_sample": " | ".join(lines[:12]),
            "image_preview": f"data:image/jpeg;base64,{b64_img}"
        }

    def extract_sketch_from_base64(self, b64_str: str) -> Dict[str, Any]:
        """
        Dynamically extracts building sketch GLA, square footages, room labels,
        and level breakdowns directly from a base64 string (either PDF or image).
        """
        if not b64_str or not isinstance(b64_str, str):
            return {"status": "error", "message": "No base64 string provided"}

        clean_b64 = b64_str
        if "," in clean_b64:
            clean_b64 = clean_b64.split(",", 1)[1]
        clean_b64 = clean_b64.strip()

        try:
            raw_bytes = base64.b64decode(clean_b64)
        except Exception as e:
            return {"status": "error", "message": f"Base64 decode error: {e}"}

        if raw_bytes.startswith(b"%PDF") and fitz is not None:
            try:
                doc = fitz.open(stream=raw_bytes, filetype="pdf")
                for pno, page in enumerate(doc):
                    hdr = page.get_text("text", clip=fitz.Rect(0, 0, page.rect.width, 100)).strip().upper()
                    full_txt = (page.get_text("text") or "").upper()
                    if any(k in hdr for k in ["SKETCH", "FLOOR PLAN", "AREA CALCULATIONS"]) or any(k in full_txt[:300] for k in ["BUILDING SKETCH", "SKETCH ADDENDUM", "FLOOR PLAN"]):
                        res = self.process_sketch_page(page, pno + 1, "Building Sketch", "base64_stream")
                        res["status"] = "success"
                        return res
                for pno, page in enumerate(doc):
                    txt_u = (page.get_text("text") or "").upper()
                    if "SQ FT" in txt_u and ("FIRST FLOOR" in txt_u or "LIVING AREA" in txt_u):
                        res = self.process_sketch_page(page, pno + 1, "Building Sketch", "base64_stream")
                        res["status"] = "success"
                        return res
            except Exception as pdf_err:
                print(f"Notice: base64 PDF sketch extraction error: {pdf_err}")

        try:
            np_arr = np.frombuffer(raw_bytes, np.uint8)
            img_bgr = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            if img_bgr is not None and img_bgr.size > 0:
                ocr_boxes = self.run_ocr_boxes(img_bgr)
                ocr_lines = []
                custom_blocks = []
                for box, ocr_txt, prob in ocr_boxes:
                    ocr_lines.append(ocr_txt)
                    bx0 = min(p[0] for p in box)
                    bx1 = max(p[0] for p in box)
                    by0 = min(p[1] for p in box)
                    by1 = max(p[1] for p in box)
                    custom_blocks.append((bx0, by0, bx1, by1, ocr_txt))

                ocr_text = "\n".join(ocr_lines)

                room_data = self.extract_sketch_room_labels(None, ocr_text, custom_blocks=custom_blocks)
                spatial_areas = self._parse_sketch_areas_spatial(custom_blocks)
                if spatial_areas:
                    areas = spatial_areas
                    gla_sum = sum(a["sqft"] for a in areas if a.get("is_gla"))
                    sketch_gla = f"{gla_sum:,.0f}".replace(",", "") if gla_sum > 0 else None
                else:
                    areas, sketch_gla = self._parse_sketch_areas_from_text(ocr_text)

                b64_preview = b64_str if b64_str.startswith("data:image/") else f"data:image/jpeg;base64,{clean_b64}"

                return {
                    "status": "success",
                    "sketch_type": "Building Sketch",
                    "page_number": 1,
                    "gla": sketch_gla,
                    "areas": areas,
                    "room_labels": room_data.get("all_labels", []),
                    "rooms_by_category": room_data.get("by_category", {}),
                    "rooms_by_level": room_data.get("by_level", {}),
                    "room_summary": room_data.get("summary", {}),
                    "dimensions": [],
                    "image_preview": b64_preview,
                    "raw_text_sample": " | ".join(ocr_lines[:12])
                }
        except Exception as img_err:
            print(f"Notice: base64 image sketch extraction error: {img_err}")

        return {"status": "error", "message": "Could not extract sketch data from base64 string"}

    @staticmethod
    def _is_clean_street_val(st: str) -> bool:
        """Return True when `st` looks like a real street address rather than garbled OCR or distance noise."""
        if not st or not st.strip():
            return False
        s = st.strip()
        if not re.match(r'^\d{1,6}(?:-\d{1,6})?\s+[A-Za-z0-9]', s):
            return False
        if re.search(r'(?:miles?|m[li]{2,}es?)\b|\d+\.\d+\s*mi', s, re.I):
            return False
        if re.match(r'^\d{5}(?:-\d{4})?\s+\d+\.\d+', s):
            return False
        tokens = re.findall(r'[A-Za-z0-9]+', s)
        if len(tokens) < 2:
            return False
        tiny_alpha = [
            t for t in tokens[1:]
            if t.isalpha() and len(t) <= 2 and t.upper() not in (
                'N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW', 'ST', 'RD', 'DR', 'LN', 'CT', 'PL', 'AV'
            )
        ]
        if len(tiny_alpha) >= 3:
            return False
        has_suffix = bool(re.search(
            r'\b(?:Dr|Drive|St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Way|Ct|Court|Lane|Ln|Place|Pl|Tr|Trail|Circle|Cir|Terrace|Ter|Terr|Parkway|Pkwy|Alley|Aly|Loop|Hwy|Highway|Park|Pk|Pike|Cove|Cv|Square|Sq|Ridge|Rdg|Run|Trace|Trce|Point|Pt|Crossing|Xing|Plaza|Plz|Row|Pass|Path|Walk|Bend|Hollow|Holw|Landing|Lndg|Bay|View|Vw|Branch|Br|Creek|Crk|Turnpike|Tpke|Freeway|Fwy|Heights|Hts|Estates|Est|Station|Stn|Glen|Harbor|Hbr|Isle|Island|Knoll|Meadow|Overlook|Pond|Reach|Spring|Spur)\b',
            s, re.I
        ))
        alpha_tokens = [t for t in tokens[1:] if t.isalpha() and len(t) >= 4]
        if not has_suffix and len(tokens[0]) == 5 and alpha_tokens and all(t.isupper() for t in alpha_tokens):
            return False
        return True

    @staticmethod
    def _split_full_address(addr: str) -> Dict[str, str]:
        """Splits a full address string into street, city, state, zipcode when comma-separated."""
        if not addr:
            return {"street": "", "city": "", "state": "", "zipcode": ""}
        s = addr.strip()
        m = re.match(
            r'^([^,]+),\s*([A-Za-z\s.\'-]+?)[,\s]+([A-Z]{2})\s+(\d{5}(?:-\d{4})?)\s*$',
            s, re.I
        )
        if m:
            return {
                "street": m.group(1).strip(),
                "city": m.group(2).strip(),
                "state": m.group(3).upper(),
                "zipcode": m.group(4).strip(),
            }
        m2 = re.match(r'^([^,]+),\s*(.+)$', s)
        if m2:
            return {"street": m2.group(1).strip(), "city": "", "state": "", "zipcode": ""}
        return {"street": s, "city": "", "state": "", "zipcode": ""}

    def normalize_ocr_text(self, text: str) -> str:
        """Normalizes common OCR character misreadings in appraisal callouts."""
        t = text
        t = re.sub(r'([0-9]+)[,.\s]+([0-9]{2})\s*(?:miles?|m[li]{2,}es?|mi)\b', r'\1.\2 miles', t, flags=re.I)
        t = re.sub(r'\b0[.,\s]+([0-9]{2})\s*(?:miles?|m[li]{2,}es?|mi)\b', r'0.\1 miles', t, flags=re.I)
        t = re.sub(r'\b[LI]\.([0-9]{2})\s*(?:miles?|m[li]{2,}es?|mi)\b', r'1.\1 miles', t, flags=re.I)
        t = re.sub(r'\b[LIl1][0o]\s*([0-9]{1,2})\s*(?:miles?|m[li]{2,}es?|mi)\b', r'1.0\1 miles', t, flags=re.I)
        t = re.sub(r'\bm[li]{2,}es?\b', 'miles', t, flags=re.I)
        t = re.sub(r'[\'"]\s*([0-9]{2})\s*miles\b', r'0.\1 miles', t, flags=re.I)
        t = re.sub(r'(?:miles?|mi)\s*[\$§]\b', 'miles S', t, flags=re.I)
        t = re.sub(r'(?<!\d)[\$§]\s+([A-Za-z])', r'S \1', t)
        t = re.sub(r'\b([0-9]{1,6})\s*[\$§]\s*([A-Za-z]+)', r'\1 S \2', t)
        t = re.sub(r'\b([0-9]{1,6}\s+(?:[NSEW]\s+)?(?!miles\b)[A-Za-z]+?)\s+S[EF]\b(?=\s+[0-9]+|\s*$)', r'\1 St', t, flags=re.I)
        t = re.sub(r'0\.(\d{2})\d+\s*miles', r'0.\1 miles', t)
        t = re.sub(r'\b(?:REMIAL|RIMI[\s,.]+AL|RENTA[\s,.]*L|RENT[\s,.]+AL|REMTAL|RINIAL|RIN[\s,.]+AL|RIHIAL|REMTA[\s,.]*L|REN[I|T]AL)\b', 'RENTAL', t, flags=re.I)
        t = re.sub(r'\bRENTAL\s*No[:._]?\s*([0-9]+)\b', r'RENTAL No. \1', t, flags=re.I)
        t = re.sub(r'\bCOMPARABLE\s*No[:._]?\s*([0-9]+)\b', r'COMPARABLE No. \1', t, flags=re.I)
        t = re.sub(r'\bDovei\s+S[LF]\b', 'Dover St', t, flags=re.I)
        t = re.sub(r'\bSycamore\s+Ave\b', 'Sycamore Ave', t, flags=re.I)
        t = re.sub(r'\bCOM[P|R|B|I]+AR?AB[L|I]+E\b', 'COMPARABLE', t, flags=re.I)
        t = re.sub(r'\b(?:Cnmmarahk|Comcalabit|Comnamth|Comparuble|Udmoticheeseed)\b', 'Comparable', t, flags=re.I)
        t = re.sub(r'\b(?:Cblec|Subjed|Subjec|Sujed)\b', 'Subject', t, flags=re.I)
        t = re.sub(r'\b(?:Comnarahlc|Comnpaiable|Corparablc|Comnarhia|Cemparatt|Cotperable|Camvara|Comarable|Compaol)\b', 'Comparable', t, flags=re.I)
        t = re.sub(r'\b(?:Kenbai|Reltal|Rrtal|Feuil|Rentz|Renal)\b', 'Rental', t, flags=re.I)
        t = re.sub(r'\b(?:Cuk|Sak|Sae|8tc|8510|3ak|3a1)\b', 'Sale', t, flags=re.I)
        t = re.sub(r'\b(?:miloc|milles|mles|milos|milcs|mlies|mdes|mdlor|m42:|mkac)\b', 'miles', t, flags=re.I)
        t = re.sub(r'\b([0-9]+(?:\.[0-9]+)?)\s*(?:miles?|mi)\s*8W\b', r'\1 miles SW', t, flags=re.I)
        t = re.sub(r'\b([0-9]+(?:\.[0-9]+)?)\s*(?:miles?|mi)\s*Nu\b', r'\1 miles NW', t, flags=re.I)
        t = re.sub(r'\b([0-9]+)[,.]\s*([0-9]{2})\s*miles\b', r'\1.\2 miles', t, flags=re.I)
        t = re.sub(r'\b([0-9]{1,4})\s+StN\b', r'\1 St N', t, flags=re.I)
        t = re.sub(r'\b([0-9]{1,4})\s+ISth\s+SIN\b', r'\1 15th St N', t, flags=re.I)
        t = re.sub(r'\b([0-9]{1,4})\s+1Sth\s+SI\s+N\b', r'\1 15th St N', t, flags=re.I)
        t = re.sub(r'\b([0-9]{1,4})\s+1Oth\s+5t\b', r'\1 10th St', t, flags=re.I)
        t = re.sub(r'\bloth\s+St\b', '10th St', t, flags=re.I)
        t = re.sub(r'\bJnd\s+(?:FI|Pl|PI)\b', '2nd Pl', t, flags=re.I)
        t = re.sub(r'([A-Za-z]+)\s*;\s*AL\b', r'\1, AL', t, flags=re.I)
        t = re.sub(r'\b(?!RENTAL\b|RURAL\b|LOCAL\b|TOTAL\b|AERIAL\b)([A-Za-z]{2,})AL\s+([0-9]{5})\b', r'\1, AL \2', t, flags=re.I)
        t = re.sub(r'\b([A-Z][a-z]{2,})AL\b', r'\1, AL', t)
        t = re.sub(r'\bUn[il|t]\s*([0-9!]+)\b', r'Unit \1', t, flags=re.I)
        t = re.sub(r'\bUnit\s*!\b', 'Unit 1', t, flags=re.I)
        t = re.sub(r'\bNo[._]?\s*([0-9]+)\b', r'No. \1', t, flags=re.I)
        t = re.sub(r'\bListing_\b', 'Listing 1', t, flags=re.I)
        t = re.sub(r'\bRental_\b', 'Rental 1', t, flags=re.I)
        t = re.sub(r'\bComp_\b', 'Comp 1', t, flags=re.I)
        t = re.sub(r'([0-9]+(?:\.[0-9]+)?)\s*(?:miles?|m[li]{2,}es?)(?=[NSEW]{1,2}\b|\s|$)', r'\1 miles ', t, flags=re.I)
        t = re.sub(r'([0-9]+(?:\.[0-9]+)?)\s*mi(?=[NSEW]{1,2}\b)', r'\1 miles ', t, flags=re.I)
        t = re.sub(r'\b([0-9])mies\b', r'\1 miles', t, flags=re.I)
        t = re.sub(r'\b([0-9])([0-9]{2})\s*m[li]{2,}es?\b', r'\1.\2 miles', t, flags=re.I)
        t = re.sub(r'\b([0-9]+(?:\.[0-9]+)?)\s*m[4a]2?:\s*([NSEWnsew]{1,2})\b', r'\1 miles \2', t, flags=re.I)
        t = re.sub(r'\b([0-9]+(?:\.[0-9]+)?)\s*m[il|1]{2,}e?[sz]?\b', r'\1 miles', t, flags=re.I)
        t = re.sub(r'\b([A-Za-z]+)[;,.\s]+N[J\)\]\s]+([0-9]{5})\b', r'\1, NJ \2', t, flags=re.I)
        t = re.sub(r'\b([0-9]{1,6})\s+5\s+([A-Za-z]+)', r'\1 S \2', t)
        t = re.sub(r'\b([A-Za-z0-9]+)\s+SL\b', r'\1 St', t, flags=re.I)
        t = re.sub(r'\b([A-Za-z0-9]+)\s+DF\b', r'\1 Dr', t)
        t = re.sub(r'\b([A-Za-z0-9]+)\s+Cr\b', r'\1 Cir', t)
        t = re.sub(r'\b[Oo0][.,]\s*[Ss]([0-9])\s*(?:miles?|m[li]{2,}es?|mi)\b', r'0.5\g<1> miles', t, flags=re.I)
        t = re.sub(r'\b([0-9]+)[.,]\s*[Ss]([0-9])\s*(?:miles?|m[li]{2,}es?|mi)\b', r'\1.5\g<2> miles', t, flags=re.I)
        t = re.sub(r'\b([0-9]+)[.,]([0-9])[Ss]\s*(?:miles?|m[li]{2,}es?|mi)\b', r'\1.\g<2>5 miles', t, flags=re.I)
        t = re.sub(r'\b(COMPARABLE|COMP|CMP|RENTAL|LISTING)\s*(No\.?|#)\s*S\b', r'\1 \2 5', t, flags=re.I)
        t = re.sub(r'\b(COMPARABLE|COMP|CMP|RENTAL|LISTING)\s*(No\.?|#)\s*O\b', r'\1 \2 0', t, flags=re.I)
        t = re.sub(r'\b(COMPARABLE|COMP|CMP|RENTAL|LISTING)(No\.?|#)\s*', r'\1 \2 ', t, flags=re.I)
        t = re.sub(r'([A-Za-z]{2,})[.,\s]+(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)(\d{5}(?:-\d{4})?)\b', r'\1, \2 \3', t)
        t = re.sub(r'\b(\d{1,6})([NSEWnsew])(\d)', lambda m: f"{m.group(1)} {m.group(2).upper()} {m.group(3)}", t)
        t = re.sub(r'\b(\d{1,6})([NSEW])([A-Z][a-z]{2,})', r'\1 \2 \3', t)
        t = re.sub(r'\b(\d{1,6})(NE|NW|SE|SW|[NSEW])\b(?=\s+[A-Za-z])', r'\1 \2', t)
        t = re.sub(r'\b([NSEW])([A-Z][a-z]{2,})', r'\1 \2', t)
        t = re.sub(r'([a-z])([A-Z])', r'\1 \2', t)
        t = re.sub(r'\b(\d{1,6})\s*Sth\b', r'\1 8th', t)
        t = re.sub(r'\b(miles?)\s*es\b', r'\1', t, flags=re.I)
        t = re.sub(r'(\d+(?:st|nd|rd|th))(St|Ave|Rd|Dr|Ln|Ct|Pl|Blvd|Way|Pkwy|Tr|Cir)(?=\b|[NSEW]{1,2}\b)', r'\1 \2', t, flags=re.I)
        t = re.sub(r'\b(St|Ave|Rd|Dr|Ln|Ct|Pl|Blvd|Way|Pkwy|Tr|Cir)(NE|NW|SE|SW|[NSEW])\b', r'\1 \2', t)
        t = re.sub(
            r'\b(\d{4,5})([12]\d{2}(?:st|nd|rd|th))(?=\s*(?:St|Ave|Rd|Dr|Ln|Ct|Pl|Blvd|Way|Pkwy|Tr|Cir)\b)',
            r'\1 \2',
            t,
            flags=re.I,
        )
        t = re.sub(
            r'\b(\d{3,5})((?:1st|2nd|3rd|[4-9]th|1[0-9]th|[2-9]0th|[2-9]1st|[2-9]2nd|[2-9]3rd|[2-9][4-9]th))(?=\s*(?:St|Ave|Rd|Dr|Ln|Ct|Pl|Blvd|Way|Pkwy|Tr|Cir)\b)',
            r'\1 \2',
            t,
            flags=re.I,
        )
        t = re.sub(r'\b(\d{1,6})(?!(?:st|nd|rd|th)\b)([A-Z])\s*(St|Ave|Rd|Dr|Ln|Ct|Pl|Blvd|Way|Pkwy|Tr|Cir)\b', r'\1 \2 \3', t)
        t = re.sub(r'\b(\d{1,6})(?!(?:st|nd|rd|th)\b)([A-Za-z]{2,})', r'\1 \2', t, flags=re.I)
        t = re.sub(r'\b([A-Za-z]{4,}?)(AVE|BLVD|PKWY|CIR)(?=\s|$|,)', r'\1 \2', t, flags=re.I)
        return t

    def parse_pin_text(self, lines: List[str], pin_color: str, subject_csz: Optional[Dict[str, str]] = None, map_type: str = "") -> List[Dict[str, Any]]:
        """
        Parses raw OCR lines into structured pin records with clean whole address
        (street, city, state, zipcode), miles/proximity, price, and APN for Subject, Comparables, Rentals, and Listings.
        """
        norm_lines = [self.normalize_ocr_text(l) for l in lines if l.strip()]
        full_text = " ".join(norm_lines).strip()
        if not full_text:
            return []

        US_STATES = r'(?:AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)'
        STREET_SUFFIX = (
            r'(?:'
            r'Dr|Drive|St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Way|Ct|Court|'
            r'Lane|Ln|Place|Pl|Tr|Trail|Circle|Cir|Terrace|Ter|Terr|Parkway|Pkwy|'
            r'Alley|Aly|Loop|Hwy|Highway|Park|Pk|Pike|Cove|Cv|Square|Sq|Ridge|Rdg|'
            r'Run|Trace|Trce|Point|Pt|Crossing|Xing|Plaza|Plz|Row|Pass|Path|Walk|'
            r'Bend|Hollow|Holw|Landing|Lndg|Bay|View|Vw|Branch|Br|Creek|Crk|'
            r'Turnpike|Tpke|Freeway|Fwy|Heights|Hts|Estates|Est|Station|Stn|'
            r'Glen|Harbor|Hbr|Isle|Island|Knoll|Meadow|Overlook|Pond|Reach|Spring|Spur'
            r'|SL|S1|Dt'
            r')'
        )

        def extract_single_record(hdr_text: str, content_text: str) -> Optional[Dict[str, Any]]:
            combined = f"{hdr_text} {content_text}".strip()
            is_sub = bool(re.search(r'\bSUBJECT\b', hdr_text, re.I)) or (
                pin_color == "red" and not re.search(r'\b(?:COM|RENT|LIST)', hdr_text, re.I)
            ) or (pin_color == "white" and re.search(r'\bSUBJECT\b', combined, re.I))

            is_rental_map = bool(re.search(r'rental', map_type, re.I))
            if is_rental_map:
                is_rental = not is_sub
            else:
                is_rental = bool(re.search(r'\b(?:RENTAL|RENTALS|RENT)(?=\b|\d)', combined, re.I)) and not bool(re.search(r'\b(?:SALE|SALES)\b', combined, re.I))
            is_listing = bool(re.search(r'\bLISTING(?=\b|\d)', combined, re.I)) or (
                pin_color == "teal" and bool(re.search(r'\bLISTING(?=\b|\d)|[\$sS5]\d{1,3}(?:,\d{3})+', combined, re.I))
            )

            m_comp_digit = re.search(
                r'\b(?:COMPARABLE|COMP|CMP|RENTAL|LISTING|SALE)[^\d\n]{0,12}?([1-9]|1[0-2])\b',
                combined,
                re.I
            )
            comp_num = m_comp_digit.group(1) if m_comp_digit else ""
            if not comp_num:
                m_fallback_num = re.search(r'\b(?:No[:._]?|#)\s*([1-9]|1[0-2])\b', combined, re.I)
                if m_fallback_num:
                    comp_num = m_fallback_num.group(1)
            if not comp_num and hdr_text:
                m_hdr_end = re.search(r'([1-9]|1[0-2])\s*$', hdr_text)
                if m_hdr_end:
                    comp_num = m_hdr_end.group(1)

            has_explicit_hdr = bool(re.search(r'\b(?:SUBJECT|COMPARABLE|COMP|CMP|RENTAL|LISTING|SALE)\b', combined, re.I))
            has_explicit_dist = bool(re.search(r'[0-9]+(?:\.[0-9]+)?\s*(?:miles?|mi|mlles?)\b', combined, re.I))
            has_explicit_price = bool(re.search(r'[\$sS5]\d{1,3}(?:,\d{3})+', combined))
            has_explicit_apn = bool(re.search(r'\b(?:APN|PARCEL(?:\s*ID)?|TAX\s*ID)[:\s]+', combined, re.I))

            has_street = bool(re.search(r'\b[0-9]{1,6}\s+[A-Za-z]', combined))
            has_suffix = bool(re.search(r'\b' + STREET_SUFFIX + r'\b', combined, re.I))
            is_colored_comp = (pin_color in ("blue", "teal", "yellow", "purple", "green", "orange", "white")) and has_street and has_suffix

            if not is_sub and not (has_explicit_hdr or has_explicit_dist or has_explicit_price or has_explicit_apn or is_colored_comp):
                return None

            if is_sub:
                item_type = "Subject"
                label = "Subject"
            elif is_listing:
                item_type = "Listing"
                label = f"Listing #{comp_num}" if comp_num else "Listing"
            elif is_rental:
                item_type = "Rental"
                label = f"Rental #{comp_num}" if comp_num else "Rental"
            elif comp_num:
                item_type = "Comparable"
                label = f"Comparable #{comp_num}"
            else:
                item_type = "Comparable"
                label = "Comparable"

            price = ""
            m_price = re.search(r'(?:^|\s)[\$sS5](\d{1,3}(?:,\d{3})+)\b', combined)
            if m_price:
                price = f"${m_price.group(1)}"

            apn = ""
            m_apn = re.search(r'\b(?:APN|PARCEL(?:\s*ID)?|TAX\s*ID)[:\s]+([0-9A-Za-z\-.]+)', combined, re.I)
            if m_apn:
                apn = m_apn.group(1).strip()

            combined_prox = re.sub(r'(?<![A-Za-z0-9])[Oo](\.\d+\s*(?:miles?|mi|mlles?)\b)', r'0\1', combined, flags=re.I)
            m_prox = re.search(r'([0-9]+(?:\.[0-9]+)?)\s*(?:miles?|mi|mlles?)(?:\s*(NE|NW|SE|SW|North|South|East|West|N|S|E|W)\b|\b)', combined_prox, re.I)
            if m_prox:
                miles_val = m_prox.group(1)
                distance = f"{miles_val} miles"
                direction = (m_prox.group(2) or "").upper()
                proximity = f"{distance} {direction}".strip()
            else:
                if is_sub:
                    miles_val = "0.00"
                    distance = "0.00 miles"
                    direction = ""
                    proximity = "0.00 miles"
                else:
                    miles_val = ""
                    distance = ""
                    direction = ""
                    proximity = ""

            hdr_pat_inner = (
                r'\b(?:'
                r'SUBJECT'
                r'|COMPARABLE\s*(?:SALES?|LISTINGS?|PROPERTY)?(?:\s*(?:NO\.?|#|:|_)\s*)*[0-9A-Za-z]*'
                r'|COMP\s*(?:SALES?|LISTINGS?|PROPERTY)?(?:\s*(?:NO\.?|#|:|_)\s*)*[0-9A-Za-z]*'
                r'|RENTAL(?:\s*(?:NO\.?|#|:|_)\s*)*[0-9A-Za-z]*'
                r'|LISTING(?:\s*(?:NO\.?|#|:|_)\s*)*[0-9A-Za-z]*'
                r'|SALE(?:\s*(?:NO\.?|#|:|_)\s*)*[0-9A-Za-z]*'
                r')\b'
            )
            text_clean = re.sub(hdr_pat_inner, '', combined, flags=re.I).strip()
            text_clean = re.sub(r'[\$sS5]\d{1,3}(?:,\d{3})+', '', text_clean).strip()
            text_clean = re.sub(r'\b(?:APN|PARCEL(?:\s*ID)?|TAX\s*ID)[:\s]+[0-9A-Za-z\-.]+', '', text_clean, flags=re.I).strip()
            text_clean = re.sub(r'-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}', '', text_clean).strip()
            text_clean = re.sub(r'\s-?\d{1,3}\.\d{4,}\s*$', '', text_clean).strip()
            text_clean = re.sub(r'[0-9]+(?:\.[0-9]+)?\s*(?:miles?|mi|mlles?)(?:\s*(?:NE|NW|SE|SW|North|South|East|West|N|S|E|W)\b|\b)', '', text_clean, flags=re.I).strip()
            text_clean = re.sub(r'[;,.\s]+\b(?:NE|NW|SE|SW|North|South|East|West|N|S|E|W)\b\s*$', '', text_clean, flags=re.I).strip()
            text_clean = re.sub(r'^[;,.\s:=-]+|[;,.\s:=-]+$', '', text_clean).strip()
            text_clean = re.sub(r'^[0-9]{5}(?:-[0-9]{4})?\s+(?=[A-Z]{3,}\b|$)', '', text_clean).strip()

            street = ""
            city = ""
            state = ""
            zipcode = ""

            for l in norm_lines:
                l_str = l.strip()
                if re.search(r'^(?:SUBJECT|COMP|COMPARABLE|RENTAL|LISTING|SALE)\b', l_str, re.I):
                    l_stripped = re.sub(hdr_pat_inner, '', l_str, flags=re.I).strip()
                    if not l_stripped or not re.search(r'\d+\s+[A-Za-z]', l_stripped):
                        continue
                    l_str = l_stripped
                if re.search(r'^[0-9]+(?:\.[0-9]+)?\s*(?:miles?|mi|mlles?)\b(?:\s*[NSEWnsew]{1,2}|North|South|East|West)?$', l_str, re.I):
                    continue
                if re.search(r'^[\$sS5]\d{1,3}(?:,\d{3})+$', l_str):
                    continue
                if re.search(r'^(?:APN|PARCEL)', l_str, re.I):
                    continue
                if re.search(r'^-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}$', l_str):
                    continue
                l_csz = re.sub(r'(?<=[A-Za-z])5(?=[A-Za-z])', 's', l_str)
                l_csz = re.sub(r'(?<=[A-Za-z])0(?=[A-Za-z])', 'o', l_csz)
                m_csz_line = re.search(r'^([A-Za-z\s.,\'-]+?)[,\s]+(' + US_STATES + r')\s+([0-9]{5}(?:-[0-9]{4})?)$', l_csz, re.I)
                if m_csz_line:
                    city = m_csz_line.group(1).replace(',', '').strip()
                    state = m_csz_line.group(2).upper()
                    zipcode = m_csz_line.group(3).strip()
                    continue
                m_st_line = re.search(r'^\s*(?:[1-9]\s+)?([0-9]{1,6}(?:-[0-9]{1,6})?\s+[A-Za-z0-9#\s.,\'-]+?\s+' + STREET_SUFFIX + r')\b', l_str, re.I)
                if m_st_line and not street:
                    street = m_st_line.group(1).strip()

            if not (city and state and zipcode):
                tc_csz = re.sub(r'(?<=[A-Za-z])5(?=[A-Za-z])', 's', text_clean)
                tc_csz = re.sub(r'(?<=[A-Za-z])0(?=[A-Za-z])', 'o', tc_csz)
                m_csz = re.search(r'([A-Za-z\s]+?)[,\s]+(' + US_STATES + r')\s+([0-9]{5}(?:-[0-9]{4})?)\b', tc_csz, re.I)
                if m_csz:
                    raw_c = m_csz.group(1).strip()
                    m_suf = re.search(r'(?:^|.*?\b)' + STREET_SUFFIX + r'\b[,.\s]*(.*)', raw_c, re.I)
                    if m_suf and m_suf.group(1).strip():
                        city = m_suf.group(1).replace(',', '').strip()
                    else:
                        city = raw_c.replace(',', '').strip()
                    state = m_csz.group(2).upper()
                    zipcode = m_csz.group(3).strip()

            if not street:
                m_prim = re.search(r'\b([0-9]{1,6}\s+(?:(?:North|South|East|West|N|S|E|W)\s+)?[0-9A-Za-z\s]+?\b(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Way|Court|Ct|Circle|Cir|Place|Pl|Trail|Tr|Parkway|Pkwy|Pond|Bayview)(?:\s+(?:N|S|E|W|North|South|East|West))?)\b', text_clean, re.I)
                if m_prim:
                    street = m_prim.group(1).strip()

            if not street:
                m_ave = re.search(r'\b([0-9]{1,6}\s+Avenue\s+[A-Za-z])\b', text_clean, re.I)
                if m_ave:
                    street = m_ave.group(1).strip()

            if not street:
                m_st = re.search(r'\b([0-9]{1,6}(?:-[0-9]{1,6})?\s+[A-Za-z0-9#\s.,\'-]+?\s+(?:' + STREET_SUFFIX + r'))\b', text_clean, re.I)
                if m_st:
                    street = m_st.group(1).strip()

            if not street:
                tc_st = re.sub(r'(?<=[A-Za-z])5(?=[A-Za-z])', 's', text_clean)
                tc_st = re.sub(r'(?<=[A-Za-z])0(?=[A-Za-z])', 'o', tc_st)
                if city and state and zipcode:
                    tc_st = re.sub(r'[,\s\-]*' + re.escape(city) + r'[,\s]+' + re.escape(state) + r'\s+' + re.escape(zipcode) + r'.*$', '', tc_st, flags=re.I).strip()
                else:
                    tc_st = re.sub(r'[,\s\-]*[A-Za-z\s]+?[,\s]+' + US_STATES + r'\s+[0-9]{5}(?:-[0-9]{4})?.*$', '', tc_st, flags=re.I).strip()
                m_num = re.search(r'\b([0-9]{1,6}(?:-[0-9]{1,6})?\s+[A-Za-z0-9#\s.,\'-]+)', tc_st)
                if m_num:
                    cand = m_num.group(1).strip()
                    cand = re.sub(r'[;,.\s]+\b(?:[NSEW]{1,2}|North|South|East|West)\b\s*$', '', cand, flags=re.I)
                    cand = re.sub(r'^[;,.\s:=$§\-]+|[;,.\s:=$§\-]+$', '', cand).strip()
                    cand = re.sub(r'^(?:[0-9]+\.)?\s+', '', cand).strip()
                    cand = re.sub(r'\s+[~_].*$', '', cand).strip()
                    cand_words = [w.lower() for w in re.findall(r'[A-Za-z]+', cand)]
                    disallowed = {'miles', 'mile', 'milez', 'mles', 'miloc', 'milos'}
                    if any(w in disallowed or 'miles' in w for w in cand_words):
                        cand = ""
                    if cand and len(cand.split()) >= 2 and re.match(r'^[1-9]', cand) and self._is_clean_street_val(cand):
                        street = cand

            if comp_num and street.startswith(f"{comp_num} "):
                m_sub = re.search(r'^[1-9]\s+([0-9]{1,6}(?:-[0-9]{1,6})?\s+.*)', street)
                if m_sub:
                    street = m_sub.group(1).strip()
            elif street:
                m_stray_idx = re.match(r'^([1-9])\s+(\d{2,6}(?:-[0-9]{1,6})?\s+[A-Za-z0-9].*)', street)
                if m_stray_idx:
                    street = m_stray_idx.group(2).strip()

            if street:
                m_house = re.match(r'^([0-9]+)\s+(.*)', street)
                if m_house:
                    house_num = m_house.group(1)
                    st_name = m_house.group(2).strip()
                    if house_num.startswith('0') or (zipcode and house_num == zipcode):
                        street = ""
                    letters = re.findall(r'[A-Za-z]', st_name)
                    if len(letters) < 3:
                        street = ""

            if not (city and state and zipcode) and subject_csz and not is_sub:
                city = city or subject_csz.get("city", "")
                state = state or subject_csz.get("state", "")
                zipcode = zipcode or subject_csz.get("zipcode", "")

            addr_parts = []
            if street:
                addr_parts.append(street)
            if city and state:
                addr_parts.append(f"{city}, {state} {zipcode}".strip())
            elif city:
                addr_parts.append(city)
            elif state or zipcode:
                addr_parts.append(f"{state} {zipcode}".strip())

            full_address = ", ".join(addr_parts) if len(addr_parts) > 1 else (addr_parts[0] if addr_parts else street)

            if not street and not full_address and not distance and not is_sub:
                return None

            return {
                "item_type": item_type,
                "label": label,
                "street": street,
                "city": city,
                "state": state,
                "zipcode": zipcode,
                "address": full_address or "",
                "distance": distance,
                "miles": miles_val,
                "direction": direction,
                "proximity": proximity,
                "price": price,
                "apn": apn,
                "raw_text": combined
            }

        header_pat = (
            r'('
            r'\b(?:'
            r'SUBJECT'
            r'|(?:COMPARABLE|COMP|CMP)\s*(?:SALES?|PROPERTY)?(?:\s*(?:NO\.?|#|:|_)\s*)*[0-9A-Za-z]*'
            r'|(?:COMPARABLE\s+)?RENTALS?(?:\s*(?:PROPERTY)?(?:\s*(?:NO\.?|#|:|_)\s*)*[0-9A-Za-z]*)'
            r'|LISTINGS?(?:\s*(?:NO\.?|#|:|_)\s*)*[0-9A-Za-z]*'
            r'|PENDINGS?(?:\s*(?:NO\.?|#|:|_)\s*)*[0-9A-Za-z]*'
            r')\b'
            r')'
        )
        parts = re.split(header_pat, full_text, flags=re.I)

        results = []
        if len(parts) > 1:
            for i in range(1, len(parts), 2):
                hdr = parts[i].strip()
                content = parts[i + 1] if i + 1 < len(parts) else ""
                rec = extract_single_record(hdr, content)
                if rec:
                    results.append(rec)
        else:
            rec = extract_single_record("", full_text)
            if rec:
                results.append(rec)

        return results

    def process_map_page(self, page, page_num: int, map_type: str, source_filename: str) -> List[Dict[str, Any]]:
        """Extracts pins and callouts from a rendered map page using Computer Vision segmentation."""
        if cv2 is None or np is None:
            return []
        extracted_pins = []

        # Render high-res image
        pix = page.get_pixmap(dpi=self.dpi)
        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
        if pix.n == 4:
            img = cv2.cvtColor(img, cv2.COLOR_RGBA2BGR)
        else:
            img = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)

        hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
        annotated_img = img.copy()

        # 1. Red Masks (Subject Callouts / Pins - handles deep, standard, and bright red)
        red_mask1 = cv2.inRange(hsv, np.array([0, 50, 60]), np.array([12, 255, 255]))
        red_mask2 = cv2.inRange(hsv, np.array([165, 50, 60]), np.array([180, 255, 255]))
        red_mask = cv2.bitwise_or(red_mask1, red_mask2)

        # 2. Blue Mask (Comparable Pins / Callouts - solid blue, light sky blue, and blue borders)
        blue_mask1 = cv2.inRange(hsv, np.array([88, 30, 50]), np.array([138, 255, 255]))
        blue_mask2 = cv2.inRange(hsv, np.array([80, 25, 90]), np.array([105, 180, 255]))
        blue_mask = cv2.bitwise_or(blue_mask1, blue_mask2)

        # 3. Green Mask (Rental Pins / Callouts - Sat>=55 captures darker green callouts while eliminating map water)
        green_mask = cv2.inRange(hsv, np.array([35, 55, 50]), np.array([85, 255, 255]))

        # 4. Orange / Amber Mask (Rental & Comp Cards - e.g. Alabama map style)
        orange_mask = cv2.inRange(hsv, np.array([10, 80, 80]), np.array([26, 255, 255]))

        # 5. Teal / Cyan Mask (Listings & Comps - e.g. Alabama map style)
        teal_mask = cv2.inRange(hsv, np.array([80, 70, 70]), np.array([98, 255, 255]))

        # 6. Pastel Yellow / Cream Mask (Sales Comps - e.g. Greenport map style)
        yellow_mask = cv2.inRange(hsv, np.array([18, 15, 180]), np.array([45, 130, 255]))

        # 7. Pastel Purple / Lavender Mask (Sales Comps - e.g. Greenport map style)
        purple_mask = cv2.inRange(hsv, np.array([105, 15, 170]), np.array([165, 130, 255]))

        # 8. Pastel / Muted Green Mask (Rental Comps - e.g. Greenport & sage green map styles)
        pastel_green_mask = cv2.inRange(hsv, np.array([35, 15, 50]), np.array([88, 160, 255]))

        # 9. White / Light Gray Cards (Subject & White/Gray Card Pins)
        white_mask = cv2.inRange(hsv, np.array([0, 0, 185]), np.array([180, 42, 255]))

        # Scan all pin color masks on every map type (including Aerial/Satellite maps, which may also plot comparables)
        color_configs = [
            ("red", red_mask, (0, 0, 255)),
            ("blue", blue_mask, (255, 0, 0)),
            ("green", green_mask, (0, 180, 0)),
            ("orange", orange_mask, (0, 140, 255)),
            ("teal", teal_mask, (200, 200, 0)),
            ("yellow", yellow_mask, (0, 215, 255)),
            ("purple", purple_mask, (200, 50, 180)),
            ("green", pastel_green_mask, (0, 200, 100)),
            ("white", white_mask, (200, 200, 200)),
        ]

        pin_counter = 0
        base_name = os.path.splitext(os.path.basename(source_filename))[0]

        ocr_candidates = []
        seen_global_boxes = []
        morph_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))

        # Fast Primary Pass (for Location / Rental / Aerial Maps): Full-page OCR box clustering
        # Captures every callout card (Subject, Comps, Rentals, Listings) regardless of pointer tails or borders.
        full_page_pins_found = 0
        if True:
            try:
                ih, iw = img.shape[:2]
                # Crop white page margins so embedded landscape maps inside portrait pages get full OCR resolution
                gray_fp = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
                non_white = cv2.findNonZero((gray_fp < 245).astype(np.uint8))
                off_x, off_y = 0, 0
                map_roi = img
                if non_white is not None:
                    rx, ry, rw, rh = cv2.boundingRect(non_white)
                    if rw >= 150 and rh >= 150 and (rw * rh) < 0.90 * (iw * ih):
                        off_x = max(0, rx - 8)
                        off_y = max(0, ry - 8)
                        rx1 = min(iw, rx + rw + 8)
                        ry1 = min(ih, ry + rh + 8)
                        map_roi = img[off_y:ry1, off_x:rx1]

                rh_roi, rw_roi = map_roi.shape[:2]
                max_side = max(rw_roi, rh_roi)
                # Keep full-page OCR in RapidOCR's optimal resolution sweet spot (~950-1200 px max side)
                if max_side > 1250:
                    fp_scale = 1150.0 / float(max_side)
                    fp_img = cv2.resize(map_roi, (0, 0), fx=fp_scale, fy=fp_scale, interpolation=cv2.INTER_AREA)
                elif max_side < 800:
                    fp_scale = 950.0 / float(max_side)
                    fp_img = cv2.resize(map_roi, (0, 0), fx=fp_scale, fy=fp_scale, interpolation=cv2.INTER_CUBIC)
                else:
                    fp_scale = 1.0
                    fp_img = map_roi
                raw_fp_boxes = self.run_ocr_boxes(fp_img)

                fp_boxes = []
                for box, txt, conf in raw_fp_boxes:
                    if not txt or not box:
                        continue
                    xs = [pt[0] / fp_scale + off_x for pt in box]
                    ys = [pt[1] / fp_scale + off_y for pt in box]
                    bx0, by0, bx1, by1 = min(xs), min(ys), max(xs), max(ys)
                    norm_t = self.normalize_ocr_text(txt.strip())
                    fp_boxes.append({
                        "x0": bx0, "y0": by0, "x1": bx1, "y1": by1,
                        "w": max(1.0, bx1 - bx0), "h": max(1.0, by1 - by0),
                        "text": txt.strip(), "norm": norm_t,
                        "is_hdr": bool(re.search(r'\b(?:SUBJECT|COMPARABLE|COMP|CMP|RENTAL|LISTING)(?=\b|\d)', norm_t, re.I)),
                        "is_csz": bool(re.search(r'\b[A-Z]{2}\s*\d{5}\b', norm_t)),
                        "is_dist": bool(re.search(r'\b\d+(?:\.\d+)?\s*(?:miles?|mi)\b', norm_t, re.I)),
                    })

                # Also seed from PDF vector text blocks if full-page OCR returned very few boxes
                if len(fp_boxes) < 4:
                    vec_scale = self.dpi / 72.0
                    for blk in page.get_text("blocks") or []:
                        btxt = (blk[4] or "").strip()
                        if not btxt:
                            continue
                        bx0, by0, bx1, by1 = blk[0] * vec_scale, blk[1] * vec_scale, blk[2] * vec_scale, blk[3] * vec_scale
                        lines_blk = [ln.strip() for ln in btxt.splitlines() if ln.strip()]
                        lh = max(10.0, (by1 - by0) / max(1, len(lines_blk)))
                        for li, ln in enumerate(lines_blk):
                            norm_t = self.normalize_ocr_text(ln)
                            ly0 = by0 + li * lh
                            fp_boxes.append({
                                "x0": bx0, "y0": ly0, "x1": bx1, "y1": ly0 + lh,
                                "w": max(1.0, bx1 - bx0), "h": lh,
                                "text": ln, "norm": norm_t,
                                "is_hdr": bool(re.search(r'\b(?:SUBJECT|COMPARABLE|COMP|CMP|RENTAL|LISTING)\b', norm_t, re.I)),
                                "is_csz": bool(re.search(r'\b[A-Z]{2}\s+\d{5}\b', norm_t)),
                                "is_dist": bool(re.search(r'\b\d+(?:\.\d+)?\s*(?:miles?|mi)\b', norm_t, re.I)),
                            })

                # Sort top-to-bottom, left-to-right and cluster vertically stacked lines inside each callout card
                fp_boxes.sort(key=lambda b: (b["y0"], b["x0"]))
                roi_h = rh_roi if 'rh_roi' in locals() else ih
                roi_w = rw_roi if 'rw_roi' in locals() else iw
                max_y_gap = max(18.0, roi_h * 0.025)
                max_x_shift = max(32.0, roi_w * 0.045)
                clusters: List[List[Dict[str, Any]]] = []
                for b in fp_boxes:
                    b_is_st = bool(re.match(r'^\s*\d{1,6}\s+(?:[A-Za-z]|\d{1,3}(?:st|nd|rd|th)\b)', b["norm"], re.I)) and not re.search(r'\b(?:miles?|mi)\b', b["norm"], re.I)
                    best_cl = None
                    best_dist = 1e9
                    for cl in clusters:
                        # Never merge a second header, street line, CSZ line, or distance line into an existing card cluster
                        if b["is_hdr"] and any(item["is_hdr"] for item in cl):
                            continue
                        if b["is_csz"] and any(item.get("is_csz") for item in cl):
                            continue
                        if b["is_dist"] and any(item.get("is_dist") for item in cl):
                            continue
                        if b_is_st and any(bool(re.match(r'^\s*\d{1,6}\s+(?:[A-Za-z]|\d{1,3}(?:st|nd|rd|th)\b)', item["norm"], re.I)) and not re.search(r'\b(?:miles?|mi)\b', item["norm"], re.I) for item in cl):
                            continue
                        cl_x0 = min(item["x0"] for item in cl)
                        cl_x1 = max(item["x1"] for item in cl)
                        cl_y0 = min(item["y0"] for item in cl)
                        cl_y1 = max(item["y1"] for item in cl)
                        # Check vertical proximity and horizontal alignment/overlap
                        v_gap = max(0.0, b["y0"] - cl_y1, cl_y0 - b["y1"])
                        h_overlap = min(b["x1"], cl_x1) - max(b["x0"], cl_x0)
                        if v_gap <= max_y_gap and (h_overlap >= 0 or abs(b["x0"] - cl_x0) <= max_x_shift):
                            # Check card height stays bounded (< 18% of map ROI height)
                            if (max(cl_y1, b["y1"]) - min(cl_y0, b["y0"])) <= max(160.0, roi_h * 0.18):
                                dist = v_gap + abs(b["x0"] - cl_x0) * 0.3
                                if dist < best_dist:
                                    best_dist = dist
                                    best_cl = cl
                    if best_cl is not None:
                        best_cl.append(b)
                    else:
                        clusters.append([b])

                for cl in clusters:
                    cl.sort(key=lambda b: (b["y0"], b["x0"]))
                    cl_lines = [b["norm"] for b in cl]
                    cx0 = max(0, int(min(b["x0"] for b in cl)) - 14)
                    cy0 = max(0, int(min(b["y0"] for b in cl)) - 14)
                    cx1 = min(iw, int(max(b["x1"] for b in cl)) + 14)
                    cy1 = min(ih, int(max(b["y1"] for b in cl)) + 14)
                    cw, ch = max(1, cx1 - cx0), max(1, cy1 - cy0)

                    # Detect dominant border/card hue around cluster
                    color_counts = {
                        "red": int(cv2.countNonZero(red_mask[cy0:cy1, cx0:cx1])),
                        "blue": int(cv2.countNonZero(blue_mask[cy0:cy1, cx0:cx1])),
                        "green": int(cv2.countNonZero(green_mask[cy0:cy1, cx0:cx1])) + int(cv2.countNonZero(pastel_green_mask[cy0:cy1, cx0:cx1])),
                    }
                    best_col = max(color_counts, key=color_counts.get)
                    pin_color = best_col if color_counts[best_col] >= 25 else "white"
                    draw_color = (0, 0, 255) if pin_color == "red" else ((0, 180, 0) if pin_color == "green" else (255, 0, 0))

                    parsed_items = self.parse_pin_text(cl_lines, pin_color, map_type=map_type)
                    if not parsed_items:
                        continue

                    for parsed in parsed_items:
                        raw_txt = parsed.get("raw_text", "")
                        if re.search(r'\b(?:LENDER|CLIENT|BORROWER|APPRAISER|AMC\s*REG|PREPARED\s+FOR|FILE\s*NO|LOAN\s*NO|CASE\s*NO|COPYRIGHT|SOFTWARE)\b', raw_txt, re.I):
                            continue
                        is_sub = (parsed.get("item_type") == "Subject")
                        has_addr = bool(parsed.get("street") or parsed.get("address"))
                        has_dist = bool(parsed.get("distance") or parsed.get("proximity") or re.search(r'\b\d+(?:\.\d+)?\s*(?:mi|miles)\b', raw_txt, re.I))
                        has_price = bool(parsed.get("price") or re.search(r'[\$sS5]\d{1,3}(?:,\d{3})+', raw_txt))
                        has_hdr = bool(re.search(r'\b(?:Subject|Comp|Comparable|Rental|Listing|Sale)\b', parsed.get("label", "") or raw_txt, re.I))
                        if not is_sub and not has_addr:
                            continue
                        if not is_sub and not (has_hdr or has_dist or has_price):
                            continue

                        pin_counter += 1
                        parsed["source_file"] = os.path.basename(source_filename)
                        parsed["map_type"] = map_type
                        parsed["page_number"] = page_num
                        parsed["box_coords"] = f"x={cx0}, y={cy0}, w={cw}, h={ch}"
                        parsed["image_crop_path"] = ""
                        extracted_pins.append(parsed)
                        seen_global_boxes.append((cx0, cy0, cw, ch))
                        full_page_pins_found += 1

                        cv2.rectangle(annotated_img, (cx0, cy0), (cx1, cy1), draw_color, 2)
                        cv2.putText(annotated_img, f"{parsed['label'] or pin_color.upper()}", (cx0, max(20, cy0 - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, draw_color, 2, cv2.LINE_AA)
            except Exception:
                pass

        if full_page_pins_found >= 2:
            color_configs = []

        for color_name, mask, draw_color in color_configs:
            m_clean = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, morph_kernel)
            contours, _ = cv2.findContours(m_clean, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)

            cand_boxes = []
            for c in contours:
                x, y, w, h = cv2.boundingRect(c)
                if color_name == "white":
                    if w < 70 or h < 22 or (w * h) < 2000 or (w * h) > 250000:
                        continue
                    ar = w / float(h)
                    if not (0.8 <= ar <= 6.5):
                        continue
                else:
                    if 35 <= w <= 850 and 16 <= h <= 300 and 800 <= (w * h) <= 250000:
                        ar = w / float(h)
                        if not (0.60 <= ar <= 7.0):
                            continue
                    else:
                        continue
                cand_boxes.append((x, y, w, h))

            merged_boxes = []
            for b in sorted(cand_boxes, key=lambda b: (b[1], b[0])):
                x, y, w, h = b
                # Keep nearby callout cards (only suppress near-identical contours)
                if not any(abs(x - ex[0]) < 18 and abs(y - ex[1]) < 14 and abs(w - ex[2]) < 30 and abs(h - ex[3]) < 24 for ex in merged_boxes):
                    merged_boxes.append(b)

            # Prioritize callout-sized rectangles (60..520px wide, 28..200px tall) over giant map regions
            merged_boxes = sorted(
                merged_boxes,
                key=lambda b: (1 if (60 <= b[2] <= 520 and 28 <= b[3] <= 200) else 0, b[2] * b[3]),
                reverse=True
            )[:30]

            for x, y, w, h in merged_boxes:
                if any(abs(x - gx) < 15 and abs(y - gy) < 12 and abs(w - gw) < 25 and abs(h - gh) < 18 for gx, gy, gw, gh in seen_global_boxes):
                    continue
                eff_h = min(h, 150) if (w < 80 and h > 220) else h
                pad = 6
                y0, y1 = max(0, y - pad), min(img.shape[0], y + eff_h + pad)
                x0, x1 = max(0, x - pad), min(img.shape[1], x + w + pad)
                crop = img[y0:y1, x0:x1]

                if crop.shape[0] >= 12 and crop.shape[1] >= 12:
                    gray_c = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
                    edges = cv2.Canny(gray_c, 100, 200)
                    edge_ratio = cv2.countNonZero(edges) / float(crop.shape[0] * crop.shape[1])
                    if edge_ratio < 0.015:
                        continue

                ocr_crop = crop
                try:
                    crop_hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
                    card_white = cv2.inRange(crop_hsv, np.array([0, 0, 195]), np.array([180, 50, 255]))
                    card_contours, _ = cv2.findContours(card_white, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
                    if card_contours:
                        best_cc = max(card_contours, key=cv2.contourArea)
                        wx, wy, ww, wh = cv2.boundingRect(best_cc)
                        # Only sub-crop if white interior covers >= 45% of card so colored header bars aren't lost
                        if ww >= 45 and wh >= 24 and (ww * wh) >= 0.45 * (crop.shape[0] * crop.shape[1]):
                            wx0, wy0 = max(0, wx - 2), max(0, wy - 2)
                            wx1, wy1 = min(crop.shape[1], wx + ww + 2), min(crop.shape[0], wy + wh + 2)
                            ocr_crop = crop[wy0:wy1, wx0:wx1]
                except Exception:
                    ocr_crop = crop

                seen_global_boxes.append((x, y, w, h))
                crop_scaled = cv2.resize(ocr_crop, (0, 0), fx=2.5, fy=2.5, interpolation=cv2.INTER_CUBIC)
                ocr_candidates.append((color_name, draw_color, x, y, w, h, crop, crop_scaled))

        if len(ocr_candidates) > 1:
            with ThreadPoolExecutor(max_workers=min(4, os.cpu_count() or 2, len(ocr_candidates))) as pool:
                ocr_results_list = list(pool.map(lambda c: self.run_ocr(c[7]), ocr_candidates))
        elif ocr_candidates:
            ocr_results_list = [self.run_ocr(ocr_candidates[0][7])]
        else:
            ocr_results_list = []

        for (color_name, draw_color, x, y, w, h, crop, _), ocr_results in zip(ocr_candidates, ocr_results_list):
            lines = [t for t, _ in ocr_results]
            if not lines:
                continue

            parsed_items = self.parse_pin_text(lines, color_name, map_type=map_type)
            if not parsed_items:
                continue

            for parsed in parsed_items:
                raw_txt = parsed.get("raw_text", "")
                is_sub = (parsed.get("item_type") == "Subject")
                has_addr = bool(parsed.get("street") or parsed.get("address"))
                has_dist = bool(parsed.get("distance") or parsed.get("proximity") or re.search(r'\b\d+(?:\.\d+)?\s*(?:mi|miles)\b', raw_txt, re.I))
                has_price = bool(parsed.get("price") or re.search(r'[\$sS5]\d{1,3}(?:,\d{3})+', raw_txt))
                has_hdr = bool(re.search(r'\b(?:Subject|Comp|Comparable|Rental|Listing|Sale)\b', parsed.get("label", "") or raw_txt, re.I))

                st_val = (parsed.get("street") or "").strip()
                is_standalone_hwy = bool(not re.search(r'\d', st_val) and re.search(r'\b(?:interstate|highway|hwy|fwy|freeway|expressway|turnpike|parkway|pkwy|beltway)\b', st_val, re.I))
                letter_count = len(re.findall(r'[A-Za-z]', st_val))

                if not is_sub and (is_standalone_hwy or (st_val and letter_count < 3)) and not (has_hdr or has_price or has_dist):
                    continue

                if not is_sub and not has_addr:
                    continue
                if not is_sub and not (has_hdr or has_dist or has_price or color_name in ("blue", "yellow", "purple", "green")):
                    continue

                pin_counter += 1
                parsed["source_file"] = os.path.basename(source_filename)
                parsed["map_type"] = map_type
                parsed["page_number"] = page_num
                parsed["box_coords"] = f"x={x}, y={y}, w={w}, h={h}"

                crop_path = ""
                if self.save_images:
                    safe_label = re.sub(r'[^A-Za-z0-9_]+', '_', parsed['label'] or f'pin_{pin_counter}')
                    crop_filename = f"{base_name}_p{page_num}_{color_name}_{safe_label}.png"
                    crop_full_path = os.path.join(self.images_dir, crop_filename)
                    cv2.imwrite(crop_full_path, crop)
                    crop_path = crop_full_path

                parsed["image_crop_path"] = crop_path
                extracted_pins.append(parsed)

                cv2.rectangle(annotated_img, (x, y), (x + w, y + h), draw_color, 2)
                label_tag = f"{parsed['label'] or color_name.upper()}"
                cv2.putText(annotated_img, label_tag, (x, max(20, y - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, draw_color, 2, cv2.LINE_AA)

        sub_pin = next((p for p in extracted_pins if p.get("item_type") == "Subject"), None)
        if sub_pin and not self._is_clean_street_val(sub_pin.get("street", "")):
            sub_pin["street"] = ""
            sub_pin["address"] = ""
        if not sub_pin or not self._is_clean_street_val(sub_pin.get("street", "")) or not sub_pin.get("city"):
            header_sub = self.extract_subject_from_page_header(page, map_type, page_num, source_filename)
            if header_sub:
                if not sub_pin:
                    extracted_pins.insert(0, header_sub)
                    sub_pin = header_sub
                else:
                    if header_sub.get("street") and not self._is_clean_street_val(sub_pin.get("street", "")):
                        sub_pin["street"] = header_sub["street"]
                    if header_sub.get("city") and not sub_pin.get("city"):
                        sub_pin["city"] = header_sub["city"]
                        sub_pin["state"] = header_sub["state"]
                        sub_pin["zipcode"] = header_sub["zipcode"]
                    if header_sub.get("address") and (not sub_pin.get("address") or not self._is_clean_street_val(sub_pin.get("street", ""))):
                        sub_pin["address"] = header_sub["address"]

        if sub_pin and sub_pin.get("city"):
            sub_city = sub_pin.get("city", "")
            sub_state = sub_pin.get("state", "")
            sub_zip = sub_pin.get("zipcode", "")
            for p in extracted_pins:
                if p.get("item_type") in ("Comparable", "Rental", "Listing"):
                    if not p.get("city") and sub_city:
                        p["city"] = sub_city
                        p["state"] = sub_state
                        p["zipcode"] = sub_zip
                        if p.get("street"):
                            p["address"] = f"{p['street']}, {sub_city}, {sub_state} {sub_zip}".strip()

        def parse_box_coords(box_str):
            m = re.findall(r'(\w+)=(\d+)', box_str or '')
            d = {k: int(v) for k, v in m}
            return d.get('x', 0), d.get('y', 0), d.get('w', 0), d.get('h', 0)

        deduped_pins = []
        for p in extracted_pins:
            px, py, pw, ph = parse_box_coords(p.get("box_coords", ""))
            p_addr = (p.get("street") or p.get("address") or "").strip().lower()
            p_lbl = (p.get("label") or "").strip().lower()
            p_item = p.get("item_type")

            matched_idx = -1
            for idx, ex in enumerate(deduped_pins):
                ex_x, ex_y, ex_w, ex_h = parse_box_coords(ex.get("box_coords", ""))
                ex_addr = (ex.get("street") or ex.get("address") or "").strip().lower()
                ex_lbl = (ex.get("label") or "").strip().lower()
                ex_item = ex.get("item_type")

                same_type = (p_item == ex_item)
                spatial_match = False
                if same_type and px and ex_x:
                    xi1, yi1 = max(px, ex_x), max(py, ex_y)
                    xi2, yi2 = min(px + pw, ex_x + ex_w), min(py + ph, ex_y + ex_h)
                    iw, ih = max(0, xi2 - xi1), max(0, yi2 - yi1)
                    inter = iw * ih
                    union = (pw * ph) + (ex_w * ex_h) - inter
                    iou = (inter / float(union)) if union > 0 else 0.0
                    if iou >= 0.40 or (abs(px - ex_x) < 32 and abs(py - ex_y) < 25):
                        spatial_match = True

                addr_match = False
                if same_type and p_addr and ex_addr and len(p_addr) > 5 and len(ex_addr) > 5:
                    p_num = re.findall(r'^\d+', p_addr)
                    ex_num = re.findall(r'^\d+', ex_addr)
                    if p_num and ex_num and p_num[0] == ex_num[0]:
                        p_words = set(re.findall(r'[a-z0-9]{2,}', p_addr)) - {'st', 'ave', 'rd', 'dr', 'ln', 'ct', 'blvd', 'way', 'pl', 'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'}
                        ex_words = set(re.findall(r'[a-z0-9]{2,}', ex_addr)) - {'st', 'ave', 'rd', 'dr', 'ln', 'ct', 'blvd', 'way', 'pl', 'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'}
                        same_miles = bool(p.get("miles") and ex.get("miles") and p.get("miles") == ex.get("miles"))
                        if same_miles or (p_words & ex_words):
                            addr_match = True

                label_match = (p_lbl and ex_lbl and p_lbl == ex_lbl and same_type and p_lbl not in ('comparable', 'rental', 'listing'))

                if spatial_match or addr_match or label_match:
                    matched_idx = idx
                    break

            if matched_idx >= 0:
                existing = deduped_pins[matched_idx]
                if not existing.get("distance") and p.get("distance"):
                    existing["distance"] = p.get("distance")
                    existing["miles"] = p.get("miles")
                    existing["proximity"] = p.get("proximity")
                if not existing.get("price") and p.get("price"):
                    existing["price"] = p.get("price")
                if not existing.get("apn") and p.get("apn"):
                    existing["apn"] = p.get("apn")
                if len(p.get("address") or "") > len(existing.get("address") or ""):
                    existing["address"] = p.get("address")
                if len(p.get("street") or "") > len(existing.get("street") or ""):
                    existing["street"] = p.get("street")
                if p.get("label") and (not existing.get("label") or existing.get("label") in ("Comparable", "Rental", "Listing")):
                    existing["label"] = p.get("label")
                if p.get("item_type") == "Rental" and existing.get("item_type") == "Comparable":
                    existing["item_type"] = "Rental"
                if p.get("item_type") == "Listing" and existing.get("item_type") in ("Comparable", "Rental"):
                    existing["item_type"] = "Listing"
                if p.get("item_type") == "Subject":
                    existing["item_type"] = "Subject"
                    existing["label"] = "Subject"
            else:
                deduped_pins.append(p)

        has_sub = any(p.get("item_type") == "Subject" for p in deduped_pins)
        if not has_sub or map_type == "Aerial Map":
            header_sub = self.extract_subject_from_page_header(page, map_type, page_num, source_filename)
            if header_sub:
                if not has_sub:
                    deduped_pins.insert(0, header_sub)
                elif map_type == "Aerial Map":
                    sub_p = next((p for p in deduped_pins if p.get("item_type") == "Subject"), None)
                    if sub_p:
                        if header_sub.get("street") and not sub_p.get("street"):
                            sub_p["street"] = header_sub["street"]
                        if header_sub.get("city") and not sub_p.get("city"):
                            sub_p["city"] = header_sub["city"]
                            sub_p["state"] = header_sub["state"]
                            sub_p["zipcode"] = header_sub["zipcode"]
                        if header_sub.get("address"):
                            sub_p["address"] = header_sub["address"]

        def comp_sort_key(p):
            if p.get("item_type") == "Subject":
                return (0, 0)
            it_rank = 1 if p.get("item_type") == "Comparable" else (2 if p.get("item_type") == "Rental" else 3)
            m = re.search(r'\d+', p.get("label", ""))
            return (it_rank, int(m.group(0)) if m else 99)

        deduped_pins.sort(key=comp_sort_key)

        if self.save_images and deduped_pins:
            annotated_filename = f"{base_name}_p{page_num}_{re.sub(r'[^A-Za-z0-9_]+', '_', map_type)}_annotated.png"
            annotated_path = os.path.join(self.images_dir, annotated_filename)
            cv2.imwrite(annotated_path, annotated_img)
        return deduped_pins

    def _rescue_missing_map_pins(
        self,
        page,
        page_num: int,
        map_type: str,
        source_filename: str,
        existing_pins: List[Dict[str, Any]],
        target_refs: List[Tuple[Dict[str, Any], bool]],
        subject_csz: Optional[Dict[str, str]] = None,
    ) -> List[Dict[str, Any]]:
        """
        Second-pass map extraction for comparables/rentals missed by HSV contour segmentation
        (e.g., overlapping pins, adjacent addresses on the same street, muted card colors).
        Scans PDF vector text blocks first and falls back to full-page OCR boxes once per page.
        Only adds pins that genuinely appear in the map page's vector text or OCR output.
        """
        if not page or not target_refs:
            return []

        STREET_STOP = {
            "n", "s", "e", "w", "ne", "nw", "se", "sw", "north", "south", "east", "west",
            "st", "street", "ave", "avenue", "rd", "road", "dr", "drive", "ln", "lane",
            "ct", "court", "blvd", "boulevard", "way", "pl", "place", "cir", "circle",
            "ter", "terrace", "pkwy", "parkway", "tr", "trail", "hwy", "highway", "loop", "run",
        }

        def _norm_ocr_digits(tok: str) -> str:
            return tok.translate(str.maketrans({"o": "0", "O": "0", "i": "1", "I": "1", "l": "1", "s": "5", "S": "5", "b": "8", "B": "8"}))

        def _ref_signature(ref: Dict[str, Any]) -> Tuple[str, List[str]]:
            raw_addr = (ref.get("street") or ref.get("address") or "").strip()
            split_st = self._split_full_address(raw_addr).get("street") or raw_addr
            clean_st = split_st.split(",")[0].strip().lower()
            m_hn = re.match(r"^\s*(\d{1,6})\b", clean_st)
            h_num = m_hn.group(1) if m_hn else ""
            after_hn = clean_st[m_hn.end():].strip() if m_hn else clean_st
            words = [w for w in re.findall(r"[a-z]{3,}", after_hn) if w not in STREET_STOP]
            if not words:
                words = [w for w in re.findall(r"\b\d{1,3}(?:st|nd|rd|th)\b", after_hn)]
            if not words:
                words = [w for w in re.findall(r"[a-z]{2,}", after_hn) if w not in STREET_STOP]
            return h_num, words

        def _already_detected(ref: Dict[str, Any], is_rental: bool) -> bool:
            h_num, s_words = _ref_signature(ref)
            if not h_num:
                return True
            for p in existing_pins:
                if p.get("is_synthesized"):
                    continue
                if (p.get("item_type") == "Rental") != bool(is_rental):
                    continue
                p_txt = f"{p.get('street', '')} {p.get('address', '')}".lower()
                if re.search(rf"\b{re.escape(h_num)}\b", p_txt):
                    if not s_words or any(sw in p_txt or difflib.SequenceMatcher(None, sw, wt).ratio() >= 0.72 for sw in s_words for wt in re.findall(r"[a-z0-9]{2,}", p_txt)):
                        return True
            return False

        missing_targets = [(ref, is_r) for ref, is_r in target_refs if not _already_detected(ref, is_r)]
        if not missing_targets:
            return []

        rescue_dpi = max(getattr(self, "dpi", 200) or 200, 250)
        scale = rescue_dpi / 72.0

        # Collect vector text boxes first (0 OCR cost if map callouts are vector text)
        text_boxes: List[Tuple[float, float, float, float, str]] = []
        try:
            for blk in page.get_text("blocks") or []:
                bx0, by0, bx1, by1, btxt = blk[0], blk[1], blk[2], blk[3], (blk[4] or "").strip()
                if btxt and not re.search(r"^(?:LOCATION\s+MAP|RENTALS?\s+MAP|AERIAL\s+MAP|Page\s+\d+)\b", btxt, re.I):
                    for line in [ln.strip() for ln in btxt.splitlines() if ln.strip()]:
                        text_boxes.append((bx0 * scale, by0 * scale, bx1 * scale, by1 * scale, line))
        except Exception:
            pass

        ocr_boxes_loaded = False
        tile_boxes_loaded = False
        highres_boxes_loaded = False
        cached_r_roi = None
        cached_r_ox = 0
        cached_r_oy = 0

        def _load_full_page_ocr():
            nonlocal ocr_boxes_loaded, cached_r_roi, cached_r_ox, cached_r_oy
            if ocr_boxes_loaded:
                return
            ocr_boxes_loaded = True
            if cv2 is None or np is None:
                return
            try:
                pix = page.get_pixmap(dpi=rescue_dpi)
                img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
                if pix.n == 4:
                    img = cv2.cvtColor(img, cv2.COLOR_RGBA2BGR)
                else:
                    img = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
                r_ih, r_iw = img.shape[:2]
                r_gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
                r_nw = cv2.findNonZero((r_gray < 245).astype(np.uint8))
                r_ox, r_oy = 0, 0
                r_roi = img
                if r_nw is not None:
                    rx, ry, rw, rh = cv2.boundingRect(r_nw)
                    if rw >= 150 and rh >= 150 and (rw * rh) < 0.90 * (r_iw * r_ih):
                        r_ox = max(0, rx - 8)
                        r_oy = max(0, ry - 8)
                        r_roi = img[r_oy:min(r_ih, ry + rh + 8), r_ox:min(r_iw, rx + rw + 8)]
                cached_r_roi, cached_r_ox, cached_r_oy = r_roi, r_ox, r_oy
                r_max = max(r_roi.shape[1], r_roi.shape[0])
                if r_max > 1250:
                    r_scale = 1150.0 / float(max(1, r_max))
                    ocr_img = cv2.resize(r_roi, (0, 0), fx=r_scale, fy=r_scale, interpolation=cv2.INTER_AREA)
                else:
                    r_scale = 1.0
                    ocr_img = r_roi
                for box, txt, _conf in self.run_ocr_boxes(ocr_img):
                    if not txt or not box:
                        continue
                    xs = [pt[0] / r_scale + r_ox for pt in box]
                    ys = [pt[1] / r_scale + r_oy for pt in box]
                    text_boxes.append((min(xs), min(ys), max(xs), max(ys), txt.strip()))
            except Exception:
                pass

        def _load_tile_ocr():
            nonlocal tile_boxes_loaded
            if tile_boxes_loaded or cached_r_roi is None:
                return
            tile_boxes_loaded = True
            try:
                th, tw = cached_r_roi.shape[:2]
                mid_x, mid_y = tw // 2, th // 2
                pad_x, pad_y = int(tw * 0.08), int(th * 0.08)
                quads = [
                    (0, 0, min(tw, mid_x + pad_x), min(th, mid_y + pad_y)),
                    (max(0, mid_x - pad_x), 0, tw, min(th, mid_y + pad_y)),
                    (0, max(0, mid_y - pad_y), min(tw, mid_x + pad_x), th),
                    (max(0, mid_x - pad_x), max(0, mid_y - pad_y), tw, th),
                ]
                for qx0, qy0, qx1, qy1 in quads:
                    tile = cached_r_roi[qy0:qy1, qx0:qx1]
                    if tile.size == 0:
                        continue
                    tmax = max(tile.shape[1], tile.shape[0])
                    tscale = (1300.0 / float(tmax)) if tmax > 1450 else 1.0
                    t_img = cv2.resize(tile, (0, 0), fx=tscale, fy=tscale, interpolation=cv2.INTER_AREA) if tscale != 1.0 else tile
                    for box, txt, _conf in self.run_ocr_boxes(t_img):
                        if not txt or not box:
                            continue
                        xs = [pt[0] / tscale + cached_r_ox + qx0 for pt in box]
                        ys = [pt[1] / tscale + cached_r_oy + qy0 for pt in box]
                        text_boxes.append((min(xs), min(ys), max(xs), max(ys), txt.strip()))
            except Exception:
                pass

        def _load_highres_tile_ocr():
            nonlocal highres_boxes_loaded
            if highres_boxes_loaded or cv2 is None or np is None:
                return
            highres_boxes_loaded = True
            try:
                hp_dpi = 360
                hp_pix = page.get_pixmap(dpi=hp_dpi)
                hp_img = np.frombuffer(hp_pix.samples, dtype=np.uint8).reshape(hp_pix.height, hp_pix.width, hp_pix.n)
                if hp_pix.n == 4:
                    hp_img = cv2.cvtColor(hp_img, cv2.COLOR_RGBA2BGR)
                else:
                    hp_img = cv2.cvtColor(hp_img, cv2.COLOR_RGB2BGR)
                hp_ih, hp_iw = hp_img.shape[:2]
                hp_gray = cv2.cvtColor(hp_img, cv2.COLOR_BGR2GRAY)
                # Trim sparse header/footer bands by row ink density to isolate the map canvas
                row_ink = (hp_gray < 240).mean(axis=1)
                dense_rows = np.where(row_ink >= 0.12)[0]
                if len(dense_rows) > 100:
                    hy0 = max(0, int(dense_rows[0]) - 10)
                    hy1 = min(hp_ih, int(dense_rows[-1]) + 10)
                else:
                    hy0, hy1 = 0, hp_ih
                col_ink = (hp_gray[hy0:hy1, :] < 240).mean(axis=0)
                dense_cols = np.where(col_ink >= 0.08)[0]
                if len(dense_cols) > 100:
                    hx0 = max(0, int(dense_cols[0]) - 10)
                    hx1 = min(hp_iw, int(dense_cols[-1]) + 10)
                else:
                    hx0, hx1 = 0, hp_iw
                hp_roi = hp_img[hy0:hy1, hx0:hx1]
                rh, rw = hp_roi.shape[:2]
                pad_x, pad_y = int(rw * 0.06), int(rh * 0.06)
                cols = [(0, rw // 2 + pad_x), (max(0, rw // 2 - pad_x), rw)]
                rows = [
                    (0, rh // 3 + pad_y),
                    (max(0, rh // 3 - pad_y), min(rh, (2 * rh) // 3 + pad_y)),
                    (max(0, (2 * rh) // 3 - pad_y), rh),
                ]
                coord_scale = float(rescue_dpi) / float(hp_dpi)
                for qy0, qy1 in rows:
                    for qx0, qx1 in cols:
                        tile = hp_roi[qy0:qy1, qx0:qx1]
                        if tile.size == 0:
                            continue
                        for box, txt, _conf in self.run_ocr_boxes(tile):
                            if not txt or not box:
                                continue
                            xs = [(pt[0] + hx0 + qx0) * coord_scale for pt in box]
                            ys = [(pt[1] + hy0 + qy0) * coord_scale for pt in box]
                            text_boxes.append((min(xs), min(ys), max(xs), max(ys), txt.strip()))
            except Exception:
                pass

        OCR_CONFUSABLE_PAIRS = {
            ('6', '8'), ('8', '6'), ('3', '8'), ('8', '3'), ('0', '8'), ('8', '0'),
            ('5', '6'), ('6', '5'), ('1', '7'), ('7', '1'), ('2', '7'), ('7', '2'),
            ('0', '6'), ('6', '0'), ('9', '8'), ('8', '9'), ('3', '5'), ('5', '3'),
        }

        def _house_num_in_text(h_num: str, txt: str) -> bool:
            if not h_num or not txt:
                return False
            norm_txt = self.normalize_ocr_text(txt)
            for candidate_str in (txt, norm_txt):
                if re.search(rf"\b{re.escape(h_num)}\b", candidate_str):
                    return True
                for tok in re.findall(r"[0-9A-Za-z]{2,18}", candidate_str):
                    m_lead = re.match(r"^([0-9OoIilLSsBb]+)", tok)
                    if not m_lead:
                        continue
                    norm_tok = _norm_ocr_digits(m_lead.group(1))
                    if norm_tok == h_num:
                        return True
                    if len(norm_tok) == len(h_num):
                        diffs = [(a, b) for a, b in zip(norm_tok, h_num) if a != b]
                        if len(diffs) == 1 and (len(h_num) >= 4 or diffs[0] in OCR_CONFUSABLE_PAIRS):
                            return True
            return False

        def _street_word_in_text(s_words: List[str], txt: str) -> bool:
            if not s_words:
                return True
            t_low = self.normalize_ocr_text(txt).lower()
            alpha_tokens = re.findall(r"[a-z0-9]{2,}", t_low)
            for sw in s_words:
                if sw in t_low:
                    return True
                if any(difflib.SequenceMatcher(None, sw, at).ratio() >= 0.72 for at in alpha_tokens):
                    return True
            return False

        def _find_matching_cluster(h_num: str, s_words: List[str], expect_rental: Optional[bool] = None):
            fallback_match = None
            for idx, (x0, y0, x1, y1, txt) in enumerate(text_boxes):
                if not _house_num_in_text(h_num, txt):
                    continue
                cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
                # Collect nearby boxes in the same card (tighter vertical bounds to avoid neighboring cards)
                nearby = []
                for jdx, (nx0, ny0, nx1, ny1, ntxt) in enumerate(text_boxes):
                    ncx, ncy = (nx0 + nx1) / 2.0, (ny0 + ny1) / 2.0
                    if abs(ncx - cx) <= 220 and -75 <= (ncy - cy) <= 95:
                        nearby.append((ny0, nx0, nx1, ny1, ntxt))
                nearby.sort(key=lambda b: (round(b[0] / 12.0), b[1]))
                # Trim any lines that sit above this card's own header line (belonging to an adjacent card above)
                anchor_pos = next((k for k, b in enumerate(nearby) if _house_num_in_text(h_num, b[4])), -1)
                if anchor_pos > 0:
                    hdr_re = re.compile(r'\b(?:SUBJECT|COMPARABLE|COMP|CMP|RENTAL|RENT[,\s]*AL|LISTING|SALE)\b', re.I)
                    last_hdr_before = max((k for k in range(anchor_pos) if hdr_re.search(self.normalize_ocr_text(nearby[k][4]))), default=-1)
                    if last_hdr_before >= 0:
                        nearby = nearby[last_hdr_before:]
                        anchor_pos -= last_hdr_before
                    # Also trim any lines after a subsequent header below the anchor
                    next_hdr_after = next((k for k in range(anchor_pos + 1, len(nearby)) if hdr_re.search(self.normalize_ocr_text(nearby[k][4]))), -1)
                    if next_hdr_after >= 0:
                        nearby = nearby[:next_hdr_after]
                cluster_txt = " ".join(b[4] for b in nearby)
                if _street_word_in_text(s_words, cluster_txt):
                    if expect_rental is not None:
                        cl_is_rental = bool(re.search(r'\b(?:RENTAL|RENT)\b', cluster_txt, re.I)) and not bool(re.search(r'\b(?:COMPARABLE|COMP|SALE|LISTING)\b', cluster_txt, re.I))
                        cl_is_comp = bool(re.search(r'\b(?:COMPARABLE|COMP|SALE|LISTING)\b', cluster_txt, re.I))
                        if expect_rental and cl_is_rental:
                            return nearby, (x0, y0, x1, y1), txt
                        if (not expect_rental) and cl_is_comp:
                            return nearby, (x0, y0, x1, y1), txt
                        if fallback_match is None and not ((expect_rental and cl_is_comp) or ((not expect_rental) and cl_is_rental)):
                            fallback_match = (nearby, (x0, y0, x1, y1), txt)
                    else:
                        return nearby, (x0, y0, x1, y1), txt
            return fallback_match

        rescued: List[Dict[str, Any]] = []
        for ref, is_rental in missing_targets:
            h_num, s_words = _ref_signature(ref)
            if not h_num:
                continue
            match = _find_matching_cluster(h_num, s_words, expect_rental=is_rental)
            if not match and not ocr_boxes_loaded:
                _load_full_page_ocr()
                match = _find_matching_cluster(h_num, s_words, expect_rental=is_rental)
            if not match and not tile_boxes_loaded:
                _load_tile_ocr()
                match = _find_matching_cluster(h_num, s_words, expect_rental=is_rental)
            if not match and not highres_boxes_loaded:
                _load_highres_tile_ocr()
                match = _find_matching_cluster(h_num, s_words, expect_rental=is_rental)
            if not match:
                continue

            nearby, anchor_box, anchor_txt = match
            cluster_lines = [b[4] for b in nearby]
            pin_color = "green" if is_rental else "blue"
            parsed_list = self.parse_pin_text(
                cluster_lines,
                pin_color,
                subject_csz=subject_csz,
                map_type=("Rentals Map" if is_rental else map_type),
            )

            picked = None
            for cand in parsed_list:
                c_txt = f"{cand.get('street', '')} {cand.get('address', '')} {cand.get('raw_text', '')}"
                if _house_num_in_text(h_num, c_txt):
                    picked = cand
                    break

            if not picked:
                # Extract clean street directly from the matching OCR/vector line on the map
                st_line = self.normalize_ocr_text(anchor_txt)
                m_st = re.search(rf"({re.escape(h_num)}\s+[A-Za-z0-9#\s.,'-]+)", st_line)
                extracted_street = (m_st.group(1).strip() if m_st else st_line).split(",")[0].strip()
                extracted_street = re.sub(r"\s+\d+(?:\.\d+)?\s*(?:miles?|mi)\b.*$", "", extracted_street, flags=re.I).strip()
                if not extracted_street or not _house_num_in_text(h_num, extracted_street):
                    continue
                cluster_joined = " ".join(self.normalize_ocr_text(l) for l in cluster_lines)
                m_prox = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*(?:miles?|mi)(?:\s*(NE|NW|SE|SW|North|South|East|West|N|S|E|W)\b)?", cluster_joined, re.I)
                prox = f"{m_prox.group(1)} miles {(m_prox.group(2) or '').upper()}".strip() if m_prox else ""
                m_price = re.search(r"(\$[0-9]{1,3}(?:,[0-9]{3})+)", cluster_joined)
                price = m_price.group(1) if m_price else ""
                city = (subject_csz or {}).get("city", "")
                state = (subject_csz or {}).get("state", "")
                zipcode = (subject_csz or {}).get("zipcode", "")
                full_addr = f"{extracted_street}, {city}, {state} {zipcode}".strip(", ") if (city and state) else extracted_street
                cnum = ref.get("comp_num")
                picked = {
                    "item_type": "Rental" if is_rental else "Comparable",
                    "label": (f"Rental #{cnum}" if is_rental else f"Comparable #{cnum}") if cnum else ("Rental" if is_rental else "Comparable"),
                    "street": extracted_street,
                    "city": city,
                    "state": state,
                    "zipcode": zipcode,
                    "address": full_addr,
                    "distance": f"{m_prox.group(1)} miles" if m_prox else "",
                    "miles": m_prox.group(1) if m_prox else "",
                    "direction": (m_prox.group(2) or "").upper() if m_prox else "",
                    "proximity": prox,
                    "price": price,
                    "apn": "",
                    "raw_text": cluster_joined,
                }

            cnum = ref.get("comp_num")
            if is_rental:
                picked["item_type"] = "Rental"
                if cnum:
                    picked["label"] = f"Rental #{cnum}"
            elif not picked.get("item_type") == "Subject":
                picked["item_type"] = "Comparable"
                if cnum:
                    picked["label"] = f"Comparable #{cnum}"

            bx0 = int(min(b[1] for b in nearby)) if nearby else int(anchor_box[0])
            by0 = int(min(b[0] for b in nearby)) if nearby else int(anchor_box[1])
            bx1 = int(max(b[2] for b in nearby)) if nearby else int(anchor_box[2])
            by1 = int(max(b[3] for b in nearby)) if nearby else int(anchor_box[3])
            picked["source_file"] = os.path.basename(source_filename)
            picked["map_type"] = map_type
            picked["page_number"] = page_num
            picked["box_coords"] = f"x={bx0}, y={by0}, w={max(1, bx1 - bx0)}, h={max(1, by1 - by0)}"
            picked["detected_on_map"] = True
            picked["matched_via"] = "map_full_page_ocr"
            rescued.append(picked)

        return rescued

    def extract_subject_from_page_header(self, page, map_type: str, page_num: int, source_filename: str) -> Optional[Dict[str, Any]]:
        """
        Extracts Subject Property and Address strictly from the map exhibit page header
        and layout blocks. Especially vital for Aerial Maps which focus entirely on Subject.
        """
        blocks = page.get_text("blocks")
        street = ""
        city = ""
        state = ""
        zipcode = ""
        borrower = ""

        for b in blocks:
            if b[1] < 130:
                for l in [line.strip() for line in b[4].split('\n') if line.strip()]:
                    m_addr = re.search(r'Property\s+Address:\s*(.+)', l, re.I)
                    if m_addr and not street:
                        street = m_addr.group(1).strip()
                    m_city = re.search(r'City:\s*(.+)', l, re.I)
                    if m_city and not city:
                        city = m_city.group(1).strip()
                    m_st = re.search(r'State:\s*([A-Za-z]{2})', l, re.I)
                    if m_st and not state:
                        state = m_st.group(1).upper()
                    m_zip = re.search(r'Zip(?:code)?:\s*([0-9]{5}(?:-[0-9]{4})?)', l, re.I)
                    if m_zip and not zipcode:
                        zipcode = m_zip.group(1).strip()
                    m_bor = re.search(r'Borrower:\s*(.+)', l, re.I)
                    if m_bor and not borrower:
                        borrower = m_bor.group(1).strip()

        if not (street and city and state and zipcode):
            _org_re = re.compile(r'\b(?:LLC|L\.L\.C\.|INC|CORP|LP|LLP|TRUST|BANK|FUNDING|MORTGAGE|LENDING|HOLDINGS|ENTERPRISES)\b', re.I)
            for b in blocks:
                if b[1] < 140:
                    b_lines = [line.strip() for line in b[4].split('\n') if line.strip()]
                    for idx, l in enumerate(b_lines):
                        if re.match(r'^[0-9]{1,6}(?:-[0-9]{1,6})?\s+[A-Za-z0-9\s.,\'-]+$', l) and not _org_re.search(l) and not street:
                            sub_st = ""
                            sub_zip = ""
                            for sub_l in b_lines[idx+1:idx+6]:
                                if re.match(r'^[A-Z]{2}$', sub_l) and not sub_st:
                                    sub_st = sub_l
                                elif re.match(r'^[0-9]{5}(?:-[0-9]{4})?$', sub_l) and not sub_zip:
                                    sub_zip = sub_l
                            if sub_st or sub_zip:
                                street = l
                                state = state or sub_st
                                zipcode = zipcode or sub_zip
                                if idx + 1 < len(b_lines) and b_lines[idx+1] != state and not re.match(r'^\d', b_lines[idx+1]):
                                    city = city or b_lines[idx+1]
                                break

        if not (street and city and state and zipcode):
            _org_re2 = re.compile(r'\b(?:LLC|L\.L\.C\.|INC|CORP|LP|LLP|TRUST|BANK|FUNDING|MORTGAGE|LENDING|HOLDINGS|ENTERPRISES)\b', re.I)
            for b in blocks:
                if b[1] < 130:
                    for l in [line.strip() for line in b[4].split('\n') if line.strip()]:
                        if re.match(r'^[0-9]{5}(?:-[0-9]{4})?$', l) and not zipcode:
                            zipcode = l
                        elif re.match(r'^[A-Z]{2}$', l) and not state:
                            state = l
                        elif re.search(r'^[0-9]{1,6}(?:-[0-9]{1,6})?\s+[A-Za-z0-9\s.,\'-]+', l) and not _org_re2.search(l) and not street:
                            if not any(k in l.upper() for k in ['AERIAL', 'MAP', 'BORROWER', 'FILE', 'PROPERTY', 'CASE', 'LENDER', 'ADDENDUM', 'LOCATION', 'PLAT', 'FLOOD', 'RENTAL']):
                                street = l
                        elif re.match(r'^[A-Za-z\s.-]+$', l) and len(l) > 2 and not _org_re2.search(l) and not city:
                            if not any(k in l.upper() for k in ['AERIAL', 'MAP', 'BORROWER', 'FILE', 'PROPERTY', 'CASE', 'CITY', 'STATE', 'ZIP', 'LENDER', 'ADDENDUM', 'LOCATION', 'PLAT', 'FLOOD', 'RENTAL', 'TOTAL', 'APPRAISAL']):
                                city = l

        if street or (city and state):
            full_addr = f"{street}, {city}, {state} {zipcode}".strip(', ')
            return {
                "item_type": "Subject",
                "label": "Subject",
                "street": street,
                "city": city,
                "state": state,
                "zipcode": zipcode,
                "address": full_addr,
                "distance": "0.00 miles",
                "miles": "0.00",
                "direction": "",
                "proximity": "0.00 mi (Base)",
                "price": "",
                "raw_text": f"Subject: {full_addr}",
                "source_file": os.path.basename(source_filename),
                "map_type": map_type,
                "page_number": page_num,
                "box_coords": "Page Header Banner",
                "image_crop_path": ""
            }
        return None

    def process_file(self, file_path: str) -> List[Dict[str, Any]]:
        """Processes an individual appraisal file (PDF or XML)."""
        print(f"\n==================================================")
        print(f"Processing: {os.path.basename(file_path)}")
        print(f"==================================================")

        try:
            doc, is_xml_embedded = self.get_pdf_doc(file_path)
        except Exception as e:
            print(f"Error opening {file_path}: {e}")
            return []

        doc_type = "MISMO XML (Embedded PDF)" if is_xml_embedded else "Standard PDF"
        print(f"File Type: {doc_type} | Total Pages: {len(doc)}")

        map_pages = self.detect_map_pages(doc)
        if not map_pages:
            print("No dedicated map pages detected in document.")
            return []

        print(f"Detected {len(map_pages)} Map Exhibit Pages:")
        for mp in map_pages:
            print(f"  * Page {mp['page_number']}: {mp['map_type']}")

        all_file_pins = []
        for mp in map_pages:
            print(f"\n--- Segmenting & Reading Page {mp['page_number']} ({mp['map_type']}) ---")
            pins = self.process_map_page(mp["page_obj"], mp["page_number"], mp["map_type"], file_path)
            print(f"Extracted {len(pins)} pin callouts:")
            for p in pins:
                lbl = p['label'] or p['item_type']
                addr = p['address'] or '(Address not detected)'
                prox = p['proximity'] or '(No distance/direction)'
                print(f"   [{p['item_type'].upper()}] {lbl} | {addr} | {prox}")
            all_file_pins.extend(pins)

        return all_file_pins

    def detect_comp_photo_pages(self, doc) -> List[Dict[str, Any]]:
        """Identifies pages containing Comparable and Rental Photographs and associated metadata."""
        comp_pages = []
        for p_idx, page in enumerate(doc):
            txt = (page.get_text() or "").upper()
            header_sample = txt[:900]
            if any(m in header_sample[:450] for m in [
                "LOCATION MAP", "AERIAL MAP", "RENTAL MAP", "SALES COMPARISON MAP",
                "COMPARABLE MAP", "COMPARABLE SALES MAP", "PLAT MAP", "FLOOD MAP"
            ]):
                continue
            if any(k in header_sample for k in [
                "COMPARABLE PHOTO", "COMPARABLE PROPERTY", "FORM PICPIX",
                "COMPARABLES PHOTO", "COMPARABLE SALES PHOTO", "ADDITIONAL COMPARABLE",
                "COMPARABLE SALE", "COMPARABLE LISTING",
                "RENTAL PHOTO", "RENTAL PROPERTY PHOTO", "RENTALS PHOTO", "FORM DLSTRNT",
                "COMPARABLE RENTAL", "RENTAL COMPARABLE", "RENTAL ADDENDUM", "RENTAL PROPERTY",
                "RENT SCHEDULE PHOTO", "RENTAL COMP",
                "SALES COMPARISON", "COMPARABLE SALES", "COMPARABLE PROPERTIES", "COMPARABLE EXHIBIT",
                "RENTAL INFORMATION", "RENTAL ANALYSIS", "MARKET RENT", "RENTAL EXHIBIT"
            ]) or (
                re.search(r'\b(?:RENTAL|COMPARABLE)\s*#?\s*\d+\b', txt[:1200], re.I)
                and any(k in txt for k in ["PROXIMITY TO SUBJECT", "PROX. TO SUBJECT", "ADJ. MONTHLY RENT", "AGE/YEAR BUILT"])
                and "RENT SCHEDULE" not in header_sample
            ):
                comp_pages.append({
                    "page_number": p_idx + 1,
                    "page_obj": page
                })
        return comp_pages

    def extract_comp_photo_metadata(self, page, frame, body_blocks=None) -> Dict[str, Any]:
        """
        Extracts structured metadata for a comparable, rental, or subject photograph from photo addendum pages.
        Handles TOTAL by a la mode, ACI, ClickFORMS, Bradford, SFREP, etc.
        Extracts: title, comp_num, street, address, proximity, sale_price, monthly_rent, gla,
        total_rooms, bedrooms, bathrooms, location, view, site, quality, age, and raw metadata dictionary.
        Cross-references with document reference records for 100% address accuracy.
        """
        if body_blocks is None:
            blocks = page.get_text("blocks")
            body_blocks = [b for b in blocks if b[1] >= 25 and b[3] <= page.rect.height - 25]

        def _is_form_header_noise(b_item) -> bool:
            t_low = (b_item[4] or "").lower()
            return bool(re.search(r'\b(?:borrower|lender/?client|file\s*no\.?|loan\s*no\.?|case\s*no\.?|subject\s+property\s+address|property\s+address|appraiser|comparable\s+(?:property\s+)?photo\s+addendum|rental\s+photo\s+addendum)\b', t_low))

        right_blocks = [
            b for b in body_blocks
            if b[0] >= frame.x1 - 35 and b[1] >= frame.y0 - 25 and b[3] <= frame.y1 + 45 and not _is_form_header_noise(b)
        ]
        if not right_blocks:
            right_blocks = [
                b for b in body_blocks
                if b[1] >= frame.y1 - 15 and b[1] <= frame.y1 + 140
                and b[2] >= frame.x0 - 30 and b[0] <= frame.x1 + 30
                and not _is_form_header_noise(b)
            ]
        min_above_y = 95.0 if frame.y0 >= 100.0 else 25.0
        above_blocks = [
            b for b in body_blocks
            if b[1] >= min_above_y and b[3] >= max(25.0, frame.y0 - 42) and b[1] <= frame.y0 + 10
            and b[2] >= frame.x0 - 20 and b[0] <= frame.x1 + 20
            and not _is_form_header_noise(b)
        ]
        is_grid_thumb = frame.width <= 165 and frame.height <= 120
        if above_blocks and is_grid_thumb:
            right_blocks = above_blocks
        elif above_blocks:
            right_blocks = right_blocks + above_blocks if right_blocks else above_blocks

        def is_street_address_line(text: str) -> bool:
            t = text.strip()
            if not t:
                return False
            if not re.match(r'^\d{1,6}\s+[A-Za-z0-9#\.\'\-]', t):
                return False
            if re.match(r'^\$?[\d,]+(?:\.\d+)?$', t):
                return False
            t_lower = t.lower()
            if any(w in t_lower for w in [
                "mile", "sq ft", "sq.ft", "sf", "gla", "room", "bed", "bath",
                "res;", "q1", "q2", "q3", "q4", "q5", "q6",
                "c1", "c2", "c3", "c4", "c5", "c6", "total", "form", "alamode", "page"
            ]):
                return False
            words = re.findall(r'[A-Za-z]{2,}', t)
            return len(words) >= 1

        def is_city_state_zip_line(text: str) -> bool:
            t = text.strip()
            return bool(re.search(r'^[A-Za-z\s\.\-]+,\s*[A-Z]{2}(?:\s*\d{5}(?:-\d{4})?)?$', t))

        title = ""
        comp_num = None
        category = "General"
        is_subject = False
        is_rental = False
        is_comp = False
        is_listing_photo = False

        # Combine text blocks aligned on the same horizontal row so split labels like "COMPARABLE SALE #" + "1" stay together
        sorted_rb = sorted(right_blocks, key=lambda b: (round(b[1] / 10.0), b[0]))
        row_entries: List[List[Any]] = []
        for b in sorted_rb:
            b_lines = [ln.strip() for ln in b[4].split('\n') if ln.strip()]
            if not b_lines:
                continue
            lh = max(8.0, (b[3] - b[1]) / float(len(b_lines)))
            for li, ln_txt in enumerate(b_lines):
                ry = b[1] + li * lh
                matched_entry = next((re_item for re_item in row_entries if abs(re_item[0] - ry) <= 8.0), None)
                if matched_entry is not None and len(b_lines) == 1:
                    matched_entry[1] = f"{matched_entry[1]} {ln_txt}".strip()
                else:
                    row_entries.append([ry, ln_txt])
        merged_lines = [e[1] for e in row_entries]

        for line in merged_lines:
            m_sub = re.search(r'^(Subject\s+(?:Front|Rear|Street|Side|Garage|Exterior|Entry|Property))\b', line, re.I)
            if m_sub:
                title = m_sub.group(1).title()
                category = "Subject"
                is_subject = True
                break
            m_rent = re.search(r'^(?:Rental(?:\s+Comp(?:arable)?|\s+No\.?)?|Comparable\s+Rent(?:al)?)\s*#?\s*(\d+)', line, re.I)
            if m_rent:
                comp_num = int(m_rent.group(1))
                title = f"Rental {comp_num}"
                category = "Rental"
                is_rental = True
                break
            m_list = re.search(r'^(?:Comparable\s+)?Listing\s*#?\s*(\d+)', line, re.I)
            if m_list:
                comp_num = int(m_list.group(1))
                title = f"Listing {comp_num}"
                category = "Comparable"
                is_comp = True
                is_listing_photo = True
                break
            m_comp = re.search(r'^(?:Comparable(?:\s*Sale)?|Comp)\s*#?\s*(\d+)', line, re.I)
            if m_comp:
                comp_num = int(m_comp.group(1))
                title = f"Comparable {comp_num}"
                category = "Comparable"
                is_comp = True
                break

        page_header_sample = (page.get_text()[:700] or "").upper()
        if not category or category == "General":
            if any(k in page_header_sample for k in ["SUBJECT PROPERTY PHOTO", "SUBJECT PHOTO"]):
                category = "Subject"
                is_subject = True
            elif any(k in page_header_sample for k in [
                "RENTAL PHOTO", "FORM DLSTRNT", "RENTALS PHOTO",
                "COMPARABLE RENTAL", "RENTAL COMPARABLE", "RENTAL ADDENDUM", "RENTAL PROPERTY",
                "RENTAL INFORMATION", "RENTAL ANALYSIS", "MARKET RENT", "RENTAL EXHIBIT"
            ]):
                category = "Rental"
                is_rental = True
            elif any(k in page_header_sample for k in [
                "COMPARABLE PHOTO", "COMPARABLE PROPERTY", "COMPARABLE SALE", "COMPARABLE LISTING",
                "FORM PICPIX.CR", "SALES COMPARISON", "COMPARABLE SALES", "COMPARABLE PROPERTIES", "COMPARABLE EXHIBIT"
            ]):
                category = "Comparable"
                is_comp = True

        street = ""
        city_state_zip = ""
        all_lines = []
        for b in sorted_rb:
            lines = [l.strip() for l in b[4].split('\n') if l.strip()]
            all_lines.extend(lines)
        for i, l in enumerate(all_lines):
            if not street and is_street_address_line(l):
                street = l
            if street and not city_state_zip and is_city_state_zip_line(l):
                city_state_zip = l

        known_keys = [
            "prox. to subject", "proximity to subject", "proximity", "sale price", "sales price",
            "list price", "rental price", "adj. monthly rent", "monthly rent",
            "gross living area", "gla", "total rooms", "total bedrooms", "total bathrooms",
            "location", "view", "site", "quality", "age", "actual age", "condition", "age/year built"
        ]

        meta_search_blocks = [
            b for b in body_blocks
            if b[0] >= frame.x1 - 35 and b[1] >= frame.y0 - 25 and b[3] <= frame.y1 + 45 and not _is_form_header_noise(b)
        ] or right_blocks

        key_blk_obj = None
        val_blk_obj = None
        key_block = None
        val_block = None
        for b in meta_search_blocks:
            b_lines = [l.strip() for l in b[4].split('\n') if l.strip()]
            matched_keys = sum(1 for l in b_lines if l.lower() in known_keys or any(k in l.lower() for k in ["prox", "sale price", "living area", "bathrooms", "monthly rent"]))
            if matched_keys >= 3:
                key_block = b_lines
                key_blk_obj = b
            elif len(b_lines) >= 3 and not any(l.lower() in known_keys for l in b_lines[:3]):
                # Skip form-header blocks containing appraiser/subject address noise
                b_join = " ".join(b_lines)
                if not re.search(r'^\s*[A-Za-z]+,\s+[A-Za-z]+\b.*\b(?:Ave|St|Rd|Dr|Way|Blvd|Ln|Ct|Vis|Pl)\b', b_join, re.I):
                    val_block = b_lines
                    val_blk_obj = b

        meta_dict = {}
        proximity = ""
        sale_price = ""
        gla = ""
        bedrooms = ""
        bathrooms = ""
        total_rooms = ""
        location = ""
        view = ""
        site = ""
        quality = ""
        age = ""

        def _is_valid_meta_field(field_kind: str, val: str) -> bool:
            vs = (val or "").strip()
            if not vs or vs in ("—", "-", "N/A"):
                return False
            if field_kind == "prox":
                return bool(re.search(r'\b(?:miles?|mi)\b', vs, re.I) or re.match(r'^\d+(?:\.\d+)?\s*(?:[NSEW]{1,2})?$', vs, re.I)) and len(vs) <= 25
            if field_kind == "price":
                if re.search(r'\b(?:Ave|Avenue|St|Street|Rd|Road|Dr|Drive|Ln|Lane|Way|Blvd|Ct|Pl|Vis|Cir)\b', vs, re.I):
                    return False
                if re.search(r'[A-Za-z]{4,}', re.sub(r'\b(?:mo|per|month|rent|usd)\b', '', vs, flags=re.I)):
                    return False
                return bool(re.search(r'\d', vs))
            if field_kind == "gla":
                if re.search(r'[A-Za-z]{4,}', re.sub(r'\b(?:sq\.?\s*ft\.?|sqft|sf)\b', '', vs, flags=re.I)):
                    return False
                m_g = re.search(r'([0-9][0-9,]*)', vs)
                if not m_g:
                    return False
                num_g = int(m_g.group(1).replace(',', ''))
                return num_g >= 100 or bool(re.search(r'\b(?:sq\.?\s*ft\.?|sqft|sf)\b', vs, re.I))
            return True

        def _assign_meta_kv(k_clean: str, v_str: str):
            nonlocal proximity, sale_price, gla, bedrooms, bathrooms, total_rooms, location, view, site, quality, age
            k_lower = k_clean.lower()
            v = v_str.strip()
            meta_dict[k_clean] = v
            if "prox" in k_lower and _is_valid_meta_field("prox", v): proximity = v
            elif ("price" in k_lower or "rent" in k_lower) and _is_valid_meta_field("price", v): sale_price = v
            elif ("living" in k_lower or "gla" in k_lower) and _is_valid_meta_field("gla", v): gla = v
            elif "room" in k_lower and "bed" not in k_lower and "bath" not in k_lower: total_rooms = v
            elif "bed" in k_lower: bedrooms = v
            elif "bath" in k_lower: bathrooms = v
            elif "location" in k_lower: location = v
            elif "view" in k_lower: view = v
            elif "site" in k_lower: site = v
            elif "quality" in k_lower or "condition" in k_lower: quality = v
            elif "age" in k_lower: age = v

        # Prefer Y-coordinate line matching from page.get_text("dict") when keys and values sit in parallel columns
        y_aligned_done = False
        if key_blk_obj is not None:
            try:
                p_dict = page.get_text("dict")
                k_rows = []
                v_rows = []
                for blk in p_dict.get("blocks", []):
                    if blk.get("type", 0) != 0:
                        continue
                    for ln in blk.get("lines", []):
                        lb = ln.get("bbox")
                        if not lb:
                            continue
                        ltxt = " ".join(sp.get("text", "") for sp in ln.get("spans", [])).strip()
                        if not ltxt:
                            continue
                        ly = (lb[1] + lb[3]) / 2.0
                        if lb[0] >= key_blk_obj[0] - 8 and lb[2] <= key_blk_obj[2] + 8 and lb[1] >= key_blk_obj[1] - 8 and lb[3] <= key_blk_obj[3] + 8:
                            k_rows.append((ly, ltxt))
                        elif lb[0] >= key_blk_obj[2] - 4 and key_blk_obj[1] - 8 <= ly <= key_blk_obj[3] + 8:
                            v_rows.append((ly, ltxt))
                if k_rows and v_rows:
                    for ky, klbl in k_rows:
                        if not (klbl.lower() in known_keys or any(k in klbl.lower() for k in ["prox", "sale price", "living area", "bathrooms", "monthly rent", "rooms", "bedrooms", "location", "view", "site", "quality", "age", "condition"])):
                            continue
                        best_v = min((vr for vr in v_rows if abs(vr[0] - ky) <= 6.5), key=lambda vr: abs(vr[0] - ky), default=None)
                        if best_v:
                            _assign_meta_kv(klbl, best_v[1])
                    y_aligned_done = bool(proximity or sale_price or gla)
            except Exception:
                y_aligned_done = False

        if not y_aligned_done and key_block and val_block:
            offset = 0
            if is_subject and any("sale price" in k.lower() for k in key_block[:2]) and len(val_block) < len(key_block):
                sp_idx = next(i for i, k in enumerate(key_block) if "sale price" in k.lower())
                key_block = key_block[sp_idx + 1:]
                offset = 0
            elif any(k.lower() in ["address", "property address"] for k in key_block[:2]):
                offset = 0
            else:
                if len(val_block) > 0 and is_street_address_line(val_block[0]):
                    offset += 1
                    if not street:
                        street = val_block[0]
                if len(val_block) > 1 and is_city_state_zip_line(val_block[1]):
                    offset += 1
                    if not city_state_zip:
                        city_state_zip = val_block[1]

            for idx, k in enumerate(key_block):
                val_idx = idx + offset
                if val_idx < len(val_block):
                    _assign_meta_kv(k.strip(), val_block[val_idx].strip())

        if not proximity and not sale_price:
            for line in all_lines:
                m_kv = re.match(r'^([^:\-]+)[:\-]\s*(.+)$', line)
                if m_kv:
                    k, v = m_kv.group(1).strip(), m_kv.group(2).strip()
                    meta_dict[k] = v
                    k_lower = k.lower()
                    if "prox" in k_lower and not proximity: proximity = v
                    elif "price" in k_lower and not sale_price: sale_price = v
                    elif "rent" in k_lower and not sale_price: sale_price = v
                    elif ("living" in k_lower or "gla" in k_lower) and not gla: gla = v
                    elif "bed" in k_lower and not bedrooms: bedrooms = v
                    elif "bath" in k_lower and not bathrooms: bathrooms = v

        full_address = f"{street}, {city_state_zip}".strip(", ") if (street and city_state_zip) else street

        reference_records = getattr(self, "reference_records", None)
        if reference_records:
            if is_subject or category == "Subject":
                sub_ref = reference_records.get("subject") or {}
                if sub_ref:
                    if not street:
                        street = sub_ref.get("street") or ""
                    if not full_address or full_address == street:
                        full_address = sub_ref.get("address") or f"{street}, {sub_ref.get('city','')}, {sub_ref.get('state','')} {sub_ref.get('zipcode','')}".strip(", ")
            elif is_comp and comp_num and not is_listing_photo:
                sc = next((c for c in reference_records.get("sales_comps", []) if c.get("comp_num") == comp_num), None)
                if sc:
                    if not street:
                        street = sc.get("street") or ""
                    if not full_address or full_address == street:
                        full_address = sc.get("address") or f"{street}, {sc.get('city','')}, {sc.get('state','')} {sc.get('zipcode','')}".strip(", ")
                    if not proximity: proximity = sc.get("proximity") or ""
                    if not sale_price: sale_price = sc.get("sale_price") or ""
            elif is_rental and comp_num:
                rc = next((r for r in reference_records.get("rental_comps", []) if r.get("comp_num") == comp_num), None)
                if rc:
                    if not street:
                        street = rc.get("street") or ""
                    if not full_address or full_address == street:
                        full_address = rc.get("address") or f"{street}, {rc.get('city','')}, {rc.get('state','')} {rc.get('zipcode','')}".strip(", ")
                    if not proximity: proximity = rc.get("proximity") or ""
                    if not sale_price: sale_price = rc.get("monthly_rent") or ""

        return {
            "title": title or (f"{category} {comp_num}" if comp_num else f"{category} Photo"),
            "comp_num": comp_num,
            "category": category,
            "is_rental": is_rental,
            "street": street,
            "address": full_address,
            "proximity": proximity,
            "sale_price": sale_price if not is_subject else "",
            "monthly_rent": sale_price if is_rental else "",
            "rent_amount": sale_price if is_rental else "",
            "gla": gla,
            "total_rooms": total_rooms,
            "bedrooms": bedrooms,
            "bathrooms": bathrooms,
            "location": location,
            "view": view,
            "site": site,
            "quality": quality,
            "age": age,
            "metadata": meta_dict
        }

    def process_comp_photo_page(self, page, page_number: int) -> List[Dict[str, Any]]:
        """Extracts each comparable photograph, thumbnail preview, structured metadata, and blank photo slots."""
        img_infos = page.get_image_info()
        frames = []
        for item in img_infos:
            b = item.get("bbox")
            if b:
                r = fitz.Rect(b)
                if r.width >= 65 and r.height >= 55 and (r.width * r.height) >= 5000:
                    frames.append(r)

        frames.sort(key=lambda r: r.y0)
        blocks = page.get_text("blocks")
        body_blocks = [b for b in blocks if b[1] >= 25 and b[3] <= page.rect.height - 25]

        results = []
        for frame in frames:
            meta = self.extract_comp_photo_metadata(page, frame, body_blocks)
            if not meta.get("address") and not meta.get("comp_num") and not meta.get("proximity"):
                continue

            pix = page.get_pixmap(clip=frame, dpi=96)
            b64_str = base64.b64encode(pix.tobytes("jpeg")).decode("ascii")

            meta["page"] = page_number
            meta["thumbnail"] = f"data:image/jpeg;base64,{b64_str}"
            results.append(meta)

        blank_slots = detect_blank_photo_slots_on_page(page, page_number, body_blocks, frames, results)
        if blank_slots:
            results.extend(blank_slots)

        return results

    def match_pin_to_comp_photo(self, pin: Dict[str, Any], comp_photos: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        """
        Pairs a Location Map pin callout with the corresponding photo from Comparable/Rental Photo Addenda.
        Matches by street number & name (handling OCR typos) or comparable/rental number within same category.
        """
        def norm(s):
            if not s: return ""
            t = s.lower()
            t = re.sub(r'[^\w\s-]', ' ', t)
            t = re.sub(r'\bstreet\b', 'st', t)
            t = re.sub(r'\bavenue\b', 'ave', t)
            t = re.sub(r'\bcourt\b', 'ct', t)
            t = re.sub(r'\broad\b', 'rd', t)
            t = re.sub(r'\bboulevard\b', 'blvd', t)
            t = re.sub(r'\blane\b', 'ln', t)
            return " ".join(t.split())

        is_rental = pin.get("item_type") == "Rental"
        candidate_photos = [
            cp for cp in comp_photos
            if not cp.get("is_missing_photo") and not cp.get("is_blank_slot")
            and bool(cp.get("category") == "Rental" or cp.get("is_rental")) == is_rental
        ]
        if not candidate_photos:
            return None

        pin_street = norm(pin.get("street") or pin.get("address") or "")
        m_pin_num = re.search(r'^([0-9]{1,6}(?:-[0-9]{1,6})?)', pin_street)
        p_num_str = m_pin_num.group(1) if m_pin_num else ""

        if p_num_str:
            for cp in candidate_photos:
                cp_addr = norm(cp.get("address") or "")
                m_cp_num = re.search(r'^([0-9]{1,6}(?:-[0-9]{1,6})?)', cp_addr)
                if m_cp_num:
                    c_num_str = m_cp_num.group(1)
                    if c_num_str == p_num_str:
                        pin_words = [w for w in pin_street.split()[1:] if len(w) >= 4 and w not in ('street', 'road', 'avenue', 'lane', 'drive', 'court')]
                        cp_words = [w for w in cp_addr.split()[1:] if len(w) >= 4]
                        if not pin_words or any(
                            w in cp_words
                            or any(w in cw or cw in w or difflib.SequenceMatcher(None, w, cw).ratio() >= 0.72 for cw in cp_words)
                            for w in pin_words
                        ):
                            return cp

        m_label_num = re.search(r'#?(\d+)', pin.get("label", ""))
        if m_label_num:
            lbl_n = int(m_label_num.group(1))
            for cp in candidate_photos:
                if cp.get("comp_num") == lbl_n:
                    if p_num_str:
                        cp_addr = norm(cp.get("address") or "")
                        m_cp_num = re.search(r'^([0-9]{1,6}(?:-[0-9]{1,6})?)', cp_addr)
                        if m_cp_num and m_cp_num.group(1) != p_num_str:
                            continue
                    return cp

        pin_dist = pin.get("distance") or pin.get("proximity") or ""
        m_dist = re.search(r'([0-9]+\.[0-9]+)', pin_dist)
        if m_dist:
            dist_val = m_dist.group(1)
            for cp in candidate_photos:
                if dist_val in (cp.get("proximity") or ""):
                    return cp

    def extract_document_reference_records(self, doc, file_path: str) -> Dict[str, Any]:
        """
        Extracts verified reference records from XML or PDF text layers:
        - Subject property address
        - Sales Grid Comparables (1..N) with address, proximity, price
        - Rental Schedule Comparables (1..N) with address, proximity, rent
        """
        subject_record: Optional[Dict[str, Any]] = None
        sales_comps: List[Dict[str, Any]] = []
        rental_comps: List[Dict[str, Any]] = []
        blank_rental_comps: List[int] = []
        is_xml_file = file_path.lower().endswith(".xml")

        if is_xml_file:
            try:
                try:
                    from api.xml_extractor import extract_fields_from_xml
                except ImportError:
                    try:
                        from appraisal_review.api.xml_extractor import extract_fields_from_xml  # type: ignore[import-not-found]
                    except ImportError:
                        api_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "appraisal_review", "api")
                        if api_dir not in sys.path:
                            sys.path.insert(0, api_dir)
                        from xml_extractor import extract_fields_from_xml  # type: ignore[import-not-found]
                xml_data = extract_fields_from_xml(file_path, extract_images=False)
                clean = xml_data.get("clean_data", {})
                blank_rental_comps.extend(
                    xml_data.get("BLANK_RENT_COMP_SLOTS")
                    or clean.get("BLANK_RENT_COMP_SLOTS")
                    or []
                )
                sub = clean.get("Subject", {})
                xml_sketches = xml_data.get("MAP_EXHIBITS_ANALYSIS", {}).get("sketches", [])
                if sub:
                    subject_record = {
                        "street": sub.get("Property Address") or sub.get("Street Address") or "",
                        "city": sub.get("City") or "",
                        "state": sub.get("State") or "",
                        "zipcode": sub.get("Zip Code") or "",
                        "address": sub.get("Full Address") or sub.get("Address") or ""
                    }
                sgrid = clean.get("Sales Grid", {})
                for k, v in sgrid.items():
                    if k != "Subject" and isinstance(v, dict):
                        m = re.search(r'\d+', k)
                        cnum = int(m.group(0)) if m else len(sales_comps) + 1
                        st = v.get("Street Address") or v.get("Address") or ""
                        addr = v.get("Address") or st
                        sales_comps.append({
                            "comp_num": cnum,
                            "street": st,
                            "address": addr,
                            "proximity": v.get("Proximity to Subject") or "",
                            "sale_price": v.get("Sale Price") or ""
                        })
                rgrid = (
                    clean.get("Comparable Rent Schedule") or
                    clean.get("RENT_SCHEDULE_GRID") or
                    clean.get("Rental Grid") or
                    clean.get("RENTAL_GRID") or
                    clean.get("Comparable Rental Data") or
                    clean.get("Single Family Rent Schedule") or
                    clean.get("Subject Rent Schedule") or
                    {}
                )
                for k, v in rgrid.items():
                    if isinstance(v, dict) and any(x in k.upper() for x in ["RENTAL", "COMPARABLE NO", "COMPARABLE RENT", "COMP"]):
                        m = re.search(r'\d+', k)
                        cnum = int(m.group(0)) if m else len(rental_comps) + 1
                        if not any(r["comp_num"] == cnum for r in rental_comps):
                            addr = v.get("Address") or v.get("Property Address") or v.get("Street Address") or ""
                            m_st = re.match(r'^([^,]+)', addr)
                            st = v.get("Street Address") or (m_st.group(1).strip() if m_st else addr)
                            rent_val = v.get("Adjusted Monthly Rent") if (not v.get("Monthly Rental") or str(v.get("Monthly Rental")).strip() in ("0", "0.00", "$0", "$ 0")) else v.get("Monthly Rental")
                            rental_comps.append({
                                "comp_num": cnum,
                                "street": st,
                                "address": addr,
                                "city": v.get("City", ""),
                                "state": v.get("State", ""),
                                "zipcode": v.get("Zip Code") or v.get("PostalCode", ""),
                                "proximity": v.get("Proximity to Subject") or v.get("Proximity") or "",
                                "monthly_rent": rent_val or "",
                                "grid_data": v
                            })
            except Exception as e:
                print(f"Notice: XML reference extraction: {e}")

        if doc and (not sales_comps or not rental_comps or not subject_record):
            sub_city = ""
            sub_state = ""
            sub_zip = ""
            try:
                try:
                    from api.pdf_extractor_offline import detect_form_pages, extract_page_1_fields, extract_page_2_sales_grid_and_reconciliation
                    from api.xml_extractor import extract_rent_schedule_from_pdf_page
                except ImportError:
                    import importlib
                    try:
                        _mod_pdf = importlib.import_module("appraisal_review.api.pdf_extractor_offline")
                        _mod_xml = importlib.import_module("appraisal_review.api.xml_extractor")
                    except ImportError:
                        _api_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "appraisal_review", "api")
                        if not os.path.exists(_api_dir):
                            _api_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "api")
                        if _api_dir not in sys.path:
                            sys.path.insert(0, _api_dir)
                        _mod_pdf = importlib.import_module("pdf_extractor_offline")
                        _mod_xml = importlib.import_module("xml_extractor")
                    detect_form_pages = getattr(_mod_pdf, "detect_form_pages")
                    extract_page_1_fields = getattr(_mod_pdf, "extract_page_1_fields")
                    extract_page_2_sales_grid_and_reconciliation = getattr(_mod_pdf, "extract_page_2_sales_grid_and_reconciliation")
                    extract_rent_schedule_from_pdf_page = getattr(_mod_xml, "extract_rent_schedule_from_pdf_page")

                import pdfplumber
                p_indices = detect_form_pages(doc)

                _xml_companion_pdf = None
                if is_xml_file:
                    _xml_dir = os.path.dirname(os.path.abspath(file_path))
                    _xml_stem = os.path.splitext(os.path.basename(file_path))[0]
                    _cand = os.path.join(_xml_dir, f"{_xml_stem}.pdf")
                    if os.path.exists(_cand):
                        _xml_companion_pdf = _cand
                    else:
                        for _search_dir in [
                            os.path.join(_xml_dir, "..", "Downloads", "Full File"),
                            os.path.join(_xml_dir, "..", "Full File"),
                            os.path.join(_xml_dir, ".."),
                        ]:
                            _cand2 = os.path.join(_search_dir, f"{_xml_stem}.pdf")
                            if os.path.exists(_cand2):
                                _xml_companion_pdf = os.path.abspath(_cand2)
                                break

                def _get_plumber_source():
                    """Return (source, should_close_bytesio) for pdfplumber.open()"""
                    if is_xml_file:
                        if _xml_companion_pdf:
                            return _xml_companion_pdf, False
                        return io.BytesIO(doc.tobytes()), True
                    return file_path, False

                # Subject
                p1_idx = p_indices.get("form_p1")
                can_open_pdf = (is_xml_file and doc) or (not is_xml_file and os.path.exists(file_path))
                if p1_idx is not None and not subject_record and can_open_pdf:
                    try:
                        p_source, _ = _get_plumber_source()
                        import warnings
                        with warnings.catch_warnings():
                            warnings.simplefilter("ignore")
                            with pdfplumber.open(p_source) as pdoc:
                                p1_res = extract_page_1_fields(pdoc.pages[p1_idx], fitz_page=doc[p1_idx])
                                sub = p1_res.get("SUBJECT", {})
                                sub_st = sub.get("Property Address") or ""
                                sub_city = re.sub(r'^(?:City|City:)\s*', '', sub.get("City") or "", flags=re.I).strip()
                                sub_state = re.sub(r'^(?:State|State:)\s*', '', sub.get("State") or "", flags=re.I).strip()
                                sub_zip = re.sub(r'^(?:Zip|Zip\s*Code|Code|Zip:)\s*', '', sub.get("Zip Code") or "", flags=re.I).strip()
                                if sub_st:
                                    subject_record = {
                                        "street": sub_st,
                                        "city": sub_city,
                                        "state": sub_state,
                                        "zipcode": sub_zip,
                                        "address": f"{sub_st}, {sub_city}, {sub_state} {sub_zip}".strip(", ") if (sub_city and sub_state) else sub_st
                                    }
                    except Exception as e_p1:
                        print(f"Notice: Page 1 Subject extraction: {e_p1}")

                # Sales Comps (Comps 1..N)
                p2_idx = p_indices.get("form_p2")
                extra_indices = p_indices.get("extra_comp_pages") or []
                if p2_idx is not None and can_open_pdf:
                    try:
                        p_source, _ = _get_plumber_source()
                        import warnings
                        with warnings.catch_warnings():
                            warnings.simplefilter("ignore")
                            with pdfplumber.open(p_source) as pdoc:
                                extra_plumbs = [pdoc.pages[i] for i in extra_indices if i < len(pdoc.pages)]
                                extra_fitz = [doc[i] for i in extra_indices if i < len(doc)]
                                sg_res, _ = extract_page_2_sales_grid_and_reconciliation(
                                    pdoc.pages[p2_idx],
                                    page_extra_comps=extra_plumbs if extra_plumbs else None,
                                    fitz_page=doc[p2_idx],
                                    fitz_extra_pages=extra_fitz if extra_fitz else None
                                )
                                for i in range(1, 13):
                                    k = f"COMPARABLE SALE #{i}"
                                    c_dict = sg_res.get(k) or sg_res.get(f"COMPARABLE SALE # {i}") or sg_res.get(f"Comparable {i}") or sg_res.get(f"Comparable Sale {i}")
                                    if c_dict and isinstance(c_dict, dict):
                                        c_addr = c_dict.get("Address") or ""
                                        c_prox = c_dict.get("Proximity to Subject") or ""
                                        c_price = c_dict.get("Sale Price") or ""
                                        full_c_addr = c_addr
                                        if c_addr and not re.search(r'[A-Za-z]{2}\s+[0-9]{5}', c_addr) and sub_city and sub_state:
                                            full_c_addr = f"{c_addr}, {sub_city}, {sub_state} {sub_zip}".strip(", ")
                                        m_st = re.match(r'^([^,]+)', c_addr)
                                        st = m_st.group(1).strip() if m_st else c_addr
                                        if not any(sc["comp_num"] == i for sc in sales_comps):
                                            sales_comps.append({
                                                "comp_num": i,
                                                "street": st,
                                                "address": full_c_addr or st,
                                                "city": sub_city,
                                                "state": sub_state,
                                                "zipcode": sub_zip,
                                                "proximity": c_prox,
                                                "sale_price": c_price
                                            })
                    except Exception as e_p2:
                        print(f"Notice: Page 2 Sales Grid extraction: {e_p2}")

                # Rental Comps (Rentals 1..N)
                raw_pdf_blanks: List[int] = []
                for rent_pno in p_indices.get("rent_schedule_pages", []):
                    try:
                        rent_res = extract_rent_schedule_from_pdf_page(doc[rent_pno], start_comp_num=len(rental_comps) + 1)
                        if rent_res and rent_res.get("blank_slots"):
                            raw_pdf_blanks.extend(rent_res.get("blank_slots") or [])
                        if rent_res and "comparables" in rent_res:
                            for r_k, r_dict in rent_res["comparables"].items():
                                m_rnum = re.search(r'(\d+)', r_k)
                                r_num = int(m_rnum.group(1)) if m_rnum else len(rental_comps) + 1
                                if not any(rc["comp_num"] == r_num for rc in rental_comps):
                                    r_addr = r_dict.get("Address") or ""
                                    m_st = re.match(r'^([^,]+)', r_addr)
                                    st = m_st.group(1).strip() if m_st else r_addr
                                    full_r_addr = r_addr
                                    if r_addr and not re.search(r'[A-Za-z]{2}\s+[0-9]{5}', r_addr) and sub_city and sub_state:
                                        full_r_addr = f"{r_addr}, {sub_city}, {sub_state} {sub_zip}".strip(", ")
                                    r_raw_rent = r_dict.get("Monthly Rental") or ""
                                    r_rent_val = r_dict.get("Adjusted Monthly Rent") if (not r_raw_rent or str(r_raw_rent).strip() in ("0", "0.00", "$0", "$ 0")) else r_raw_rent
                                    rental_comps.append({
                                        "comp_num": r_num,
                                        "street": st,
                                        "address": full_r_addr or st,
                                        "city": sub_city,
                                        "state": sub_state,
                                        "zipcode": sub_zip,
                                        "proximity": r_dict.get("Proximity to Subject") or "",
                                        "monthly_rent": r_rent_val or ""
                                    })
                    except Exception as e_rent:
                        print(f"Notice: Rent Schedule extraction: {e_rent}")
            except Exception as e_struct:
                print(f"Notice: Structured reference extraction exception: {e_struct}")

            # 2b. Fallback to basic text parsing if still missing
            if not sales_comps or not rental_comps or not subject_record:
                for pno in range(len(doc)):
                    page = doc[pno]
                    txt = page.get_text()

                    # Subject fallback
                    if not subject_record and ("SUBJECT PROPERTY" in txt.upper() or "UNIFORM RESIDENTIAL" in txt.upper()):
                        m_addr = re.search(r'Property\s+Address\s*[:\n]\s*([^\n]+)', txt, re.I)
                        if m_addr:
                            subject_record = {"street": m_addr.group(1).strip(), "address": m_addr.group(1).strip()}

                    # Sales Grid Comparables fallback
                    if not sales_comps and ("SALES COMPARISON" in txt.upper() or "COMPARABLE SALE #" in txt.upper()):
                        for m in re.finditer(r'COMPARABLE\s+SALE\s*#?\s*([1-9]|1[0-2])\b', txt, re.I):
                            c_num = int(m.group(1))
                            if not any(sc.get("comp_num") == c_num for sc in sales_comps):
                                chunk = txt[m.end():m.end() + 450]
                                m_st = re.search(r'([0-9]{1,6}\s+[A-Za-z0-9#\s.,\'-]+?(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Way|Court|Ct|Circle|Cir|Place|Pl|Trail|Tr|Parkway|Pkwy|Pond|Bayview))\b', chunk, re.I)
                                st_val = m_st.group(1).strip() if m_st else ""
                                m_prox = re.search(r'([0-9]+(?:\.[0-9]+)?\s*(?:miles?|mi)\b(?:\s*[NSEWnsew]{1,2})?)', chunk, re.I)
                                prox_val = m_prox.group(1).strip() if m_prox else ""
                                m_pr = re.search(r'\$([0-9]{1,3}(?:,[0-9]{3})+)', chunk)
                                price_val = f"${m_pr.group(1)}" if m_pr else ""
                                if st_val or prox_val:
                                    sales_comps.append({
                                        "comp_num": c_num,
                                        "street": st_val,
                                        "address": st_val,
                                        "proximity": prox_val,
                                        "sale_price": price_val
                                    })

                    # Rental Photo Page fallback
                    if not rental_comps and ("RENTAL PHOTO PAGE" in txt.upper() or "DLSTRNT" in txt.upper()):
                        for m in re.finditer(r'Rental\s+(\d+)\s*\n(?:[^\n]*\n){1,15}?(\d+\s+[^\n]+)\s*\n([0-9.]+\s*miles?[^\n]*)', txt, re.I):
                            r_num = int(m.group(1))
                            r_addr = m.group(2).strip()
                            r_prox = m.group(3).strip()
                            if not any(r["comp_num"] == r_num for r in rental_comps):
                                rental_comps.append({
                                    "comp_num": r_num,
                                    "street": r_addr,
                                    "address": r_addr,
                                    "proximity": r_prox,
                                    "monthly_rent": ""
                                })

        # 3. Ensure minimum 3 sales comps and minimum 3 rental comps
        for i in range(1, 4):
            if not any(sc.get("comp_num") == i for sc in sales_comps):
                sales_comps.append({
                    "comp_num": i,
                    "street": "—",
                    "address": "—",
                    "proximity": "—",
                    "sale_price": "—"
                })
        for i in range(1, 4):
            if not any(rc.get("comp_num") == i for rc in rental_comps):
                rental_comps.append({
                    "comp_num": i,
                    "street": "—",
                    "address": "—",
                    "proximity": "—",
                    "monthly_rent": "—"
                })

        sales_comps.sort(key=lambda x: x["comp_num"])
        rental_comps.sort(key=lambda x: x["comp_num"])
        pop_rnums = {
            rc["comp_num"] for rc in rental_comps
            if (rc.get("street") or "").strip() not in ("", "—") or (rc.get("address") or "").strip() not in ("", "—")
        }
        max_pop_rnum = max(pop_rnums) if pop_rnums else 0
        all_blank_r = set(blank_rental_comps) | set(locals().get("raw_pdf_blanks", []) or [])
        for rg in range(1, max_pop_rnum + 1):
            if rg not in pop_rnums:
                all_blank_r.add(rg)
        final_blank_rentals = sorted(
            n for n in all_blank_r
            if n not in pop_rnums and (not pop_rnums or n < max_pop_rnum or len(pop_rnums) < 3)
        )
        return {
            "subject": subject_record,
            "sales_comps": sales_comps,
            "rental_comps": rental_comps,
            "blank_rental_comps": final_blank_rentals,
            "xml_sketches": xml_sketches if 'xml_sketches' in locals() else []
        }

    def is_uad36_xml(self, file_path: str) -> bool:
        if not file_path or not file_path.lower().endswith(".xml") or not os.path.exists(file_path):
            return False
        try:
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                head = f.read(4096)
            return (
                'MISMOReferenceModelIdentifier="3.6' in head
                or "<AboutVersionIdentifier>1</AboutVersionIdentifier>" in head
                or "URAR Delivery Specification" in head
                or "Appraisal Version #1" in head
                or "Appraisal Version 1" in head
                or ("<DocumentType>AppraisalReport</DocumentType>" in head and "FNM_FRE" in head)
                or "<DEAL_SETS" in head
            )
        except Exception:
            return False

    def extract_uad36_exhibits(self, file_path: str, exhibit_type: Optional[str] = None, companion_pdf_path: Optional[str] = None) -> Dict[str, Any]:
        """Dispatches exhibit extraction for UAD 3.6 / Appraisal Version #1 files."""
        try:
            try:
                from api.uad36_extractor import extract_fields_from_uad36_xml, build_map_exhibits_analysis_from_uad36
            except ImportError:
                try:
                    from appraisal_review.api.uad36_extractor import extract_fields_from_uad36_xml, build_map_exhibits_analysis_from_uad36
                except ImportError:
                    curr_dir = os.path.dirname(os.path.abspath(__file__))
                    for p in [os.path.join(curr_dir, "appraisal_review", "api"), os.path.join(curr_dir, "api"), curr_dir]:
                        if p not in sys.path:
                            sys.path.insert(0, p)
                    from uad36_extractor import extract_fields_from_uad36_xml, build_map_exhibits_analysis_from_uad36

            file_hash = _map_file_sha256(file_path) if (file_path and os.path.exists(file_path)) else ""
            res = None
            if file_hash:
                with _EXHIBIT_PREP_LOCK:
                    entry = _EXHIBIT_PREP_CACHE.get(file_hash)
                    if entry and "uad36_res" in entry:
                        _EXHIBIT_PREP_CACHE.move_to_end(file_hash)
                        res = entry["uad36_res"]

            if res is None:
                res = extract_fields_from_uad36_xml(file_path, extract_images=True, companion_pdf_path=companion_pdf_path)
                if file_hash and isinstance(res, dict):
                    with _EXHIBIT_PREP_LOCK:
                        entry = _EXHIBIT_PREP_CACHE.setdefault(file_hash, {})
                        entry["uad36_res"] = res
                        _EXHIBIT_PREP_CACHE.move_to_end(file_hash)
                        while len(_EXHIBIT_PREP_CACHE) > _EXHIBIT_PREP_MAX:
                            _EXHIBIT_PREP_CACHE.popitem(last=False)
            ex_type = (exhibit_type or "").lower().strip()
            if ex_type and ex_type != "all":
                return build_map_exhibits_analysis_from_uad36(
                    res.get("clean_data", {}),
                    res.get("fields", {}),
                    res.get("extracted_photos", []),
                    file_path=file_path,
                    exhibit_type=exhibit_type
                )
            mex = res.get("MAP_EXHIBITS_ANALYSIS") or build_map_exhibits_analysis_from_uad36(
                res.get("clean_data", {}),
                res.get("fields", {}),
                res.get("extracted_photos", []),
                file_path=file_path,
                exhibit_type=exhibit_type
            )
            return mex
        except Exception as e:
            print(f"Notice: UAD 3.6 exhibit extraction error: {e}")
            import traceback
            traceback.print_exc()
            return {
                "status": "error",
                "message": str(e),
                "file_name": os.path.basename(file_path),
                "maps": [],
                "sketches": [],
                "comparable_photos": [],
                "all_pins": []
            }

    def extract_all_exhibits_data(self, file_path: str, exhibit_type: Optional[str] = None, companion_pdf_path: Optional[str] = None) -> Dict[str, Any]:
        """
        Extracts structured data from visual exhibits:
        - Location Map & Comparables (Subject in red, Comps in blue)
        - Aerial Map
        - Building Sketch / Floor Plan (Area calculations, room labels & exterior dimensions)
        - Comparable Photos Addenda (Address, price, proximity, specs & photo thumbnails)
        - Rentals Map
        - Plat / Parcel / Flood Maps
        Returns unified dictionary suitable for UI and API consumption.
        Supports selective single-exhibit extraction via `exhibit_type`:
        'location_map', 'aerial_map', 'building_sketch', 'rental_map', or None/'all'.
        """
        if self.is_uad36_xml(file_path):
            return self.extract_uad36_exhibits(file_path, exhibit_type=exhibit_type, companion_pdf_path=companion_pdf_path)

        doc, is_xml_embedded = self.get_pdf_doc(file_path)
        ex_type = (exhibit_type or "").lower().strip()
        file_hash = _map_file_sha256(file_path) if (file_path and os.path.exists(file_path)) else ""
        prep_entry = None
        if file_hash:
            with _EXHIBIT_PREP_LOCK:
                prep_entry = _EXHIBIT_PREP_CACHE.get(file_hash)
                if prep_entry is not None:
                    _EXHIBIT_PREP_CACHE.move_to_end(file_hash)

        process_location = ex_type in ["", "all", "location", "location_map", "location_maps", "comps_map", "location_and_comps"]
        process_aerial = ex_type in ["", "all", "aerial", "aerial_map", "aerial_maps", "satellite"]
        process_sketches = ex_type in ["", "all", "sketch", "sketches", "building_sketch", "floor_plan", "building_sketch_floor_plan"]
        process_rentals = ex_type in ["", "all", "rental", "rentals", "rental_map", "rentals_map", "other_maps", "rentals_other_maps", "plat", "flood"]

        refs = {"sales_comps": [], "rental_comps": [], "subject": None}
        if process_location or process_aerial or process_rentals or ex_type in ["", "all"]:
            if prep_entry and "refs" in prep_entry:
                refs = prep_entry["refs"]
            else:
                refs = self.extract_document_reference_records(doc, file_path)
                if file_hash:
                    with _EXHIBIT_PREP_LOCK:
                        entry = _EXHIBIT_PREP_CACHE.setdefault(file_hash, {})
                        entry["refs"] = refs
                        _EXHIBIT_PREP_CACHE.move_to_end(file_hash)
                        while len(_EXHIBIT_PREP_CACHE) > _EXHIBIT_PREP_MAX:
                            _EXHIBIT_PREP_CACHE.popitem(last=False)
        self.reference_records = refs

        if process_location or process_aerial or process_rentals:
            if prep_entry and "map_pages_meta" in prep_entry:
                all_map_pages = [
                    {"page_number": pn, "map_type": mt, "page_obj": doc[pn - 1]}
                    for pn, mt in prep_entry["map_pages_meta"]
                    if 1 <= pn <= len(doc)
                ]
            else:
                all_map_pages = self.detect_map_pages(doc)
                if file_hash:
                    with _EXHIBIT_PREP_LOCK:
                        entry = _EXHIBIT_PREP_CACHE.setdefault(file_hash, {})
                        entry["map_pages_meta"] = [(mp["page_number"], mp["map_type"]) for mp in all_map_pages]
                        _EXHIBIT_PREP_CACHE.move_to_end(file_hash)
        else:
            all_map_pages = []
        dedicated_rental_maps = [mp for mp in all_map_pages if re.search(r'rental', mp.get("map_type", ""), re.IGNORECASE)]

        map_pages = []
        for mp in all_map_pages:
            m_type = mp.get("map_type", "")
            is_rent = bool(re.search(r'rental', m_type, re.IGNORECASE))
            is_aer = bool(re.search(r'aerial|satellite', m_type, re.IGNORECASE))
            is_loc = bool(re.search(r'location|comparable|sales\s*map', m_type, re.IGNORECASE)) and not is_rent and not is_aer

            if is_loc:
                if process_location or (process_rentals and not dedicated_rental_maps):
                    map_pages.append(mp)
            elif is_aer and process_aerial:
                map_pages.append(mp)
            elif is_rent and process_rentals:
                map_pages.append(mp)
            elif process_rentals and not is_aer and not is_loc and not is_rent:
                map_pages.append(mp)

        sketch_pages = self.detect_sketch_pages(doc) if process_sketches else []
        if process_location or process_rentals:
            if prep_entry and "comp_photos" in prep_entry:
                comp_photos = prep_entry["comp_photos"]
            else:
                comp_photo_pages = self.detect_comp_photo_pages(doc)
                comp_photos = []
                for cpp in comp_photo_pages:
                    photos_on_page = self.process_comp_photo_page(cpp["page_obj"], cpp["page_number"])
                    comp_photos.extend(photos_on_page)
                if file_hash:
                    with _EXHIBIT_PREP_LOCK:
                        entry = _EXHIBIT_PREP_CACHE.setdefault(file_hash, {})
                        entry["comp_photos"] = comp_photos
                        _EXHIBIT_PREP_CACHE.move_to_end(file_hash)
                        while len(_EXHIBIT_PREP_CACHE) > _EXHIBIT_PREP_MAX:
                            _EXHIBIT_PREP_CACHE.popitem(last=False)
        else:
            comp_photos = []

        maps_data = []
        all_pins = []
        for mp in map_pages:
            m_type = mp.get("map_type", "")
            p_num = mp.get("page_number")
            is_loc = bool(re.search(r'location|comparable|sales\s*map', m_type, re.IGNORECASE)) and not bool(re.search(r'rental|aerial|satellite', m_type, re.IGNORECASE))
            is_rent = bool(re.search(r'rental', m_type, re.IGNORECASE))
            is_plat_flood = bool(re.search(r'plat|flood|hazard|parcel', m_type, re.IGNORECASE))

            cached_map_entry = None
            if prep_entry and "processed_maps" in prep_entry and p_num in prep_entry["processed_maps"]:
                cached_map_entry = prep_entry["processed_maps"][p_num]

            if cached_map_entry is not None:
                pins = [dict(p) for p in cached_map_entry["pins"]]
                b64_str = cached_map_entry["b64_str"]
                all_pins.extend(pins)
            else:
                if is_plat_flood:
                    pins = []
                else:
                    pins = self.process_map_page(mp["page_obj"], p_num, m_type, file_path)
                all_pins.extend(pins)

                pix = mp["page_obj"].get_pixmap(dpi=120)
                try:
                    _jpg_bytes = pix.tobytes("jpeg", jpg_quality=80)
                except TypeError:
                    _jpg_bytes = pix.tobytes("jpeg")
                b64_str = base64.b64encode(_jpg_bytes).decode("utf-8")
                if file_hash:
                    with _EXHIBIT_PREP_LOCK:
                        entry = _EXHIBIT_PREP_CACHE.setdefault(file_hash, {})
                        pmaps = entry.setdefault("processed_maps", {})
                        pmaps[p_num] = {"pins": [dict(p) for p in pins], "b64_str": b64_str}
                        _EXHIBIT_PREP_CACHE.move_to_end(file_hash)

            sub = next((p for p in pins if p.get("item_type") == "Subject"), None)
            if sub and not self._is_clean_street_val(sub.get("street", "")):
                sub["street"] = ""
                sub["address"] = ""
            if not sub and refs.get("subject"):
                ref_sub = refs["subject"]
                sub = {
                    "item_type": "Subject",
                    "label": "Subject",
                    "street": ref_sub.get("street") or "",
                    "city": ref_sub.get("city") or "",
                    "state": ref_sub.get("state") or "",
                    "zipcode": ref_sub.get("zipcode") or "",
                    "address": ref_sub.get("address") or ref_sub.get("street") or "",
                    "proximity": "Subject",
                    "price": "",
                    "map_type": mp["map_type"],
                    "page_number": mp["page_number"],
                    "source_file": os.path.basename(file_path),
                    "status": "Verified Subject Property"
                }
                pins.insert(0, sub)
            elif sub and refs.get("subject"):
                ref_sub = refs["subject"]
                if (not sub.get("street") or not self._is_clean_street_val(sub.get("street", "")) or re.search(r'\b(?:LLC|INC|CORP|FUNDING|MORTGAGE)\b', sub.get("street", ""), re.I)) and ref_sub.get("street"):
                    sub["street"] = ref_sub["street"]
                if (not sub.get("city") or re.match(r'^\d', str(sub.get("city") or "").strip())) and ref_sub.get("city"):
                    sub["city"] = ref_sub["city"]
                if not sub.get("state") and ref_sub.get("state"):
                    sub["state"] = ref_sub["state"]
                if not sub.get("zipcode") and ref_sub.get("zipcode"):
                    sub["zipcode"] = ref_sub["zipcode"]
                if not sub.get("address") and (sub.get("street") or ref_sub.get("address")):
                    if sub.get("street") and sub.get("city") and sub.get("state"):
                        sub["address"] = f"{sub['street']}, {sub['city']}, {sub['state']} {sub.get('zipcode', '')}".strip()
                    else:
                        sub["address"] = ref_sub.get("address") or sub.get("street") or ""
            comps = [p for p in pins if p.get("item_type") in ("Comparable", "Rental", "Listing")]
            if sub:
                _sub_st_norm = re.sub(r'[^a-z0-9]+', ' ', (sub.get("street") or sub.get("address") or "").lower()).strip()
                _sub_hn_m = re.match(r'^(\d+)\b', _sub_st_norm)
                _sub_hn = _sub_hn_m.group(1) if _sub_hn_m else ""
                _sub_words = [w for w in _sub_st_norm.split() if len(w) >= 3 and not w.isdigit()]
                if _sub_hn and _sub_words:
                    _filtered_comps = []
                    for _c in comps:
                        _c_lbl = _c.get("label") or ""
                        _c_st_norm = re.sub(r'[^a-z0-9]+', ' ', (_c.get("street") or _c.get("address") or "").lower()).strip()
                        _c_hn_m = re.match(r'^(\d+)\b', _c_st_norm)
                        _c_hn = _c_hn_m.group(1) if _c_hn_m else ""
                        if (
                            _c.get("item_type") == "Comparable"
                            and not re.search(r'\d+', _c_lbl)
                            and _c_hn == _sub_hn
                            and any(w in _c_st_norm for w in _sub_words)
                        ):
                            continue
                        _filtered_comps.append(_c)
                    comps = _filtered_comps
                    pins = [p for p in pins if p.get("item_type") == "Subject" or p in comps]

            _GRID_STOP = {
                "n", "s", "e", "w", "ne", "nw", "se", "sw", "north", "south", "east", "west",
                "st", "street", "ave", "avenue", "rd", "road", "dr", "drive", "ln", "lane",
                "ct", "court", "blvd", "boulevard", "way", "pl", "place", "cir", "circle",
                "ter", "terrace", "pkwy", "parkway", "tr", "trail", "hwy", "highway",
            }
            _OCR_DIGIT_PAIRS = {
                ('6', '8'), ('8', '6'), ('3', '8'), ('8', '3'), ('0', '8'), ('8', '0'),
                ('5', '6'), ('6', '5'), ('1', '7'), ('7', '1'), ('2', '7'), ('7', '2'),
                ('0', '6'), ('6', '0'), ('9', '8'), ('8', '9'), ('3', '5'), ('5', '3'),
            }

            def _addr_parts(raw_addr: str) -> Tuple[str, List[str]]:
                st_only = self._split_full_address(raw_addr).get("street") or raw_addr
                low = st_only.split(",")[0].strip().lower()
                m_hn = re.match(r"^\s*(\d{1,6})\b", low)
                hn = m_hn.group(1) if m_hn else ""
                rest = low[m_hn.end():] if m_hn else low
                toks = [w for w in re.findall(r"[a-z0-9]+", rest) if w not in _GRID_STOP]
                if len(toks) == 1 and len(toks[0]) >= 6:
                    toks[0] = re.sub(r'(?:ave|blvd|pkwy|cir|way|rd|st|dr|ln|ct|pl)$', '', toks[0]) or toks[0]
                return hn, toks

            def _match_grid_list(pin_obj: Dict[str, Any], candidates: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
                pin_addr = pin_obj.get("street") or pin_obj.get("address") or ""
                p_hn, p_toks = _addr_parts(pin_addr)
                if not p_hn:
                    return None
                best_gc = None
                best_score = -1
                for gc in candidates:
                    g_hn, g_toks = _addr_parts(gc.get("street") or gc.get("address") or "")
                    if g_hn != p_hn:
                        continue
                    if p_toks and g_toks:
                        tok_overlap = any(
                            pt == gt or (len(pt) >= 3 and len(gt) >= 3 and (pt in gt or gt in pt or difflib.SequenceMatcher(None, pt, gt).ratio() >= 0.72))
                            for pt in p_toks for gt in g_toks
                        )
                        if not tok_overlap:
                            continue
                        score = 10
                    else:
                        score = 5
                    if score > best_score:
                        best_score = score
                        best_gc = gc
                if best_gc:
                    return best_gc
                # Fallback: 1-digit OCR digit confusion (e.g. 805 White St -> 605 White St) only with strict street-name match
                if len(p_hn) >= 3 and p_toks:
                    all_exact_nums = {_addr_parts(x.get("street") or x.get("address") or "")[0] for x in candidates}
                    if p_hn not in all_exact_nums:
                        for gc in candidates:
                            g_hn, g_toks = _addr_parts(gc.get("street") or gc.get("address") or "")
                            if len(g_hn) != len(p_hn) or not g_toks:
                                continue
                            diffs = [(a, b) for a, b in zip(p_hn, g_hn) if a != b]
                            if len(diffs) == 1 and (len(p_hn) >= 4 or diffs[0] in _OCR_DIGIT_PAIRS):
                                if any(pt == gt or (len(pt) >= 3 and len(gt) >= 3 and difflib.SequenceMatcher(None, pt, gt).ratio() >= 0.78) for pt in p_toks for gt in g_toks):
                                    return gc
                return None

            for c in comps:
                is_rental_pin = (c.get("item_type") == "Rental")
                matched_photo = self.match_pin_to_comp_photo(c, comp_photos)
                if matched_photo:
                    c["photo_data"] = matched_photo
                    photo_is_rental = bool(
                        matched_photo.get("is_rental") or
                        matched_photo.get("category") == "Rental" or
                        matched_photo.get("rent_amount") or
                        matched_photo.get("monthly_rent") or
                        re.search(r'\brental\b', matched_photo.get("title", ""), re.I) or
                        re.search(r'\brental\b', matched_photo.get("caption", ""), re.I)
                    )
                    if photo_is_rental:
                        is_rental_pin = True
                        c["item_type"] = "Rental"

                    cp_num = matched_photo.get("comp_num")
                    if cp_num:
                        prefix = "Rental" if is_rental_pin else ("Listing" if c.get("item_type") == "Listing" else "Comparable")
                        c["label"] = f"{prefix} #{cp_num}"
                    photo_addr = matched_photo.get("address") or ""
                    c["matched_photo_address"] = photo_addr
                    # Backfill or correct partial/garbled OCR street name
                    if not self._is_clean_street_val(c.get("street", "")):
                        c["street"] = ""
                    if photo_addr:
                        photo_parts = self._split_full_address(photo_addr)
                        photo_st = photo_parts["street"] or photo_addr
                        if not c.get("street") or not re.search(r'\d', c.get("street", "")):
                            c["street"] = photo_st
                        elif len(c.get("street", "")) < len(photo_st) and photo_st.lower().endswith(c.get("street", "").lower()[-8:]):
                            c["street"] = photo_st
                        if not c.get("city") and photo_parts["city"]:
                            c["city"] = photo_parts["city"]
                            c["state"] = photo_parts["state"]
                            c["zipcode"] = photo_parts["zipcode"]
                        if c.get("city") and c.get("state"):
                            c["address"] = f"{c['street']}, {c['city']}, {c['state']} {c.get('zipcode', '')}".strip()
                        else:
                            c["address"] = c["street"]

                # Match with Reference Grid records
                grid_candidates = refs["rental_comps"] if is_rental_pin else refs["sales_comps"]
                matched_grid = _match_grid_list(c, grid_candidates)
                c_st = (c.get("street") or c.get("address") or "").lower()
                m_c_nums = re.findall(r'\b\d{1,6}\b', c_st)

                # Before label-number fallback, check Rental comps on Location Maps if pin house number didn't match Sales Grid
                if not matched_grid and is_loc and not is_rental_pin and refs.get("rental_comps"):
                    rc_match = _match_grid_list(c, refs["rental_comps"])
                    if rc_match:
                        matched_grid = rc_match
                        is_rental_pin = True
                        c["item_type"] = "Rental"
                        c["label"] = f"Rental #{rc_match.get('comp_num')}"
                        r_photo = self.match_pin_to_comp_photo(c, comp_photos)
                        if r_photo:
                            c["photo_data"] = r_photo
                            c["matched_photo_address"] = r_photo.get("address") or ""

                # Symmetrically, check Sales comps on Location Maps if a green-bordered pin was tagged Rental but matches Sales Grid
                if not matched_grid and is_loc and is_rental_pin and refs.get("sales_comps"):
                    gc_match = _match_grid_list(c, refs["sales_comps"])
                    if gc_match:
                        matched_grid = gc_match
                        is_rental_pin = False
                        c["item_type"] = "Comparable"
                        c["label"] = f"Comparable #{gc_match.get('comp_num')}"
                        s_photo = self.match_pin_to_comp_photo(c, comp_photos)
                        if s_photo:
                            c["photo_data"] = s_photo
                            c["matched_photo_address"] = s_photo.get("address") or ""

                if not matched_grid:
                    m_lbl_n = re.search(r'#?(\d+)', c.get("label", ""))
                    if m_lbl_n and not re.search(r'\blisting\b', c.get("label", ""), re.I):
                        lbl_num = int(m_lbl_n.group(1))
                        cand_g = next((gc for gc in grid_candidates if gc.get("comp_num") == lbl_num), None)
                        if cand_g:
                            p_hn, p_toks = _addr_parts(c_st)
                            g_hn, g_toks = _addr_parts(cand_g.get("street") or cand_g.get("address") or "")
                            nums_ok = not p_hn or not g_hn or (p_hn == g_hn)
                            toks_ok = not p_toks or not g_toks or any(
                                pt == gt or (len(pt) >= 3 and len(gt) >= 3 and (pt in gt or gt in pt or difflib.SequenceMatcher(None, pt, gt).ratio() >= 0.70))
                                for pt in p_toks for gt in g_toks
                            )
                            if nums_ok and toks_ok:
                                matched_grid = cand_g

                if matched_grid:
                    c["grid_data"] = matched_grid
                    if is_rental_pin:
                        c["item_type"] = "Rental"
                        c["label"] = f"Rental #{matched_grid.get('comp_num')}"
                    elif is_loc and matched_grid in refs.get("sales_comps", []):
                        c["item_type"] = "Comparable"
                        c["label"] = f"Comparable #{matched_grid.get('comp_num')}"
                    c_hn, _ = _addr_parts(c.get("street") or "")
                    g_hn, _ = _addr_parts(matched_grid.get("street") or matched_grid.get("address") or "")
                    if not c.get("street") or c.get("street") == "—" or not self._is_clean_street_val(c.get("street", "")) or (c_hn and g_hn and c_hn != g_hn):
                        g_parts = self._split_full_address(matched_grid.get("address") or matched_grid.get("street") or "")
                        c["street"] = matched_grid.get("street") or g_parts["street"] or ""
                        if not c.get("city") and (matched_grid.get("city") or g_parts["city"]):
                            c["city"] = matched_grid.get("city") or g_parts["city"]
                            c["state"] = matched_grid.get("state") or g_parts["state"]
                            c["zipcode"] = matched_grid.get("zipcode") or g_parts["zipcode"]
                        c["address"] = matched_grid.get("address") or c["street"]

                if is_rental_pin and not c.get("label", "").lower().startswith("rental"):
                    m_d = re.search(r'\d+', c.get("label", ""))
                    c_num = m_d.group(0) if m_d else ""
                    c["label"] = f"Rental #{c_num}" if c_num else "Rental"

            # Second-pass map extraction: scan PDF vector text & full-page OCR for any grid/rental
            # comparables that actually appear on this map page (including Aerial/Satellite maps)
            # but were missed by HSV contours.
            is_aer = bool(re.search(r'aerial|satellite', m_type, re.IGNORECASE))
            if (is_loc or is_rent or is_aer) and (refs.get("sales_comps") or refs.get("rental_comps")):
                target_refs = []
                if is_loc or is_aer:
                    for gc in refs.get("sales_comps", []):
                        target_refs.append((gc, False))
                    for rc in refs.get("rental_comps", []):
                        target_refs.append((rc, True))
                elif is_rent:
                    for rc in refs.get("rental_comps", []):
                        target_refs.append((rc, True))

                subj_csz = {
                    "city": (sub or {}).get("city") or (refs.get("subject") or {}).get("city") or "",
                    "state": (sub or {}).get("state") or (refs.get("subject") or {}).get("state") or "",
                    "zipcode": (sub or {}).get("zipcode") or (refs.get("subject") or {}).get("zipcode") or "",
                }
                rescued_pins = self._rescue_missing_map_pins(
                    mp["page_obj"],
                    p_num,
                    m_type,
                    file_path,
                    pins,
                    target_refs,
                    subject_csz=subj_csz,
                )
                for rp in rescued_pins:
                    rp_is_rental = (rp.get("item_type") == "Rental")
                    rp_photo = self.match_pin_to_comp_photo(rp, comp_photos)
                    if rp_photo:
                        rp["photo_data"] = rp_photo
                        rp["matched_photo_address"] = rp_photo.get("address") or ""
                    rp_grid_list = refs["rental_comps"] if rp_is_rental else refs["sales_comps"]
                    m_rp_num = re.search(r'#?(\d+)', rp.get("label", ""))
                    if m_rp_num:
                        rp_cnum = int(m_rp_num.group(1))
                        rp_grid = next((g for g in rp_grid_list if g.get("comp_num") == rp_cnum), None)
                        if rp_grid:
                            rp["grid_data"] = rp_grid
                    pins.append(rp)
                    comps.append(rp)
                    all_pins.append(rp)

            if is_loc:
                known_comp_nums = set()
                for c in comps:
                    m = re.search(r'#?(\d+)', c.get("label", ""))
                    if m:
                        known_comp_nums.add(int(m.group(1)))

                for gc in refs.get("sales_comps", []):
                    cnum = gc.get("comp_num")
                    if cnum and cnum not in known_comp_nums:
                        matched_photo = next((p for p in comp_photos if p.get("comp_num") == cnum), None)
                        synth_pin = {
                            "item_type": "Comparable",
                            "label": f"Comparable #{cnum}",
                            "street": gc.get("street") or (matched_photo.get("address") if matched_photo else "") or "",
                            "address": gc.get("address") or (matched_photo.get("address") if matched_photo else "") or "",
                            "proximity": gc.get("proximity") or (matched_photo.get("proximity") if matched_photo else "") or "",
                            "price": gc.get("sale_price") or (matched_photo.get("sale_price") if matched_photo else "") or "",
                            "map_type": mp["map_type"],
                            "page_number": mp["page_number"],
                            "source_file": os.path.basename(file_path),
                            "grid_data": gc,
                            "photo_data": matched_photo,
                            "is_synthesized": True,
                            "status": "Verified from Grid & Photo Addenda"
                        }
                        comps.append(synth_pin)
                        pins.append(synth_pin)
                        known_comp_nums.add(cnum)

                # 2. Backfill from comp_photos
                for cp in comp_photos:
                    if cp.get("is_missing_photo") or cp.get("is_blank_slot") or cp.get("is_rental") or cp.get("category") == "Rental":
                        continue
                    cnum = cp.get("comp_num")
                    if cnum and cnum not in known_comp_nums:
                        synth_pin = {
                            "item_type": "Comparable",
                            "label": f"Comparable #{cnum}",
                            "street": cp.get("street") or cp.get("address") or "",
                            "address": cp.get("address") or cp.get("street") or "",
                            "proximity": cp.get("proximity") or "",
                            "price": cp.get("sale_price") or "",
                            "map_type": mp["map_type"],
                            "page_number": mp["page_number"],
                            "source_file": os.path.basename(file_path),
                            "photo_data": cp,
                            "is_synthesized": True,
                            "status": "Verified from Photo Addenda"
                        }
                        comps.append(synth_pin)
                        pins.append(synth_pin)
                        known_comp_nums.add(cnum)

            has_dedicated_rental_map = any(
                re.search(r'rental', (mx.get("map_type") or ""), re.I)
                for mx in map_pages
            )
            if (is_rent or (is_loc and not has_dedicated_rental_map)) and refs.get("rental_comps"):
                known_rental_nums = set()
                for c in pins:
                    if c.get("item_type") == "Rental":
                        m = re.search(r'#?(\d+)', c.get("label", ""))
                        if m:
                            known_rental_nums.add(int(m.group(1)))

                for rc in refs.get("rental_comps", []):
                    rnum = rc.get("comp_num")
                    if rnum and rnum not in known_rental_nums:
                        matched_photo = next((p for p in comp_photos if p.get("comp_num") == rnum and (p.get("is_rental") or "rental" in (p.get("title", "") + p.get("caption", "")).lower())), None)
                        raw_r_addr = rc.get("address") or (matched_photo.get("address") if matched_photo else "") or ""
                        r_parts = self._split_full_address(raw_r_addr)
                        r_street = rc.get("street") or r_parts["street"] or raw_r_addr
                        if "," in r_street:
                            r_street = self._split_full_address(r_street)["street"] or r_street
                        synth_r_pin = {
                            "item_type": "Rental",
                            "label": f"Rental #{rnum}",
                            "street": r_street,
                            "address": raw_r_addr or r_street,
                            "city": rc.get("city") or r_parts["city"] or "",
                            "state": rc.get("state") or r_parts["state"] or "",
                            "zipcode": rc.get("zipcode") or r_parts["zipcode"] or "",
                            "proximity": rc.get("proximity") or (matched_photo.get("proximity") if matched_photo else "") or "",
                            "price": rc.get("monthly_rent") or (matched_photo.get("monthly_rent") if matched_photo else "") or "",
                            "map_type": mp["map_type"],
                            "page_number": mp["page_number"],
                            "source_file": os.path.basename(file_path),
                            "grid_data": rc,
                            "photo_data": matched_photo,
                            "is_synthesized": True,
                            "status": "Verified from Rental Schedule"
                        }
                        comps.append(synth_r_pin)
                        pins.append(synth_r_pin)
                        known_rental_nums.add(rnum)

            # Drop foreign-state footer/company addresses (e.g. lender/AMC address like Tucson, AZ on a TX report)
            allowed_states = set()
            if (sub or {}).get("state"):
                allowed_states.add((sub.get("state") or "").strip().upper())
            for _rc in list(refs.get("sales_comps", [])) + list(refs.get("rental_comps", [])):
                if _rc.get("state"):
                    allowed_states.add((_rc.get("state") or "").strip().upper())
            if allowed_states:
                pins = [
                    p for p in pins
                    if p.get("item_type") == "Subject"
                    or p.get("grid_data")
                    or p.get("photo_data")
                    or not (p.get("state") or "").strip()
                    or (p.get("state") or "").strip().upper() in allowed_states
                ]

            comps_only = [p for p in pins if p.get("item_type") == "Comparable"]
            rentals_only = [p for p in pins if p.get("item_type") == "Rental"]
            listings_only = [p for p in pins if p.get("item_type") == "Listing"]

            def pin_asc_key(p):
                if p.get("item_type") == "Subject":
                    return (0, 0, 0.0)
                it_rank = 1 if p.get("item_type") == "Comparable" else (2 if p.get("item_type") == "Rental" else 3)
                m = re.search(r'\d+', p.get("label", ""))
                num = int(m.group(0)) if m else 99
                mMiles = re.search(r'([0-9]+(?:\.[0-9]+)?)', p.get("distance", "") or p.get("proximity", ""))
                miles = float(mMiles.group(1)) if mMiles else 999.0
                return (it_rank, num, miles)

            comps.sort(key=pin_asc_key)
            comps_only.sort(key=pin_asc_key)
            rentals_only.sort(key=pin_asc_key)
            listings_only.sort(key=pin_asc_key)
            pins.sort(key=pin_asc_key)

            maps_data.append({
                "page_number": mp["page_number"],
                "map_type": mp["map_type"],
                "subject": sub,
                "comparables": rentals_only if is_rent else comps_only,
                "rentals": rentals_only,
                "comparables_only": comps_only,
                "listings": listings_only,
                "pins": pins,
                "has_rentals": len(rentals_only) > 0,
                "has_comparables": len(comps_only) > 0,
                "image_preview": f"data:image/jpeg;base64,{b64_str}"
            })

        sketches_data = []
        for sp in sketch_pages:
            sketch_info = self.process_sketch_page(sp["page_obj"], sp["page_number"], sp["sketch_type"], file_path)
            sketches_data.append(sketch_info)

        if process_sketches and not sketches_data and is_xml_embedded and refs.get("xml_sketches"):
            sketches_data = refs.get("xml_sketches")

        blank_photo_slots = [cp for cp in comp_photos if cp.get("is_missing_photo") or cp.get("is_blank_slot")]
        populated_comp_photos = [cp for cp in comp_photos if not (cp.get("is_missing_photo") or cp.get("is_blank_slot"))]

        return {
            "status": "success",
            "file_name": os.path.basename(file_path),
            "exhibit_type": ex_type or "all",
            "total_maps": len(maps_data),
            "total_sketches": len(sketches_data),
            "total_comparable_photos": len(populated_comp_photos),
            "maps": maps_data,
            "sketches": sketches_data,
            "comparable_photos": populated_comp_photos,
            "blank_photo_slots": blank_photo_slots,
            "blank_rental_slots": sorted({
                int(re.search(r'\d+', str(rc)).group(0))
                for rc in (refs.get("blank_rental_comps") or [])
                if re.search(r'\d+', str(rc))
            } if refs.get("blank_rental_comps") else []),
            "all_pins": all_pins,
            "reference_records": {
                "subject": refs.get("subject"),
                "sales_comps": refs.get("sales_comps", []),
                "rental_comps": refs.get("rental_comps", [])
            }
        }

    def export_results(self, all_pins: List[Dict[str, Any]]):
        """Exports extracted comparables and subject records to CSV, JSON, and XML."""
        if not all_pins:
            print("\nNo map callout pins to export.")
            return

        csv_path = os.path.join(self.output_dir, "comparables_summary.csv")
        fieldnames = [
            "Source File", "Map Type", "Page", "Item Type", "Label", 
            "Street", "City", "State", "Zipcode", "Full Address", 
            "Miles", "Distance", "Direction", "Proximity", "Price", 
            "Box Coordinates", "Raw OCR Text", "Image Path"
        ]

        with open(csv_path, mode="w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            for p in all_pins:
                writer.writerow({
                    "Source File": p.get("source_file", ""),
                    "Map Type": p.get("map_type", ""),
                    "Page": p.get("page_number", ""),
                    "Item Type": p.get("item_type", ""),
                    "Label": p.get("label", ""),
                    "Street": p.get("street", ""),
                    "City": p.get("city", ""),
                    "State": p.get("state", ""),
                    "Zipcode": p.get("zipcode", ""),
                    "Full Address": p.get("address", ""),
                    "Miles": p.get("miles", ""),
                    "Distance": p.get("distance", ""),
                    "Direction": p.get("direction", ""),
                    "Proximity": p.get("proximity", ""),
                    "Price": p.get("price", ""),
                    "Box Coordinates": p.get("box_coords", ""),
                    "Raw OCR Text": p.get("raw_text", ""),
                    "Image Path": p.get("image_crop_path", "")
                })
        print(f"\n[OK] CSV Summary exported: {csv_path}")

        # 2. Export JSON
        json_path = os.path.join(self.output_dir, "comparables_summary.json")
        with open(json_path, mode="w", encoding="utf-8") as f:
            json.dump(all_pins, f, indent=2)
        print(f"[OK] JSON Summary exported: {json_path}")

        # 3. Export XML
        xml_path = os.path.join(self.output_dir, "comparables_summary.xml")
        root = ET.Element("MapExtractionSummary")
        for p in all_pins:
            item_elem = ET.SubElement(root, "MapItem")
            for k, v in p.items():
                child = ET.SubElement(item_elem, k)
                child.text = str(v)
        tree = ET.ElementTree(root)
        tree.write(xml_path, encoding="utf-8", xml_declaration=True)
        print(f"[OK] XML Summary exported: {xml_path}")


def main():
    parser = argparse.ArgumentParser(description="Appraisal Map Extractor CLI: extracts subject and comp pins from appraisal maps.")
    parser.add_argument("-i", "--input", default=".", help="Path to input PDF or XML file, or directory of reports (default: current directory)")
    parser.add_argument("-o", "--output", default="map_output", help="Output directory (default: map_output)")
    parser.add_argument("--save-images", action="store_true", help="Save cropped callouts and annotated map overlay images")
    parser.add_argument("--ocr-engine", default="auto", choices=["auto", "easyocr", "pytesseract"], help="OCR engine to use")
    parser.add_argument("--dpi", type=int, default=200, help="Rendering DPI for PDF pages (default: 200)")

    args = parser.parse_args()

    extractor = MapExtractor(
        output_dir=args.output,
        save_images=args.save_images,
        ocr_engine=args.ocr_engine,
        dpi=args.dpi
    )

    targets = []
    if os.path.isfile(args.input):
        targets.append(args.input)
    elif os.path.isdir(args.input):
        for root_dir, dirs, files in os.walk(args.input):
            dirs[:] = [d for d in dirs if d.lower() not in ('.git', '.venv', 'venv', 'node_modules', '__pycache__', '.vscode', 'pramaan', 'appraisal_review', 'map_output', 'dist', 'build')]
            for file in files:
                if file.lower().endswith((".xml", ".pdf")):
                    targets.append(os.path.join(root_dir, file))

    if not targets:
        sample_downloads = os.path.expanduser(r"~\Downloads")
        if os.path.exists(sample_downloads):
            for file in os.listdir(sample_downloads):
                if file.lower().endswith((".xml", ".pdf")):
                    targets.append(os.path.join(sample_downloads, file))
                    break

    if not targets:
        print(f"No PDF or XML files found in '{args.input}'.")
        return

    print(f"Found {len(targets)} target file(s) to process.")
    all_extracted_pins = []
    for target in targets:
        pins = extractor.process_file(target)
        all_extracted_pins.extend(pins)

    extractor.export_results(all_extracted_pins)
    print("\nExtraction completed successfully!")


if __name__ == "__main__":
    main()
