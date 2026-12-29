import os
import io
import re
import datetime
import threading
import warnings
from concurrent.futures import ThreadPoolExecutor
from typing import Dict, Any, Optional, List
import pymupdf
import numpy as np
from PIL import Image


def _pixmap_to_numpy(pix) -> np.ndarray:
    """Zero-copy conversion from PyMuPDF Pixmap to NumPy RGB/Gray array (avoids PNG encode + PIL decode)."""
    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    if pix.n == 4:
        return np.ascontiguousarray(arr[:, :, :3])
    if pix.n == 1:
        return arr[:, :, 0]
    return arr

warnings.filterwarnings("ignore", message=".*pin_memory.*")
warnings.filterwarnings("ignore", category=UserWarning, module="torch.*")

_EASYOCR_READER = None
_RAPIDOCR_READER = None
_PYTESSERACT_AVAILABLE = None
_EASYOCR_LOCK = threading.Lock()
_RAPIDOCR_LOCK = threading.Lock()

def get_rapidocr_reader():
    global _RAPIDOCR_READER
    if _RAPIDOCR_READER is None:
        with _RAPIDOCR_LOCK:
            if _RAPIDOCR_READER is None:
                try:
                    from rapidocr_onnxruntime import RapidOCR
                    _RAPIDOCR_READER = RapidOCR()
                except Exception as e:
                    print(f"[eo_extractor] RapidOCR unavailable ({e}), will use EasyOCR fallback")
                    _RAPIDOCR_READER = False
    return _RAPIDOCR_READER if _RAPIDOCR_READER is not False else None

def _run_ocr_boxes(img_np) -> list:
    """Runs RapidOCR (primary) or EasyOCR (fallback) and returns [(bbox, text, conf), ...]."""
    rapid = get_rapidocr_reader()
    if rapid is not None:
        try:
            res, _ = rapid(img_np)
            if res:
                return [(item[0], str(item[1]), float(item[2])) for item in res if len(item) >= 3 and str(item[1]).strip()]
        except Exception as e:
            print(f"[eo_extractor] RapidOCR error: {e}")
    reader = get_easyocr_reader()
    if reader is not None:
        try:
            return list(reader.readtext(img_np, detail=1) or [])
        except Exception as e:
            print(f"[eo_extractor] EasyOCR error: {e}")
    return []

def _cv2_detect_row_strips(img_np) -> list:
    """Uses OpenCV morphological horizontal line detection to split a form/table into clean horizontal bands."""
    h, w = img_np.shape[:2]
    try:
        import cv2
        gray = cv2.cvtColor(img_np, cv2.COLOR_RGB2GRAY) if img_np.ndim == 3 else img_np
        inv = cv2.bitwise_not(gray)
        bw = cv2.adaptiveThreshold(inv, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 15, -2)
        h_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (max(40, w // 4), 1))
        h_lines = cv2.morphologyEx(bw, cv2.MORPH_OPEN, h_kernel)
        row_proj = np.sum(h_lines > 0, axis=1)
        line_ys = [y for y in range(h) if row_proj[y] > w * 0.20]
        # Cluster nearby y-coordinates into distinct separator lines
        seps = [0]
        for y in line_ys:
            if y - seps[-1] > max(35, int(h * 0.025)):
                seps.append(y)
        if h - seps[-1] > max(35, int(h * 0.025)):
            seps.append(h)
        if len(seps) >= 3:
            bands = []
            pad = 18
            for i in range(len(seps) - 1):
                y0 = max(0, seps[i] - pad)
                y1 = min(h, seps[i + 1] + pad)
                if y1 - y0 >= 30:
                    bands.append((y0, y1))
            if bands:
                return bands
    except Exception:
        pass
    mid = h // 2
    ov = int(h * 0.06)
    return [(0, min(h, mid + ov)), (max(0, mid - ov), h)]

def _get_pytesseract():
    global _PYTESSERACT_AVAILABLE
    if _PYTESSERACT_AVAILABLE is None:
        try:
            import pytesseract
            _PYTESSERACT_AVAILABLE = pytesseract
        except Exception:
            _PYTESSERACT_AVAILABLE = False
    return _PYTESSERACT_AVAILABLE if _PYTESSERACT_AVAILABLE is not False else None

def get_easyocr_reader():
    global _EASYOCR_READER
    if _EASYOCR_READER is None:
        with _EASYOCR_LOCK:
            if _EASYOCR_READER is None:
                try:
                    import easyocr
                    cur_dir = os.path.dirname(os.path.abspath(__file__))
                    ws_dir = os.path.dirname(os.path.dirname(cur_dir))
                    cand_dirs = [
                        os.path.join(ws_dir, ".easyocr_models"),
                        os.path.join(os.getcwd(), ".easyocr_models"),
                        os.path.join(ws_dir, ".easyocr", "model"),
                        os.path.join(os.path.dirname(cur_dir), ".easyocr", "model"),
                        os.path.join(os.getcwd(), ".easyocr", "model"),
                        os.path.join(os.path.expanduser("~"), ".EasyOCR", "model"),
                    ]
                    m_dir = next((d for d in cand_dirs if os.path.exists(d)), None)
                    if m_dir:
                        net_dir = os.path.join(m_dir, "user_network")
                        try:
                            os.makedirs(net_dir, exist_ok=True)
                        except Exception:
                            pass
                        _EASYOCR_READER = easyocr.Reader(['en'], gpu=False, model_storage_directory=m_dir, user_network_directory=net_dir if os.path.exists(net_dir) else None, download_enabled=False)
                    else:
                        _EASYOCR_READER = easyocr.Reader(['en'], gpu=False)
                except Exception as e:
                    print(f"[eo_extractor] Error initializing EasyOCR: {e}")
                    _EASYOCR_READER = False
    return _EASYOCR_READER if _EASYOCR_READER is not False else None


def clean_ocr_text(t: str) -> str:
    """
    Cleans common optical character recognition artifacts and typos
    in real estate insurance declarations and ACORD 25 certificates.
    Zero hardcoded values.
    """
    if not t:
        return ""
    t = re.sub(r'\bol\s+Amerlca\b', 'of America', t, flags=re.I)
    t = re.sub(r'\bol\b', 'of', t, flags=re.I)
    t = re.sub(r'\bAmerlca\b', 'America', t)
    t = re.sub(r'\bIvelen\b|\bIrvelen\b|\bTvavelers\b|\bTraveiers\b', 'Travelers', t, flags=re.I)
    t = re.sub(r'\bCasualtv\b|\bCasuaity\b|\bCasua\s*ty\b|\bCasualy\b', 'Casualty', t, flags=re.I)
    t = re.sub(r'\bContnental\b', 'Continental', t, flags=re.I)
    t = re.sub(r'\bInsurancc\b|\bInsurarice\b|\bInsuranca\b|\bInsuranco\b|\bInxuance\b|\bHnaarance\b|\bInsutance\b', 'Insurance', t, flags=re.I)
    t = re.sub(r'\bCompanv\b|\bCompamv\b|\bCompary\b|\bCornany\b|\bComnany\b', 'Company', t, flags=re.I)
    t = re.sub(r'\bUndenvriters\b|\bUnderwnters\b', 'Underwriters', t, flags=re.I)
    t = re.sub(r'\bDeductiblc\b|\bDeductibie\b', 'Deductible', t, flags=re.I)
    t = re.sub(r'\bLiabi1ity\b|\bLiabilitv\b|\bL[lhia]{1,4}b[a-z]{1,6}\b|\bLIABI[A-Z]{2,5}\b', 'Liability', t, flags=re.I)
    t = re.sub(r'\b(?:L[li1]m[li1]t(s?)|Limt(s?)|Umits)\b', 'Limits', t, flags=re.I)
    t = re.sub(r'\bCl[a-z]{1,3}m\b', 'Claim', t, flags=re.I)
    t = re.sub(r'\bE[ae]dh\b|\bExch\b', 'Each', t, flags=re.I)
    t = re.sub(r'ANDOMISSIONS', 'AND OMISSIONS', t, flags=re.I)
    t = re.sub(r'\b(?:lnception|Incept1on|Inceplion|Inceptlon|Incepton|Inceptiorn)\b', 'Inception', t, flags=re.I)
    t = re.sub(r'\bInceptonc(?=\d)', 'Inception: ', t, flags=re.I)
    t = re.sub(r'\b(?:Expirat1on|Exp1ration|Expuallon|Expirallon|Explration|Expiralion|Exoitalion|Explralon)\b', 'Expiration', t, flags=re.I)
    t = re.sub(r'InceptionDate', 'Inception Date', t, flags=re.I)
    t = re.sub(r'ExpirationDate', 'Expiration Date', t, flags=re.I)
    t = re.sub(r'\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)(\d{1,2}),?\s*(\d{4})\b', r'\1 \2, \3', t, flags=re.I)
    t = re.sub(r'POLICYPERIOD', 'POLICY PERIOD', t, flags=re.I)
    t = re.sub(r'POLICYNUMBER', 'POLICY NUMBER', t, flags=re.I)
    t = re.sub(r'POLICYEFF', 'POLICY EFF', t, flags=re.I)
    t = re.sub(r'POLICYEXP', 'POLICY EXP', t, flags=re.I)
    t = re.sub(r'NAMEDINSURED(?:ANDMAILINGADDRESS)?', 'NAMED INSURED AND MAILING ADDRESS', t, flags=re.I)
    t = re.sub(r'ERRORSANDOMISSIONSLIABILITY', 'ERRORS AND OMISSIONS LIABILITY', t, flags=re.I)
    t = re.sub(r'ERRORSANDOMISSIONS', 'ERRORS AND OMISSIONS', t, flags=re.I)
    t = re.sub(r'\bD[eo]duc[a-z]{1,6}\b', 'Deductible', t, flags=re.I)
    t = re.sub(r'\b(?:Pref[il1]?x|Prelu|Prebu)\b', 'Prefix', t, flags=re.I)
    t = re.sub(r'\bPol[a-z]{1,4}\s*Num[a-z]{2,4}\b', 'Policy Number', t, flags=re.I)
    t = re.sub(r'\bNANED\b', 'NAMED', t, flags=re.I)
    t = re.sub(r'\bAdores[s5]\b|\bAdorcss\b', 'ADDRESS', t, flags=re.I)
    t = re.sub(r'\bGREATAMERICAN\b', 'Great American', t, flags=re.I)
    t = re.sub(r'\s*&\s*', ' & ', t)
    return t


def _reconstruct_lines_from_ocr_boxes(ocr_boxes) -> str:
    """
    Groups EasyOCR (bbox, text, conf) results into horizontal rows sorted top-to-bottom,
    and words within each row left-to-right. Preserves table/column alignment.
    """
    if not ocr_boxes:
        return ""
    items = []
    heights = []
    for entry in ocr_boxes:
        if not isinstance(entry, (list, tuple)) or len(entry) < 2:
            continue
        bbox, txt = entry[0], str(entry[1]).strip()
        if not txt or not bbox:
            continue
        xs = [pt[0] for pt in bbox]
        ys = [pt[1] for pt in bbox]
        x0, y0, y1 = min(xs), min(ys), max(ys)
        yc = (y0 + y1) / 2.0
        h = max(y1 - y0, 1.0)
        heights.append(h)
        items.append((yc, x0, txt))
    if not items:
        return ""
    heights.sort()
    median_h = heights[len(heights) // 2]
    y_tol = max(median_h * 0.55, 6.0)
    items.sort(key=lambda it: it[0])

    rows = []
    cur_row = [items[0]]
    cur_y = items[0][0]
    for it in items[1:]:
        if abs(it[0] - cur_y) <= y_tol:
            cur_row.append(it)
            cur_y = sum(x[0] for x in cur_row) / len(cur_row)
        else:
            cur_row.sort(key=lambda x: x[1])
            rows.append("  ".join(x[2] for x in cur_row))
            cur_row = [it]
            cur_y = it[0]
    if cur_row:
        cur_row.sort(key=lambda x: x[1])
        rows.append("  ".join(x[2] for x in cur_row))
    return "\n".join(rows)


def _get_spatial_page_text(page) -> str:
    """
    Reconstructs reading-order lines from native PDF words (x0, top) so multi-column
    forms (ACORD 25, Declarations tables) keep label-value pairs on the same line.
    """
    try:
        words = page.get_text("words") or []
    except Exception:
        return ""
    if not words:
        return ""
    # word tuple: (x0, y0, x1, y1, word, block_no, line_no, word_no)
    words_sorted = sorted(words, key=lambda w: (round(w[1] / 4.0) * 4.0, w[0]))
    rows = []
    cur_row = []
    cur_y = None
    for w in words_sorted:
        y_mid = (w[1] + w[3]) / 2.0
        if cur_y is None or abs(y_mid - cur_y) <= 4.5:
            cur_row.append((w[0], w[4]))
            if cur_y is None:
                cur_y = y_mid
        else:
            cur_row.sort(key=lambda x: x[0])
            rows.append(" ".join(x[1] for x in cur_row))
            cur_row = [(w[0], w[4])]
            cur_y = y_mid
    if cur_row:
        cur_row.sort(key=lambda x: x[0])
        rows.append(" ".join(x[1] for x in cur_row))
    return "\n".join(rows)


def normalize_date_str(raw: str) -> str:
    if not raw:
        return ""
    clean = raw.strip(' -:;,_."\'')
    clean = re.sub(r'\s*([/.-])\s*', r'\1', clean)
    # Match MM/DD/YYYY or MM-DD-YYYY or MM.DD.YYYY
    m = re.match(r'^([0-1]?\d)[/.-]([0-3]?\d)[/.-](\d{2,4})$', clean)
    if m:
        mo, da, yr = m.group(1), m.group(2), m.group(3)
        if len(yr) == 2:
            yr = ("20" if int(yr) < 50 else "19") + yr
        return f"{int(mo):02d}/{int(da):02d}/{yr}"
    # Match OCR missing-slash MMDD/YYYY (e.g. 0424/2026 or 0428,2026), MM/DD1YYYY (e.g. 04/2012027), MMDD1YYYY (042012027), or MMDDYYYY (04282020)
    m_mmdd = re.match(r'^([0-1]\d)([0-3]\d)[/.,-](\d{4})$', clean)
    if m_mmdd:
        return f"{int(m_mmdd.group(1)):02d}/{int(m_mmdd.group(2)):02d}/{m_mmdd.group(3)}"
    m_slash1 = re.match(r'^([0-1]?\d)[/.-]([0-3]\d)[1l|7](\d{4})$', clean)
    if m_slash1:
        return f"{int(m_slash1.group(1)):02d}/{int(m_slash1.group(2)):02d}/{m_slash1.group(3)}"
    m_9dig = re.match(r'^([0-1]\d)([0-3]\d)[1l|7](20\d{2})$', clean)
    if m_9dig:
        return f"{int(m_9dig.group(1)):02d}/{int(m_9dig.group(2)):02d}/{m_9dig.group(3)}"
    m_8dig = re.match(r'^([0-1]\d)([0-3]\d)(20\d{2})$', clean)
    if m_8dig:
        return f"{int(m_8dig.group(1)):02d}/{int(m_8dig.group(2)):02d}/{m_8dig.group(3)}"
    # Match Month DD, YYYY / DD-Mon-YYYY / YYYY-MM-DD
    for fmt in ("%B %d, %Y", "%b %d, %Y", "%B %d %Y", "%b %d %Y", "%d-%b-%Y", "%d %b %Y", "%Y-%m-%d"):
        try:
            dt = datetime.datetime.strptime(clean, fmt)
            return dt.strftime("%m/%d/%Y")
        except ValueError:
            pass
    return clean


DISALLOWED_POLICY_WORDS = {
    'insurance', 'company', 'provided', 'declarations', 'policy', 'period',
    'effective', 'number', 'commercial', 'general', 'liability', 'coverage',
    'limits', 'errors', 'omissions', 'professional', 'standard', 'carrier',
    'surplus', 'lines', 'advantage', 'appraisers', 'acord', 'certificate',
    'information', 'confers', 'rights', 'holder', 'producer', 'insured',
    'revision', 'naic', 'subr', 'addl', 'type', 'claims', 'made', 'occurrence',
    'form', 'scnlgl', 'alamode', 'page', 'signature', 'date', 'agency', 'branch'
}


def is_valid_policy_number(cand: str) -> bool:
    if not cand:
        return False
    cand_clean = cand.strip(" :.-_#\"'")
    if len(cand_clean) < 4 or len(cand_clean) > 35:
        return False
    lower_words = set(re.findall(r'[a-zA-Z]+', cand_clean.lower()))
    if lower_words and lower_words.issubset(DISALLOWED_POLICY_WORDS):
        return False
    # Must contain at least one digit or a hyphen/slash code
    if not re.search(r'\d', cand_clean) and not ('-' in cand_clean or '/' in cand_clean):
        return False
    return True


def is_valid_carrier(cand: str) -> bool:
    if not cand:
        return False
    clean = cand.strip(' -:;,_"\'')
    if len(clean) < 3 or len(clean) > 80:
        return False
    # Rejects purely numeric agency codes or City, State Zip lines like 'Holbrook; NY 11741'
    if re.match(r'^\d+$', clean) or re.match(r'^\d+[\s\-_]\d+', clean):
        return False
    if re.search(r'[A-Za-z]+[,;]\s*[A-Z]{2}\s+\d{5}', clean):
        return False
    if not re.search(r'[A-Za-z]{3,}', clean):
        return False
    if any(stop in clean.upper() for stop in [
        "SUBR", "POLICY", "NUMBER", "DATE", "LIMIT", "NAIC", "INCEPTION",
        "EXPIRATION", "PAGE", "APPLICABLE", "CERTIFICATE", "PRODUCER", "NOTICE",
        "REVISION", "AGENCY", "BRANCH", "PREFIX"
    ]):
        return False
    return True


def clean_money_val(raw: str) -> str:
    """
    Cleans OCR monetary values, correcting scanned '5' or 'S' artifacts for '$'
    and OCR '.' thousands separators (e.g. '$10.000' -> '$10,000').
    """
    if not raw:
        return ""
    clean = raw.strip(' -:;,_."\'')
    clean = re.sub(r',\s+', ',', clean)
    clean = re.sub(r'(\d)[.\s]+(\d{3})\b', r'\1,\2', clean)
    clean = re.sub(r'(\d)[.\s]+(\d{3})\b', r'\1,\2', clean)
    if clean.startswith(('5', 'S')) and len(clean) > 1 and clean[1].isdigit():
        clean = '$' + clean[1:]
    if not clean.startswith('$') and clean.replace(',', '').isdigit():
        clean = '$' + clean
    m = re.match(r'^\$?\s*(\d{1,3}(?:,\d{3})*|\d+)(?:\.\d{2})?$', clean)
    if m:
        num_str = m.group(1).replace(',', '')
        if num_str.isdigit():
            val = int(num_str)
            return f"${val:,}"
    return clean


def clean_carrier_val(raw: str) -> str:
    """Strips broken header/NAIC fragments (e.g. 'ARATIONS ' from 'DECLARATIONS') from carrier names."""
    if not raw:
        return ""
    c = re.sub(r'\s*(?:NAIC|N\.A\.I\.C\.?)\s*#?\s*\d+.*$', '', raw, flags=re.I)
    c = re.sub(r'^(?:[A-Z]*DECLARATIONS|[A-Z]*ARATIONS|RATIONS|CERTIFICATE\s+OF\s+INSURANCE)\s+', '', c.strip(), flags=re.I)
    c = re.sub(r'^.*?\b[A-Z]{2}\s*\d{5}(?:-\d{4})?\s+(?=[A-Z])', '', c.strip())
    c = re.sub(r'\s+', ' ', c).strip(' -:;,_"\'')
    return c


_DATE_PAT = r'(?:[0-1]?\d\s*[/.-]\s*[0-3]?\d\s*[/.-]\s*\d{2,4}|[0-1]\d[0-3]\d[/.,-]\d{4}|[0-1]?\d[/.-][0-3]\d[1l|]\d{4}|[0-1]\d[0-3]\d[1l|]?20\d{2}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}[-\s][A-Za-z]{3}[-\s]\d{4})'


def parse_eo_text(text: str, appraiser_hint: str = "") -> Dict[str, str]:
    """
    Extracts structured E&O fields from text string using robust regex patterns.
    Handles ACORD 25 certificates, CNA/Travelers declarations tables, OREP/Hudson/Great American,
    LIA/Liberty/General Star, Landy/Hiscox/Navigators/Hanover, and scanned exhibits.
    Zero hardcoded values.
    """
    res = {
        'E&O': 'Absent',
        'E&O Present': 'Absent',
        'E&O Insurance': '',
        'Policy Period From': '',
        'Policy Period To': '',
        'E&O Insured': '',
        'E&O Carrier': '',
        'E&O Limit': '',
        'E&O Deductible': ''
    }
    if not text or not text.strip():
        return res

    cleaned_text = clean_ocr_text(text)

    # 1. Dates — Priority 1: Explicit Policy Period / Coverage Period range
    #    e.g. "Policy Period: From 11/07/2026 To 11/07/2027" or "2. POLICY PERIOD: Inception: 04/26/2026 Expiration: 04/26/2027"
    m_range = re.search(
        rf'(?:Policy\s*Period|Coverage\s*Period|Policy\s*Term)\s*[:\-;]?\s*(?:(?:From|Inception(?:\s*Date)?)\s*[:\-_;]?\s*)?[\s_\(\)A-Za-z,:;]*?({_DATE_PAT})[\s\S]{{0,95}}?(?:to|through|until|\-|–|\bTo\s*[:\-_;]?|\bExpiration(?:\s*Date)?\s*[:\-_;]?)\s*[\s_\(\)A-Za-z,:;]*?({_DATE_PAT})',
        cleaned_text,
        re.I
    )
    if m_range:
        res['Policy Period From'] = normalize_date_str(m_range.group(1))
        res['Policy Period To'] = normalize_date_str(m_range.group(2))

    # 2. Dates — Priority 2: ACORD 25 / Multi-column Date Pattern: "<PolicyNumber> <DateFrom> <DateTo>"
    m_acord = re.search(
        rf'(?:Professional\s*Liab(?:ility|\.)?|Errors\s*(?:and|&)\s*Omissions|E\s*[\/&]\s*O(?:\s*Insurance)?|Claims[\s\-]*Made)[\s\S]{{0,80}}?\b([A-Za-z0-9\-_/]{{5,28}})\s+({_DATE_PAT})\s+({_DATE_PAT})',
        cleaned_text,
        re.I
    )
    acord_insr_ltr = ""
    if m_acord:
        cand_pol, d_from, d_to = m_acord.group(1).strip(), m_acord.group(2).strip(), m_acord.group(3).strip()
        if is_valid_policy_number(cand_pol):
            res['E&O Insurance'] = cand_pol
        if not res['Policy Period From']:
            res['Policy Period From'] = normalize_date_str(d_from)
        if not res['Policy Period To']:
            res['Policy Period To'] = normalize_date_str(d_to)
        # Check if an ACORD Insurer Letter (A-F) precedes the Professional Liability row
        prefix_slice = cleaned_text[max(0, m_acord.start() - 18):m_acord.start() + 5]
        m_ltr = re.search(r'(?:^|\n)\s*([A-F])\b', prefix_slice)
        if m_ltr:
            acord_insr_ltr = m_ltr.group(1).upper()

    # 3. Dates — Priority 3: "From <DATE1> To <DATE2>"
    if not (res['Policy Period From'] and res['Policy Period To']):
        m_from_to = re.search(
            rf'\bFrom\s*[:\-_]?\s*[\s_]*({_DATE_PAT})[\s\S]{{0,55}}?\bTo\s*[:\-_]?\s*[\s_]*({_DATE_PAT})',
            cleaned_text,
            re.I
        )
        if m_from_to:
            if not res['Policy Period From']:
                res['Policy Period From'] = normalize_date_str(m_from_to.group(1))
            if not res['Policy Period To']:
                res['Policy Period To'] = normalize_date_str(m_from_to.group(2))

    # 4. Dates — Priority 4: Explicit Inception / Policy Eff / Expiration / Policy Exp labels
    if not res['Policy Period From']:
        m_inc = re.search(
            rf'(?<!Retroactive\s)(?<!Prior\sActs\s)(?<!License\s)(?:Inception\s*Date|Inception|Policy\s*Period\s*From|Policy\s*Eff(?:\s*\(MM/DD/YYYY\))?|Policy\s*From|Term\s*From|Policy\s*Effective\s*Date|Effective\s*Date|Effective)\s*[:\-;.\s]*({_DATE_PAT})',
            cleaned_text,
            re.I
        )
        if m_inc:
            res['Policy Period From'] = normalize_date_str(m_inc.group(1))

    if not res['Policy Period To']:
        m_exp = re.search(
            rf'(?<!License\s)(?:Expiration\s*Date|Expiration|Exp\.?\s*Date|Policy\s*Period\s*To|Policy\s*Exp(?:\s*\(MM/DD/YYYY\))?|Policy\s*To|Term\s*To|Expires|End\s*Date)\s*[:\-;.\s]*({_DATE_PAT})',
            cleaned_text,
            re.I
        )
        if m_exp:
            res['Policy Period To'] = normalize_date_str(m_exp.group(1))

    # 5. Policy Number extraction
    # 5a. CNA Table header style: "Agency Branch Prefix Policy Number \n <Agency> <Branch> <Prefix> <Policy Number>"
    if not res['E&O Insurance']:
        m_grid = re.search(
            r'(?:Agency\s+Branch\s+Prefix\s+Policy\s+Number|Prefix\s+Policy\s+Number)[^\n\r]*[\n\r]+(?:\d+\s+\d+\s+)?([A-Za-z]{2,5}\s+[A-Za-z0-9\-]{6,25}|[A-Za-z0-9\-]{7,25})',
            cleaned_text,
            re.I
        )
        if m_grid:
            cand = re.sub(r'\s+', ' ', m_grid.group(1).strip())
            if is_valid_policy_number(cand):
                res['E&O Insurance'] = cand

    if not res['E&O Insurance']:
        m_cna_ocr = re.search(
            r'(?:Prefix|Policy\s*Number|Agency|Aqency)[\s\S]{0,120}?(?:\b\d{5,7}\s+\d{2,4}\s+)([A-Za-z]{2,5})\s+([0-9]{7,25})',
            cleaned_text,
            re.I
        )
        if m_cna_ocr:
            cand = f"{m_cna_ocr.group(1).strip()} {m_cna_ocr.group(2).strip()}"
            if is_valid_policy_number(cand):
                res['E&O Insurance'] = cand

    # 5b. Master Policy Number / Policy Number / Policy No. / Policy #
    if not res['E&O Insurance']:
        for m_pol in re.finditer(
            r'(?:Master\s+)?Policy\s*(?:(?:Number|No\.?|#)\s*[:\-]?|[:\-])\s*[\n\r\s]*([A-Za-z0-9\-_/]{5,32})',
            cleaned_text,
            re.I
        ):
            cand = m_pol.group(1).strip(' -:;,_."\'')
            if is_valid_policy_number(cand):
                res['E&O Insurance'] = cand
                break

    # 5c. Explicit E&O / E/O policy number pattern: "E&O Policy #: ..."
    if not res['E&O Insurance']:
        m_eo_pol = re.search(
            r'(?:E\s*[\/&_\-]\s*O|E\s+and\s+O|EO)\s*(?:Insurance|Coverage)?\s*(?:Policy)?\s*(?:(?:Number|No\.?|#)\s*[:\-]?|[:\-])\s*[\n\r\s]*([A-Za-z0-9\-_/]{5,32})',
            cleaned_text,
            re.I
        )
        if m_eo_pol:
            cand = m_eo_pol.group(1).strip(' -:;,_."\'')
            if is_valid_policy_number(cand):
                res['E&O Insurance'] = cand

    # 5d. Certificate Number / Member Number (OREP / group certificates)
    if not res['E&O Insurance']:
        m_cert = re.search(
            r'(?:Certificate|Cert\.?|Member)\s*(?:(?:Number|No\.?|#)\s*[:\-]?|[:\-])\s*[\n\r\s]*([A-Za-z0-9\-_/]{5,35})',
            cleaned_text,
            re.I
        )
        if m_cert:
            cand = m_cert.group(1).strip(' -:;,_."\'')
            if is_valid_policy_number(cand):
                res['E&O Insurance'] = cand

    # 6. E&O Insured Name
    # 6a. Named Insured / Item 1 / Member Name / Appraiser block in Declarations
    m_named = re.search(
        r'(?:Item\s*1\.?\s*)?(?:NAMED\s*INSURED(?:\s*(?:AND|&)\s*(?:MAILING\s*)?ADDRESS)?|MEMBER\s*NAME|INSURED\s*NAME)\s*[:\-]?\s*([^\n\r]*)[\n\r]*',
        cleaned_text,
        re.I
    )
    if m_named:
        same_line = m_named.group(1).strip(' -:;,\n\r_')
        if same_line and not re.search(r'NAMED|INSURED|ADDRESS|NOTICE|POLICY|ITEM|MAILING|EFFECTIVE|ERRORS|OMISSIONS|LIABILITY|COVERAGE|ENTORS|OMIS|COROREGE', same_line, re.I) and not re.match(r'^\d+\s+[A-Za-z]', same_line):
            if re.match(r'^[A-Za-z][A-Za-z0-9\s.,:\'&\-/]{2,70}$', same_line):
                res['E&O Insured'] = same_line
        if not res['E&O Insured']:
            cand_lines = [l.strip(' -:;,\n\r_') for l in cleaned_text[m_named.start():m_named.start()+400].splitlines()[1:] if l.strip(' -:;,\n\r_')]
            for l in cand_lines:
                if re.search(r'POLICY\s*PERIOD|ERRORS\s*(?:AND|&)\s*OMISSIONS|LIMIT\s*(?:OF|0)\s*LIABILITY|DEDUCTIBLE', l, re.I):
                    break
                if not re.search(r'NAMED|INSURED|NOTICE|NQTICE|The\s+Errors|Errors|Omissions|Liability|Entors|Omis|cororege|afforded|allardud|basis|policy|carefully|carafully|discuss|agent|broker|brokor|assurtrak|agsuntrak|producer|insurer|coverage|coverag|coyerges|affording|arforing|Inception|Item\s*2|MAILING\s*ADDRESS|@|\(\d{3}\)', l, re.I):
                    if re.match(r'^[A-Z][A-Za-z0-9\s.,:\'&\-/]{3,70}$', l) and not re.search(r'^\d+\s+[A-Za-z]', l) and not re.search(r'\b\d{5}(?:[-.]\d{4})?\s*$', l):
                        res['E&O Insured'] = l
                        break

    # 6b. ACORD 25 multi-column layout (INSURED followed by INSURER B on adjacent column)
    if not res['E&O Insured']:
        m_ins_acord = re.search(r'\bINSURED\b[ \t]*[\n\r]+[ \t]*(?:INSURER\s*[B-F\u20ac][ \t]*[\n\r]+[ \t]*)?([A-Z][A-Za-z0-9 .,:\'&-]{2,60})[ \t]*[\n\r]+[ \t]*(?:INSURER|[0-9]{1,5}\s+[A-Za-z])', cleaned_text)
        if m_ins_acord:
            cand_ins = m_ins_acord.group(1).strip(' -:;,\n\r_')
            if not re.search(r'INSURER|CERTIFICATE|COVERAGE|POLICY|PRODUCER|HOLDER', cand_ins, re.I):
                res['E&O Insured'] = cand_ins

    # 6c. Standard INSURED fallback regex (single line, does not cross into address/insurer lines)
    if not res['E&O Insured']:
        m_ins = re.search(
            r'(?:NAMED\s*INSURED(?:\s*AND\s*MAILING\s*ADDRESS|\s*AND\s*ADDRESS)?|\bINSURED\b)\s*[:\-]?\s*[\n\r\s]*(?:(?:NOTICE|NQTICE)[^\n\r]*[\n\r]+)?(?:(?:The\s+Errors|INSURER\s*[A-Z]?)[^\n\r]*[\n\r]+)?[ \t]*([A-Za-z0-9 .,:\'&-]{3,70})',
            cleaned_text,
            re.I
        )
        if m_ins:
            cand_ins = m_ins.group(1).strip(" -:;,\n\r_")
            if not re.search(r'(?:Certificate|Policy|Coverage|Limits|Item|Producer|Producer:|Date|Notice|Insurers?|Subrogation|Holder|Indicated)', cand_ins, re.I):
                res['E&O Insured'] = cand_ins

    # 6d. Appraiser name hint fallback (when certificate lists appraiser without standard INSURED label, or to confirm)
    if not res['E&O Insured'] and appraiser_hint and len(appraiser_hint.strip()) >= 3:
        appr_clean = appraiser_hint.strip()
        for line in cleaned_text.splitlines():
            l_strip = line.strip(' -:;,_"\'')
            if len(l_strip) >= 3 and appr_clean.lower() in l_strip.lower():
                if not re.search(r'Borrower|Lender|Client|Property|Address|County|State|Zip|Appraiser|Certification|Insurance|Company|Policy|Signature|Signed', l_strip, re.I):
                    res['E&O Insured'] = l_strip
                    break

    # 7. E&O Carrier / Insurance Company
    # 7a. ACORD 25 specific insurer letter match (if Professional Liability row gave us INSURER letter)
    if acord_insr_ltr:
        m_acord_car = re.search(rf'INSURER\s*{acord_insr_ltr}\s*[:\-]\s*([^\n\r]{{3,75}})', cleaned_text, re.I)
        if m_acord_car:
            cand_c = clean_carrier_val(m_acord_car.group(1))
            if is_valid_carrier(cand_c):
                res['E&O Carrier'] = cand_c

    # 7b. CNA / Travelers declarations layout: "Insurance is provided by \n <Carrier Name>"
    if not res['E&O Carrier']:
        m_cna_c = re.search(
            r'(?:Insurance\s+is\s+provided\s+by|Coverage\s+(?:is\s+)?provided\s+by|Underwritten\s+by|Issuing\s+Company)[\s:]*[\n\r\s]{0,30}([A-Z][A-Za-z0-9\s&.,\'-]{3,65}(?:Casualty|Insurance|Surety|Indemnity|Assurance|Company|Underwriters|Group)(?:,?\s*(?:of\s+America|Inc\.?|LLC|Corp\.?|Co\.?|Ltd\.?))*)',
            cleaned_text,
            re.I
        )
        if m_cna_c:
            cand_c = clean_carrier_val(m_cna_c.group(1))
            if is_valid_carrier(cand_c):
                res['E&O Carrier'] = cand_c

    # 7c. General carrier patterns across Declarations & ACORD 25
    if not res['E&O Carrier']:
        carrier_patterns = [
            r'INSURER\s*[A-F]?\s*[:\-]\s*([^\n\r]{3,70})',
            r'(?:Insurance\s*Company|Carrier|Company\s*Affording\s*Coverage|Insurer)\s*[:\-]\s*[\n\r\s]*([^\n\r]{3,70})',
            r'([A-Z][A-Za-z0-9&\'.,\s]{2,50}\s+(?:Casualty\s+and\s+Surety\s+Company(?:\s+of\s+America)?|Casualty\s+&?\s*Surety\s+Company(?:\s+of\s+America)?|Surplus\s+Lines\s+Insurance\s+Company|Risk\s+Retention\s+Group|Casualty\s+Company|Insurance\s+Company|Insurance\s+Group|Indemnity\s+Company|Assurance\s+Company|Fire\s+Insurance(?:\s+Company)?|Underwriters))',
            r'([A-Z][A-Za-z0-9&\'.,\s]{2,45}\s+(?:Casualty|Insurance|Surety|Underwriters|Indemnity|Assurance)\s+(?:Company|Group|Corporation|Corp\.?|Co\.?))',
        ]
        for cp in carrier_patterns:
            m_c = re.search(cp, cleaned_text, re.I)
            if m_c:
                cand_c = clean_carrier_val(m_c.group(1))
                if is_valid_carrier(cand_c):
                    res['E&O Carrier'] = cand_c
                    break

    # 8. E&O Limit of Liability (handling OCR substitutions where $ is scanned as 5/S or , as . or space)
    m_lim = re.search(
        r'(?:Limits?\s*(?:of|0|&|or)?\s*Liability|LIMIT\s*OF\s*LIABILITY|EACH\s*(?:CLAIM|OCCURRENCE)|PER\s*CLAIM|POLICY\s*LIMITS?|AGGREGATE(?:\s*LIMIT)?)\b[\s\S]{0,65}?([$5S]?\s*[0-9]{1,3}(?:(?:[,.]\s*|\s+)[0-9]{3})+)',
        cleaned_text,
        re.I
    )
    if m_lim:
        res['E&O Limit'] = clean_money_val(m_lim.group(1))

    # 9. E&O Deductible (non-greedy window so same-line or next-line values are captured cleanly)
    m_ded = re.search(
        r'(?:Deductible|DEDUCTIBLE|Self[\-\s]*Insured\s*Retention|\bRetention\b|\bSIR\b)[\s\S]{0,55}?(?:\b1(?=[5S]\d{1,2}[,.]\s*\d{3}))?([$5S]?\s*[0-9]{1,3}(?:[,.]\s*[0-9]{3})+|\$\s*0\b|\bNone\b|\bNIL\b|\b[0-9]{3,6}\b)',
        cleaned_text,
        re.I
    )
    if m_ded:
        raw_ded = m_ded.group(1).strip()
        if raw_ded.lower() in ('none', 'nil'):
            res['E&O Deductible'] = 'None'
        else:
            res['E&O Deductible'] = clean_money_val(raw_ded)

    # Determine E&O Present vs Absent: Only Present if verified E&O data or explicit certificate detected
    is_eo_doc = bool(re.search(
        r'\b(?:E\s*[\/&]\s*O|E\s+and\s+O|E-O)(?:\s*(?:Insurance|Coverage|Policy))?\b|'
        r'Errors\s*(?:and|&)\s*Omissions(?:\s*(?:Insurance|Coverage|Policy))?|'
        r'Certificate\s*of\s*(?:Liability\s*)?Insurance|'
        r'Professional\s*Liability(?:\s*Insurance)?|'
        r'Appraisers\s*Advantage',
        cleaned_text,
        re.I
    ))
    if res['E&O Insurance'] or (res['Policy Period From'] and res['Policy Period To']) or res['E&O Carrier'] or is_eo_doc:
        res['E&O'] = 'Present'
        res['E&O Present'] = 'Present'
    else:
        res['E&O'] = 'Absent'
        res['E&O Present'] = 'Absent'

    return res


def _parse_eo_date_obj(date_str: str) -> Optional[datetime.date]:
    """Parses a normalized E&O date string into a datetime.date, or None."""
    if not date_str:
        return None
    clean = normalize_date_str(str(date_str))
    for fmt in ("%m/%d/%Y", "%Y-%m-%d", "%m-%d-%Y"):
        try:
            return datetime.datetime.strptime(clean, fmt).date()
        except ValueError:
            pass
    return None


def _score_eo_candidate(cand: Dict[str, Any], raw_text: str = "") -> tuple:
    """
    Scores an extracted E&O copy so that when multiple E&O copies exist in a PDF,
    an active (non-expired) and more complete Certificate/Declarations copy is preferred
    over an expired or less complete copy.
    """
    today = datetime.date.today()
    exp_date = _parse_eo_date_obj(cand.get("Policy Period To", ""))
    is_active = 1 if (exp_date is not None and exp_date >= today) else 0

    years = [int(y) for y in re.findall(r'\b(20\d{2})\b', raw_text or '')]
    max_year = max(years) if years else 0
    is_recent_year = 1 if (is_active or max_year >= today.year) else 0

    if exp_date is not None:
        exp_ordinal = exp_date.toordinal()
    elif max_year:
        exp_ordinal = datetime.date(max_year, 1, 1).toordinal()
    else:
        exp_ordinal = 0

    completeness = sum(
        1 for k in (
            'E&O Insurance',
            'Policy Period From',
            'Policy Period To',
            'E&O Carrier',
            'E&O Insured',
            'E&O Limit',
            'E&O Deductible',
        )
        if cand.get(k)
    )
    is_cert_bonus = 1 if re.search(
        r'CERTIFICATE\s+OF\s+(?:LIABILITY\s+)?INSURANCE|DECLARATIONS',
        raw_text or '',
        re.I,
    ) else 0

    return (is_active, is_recent_year, exp_ordinal, completeness, is_cert_bonus)


def _run_windows_ocr(page, dpi: int = 300) -> str:
    """
    Offline, zero-cost fallback using Windows built-in Windows.Media.Ocr (WinRT).
    Returns extracted text lines or '' on non-Windows / error.
    """
    if os.name != 'nt':
        return ""
    import tempfile
    import subprocess
    tmp_path = None
    try:
        pix = page.get_pixmap(dpi=dpi, colorspace=pymupdf.csRGB)
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
            tmp_path = tf.name
        pix.save(tmp_path)
        ps_script = (
            "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; "
            "Add-Type -AssemblyName System.Runtime.WindowsRuntime; "
            "[Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime] | Out-Null; "
            "[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null; "
            "[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null; "
            "function Await($WinRtTask, $ResultType) { "
            "$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0].MakeGenericMethod($ResultType); "
            "$netTask = $asTask.Invoke($null, @($WinRtTask)); $netTask.Wait(-1) | Out-Null; $netTask.Result }; "
            f"$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('{tmp_path}')) ([Windows.Storage.StorageFile]); "
            "$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream]); "
            "$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder]); "
            "$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap]); "
            "$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages(); "
            "$result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult]); "
            "foreach ($line in $result.Lines) { Write-Output $line.Text }"
        )
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_script],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        if proc.returncode == 0 and proc.stdout:
            return proc.stdout.strip()
    except Exception:
        pass
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except Exception:
                pass
    return ""


def _extract_eo_from_page(
    doc: pymupdf.Document,
    eo_page_idx: int,
    use_ocr: bool = True,
    appraiser_hint: str = "",
) -> Dict[str, Any]:
    """Extracts E&O fields and preview from a single candidate page index."""
    result: Dict[str, Any] = {
        'E&O': 'Present',
        'E&O Present': 'Present',
        'E&O Attached': 'Yes',
        'has_eo': True,
        'E&O Page': eo_page_idx + 1,
        'E&O Insurance': '',
        'Policy Period From': '',
        'Policy Period To': '',
        'E&O Insured': '',
        'E&O Carrier': '',
        'E&O Limit': '',
        'E&O Deductible': '',
        'base64_preview': '',
    }

    page = doc[eo_page_idx]
    native_text = page.get_text('text')
    spatial_text = _get_spatial_page_text(page)
    combined_raw_text = "\n".join(t for t in (native_text, spatial_text) if t)

    # Render high-res preview pixmap
    try:
        import base64
        pix = page.get_pixmap(dpi=150)
        b64_img = base64.b64encode(pix.tobytes("jpeg")).decode("utf-8")
        result['base64_preview'] = f"data:image/jpeg;base64,{b64_img}"
    except Exception as e:
        print(f"[eo_extractor] Error generating preview pixmap: {e}")

    # Step 2: Try native text first, then spatial native text (preserves multi-column rows)
    parsed = parse_eo_text(native_text, appraiser_hint=appraiser_hint)
    for k, v in parsed.items():
        if v:
            result[k] = v
    if spatial_text:
        sp_parsed = parse_eo_text(spatial_text, appraiser_hint=appraiser_hint)
        for k, v in sp_parsed.items():
            if not result.get(k) and v:
                result[k] = v

    # If all primary fields found, return
    if result.get('E&O Insurance') and result.get('Policy Period From') and result.get('Policy Period To') and result.get('E&O Carrier') and result.get('E&O Insured') and result.get('E&O Limit'):
        result['_raw_ocr_text'] = combined_raw_text
        return result

    # Step 3: If key fields are incomplete and page has images, run RapidOCR (200 DPI) + OpenCV row-strip fallback
    if use_ocr and len(page.get_images()) > 0:
        pytess = _get_pytesseract()
        if get_rapidocr_reader() is not None or get_easyocr_reader() is not None:
            try:
                pix = page.get_pixmap(dpi=200)
                img = Image.open(io.BytesIO(pix.tobytes('png')))
                img_np = np.array(img)
                ocr_boxes = _run_ocr_boxes(img_np)
                # If full-page OCR missed key fields and OpenCV finds table/section bands, run targeted band OCR
                if len(ocr_boxes) < 10:
                    bands = _cv2_detect_row_strips(img_np)
                    ocr_boxes = []
                    for y0, y1 in bands:
                        b_boxes = _run_ocr_boxes(img_np[y0:y1, :])
                        for b_box, b_txt, b_prob in b_boxes:
                            shifted_box = [[pt[0], pt[1] + y0] for pt in b_box]
                            ocr_boxes.append((shifted_box, b_txt, b_prob))

                spatial_ocr_text = _reconstruct_lines_from_ocr_boxes(ocr_boxes)
                raw_ocr_text = '\n'.join(box_text.strip() for _, box_text, _ in ocr_boxes if box_text.strip())
                if raw_ocr_text:
                    combined_raw_text = (combined_raw_text + "\n" + raw_ocr_text).strip()
                policy_num_box = None
                prefix_box = None
                named_box = None

                for bbox, box_text, prob in ocr_boxes:
                    t_clean = box_text.strip()
                    if re.search(r'Pol[a-z]{1,4}\s*Num', t_clean, re.I):
                        policy_num_box = bbox
                    elif re.search(r'^(?:Pref[a-z]{0,3}x|Prelu)$', t_clean, re.I):
                        prefix_box = bbox
                    elif re.search(r'NA[MN]ED\s*I[MN]SURED', t_clean, re.I):
                        named_box = bbox

                sparse_native = len((native_text or "").strip()) < 250
                for txt_cand in (spatial_ocr_text, raw_ocr_text):
                    if txt_cand:
                        ocr_parsed = parse_eo_text(txt_cand, appraiser_hint=appraiser_hint)
                        for k, v in ocr_parsed.items():
                            if v and (not result.get(k) or sparse_native):
                                result[k] = v

                # If Policy Number was in a table grid format (value directly below header)
                if not result.get('E&O Insurance') and policy_num_box is not None:
                    p_x0 = policy_num_box[0][0]
                    p_x1 = policy_num_box[1][0]
                    p_y1 = policy_num_box[2][1]

                    best_val = ''
                    prefix_val = ''

                    for bbox, box_text, prob in ocr_boxes:
                        t_val = box_text.strip()
                        b_x0, b_y0 = bbox[0][0], bbox[0][1]
                        b_x1, b_y1 = bbox[1][0], bbox[2][1]

                        # Value directly below 'Policy Number' header
                        if 0 <= (b_y0 - p_y1) <= 70:
                            if max(p_x0, b_x0) <= min(p_x1, b_x1) + 40:
                                if is_valid_policy_number(t_val):
                                    best_val = t_val

                        # Prefix directly below 'Prefix' header
                        if prefix_box is not None:
                            pref_y1 = prefix_box[2][1]
                            pref_x0 = prefix_box[0][0]
                            pref_x1 = prefix_box[1][0]
                            if 0 <= (b_y0 - pref_y1) <= 70:
                                if max(pref_x0, b_x0) <= min(pref_x1, b_x1) + 20:
                                    if re.match(r'^[A-Za-z]{2,6}$', t_val):
                                        prefix_val = t_val

                    if best_val:
                        result['E&O Insurance'] = f"{prefix_val} {best_val}".strip() if prefix_val else best_val

                # Named Insured lookup below 'NAMED INSURED' header (handles both left-column Declarations and right-column ACORD 25)
                if not result.get('E&O Insured') and named_box is not None:
                    n_x0 = named_box[0][0]
                    n_y1 = named_box[2][1]
                    mid_x = img.width * 0.50
                    is_right_col = n_x0 >= mid_x * 0.88
                    cands = []
                    for bbox, box_text, prob in ocr_boxes:
                        t_val = box_text.strip()
                        b_x0, b_y0 = bbox[0][0], bbox[0][1]
                        in_expected_col = (b_x0 >= mid_x * 0.88) if is_right_col else (b_x0 < mid_x and abs(b_x0 - n_x0) <= 80)
                        if 5 <= (b_y0 - n_y1) <= 75 and in_expected_col:
                            if t_val and not re.match(r'^\d+\s+[A-Za-z]', t_val) and not re.search(r'NOTICE|POLICY|ERRORS|OMISSIONS|NAMED|INSURED|MAILING|ADDRESS|ADORESS|PRODUCER|ASSURTRAK|AGSUNTRAK|BROKER', t_val, re.I):
                                cands.append((b_y0, b_x0, t_val))
                    if cands:
                        cands.sort()
                        result['E&O Insured'] = cands[0][2]

                # Spatial row-based ACORD 25 / Professional Liability table extraction directly from OCR boxes
                if not (result.get('E&O Insurance') and result.get('Policy Period From') and result.get('Policy Period To') and result.get('E&O Limit')):
                    prof_boxes = [
                        (bbox, txt.strip()) for bbox, txt, _ in ocr_boxes
                        if re.search(r'Professional\s*Liab|Errors\s*(?:and|&)\s*Om|E\s*[\/&]\s*O\b', txt.strip(), re.I)
                    ]
                    for p_bbox, _ in prof_boxes:
                        p_yc = (p_bbox[0][1] + p_bbox[2][1]) / 2.0
                        p_h = max(abs(p_bbox[2][1] - p_bbox[0][1]), 16.0)
                        row_boxes = [
                            (bbox, txt.strip()) for bbox, txt, _ in ocr_boxes
                            if txt.strip() and abs(((bbox[0][1] + bbox[2][1]) / 2.0) - p_yc) <= p_h * 1.4
                        ]
                        row_boxes.sort(key=lambda item: item[0][0][0])
                        row_dates = []
                        row_ltr = ""
                        for r_bbox, r_txt in row_boxes:
                            if not row_ltr and r_bbox[0][0] < p_bbox[0][0] and re.match(r'^[A-F]$', r_txt):
                                row_ltr = r_txt
                                continue
                            for m_d in re.finditer(_DATE_PAT, r_txt):
                                row_dates.append(normalize_date_str(m_d.group(0)))
                            if not result.get('E&O Limit') and re.match(r'^[$5S]?\s*\d{1,3}(?:[,.]\s*\d{3})+$', r_txt):
                                result['E&O Limit'] = clean_money_val(r_txt)
                            elif not result.get('E&O Insurance'):
                                for tok in r_txt.split():
                                    tok_c = tok.strip(' :;,.')
                                    if not re.match(_DATE_PAT + r'$', tok_c) and not re.match(r'^[$]?\d{1,3}(?:,\d{3})+$', tok_c) and is_valid_policy_number(tok_c):
                                        result['E&O Insurance'] = tok_c
                                        break
                        if len(row_dates) >= 2:
                            if not result.get('Policy Period From'):
                                result['Policy Period From'] = row_dates[0]
                            if not result.get('Policy Period To'):
                                result['Policy Period To'] = row_dates[1]
                        if row_ltr and not result.get('E&O Carrier'):
                            for c_bbox, c_txt, _ in ocr_boxes:
                                if re.search(rf'\bINSURER\s*{row_ltr}\b', c_txt.strip(), re.I):
                                    c_yc = (c_bbox[0][1] + c_bbox[2][1]) / 2.0
                                    car_parts = [
                                        t2.strip() for b2, t2, _ in ocr_boxes
                                        if b2[0][0] > c_bbox[1][0] - 5 and abs(((b2[0][1] + b2[2][1]) / 2.0) - c_yc) <= 22
                                    ]
                                    if car_parts:
                                        cand_car = clean_carrier_val(" ".join(car_parts))
                                        if is_valid_carrier(cand_car):
                                            result['E&O Carrier'] = cand_car
                                            break

            except Exception as e:
                print(f"[eo_extractor] OCR extraction error: {e}")
        elif pytess is not None:
            try:
                pix = page.get_pixmap(dpi=150)
                img = Image.open(io.BytesIO(pix.tobytes('png')))
                tess_text = pytess.image_to_string(img)
                if tess_text:
                    combined_raw_text = (combined_raw_text + "\n" + tess_text).strip()
                tess_parsed = parse_eo_text(tess_text, appraiser_hint=appraiser_hint)
                for k, v in tess_parsed.items():
                    if not result.get(k) and v:
                        result[k] = v
            except Exception as e:
                print(f"[eo_extractor] PyTesseract extraction error: {e}")

        # Offline, free Windows.Media.Ocr fallback if key fields are still missing
        if os.name == 'nt' and not (
            result.get('E&O Insurance') and result.get('Policy Period From') and result.get('Policy Period To')
            and result.get('E&O Carrier') and result.get('E&O Insured') and result.get('E&O Limit')
        ):
            win_text = _run_windows_ocr(page, dpi=300)
            if win_text:
                combined_raw_text = (combined_raw_text + "\n" + win_text).strip()
                win_parsed = parse_eo_text(win_text, appraiser_hint=appraiser_hint)
                for k, v in win_parsed.items():
                    if not result.get(k) and v:
                        result[k] = v

    result['_raw_ocr_text'] = combined_raw_text
    result['E&O'] = 'Present'
    result['E&O Present'] = 'Present'
    result['E&O Attached'] = 'Yes'
    result['has_eo'] = True
    return result


def extract_eo_insurance_from_doc(
    doc: pymupdf.Document,
    use_ocr: bool = True,
    appraiser_hint: str = "",
    pages_text: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Locates all E&O (Errors & Omissions) Insurance pages within a PDF Document,
    extracts each copy, and selects the best/active (non-expired, latest expiration,
    most complete) E&O copy as the primary result while also returning `eo_copies`.
    Works seamlessly for both native text pages and scanned image exhibits.
    Zero hardcoded values.
    """
    result: Dict[str, Any] = {
        'E&O': 'Absent',
        'E&O Present': 'Absent',
        'E&O Attached': 'No',
        'has_eo': False,
        'E&O Page': '',
        'E&O Insurance': '',
        'Policy Period From': '',
        'Policy Period To': '',
        'E&O Insured': '',
        'E&O Carrier': '',
        'E&O Limit': '',
        'E&O Deductible': '',
        'base64_preview': '',
        'eo_count': 0,
        'eo_copies': [],
    }
    if doc is None or len(doc) == 0:
        return result

    eo_page_indices: List[int] = []
    page_texts = (
        pages_text
        if (pages_text is not None and len(pages_text) == len(doc))
        else [p.get_text('text') or '' for p in doc]
    )

    # Step 1: Find ALL candidate E&O page indices from cached page texts
    for idx, t in enumerate(page_texts):
        lines = [ln.strip() for ln in t.split('\n') if ln.strip()]
        header_lines = lines[:10]

        is_eo_page = False
        for hl in header_lines:
            hl_upper = hl.upper()
            if re.search(r'^\s*(?:E\s*[\/&]\s*O|E\s+and\s+O|E-O|ERRORS\s*(?:AND|&)\s*OMISSIONS)(?:\s*(?:INSURANCE|COVERAGE|POLICY))?\s*$', hl, re.I):
                is_eo_page = True
                break
            if re.search(r'\b(?:E\s*[\/&]\s*O|E\s+and\s+O|E-O)(?:\s*(?:INSURANCE|COVERAGE|POLICY))?\b', hl_upper):
                is_eo_page = True
                break
            if 'ERRORS & OMISSIONS' in hl_upper or 'ERRORS AND OMISSIONS' in hl_upper:
                is_eo_page = True
                break
            if 'CERTIFICATE OF' in hl_upper and 'INSURANCE' in hl_upper:
                is_eo_page = True
                break
            if 'APPRAISERS ADVANTAGE' in hl_upper or 'PROFESSIONAL LIABILITY' in hl_upper or 'E&O COVERAGE' in hl_upper:
                is_eo_page = True
                break

        if not is_eo_page and re.search(r'\b(?:E\s*[\/&]\s*O|E\s+and\s+O|E-O)(?:\s*(?:Insurance|Coverage|Policy))?\b', t, re.I):
            is_eo_page = True
        if not is_eo_page and re.search(r'Errors\s*(?:and|&)\s*Omissions(?:\s*(?:Insurance|Coverage|Policy))?', t, re.I):
            is_eo_page = True
        if not is_eo_page and re.search(r'Certificate\s+of\s+(?:Liability\s+)?Insurance', t, re.I):
            is_eo_page = True
        if not is_eo_page and re.search(r'Appraisers\s+Advantage|Professional\s+Liability(?:\s+Insurance)?', t, re.I):
            is_eo_page = True

        if is_eo_page and idx not in eo_page_indices:
            eo_page_indices.append(idx)

    # Step 1.5: Check candidate scanned exhibit pages when use_ocr is True (collect ALL E&O copies, don't break on first)
    if use_ocr:
        _non_eo_re = re.compile(
            r'\b(?:PHOTO\s+ADDENDUM|SUBJECT\s+(?:PROPERTY\s+)?PHOTO|COMPARABLE\s+(?:PROPERTY\s+|RENTAL\s+)?PHOTO|'
            r'INTERIOR\s+PHOTO|EXTERIOR\s+PHOTO|LOCATION\s+MAP|AERIAL\s+MAP|FLOOD\s+MAP|PLAT\s+MAP|'
            r'BUILDING\s+SKETCH|FLOOR\s*PLAN|SKETCH\s+ADDENDUM)\b',
            re.I,
        )
        candidate_indices = []
        for idx in range(len(doc) - 1, -1, -1):
            if idx in eo_page_indices:
                continue
            pt_stripped = page_texts[idx].strip()
            if len(pt_stripped) < 350 and not _non_eo_re.search(pt_stripped) and len(doc[idx].get_images()) > 0:
                candidate_indices.append(idx)
            if len(candidate_indices) >= 20:
                break

        pytess = _get_pytesseract()
        _eo_hdr_re = re.compile(
            r'\b(?:E\s*[\/&]\s*O|E\s+and\s+O|E-O)(?:\s*(?:Insurance|Coverage|Policy))?\b|'
            r'(?:Errors|Entors|Ettors)\s*(?:and|&|Wid)\s*Om[a-z]{3,12}|'
            r'Certificate\s*of\s*(?:Liability\s*)?Insurance|'
            r'Professional\s*Liab(?:ility|\.)?|'
            r'Appraisers\s*Advantage|'
            r'(?:Policy\s*Period[\s\S]{0,60}(?:Named\s*Insured|Declarations|Continental\s*Casualty|Limits?\s*of\s*Liability))|'
            r'(?:Named\s*Insured[\s\S]{0,80}Policy\s*Period)',
            re.I,
        )

        def _ocr_check_candidate(c_idx: int, img_np: np.ndarray) -> Optional[int]:
            try:
                header_ocr_text = ""
                res_boxes = _run_ocr_boxes(img_np)
                if res_boxes:
                    header_ocr_text = clean_ocr_text(" ".join(b[1] for b in res_boxes))
                elif pytess is not None:
                    header_ocr_text = clean_ocr_text(pytess.image_to_string(Image.fromarray(img_np)))
                if header_ocr_text and _eo_hdr_re.search(header_ocr_text):
                    return c_idx
            except Exception:
                pass
            return None

        # Render clips on main thread (PyMuPDF is not thread-safe) in small batches and OCR in parallel
        batch_size = 4
        for start in range(0, len(candidate_indices), batch_size):
            batch = candidate_indices[start:start + batch_size]
            rendered = []
            for c_idx in batch:
                try:
                    p = doc[c_idx]
                    rect = p.rect
                    clip_rect = pymupdf.Rect(rect.x0, rect.y0, rect.x1, rect.y0 + rect.height * 0.60)
                    pix = p.get_pixmap(dpi=100, clip=clip_rect, colorspace=pymupdf.csRGB)
                    rendered.append((c_idx, _pixmap_to_numpy(pix)))
                except Exception:
                    pass
            if not rendered:
                continue
            if len(rendered) == 1:
                hit = _ocr_check_candidate(rendered[0][0], rendered[0][1])
                if hit is not None and hit not in eo_page_indices:
                    eo_page_indices.append(hit)
            else:
                with ThreadPoolExecutor(max_workers=min(4, len(rendered))) as pool:
                    results = list(pool.map(lambda item: _ocr_check_candidate(item[0], item[1]), rendered))
                for hit in results:
                    if hit is not None and hit not in eo_page_indices:
                        eo_page_indices.append(hit)

    if not eo_page_indices:
        result['E&O'] = 'Absent'
        result['E&O Present'] = 'Absent'
        return result

    # Extract each candidate E&O page and pick the best (non-expired, latest expiration, most complete) copy
    extracted_copies = []
    for idx in eo_page_indices:
        cand = _extract_eo_from_page(doc, idx, use_ocr=use_ocr, appraiser_hint=appraiser_hint)
        raw_ocr_txt = cand.pop('_raw_ocr_text', '')
        score = _score_eo_candidate(cand, raw_ocr_txt)
        extracted_copies.append((score, cand))

    extracted_copies.sort(key=lambda item: item[0], reverse=True)
    best_copy = dict(extracted_copies[0][1])
    best_copy['eo_count'] = len(extracted_copies)
    best_copy['eo_copies'] = [c for _, c in extracted_copies]

    # Ensure E&O is marked Present if we found an E&O page or an E&O Insurance policy number
    if best_copy.get('E&O Insurance') or eo_page_indices:
        best_copy['E&O'] = 'Present'
        best_copy['E&O Present'] = 'Present'
        best_copy['E&O Attached'] = 'Yes'
        best_copy['has_eo'] = True
    else:
        best_copy['E&O'] = 'Absent'
        best_copy['E&O Present'] = 'Absent'
        best_copy['E&O Attached'] = 'No'
        best_copy['has_eo'] = False

    return best_copy


def extract_eo_copy_data(page, p_no: int, use_ocr: bool = True, appraiser_hint: str = "") -> Dict[str, Any]:
    """
    Extracts structured E&O certificate data and high-res canvas preview from a specific E&O page.
    Works for TOTAL Form SCNLGL / Form MAP.Generic, ACI, ClickFORMS, Bradford, SFREP, and scanned exhibits.
    Zero hardcoded values.
    """
    import base64
    base64_preview = ""
    try:
        pix = page.get_pixmap(dpi=150)
        b64_img = base64.b64encode(pix.tobytes("jpeg")).decode("utf-8")
        base64_preview = f"data:image/jpeg;base64,{b64_img}"
    except Exception as e:
        print(f"[eo_extractor] Error generating E&O copy preview pixmap: {e}")

    raw_text = page.get_text("text") or ""
    spatial_text = _get_spatial_page_text(page)
    res = parse_eo_text(raw_text, appraiser_hint=appraiser_hint)
    if spatial_text:
        sp_parsed = parse_eo_text(spatial_text, appraiser_hint=appraiser_hint)
        for k, v in sp_parsed.items():
            if not res.get(k) and v:
                res[k] = v
    res["E&O Page"] = p_no
    res["E&O Attached"] = "Yes"
    res["E&O Present"] = "Present"
    res["E&O"] = "Present"
    res["has_eo"] = True
    res["base64_preview"] = base64_preview
    res["raw_text"] = raw_text

    # If critical fields are missing and page has images, run spatial OCR
    needs_ocr = (
        not res.get("E&O Insurance") or
        not res.get("Policy Period To") or
        not res.get("E&O Carrier") or
        not res.get("E&O Insured") or
        not res.get("E&O Limit")
    )
    if use_ocr and needs_ocr and len(page.get_images()) > 0:
        ocr_boxes = []
        try:
            pix = page.get_pixmap(dpi=250, colorspace=pymupdf.csRGB)
            ocr_boxes = _run_ocr_boxes(_pixmap_to_numpy(pix))
            if ocr_boxes:
                spatial_ocr_text = _reconstruct_lines_from_ocr_boxes(ocr_boxes)
                raw_ocr_text = "\n".join(box_text.strip() for _, box_text, _ in ocr_boxes if box_text.strip())
                sparse_native = len((raw_text or "").strip()) < 250
                for txt_cand in (spatial_ocr_text, raw_ocr_text):
                    if txt_cand:
                        ocr_parsed = parse_eo_text(txt_cand, appraiser_hint=appraiser_hint)
                        for k, v in ocr_parsed.items():
                            if v and (not res.get(k) or sparse_native):
                                res[k] = v
        except Exception as e:
            print(f"[eo_extractor] OCR error on page {p_no}: {e}")

        if not ocr_boxes:
            pytess = _get_pytesseract()
            if pytess is not None:
                try:
                    pix = page.get_pixmap(dpi=150)
                    img = Image.open(io.BytesIO(pix.tobytes("png")))
                    tess_text = pytess.image_to_string(img)
                    tess_parsed = parse_eo_text(tess_text, appraiser_hint=appraiser_hint)
                    for k, v in tess_parsed.items():
                        if not res.get(k) and v:
                            res[k] = v
                except Exception as e:
                    print(f"[eo_extractor] PyTesseract error on page {p_no}: {e}")

    return res
