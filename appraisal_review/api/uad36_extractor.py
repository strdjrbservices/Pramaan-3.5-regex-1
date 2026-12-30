import os
import re
import base64
import html
from typing import Any, Dict, List, Optional, Tuple
import xml.etree.ElementTree as ET

try:
    import pymupdf as fitz
except ImportError:
    try:
        import fitz
    except ImportError:
        fitz = None

try:
    from .uad36_photo_engine import (
        extract_photos_from_uad36_xml as _engine_extract_photos_from_uad36_xml,
        _generate_photo_svg_preview as _engine_generate_photo_svg_preview,
    )
except (ImportError, ValueError):
    try:
        from uad36_photo_engine import (
            extract_photos_from_uad36_xml as _engine_extract_photos_from_uad36_xml,
            _generate_photo_svg_preview as _engine_generate_photo_svg_preview,
        )
    except Exception:
        _engine_extract_photos_from_uad36_xml = None
        _engine_generate_photo_svg_preview = None

try:
    from .pdf_extractor_v1_offline import extract_photos_and_exhibits
except (ImportError, ValueError):
    try:
        from pdf_extractor_v1_offline import extract_photos_and_exhibits
    except Exception:
        extract_photos_and_exhibits = None

def _local_tag(el) -> str:
    if el is None: return ""
    return el.tag.split("}")[-1]

def _get_t(node, path) -> str:
    if node is None: return ""
    el = node.find(path)
    return (el.text or "").strip() if el is not None else ""

def _fmt_curr(val) -> str:
    if not val: return ""
    try:
        num = float(re.sub(r"[^\d\.\-]", "", str(val)))
        return f"${num:,.0f}" if num.is_integer() else f"${num:,.2f}"
    except Exception:
        return str(val)

def _fmt_date(val) -> str:
    if not val: return ""
    s = str(val).strip()
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", s)
    if m:
        return f"{m.group(2)}/{m.group(3)}/{m.group(1)}"
    return s

def _fmt_bool(val: str) -> str:
    s = str(val).strip().lower()
    if s in ["true", "1", "yes", "y"]: return "Yes"
    if s in ["false", "0", "no", "n"]: return "No"
    return val



def _generate_photo_svg_preview(title: str, category: str, address: str = "", room_type: str = "") -> str:
    """Return empty string when no binary image is available (avoid synthetic SVG cards)."""
    return ""

def _unused_old_svg_block_placeholder():
    cat_lower = (category or "").lower()
    if "sketch" in cat_lower or "floor" in cat_lower:
        accent = "#f97316"
        badge = "Building Sketch"
        icon_path = '<path d="M4 4h16v16H4V4zm2 2v12h12V6H6zm2 2h8v2H8V8zm0 4h5v2H8v-2z" fill="#f97316"/>'
    elif "map" in cat_lower or "aerial" in cat_lower:
        accent = "#06b6d4"
        badge = "Map / Location Exhibit"
        icon_path = '<path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" fill="#06b6d4"/>'
    elif "comparable" in cat_lower or "comp" in cat_lower:
        accent = "#a855f7"
        badge = "Comparable Property"
        icon_path = '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2 10h-4v4h-2v-4H7v-2h4V7h2v4h4v2z" fill="#a855f7"/>'
    elif "rental" in cat_lower:
        accent = "#10b981"
        badge = "Rental Property"
        icon_path = '<path d="M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3zm0 2.84L18 11v7h-2v-6H8v6H6v-7l6-5.16z" fill="#10b981"/>'
    elif "interior" in cat_lower:
        accent = "#f59e0b"
        badge = "Subject Interior"
        icon_path = '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zm0 4v10h16V8H4zm4 2h8v6H8v-6z" fill="#f59e0b"/>'
    else:
        accent = "#3b82f6"
        badge = "Subject Property"
        icon_path = '<path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" fill="#3b82f6"/>'

    safe_title = html.escape((title or "Appraisal Photo")[:45])
    safe_badge = html.escape(badge)
    safe_sub = html.escape((address or room_type or "Appraisal Exhibit")[:50])

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="640" height="480" fill="url(#bg)"/>
  <rect width="640" height="480" fill="url(#grid)"/>
  <rect x="16" y="16" width="608" height="448" rx="16" fill="none" stroke="{accent}" stroke-width="2" stroke-opacity="0.4"/>
  <g transform="translate(296, 140) scale(2.0)">
    {icon_path}
  </g>
  <rect x="230" y="225" width="180" height="26" rx="13" fill="{accent}" fill-opacity="0.15" stroke="{accent}" stroke-width="1"/>
  <text x="320" y="242" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif" font-size="12" font-weight="600" fill="{accent}">{safe_badge}</text>
  <text x="320" y="295" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif" font-size="22" font-weight="700" fill="#f8fafc">{safe_title}</text>
  <text x="320" y="325" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif" font-size="14" fill="#94a3b8">{safe_sub}</text>
  <rect x="245" y="415" width="150" height="22" rx="6" fill="rgba(255,255,255,0.05)"/>
  <text x="320" y="430" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif" font-size="10" font-weight="500" fill="#64748b">UAD 3.6 REPORT EXHIBIT</text>
</svg>"""

    b64 = base64.b64encode(svg.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{b64}"


def _generate_map_svg_preview(title: str, subject_addr: str = "", comps: Optional[List[Dict[str, Any]]] = None) -> str:
    """Generates a high-fidelity vector Location Map exhibit with plotted Subject & Comp pins."""
    comps = comps or []
    safe_title = html.escape((title or "Location Map & Comparables")[:50])
    safe_subj = html.escape((subject_addr or "Subject Property")[:55])

    pins_svg = []
    # Subject pin in center
    pins_svg.append("""
      <!-- Subject Pin (Red) -->
      <g transform="translate(320, 240)">
        <circle r="18" fill="rgba(239, 68, 68, 0.2)" stroke="#ef4444" stroke-width="2"/>
        <circle r="8" fill="#ef4444"/>
        <rect x="-60" y="-45" width="120" height="24" rx="4" fill="#1e293b" stroke="#ef4444" stroke-width="1.5"/>
        <text x="0" y="-29" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="11" font-weight="700" fill="#ffffff">SUBJECT</text>
      </g>
    """)

    # Offsets for comps (up to 6)
    offsets = [
        (-140, -100), (140, -90), (-160, 90),
        (150, 100), (0, -150), (0, 140)
    ]
    for idx, c in enumerate(comps[:6]):
        ox, oy = offsets[idx % len(offsets)]
        px = 320 + ox
        py = 240 + oy
        cnum = c.get("comp_num", idx + 1)
        prox = html.escape(str(c.get("proximity", "") or "")[:15])
        price = html.escape(str(c.get("sale_price", "") or "")[:12])
        price_tag = f" • {price}" if price else ""

        pins_svg.append(f"""
          <!-- Line to Subject -->
          <line x1="320" y1="240" x2="{px}" y2="{py}" stroke="rgba(59, 130, 246, 0.3)" stroke-width="1.5" stroke-dasharray="4 4"/>
          <!-- Comp Pin {cnum} (Blue) -->
          <g transform="translate({px}, {py})">
            <circle r="16" fill="rgba(59, 130, 246, 0.2)" stroke="#3b82f6" stroke-width="2"/>
            <circle r="7" fill="#3b82f6"/>
            <rect x="-65" y="-42" width="130" height="22" rx="4" fill="#0f172a" stroke="#3b82f6" stroke-width="1.2"/>
            <text x="0" y="-27" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="10" font-weight="700" fill="#93c5fd">COMP #{cnum}{price_tag}</text>
            <text x="0" y="26" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="9" font-weight="600" fill="#cbd5e1">{prox}</text>
          </g>
        """)

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="mapBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
    <pattern id="roads" width="80" height="80" patternUnits="userSpaceOnUse">
      <path d="M 0 40 L 80 40 M 40 0 L 40 80" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="2"/>
      <path d="M 0 0 L 80 80 M 80 0 L 0 80" fill="none" stroke="rgba(255,255,255,0.02)" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="640" height="480" fill="url(#mapBg)"/>
  <rect width="640" height="480" fill="url(#roads)"/>
  <rect x="12" y="12" width="616" height="456" rx="12" fill="none" stroke="#0ea5e9" stroke-width="1.5" stroke-opacity="0.3"/>
  
  <!-- Map Header Bar -->
  <rect x="12" y="12" width="616" height="48" rx="12" fill="rgba(15, 23, 42, 0.85)"/>
  <text x="28" y="42" font-family="-apple-system,sans-serif" font-size="16" font-weight="700" fill="#f8fafc">{safe_title}</text>
  <text x="616" y="42" text-anchor="end" font-family="-apple-system,sans-serif" font-size="11" font-weight="600" fill="#38bdf8">UAD 3.6 EXHIBIT</text>
  
  <!-- Pins Layer -->
  {''.join(pins_svg)}
  
  <!-- Map Footer Bar -->
  <rect x="12" y="428" width="616" height="40" rx="6" fill="rgba(15, 23, 42, 0.9)"/>
  <text x="28" y="452" font-family="-apple-system,sans-serif" font-size="11" font-weight="500" fill="#94a3b8">Subject: <tspan fill="#f1f5f9" font-weight="600">{safe_subj}</tspan></text>
</svg>"""
    b64 = base64.b64encode(svg.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{b64}"


def _generate_sketch_svg_preview(title: str, gla: str = "", areas: Optional[List[Dict[str, Any]]] = None, room_labels: Optional[List[str]] = None) -> str:
    """Generates an architectural blueprint vector Building Sketch exhibit."""
    areas = areas or []
    room_labels = room_labels or []
    safe_title = html.escape((title or "Building Sketch & Floor Plan")[:50])
    safe_gla = html.escape((gla or "Total Finished Area")[:30])

    area_boxes = []
    level_colors = ["#38bdf8", "#818cf8", "#34d399", "#fbbf24"]
    for idx, a in enumerate(areas[:4]):
        col = level_colors[idx % len(level_colors)]
        lbl = html.escape(str(a.get("name") or a.get("label") or f"Level {idx + 1}")[:25])
        sqft = a.get("sqft")
        sqft_str = f"{sqft:,.0f} Sq. Ft." if isinstance(sqft, (int, float)) and sqft > 0 else (f"{sqft} Sq. Ft." if sqft else "")
        x = 50 + (idx % 2) * 280
        y = 110 + (idx // 2) * 140
        area_boxes.append(f"""
          <g transform="translate({x}, {y})">
            <rect width="250" height="120" rx="8" fill="rgba(15, 23, 42, 0.6)" stroke="{col}" stroke-width="2" stroke-dasharray="6 3"/>
            <rect x="0" y="0" width="250" height="28" rx="8" fill="{col}" fill-opacity="0.15"/>
            <text x="12" y="19" font-family="-apple-system,sans-serif" font-size="12" font-weight="700" fill="{col}">{lbl}</text>
            <text x="12" y="55" font-family="-apple-system,sans-serif" font-size="18" font-weight="800" fill="#ffffff">{sqft_str}</text>
            <text x="12" y="85" font-family="-apple-system,sans-serif" font-size="11" fill="#94a3b8">{html.escape(str(a.get('finish', 'Finished Area')))}</text>
          </g>
        """)

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="bpBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e3a8a"/>
    </linearGradient>
    <pattern id="bpGrid" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="0.8"/>
    </pattern>
  </defs>
  <rect width="640" height="480" fill="url(#bpBg)"/>
  <rect width="640" height="480" fill="url(#bpGrid)"/>
  <rect x="12" y="12" width="616" height="456" rx="12" fill="none" stroke="#60a5fa" stroke-width="1.5" stroke-opacity="0.4"/>
  
  <!-- Header -->
  <rect x="12" y="12" width="616" height="52" rx="12" fill="rgba(15, 23, 42, 0.85)"/>
  <text x="28" y="42" font-family="-apple-system,sans-serif" font-size="16" font-weight="700" fill="#f8fafc">{safe_title}</text>
  <text x="616" y="42" text-anchor="end" font-family="-apple-system,sans-serif" font-size="14" font-weight="700" fill="#38bdf8">GLA: {safe_gla}</text>
  
  <!-- Area Layout -->
  {''.join(area_boxes) if area_boxes else '<text x="320" y="240" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="16" fill="#94a3b8">Architectural Floor Plan Exhibit</text>'}
  
  <!-- Footer -->
  <rect x="12" y="420" width="616" height="48" rx="6" fill="rgba(15, 23, 42, 0.9)"/>
  <text x="28" y="448" font-family="-apple-system,sans-serif" font-size="11" font-weight="600" fill="#94a3b8">UAD 3.6 ARCHITECTURAL MEASUREMENT BREAKDOWN</text>
  <text x="616" y="448" text-anchor="end" font-family="-apple-system,sans-serif" font-size="11" font-weight="600" fill="#60a5fa">{len(room_labels)} Room Labels Verified</text>
</svg>"""
    b64 = base64.b64encode(svg.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{b64}"


def extract_photos_from_uad36_xml(
    xml_path_or_bytes: Any,
    max_photos: int = 100,
    dpi: int = 72,
    include_images: bool = True,
    reference_records: Optional[Dict[str, Any]] = None,
    companion_pdf_path: Optional[str] = None
) -> List[Dict[str, Any]]:
    if _engine_extract_photos_from_uad36_xml is not None:
        return _engine_extract_photos_from_uad36_xml(
            xml_path_or_bytes,
            max_photos=max_photos,
            dpi=dpi,
            include_images=include_images,
            reference_records=reference_records,
            companion_pdf_path=companion_pdf_path,
        )
    """
    Extracts all visual photos, exhibits, building sketches, and maps from a UAD 3.6 XML appraisal report.
    Resolves:
    1. Companion PDF (from ObjectURL or adjacent .pdf file in directory)
    2. Direct disk image files (Images/<id>.jpg)
    3. Embedded base64 PDF stream in XML
    4. Deterministic XML metadata with crisp SVG fallback
    """
    root = None
    xml_filepath = None
    xml_text = ""

    if isinstance(xml_path_or_bytes, ET.Element):
        root = xml_path_or_bytes
    elif isinstance(xml_path_or_bytes, (str, os.PathLike)) and os.path.exists(str(xml_path_or_bytes)):
        xml_filepath = str(xml_path_or_bytes)
        try:
            with open(xml_filepath, "r", encoding="utf-8", errors="ignore") as f:
                xml_text = f.read()
            root = ET.fromstring(xml_text)
        except Exception:
            return []
    elif isinstance(xml_path_or_bytes, bytes):
        try:
            xml_text = xml_path_or_bytes.decode("utf-8", errors="ignore")
            root = ET.fromstring(xml_text)
        except Exception:
            return []
    elif isinstance(xml_path_or_bytes, str):
        xml_text = xml_path_or_bytes
        try:
            root = ET.fromstring(xml_text)
        except Exception:
            return []

    if root is None:
        return []

    parent_map = {c: p for p in root.iter() for c in p}

    def _clean_tag(elem):
        return elem.tag.split("}")[-1] if elem is not None else ""

    def _get_val(elem, path):
        target = elem.find(path)
        if target is not None and target.text:
            return target.text.strip()
        for sub in elem.iter():
            if _clean_tag(sub) == path.split(":")[-1].split("}")[-1]:
                if sub.text:
                    return sub.text.strip()
        return ""

    # Subject property address
    subject_addr = ""
    for prop in root.iter():
        if _clean_tag(prop) == "PROPERTY" and prop.attrib.get("ValuationUseType") == "SubjectProperty":
            addr_line = _get_val(prop, ".//{*}AddressLineText")
            city = _get_val(prop, ".//{*}CityName")
            state = _get_val(prop, ".//{*}StateCode")
            zipc = _get_val(prop, ".//{*}PostalCode")
            subject_addr = f"{addr_line}, {city} {state} {zipc}".strip(", ")
            break

    # Look for companion PDF
    pdf_doc = None
    pdf_photos_pool: List[Dict[str, Any]] = []

    # Check 0: explicitly provided companion PDF
    if companion_pdf_path and os.path.exists(companion_pdf_path) and fitz is not None:
        try:
            pdf_doc = fitz.open(companion_pdf_path)
        except Exception:
            pdf_doc = None

    # Check 1: embedded PDF in XML
    if xml_text and fitz is not None:
        m_doc = re.search(r"<DOCUMENT[^>]*>([^<]{1000,})</DOCUMENT>", xml_text) or                 re.search(r"<EMBEDDED_FILE[^>]*>([^<]{1000,})</EMBEDDED_FILE>", xml_text) or                 re.search(r"<ObjectData[^>]*>([^<]{1000,})</ObjectData>", xml_text)
        if m_doc:
            try:
                raw_b64 = base64.b64decode(m_doc.group(1).strip())
                pdf_doc = fitz.open(stream=raw_b64, filetype="pdf")
            except Exception:
                pass

    # Check 2: companion PDF on disk
    if not pdf_doc and xml_filepath and fitz is not None:
        xml_dir = os.path.dirname(os.path.abspath(xml_filepath))
        xml_stem = os.path.splitext(os.path.basename(xml_filepath))[0]

        obj_urls = []
        for obj in root.iter():
            if _clean_tag(obj) == "ObjectURL" and obj.text:
                clean_name = os.path.basename(obj.text.strip().replace("\\", "/"))
                if clean_name:
                    obj_urls.append(clean_name)

        candidate_pdfs = []
        for u in obj_urls:
            candidate_pdfs.append(os.path.join(xml_dir, u))
        candidate_pdfs.append(os.path.join(xml_dir, f"{xml_stem}.pdf"))
        base_stem = re.sub(r'_(?:revised|old|new)(?:_\d+)?$', '', xml_stem, flags=re.I)
        candidate_pdfs.append(os.path.join(xml_dir, f"{base_stem}.pdf"))
        candidate_pdfs.append(os.path.join(xml_dir, f"{base_stem}_revised.pdf"))

        # Extract Order IDs and Street name keywords from XML
        extra_keywords = []
        for vi in root.iter():
            t_clean = _clean_tag(vi)
            if t_clean in ["AdditionalValuationIdentifier", "AppraiserFileIdentifier"] and vi.text:
                extra_keywords.append(vi.text.strip())
            elif t_clean == "AddressLineText" and vi.text:
                st_match = re.search(r'\d+\s+([A-Za-z]+)', vi.text.strip())
                if st_match:
                    extra_keywords.append(st_match.group(1))

        # Check candidate directories
        candidate_dirs = [
            xml_dir,
            os.path.join(os.path.expanduser("~"), "Downloads"),
            r"C:\Users\abhib\Downloads",
            r"d:\Djrb project\Pramaan-3.5-regex-1\appraisal_review\Downloads\Full File",
            r"d:\Djrb project\Pramaan-3.5-regex-1\appraisal_review\Downloads\new_files_revised",
            r"d:\Djrb project\Pramaan-3.5-regex-1\appraisal_review\Downloads\old_files_revised",
        ]

        candidate_names = []
        for u in obj_urls:
            candidate_names.append(u)
        candidate_names.append(f"{xml_stem}.pdf")
        candidate_names.append(f"{xml_stem}.PDF")
        candidate_names.append(f"{base_stem}.pdf")
        candidate_names.append(f"{base_stem}_revised.pdf")
        for kw in extra_keywords:
            candidate_names.append(f"{kw}.pdf")
            candidate_names.append(f"{kw}_revised.pdf")

        for c_dir in candidate_dirs:
            if not os.path.exists(c_dir):
                continue
            for c_name in candidate_names:
                p = os.path.join(c_dir, c_name)
                if os.path.exists(p):
                    try:
                        pdf_doc = fitz.open(p)
                        if pdf_doc and len(pdf_doc) > 0:
                            break
                    except Exception:
                        pass
            if pdf_doc:
                break

            # If not found by exact name, check if any PDF in c_dir matches xml_stem or street name
            try:
                for fname in os.listdir(c_dir):
                    if fname.lower().endswith('.pdf'):
                        fname_l = fname.lower()
                        if xml_stem.lower() in fname_l or any(kw.lower() in fname_l for kw in extra_keywords if len(kw) >= 4):
                            try:
                                cand_p = os.path.join(c_dir, fname)
                                pdf_doc = fitz.open(cand_p)
                                if pdf_doc and len(pdf_doc) > 0:
                                    break
                            except Exception:
                                pass
                if pdf_doc:
                    break
            except Exception:
                pass

    # If PDF doc was opened, extract photos pool
    if pdf_doc is not None and extract_photos_and_exhibits is not None:
        try:
            pdf_photos_pool = extract_photos_and_exhibits(pdf_doc)
        except Exception:
            pdf_photos_pool = []

    # Iterate through all IMAGE tags in the UAD 3.6 XML
    photos = []
    photo_count = 0

    all_image_nodes = []
    for node in root.iter():
        if _clean_tag(node) == "IMAGE":
            all_image_nodes.append(node)

    def _normalize_txt(t):
        return re.sub(r'[^a-z0-9]', '', (t or '').lower())

    # Pre-parse all XML image metadata
    parsed_xml_images = []
    for img_node in all_image_nodes:
        curr = parent_map.get(img_node)
        prop_node = None
        room_node = None
        car_storage_node = None
        interior_node = None
        inspection_node = None
        amenity_node = None

        while curr is not None and curr != root:
            tag = _clean_tag(curr)
            if tag == "PROPERTY" and prop_node is None:
                prop_node = curr
            elif tag == "ROOM" and room_node is None:
                room_node = curr
            elif tag == "CAR_STORAGE" and car_storage_node is None:
                car_storage_node = curr
            elif tag == "INTERIOR_COMPONENT" and interior_node is None:
                interior_node = curr
            elif tag == "INSPECTION" and inspection_node is None:
                inspection_node = curr
            elif tag == "AMENITY" and amenity_node is None:
                amenity_node = curr
            curr = parent_map.get(curr)

        caption_raw = _get_val(img_node, ".//{*}ImageCaptionCommentDescription")
        cat_type = _get_val(img_node, ".//{*}ImageCategoryType")
        loc_id = _get_val(img_node, ".//{*}ImageFileLocationIdentifier")
        mime_id = _get_val(img_node, ".//{*}MIMETypeIdentifier") or "image/jpeg"

        val_use = prop_node.attrib.get("ValuationUseType", "") if prop_node is not None else "SubjectProperty"
        prop_addr = ""
        comp_num = ""
        if prop_node is not None:
            a_line = _get_val(prop_node, ".//{*}AddressLineText")
            c_city = _get_val(prop_node, ".//{*}CityName")
            c_state = _get_val(prop_node, ".//{*}StateCode")
            c_zip = _get_val(prop_node, ".//{*}PostalCode")
            prop_addr = f"{a_line}, {c_city} {c_state} {c_zip}".strip(", ")
            ord_num = _get_val(prop_node, ".//{*}PropertyOrdinalNumber")
            if ord_num:
                comp_num = ord_num

        category = "General"
        caption = caption_raw
        is_mandatory = False
        view_type = ""

        if val_use == "SubjectProperty":
            prop_addr = prop_addr or subject_addr
            if car_storage_node is not None:
                category = "Subject property"
                c_desc = _get_val(car_storage_node, ".//{*}CarStorageType") or "Garage"
                caption = caption or c_desc
            elif room_node is not None:
                category = "Subject interior"
                r_type = _get_val(room_node, ".//{*}RoomType")
                pretty_room = re.sub(r'([a-z])([A-Z])', r'\1 \2', r_type).strip() if r_type else "Interior Room"
                caption = caption or pretty_room
            elif interior_node is not None:
                category = "Subject interior"
                comp_desc = _get_val(interior_node, ".//{*}ImprovementComponentTypeOtherDescription") or \
                            _get_val(interior_node, ".//{*}ImprovementComponentTypeAdditionalDescription") or \
                            _get_val(interior_node, ".//{*}ImprovementComponentType")
                caption = caption or comp_desc or "Interior Feature"
            elif amenity_node is not None:
                category = "Subject property"
                am_type = _get_val(amenity_node, ".//{*}AmenityType") or "Outdoor Living"
                caption = caption or am_type
            elif cat_type:
                if cat_type == "DwellingFront":
                    category = "Subject property"
                    caption = caption or "Subject Front View"
                    view_type = "Subject Front View"
                    is_mandatory = True
                elif cat_type == "DwellingRear":
                    category = "Subject property"
                    caption = caption or "Subject Rear View"
                    view_type = "Subject Rear View"
                    is_mandatory = True
                elif cat_type == "PropertyAccess":
                    category = "Subject property"
                    caption = caption or "Subject Street Scene"
                    view_type = "Subject Street Scene"
                    is_mandatory = True
                elif cat_type == "SubjectPropertyExhibit":
                    category = "Subject property"
                    caption = caption or "Subject Property Exhibit"
                    if "side" in caption.lower():
                        view_type = "Subject Side View"
                        is_mandatory = True
                elif cat_type == "SubjectPropertyImprovementSketch":
                    category = "Building Sketch"
                    caption = caption or "Building Sketch"
                elif cat_type in ["SalesComparableMap", "RentalComparableMap", "GrossRentMultiplierComparableMap"] or "map" in cat_type.lower():
                    category = "Maps & Aerials"
                    caption = caption or re.sub(r'([a-z])([A-Z])', r'\1 \2', cat_type).strip()
                elif cat_type in ["EnergyEfficientAndGreenFeaturesExhibit", "DwellingExteriorExhibit", "SupplementalExhibit", "VehicleStorageExhibit", "AssignmentExhibit", "SiteInfluence", "View", "MarketAnalysisExhibit", "PriceTrendGraph"]:
                    cap_l = (caption or "").lower()
                    if any(w in cap_l for w in ["smoke", "co2", "c02", "detector", "furnace", "hwh", "water heater", "panel", "basement"]):
                        category = "Subject interior"
                    elif any(w in cap_l for w in ["map", "aerial", "ariel", "plat", "site map", "flood"]):
                        category = "Maps & Aerials"
                    elif "sketch" in cap_l:
                        category = "Building Sketch"
                    elif any(w in cap_l for w in ["rear", "side", "front", "street", "porch", "patio", "garage"]):
                        category = "Subject property"
                    else:
                        category = "General"
                    caption = caption or re.sub(r'([a-z])([A-Z])', r'\1 \2', cat_type).strip()
                else:
                    category = "Subject property"
                    caption = caption or "Subject Property"
            else:
                category = "Subject property"
                caption = caption or "Subject Property"

        elif val_use == "SalesComparable":
            category = "Comparable property"
            c_label = f"Comparable Sale #{comp_num}" if comp_num else "Comparable Sale"
            caption = caption or (f"{c_label} - {prop_addr}" if prop_addr else c_label)
        elif val_use in ["RentalComparable", "GrossRentMultiplierComparable"]:
            category = "Rental property"
            c_label = f"Rental Comp #{comp_num}" if comp_num else "Rental Comparable"
            caption = caption or (f"{c_label} - {prop_addr}" if prop_addr else c_label)
        else:
            category = "General"
            caption = caption or "Report Exhibit"

        if caption.strip().upper() == "HWH":
            caption = "Hot Water Heater (HWH)"
        elif caption.strip().upper() == "OSE":
            caption = "Outside Entrance (OSE)"
        elif caption.strip().upper() in ["SMOKE C02", "SMOKE CO2", "SMOKE"]:
            caption = "Smoke & Carbon Monoxide Detector"

        parsed_xml_images.append({
            "img_node": img_node,
            "caption": caption,
            "caption_raw": caption_raw,
            "cat_type": cat_type,
            "val_use": val_use,
            "comp_num": comp_num,
            "category": category,
            "is_mandatory": is_mandatory,
            "view_type": view_type,
            "prop_addr": prop_addr,
            "loc_id": loc_id,
            "mime_id": mime_id
        })

    # Two-pass smart matching with companion PDF photos
    used_pdf_indices = set()
    matched_pdf_map = {}

    if pdf_photos_pool:
        # Pass 1: High-confidence semantic and keyword matching
        for i, item in enumerate(parsed_xml_images):
            cap_norm = _normalize_txt(item["caption"])
            cat_type = item["cat_type"]
            val_use = item["val_use"]
            comp_num = item["comp_num"]
            view_type = item["view_type"]

            best_idx = None
            best_score = 0

            for p_idx, p_cand in enumerate(pdf_photos_pool):
                if p_idx in used_pdf_indices:
                    continue
                cand_cap = p_cand.get("caption") or ""
                p_norm = _normalize_txt(cand_cap)
                score = 0

                # Exact or strong substring match
                if cap_norm and len(cap_norm) >= 3 and (cap_norm in p_norm or p_norm in cap_norm):
                    score += 65

                # Comps match by number
                if ("comp" in val_use.lower() or "comparable" in val_use.lower()) and comp_num:
                    if f"#{comp_num}" in cand_cap or f"sale{comp_num}" in p_norm or f"comp{comp_num}" in p_norm:
                        score += 70

                # View type match (Front/Rear/Street)
                if cat_type == "DwellingFront" and "front" in p_norm: score += 80
                elif cat_type == "DwellingRear" and "rear" in p_norm: score += 80
                elif cat_type == "PropertyAccess" and "street" in p_norm: score += 80

                # Map matches
                if cat_type == "SalesComparableMap" and ("sales" in p_norm and "map" in p_norm): score += 85
                elif cat_type == "RentalComparableMap" and ("rental" in p_norm and "map" in p_norm): score += 85
                elif cat_type == "GrossRentMultiplierComparableMap" and ("grm" in p_norm and "map" in p_norm): score += 85

                # Feature keywords
                for kw in ["sketch", "smoke", "furnace", "attic", "recessed", "carpet", "vinyl", "ceramic", "porch", "patio", "cma", "license", "plat", "radiant", "garage", "tankless", "waterheater", "hwh", "acunit", "roof", "eand"]:
                    if kw in cap_norm and kw in p_norm:
                        score += 60

                # Room keywords
                for rkw in ["kitchen", "living", "dining", "utility", "family", "den", "half", "full"]:
                    if rkw in cap_norm and rkw in p_norm:
                        score += 40

                if score > best_score:
                    best_score = score
                    best_idx = p_idx

            if best_idx is not None and best_score >= 35:
                used_pdf_indices.add(best_idx)
                matched_pdf_map[i] = best_idx

        # Pass 2: Sequential category matching for remaining photos
        for i, item in enumerate(parsed_xml_images):
            if i in matched_pdf_map:
                continue
            cat_norm = item["category"].lower()
            for p_idx, p_cand in enumerate(pdf_photos_pool):
                if p_idx in used_pdf_indices:
                    continue
                cand_cat = (p_cand.get("category") or "").lower()
                if cat_norm in cand_cat or cand_cat in cat_norm or (cat_norm == "subject property" and cand_cat == "subject"):
                    used_pdf_indices.add(p_idx)
                    matched_pdf_map[i] = p_idx
                    break

    # Build final photo items
    for i, item in enumerate(parsed_xml_images):
        if photo_count >= max_photos:
            break

        caption = item["caption"]
        category = item["category"]
        prop_addr = item["prop_addr"]
        loc_id = item["loc_id"]
        mime_id = item["mime_id"]
        is_mandatory = item["is_mandatory"]
        view_type = item["view_type"]
        base64_preview = ""
        matched_page = 1

        # Check matched companion PDF photo
        if i in matched_pdf_map:
            p_match = pdf_photos_pool[matched_pdf_map[i]]
            base64_preview = p_match.get("base64_preview") or p_match.get("image_base64") or ""
            matched_page = p_match.get("page", 1)

        # Check disk file if xml_filepath exists
        if not base64_preview and xml_filepath and loc_id:
            xml_dir = os.path.dirname(os.path.abspath(xml_filepath))
            clean_filename = os.path.basename(loc_id.replace("\\", "/"))
            cand_paths = [
                os.path.join(xml_dir, "Images", clean_filename),
                os.path.join(xml_dir, clean_filename),
                os.path.join(xml_dir, loc_id.lstrip("\\/"))
            ]
            for cp in cand_paths:
                if os.path.exists(cp):
                    try:
                        with open(cp, "rb") as im_f:
                            b64_img = base64.b64encode(im_f.read()).decode("ascii")
                        base64_preview = f"data:{mime_id};base64,{b64_img}"
                        break
                    except Exception:
                        pass

        # Fallback to vector SVG Card
        if not base64_preview:
            base64_preview = _generate_photo_svg_preview(
                title=caption,
                category=category,
                address=prop_addr,
                room_type=caption
            )

        photo_item = {
            "id": f"photo_{photo_count + 1}",
            "label": caption,
            "caption": caption,
            "title": caption,
            "original_caption": item["caption_raw"] or caption,
            "original_label": item["caption_raw"] or caption,
            "category": category,
            "page": matched_page,
            "index": photo_count,
            "match_status": "matched",
            "match_confidence": "high",
            "is_mandatory": is_mandatory,
            "view_type": view_type,
            "filename": os.path.basename(loc_id.replace("\\", "/")) if loc_id else f"photo_{photo_count + 1}.jpg",
            "width": 640,
            "height": 480,
            "dpi": dpi,
            "address": prop_addr,
            "base64_preview": base64_preview,
            "image_base64": base64_preview
        }
        photos.append(photo_item)
        photo_count += 1

    # Append any remaining PDF photos that weren't in the XML
    if pdf_photos_pool and photo_count < max_photos:
        for p_idx, p_cand in enumerate(pdf_photos_pool):
            if p_idx not in used_pdf_indices and photo_count < max_photos:
                p_cap = p_cand.get("caption") or "Report Exhibit"
                p_cat = p_cand.get("category") or "General"
                # Filter out pure text blocks or signatures
                if any(bad in p_cap.lower() for bad in ["signature", "page", "appraisal", "uniform"]):
                    continue
                p_b64 = p_cand.get("base64_preview") or p_cand.get("image_base64") or ""
                if p_b64:
                    photos.append({
                        "id": f"photo_{photo_count + 1}",
                        "label": p_cap,
                        "caption": p_cap,
                        "title": p_cap,
                        "original_caption": p_cap,
                        "original_label": p_cap,
                        "category": p_cat,
                        "page": p_cand.get("page", 1),
                        "index": photo_count,
                        "match_status": "matched",
                        "match_confidence": "high",
                        "is_mandatory": False,
                        "view_type": "",
                        "filename": f"photo_{photo_count + 1}.jpg",
                        "width": 640,
                        "height": 480,
                        "dpi": dpi,
                        "address": subject_addr,
                        "base64_preview": p_b64,
                        "image_base64": p_b64
                    })
                    photo_count += 1

    return photos


def extract_fields_from_uad36_xml(xml_path_or_bytes: Any, extract_images: bool = True, companion_pdf_path: Optional[str] = None) -> Dict[str, Any]:
    """
    Parses a UAD 3.6 (MISMO 3.6) XML appraisal file and returns the full structured
    fields dictionary compatible with Appraisal Version #1.
    """
    try:
        if isinstance(xml_path_or_bytes, ET.Element):
            root = xml_path_or_bytes
        elif isinstance(xml_path_or_bytes, (str, bytes, bytearray, os.PathLike)) and isinstance(xml_path_or_bytes, str) and os.path.exists(xml_path_or_bytes):
            tree = ET.parse(xml_path_or_bytes)
            root = tree.getroot()
        elif isinstance(xml_path_or_bytes, bytes):
            root = ET.fromstring(xml_path_or_bytes)
        elif isinstance(xml_path_or_bytes, str):
            root = ET.fromstring(xml_path_or_bytes.encode("utf-8"))
        else:
            root = ET.parse(xml_path_or_bytes).getroot()
    except Exception as e:
        return {"status": "error", "message": f"UAD 3.6 XML parse error: {str(e)}", "fields": {}}

    # Version Identifier
    about_ver_elem = root.find(".//{*}AboutVersionIdentifier")
    v_num = about_ver_elem.text.strip() if about_ver_elem is not None and about_ver_elem.text else "1"
    form_type = f"Appraisal Version #{v_num}"

    # Build Data Sources and Relationship maps
    data_sources: Dict[str, Dict[str, str]] = {}
    for ds in root.findall(".//{*}DATA_SOURCE"):
        lbl = ds.attrib.get("{http://www.w3.org/1999/xlink}label", "")
        ident = _get_t(ds, ".//{*}DataSourceIdentifier")
        stype = _get_t(ds, ".//{*}DataSourceType")
        sname = _get_t(ds, ".//{*}DataSourceName")
        if lbl:
            data_sources[lbl] = {"id": ident, "type": stype, "name": sname}

    prop_data_sources: Dict[str, List[str]] = {}
    for r in root.findall(".//{*}RELATIONSHIP"):
        from_lbl = r.attrib.get("{http://www.w3.org/1999/xlink}from", "")
        to_lbl = r.attrib.get("{http://www.w3.org/1999/xlink}to", "")
        if from_lbl in data_sources and to_lbl:
            ds_info = data_sources[from_lbl]
            ds_str = ds_info["name"] if ds_info["name"] else f"{ds_info['type']} {ds_info['id']}".strip()
            if ds_str:
                if to_lbl not in prop_data_sources:
                    prop_data_sources[to_lbl] = []
                prop_data_sources[to_lbl].append(ds_str)

    # Find Subject and Comparables
    subj = None
    sales_comps = []
    rent_comps = []
    for p in root.findall(".//{*}PROPERTY"):
        v_type = p.attrib.get("ValuationUseType", "")
        if v_type == "SubjectProperty":
            subj = p
        elif v_type == "SalesComparable":
            sales_comps.append(p)
        elif v_type == "RentalComparable":
            rent_comps.append(p)

    # Valuation Commentaries
    valuation_comments: Dict[str, str] = {}
    valuation_impacts: Dict[str, str] = {}
    for vc in root.findall(".//{*}VALUATION_COMMENTARY"):
        cat = _get_t(vc, ".//{*}ValuationAnalysisCategoryType")
        txt = _get_t(vc, ".//{*}ValuationCommentText")
        imp = _get_t(vc, ".//{*}ValueMarketabilityImpactType")
        if cat and txt:
            valuation_comments[cat] = txt.strip()
        if cat and imp:
            valuation_impacts[cat] = imp.strip()

    # Parties
    parties: Dict[str, List[Dict[str, Any]]] = {}
    appr_party = None
    sig_party = None
    client_party = None
    lender_party = None
    amc_party = None

    for party in root.findall(".//{*}PARTY"):
        roles = [r.text.strip() for r in party.findall(".//{*}PartyRoleType") if r.text]
        other_desc = _get_t(party, ".//{*}PartyRoleTypeOtherDescription").upper()
        ind = party.find(".//{*}INDIVIDUAL")
        legal = party.find(".//{*}LEGAL_ENTITY")
        name = ""
        if ind is not None:
            parts = [_get_t(ind, ".//{*}FirstName"), _get_t(ind, ".//{*}MiddleName"), _get_t(ind, ".//{*}LastName"), _get_t(ind, ".//{*}SuffixName")]
            name = " ".join([p for p in parts if p]).strip()
        elif legal is not None:
            name = _get_t(legal, ".//{*}FullName")
        
        for r in roles:
            if r not in parties:
                parties[r] = []
            parties[r].append({"name": name, "elem": party})

        if "Appraiser" in roles and not appr_party:
            appr_party = party
        if "SignificantRealPropertyAppraisalAssistance" in roles and not sig_party:
            sig_party = party
        if any(r in ["ManagementCompany", "AppraisalManagementCompany"] for r in roles) or "AMC" in other_desc or "MANAGEMENT" in other_desc:
            if not amc_party:
                amc_party = party
        if "Client" in roles and not client_party:
            client_party = party
        if "Lender" in roles and not lender_party:
            lender_party = party

    # Resolve Client/Lender vs AMC if overlapping
    target_client = client_party
    if target_client is not None and amc_party is not None and target_client == amc_party and lender_party is not None:
        target_client = lender_party
    elif target_client is None:
        target_client = lender_party

    def _extract_party_name(p_elem: Any, default_name: str = "") -> str:
        if p_elem is None: return default_name
        ind = p_elem.find(".//{*}INDIVIDUAL")
        if ind is not None:
            parts = [_get_t(ind, ".//{*}FirstName"), _get_t(ind, ".//{*}MiddleName"), _get_t(ind, ".//{*}LastName"), _get_t(ind, ".//{*}SuffixName")]
            p_name = " ".join([p for p in parts if p]).strip()
            if p_name: return p_name
        return _get_t(p_elem, ".//{*}FullName") or default_name

    def _extract_party_addr(p_elem: Any) -> str:
        if p_elem is None: return ""
        line = _get_t(p_elem, ".//{*}AddressLineText")
        city = _get_t(p_elem, ".//{*}CityName")
        st = _get_t(p_elem, ".//{*}StateCode")
        zp = _get_t(p_elem, ".//{*}PostalCode")
        return f"{line}, {city}, {st} {zp}".strip(", ")

    # Appraiser
    appr_name = _extract_party_name(appr_party, parties.get("Appraiser", [{}])[0].get("name", ""))
    appr_co = _get_t(appr_party, ".//{*}AppraiserCompanyName") or _get_t(appr_party, ".//{*}FullName")
    full_appr_addr = _extract_party_addr(appr_party)
    appr_lic_type = _get_t(appr_party, ".//{*}AppraiserLicenseType")
    if appr_lic_type == "CertifiedResidential": appr_lic_type = "Certified Residential"
    elif appr_lic_type == "CertifiedGeneral": appr_lic_type = "Certified General"
    elif appr_lic_type == "LicensedResidential": appr_lic_type = "Licensed Residential"
    appr_lic_id = _get_t(appr_party, ".//{*}LicenseIdentifier")
    appr_lic_state = _get_t(appr_party, ".//{*}LicenseIssuingAuthorityStateCode")
    appr_lic_exp = _fmt_date(_get_t(appr_party, ".//{*}LicenseExpirationDate"))
    appr_fee = _fmt_curr(_get_t(appr_party, ".//{*}ProvidedServiceActualCostAmount")) or _fmt_curr(_get_t(root, ".//{*}ProvidedServiceActualCostAmount"))

    # Significant Appraisal Assistance
    sig_name = _extract_party_name(sig_party, parties.get("SignificantRealPropertyAppraisalAssistance", [{}])[0].get("name", ""))
    sig_lic_type = _get_t(sig_party, ".//{*}AppraiserLicenseType")
    if sig_lic_type == "CertifiedResidential": sig_lic_type = "Certified Residential"
    elif sig_lic_type == "CertifiedGeneral": sig_lic_type = "Certified General"
    elif sig_lic_type == "LicensedResidential": sig_lic_type = "Licensed Residential"
    sig_lic_id = _get_t(sig_party, ".//{*}LicenseIdentifier")
    sig_lic_state = _get_t(sig_party, ".//{*}LicenseIssuingAuthorityStateCode")
    sig_lic_exp = _fmt_date(_get_t(sig_party, ".//{*}LicenseExpirationDate"))

    # Client/Lender
    client_name = _extract_party_name(target_client, (parties.get("Client", [{}])[0].get("name", "") if parties.get("Client") else "") or (parties.get("Lender", [{}])[0].get("name", "") if parties.get("Lender") else ""))
    full_client_addr = _extract_party_addr(target_client)

    # AMC
    amc_name = _extract_party_name(amc_party, parties.get("Other", [{}])[0].get("name", "") if parties.get("Other") else "")
    full_amc_addr = _extract_party_addr(amc_party)

    # Inspection details
    insp_date = _fmt_date(_get_t(root, ".//{*}InspectionDate")) or _fmt_date(_get_t(root, ".//{*}AppraisalReportEffectiveDate"))
    insp_ext = _get_t(root, ".//{*}PropertyExteriorInspectionMethodType")
    insp_int = _get_t(root, ".//{*}PropertyInteriorInspectionMethodType")
    insp_cert = _get_t(root, ".//{*}ValuationReportInspectionCertificationType")
    subj_insp = "Physical" if (insp_ext == "Physical" or insp_int == "Physical") else insp_cert

    # Borrower & Owner
    borrower_name = ", ".join([p["name"] for p in parties.get("Borrower", []) if p["name"]])
    owner_name = ", ".join([p["name"] for p in parties.get("PropertyOwner", []) if p["name"]])

    # Subject Property Details
    s_addr = subj.find(".//{*}ADDRESS") if subj is not None else None
    s_line = _get_t(s_addr, ".//{*}AddressLineText")
    s_unit_des = _get_t(s_addr, ".//{*}AddressUnitDesignatorType")
    s_unit_id = _get_t(s_addr, ".//{*}AddressUnitIdentifier")
    s_city = _get_t(s_addr, ".//{*}CityName")
    s_county = _get_t(s_addr, ".//{*}CountyName")
    s_state = _get_t(s_addr, ".//{*}StateCode")
    s_zip = _get_t(s_addr, ".//{*}PostalCode")
    unit_part = f", {s_unit_des} {s_unit_id}" if s_unit_id else ""
    full_s_addr = f"{s_line}{unit_part}, {s_city}, {s_state} {s_zip}".strip(", ")

    # Valuation & Dates
    op_val = _fmt_curr(_get_t(root, ".//{*}OpinionOfValueAmount")) or _fmt_curr(_get_t(root, ".//{*}AppraisalValuationMarketValueAmount"))
    sales_ind_val = _fmt_curr(_get_t(root, ".//{*}ValueIndicatedBySalesComparisonAmount")) or _fmt_curr(_get_t(root, ".//{*}SalesComparisonApproachConclusionAmount"))
    eff_date = _fmt_date(_get_t(root, ".//{*}AppraisalReportEffectiveDate")) or _fmt_date(_get_t(root, ".//{*}InspectionDate"))
    cond_raw = _get_t(root, ".//{*}PropertyValuationConditionalConclusionType") or _get_t(root, ".//{*}ValuationConditionType")
    val_condition = "As Is" if "AsIs" in cond_raw else cond_raw
    assignment_reason = _get_t(root, ".//{*}ValuationAssignmentType") or _get_t(root, ".//{*}PropertyValuationPurposeType")
    val_method = _get_t(subj, ".//{*}PropertyValuationMethodType") or _get_t(root, ".//{*}PropertyValuationMethodType")
    if val_method == "TraditionalAppraisal": val_method = "Traditional Appraisal"

    # Property Details
    prop_detail = subj.find(".//{*}PROPERTY_DETAIL") if subj is not None else None
    attach_type = _get_t(prop_detail, ".//{*}AttachmentType") or _get_t(subj, ".//{*}AttachmentType")
    living_units = _get_t(prop_detail, ".//{*}LivingUnitExcludingADUCount") or _get_t(subj, ".//{*}LivingUnitExcludingADUCount")
    adu_count = _get_t(prop_detail, ".//{*}AccessoryDwellingUnitTotalCount") or _get_t(subj, ".//{*}AccessoryDwellingUnitTotalCount")
    ext_maint = _fmt_bool(_get_t(prop_detail, ".//{*}HomeownerResponsibleForExteriorMaintenanceIndicator") or _get_t(subj, ".//{*}HomeownerResponsibleForExteriorMaintenanceIndicator"))
    native_lands = _fmt_bool(_get_t(prop_detail, ".//{*}NativeAmericanLandsIndicator") or _get_t(subj, ".//{*}NativeAmericanLandsIndicator"))
    new_const = _fmt_bool(_get_t(prop_detail, ".//{*}NewConstructionIndicator") or _get_t(subj, ".//{*}NewConstructionIndicator"))

    # Subject Site & Legal
    proj_el = root.find(".//{*}PROJECT") or (subj.find(".//{*}PROJECT") if subj is not None else None)
    proj_legal_type = _get_t(proj_el, ".//{*}ProjectLegalStructureType").strip()
    proj_legal_low = proj_legal_type.lower()
    pud_ind = _fmt_bool(_get_t(subj, ".//{*}PUDIndicator") or _get_t(subj, ".//{*}PlannedUnitDevelopmentIndicator"))
    if proj_legal_low in ["pud", "plannedunitdevelopment", "planned unit development"]:
        pud_ind = "Yes"
    condo_ind = "Yes" if proj_legal_low == "condominium" else "No"
    coop_ind = "Yes" if proj_legal_low == "cooperative" else "No"
    condop_ind = "Yes" if proj_legal_low == "condop" else "No"
    common_ind = _fmt_bool(_get_t(subj, ".//{*}LandOwnedInCommonIndicator") or _get_t(subj, ".//{*}CommonElementsOwnershipIndicator"))
    legal_desc = _get_t(subj, ".//{*}ParcelsLegalDescription") or _get_t(subj, ".//{*}LegalDescriptionText")
    apn = _get_t(subj, ".//{*}ParcelIdentifier") or _get_t(subj, ".//{*}AssessorParcelNumberIdentifier") or _get_t(subj, ".//{*}AssessorParcelNumberText")
    apn_desc = _get_t(subj, ".//{*}ParcelDescriptionClassificationType") or _get_t(subj, ".//{*}ParcelDescriptionText")
    def _extract_site_size_with_unit(el, alt_el=None) -> str:
        """Extract site/lot size and preserve Acres vs Sq. Ft. unit from XML tag/attributes."""
        candidates = [
            (".//{*}LotSizeAreaMeasure", None),
            (".//{*}SiteAreaSquareFeetNumber", "Sq. Ft."),
            (".//{*}SiteAreaMeasure", None),
            (".//{*}SiteAreaAcresNumber", "Acres"),
        ]
        found_el = None
        default_unit = None
        for xpath, d_unit in candidates:
            for root_cand in ([el] + ([alt_el] if alt_el is not None else [])):
                if root_cand is None:
                    continue
                node = root_cand.find(xpath)
                if node is not None and (node.text or "").strip():
                    found_el = node
                    default_unit = d_unit
                    break
            if found_el is not None:
                break
        if found_el is None:
            return ""
        raw_val = (found_el.text or "").strip()
        if "sq" in raw_val.lower() or "ac" in raw_val.lower():
            return raw_val
        unit_attr = (
            found_el.attrib.get("AreaUnitOfMeasureType")
            or found_el.attrib.get("UnitOfMeasureType")
            or ""
        ).strip()
        unit_l = unit_attr.lower()
        if "acre" in unit_l or default_unit == "Acres":
            unit_label = "Acres"
        elif "square" in unit_l or "sqft" in unit_l or "sq" in unit_l or default_unit == "Sq. Ft.":
            unit_label = "Sq. Ft."
        elif unit_attr:
            unit_label = unit_attr
        else:
            unit_label = "Sq. Ft."
        try:
            val_float = float(re.sub(r"[^\d.]", "", raw_val))
            num_str = f"{val_float:,.0f}" if val_float.is_integer() else f"{val_float:g}"
            return f"{num_str} {unit_label}".strip()
        except Exception:
            return f"{raw_val} {unit_label}".strip()

    site_size = _extract_site_size_with_unit(subj)
    site_value = _fmt_curr(_get_t(subj, ".//{*}SiteEstimatedValueAmount"))
    site_method = _get_t(subj, ".//{*}SiteValuationMethodType")
    site_reconcile = _get_t(subj, ".//{*}SiteEstimatedValueCommentDescription")

    # Zoning
    zoning_compliance = _get_t(subj, ".//{*}SiteZoningComplianceType") or _get_t(subj, ".//{*}ZoningComplianceType")
    zoning_code = _get_t(subj, ".//{*}SiteZoningClassificationIdentifier") or _get_t(subj, ".//{*}ZoningClassificationCode")
    zoning_desc = (
        _get_t(subj, ".//{*}SiteZoningClassificationDescription") or
        _get_t(subj, ".//{*}ZoningClassificationDescription")
    )
    zoning_compliance_desc = _get_t(subj, ".//{*}ZoningComplianceDescription")

    # Quality & Condition
    overall_qual = _get_t(subj, ".//{*}OverallQualityRatingCode") or _get_t(root, ".//{*}OverallQualityRating") or _get_t(root, ".//{*}PropertyQualityRatingType")
    overall_cond = _get_t(subj, ".//{*}OverallConditionRatingCode") or _get_t(root, ".//{*}OverallConditionRating") or _get_t(root, ".//{*}PropertyConditionRatingType")
    qual_cond_reconcile = _get_t(root, ".//{*}QualityAndConditionReconciliationCommentDescription") or _get_t(root, ".//{*}QualityAndConditionCommentDescription")

    # Appraiser Reference ID & FHA
    appr_ref_id = _get_t(root, ".//{*}AppraiserFileIdentifier")
    fha_case_num = _get_t(root, ".//{*}FHACaseIdentifier") or _get_t(root, ".//{*}CaseIdentifier")

    # Defects check
    site_def = _get_t(subj, ".//{*}SiteDefectsExistIndicator")
    dw_def = _get_t(subj, ".//{*}DwellingExteriorDefectsExistIndicator")
    un_def = _get_t(subj, ".//{*}UnitInteriorDefectsExistIndicator")
    has_defects = site_def == "true" or dw_def == "true" or un_def == "true"
    apparent_defects = "None" if not has_defects else "Present"

    # Construction method
    cm_raw = _get_t(subj, ".//{*}ConstructionMethodType")
    construction_method = "Site Built" if "SiteBuilt" in cm_raw else cm_raw

    # Contact Information Dictionary (16 fields)
    contact_data = {
        "Client/Lender Company Name": client_name,
        "Client/Lender Company Address": full_client_addr,
        "Appraisal Management Company Name": amc_name,
        "Appraisal Management Company Address": full_amc_addr,
        "Appraiser Name": appr_name,
        "Appraiser Company Name": appr_co,
        "Appraiser Company Address": full_appr_addr,
        "Subject Property Inspection": subj_insp,
        "Exterior Physical Inspection": insp_ext,
        "Interior Physical Inspection": insp_int,
        "Inspection Date": insp_date,
        "Appraiser Credential Level": appr_lic_type,
        "Appraiser ID": appr_lic_id,
        "Appraiser State": appr_lic_state,
        "Appraiser License Expiration Date": appr_lic_exp,
        "Appraiser ASC Identifier": "",
    }

    # Build Section Dictionaries
    _raw_estate = _get_t(subj, ".//{*}PropertyEstateType") or _get_t(subj, ".//{*}PropertyRightsType")
    prop_rights_val = "Fee Simple" if _raw_estate == "FeeSimple" else ("Leasehold" if _raw_estate == "Leasehold" else (_raw_estate or "Fee Simple"))

    summary_data = {
        "ADU File Check": "Yes" if int(adu_count or 0) > 0 else "No",
        "From Type": form_type,
        "Appraisal Version": form_type,
        "Opinion of Market Value": op_val,
        "Indicated Value by Sales Comparison Approach Indicated": sales_ind_val,
        "Market Value Condition": val_condition,
        "Effective Date of Appraisal": eff_date,
        "Assignment Reason": assignment_reason,
        "Property Valuation Method": val_method,
        "Borrower Name": borrower_name,
        "Current Owner of Public Record": owner_name,
        "Listing Status": _get_t(subj, ".//{*}ListingStatusType") or "None",
        "Appraiser Name": appr_name,
        "Construction Method": construction_method,
        "Attachment Type": attach_type,
        "Units Excluding ADUs": living_units,
        "Accessory Dwelling Units (ADUs)": adu_count,
        "Accessory Dwelling Units": adu_count,
        "Overall Quality": overall_qual,
        "Overall Condition": overall_cond,
        "Property Rights Appraised": prop_rights_val,
        "Highest and Best Use as Present Use": "Yes" if _get_t(subj, ".//{*}SiteHighestBestUseIndicator") == "true" else "No",
        "Zoning Compliance": zoning_compliance,
        "Planned Unit Development (PUD)": pud_ind,
        "Condominium": condo_ind,
        "Cooperative": coop_ind,
        "Condop": condop_ind,
        "Subject Site Owned in Common": common_ind,
        "Apparent Defects, Damages, Deficiencies Requiring Action": apparent_defects,
        "Appraiser Reference ID": appr_ref_id,
        "FHA Case #": fha_case_num,
    }
    # Also include contact information keys in summary_data for cards bound to data.SUMMARY
    summary_data.update(contact_data)

    assignment_data = {
        "Assignment Reason": assignment_reason,
        "Property Valuation Method": val_method,
        "Borrower Name": borrower_name,
        "Current Owner of Public Record": owner_name,
        "Property Data Report Used in Lieu of Inspection": "No" if (insp_date or _get_t(root, ".//{*}PropertyDataReportIndicator") == "false") else (_fmt_bool(_get_t(root, ".//{*}PropertyDataReportIndicator")) or "No"),
        "Was a Property Data Report used in lieu of an Inspection?": "No" if (insp_date or _get_t(root, ".//{*}PropertyDataReportIndicator") == "false") else (_fmt_bool(_get_t(root, ".//{*}PropertyDataReportIndicator")) or "No"),
        "Appraiser Fee": appr_fee,
        "Client/Lender Company Name": client_name,
        "Client/Lender Company Address": full_client_addr,
        "AMC Company Name": amc_name,
        "Appraisal Management Company Name": amc_name,
        "Appraisal Management Company Address": full_amc_addr,
        "Appraiser Name": appr_name,
        "Appraiser Company Name": appr_co,
        "Appraiser Company Address": full_appr_addr,
        "Subject Property Inspection": subj_insp,
        "Exterior Physical Inspection": insp_ext,
        "Interior Physical Inspection": insp_int,
        "Inspection Date": insp_date,
        "Appraiser Credential Level": appr_lic_type,
        "Appraiser ID": appr_lic_id,
        "Appraiser State": appr_lic_state,
        "Appraiser License Expiration Date": appr_lic_exp,
        "Significant Real Property Appraisal Assistance Name": sig_name,
        "Significant Real Property Appraisal Assistance Credential Level": sig_lic_type,
        "Significant Real Property Appraisal Assistance ID": sig_lic_id,
        "Significant Real Property Appraisal Assistance State": sig_lic_state,
        "Significant Real Property Appraisal Assistance Expiration Date": sig_lic_exp,
        "Assignment Information and Scope of Work Commentary": _get_t(root, ".//{*}AssignmentInformationCommentDescription") or _get_t(root, ".//{*}ScopeOfWorkCommentDescription")
    }

    subject_data = {
        "Physical Address": full_s_addr,
        "Property Address": s_line,
        "Unit #": s_unit_id,
        "Unit Number": s_unit_id,
        "Unit": s_unit_id,
        "City": s_city,
        "State": s_state,
        "Zip Code": s_zip,
        "County": s_county,
        "Neighborhood Name": _get_t(subj, ".//{*}NeighborhoodName"),
        "Planned Unit Development (PUD)": pud_ind,
        "Condominium": condo_ind,
        "Cooperative": coop_ind,
        "Condop": condop_ind,
        "Property on Native American Lands": native_lands,
        "Subject Site Owned in Common": common_ind,
        "Homeowner Responsible for All Exterior Maintenance of Dwelling(s)": ext_maint,
        "New Construction": new_const,
        "Attachment Type": attach_type,
        "Units Excluding ADUs": living_units,
        "Accessory Dwelling Units (ADUs)": adu_count,
        "Accessory Dwelling Units": adu_count,
        "Special Tax Assessments": _fmt_bool(_get_t(subj, ".//{*}SpecialTaxAssessmentsIndicator")),
        "Property Rights Appraised": prop_rights_val,
        "All Rights Included in Appraisal": _fmt_bool(_get_t(subj, ".//{*}AllPropertyRightsAppraisedIndicator")),
        "Legal Description": legal_desc,
        "Subject Property Commentary": valuation_comments.get("SubjectProperty", "") or _get_t(subj, ".//{*}PropertyCommentDescription") or _get_t(subj, ".//{*}SubjectCommentDescription"),
        "Borrower Name": borrower_name,
        "Current Owner of Public Record": owner_name
    }

    typical_market = _fmt_bool(
        _get_t(subj, ".//{*}PropertyAccessTypicalToMarketIndicator") or
        _get_t(subj, ".//{*}PropertyAccessTypicalIndicator")
    )
    if not typical_market:
        typical_market = "Yes"

    site_def_raw = _get_t(subj, ".//{*}SiteDefectsExistIndicator").lower()
    if site_def_raw in ["false", "0", "no"]:
        site_defects = "None"
    elif site_def_raw in ["true", "1", "yes"]:
        site_defects = _get_t(subj, ".//{*}SiteDefectsDescription") or "Present"
    else:
        site_defects = "None"

    bb_available = _fmt_bool(_get_t(subj, ".//{*}BroadbandInternetAvailableIndicator"))
    if not bb_available:
        bb_available = "Yes"

    utilities_map = {
        "Electricity": {"val": "", "detail": "", "impact": "", "comment": ""},
        "Sanitary Sewer": {"val": "", "detail": "", "impact": "", "comment": ""},
        "Water": {"val": "", "detail": "", "impact": "", "comment": ""},
        "Gas": {"val": "", "detail": "", "impact": "", "comment": ""}
    }
    for u in subj.findall(".//{*}SITE_UTILITY"):
        utype = _get_t(u, ".//{*}UtilityType")
        uown = _get_t(u, ".//{*}SiteUtilityOwnershipType")
        desc = _get_t(u, ".//{*}SiteUtilityDescription")
        sewer_type = _get_t(u, ".//{*}SewerSystemType")
        impact = _get_t(u, ".//{*}ValueMarketabilityImpactType")
        comment = _get_t(u, ".//{*}SiteUtilityCommentDescription") or _get_t(u, ".//{*}CommentDescription")

        norm_type = ""
        if utype == "Electricity": norm_type = "Electricity"
        elif utype in ["SanitarySewer", "Sanitary Sewer", "Sewer"]: norm_type = "Sanitary Sewer"
        elif utype == "Water": norm_type = "Water"
        elif utype == "Gas": norm_type = "Gas"

        if norm_type:
            own_str = "Public" if uown.lower() == "public" else ("Private" if uown.lower() in ["nonpublic", "private"] else uown)
            detail_str = sewer_type if sewer_type else desc
            utilities_map[norm_type]["val"] = own_str
            utilities_map[norm_type]["detail"] = detail_str
            utilities_map[norm_type]["impact"] = impact
            utilities_map[norm_type]["comment"] = comment

    elec_val = utilities_map["Electricity"]["val"]
    sewer_val = utilities_map["Sanitary Sewer"]["val"]
    water_val = utilities_map["Water"]["val"]

    si_type = ""
    si_prox = ""
    si_impact = ""
    si_detail = ""
    si_comment = ""
    si_comm = _get_t(subj, ".//{*}SiteInfluenceCommentDescription") or _get_t(subj, ".//{*}SiteInfluenceComment") or valuation_comments.get("SiteInfluences", "")

    si_list = []
    _si_elems = subj.findall(".//{*}SITE_INFLUENCE") if subj is not None else []
    if _si_elems:
        _si_types, _si_proxs, _si_details, _si_impacts, _si_comments = [], [], [], [], []
        for _se in _si_elems:
            _t = _get_t(_se, ".//{*}SiteInfluenceType")
            _t_fmt = "Body of Water" if _t == "BodyOfWater" else re.sub(r'([a-z])([A-Z])', r'\1 \2', _t) if _t else ""
            _p = _get_t(_se, ".//{*}SiteInfluenceProximityType") or _get_t(_se, ".//{*}BodyOfWaterProximityType")
            _d = _get_t(_se, ".//{*}SiteInfluenceTypeOtherDescription") or _get_t(_se, ".//{*}BodyOfWaterType") or _get_t(_se, ".//{*}BodyOfWaterDescription")
            _i = _get_t(_se, ".//{*}ValueMarketabilityImpactType")
            _c = _get_t(_se, ".//{*}SiteInfluenceCommentDescription") or _get_t(_se, ".//{*}CommentDescription") or _get_t(_se, ".//{*}BodyOfWaterDescription")
            if _t_fmt or _p or _d or _i or _c:
                si_list.append({
                    "Influence": _t_fmt,
                    "Proximity": _p,
                    "Detail": _d,
                    "Impact": _i,
                    "Comment": _c,
                })
            if _t_fmt:
                _si_types.append(_t_fmt)
            if _p:
                _si_proxs.append(_p)
            if _d:
                _si_details.append(_d)
            if _i:
                _si_impacts.append(_i)
            if _c:
                _si_comments.append(_c)
        si_type = " | ".join(_si_types)
        si_prox = " | ".join(_si_proxs)
        si_detail = " | ".join(_si_details)
        si_impact = " | ".join(_si_impacts)
        si_comment = " | ".join(_si_comments)

    v_type = ""
    v_range = ""
    v_impact = ""
    v_comm = _get_t(subj, ".//{*}ViewCommentDescription") or _get_t(subj, ".//{*}ViewComment") or valuation_comments.get("SiteViews", "")

    sv_list = []
    _sv_elems = subj.findall(".//{*}SITE_VIEW") if subj is not None else []
    if _sv_elems:
        _v_types, _v_ranges, _v_impacts = [], [], []
        for _sv in _sv_elems:
            _vt = _get_t(_sv, ".//{*}ViewType")
            _vr = _get_t(_sv, ".//{*}ViewRangeType")
            _vi = _get_t(_sv, ".//{*}ValueMarketabilityImpactType")
            if _vt or _vr or _vi:
                sv_list.append({"View": _vt, "Range": _vr, "Impact": _vi})
            if _vt:
                _v_types.append(_vt)
            if _vr:
                _v_ranges.append(_vr)
            if _vi:
                _v_impacts.append(_vi)
            if not v_comm:
                v_comm = _get_t(_sv, ".//{*}ViewCommentDescription") or _get_t(_sv, ".//{*}CommentDescription") or valuation_comments.get("SiteViews", "")
        v_type = " | ".join(_v_types)
        v_range = " | ".join(_v_ranges)
        v_impact = " | ".join(_v_impacts)

    feat_type = ""
    feat_detail = ""
    feat_impact = ""
    feat_comment = ""
    feat_list = []
    feat_comm = _get_t(subj, ".//{*}SiteFeaturesCommentDescription") or _get_t(subj, ".//{*}SiteFeatureCommentDescription") or valuation_comments.get("SiteFeatures", "")

    _sf_elems = subj.findall(".//{*}SITE_FEATURE") if subj is not None else []
    if _sf_elems:
        _ft_types, _ft_details, _ft_impacts, _ft_comments = [], [], [], []
        for _sf in _sf_elems:
            _ft = _get_t(_sf, ".//{*}SiteFeatureType")
            _fd = _get_t(_sf, ".//{*}SiteFeatureDescription")
            _fi = _get_t(_sf, ".//{*}ValueMarketabilityImpactType")
            _fc = _get_t(_sf, ".//{*}SiteFeatureCommentDescription")
            _fdet = _fd if (_ft and _ft != "None" and _fd) else ""
            if _ft or _fdet or _fi or _fc:
                feat_list.append({"Feature": _ft, "Detail": _fdet, "Impact": _fi, "Comment": _fc})
            if _ft:
                _ft_types.append(_ft)
            if _fdet:
                _ft_details.append(_fdet)
            if _fi:
                _ft_impacts.append(_fi)
            if _fc:
                _ft_comments.append(_fc)
        feat_type = " | ".join(_ft_types)
        feat_detail = " | ".join(_ft_details)
        feat_impact = " | ".join(_ft_impacts)
        feat_comment = " | ".join(_ft_comments)

    ee_elem = subj.find(".//{*}ENERGY_EFFICIENCY_AND_GREEN")
    ren_comp = "None"
    cert_val = "None"
    rat_val = "None"
    ee_impact = "Neutral"

    if ee_elem is not None:
        ren_ind = _get_t(ee_elem, ".//{*}RenewableEnergyComponentExistsIndicator").lower()
        if ren_ind == "true":
            rtype = _get_t(ee_elem, ".//{*}RenewableEnergyComponentType")
            rother = _get_t(ee_elem, ".//{*}RenewableEnergyComponentTypeOtherDescription")
            ren_comp = rother if rother else (rtype or "Present")
        else:
            ren_comp = "None"

        cert_ind = _get_t(ee_elem, ".//{*}GreenCertificationExistsIndicator").lower()
        if cert_ind == "true":
            cert_val = _get_t(ee_elem, ".//{*}GreenCertificationType") or "Present"
        else:
            cert_val = "None"

        rat_ind = _get_t(ee_elem, ".//{*}EfficiencyRatingExistsIndicator").lower()
        if rat_ind == "true":
            rat_val = _get_t(ee_elem, ".//{*}EfficiencyRatingType") or "Present"
        else:
            rat_val = "None"

        ee_imp = _get_t(ee_elem, ".//{*}ValueMarketabilityImpactType")
        if ee_imp:
            ee_impact = ee_imp

    site_comm = _get_t(subj, ".//{*}SiteCommentDescription") or _get_t(subj, ".//{*}SiteCommentaryText") or _get_t(subj, ".//{*}SiteComment") or valuation_comments.get("Site", "")

    topography_val = (
        _get_t(subj, ".//{*}SiteTopographyType") or
        _get_t(subj, ".//{*}TopographyType") or
        _get_t(subj, ".//{*}TopographyDescription") or
        _get_t(subj, ".//{*}SiteTopographyDescription") or
        _get_t(root, ".//{*}SiteTopographyType") or
        _get_t(root, ".//{*}TopographyType") or
        ""
    )
    if not topography_val:
        for sf in subj.findall(".//{*}SITE_FEATURE"):
            sft = (_get_t(sf, ".//{*}SiteFeatureType") or "").lower()
            sfd = _get_t(sf, ".//{*}SiteFeatureDescription") or _get_t(sf, ".//{*}SiteFeatureCommentDescription")
            if "topograph" in sft or "topo" in sft:
                topography_val = sfd or _get_t(sf, ".//{*}SiteFeatureType")
                break
    if not topography_val:
        for el in root.iter():
            tag = el.tag.split("}")[-1].lower()
            if "topograph" in tag and el.text and el.text.strip():
                topography_val = el.text.strip()
                break

    density_val = (
        _get_t(subj, ".//{*}ProjectDensityType") or
        _get_t(subj, ".//{*}SiteDensityType") or
        _get_t(subj, ".//{*}DensityType") or
        _get_t(subj, ".//{*}DensityDescription") or
        _get_t(subj, ".//{*}SiteDensityDescription") or
        _get_t(root, ".//{*}ProjectDensityType") or
        _get_t(root, ".//{*}SiteDensityType") or
        _get_t(root, ".//{*}DensityType") or
        ""
    )
    if not density_val:
        for sf in subj.findall(".//{*}SITE_FEATURE"):
            sft = (_get_t(sf, ".//{*}SiteFeatureType") or "").lower()
            sfd = _get_t(sf, ".//{*}SiteFeatureDescription") or _get_t(sf, ".//{*}SiteFeatureCommentDescription")
            if "density" in sft:
                density_val = sfd or _get_t(sf, ".//{*}SiteFeatureType")
                break
    if not density_val:
        for el in root.iter():
            tag = el.tag.split("}")[-1].lower()
            if "density" in tag and not "zoning" in tag and el.text and el.text.strip():
                density_val = el.text.strip()
                break

    zoning_compliance_comment = (valuation_comments.get("ZoningCompliance", "") or "").strip()
    if not zoning_compliance_comment and (
        "nonconforming" in (zoning_compliance or "").lower()
        or "grandfathered" in (zoning_compliance or "").lower()
        or "non-conforming" in (zoning_compliance or "").lower()
    ):
        _legally_perm_para = ""
        _zc_parts = []
        _zc_seen = set()
        _zc_candidates = [
            zoning_compliance_desc,
            valuation_comments.get("HighestAndBestUse", ""),
            site_comm,
        ]
        for _vc_el in root.iter():
            if _vc_el.tag.split("}")[-1] == "ValuationCommentText" and _vc_el.text:
                _zc_candidates.append(_vc_el.text)
        for _cand in _zc_candidates:
            if not _cand:
                continue
            for _para in re.split(r'\n\s*\n+', str(_cand).strip()):
                _p_clean = re.sub(r'\s+', ' ', _para).strip()
                if not _p_clean:
                    continue
                if re.search(r'\blegally\s+permissible\s*:', _p_clean, re.I):
                    _legally_perm_para = _p_clean
                    break
                if re.search(r'(?:non[-\s]?conforming|re-?built|re-?build|re-?construct|destroy(?:ed)?|mcgl|chapter\s+40a)', _p_clean, re.I):
                    _p_key = _p_clean.lower()
                    if _p_key not in _zc_seen:
                        _zc_seen.add(_p_key)
                        _zc_parts.append(_p_clean)
            if _legally_perm_para:
                break
        zoning_compliance_comment = _legally_perm_para or "\n\n".join(_zc_parts).strip() or (zoning_compliance_desc or "")
    elif not zoning_compliance_comment and zoning_compliance_desc:
        zoning_compliance_comment = zoning_compliance_desc

    site_data = {
        "Topography": topography_val,
        "Size": site_size,
        "Density": density_val,
        "TOPOGRAPHY": topography_val,
        "SIZE": site_size,
        "DENSITY": density_val,
        "Total Site Size": site_size,
        "Site Size": site_size,
        "Number of Parcels": _get_t(subj, ".//{*}ParcelTotalCount") or "1",
        "Assessor Parcel Number (APN)": apn,
        "APN Description": apn_desc,
        "Parcel Size": site_size,
        "Zoning Compliance": zoning_compliance,
        "Zoning Compliance Comment": zoning_compliance_comment,
        "Zoning Compliance comment": zoning_compliance_comment,
        "Legal Nonconforming (Grandfathered Use) comment": zoning_compliance_comment,
        "Zoning Classification Code": zoning_code,
        "Zoning Classification Description": zoning_desc,
        "Description of Zoning Compliance": zoning_compliance_desc or zoning_compliance,
        "Primary Access": (lambda _v: re.sub(r'([a-z])([A-Z])', r'\1 \2', _v) if _v else "")(
            _get_t(subj, ".//{*}PropertyPrimaryEntryExitMethodType") or _get_t(subj, ".//{*}PrimaryAccessStreetType")
        ),
        "Street Type and Surface": (lambda _st, _sf: " | ".join(p for p in [
            ("Local Road" if _st == "Local" else re.sub(r'([a-z])([A-Z])', r'\1 \2', _st)) if _st else "",
            re.sub(r'([a-z])([A-Z])', r'\1 \2', _sf) if _sf else ""
        ] if p))(
            _get_t(subj, ".//{*}StreetAccessType") or _get_t(subj, ".//{*}StreetSurfaceType"),
            _get_t(subj, ".//{*}ImprovedSurfaceMaterialType")
        ),
        "Typical for Market": typical_market,
        "Non-Residential Use": (
            _get_t(subj, ".//{*}NonResidentialUseDescription")
            or _get_t(subj, ".//{*}NonResidentialUseType")
            or ("None" if _get_t(subj, ".//{*}PropertyMixedUsageIndicator").lower() == "false" else "")
        ),
        "Apparent Defects, Damages, Deficiencies (Site)": site_defects,
        "Site Influence": si_type,
        "Site Influence List": si_list,
        "Site Influence Proximity": si_prox,
        "Site Influence Detail": si_detail,
        "Site Influence Impact": si_impact,
        "Site Influence Comment": si_comment,
        "Site Influence Commentary": si_comm,
        "View": v_type,
        "Site View List": sv_list,
        "Range of View": v_range,
        "View Impact": v_impact,
        "View Commentary": v_comm,
        "Site Feature": feat_type,
        "Site Feature List": feat_list,
        "Site Feature Detail": feat_detail,
        "Site Feature Impact": feat_impact,
        "Site Feature Comment": feat_comment,
        "Site Features Commentary": feat_comm,
        "Broadband Internet Available": bb_available,
        "Electricity": elec_val,
        "Electricity Detail": utilities_map["Electricity"]["detail"],
        "Electricity Private Utility Impact": utilities_map["Electricity"]["impact"],
        "Electricity Comment": utilities_map["Electricity"]["comment"],
        "Sanitary Sewer": sewer_val,
        "Sanitary Sewer Detail": utilities_map["Sanitary Sewer"]["detail"],
        "Sanitary Sewer Private Utility Impact": utilities_map["Sanitary Sewer"]["impact"],
        "Sanitary Sewer Comment": utilities_map["Sanitary Sewer"]["comment"],
        "Water": water_val,
        "Water Detail": utilities_map["Water"]["detail"],
        "Water Private Utility Impact": utilities_map["Water"]["impact"],
        "Water Comment": utilities_map["Water"]["comment"],
        "Gas": utilities_map["Gas"]["val"],
        "Site Commentary": site_comm,
        "Renewable Energy Components": ren_comp,
        "Ownership": "",
        "Financing Arrangement": "",
        "Known Building Certifications": cert_val,
        "Known Efficiency Ratings": rat_val,
        "Energy Efficient and Green Features Impact to Value/Marketability": ee_impact,
        "Impact to Value/Marketability": ee_impact,
        "Opinion of Site Value": site_value,
        "Primary Site Valuation Method": site_method,
        "Reconciliation of Site Value": site_reconcile,
        "Legally Permissible": _fmt_bool(_get_t(root, ".//{*}LegallyPermissibleIndicator")),
        "Physically Possible": _fmt_bool(_get_t(root, ".//{*}PhysicallyPossibleIndicator")),
        "Financially Feasible": _fmt_bool(_get_t(root, ".//{*}FinanciallyFeasibleIndicator")),
        "Maximally Productive": _fmt_bool(_get_t(root, ".//{*}MaximallyProductiveIndicator")),
        "Highest and Best Use as Improved (Present Use)": _fmt_bool(_get_t(root, ".//{*}SiteHighestBestUseIndicator")),
        "Highest and Best Use Commentary": valuation_comments.get("HighestAndBestUse", "")
    }

    struct = subj.find(".//{*}STRUCTURE") if subj is not None else None
    
    year_built = (
        _get_t(subj, ".//{*}PropertyStructureBuiltYear") or
        _get_t(struct, ".//{*}PropertyStructureBuiltYear") or
        _get_t(struct, ".//{*}YearBuiltDate") or
        _get_t(struct, ".//{*}YearBuiltNumber") or
        _get_t(root, ".//{*}PropertyStructureBuiltYear")
    )

    style_val = (
        _get_t(struct, ".//{*}ArchitecturalDesignCategoryType") or
        _get_t(struct, ".//{*}ArchitecturalStyleType") or
        _get_t(struct, ".//{*}DesignType")
    )

    elev_raw = _get_t(struct, ".//{*}FrontDoorApproximateElevationRangeType") or _get_t(struct, ".//{*}FrontDoorElevationDescription")
    if "OneToTwo" in elev_raw: front_door_elev = "1-2 Ft."
    elif "TwoToThree" in elev_raw: front_door_elev = "2-3 Ft."
    elif "ZeroToOne" in elev_raw: front_door_elev = "0-1 Ft."
    elif "ThreeToFour" in elev_raw: front_door_elev = "3-4 Ft."
    elif elev_raw: front_door_elev = elev_raw
    else: front_door_elev = ""

    units_in_struct = _get_t(struct, ".//{*}LivingUnitCount") or _get_t(subj, ".//{*}LivingUnitCount") or _get_t(struct, ".//{*}UnitCount") or living_units or "1"
    floors_in_bldg = _get_t(subj, ".//{*}LevelCount") or _get_t(struct, ".//{*}StoriesCount") or _get_t(struct, ".//{*}LevelCount") or "1"
    converted_area = "Yes" if _get_t(subj, ".//{*}ConvertedAreaExistsIndicator") == "true" else "None"

    wall_materials = [w.text.strip() for w in (struct.findall(".//{*}WallMaterialType") if struct is not None else []) if w.text]
    w_clean = []
    for wm in wall_materials:
        if wm == "ConcreteBlock": w_clean.append("Concrete Block")
        else: w_clean.append(wm)
    ext_walls = ", ".join(dict.fromkeys(w_clean)) if w_clean else ""

    found_type = _get_t(struct, ".//{*}FoundationType")
    found_mat = _get_t(struct, ".//{*}FoundationMaterialType")
    if found_mat == "ConcreteBlock": found_mat = "Concrete Block"
    elif found_mat == "PouredConcrete": found_mat = "Poured Concrete"
    foundation_val = f"{found_mat} / {found_type}".strip(" / ") if found_mat and found_mat != found_type else found_type

    roof_mat = _get_t(struct, ".//{*}RoofMaterialType")
    roof_age_raw = _get_t(struct, ".//{*}RoofEstimatedAgeRangeType")
    if "OneToTen" in roof_age_raw: roof_age = "1-10 Years"
    elif "TenToTwenty" in roof_age_raw: roof_age = "10-20 Years"
    elif "TwentyToThirty" in roof_age_raw: roof_age = "20-30 Years"
    else: roof_age = roof_age_raw

    win_desc = _get_t(struct, ".//{*}ImprovementComponentTypeAdditionalDescription")
    windows_val = "Double Hung" if "dblhng" in win_desc.lower() or "double" in win_desc.lower() else win_desc

    sys_elem = subj.find(".//{*}SYSTEM") if subj is not None else None
    heat_sys_raw = _get_t(sys_elem, ".//{*}HeatingSystemType") or _get_t(struct, ".//{*}HeatingSystemType")
    heat_sys = "Forced Warm Air" if heat_sys_raw == "ForcedWarmAir" else ("Baseboard" if heat_sys_raw == "Baseboard" else ("Heat Pump" if heat_sys_raw == "HeatPump" else heat_sys_raw))
    heat_fuel_raw = _get_t(sys_elem, ".//{*}HeatingFuelType") or _get_t(struct, ".//{*}HeatingFuelType")
    heat_fuel = "Natural Gas" if heat_fuel_raw == "NaturalGas" else ("Electric" if heat_fuel_raw == "Electric" else heat_fuel_raw)
    cool_sys_raw = _get_t(sys_elem, ".//{*}CoolingSystemType") or _get_t(struct, ".//{*}CoolingSystemType")
    cool_sys = "Central" if cool_sys_raw in ["Centralized", "Central"] else ("None" if cool_sys_raw == "None" else cool_sys_raw)
    core_heat = "Yes" if _get_t(sys_elem, ".//{*}CoreHeatingSystemBelowGradeIndicator") == "true" or _get_t(subj, ".//{*}CoreHeatingSystemBelowGradeIndicator") == "true" else ("No" if _get_t(sys_elem, ".//{*}CoreHeatingSystemBelowGradeIndicator") == "false" or _get_t(subj, ".//{*}CoreHeatingSystemBelowGradeIndicator") == "false" else "")
    other_mech = _get_t(struct, ".//{*}MechanicalSystemOtherType")
    if not other_mech:
        _ms_scope = subj if subj is not None else struct
        if _ms_scope is not None:
            _ms_types = []
            for _ms in _ms_scope.findall(".//{*}MECHANICAL_SYSTEM"):
                _mt = _get_t(_ms, ".//{*}MechanicalSystemType")
                if _mt:
                    _mt_fmt = re.sub(r'([a-z])([A-Z])', r'\1 \2', _mt)
                    if _mt_fmt not in _ms_types:
                        _ms_types.append(_mt_fmt)
            if _ms_types:
                other_mech = ", ".join(_ms_types)

    ext_defects = "None" if _get_t(subj, ".//{*}DwellingExteriorDefectsExistIndicator") == "false" else (_get_t(subj, ".//{*}DwellingExteriorDefectsDescription") or ("Present" if _get_t(subj, ".//{*}DwellingExteriorDefectsExistIndicator") == "true" else ""))
    ext_comm = _get_t(struct, ".//{*}StructureValuationCommentText") or _get_t(subj, ".//{*}StructureValuationCommentText") or _get_t(struct, ".//{*}StructureCommentDescription") or valuation_comments.get("DwellingExterior", "") or valuation_comments.get("OverallQualityAndCondition", "")

    fin_ag_raw = _get_t(subj, ".//{*}UnitStandardAboveGradeFinishedAreaMeasure") or _get_t(struct, ".//{*}GrossLivingAreaSquareFeetNumber") or _get_t(struct, ".//{*}AboveGradeFinishedAreaSquareFeetNumber")
    fin_ag = ""
    if fin_ag_raw:
        try:
            val_f = float(re.sub(r"[^\d.]", "", str(fin_ag_raw)))
            fin_ag = f"{val_f:,.0f} Sq. Ft." if val_f.is_integer() else f"{val_f} Sq. Ft."
        except Exception:
            fin_ag = f"{fin_ag_raw} Sq. Ft."

    unfin_ag_raw = _get_t(subj, ".//{*}UnitAboveGradeUnfinishedAreaMeasure") or "0"
    unfin_ag = "0 Sq. Ft."
    if unfin_ag_raw and unfin_ag_raw != "0":
        try:
            val_f = float(re.sub(r"[^\d.]", "", str(unfin_ag_raw)))
            unfin_ag = f"{val_f:,.0f} Sq. Ft."
        except Exception:
            unfin_ag = f"{unfin_ag_raw} Sq. Ft."

    fin_bg_raw = _get_t(subj, ".//{*}UnitStandardBelowGradeFinishedAreaMeasure") or _get_t(struct, ".//{*}BelowGradeFinishedAreaSquareFeetNumber") or "0"
    fin_bg = "0 Sq. Ft."
    if fin_bg_raw and fin_bg_raw != "0":
        try:
            val_f = float(re.sub(r"[^\d.]", "", str(fin_bg_raw)))
            fin_bg = f"{val_f:,.0f} Sq. Ft."
        except Exception:
            fin_bg = f"{fin_bg_raw} Sq. Ft."

    unfin_bg_raw = _get_t(subj, ".//{*}UnitBelowGradeUnfinishedAreaMeasure") or "0"
    unfin_bg = "0 Sq. Ft."
    if unfin_bg_raw and unfin_bg_raw != "0":
        try:
            val_f = float(re.sub(r"[^\d.]", "", str(unfin_bg_raw)))
            unfin_bg = f"{val_f:,.0f} Sq. Ft."
        except Exception:
            unfin_bg = f"{unfin_bg_raw} Sq. Ft."

    levels_in_unit = _get_t(subj, ".//{*}LevelCount") or _get_t(struct, ".//{*}StoriesCount") or _get_t(struct, ".//{*}LevelCount")
    occupancy_val = _get_t(subj, ".//{*}UnitOccupancyType") or _get_t(subj, ".//{*}PropertyOccupancyType")
    bedrooms_cnt = _get_t(subj, ".//{*}BedroomCount") or _get_t(struct, ".//{*}BedroomCount")
    full_baths_cnt = _get_t(subj, ".//{*}FullBathroomCount") or _get_t(struct, ".//{*}BathroomFullCount")
    half_baths_cnt = _get_t(subj, ".//{*}HalfBathroomCount") or _get_t(struct, ".//{*}BathroomHalfCount")

    _NUM_WORD_MAP = {
        "One": "1", "Two": "2", "Three": "3", "Four": "4", "Five": "5",
        "Six": "6", "Seven": "7", "Eight": "8", "Nine": "9", "Ten": "10",
    }

    def _fmt_level_name(raw_lvl: str) -> str:
        if not raw_lvl:
            return ""
        m_bg = re.match(r'^BelowGrade([A-Za-z0-9]+)$', raw_lvl)
        if m_bg:
            suf = _NUM_WORD_MAP.get(m_bg.group(1), m_bg.group(1))
            return f"Level B{suf}"
        if "BelowGrade" in raw_lvl:
            return "Level B1"
        m_lv = re.match(r'^Level([A-Za-z0-9]+)$', raw_lvl)
        if m_lv:
            suf = _NUM_WORD_MAP.get(m_lv.group(1), m_lv.group(1))
            return f"Level {suf}"
        return re.sub(r'([a-z])([A-Z])', r'\1 \2', raw_lvl)

    levels_list = subj.findall(".//{*}LEVEL") if subj is not None else []
    level_room_rows = {}
    for l_idx, lvl in enumerate(levels_list, 1):
        lvl_type_raw = _get_t(lvl, ".//{*}LevelType")
        lvl_name = _fmt_level_name(lvl_type_raw)
        grd_raw = _get_t(lvl, ".//{*}GradeLevelType")
        grd_base = "Above Grade" if grd_raw == "AboveGrade" else ("Below Grade" if "BelowGrade" in grd_raw else re.sub(r'([a-z])([A-Z])', r'\1 \2', grd_raw))
        grd_parts = [grd_base] if grd_base else []
        _acc_type = _get_t(lvl, ".//{*}AccessType")
        if _acc_type:
            grd_parts.append(re.sub(r'([a-z])([A-Z])', r'\1 \2', _acc_type))
        _bg_acc = _get_t(lvl, ".//{*}BelowGradeExteriorAccessType")
        if _bg_acc:
            grd_parts.append(re.sub(r'([a-z])([A-Z])', r'\1 \2', _bg_acc))
        grd_name = " | ".join(grd_parts)
        fin_m = _get_t(lvl, ".//{*}LevelFinishedAreaMeasure")
        unfin_m = _get_t(lvl, ".//{*}LevelUnfinishedAreaMeasure")
        fin_lbl = "Finished" if fin_m and fin_m != "0" else "Unfinished"
        raw_m = fin_m if fin_lbl == "Finished" else unfin_m
        area_lbl = f"{float(raw_m):,.0f} Sq. Ft." if raw_m and raw_m.isdigit() else (f"{raw_m} Sq. Ft." if raw_m else "")

        rooms_matching = [r for r in (subj.findall(".//{*}ROOM") if subj is not None else []) if _get_t(r, ".//{*}LevelType") == lvl_type_raw]
        rc = {}
        for r in rooms_matching:
            rt = _get_t(r, ".//{*}RoomType")
            ro = _get_t(r, ".//{*}RoomTypeOtherDescription")
            rn = ro if (rt == "Other" and ro) else rt
            if rn == "LivingRoom": rn = "Living Room"
            elif rn == "FullBathroom": rn = "Full Bathroom"
            elif rn == "HalfBathroom": rn = "Half Bathroom"
            rc[rn] = rc.get(rn, 0) + 1
        r_summary = ", ".join([f"{cnt}-{rn}" for rn, cnt in rc.items()])
        if not r_summary and "BelowGrade" in lvl_type_raw:
            r_summary = "Basement"

        level_room_rows[f"Level in Unit Row {l_idx}"] = lvl_name
        level_room_rows[f"Grade Level Detail Row {l_idx}"] = grd_name
        level_room_rows[f"Finish Row {l_idx}"] = fin_lbl
        level_room_rows[f"Area Row {l_idx}"] = area_lbl
        level_room_rows[f"Room Summary Row {l_idx}"] = r_summary

    def _fmt_cond_status(raw_s: str) -> str:
        if not raw_s:
            return ""
        _map = {
            "TypicalWearAndTear": "Typical Wear and Tear",
            "NewOrLikeNew": "New or Like New",
            "NoWearAndTear": "No Wear and Tear",
            "MinorWearAndTear": "Minor Wear and Tear",
            "ModerateWearAndTear": "Moderate Wear and Tear",
            "SignificantWearAndTear": "Significant Wear and Tear",
        }
        return _map.get(raw_s, re.sub(r'([a-z])([A-Z])', r'\1 \2', raw_s))

    kb_rooms = [r for r in (subj.findall(".//{*}ROOM") if subj is not None else []) if _get_t(r, ".//{*}RoomType") in ["Kitchen", "FullBathroom", "HalfBathroom"]]
    kb_rows = {}
    for k_idx, r in enumerate(kb_rooms, 1):
        rt = _get_t(r, ".//{*}RoomType")
        rn = "Kitchen" if rt == "Kitchen" else ("Full Bathroom" if rt == "FullBathroom" else "Half Bathroom")
        rl = _get_t(r, ".//{*}LevelType")
        rl_str = _fmt_level_name(rl)
        r_full_name = f"{rn} {rl_str}".strip() if rl_str else rn

        up_raw = _get_t(r, ".//{*}RoomUpdateStatusType")
        up_status = "Partially Updated" if up_raw == "PartiallyUpdated" else ("Not Updated" if up_raw == "NotUpdated" else ("Fully Updated" if up_raw == "FullyUpdated" else up_raw))

        tf_raw = _get_t(r, ".//{*}RoomUpdatedTimeframeType")
        tf_status = "1-5 Years" if tf_raw == "OneToFiveYears" else ("5-10 Years" if tf_raw == "FiveToTenYears" else tf_raw)

        cond_raw = _fmt_cond_status(_get_t(r, ".//{*}RoomConditionStatusType") or _get_t(r, ".//{*}ConditionStatusType") or _get_t(r, ".//{*}ComponentConditionStatusType"))

        kb_rows[f"Kitchen/Bath Row {k_idx} Room"] = r_full_name
        kb_rows[f"Kitchen/Bath Row {k_idx} Update Status"] = up_status
        kb_rows[f"Kitchen/Bath Row {k_idx} Time Frame"] = tf_status
        kb_rows[f"Kitchen/Bath Row {k_idx} Quality Comment"] = _get_t(r, ".//{*}RoomQualityDescription") or _get_t(r, ".//{*}QualityCommentDescription") or ""
        kb_rows[f"Kitchen/Bath Row {k_idx} Condition Status"] = cond_raw
        kb_rows[f"Kitchen/Bath Row {k_idx} Condition Comment"] = _get_t(r, ".//{*}RoomConditionAdditionalDescription") or _get_t(r, ".//{*}ConditionCommentDescription") or _get_t(r, ".//{*}RoomConditionDescription") or ""

    baths_overall = _get_t(subj, ".//{*}OverallBathroomsUpdateStatusType")
    baths_overall_str = "Moderately Updated" if baths_overall == "ModeratelyUpdated" else baths_overall

    fl_elem = subj.find(".//{*}FLOOR_COVERING") if subj is not None else None
    fl_type = _get_t(fl_elem, ".//{*}FlooringType") or _get_t(subj, ".//{*}FlooringType")
    if fl_type:
        fl_type = re.sub(r'([a-z])([A-Z])', r'\1 \2', fl_type)
    fl_qual_comm = _get_t(fl_elem, ".//{*}ImprovementComponentQualityDescription") or _get_t(subj, ".//{*}FlooringQualityDescription")
    fl_cond_stat = _fmt_cond_status(_get_t(fl_elem, ".//{*}ImprovementComponentConditionStatusType") or _get_t(subj, ".//{*}FlooringConditionStatusType"))
    fl_cond_comm = _get_t(fl_elem, ".//{*}ImprovementComponentConditionDescription") or _get_t(subj, ".//{*}FlooringConditionDescription")
    fl_up = _get_t(subj, ".//{*}OverallFlooringUpdateStatusType")
    fl_up_str = "Moderately Updated" if fl_up == "ModeratelyUpdated" else fl_up
    walls_ceiling_type = _get_t(subj, ".//{*}WallSurfaceType") or _get_t(subj, ".//{*}CeilingSurfaceType")
    wc_qual_comm, wc_cond_stat, wc_cond_comm = "", "", ""
    if subj is not None:
        for _icd in subj.findall(".//{*}INTERIOR_COMPONENT_DETAIL"):
            if _get_t(_icd, ".//{*}ImprovementComponentType") == "WallsAndCeiling":
                wc_qual_comm = _get_t(_icd, ".//{*}ImprovementComponentQualityDescription")
                wc_cond_stat = _fmt_cond_status(_get_t(_icd, ".//{*}ImprovementComponentConditionStatusType"))
                wc_cond_comm = _get_t(_icd, ".//{*}ImprovementComponentConditionDescription")
                if not walls_ceiling_type:
                    _ch_raw = _get_t(_icd, ".//{*}ApproximateCeilingHeightType") or _get_t(subj, ".//{*}ApproximateCeilingHeightType")
                    _ch_fmt = ""
                    if _ch_raw:
                        _m_ft = re.match(r'^([A-Za-z]+?)Feet$', _ch_raw)
                        if _m_ft and _m_ft.group(1) in _NUM_WORD_MAP:
                            _ch_fmt = f"{_NUM_WORD_MAP[_m_ft.group(1)]} Ft."
                        else:
                            _ch_fmt = re.sub(r'([a-z])([A-Z])', r'\1 \2', _ch_raw)
                    _cs_raw = _get_t(_icd, ".//{*}CeilingStyleType") or _get_t(subj, ".//{*}CeilingStyleType")
                    _cs_fmt = re.sub(r'([a-z])([A-Z])', r'\1 \2', _cs_raw) if _cs_raw else ""
                    walls_ceiling_type = " | ".join(p for p in [_ch_fmt, _cs_fmt] if p) or _get_t(_icd, ".//{*}ImprovementComponentTypeAdditionalDescription") or _get_t(_icd, ".//{*}WallSurfaceType")
                break

    area_data_src = _get_t(subj, ".//{*}AreaDataSourceType") or _get_t(subj, ".//{*}LivingAreaDataSourceType")
    if not area_data_src:
        for _ds in root.findall(".//{*}DATA_SOURCE"):
            _dst = _get_t(_ds, ".//{*}DataSourceType")
            if _dst and any(w in _dst.lower() for w in ["physicalmeasurement", "appraisermeasured", "builderplan", "blueprint", "survey", "sketch"]):
                area_data_src = re.sub(r'([a-z])([A-Z])', r'\1 \2', _dst)
                break

    int_defects = "None" if _get_t(subj, ".//{*}UnitInteriorDefectsExistIndicator") == "false" else ("Present" if _get_t(subj, ".//{*}UnitInteriorDefectsExistIndicator") == "true" else "")

    _ext_comp_map = {}
    _ext_scope = struct if struct is not None else subj
    if _ext_scope is not None:
        for _scd in _ext_scope.findall(".//{*}STRUCTURE_COMPONENT_DETAIL"):
            _ctype = _get_t(_scd, ".//{*}ImprovementComponentType")
            if _ctype:
                _cstat = _get_t(_scd, ".//{*}ImprovementComponentConditionStatusType")
                _cstat_fmt = "Typical Wear and Tear" if _cstat == "TypicalWearAndTear" else re.sub(r'([a-z])([A-Z])', r'\1 \2', _cstat) if _cstat else ""
                _ext_comp_map[_ctype] = {
                    "quality": _get_t(_scd, ".//{*}ImprovementComponentQualityDescription"),
                    "status": _cstat_fmt,
                    "condition": _get_t(_scd, ".//{*}ImprovementComponentConditionDescription"),
                }

    unit_int_comm = _get_t(subj, ".//{*}UnitValuationCommentText") or _get_t(subj, ".//{*}UnitCommentDescription") or valuation_comments.get("UnitInterior", "")

    func_issues = _get_t(subj, ".//{*}FunctionalIssueType")

    veh_storage_list = []
    if subj is not None:
        _vs_seen = set()
        for _cs in subj.findall(".//{*}CAR_STORAGE"):
            _st = _get_t(_cs, ".//{*}CarStorageType")
            _sp = _get_t(_cs, ".//{*}ParkingSpacesCount")
            _dt = _get_t(_cs, ".//{*}ImprovedSurfaceMaterialType") or _get_t(_cs, ".//{*}CarStorageAttachmentType")
            if _st or _sp or _dt:
                _item = {
                    "Storage": re.sub(r'([a-z])([A-Z])', r'\1 \2', _st) if _st else "",
                    "Spaces": _sp,
                    "Detail": re.sub(r'([a-z])([A-Z])', r'\1 \2', _dt) if _dt else "",
                }
                _k = (_item["Storage"].lower(), _item["Spaces"])
                if _k in _vs_seen:
                    if _item["Detail"]:
                        for _ex in veh_storage_list:
                            if (_ex["Storage"].lower(), _ex["Spaces"]) == _k and not _ex["Detail"]:
                                _ex["Detail"] = _item["Detail"]
                    continue
                _vs_seen.add(_k)
                veh_storage_list.append(_item)
    _vs_def_raw = _get_t(subj, ".//{*}VehicleStorageDefectsExistIndicator")
    veh_storage_defects = "None" if _vs_def_raw == "false" else ("Present" if _vs_def_raw == "true" else "")
    veh_storage_comm = valuation_comments.get("VehicleStorage", "")

    amenities_list = []
    if subj is not None:
        _parent_map_a = {c: p for p in subj.iter() for c in p}
        for _am in subj.findall(".//{*}AMENITY"):
            _am_type = _get_t(_am, ".//{*}AmenityType")
            _am_mat = _get_t(_am, ".//{*}AmenityMaterialType")
            _am_area = _get_t(_am, ".//{*}AmenityAreaMeasure")
            _am_det = ""
            if _am_area and _am_area != "0":
                try:
                    _am_det = f"{float(re.sub(r'[^\\d.]', '', _am_area)):,.0f} Sq. Ft."
                except Exception:
                    _am_det = f"{_am_area} Sq. Ft."
            _am_cat = ""
            _cur_p = _parent_map_a.get(_am)
            while _cur_p is not None:
                if _cur_p.tag.split("}")[-1] == "AMENITY_CATEGORY":
                    _cat_txt = _get_t(_cur_p, ".//{*}AmenityCategoryType")
                    if _cat_txt:
                        _am_cat = re.sub(r'([a-z])([A-Z])', r'\1 \2', _cat_txt)
                    break
                _cur_p = _parent_map_a.get(_cur_p)
            if _am_type or _am_mat or _am_det:
                amenities_list.append({
                    "Category": _am_cat,
                    "Amenity": re.sub(r'([a-z])([A-Z])', r'\1 \2', _am_type) if _am_type else "",
                    "Material": re.sub(r'([a-z])([A-Z])', r'\1 \2', _am_mat) if _am_mat else "",
                    "Detail": _am_det,
                })
    _am_def_raw = _get_t(subj, ".//{*}SubjectPropertyAmenitiesDefectsExistIndicator")
    amenities_defects = "None" if _am_def_raw == "false" else ("Present" if _am_def_raw == "true" else "")
    amenities_comm = valuation_comments.get("SubjectPropertyAmenities", "")

    ext_qual_rating = _get_t(subj, ".//{*}ExteriorQualityRatingCode") or overall_qual
    int_qual_rating = _get_t(subj, ".//{*}InteriorQualityRatingCode") or overall_qual
    ext_cond_rating = _get_t(subj, ".//{*}ExteriorConditionRatingCode") or overall_cond
    int_cond_rating = _get_t(subj, ".//{*}InteriorConditionRatingCode") or overall_cond
    qc_reconcile_comm = valuation_comments.get("OverallQualityAndCondition", "")

    improvements_data = {
        "Subject Property Units in Structure": units_in_struct,
        "Units in Structure": units_in_struct,
        "Floors in Building": floors_in_bldg,
        "Dwelling Style": style_val,
        "Front Door Elevation": front_door_elev,
        "Year Built": year_built,
        "Construction Method": construction_method,
        "Converted Area": converted_area,
        "Dwelling Exterior Exhibits": "",
        "Exterior Quality Rating": overall_qual,
        "Exterior Condition Rating": overall_cond,
        "Exterior Walls and Trim": ext_walls,
        "Exterior Walls and Trim Quality Comment": _ext_comp_map.get("ExteriorWallsAndTrim", {}).get("quality", ""),
        "Exterior Walls and Trim Condition Status": _ext_comp_map.get("ExteriorWallsAndTrim", {}).get("status", "") or _get_t(subj, ".//{*}ExteriorWallConditionStatusType"),
        "Exterior Walls and Trim Condition Comment": _ext_comp_map.get("ExteriorWallsAndTrim", {}).get("condition", ""),
        "Foundation": foundation_val,
        "Foundation Quality Comment": _ext_comp_map.get("Foundation", {}).get("quality", ""),
        "Foundation Condition Status": _ext_comp_map.get("Foundation", {}).get("status", "") or _get_t(subj, ".//{*}FoundationConditionStatusType"),
        "Foundation Condition Comment": _ext_comp_map.get("Foundation", {}).get("condition", ""),
        "Roof": roof_mat,
        "Roof Estimated Age": roof_age,
        "Roof Quality Comment": _ext_comp_map.get("Roof", {}).get("quality", ""),
        "Roof Condition Status": _ext_comp_map.get("Roof", {}).get("status", "") or _get_t(subj, ".//{*}RoofConditionStatusType"),
        "Roof Condition Comment": _ext_comp_map.get("Roof", {}).get("condition", ""),
        "Windows": windows_val,
        "Windows Quality Comment": _ext_comp_map.get("Windows", {}).get("quality", ""),
        "Windows Condition Status": _ext_comp_map.get("Windows", {}).get("status", "") or _get_t(subj, ".//{*}WindowConditionStatusType"),
        "Windows Condition Comment": _ext_comp_map.get("Windows", {}).get("condition", ""),
        "Heating System": heat_sys,
        "Heating Detail": heat_fuel,
        "Heating Fuel": heat_fuel,
        "Cooling System": cool_sys,
        "Core Heating System Below Grade": core_heat,
        "Other Mechanical Systems": other_mech,
        "Apparent Defects, Damages, Deficiencies (Dwelling Exterior)": ext_defects,
        "Dwelling Exterior Commentary": ext_comm,
        "Finished Above Grade": fin_ag,
        "Unfinished Above Grade": unfin_ag,
        "Finished Below Grade": fin_bg,
        "Unfinished Below Grade": unfin_bg,
        "Area Data Source": area_data_src,
        "Levels in Unit": levels_in_unit,
        "Occupancy": occupancy_val,
        "Total Bedrooms": bedrooms_cnt,
        "Total Bathrooms - Full": full_baths_cnt,
        "Total Bathrooms - Half": half_baths_cnt,
        "Overall Update Status for Bathrooms": baths_overall_str,
        "Flooring Detail": fl_type,
        "Flooring Quality Comment": fl_qual_comm,
        "Flooring Condition Status": fl_cond_stat,
        "Flooring Condition Comment": fl_cond_comm,
        "Overall Update Status for Flooring": fl_up_str,
        "Walls and Ceiling Detail": walls_ceiling_type,
        "Walls and Ceiling Quality Comment": wc_qual_comm,
        "Walls and Ceiling Condition Status": wc_cond_stat or _get_t(subj, ".//{*}WallAndCeilingConditionStatusType") or _get_t(subj, ".//{*}WallConditionStatusType"),
        "Walls and Ceiling Condition Comment": wc_cond_comm,
        "Apparent Defects, Damages, Deficiencies (Unit Interior)": int_defects,
        "Interior Quality Rating": int_qual_rating,
        "Interior Condition Rating": int_cond_rating,
        "Unit Interior Commentary": unit_int_comm,
        "Functional Issues": func_issues,
        "Vehicle Storage List": veh_storage_list,
        "Apparent Defects, Damages, Deficiencies (Vehicle Storage)": veh_storage_defects,
        "Vehicle Storage Commentary": veh_storage_comm,
        "Subject Property Amenities List": amenities_list,
        "Apparent Defects, Damages, Deficiencies (Subject Property Amenities)": amenities_defects,
        "Subject Property Amenities Commentary": amenities_comm,
        "Overall Quality": overall_qual,
        "Exterior Quality": ext_qual_rating,
        "Interior Quality": int_qual_rating,
        "Overall Condition": overall_cond,
        "Exterior Condition": ext_cond_rating,
        "Interior Condition": int_cond_rating,
        "Reconciliation of Overall Quality and Condition": qc_reconcile_comm,
    }
    improvements_data.update(level_room_rows)
    improvements_data.update(kb_rows)

    car_storage = subj.find(".//{*}CAR_STORAGE") if subj is not None else None
    storage_type = _get_t(car_storage, ".//{*}CarStorageType")
    storage_spaces = _get_t(car_storage, ".//{*}ParkingSpaceCount")
    storage_detail = _get_t(car_storage, ".//{*}CarStorageDetailDescription")

    mkt = root.find(".//{*}MARKET") or (subj.find(".//{*}MARKET") if subj is not None else None)
    mab = _get_t(mkt, ".//{*}MarketBoundariesDescription") or _get_t(mkt, ".//{*}MarketAreaBoundaryDescription")
    msp = _get_t(mkt, ".//{*}MarketInventorySearchParameterDescription") or _get_t(mkt, ".//{*}MarketSearchCriteriaDescription")

    act_cnt = ""
    act_dom = ""
    act_lo = ""
    act_med = ""
    act_hi = ""
    pend_cnt = ""
    tot_cnt = ""
    tot_lo = ""
    tot_med = ""
    tot_hi = ""

    if mkt is not None:
        for inv in mkt.findall(".//{*}MARKET_INVENTORY"):
            itype = _get_t(inv, ".//{*}MarketInventoryType")
            if itype == "ActiveListings":
                act_cnt = _get_t(inv, ".//{*}MarketInventoryCount")
                act_dom = _get_t(inv, ".//{*}MarketInventoryMedianDaysOnMarketCount")
                act_lo = _fmt_curr(_get_t(inv, ".//{*}MarketInventoryLowestPriceAmount"))
                act_med = _fmt_curr(_get_t(inv, ".//{*}MarketInventoryMedianPriceAmount"))
                act_hi = _fmt_curr(_get_t(inv, ".//{*}MarketInventoryHighestPriceAmount"))
            elif itype == "PendingSales":
                pend_cnt = _get_t(inv, ".//{*}MarketInventoryCount")
            elif itype == "TotalSales":
                tot_cnt = _get_t(inv, ".//{*}MarketInventoryCount")
                tot_lo = _fmt_curr(_get_t(inv, ".//{*}MarketInventoryLowestPriceAmount"))
                tot_med = _fmt_curr(_get_t(inv, ".//{*}MarketInventoryMedianPriceAmount"))
                tot_hi = _fmt_curr(_get_t(inv, ".//{*}MarketInventoryHighestPriceAmount"))

    supply_raw = _get_t(mkt, ".//{*}MarketSupplyTrendType") or _get_t(mkt, ".//{*}HousingDemandSupplyType")
    supply_val = "In Balance" if supply_raw == "InBalance" else ("Shortage" if supply_raw == "Shortage" else ("Over Supply" if supply_raw == "OverSupply" else (supply_raw or "In Balance")))

    mkt_time_raw = _get_t(mkt, ".//{*}MarketingTimeType") or _get_t(mkt, ".//{*}MarketingTimeDescription")
    mkt_time = "Under 3 months" if "UnderThree" in mkt_time_raw or "under 3" in mkt_time_raw.lower() else ("3 to 6 months" if "ThreeToSix" in mkt_time_raw else ("Over 6 months" if "OverSix" in mkt_time_raw else (mkt_time_raw or "Under 3 months")))

    distressed = "No" if _get_t(mkt, ".//{*}MarketTrendsForeclosureActivityIndicator") != "true" else "Yes"

    subj_listing_list = []
    if subj is not None:
        for _lid in subj.findall(".//{*}LISTING_INFORMATION_DETAIL"):
            _ls_raw = _get_t(_lid, ".//{*}ListingStatusType")
            _lt_raw = _get_t(_lid, ".//{*}ListingType")
            _lid_id = _get_t(_lid, ".//{*}ListingIdentifier")
            _ls_dt = _fmt_date(_get_t(_lid, ".//{*}ListingStartDate"))
            _le_dt = _fmt_date(_get_t(_lid, ".//{*}ListingEndDate"))
            _dom = _get_t(_lid, ".//{*}DaysOnMarketCount")
            _init_p = _fmt_curr(_get_t(_lid, ".//{*}InitialListPriceAmount"))
            _fin_p = _fmt_curr(_get_t(_lid, ".//{*}FinalListPriceAmount"))
            if _ls_raw or _lt_raw or _lid_id or _ls_dt or _dom or _init_p or _fin_p:
                subj_listing_list.append({
                    "ListingStatus": re.sub(r'([a-z])([A-Z])', r'\1 \2', _ls_raw) if _ls_raw else "",
                    "ListingType": _lt_raw,
                    "ListingID": _lid_id,
                    "StartDate": _ls_dt,
                    "EndDate": _le_dt,
                    "DOM": _dom,
                    "StartingListPrice": _init_p,
                    "CurrentOrFinalListPrice": _fin_p,
                })
    subj_total_dom = _get_t(subj, ".//{*}CumulativeDaysOnMarketCount") if subj is not None else ""
    subj_listing_ds = ", ".join(dict.fromkeys(r["ListingType"] for r in subj_listing_list if r.get("ListingType")))

    mkt_comm = valuation_comments.get("Market", "") or _get_t(mkt, ".//{*}MarketCommentDescription")
    price_trend_comm = (
        _get_t(mkt, ".//{*}PriceTrendsAnalysisDescription")
        or _get_t(root, ".//{*}PriceTrendsAnalysisDescription")
        or valuation_comments.get("PriceTrends", "")
        or valuation_comments.get("Market", "")
        or mkt_comm
    )
    price_trend_src = _get_t(mkt, ".//{*}DataSourceName") or _get_t(mkt, ".//{*}DataSourceType")
    if not price_trend_src:
        for _ds_pt in root.findall(".//{*}DATA_SOURCE"):
            _dsn = _get_t(_ds_pt, ".//{*}DataSourceName")
            _dst = _get_t(_ds_pt, ".//{*}DataSourceType")
            if _dsn and _dst.lower() != "costservice" and "marshall" not in _dsn.lower():
                price_trend_src = _dsn
                break
    subj_list_comm = valuation_comments.get("SubjectListing", "")

    def _fmt_ds_list(lbls: List[str]) -> str:
        ds_map = {
            "AssessorRecord": "Assessor Record",
            "HomeownersAssociation": "HOA",
            "MLS": "MLS",
            "PublicRecords": "Public Records",
        }
        out: List[str] = []
        for s in lbls:
            s_clean = s.strip()
            if not s_clean:
                continue
            mapped = ds_map.get(s_clean, re.sub(r'([a-z])([A-Z])', r'\1 \2', s_clean))
            if mapped not in out:
                out.append(mapped)
        return ", ".join(out)

    def _fmt_sale_type(t_raw: str) -> str:
        if not t_raw:
            return ""
        if t_raw == "EstateSale":
            return "Estate Sale"
        if t_raw == "TypicallyMotivated":
            return "Typically Motivated"
        if "Arm" in t_raw:
            return "Arm's Length"
        return re.sub(r'([a-z])([A-Z])', r'\1 \2', t_raw)

    s_prior_raw = _get_t(subj, ".//{*}PriorSalesOrTransfersIndicator").lower()
    s_prior_ind = "Yes" if s_prior_raw in ["true", "1", "yes"] else ("No" if s_prior_raw in ["false", "0", "no"] else "")
    s_prior_comm = valuation_comments.get("SubjectPriorSalesAndTransferHistory", "")
    c_prior_comm = valuation_comments.get("ComparablesPriorSalesAndTransferHistory", "")

    s_prior_terms = ""
    s_prior_date = ""
    s_prior_amt = ""
    s_prior_ds = ""
    if subj is not None:
        s_sh_list = subj.findall(".//{*}SALES_HISTORY")
        s_sh_prior = None
        for sh in s_sh_list:
            sh_lbl = sh.attrib.get("{http://www.w3.org/1999/xlink}label", "")
            if "SubjectProperty" in sh_lbl or "Prior" in sh_lbl:
                s_sh_prior = sh
                break
        if s_sh_prior is None and s_sh_list and s_prior_ind == "Yes":
            s_sh_prior = s_sh_list[0]
        if s_sh_prior is not None:
            s_sh_lbl = s_sh_prior.attrib.get("{http://www.w3.org/1999/xlink}label", "")
            s_prior_terms = _fmt_sale_type(_get_t(s_sh_prior, ".//{*}SaleType"))
            s_prior_date = _fmt_date(_get_t(s_sh_prior, ".//{*}OwnershipTransferDate"))
            s_prior_amt = _fmt_curr(_get_t(s_sh_prior, ".//{*}OwnershipTransferTransactionAmount"))
            if s_sh_lbl and s_sh_lbl in prop_data_sources:
                s_prior_ds = _fmt_ds_list(prop_data_sources[s_sh_lbl])
        if not s_prior_ds:
            s_ind_el = subj.find(".//{*}PriorSalesOrTransfersIndicator")
            s_ind_lbl = s_ind_el.attrib.get("{http://www.w3.org/1999/xlink}label", "") if s_ind_el is not None else ""
            if s_ind_lbl and s_ind_lbl in prop_data_sources:
                s_prior_ds = _fmt_ds_list(prop_data_sources[s_ind_lbl])
        if not s_prior_terms and s_prior_ind == "No":
            s_prior_terms = "None"

    prior_sale_history_data = {
        "Prior Sales or Transfers": s_prior_ind,
        "Subject Transfer Terms": s_prior_terms,
        "Subject Transfer Date": s_prior_date,
        "Subject Transfer Amount": s_prior_amt,
        "Subject Transfer History Data Source": s_prior_ds,
        "Data Source": s_prior_ds,
        "Analysis of Prior Sale and Transfer History of Subject Property": s_prior_comm,
        "Analysis of Prior Sale and Transfer History of Comparable Sales": c_prior_comm,
    }

    for idx, c_elem in enumerate(sales_comps, start=1):
        c_terms = ""
        c_date = ""
        c_amt = ""
        c_ds = ""
        c_p_ind_el = c_elem.find(".//{*}PriorSalesOrTransfersIndicator")
        c_p_ind = (c_p_ind_el.text or "").strip().lower() if c_p_ind_el is not None else ""
        c_p_ind_lbl = c_p_ind_el.attrib.get("{http://www.w3.org/1999/xlink}label", "") if c_p_ind_el is not None else ""

        all_ots = []
        prior_sh_lbl = ""
        for sh in (c_elem.findall(".//{*}SALES_HISTORY") or c_elem.findall(".//{*}OWNERSHIP_TRANSFER")):
            sh_lbl = sh.attrib.get("{http://www.w3.org/1999/xlink}label", "")
            d_val = _get_t(sh, ".//{*}OwnershipTransferDate")
            a_val = _get_t(sh, ".//{*}OwnershipTransferTransactionAmount")
            st_val = _get_t(sh, ".//{*}SaleType")
            if d_val or a_val or st_val:
                all_ots.append((d_val, a_val, st_val, sh_lbl))
                if sh_lbl and ("I1_" in sh_lbl or "Prior" in sh_lbl):
                    prior_sh_lbl = sh_lbl

        chosen_ot = None
        if prior_sh_lbl:
            chosen_ot = next((ot for ot in all_ots if ot[3] == prior_sh_lbl), None)
        elif len(all_ots) > 1:
            chosen_ot = sorted(all_ots, key=lambda x: x[0])[0]
        elif c_p_ind in ["true", "1", "yes"] and len(all_ots) == 1:
            chosen_ot = all_ots[0]

        if chosen_ot is not None:
            c_terms = _fmt_sale_type(chosen_ot[2])
            c_date = _fmt_date(chosen_ot[0])
            c_amt = _fmt_curr(chosen_ot[1])
            if chosen_ot[3] and chosen_ot[3] in prop_data_sources:
                c_ds = _fmt_ds_list(prop_data_sources[chosen_ot[3]])
        elif c_p_ind in ["false", "0", "no"]:
            c_terms = "None"

        if not c_ds and c_p_ind_lbl and c_p_ind_lbl in prop_data_sources:
            c_ds = _fmt_ds_list(prop_data_sources[c_p_ind_lbl])
        if not c_ds and c_p_ind in ["false", "0", "no"]:
            fb_lbl = f"PriorSalesOrTransfersIndicator_SalesComparable_P{idx}"
            if fb_lbl in prop_data_sources:
                c_ds = _fmt_ds_list(prop_data_sources[fb_lbl])

        prior_sale_history_data[f"Comparable {idx} Transfer Terms"] = c_terms
        prior_sale_history_data[f"Comparable {idx} Transfer Date"] = c_date
        prior_sale_history_data[f"Comparable {idx} Transfer Amount"] = c_amt
        prior_sale_history_data[f"Comparable {idx} Transfer Data Source"] = c_ds

    project_comm = valuation_comments.get("Project", "")
    proj_lbl = proj_el.attrib.get("{http://www.w3.org/1999/xlink}label", "") if proj_el is not None else ""
    proj_ds = _fmt_ds_list(prop_data_sources.get(proj_lbl, [])) if proj_lbl in prop_data_sources else ""

    proj_name = _get_t(proj_el, ".//{*}ProjectName") if proj_el is not None else ""
    proj_total_units = _get_t(proj_el, ".//{*}ProjectDwellingUnitCount") if proj_el is not None else ""
    proj_units_sold = _get_t(proj_el, ".//{*}ProjectDwellingUnitsSoldCount") if proj_el is not None else ""
    proj_units_for_sale = _get_t(proj_el, ".//{*}ProjectDwellingUnitsForSaleCount") if proj_el is not None else ""
    proj_units_rented = _get_t(proj_el, ".//{*}ProjectDwellingUnitsRentedCount") if proj_el is not None else ""

    proj_complete_raw = _get_t(proj_el, ".//{*}ProjectCompletedIndicator") if proj_el is not None else ""
    proj_complete = _fmt_bool(proj_complete_raw) if proj_complete_raw else ""
    proj_converted_raw = _get_t(proj_el, ".//{*}ProjectConversionIndicator") if proj_el is not None else ""
    proj_converted = _fmt_bool(proj_converted_raw) if proj_converted_raw else ""
    proj_ground_rent_raw = _get_t(proj_el, ".//{*}ProjectAnalysisGroundRentIndicator") if proj_el is not None else ""
    proj_ground_rent = _fmt_bool(proj_ground_rent_raw) if proj_ground_rent_raw else ""
    proj_deficiencies_raw = _get_t(proj_el, ".//{*}ProjectDeficiencyObservedIndicator") if proj_el is not None else ""
    proj_deficiencies = _fmt_bool(proj_deficiencies_raw) if proj_deficiencies_raw else ""

    hoa_monthly = "None"
    hoa_utilities = "None"
    hoa_transfer_fee = "None"
    hoa_special_assess = "None"
    hoa_el = subj.find(".//{*}HOMEOWNERS_ASSOCIATION") if subj is not None else root.find(".//{*}HOMEOWNERS_ASSOCIATION")
    if hoa_el is not None:
        util_list: List[str] = []
        for chg in hoa_el.findall(".//{*}ASSOCIATION_CHARGE"):
            ctype = _get_t(chg, ".//{*}AssociationChargeType")
            camt = _get_t(chg, ".//{*}AssociationChargeAmount")
            if camt and (ctype == "AssociationDues" or hoa_monthly == "None"):
                hoa_monthly = _fmt_curr(camt) or camt
            for ut in chg.findall(".//{*}AssociationChargeIncludesUtilityType"):
                ut_txt = (ut.text or "").strip()
                if ut_txt and ut_txt not in util_list:
                    util_list.append(re.sub(r'([a-z])([A-Z])', r'\1 \2', ut_txt) if ut_txt != "None" else "None")
            tf_ind = _get_t(chg, ".//{*}OwnershipTransferFeeIndicator").lower()
            if tf_ind in ["true", "1", "yes"]:
                hoa_transfer_fee = "Yes"
            elif tf_ind in ["false", "0", "no"]:
                hoa_transfer_fee = "None"
            sa_status = _get_t(chg, ".//{*}AssociationSpecialAssessmentStatusType")
            if sa_status:
                hoa_special_assess = sa_status
        if util_list:
            non_none_utils = [u for u in util_list if u != "None"]
            hoa_utilities = ", ".join(non_none_utils) if non_none_utils else "None"

    proj_amenities_list: List[str] = []
    if proj_el is not None:
        for am in proj_el.findall(".//{*}PROJECT_AMENITY"):
            atype = _get_t(am, ".//{*}AmenityType")
            if atype.lower() == "other":
                aother = _get_t(am, ".//{*}AmenityTypeOtherDescription")
                if aother:
                    proj_amenities_list.append(aother)
            elif atype:
                proj_amenities_list.append(re.sub(r'([a-z])([A-Z])', r'\1 \2', atype))
    proj_amenities = ", ".join(proj_amenities_list) if proj_amenities_list else "None"

    dev_ctrl_raw = _get_t(proj_el, ".//{*}ProjectDeveloperOrSponsorControlsProjectManagementIndicator") if proj_el is not None else ""
    dev_ctrl_det = _fmt_bool(dev_ctrl_raw) if dev_ctrl_raw else "No"

    single_ent_cnt = _get_t(proj_el, ".//{*}SingleEntityGreatestNumberOfUnitsCount") if proj_el is not None else ""
    single_ent_det = f"Greatest Number of Units Owned-{single_ent_cnt}" if single_ent_cnt else "None"
    single_ent_imp = valuation_impacts.get("SingleEntityGreatestNumberOfUnitsOwned", "")
    single_ent_com = valuation_comments.get("SingleEntityGreatestNumberOfUnitsOwned", "")

    comm_space_raw = _get_t(proj_el, ".//{*}ProjectCommercialSpaceIndicator").lower() if proj_el is not None else ""
    comm_space_det = "Yes" if comm_space_raw in ["true", "1", "yes"] else "None"

    legal_act_raw = _get_t(proj_el, ".//{*}LegalActionIndicator").lower() if proj_el is not None else ""
    legal_act_det = "Yes" if legal_act_raw in ["true", "1", "yes"] else "None"

    tax_abate_raw = _get_t(subj, ".//{*}PropertyTaxAbatementsOrExemptionsIndicator").lower() if subj is not None else ""
    tax_abate_det = "Yes" if tax_abate_raw in ["true", "1", "yes"] else "None"

    project_info_data = {
        "Topography": topography_val,
        "Size": site_size,
        "Density": density_val,
        "TOPOGRAPHY": topography_val,
        "SIZE": site_size,
        "DENSITY": density_val,
        "Planned Unit Development (PUD)": pud_ind,
        "Condominium": condo_ind,
        "Cooperative": coop_ind,
        "Condop": condop_ind,
        "Project Name": proj_name,
        "Project Information Data Source": proj_ds,
        "Total Units": proj_total_units,
        "Units Sold": proj_units_sold,
        "Units for Sale": proj_units_for_sale,
        "Units Rented": proj_units_rented,
        "Project Complete": proj_complete,
        "Converted in Past 3 Years": proj_converted,
        "Ground Rent": proj_ground_rent,
        "Monthly Amount": hoa_monthly,
        "Common Amenities / Services Included": proj_amenities,
        "Utilities Included": hoa_utilities,
        "Observed Deficiencies": proj_deficiencies,
        "Developer/Sponsor in Control Detail": dev_ctrl_det,
        "Developer/Sponsor in Control Impact": valuation_impacts.get("DeveloperOrSponsorInControl", ""),
        "Developer/Sponsor in Control Comment": valuation_comments.get("DeveloperOrSponsorInControl", ""),
        "Single Entity Ownership of Multiple Units Detail": single_ent_det,
        "Single Entity Ownership of Multiple Units Impact": single_ent_imp,
        "Single Entity Ownership of Multiple Units Comment": single_ent_com,
        "Commercial Space Detail": comm_space_det,
        "Commercial Space Impact": valuation_impacts.get("CommercialSpace", ""),
        "Commercial Space Comment": valuation_comments.get("CommercialSpace", ""),
        "Known Legal Actions Detail": legal_act_det,
        "Known Legal Actions Impact": valuation_impacts.get("KnownLegalActions", ""),
        "Known Legal Actions Comment": valuation_comments.get("KnownLegalActions", ""),
        "Unit Transfer Fees Detail": hoa_transfer_fee,
        "Unit Transfer Fees Impact": valuation_impacts.get("UnitTransferFees", ""),
        "Unit Transfer Fees Comment": valuation_comments.get("UnitTransferFees", ""),
        "Unit Special Assessments Detail": hoa_special_assess,
        "Unit Special Assessments Impact": valuation_impacts.get("UnitSpecialAssessments", ""),
        "Unit Special Assessments Comment": valuation_comments.get("UnitSpecialAssessments", ""),
        "Unit Tax Abatements or Exemptions Detail": tax_abate_det,
        "Unit Tax Abatements or Exemptions Impact": valuation_impacts.get("UnitTaxAbatementsOrExemptions", ""),
        "Unit Tax Abatements or Exemptions Comment": valuation_comments.get("UnitTaxAbatementsOrExemptions", ""),
        "Project Factors Commentary": valuation_comments.get("ProjectFactors", "N/A"),
        "Project Information Commentary": project_comm,
    }

    neighborhood_data = {
        "Location": _get_t(subj, ".//{*}NeighborhoodLocationType") or _get_t(subj, ".//{*}LocationType"),
        "Neighborhood Name": _get_t(subj, ".//{*}NeighborhoodName"),
        "Market Area Boundary": mab,
        "Market Area Boundary:": mab,
        "Search Criteria Description": msp,
        "Search Criteria Description:": msp,
        "Active Listings": act_cnt,
        "Median Days on Market": act_dom,
        "Lowest List Price": act_lo,
        "Median List Price": act_med,
        "Highest List Price": act_hi,
        "Pending Sales": pend_cnt,
        "Sales in Past 12 Months": tot_cnt,
        "Lowest Sale Price": tot_lo,
        "Median Sale Price": tot_med,
        "Highest Sale Price": tot_hi,
        "Distressed Market Competition": distressed,
        "Price Trend Source": price_trend_src,
        "Price Trend Source (Graph)": price_trend_src,
        "Price Trend Analysis Commentary": price_trend_comm,
        "Demand/Supply": supply_val,
        "Demand / Supply": supply_val,
        "Demand/Supply:": supply_val,
        "Marketing Time": mkt_time,
        "Marketing Time:": mkt_time,
        "Market Commentary": mkt_comm,
        "Current or Relevant Listings": _get_t(subj, ".//{*}CurrentOrRelevantListingsDescription"),
        "Data Source": subj_listing_ds,
        "Subject Listing Information Commentary": subj_list_comm,
        "Subject Listing Information Exhibits": "",
        "Subject Listing History List": subj_listing_list,
        "Total DOM": subj_total_dom,
    }

    def _extract_exclusion_reason(approach_tag: str) -> str:
        app_el = root.find(f".//{{*}}{approach_tag}")
        if app_el is None:
            return ""
        raw_r = _get_t(app_el, ".//{*}ValuationApproachExclusionReasonType")
        if raw_r.lower() == "other":
            other_r = _get_t(app_el, ".//{*}ValuationApproachExclusionReasonTypeOtherDescription")
            if other_r:
                return other_r
        if not raw_r:
            return ""
        known_reasons = {
            "NotNecessaryForCredibleResults": "Not Necessary for Credible Results",
            "NotApplicable": "Not Applicable",
        }
        if raw_r in known_reasons:
            return known_reasons[raw_r]
        return re.sub(r'([a-z])([A-Z])', r'\1 \2', raw_r)

    sales_excl_reason = _extract_exclusion_reason("SALES_COMPARISON_APPROACH")
    income_excl_reason = _extract_exclusion_reason("INCOME_APPROACH")
    cost_excl_reason = _extract_exclusion_reason("COST_APPROACH")

    insp_cert_raw = _get_t(root, ".//{*}ValuationReportInspectionCertificationType")
    if insp_cert_raw == "InteriorAndExterior":
        appr_cert_str = "Interior and Exterior"
    elif insp_cert_raw:
        appr_cert_str = re.sub(r'([a-z])([A-Z])', r'\1 \2', insp_cert_raw)
    else:
        appr_cert_str = ""

    inc_el = root.find(".//{*}INCOME_APPROACH")
    income_ind_val = _fmt_curr(
        (_get_t(inc_el, ".//{*}ValueIndicatedByIncomeApproachAmount") or _get_t(inc_el, ".//{*}IndicatedValueAmount"))
        if inc_el is not None else ""
    )
    cost_el = root.find(".//{*}COST_APPROACH")
    cost_ind_val = _fmt_curr(
        (_get_t(cost_el, ".//{*}ValueIndicatedByCostApproachAmount") or _get_t(cost_el, ".//{*}IndicatedValueAmount"))
        if cost_el is not None else ""
    )

    reconciliation_data = {
        "Opinion of Market Value": op_val,
        "Sales Comparison Approach Indicated Value": sales_ind_val,
        "Indicated Value by Sales Comparison Approach Indicated": sales_ind_val,
        "Indicated Value by Sales Comparison Approach": sales_ind_val,
        "Income Approach Indicated Value": income_ind_val,
        "Cost Approach Indicated Value": cost_ind_val,
        "Indicated Value by Cost Approach": cost_ind_val,
        "Reason for Exclusion (Sales Comparison Approach)": sales_excl_reason,
        "Reason for Exclusion (Income Approach)": income_excl_reason,
        "Reason for Exclusion (Cost Approach)": cost_excl_reason,
        "Apparent Defects, Damages, Deficiencies": apparent_defects,
        "Appraiser Certifications": appr_cert_str,
        "Market Value Condition": val_condition,
        "Effective Date of Appraisal": eff_date,
        "Reasonable Exposure Time": _get_t(root, ".//{*}ReasonableExposureTimeDescription"),
        "Reconciliation of Market Value": _get_t(root, ".//{*}ValuationReconciliationSummaryCommentDescription"),
        "Reconciliation of Sales Comparison Approach": _get_t(root, ".//{*}SalesComparisonCommentDescription")
    }

    clean_sales_grid = {}
    sales_grid_data = {}
    comp_num_map: Dict[int, Dict[str, Any]] = {}

    for p in sales_comps:
        c_lbl = p.attrib.get("{http://www.w3.org/1999/xlink}label", "")
        c_addr = p.find(".//{*}ADDRESS")
        c_line = _get_t(c_addr, ".//{*}AddressLineText")
        c_unit_des = _get_t(c_addr, ".//{*}AddressUnitDesignatorType")
        c_unit_id = _get_t(c_addr, ".//{*}AddressUnitIdentifier")
        c_city = _get_t(c_addr, ".//{*}CityName")
        c_state = _get_t(c_addr, ".//{*}StateCode")
        c_zip = _get_t(c_addr, ".//{*}PostalCode")
        u_str = f", {c_unit_des} {c_unit_id}" if c_unit_id else ""
        c_full_addr = f"{c_line}{u_str}, {c_city}, {c_state} {c_zip}".strip(", ")

        comp_elem = p.find(".//{*}COMPARABLE")
        c_num_str = _get_t(comp_elem, ".//{*}PropertyOrdinalNumber")
        try:
            c_num = int(c_num_str)
        except Exception:
            c_num = len(comp_num_map) + 1

        prox = _get_t(comp_elem, ".//{*}ProximityToSubjectDistanceLinearMeasure")
        dir_t = _get_t(comp_elem, ".//{*}ComparableToSubjectDirectionType")
        prox_str = f"{prox} Miles {dir_t[:2].upper()}" if prox else ""

        c_contract = p.find(".//{*}SALES_CONTRACT")
        sale_price = _fmt_curr(_get_t(p, ".//{*}OwnershipTransferTransactionAmount") or _get_t(c_contract, ".//{*}SalesContractAmount"))
        sale_date = _fmt_date(_get_t(p, ".//{*}OwnershipTransferDate") or _get_t(c_contract, ".//{*}ContractSettlementDate"))
        contract_date = _fmt_date(_get_t(p, ".//{*}SalesContractDate") or _get_t(c_contract, ".//{*}ContractDate"))
        if not contract_date and _get_t(p, ".//{*}ContractDateUnknownIndicator").lower() == "true":
            contract_date = "Unknown"
        list_price = _fmt_curr(_get_t(p, ".//{*}FinalListPriceAmount"))
        dom = _get_t(p, ".//{*}DaysOnMarketCount")
        listing_status = _get_t(p, ".//{*}ListingStatusType")
        adj_price = _fmt_curr(_get_t(comp_elem, ".//{*}AdjustedSalesPriceAmount"))
        net_adj = _fmt_curr(_get_t(comp_elem, ".//{*}SalePriceNetTotalAdjustmentAmount"))
        weight = _get_t(comp_elem, ".//{*}ComparableWeightType")

        c_sale_type_raw = _get_t(p, ".//{*}SaleType") or _get_t(p, ".//{*}OwnershipTransferTransactionType")
        if c_sale_type_raw == "TypicallyMotivated": c_sale_type = "Typically Motivated"
        elif c_sale_type_raw == "EstateSale": c_sale_type = "Estate Sale"
        elif "Arm" in c_sale_type_raw: c_sale_type = "Arm's Length"
        else: c_sale_type = c_sale_type_raw

        c_mortgage_type = _get_t(p, ".//{*}MortgageType")
        c_concessions_raw = _get_t(p, ".//{*}TotalSalesConcessionAmount")
        c_concessions = _fmt_curr(c_concessions_raw) if c_concessions_raw else ""
        if not c_concessions:
            _sc_ind = _get_t(p, ".//{*}SalesConcessionIndicator").lower()
            if _sc_ind == "false":
                c_concessions = "No"
            elif _sc_ind == "true":
                c_concessions = "Yes"

        ds_list = prop_data_sources.get(c_lbl, [])
        data_source_str = " | ".join(ds_list) if ds_list else _get_t(p, ".//{*}DataSourceIdentifier")

        c_detail = p.find(".//{*}PROPERTY_DETAIL")
        c_attach = _get_t(c_detail, ".//{*}AttachmentType") or _get_t(p, ".//{*}AttachmentType")
        c_prop_estate = _get_t(p, ".//{*}PropertyEstateType") or _get_t(c_detail, ".//{*}PropertyEstateType")
        if c_prop_estate == "FeeSimple": c_prop_estate = "Fee Simple"

        c_site = p.find(".//{*}SITE")
        c_site_size = _extract_site_size_with_unit(p, c_site)

        c_site_inf = _get_t(p, ".//{*}SiteInfluenceType") or _get_t(c_site, ".//{*}SiteInfluenceType")
        c_view = _get_t(p, ".//{*}ViewType")
        c_view_range = _get_t(p, ".//{*}ViewRangeType")
        c_amenities = _get_t(p, ".//{*}AmenityType")

        c_struct = p.find(".//{*}STRUCTURE")
        c_year_built = _get_t(p, ".//{*}PropertyStructureBuiltYear") or _get_t(c_struct, ".//{*}PropertyStructureBuiltYear") or _get_t(c_struct, ".//{*}YearBuiltDate") or _get_t(c_struct, ".//{*}YearBuiltNumber")
        c_cm_raw = _get_t(p, ".//{*}ConstructionMethodType") or _get_t(c_struct, ".//{*}ConstructionMethodType")
        c_const_method = "Site Built" if "SiteBuilt" in c_cm_raw else c_cm_raw

        c_sys = p.find(".//{*}SYSTEM")
        c_heat_raw = _get_t(p, ".//{*}HeatingSystemType") or _get_t(c_sys, ".//{*}HeatingSystemType")
        c_heating = "Forced Warm Air" if c_heat_raw == "ForcedWarmAir" else ("Baseboard" if c_heat_raw == "Baseboard" else c_heat_raw)

        c_bedrooms = _get_t(p, ".//{*}BedroomCount") or _get_t(c_struct, ".//{*}BedroomCount")
        c_full_baths = _get_t(p, ".//{*}FullBathroomCount") or _get_t(c_struct, ".//{*}BathroomFullCount")
        c_half_baths = _get_t(p, ".//{*}HalfBathroomCount") or _get_t(c_struct, ".//{*}BathroomHalfCount")

        c_gla_raw = _get_t(p, ".//{*}UnitStandardAboveGradeFinishedAreaMeasure") or _get_t(c_struct, ".//{*}GrossLivingAreaSquareFeetNumber") or _get_t(c_struct, ".//{*}AboveGradeFinishedAreaSquareFeetNumber")
        c_gla = ""
        if c_gla_raw:
            try:
                c_g_f = float(re.sub(r"[^\d.]", "", str(c_gla_raw)))
                c_gla = f"{c_g_f:,.0f} Sq. Ft." if c_g_f.is_integer() else f"{c_g_f} Sq. Ft."
            except Exception:
                c_gla = f"{c_gla_raw} Sq. Ft."

        c_fin_bg_raw = _get_t(p, ".//{*}UnitStandardBelowGradeFinishedAreaMeasure") or _get_t(c_struct, ".//{*}BelowGradeFinishedAreaSquareFeetNumber") or "0"
        c_fin_bg = "0 Sq. Ft."
        if c_fin_bg_raw and c_fin_bg_raw != "0":
            try:
                c_b_f = float(re.sub(r"[^\d.]", "", str(c_fin_bg_raw)))
                c_fin_bg = f"{c_b_f:,.0f} Sq. Ft."
            except Exception:
                c_fin_bg = f"{c_fin_bg_raw} Sq. Ft."

        c_unfin_bg_raw = _get_t(p, ".//{*}UnitBelowGradeUnfinishedAreaMeasure") or "0"
        c_unfin_bg = "0 Sq. Ft."
        if c_unfin_bg_raw and c_unfin_bg_raw != "0":
            try:
                c_u_f = float(re.sub(r"[^\d.]", "", str(c_unfin_bg_raw)))
                c_unfin_bg = f"{c_u_f:,.0f} Sq. Ft."
            except Exception:
                c_unfin_bg = f"{c_unfin_bg_raw} Sq. Ft."

        c_ext_qual = _get_t(p, ".//{*}ExteriorQualityRatingCode") or _get_t(p, ".//{*}OverallQualityRatingCode")
        c_ext_cond = _get_t(p, ".//{*}ExteriorConditionRatingCode") or _get_t(p, ".//{*}OverallConditionRatingCode")
        c_int_qual = _get_t(p, ".//{*}InteriorQualityRatingCode") or c_ext_qual
        c_int_cond = _get_t(p, ".//{*}InteriorConditionRatingCode") or c_ext_cond
        c_overall_qual = _get_t(p, ".//{*}OverallQualityRatingCode") or c_ext_qual
        c_overall_cond = _get_t(p, ".//{*}OverallConditionRatingCode") or c_ext_cond

        c_car = p.find(".//{*}CAR_STORAGE")
        c_storage_type = _get_t(p, ".//{*}CarStorageType") or _get_t(c_car, ".//{*}CarStorageType")
        c_storage_spaces = _get_t(p, ".//{*}ParkingSpacesCount") or _get_t(c_car, ".//{*}ParkingSpaceCount")
        c_surface = _get_t(p, ".//{*}ImprovedSurfaceMaterialType")
        c_storage_parts = [part for part in (c_storage_type, c_surface, c_storage_spaces) if part]
        c_storage_detail = " | ".join(c_storage_parts)

        comp_dict = {
            "Comparable Number": str(c_num),
            "Comparable Property Address": c_full_addr,
            "Property Address": c_full_addr,
            "Address": c_full_addr,
            "Proximity to Subject": prox_str,
            "Proximity to Subject comment": "",
            "Data Source": data_source_str,
            "Listing Status": listing_status,
            "List Price": list_price,
            "Sale Price": sale_price,
            "Sale Date": sale_date,
            "Contract Date": contract_date,
            "Days on Market": dom,
            "Transfer Terms": c_sale_type,
            "Financing Type": c_mortgage_type,
            "Sales Concessions": c_concessions,
            "Attached / Detached": c_attach,
            "Attachment Type": c_attach,
            "Property Rights Appraised": c_prop_estate,
            "Site Size": c_site_size,
            "Site Influence (Location)": c_site_inf,
            "Location": c_site_inf,
            "View": c_view,
            "Range of View": c_view_range,
            "Year Built": c_year_built,
            "Construction Method": c_const_method,
            "Heating": c_heating,
            "Amenities": c_amenities,
            "Bedrooms": c_bedrooms,
            "Total Bedrooms": c_bedrooms,
            "Bathrooms - Full": c_full_baths,
            "Total Bathrooms - Full": c_full_baths,
            "Bathrooms - Half": c_half_baths,
            "Total Bathrooms - Half": c_half_baths,
            "GLA / GBA": c_gla,
            "Gross Living Area": c_gla,
            "Finished Area Above Grade": c_gla,
            "Finished Area Below Grade": c_fin_bg,
            "Unfinished Area Below Grade": c_unfin_bg,
            "Exterior Quality": c_ext_qual,
            "Exterior Quality Rating": c_ext_qual,
            "Exterior Condition": c_ext_cond,
            "Exterior Condition Rating": c_ext_cond,
            "Interior Quality": c_int_qual,
            "Interior Quality Rating": c_int_qual,
            "Interior Condition": c_int_cond,
            "Interior Condition Rating": c_int_cond,
            "Overall Quality": c_overall_qual,
            "Overall Condition": c_overall_cond,
            "Quality Rating": c_overall_qual,
            "Condition Rating": c_overall_cond,
            "Vehicle Storage Type": c_storage_type,
            "Vehicle Storage Spaces": c_storage_spaces,
            "Vehicle Storage Detail": c_storage_detail,
            "Adjusted Price": adj_price,
            "Net Adjustment Total": net_adj,
            "Comparable Weight": weight,
        }

        adj_map = {
            "LivingUnitBedroomCount": "Bedrooms Adjustment",
            "BedroomCount": "Bedrooms Adjustment",
            "Bedrooms": "Bedrooms Adjustment",
            "LivingUnitBathroomCount": "Bathrooms - Full Adjustment",
            "LivingUnitFullBathroomCount": "Bathrooms - Full Adjustment",
            "BathroomCount": "Bathrooms - Full Adjustment",
            "LivingUnitHalfBathroomCount": "Bathrooms - Half Adjustment",
            "LivingUnitStandardFinishedAreaAboveGrade": "Finished Area Above Grade Adjustment",
            "AboveGradeFinishedArea": "Finished Area Above Grade Adjustment",
            "GrossLivingArea": "Finished Area Above Grade Adjustment",
            "LivingUnitUnfinishedAreaBelowGrade": "Unfinished Area Below Grade Adjustment",
            "BelowGradeUnfinishedArea": "Unfinished Area Below Grade Adjustment",
            "LivingUnitStandardFinishedAreaBelowGrade": "Finished Area Below Grade Adjustment",
            "BelowGradeFinishedArea": "Finished Area Below Grade Adjustment",
            "VehicleStorage": "Vehicle Storage Adjustment",
            "VehicleStorageType": "Vehicle Storage Adjustment",
            "VehicleStorageSpaces": "Vehicle Storage Adjustment",
            "SiteSize": "Site Size Adjustment",
            "LotSize": "Site Size Adjustment",
            "YearBuilt": "Year Built Adjustment",
            "PropertyStructureBuiltYear": "Year Built Adjustment",
            "ConstructionMethod": "Construction Method Adjustment",
            "StructureConstructionMethod": "Construction Method Adjustment",
            "Heating": "Heating Adjustment",
            "HeatingSystem": "Heating Adjustment",
            "HeatingType": "Heating Adjustment",
            "Cooling": "Cooling Adjustment",
            "CoolingSystem": "Cooling Adjustment",
            "CoolingType": "Cooling Adjustment",
            "Amenities": "Amenities Adjustment",
            "PropertyAmenities": "Amenities Adjustment",
            "DwellingAmenities": "Amenities Adjustment",
            "OutdoorLivingAmenity": "Amenities Adjustment",
            "SalesConcessions": "Sales Concessions Adjustment",
            "PropertyOwnershipTransferTerms": "Transfer Terms Adjustment",
            "TransferTerms": "Transfer Terms Adjustment",
            "FinancingMethod": "Financing Type Adjustment",
            "FinancingType": "Financing Type Adjustment",
            "AttachedOrDetached": "Attached / Detached Adjustment",
            "AttachmentType": "Attached / Detached Adjustment",
            "OverallQuality": "Overall Quality Adjustment",
            "OverallQualityRating": "Overall Quality Adjustment",
            "ExteriorQuality": "Exterior Quality Adjustment",
            "ExteriorQualityRating": "Exterior Quality Adjustment",
            "InteriorQuality": "Interior Quality Adjustment",
            "InteriorQualityRating": "Interior Quality Adjustment",
            "OverallCondition": "Overall Condition Adjustment",
            "OverallConditionRating": "Overall Condition Adjustment",
            "ExteriorCondition": "Exterior Condition Adjustment",
            "ExteriorConditionRating": "Exterior Condition Adjustment",
            "InteriorCondition": "Interior Condition Adjustment",
            "InteriorConditionRating": "Interior Condition Adjustment",
            "SaleDate": "Sale Date Adjustment",
            "ContractDate": "Contract Date Adjustment",
            "ListPrice": "List Price Adjustment",
            "SalePrice": "Sale Price Adjustment",
            "SiteInfluence": "Location Adjustment",
            "Location": "Location Adjustment",
            "View": "View Adjustment",
            "RangeOfView": "Range of View Adjustment",
            "PropertyRightsAppraised": "Property Rights Appraised Adjustment",
        }
        adj_map_norm = {re.sub(r'[^a-z0-9]', '', k.lower()): v for k, v in adj_map.items()}

        adj_tags = (
            ".//{*}COMPARABLE_ADJUSTMENT",
            ".//{*}ComparableAdjustment",
            ".//{*}SALE_PRICE_ADJUSTMENT",
            ".//{*}SalePriceAdjustment",
            ".//{*}COMPARABLE_SALE_ADJUSTMENT",
            ".//{*}ComparableSaleAdjustment",
            ".//{*}ADJUSTMENT",
        )
        seen_adj_elems = set()
        adj_elems = []
        for container in (p, comp_elem):
            if container is None:
                continue
            for tag_pat in adj_tags:
                for el in container.findall(tag_pat):
                    if id(el) not in seen_adj_elems:
                        seen_adj_elems.add(id(el))
                        adj_elems.append(el)

        for adj_item in adj_elems:
            adj_type = (
                _get_t(adj_item, ".//{*}ComparableAdjustmentType")
                or _get_t(adj_item, ".//{*}SalePriceAdjustmentType")
                or _get_t(adj_item, ".//{*}AdjustmentType")
                or _get_t(adj_item, ".//{*}ComparableAdjustmentCategoryType")
                or adj_item.attrib.get("ComparableAdjustmentType", "")
                or adj_item.attrib.get("SalePriceAdjustmentType", "")
                or adj_item.attrib.get("AdjustmentType", "")
            ).strip()
            if adj_type.lower() == "other":
                other_desc = (
                    _get_t(adj_item, ".//{*}ComparableAdjustmentTypeOtherDescription")
                    or _get_t(adj_item, ".//{*}AdjustmentTypeOtherDescription")
                    or adj_item.attrib.get("ComparableAdjustmentTypeOtherDescription", "")
                ).strip()
                if other_desc:
                    adj_type = other_desc

            raw_amt = (
                _get_t(adj_item, ".//{*}ComparableAdjustmentAmount")
                or _get_t(adj_item, ".//{*}SalePriceAdjustmentAmount")
                or _get_t(adj_item, ".//{*}AdjustmentAmount")
                or _get_t(adj_item, ".//{*}ComparableAdjustmentDollarAmount")
                or adj_item.attrib.get("ComparableAdjustmentAmount", "")
                or adj_item.attrib.get("SalePriceAdjustmentAmount", "")
                or adj_item.attrib.get("AdjustmentAmount", "")
            ).strip()
            adj_amt = _fmt_curr(raw_amt)
            if adj_type and adj_amt != "":
                comp_dict[f"{adj_type} Adjustment"] = adj_amt
                if adj_type in adj_map:
                    comp_dict[adj_map[adj_type]] = adj_amt
                else:
                    norm_key = re.sub(r'[^a-z0-9]', '', adj_type.lower())
                    if norm_key in adj_map_norm:
                        comp_dict[adj_map_norm[norm_key]] = adj_amt

        if "Finished Area Above Grade Adjustment" in comp_dict:
            comp_dict["GLA / GBA Adjustment"] = comp_dict["Finished Area Above Grade Adjustment"]

        comp_num_map[c_num] = comp_dict
        clean_sales_grid[f"Comp {c_num}"] = comp_dict
        clean_sales_grid[f"COMPARABLE SALE #{c_num}"] = comp_dict
        sales_grid_data[f"COMPARABLE SALE #{c_num}"] = comp_dict
        sales_grid_data[f"Comp {c_num}"] = comp_dict

    s_contract = subj.find(".//{*}SALES_CONTRACT") if subj is not None else None
    s_contract_date = _fmt_date(
        _get_t(subj, ".//{*}SalesContractDate")
        or (_get_t(s_contract, ".//{*}ContractDate") if s_contract is not None else "")
        or _get_t(root, ".//{*}SalesContractDate")
    )
    s_concessions_raw = (
        _get_t(subj, ".//{*}TotalSalesConcessionAmount")
        or _get_t(root, ".//{*}TotalSalesConcessionAmount")
    )
    s_concessions = _fmt_curr(s_concessions_raw) if s_concessions_raw else ""
    s_list_price = _fmt_curr(
        _get_t(subj, ".//{*}FinalListPriceAmount")
        or _get_t(root, ".//{*}FinalListPriceAmount")
    )
    s_contract_price = _fmt_curr(
        _get_t(subj, ".//{*}SalesContractAmount")
        or (_get_t(s_contract, ".//{*}SalesContractAmount") if s_contract is not None else "")
        or _get_t(root, ".//{*}SalesContractAmount")
    )
    s_dom = (
        _get_t(subj, ".//{*}DaysOnMarketCount")
        or _get_t(root, ".//{*}DaysOnMarketCount")
    )

    subject_grid_fields = {
        "List Price": s_list_price,
        "Contract Price": s_contract_price,
        "Contract Date": s_contract_date,
        "Sales Concessions": s_concessions,
        "Days on Market": s_dom,
        "Year Built": year_built,
        "Attached / Detached": attach_type,
        "Attachment Type": attach_type,
        "Construction Method": construction_method,
        "Finished Area Above Grade": fin_ag,
        "Above Grade Finished Area": fin_ag,
        "GLA / GBA": fin_ag,
        "Gross Living Area": fin_ag,
        "Finished Area Below Grade": fin_bg,
        "Unfinished Area Below Grade": unfin_bg,
        "Overall Quality": overall_qual,
        "Exterior Quality": overall_qual,
        "Exterior Quality Rating": overall_qual,
        "Interior Quality": overall_qual,
        "Interior Quality Rating": overall_qual,
        "Overall Condition": overall_cond,
        "Exterior Condition": overall_cond,
        "Exterior Condition Rating": overall_cond,
        "Interior Condition": overall_cond,
        "Interior Condition Rating": overall_cond,
        "Heating": heat_sys,
        "Cooling": cool_sys,
        "Bedrooms": bedrooms_cnt,
        "Total Bedrooms": bedrooms_cnt,
        "Bathrooms - Full": full_baths_cnt,
        "Total Bathrooms - Full": full_baths_cnt,
        "Bathrooms - Half": half_baths_cnt,
        "Total Bathrooms - Half": half_baths_cnt,
        "Site Size": site_size,
        "Site Influence (Location)": si_type,
        "Location": si_type,
        "View": v_type,
        "Site View List": sv_list,
        "Range of View": v_range,
        "Amenities": _get_t(subj, ".//{*}AmenityType"),
        "Design (Style)": style_val,
        "Vehicle Storage Type": storage_type,
        "Vehicle Storage Spaces": storage_spaces,
        "Vehicle Storage Detail": storage_detail,
        "Subject Property Address": full_s_addr,
        "Comparable Property Address": full_s_addr,
        "Address": full_s_addr,
        "Property Rights Appraised": prop_rights_val,
        "Basement Area": unfin_bg_raw if unfin_bg_raw not in ("", "0") else fin_bg_raw,
        "Basement Area sq.ft.": unfin_bg_raw if unfin_bg_raw not in ("", "0") else fin_bg_raw,
        "Basement Finish %": _get_t(subj, ".//{*}BelowGradeFinishedPercent") or _get_t(struct, ".//{*}BelowGradeFinishedPercent"),
        "Listing Status": _get_t(subj, ".//{*}ListingStatusType"),
    }
    subject_data.update(subject_grid_fields)
    clean_sales_grid["Subject"] = subject_data
    sales_grid_data["Subject"] = subject_data


    comparable_rent_schedule: Dict[str, Any] = {}
    single_family_rent_schedule: Dict[str, Any] = {}

    def _fmt_lot_size(prop_el) -> str:
        if prop_el is None:
            return ""
        ls_el = prop_el.find(".//{*}LotSizeAreaMeasure")
        if ls_el is None or not (ls_el.text or "").strip():
            return ""
        raw_val = (ls_el.text or "").strip()
        unit_attr = (ls_el.attrib.get("AreaUnitOfMeasureType") or "").strip()
        try:
            num = float(re.sub(r"[^\d.]", "", raw_val))
            num_str = f"{num:,.0f}" if num.is_integer() else f"{num:g}"
        except Exception:
            num_str = raw_val
        if unit_attr == "Acres":
            return f"{num_str} Acres"
        if unit_attr == "SquareFeet":
            return f"{num_str} Sq. Ft."
        return f"{num_str} {unit_attr}".strip()

    def _fmt_lease_ym(raw_ls: str) -> str:
        raw_ls = (raw_ls or "").strip()
        if not raw_ls:
            return ""
        if re.match(r"^\d{4}-\d{2}$", raw_ls):
            return f"{raw_ls[5:7]}/{raw_ls[:4]}"
        return _fmt_date(raw_ls) or raw_ls

    def _extract_subj_view(prop_el) -> str:
        if prop_el is None:
            return ""
        views = []
        for vt in prop_el.findall(".//{*}ViewType"):
            t = (vt.text or "").strip()
            if t and t not in views:
                views.append(t)
        return ", ".join(views)

    def _extract_subj_vehicle_storage(prop_el) -> str:
        if prop_el is None:
            return ""
        items = []
        seen = set()
        for cs in prop_el.findall(".//{*}CAR_STORAGE"):
            ctype = _get_t(cs, ".//{*}CarStorageType")
            spaces = _get_t(cs, ".//{*}ParkingSpacesCount")
            if ctype and spaces:
                s = f"{ctype} | {spaces}"
            else:
                s = ctype or spaces
            if s and s not in seen:
                seen.add(s)
                items.append(s)
        if not items:
            ctype = _get_t(prop_el, ".//{*}CarStorageType")
            spaces = _get_t(prop_el, ".//{*}ParkingSpacesCount")
            if ctype and spaces:
                items.append(f"{ctype} | {spaces}")
            elif ctype or spaces:
                items.append(ctype or spaces)
        return ", ".join(items)

    s_urs = subj.find(".//{*}UNIT_RENT_SCHEDULE") if subj is not None else None
    s_actual_rent = _fmt_curr(_get_t(s_urs, ".//{*}UnitMonthlyActualRentAmount")) if s_urs is not None else ""
    s_mkt_rent = _fmt_curr(_get_t(s_urs, ".//{*}UnitMonthlyMarketRentAmount")) if s_urs is not None else ""
    s_rent_sqft = _get_t(s_urs, ".//{*}ActualRentPerUnitFinishedAreaAmount") if s_urs is not None else ""
    s_total_actual_rent = _fmt_curr(_get_t(subj, ".//{*}PROPERTY_RENT_SCHEDULE/{*}TotalMonthlyActualRentAmount") or _get_t(subj, ".//{*}TotalMonthlyActualRentAmount")) or s_actual_rent
    s_other_actual_income = _fmt_curr(_get_t(subj, ".//{*}TotalMonthlyActualAdditionalIncomeAmount"))
    s_total_actual_income = _fmt_curr(_get_t(subj, ".//{*}TotalMonthlyActualIncomeAmount")) or s_total_actual_rent
    s_total_mkt_rent = _fmt_curr(_get_t(subj, ".//{*}TotalMonthlyMarketRentAmount")) or s_mkt_rent
    s_other_mkt_income = _fmt_curr(_get_t(subj, ".//{*}TotalMonthlyMarketAdditionalIncomeAmount"))
    s_total_mkt_income = _fmt_curr(_get_t(subj, ".//{*}TotalMonthlyMarketIncomeAmount")) or s_total_mkt_rent
    s_total_fin_raw = _get_t(subj, ".//{*}UNIT/{*}UnitTotalFinishedAreaMeasure") or _get_t(subj, ".//{*}UnitTotalFinishedAreaMeasure")
    s_total_fin = ""
    if s_total_fin_raw:
        try:
            _tf = float(re.sub(r"[^\d.]", "", str(s_total_fin_raw)))
            s_total_fin = f"{_tf:,.0f} Sq. Ft." if _tf.is_integer() else f"{_tf} Sq. Ft."
        except Exception:
            s_total_fin = f"{s_total_fin_raw} Sq. Ft."
    s_view_type = _extract_subj_view(subj)
    s_site_size = _fmt_lot_size(subj)
    s_veh_storage = _extract_subj_vehicle_storage(subj)
    s_int_cond = _get_t(subj, ".//{*}InteriorConditionRatingCode") or overall_cond
    s_rental_comm = valuation_comments.get("ComparableRental", "")

    if s_urs is not None or rent_comps:
        single_family_rent_schedule = {
            "Address": full_s_addr,
            "Street Address": s_line,
            "Property Address": full_s_addr,
            "PropertyStreetAddress": s_line,
            "Full Address": full_s_addr,
            "City": s_city,
            "State": s_state,
            "Zip Code": s_zip,
            "PostalCode": s_zip,
            "Proximity to Subject": "Subject",
            "Proximity": "Subject",
            "Monthly Rental": s_actual_rent or s_mkt_rent,
            "Monthly Rent": s_actual_rent or s_mkt_rent,
            "MonthlyRentAmount": s_actual_rent or s_mkt_rent,
            "Actual Rent": s_actual_rent,
            "Adjusted Monthly Rent": s_mkt_rent or s_actual_rent,
            "ExpenseAdjustedMonthlyRentAmount": s_mkt_rent or s_actual_rent,
            "Indicated Monthly Market Rent": s_mkt_rent,
            "Opinion of Market Rent": s_mkt_rent,
            "Rent per Sq. Ft.": f"${s_rent_sqft}" if s_rent_sqft else "",
            "Gross Living Area": fin_ag,
            "GLA": fin_ag,
            "GLA / GBA": fin_ag,
            "Finished Area": s_total_fin or fin_ag,
            "Site Size": s_site_size,
            "Lot Size": s_site_size,
            "Total Bedrooms": bedrooms_cnt,
            "Bedrooms": bedrooms_cnt,
            "Total Bathrooms - Full": full_baths_cnt,
            "Bathrooms - Full": full_baths_cnt,
            "Total Bathrooms - Half": half_baths_cnt,
            "Bathrooms - Half": half_baths_cnt,
            "Condition": s_int_cond,
            "Overall Condition": s_int_cond,
            "Quality": overall_qual,
            "Location/View": s_view_type,
            "View": s_view_type,
            "View from Unit": s_view_type,
            "Vehicle Storage": s_veh_storage,
            "Car Storage": s_veh_storage,
            "Design and Appeal": style_val,
            "Year Built": year_built,
            "Currently Rented": (
                _fmt_bool(_get_t(subj, ".//{*}UnitRentedIndicator"))
                or ("Yes" if (s_actual_rent or _get_t(subj, ".//{*}LeaseStartDate")) else "")
            ),
            "Occupancy": occupancy_val,
            "Month-to-Month": _fmt_bool(_get_t(subj, ".//{*}MonthToMonthLeaseIndicator")),
            "Lease Start": _fmt_lease_ym(_get_t(subj, ".//{*}LeaseStartDate")),
            "Rent Control": _get_t(subj, ".//{*}RentControlStatusType") or _get_t(subj, ".//{*}PropertyRentControlStatusType"),
            "Rent Concessions": _fmt_bool(_get_t(subj, ".//{*}FinancialRentalConcessionIndicator")),
            "Utilities/Services Included": _fmt_bool(_get_t(subj, ".//{*}UnitChargesIncludeUtilitiesIndicator")),
            "Furnished": _fmt_bool(_get_t(subj, ".//{*}UnitFurnishedIndicator")),
            "Description of Rent Control and Impact to Value/Marketability": _get_t(subj, ".//{*}RentControlDescription"),
            "Rental Analysis Commentary": s_rental_comm,
            "Actual Rent Subtotal": s_total_actual_rent,
            "Other Actual Rental Income": s_other_actual_income,
            "Total Actual Monthly Income": s_total_actual_income,
            "Market Rent Subtotal": s_total_mkt_rent,
            "Other Market Rental Income": s_other_mkt_income,
            "Total Market Monthly Income": s_total_mkt_income,
        }

    dir_map = {
        "North": "N", "South": "S", "East": "E", "West": "W",
        "NorthEast": "NE", "NorthWest": "NW", "SouthEast": "SE", "SouthWest": "SW",
        "Northeast": "NE", "Northwest": "NW", "Southeast": "SE", "Southwest": "SW"
    }

    for idx, p in enumerate(rent_comps):
        c_lbl = p.attrib.get("{http://www.w3.org/1999/xlink}label", "")
        c_addr = p.find(".//{*}ADDRESS")
        c_line = _get_t(c_addr, ".//{*}AddressLineText")
        c_unit_des = _get_t(c_addr, ".//{*}AddressUnitDesignatorType")
        c_unit_id = _get_t(c_addr, ".//{*}AddressUnitIdentifier")
        c_city = _get_t(c_addr, ".//{*}CityName")
        c_state = _get_t(c_addr, ".//{*}StateCode")
        c_zip = _get_t(c_addr, ".//{*}PostalCode")

        u_str = f"{c_unit_des} {c_unit_id}".strip() if c_unit_id else ""
        c_street = f"{c_line}, {u_str}".strip(", ") if (c_line and u_str) else (c_line or "")
        c_full_addr = f"{c_line}{', ' + u_str if u_str else ''}, {c_city}, {c_state} {c_zip}".strip(", ")
        if not c_full_addr:
            c_full_addr = f"{c_city}, {c_state} {c_zip}".strip(", ")

        r_num_str = _get_t(p, ".//{*}PropertyOrdinalNumber")
        try:
            r_num = int(r_num_str) if r_num_str else (idx + 1)
        except Exception:
            r_num = idx + 1

        prox = _get_t(p, ".//{*}ProximityToSubjectDistanceLinearMeasure")
        dir_t = _get_t(p, ".//{*}ComparableToSubjectDirectionType")
        dir_abbr = dir_map.get(dir_t, dir_t[:2].upper() if dir_t else "")
        prox_str = f"{prox} Miles {dir_abbr}".strip() if prox else ""

        actual_rent_raw = _get_t(p, ".//{*}UnitMonthlyActualRentAmount")
        actual_rent = _fmt_curr(actual_rent_raw)
        adj_rent_raw = _get_t(p, ".//{*}RentalUnitAdjustedRentAmount")
        adj_rent = _fmt_curr(adj_rent_raw)
        mkt_rent_raw = _get_t(p, ".//{*}UnitMonthlyMarketRentAmount")
        mkt_rent = _fmt_curr(mkt_rent_raw)
        rent_per_sqft = _get_t(p, ".//{*}ActualRentPerUnitFinishedAreaAmount")

        lease_start = _fmt_lease_ym(_get_t(p, ".//{*}LeaseStartDate"))
        lease_exp = _fmt_lease_ym(_get_t(p, ".//{*}LeaseExpirationDate"))

        gla_raw = _get_t(p, ".//{*}UnitTotalFinishedAreaMeasure") or _get_t(p, ".//{*}UnitStandardAboveGradeFinishedAreaMeasure")
        gla = ""
        if gla_raw:
            try:
                g_f = float(re.sub(r"[^\d.]", "", str(gla_raw)))
                gla = f"{g_f:,.0f} Sq. Ft." if g_f.is_integer() else f"{g_f} Sq. Ft."
            except Exception:
                gla = f"{gla_raw} Sq. Ft."

        site_size = _fmt_lot_size(p)
        beds = _get_t(p, ".//{*}BedroomCount")
        full_baths = _get_t(p, ".//{*}FullBathroomCount")
        half_baths = _get_t(p, ".//{*}HalfBathroomCount")
        baths_str = f"{full_baths}.{half_baths}" if (full_baths and half_baths and half_baths != "0") else full_baths

        cond = _get_t(p, ".//{*}InteriorConditionRatingCode") or _get_t(p, ".//{*}OverallConditionRatingCode")
        views_comp = _get_t(p, ".//{*}ViewsComparisonType")
        amenities_comp = _get_t(p, ".//{*}AmenitiesComparisonType")
        car_comp = _get_t(p, ".//{*}CarStoragesComparisonType")
        overall_comp = _get_t(p, ".//{*}RentalUnitToSubjectComparisonType")
        weight = _get_t(p, ".//{*}ComparableWeightType")
        utilities_inc = _fmt_bool(_get_t(p, ".//{*}UnitChargesIncludeUtilitiesIndicator"))
        furnished = _fmt_bool(_get_t(p, ".//{*}UnitFurnishedIndicator"))

        ds_list = prop_data_sources.get(c_lbl, [])
        data_source_str = " | ".join(ds_list) if ds_list else _get_t(p, ".//{*}DataSourceIdentifier")

        comp_dict = {
            "Comparable Number": str(r_num),
            "Address": c_full_addr,
            "Street Address": c_street or c_line,
            "Property Address": c_full_addr,
            "PropertyStreetAddress": c_street or c_line,
            "Comparable Property Address": c_full_addr,
            "Full Address": c_full_addr,
            "City": c_city,
            "State": c_state,
            "Zip Code": c_zip,
            "PostalCode": c_zip,
            "Proximity to Subject": prox_str,
            "Proximity": prox_str,
            "Monthly Rental": actual_rent,
            "Monthly Rent": actual_rent,
            "MonthlyRentAmount": actual_rent,
            "Actual Rent": actual_rent,
            "Adjusted Monthly Rent": adj_rent,
            "ExpenseAdjustedMonthlyRentAmount": adj_rent,
            "Adjusted Rent": adj_rent,
            "Indicated Monthly Market Rent": mkt_rent,
            "Opinion of Market Rent": mkt_rent,
            "Rent per Sq. Ft.": f"${rent_per_sqft}" if rent_per_sqft else "",
            "ActualRentPerUnitFinishedAreaAmount": rent_per_sqft,
            "Date Lease Begins": lease_start,
            "Lease Date": lease_start,
            "Lease Start Date": lease_start,
            "Date Lease Expires": lease_exp,
            "Finished Area": gla,
            "Gross Living Area": gla,
            "GLA": gla,
            "GLA / GBA": gla,
            "Gross Living Area (GLA)": gla,
            "Site Size": site_size,
            "Lot Size": site_size,
            "Total Bedrooms": beds,
            "Bedrooms": beds,
            "Room Count Bdrms": beds,
            "Total Bathrooms - Full": full_baths,
            "Bathrooms - Full": full_baths,
            "Total Bathrooms - Half": half_baths,
            "Bathrooms - Half": half_baths,
            "Total Bathrooms": baths_str,
            "Bathrooms": baths_str,
            "Room Count Baths": baths_str,
            "Condition": cond,
            "Overall Condition": cond,
            "Location/View": views_comp,
            "View": views_comp,
            "View from Unit": views_comp,
            "Amenities": amenities_comp,
            "Car Storage": car_comp,
            "Vehicle Storage": car_comp,
            "Overall Comparison to Subject": overall_comp,
            "Comparable Weight": weight,
            "Utilities Included": utilities_inc,
            "Furnished": furnished,
            "Data Source": data_source_str,
        }

        for prefix in [
            f"COMPARABLE NO. {r_num}",
            f"Comparable Rent #{r_num}",
            f"Comparable Rent Schedule Comp #{r_num}",
            f"Rental {r_num}",
            f"Rental #{r_num}",
            f"RENTAL {r_num}",
            f"RENTAL #{r_num}",
            f"Comparable Rental #{r_num}",
            f"Comp {r_num}",
            f"COMP {r_num}",
        ]:
            comparable_rent_schedule[prefix] = comp_dict

    reconciliation_data.update({
        "Appraiser Name": appr_name,
        "Appraiser Credential Level": appr_lic_type,
        "Appraiser ID": appr_lic_id,
        "Appraiser State": appr_lic_state,
        "Appraiser License Expiration Date": appr_lic_exp,
        "Appraiser Signature": appr_name,
        "Date of Signature and Report": eff_date,
        "Appraiser Company Name": appr_co,
        "Appraiser Company Address": full_appr_addr,
    })

    summary_data.update({
        "Contract Price": s_contract_price,
        "Appraiser Name": appr_name,
        "Appraiser Credential Level": appr_lic_type,
        "Appraiser ID": appr_lic_id,
        "Appraiser State": appr_lic_state,
        "Appraiser License Expiration Date": appr_lic_exp,
        "Construction Method": construction_method,
        "Attachment Type": attach_type,
        "Attached / Detached": attach_type,
        "Overall Quality": overall_qual,
        "Overall Condition": overall_cond,
        "Zoning Compliance": zoning_compliance,
        "Highest and Best Use as Present Use": summary_data.get("Highest and Best Use as Present Use", ""),
        "Year Built": year_built,
        "Property Rights Appraised": prop_rights_val,
    })

    improvements_data.update({
        "Attachment Type": attach_type,
        "Attached / Detached": attach_type,
        "Overall Quality": overall_qual,
        "Exterior Quality": overall_qual,
        "Exterior Quality Rating": overall_qual,
        "Interior Quality": overall_qual,
        "Interior Quality Rating": overall_qual,
        "Overall Condition": overall_cond,
        "Exterior Condition": overall_cond,
        "Exterior Condition Rating": overall_cond,
        "Interior Condition": overall_cond,
        "Interior Condition Rating": overall_cond,
        "Foundation": foundation_val,
        "Foundation Type": foundation_val,
        "Full Basement": "Yes" if "Basement" in foundation_val else "No",
        "Partial Basement": "No",
        "Concrete Slab": "Yes" if "Slab" in foundation_val else "No",
        "Crawl Space": "Yes" if "Crawl" in foundation_val else "No",
        "Basement Area": unfin_bg_raw if unfin_bg_raw not in ("", "0") else fin_bg_raw,
        "Basement Area sq.ft.": unfin_bg_raw if unfin_bg_raw not in ("", "0") else fin_bg_raw,
        "Basement Finish %": _get_t(subj, ".//{*}BelowGradeFinishedPercent") or _get_t(struct, ".//{*}BelowGradeFinishedPercent"),
        "Year Built": year_built,
        "Finished Above Grade": fin_ag,
        "Above Grade Finished Area": fin_ag,
        "GLA / GBA": fin_ag,
        "Unfinished Above Grade": unfin_ag,
        "Finished Below Grade": fin_bg,
        "Unfinished Below Grade": unfin_bg,
        "Area Data Source": area_data_src or _get_t(subj, ".//{*}AreaDataSourceDescription") or _get_t(struct, ".//{*}AreaDataSourceDescription"),
    })

    combined_fields = {}
    combined_fields.update(summary_data)
    combined_fields.update(assignment_data)
    combined_fields.update(subject_data)
    combined_fields.update(site_data)
    combined_fields.update(improvements_data)
    combined_fields.update(neighborhood_data)
    combined_fields.update(reconciliation_data)
    combined_fields.update(prior_sale_history_data)
    combined_fields.update(project_info_data)
    combined_fields.update(sales_grid_data)

    for c_num, c_data in comp_num_map.items():
        combined_fields[f"COMPARABLE SALE #{c_num}"] = c_data
        combined_fields[f"COMPARABLE SALE # {c_num}"] = c_data
        combined_fields[f"Comparable Sale #{c_num}"] = c_data
        combined_fields[f"Comp {c_num}"] = c_data

    for r_num_i in range(1, len(rent_comps) + 1):
        c_d = comparable_rent_schedule.get(f"Rental {r_num_i}") or comparable_rent_schedule.get(f"COMPARABLE NO. {r_num_i}")
        if c_d:
            combined_fields[f"COMPARABLE NO. {r_num_i}"] = c_d
            combined_fields[f"Comparable Rent #{r_num_i}"] = c_d
            combined_fields[f"Rental {r_num_i}"] = c_d
            combined_fields[f"Rental #{r_num_i}"] = c_d
            combined_fields[f"RENTAL {r_num_i}"] = c_d
            combined_fields[f"RENTAL #{r_num_i}"] = c_d
            combined_fields[f"Comparable Rental #{r_num_i}"] = c_d
            combined_fields[f"Comparable Rent Schedule Comp #{r_num_i}"] = c_d

    if comparable_rent_schedule:
        combined_fields["Comparable Rent Schedule"] = comparable_rent_schedule
        combined_fields["COMPARABLE_RENT_SCHEDULE"] = comparable_rent_schedule
        combined_fields["RENT_SCHEDULE_GRID"] = comparable_rent_schedule
        combined_fields["Comparable Rental Data"] = comparable_rent_schedule
        combined_fields["COMPARABLE_RENTAL_DATA"] = comparable_rent_schedule
        combined_fields["Rental Grid"] = comparable_rent_schedule
        combined_fields["RENTAL_GRID"] = comparable_rent_schedule

    if single_family_rent_schedule:
        combined_fields["Single Family Rent Schedule"] = single_family_rent_schedule
        combined_fields["SINGLE_FAMILY_RENT_SCHEDULE"] = single_family_rent_schedule
        combined_fields["Subject Rent Schedule"] = single_family_rent_schedule
        combined_fields["SUBJECT_RENT_SCHEDULE"] = single_family_rent_schedule

    combined_fields["Subject"] = subject_data
    combined_fields["SUBJECT"] = subject_data
    combined_fields["Summary"] = summary_data
    combined_fields["SUMMARY"] = summary_data
    combined_fields["Site"] = site_data
    combined_fields["SITE"] = site_data
    combined_fields["Improvements"] = improvements_data
    combined_fields["IMPROVEMENTS"] = improvements_data
    combined_fields["Dwelling Exterior"] = improvements_data
    combined_fields["Neighborhood"] = neighborhood_data
    combined_fields["NEIGHBORHOOD"] = neighborhood_data
    combined_fields["Contract"] = assignment_data
    combined_fields["CONTRACT"] = assignment_data
    combined_fields["Assignment"] = assignment_data
    combined_fields["ASSIGNMENT"] = assignment_data
    combined_fields["Contact Information"] = contact_data
    combined_fields["CONTACT"] = contact_data
    combined_fields["CONTACT_INFORMATION"] = contact_data
    combined_fields["Certification"] = reconciliation_data
    combined_fields["CERTIFICATION"] = reconciliation_data
    combined_fields["Sales Grid"] = clean_sales_grid
    combined_fields["SALES_GRID"] = sales_grid_data
    combined_fields["Reconciliation"] = reconciliation_data
    combined_fields["RECONCILIATION"] = reconciliation_data
    combined_fields["PRIOR_SALE_HISTORY"] = prior_sale_history_data
    combined_fields["Prior Sale History"] = prior_sale_history_data
    combined_fields["PROJECT_INFO"] = project_info_data
    combined_fields["Unit #"] = s_unit_id
    combined_fields["Unit Number"] = s_unit_id
    combined_fields["Unit"] = s_unit_id
    combined_fields["Property Address"] = s_line
    combined_fields["City"] = s_city
    combined_fields["State"] = s_state
    combined_fields["Zip Code"] = s_zip
    combined_fields["Project Information"] = project_info_data
    combined_fields["PROJECT_SITE"] = site_data
    combined_fields["Project Site"] = site_data
    combined_fields["Topography"] = topography_val
    combined_fields["Size"] = site_size
    combined_fields["Density"] = density_val
    combined_fields["TOPOGRAPHY"] = topography_val
    combined_fields["SIZE"] = site_size
    combined_fields["DENSITY"] = density_val

    combined_fields["Vehicle Storage"] = storage_type
    combined_fields["Number of Parking Spaces"] = storage_spaces
    combined_fields["Detail"] = storage_detail
    combined_fields["Overall Quality and Condition"] = {
        "Overall Quality": overall_qual,
        "Overall Condition": overall_cond,
        "Reconciliation of Overall Quality and Condition": qual_cond_reconcile
    }
    combined_fields["Indicated Value by Sales Comparison Approach"] = sales_ind_val
    combined_fields["Indicated Value by Sales Comparison Approach Indicated"] = sales_ind_val
    combined_fields["Sales Comparison Approach Indicated Value"] = sales_ind_val
    combined_fields["Reconciliation of Sales Comparison Approach"] = reconciliation_data.get("Reconciliation of Sales Comparison Approach", "")

    unit_tot_rooms = 0
    try:
        _non_habitable_re = re.compile(
            r'bath|toilet|powder|lavatory|laundry|utility|mechanical|garage|carport|'
            r'hall|foyer|entry|closet|pantry|storage|mudroom|basement|attic|porch|patio|deck|balcony',
            re.I
        )
        _rooms_elems = subj.findall(".//{*}ROOM") if subj is not None else []
        if _rooms_elems:
            _above_fin_lvls = set()
            for _lvl in (subj.findall(".//{*}LEVEL") if subj is not None else []):
                _lt = _get_t(_lvl, ".//{*}LevelType")
                _gt = _get_t(_lvl, ".//{*}GradeLevelType")
                _fm = _get_t(_lvl, ".//{*}LevelFinishedAreaMeasure")
                if _lt and "BelowGrade" not in _gt and _fm and _fm != "0":
                    _above_fin_lvls.add(_lt)
            for _rm in _rooms_elems:
                _r_lvl = _get_t(_rm, ".//{*}LevelType")
                if _above_fin_lvls:
                    if _r_lvl not in _above_fin_lvls:
                        continue
                elif "BelowGrade" in _r_lvl:
                    continue
                _rt = _get_t(_rm, ".//{*}RoomType")
                _ro = _get_t(_rm, ".//{*}RoomTypeOtherDescription")
                _rn = _ro if (_rt == "Other" and _ro) else _rt
                if _rn and not _non_habitable_re.search(_rn):
                    unit_tot_rooms += 1
        elif bedrooms_cnt:
            # Fallback only when no ROOM elements exist; exclude bathrooms per ANSI/Fannie Mae
            unit_tot_rooms = int(bedrooms_cnt or 0) + 2
    except Exception:
        unit_tot_rooms = 0
    unit_rooms_str = str(unit_tot_rooms) if unit_tot_rooms > 0 else ""
    unit_baths_display = f"{full_baths_cnt}.{half_baths_cnt or '0'}" if (full_baths_cnt or half_baths_cnt) else ""
    unit_desc_finished_summary = (
        f"{unit_rooms_str} Rooms, {bedrooms_cnt} Bedrooms, {unit_baths_display} Bath(s)"
        if (unit_rooms_str and bedrooms_cnt and unit_baths_display)
        else ""
    )

    unit_descriptions_data = {
        "Unit Charge$": project_info_data.get("Monthly Amount", ""),
        "per month X 12 = $": "",
        "per year": "",
        "Annual assessment charge per year per square feet of gross living area = $": "",
        "Utilities included in the unit monthly assessment [None/Heat/Air/Conditioning/Electricity/Gas/Water/Sewer/Cable/Other (describe)]": project_info_data.get("Utilities Included", ""),
        "Floor #": s_unit_id,
        "# of Levels": levels_in_unit,
        "Heating Type/Fuel": f"{heat_sys} / {heat_fuel}" if heat_sys and heat_fuel else (heat_sys or heat_fuel),
        "Central AC/Individual AC/Other (describe)": cool_sys,
        "Fireplace(s) #/Woodstove(s) #/Deck/Patio/Porch/Balcony/Other": _get_t(subj, ".//{*}AmenityType"),
        "Refrigerator/Range/Oven/Disp Microwave/Dishwasher/Washer/Dryer": _get_t(subj, ".//{*}ApplianceType"),
        "Floors": fl_type,
        "Walls": walls_ceiling_type,
        "Trim/Finish": _get_t(subj, ".//{*}TrimFinishMaterialType"),
        "Bath Wainscot": _get_t(subj, ".//{*}BathWainscotMaterialType"),
        "Doors": _get_t(subj, ".//{*}DoorMaterialType"),
        "None/Garage/Covered/Open": storage_type,
        "Assigned/Owned": _get_t(car_storage, ".//{*}CarStorageOwnershipType") if car_storage is not None else "",
        "# of Cars": storage_spaces,
        "Parking Space #": s_unit_id,
        "Finished area above grade contains:": unit_desc_finished_summary,
        "Rooms": unit_rooms_str,
        "Bedrooms": bedrooms_cnt,
        "Bath(s)": unit_baths_display,
        "Square Feet of Gross Living Area Above Grade": fin_ag,
        "Are the heating and cooling for the individual units separately metered?": _fmt_bool(_get_t(subj, ".//{*}IndividualUnitUtilitiesSeparatelyMeteredIndicator")),
        "If No, describe and comment on compatibility to other projects in the market area.": _get_t(subj, ".//{*}SeparatelyMeteredCommentDescription"),
        "Additional features (special energy efficient items, etc.)": _get_t(subj, ".//{*}EnergyEfficientFeatureDescription"),
        "Describe the condition of the property (including needed repairs, deterioration, renovations, remodeling, etc.)": _get_t(subj, ".//{*}PropertyConditionDescription"),
        "Are there any physical deficiencies or adverse conditions that affect the livability, soundness, or structural integrity of the property?": _fmt_bool(_get_t(subj, ".//{*}PhysicalDeficiencyIndicator")),
        "Are there any physical deficiencies or adverse conditions that affect the livability, soundness, or structural integrity of the property? ": _fmt_bool(_get_t(subj, ".//{*}PhysicalDeficiencyIndicator")),
        "If Yes, describe": "N/A",
        "Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?": "Yes",
        "If No, describe": "N/A"
    }

    combined_fields.update(unit_descriptions_data)
    combined_fields["Unit Descriptions"] = unit_descriptions_data
    combined_fields["UNIT_DESCRIPTIONS"] = unit_descriptions_data

    clean_section_data = {
        "Form Type": form_type,
        "Summary": summary_data,
        "SUMMARY": summary_data,
        "Subject": subject_data,
        "Contact Information": contact_data,
        "CONTACT": contact_data,
        "Contract": assignment_data,
        "Assignment": assignment_data,
        "Neighborhood": neighborhood_data,
        "Site": site_data,
        "SITE": site_data,
        "Project Site": site_data,
        "PROJECT_SITE": site_data,
        "Topography": topography_val,
        "Size": site_size,
        "Density": density_val,
        "TOPOGRAPHY": topography_val,
        "SIZE": site_size,
        "DENSITY": density_val,
        "Improvements": improvements_data,
        "Sales Grid": clean_sales_grid,
        "Reconciliation": reconciliation_data,
        "Cost Approach": {},
        "Certification": reconciliation_data,
        "Prior Sale History": prior_sale_history_data,
        "PRIOR_SALE_HISTORY": prior_sale_history_data,
        "Project Information": project_info_data,
        "PROJECT_INFO": project_info_data,
        "Unit Descriptions": unit_descriptions_data,
        "UNIT_DESCRIPTIONS": unit_descriptions_data,
    }

    if comparable_rent_schedule:
        clean_section_data["Comparable Rent Schedule"] = comparable_rent_schedule
        clean_section_data["COMPARABLE_RENT_SCHEDULE"] = comparable_rent_schedule
        clean_section_data["RENT_SCHEDULE_GRID"] = comparable_rent_schedule
        clean_section_data["Comparable Rental Data"] = comparable_rent_schedule
        clean_section_data["COMPARABLE_RENTAL_DATA"] = comparable_rent_schedule
        clean_section_data["Rental Grid"] = comparable_rent_schedule
        clean_section_data["RENTAL_GRID"] = comparable_rent_schedule

    if single_family_rent_schedule:
        clean_section_data["Single Family Rent Schedule"] = single_family_rent_schedule
        clean_section_data["SINGLE_FAMILY_RENT_SCHEDULE"] = single_family_rent_schedule
        clean_section_data["Subject Rent Schedule"] = single_family_rent_schedule
        clean_section_data["SUBJECT_RENT_SCHEDULE"] = single_family_rent_schedule


    extracted_photos: List[Dict[str, Any]] = []
    mandatory_subject_photos: Dict[str, Any] = {}
    photo_room_counts: Dict[str, Any] = {}
    if extract_images:
        try:
            extracted_photos = extract_photos_from_uad36_xml(
                xml_path_or_bytes if isinstance(xml_path_or_bytes, (str, os.PathLike)) else root,
                include_images=True,
                companion_pdf_path=companion_pdf_path
            )
        except Exception as e:
            print(f"[uad36_extractor] Photo extraction notice: {e}")

        if extracted_photos:
            mand_groups = {
                "Subject Front View": [],
                "Subject Rear View": [],
                "Subject Side View": [],
                "Subject Street Scene": []
            }
            for p in extracted_photos:
                vt = p.get("view_type")
                if vt in mand_groups:
                    mand_groups[vt].append(p)
                elif p.get("category") == "Subject property":
                    cap_l = (p.get("caption") or "").lower()
                    if "front" in cap_l and not mand_groups["Subject Front View"]:
                        p["view_type"] = "Subject Front View"
                        p["is_mandatory"] = True
                        mand_groups["Subject Front View"].append(p)
                    elif "rear" in cap_l and not mand_groups["Subject Rear View"]:
                        p["view_type"] = "Subject Rear View"
                        p["is_mandatory"] = True
                        mand_groups["Subject Rear View"].append(p)
                    elif "street" in cap_l and not mand_groups["Subject Street Scene"]:
                        p["view_type"] = "Subject Street Scene"
                        p["is_mandatory"] = True
                        mand_groups["Subject Street Scene"].append(p)
                    elif "side" in cap_l and not mand_groups["Subject Side View"]:
                        p["view_type"] = "Subject Side View"
                        p["is_mandatory"] = True
                        mand_groups["Subject Side View"].append(p)

            missing_mand = [k for k, v in mand_groups.items() if len(v) == 0]
            mandatory_subject_photos = {
                "all_mandatory_found": len(missing_mand) == 0,
                "summary": {
                    k: {
                        "found": len(v) > 0,
                        "count": len(v),
                        "original_labels": [x.get("original_label") or x.get("caption") for x in v],
                        "pages": [x.get("page") for x in v]
                    } for k, v in mand_groups.items()
                },
                "missing_views": missing_mand,
                "photos": mand_groups
            }

            _VIEW_QUAL_RE = re.compile(
                r'\(\s*(?:\d+|alt(?:ernate)?\.?|cont\.?|continued)\s*\)'
                r'|\b(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+(?:view|angle|photo|shot)\b'
                r'|\b\d+(?:st|nd|rd|th)\s+(?:view|angle|photo|shot)\b'
                r'|\b(?:view|angle)\s*#?\s*(?:\d+|[a-z])\b'
                r'|\b(?:additional|another|secondary|extra|other|reverse|opposite)\s+(?:view|angle|photo|shot)\b'
                r'|\balt(?:ernate)?\.?(?:\s+(?:view|angle|photo|shot))?\b',
                re.I
            )

            def _strip_view_qualifier(text):
                has_q = bool(_VIEW_QUAL_RE.search(text))
                if not has_q:
                    return text, False
                cleaned = _VIEW_QUAL_RE.sub(' ', text)
                cleaned = re.sub(r'\(\s*\)', ' ', cleaned)
                cleaned = re.sub(r'\s*[-–—:,]+\s*(?=[-–—:,]|$)', ' ', cleaned)
                cleaned = re.sub(r'^\s*[-–—:,]+\s*', '', cleaned)
                cleaned = re.sub(r'\s+', ' ', cleaned).strip()
                return (cleaned or text), True

            classified_photos = []
            for p in extracted_photos:
                cat = (p.get("category") or "").strip().lower()
                if any(k in cat for k in ["comparable", "rental", "map", "sketch"]):
                    continue
                cap = (p.get("caption") or p.get("title") or "").strip()
                if not cap:
                    continue
                norm_cap = re.sub(r'\s*\([a-zA-Z0-9]+\)$', '', cap).strip().lower()
                base_key, has_view_qual = _strip_view_qualifier(norm_cap)
                classified_photos.append((norm_cap, base_key, has_view_qual))

            bed_count = 0
            half_bath_count = 0
            full_bath_count = 0
            living_count = 0
            kitchen_count = 0
            dining_count = 0
            seen_bed_keys = set()
            seen_half_bath_keys = set()
            seen_full_bath_keys = set()
            seen_living_keys = set()
            seen_kitchen_keys = set()
            seen_dining_keys = set()
            distinct_other = set()

            for pass_with_qual in (False, True):
                for norm_cap, base_key, has_view_qual in classified_photos:
                    if has_view_qual != pass_with_qual:
                        continue
                    if re.search(r'\b(?:bedroom|bdrm|bdr\b|bed\b|mbr\b|br\b|br\s*#?\s*\d+|master\s*bed|primary\s*bed|guest\s*bed)\b', norm_cap):
                        if pass_with_qual and base_key in seen_bed_keys:
                            continue
                        seen_bed_keys.add(base_key)
                        bed_count += 1
                    elif re.search(r'(?:^|[\s\b])(?:half[\s-]*(?:bath(?:room)?|bth|ba)|1\/2[\s-]*(?:bath(?:room)?|bth|ba)|0?\.5[\s-]*(?:bath(?:room)?|bth|ba)|(?:bath(?:room)?|bth|ba)\s*(?:\(\s*)?(?:half|1\/2|0?\.5)(?:\s*\))?|powder(?:\s*room)?|lav(?:atory)?|wc|hb\b)\b', norm_cap):
                        if pass_with_qual and base_key in seen_half_bath_keys:
                            continue
                        seen_half_bath_keys.add(base_key)
                        half_bath_count += 1
                    elif re.search(r'\b(?:full\s*bath|full\s*ba|master\s*bath|primary\s*bath|guest\s*bath|hall\s*bath|bath\s*#?\s*\d|bathroom|bath\b|bth\b|ba\b|ba\s*#?\s*\d+|3\/4\s*(?:bath|ba))\b', norm_cap):
                        if pass_with_qual and base_key in seen_full_bath_keys:
                            continue
                        seen_full_bath_keys.add(base_key)
                        full_bath_count += 1
                    elif re.search(r'\b(?:living|lr\b|lr\s*#?\s*\d+|liv(?:\s*rm)?|fam(?:\s*rm)?|family\s*room|fr\b|great\s*room|gr\b|sitting\s*room)\b', norm_cap):
                        if pass_with_qual and base_key in seen_living_keys:
                            continue
                        seen_living_keys.add(base_key)
                        living_count += 1
                    elif re.search(r'\b(?:kitchen|kitchenette|kitch|kit\b|kit\s*#?\s*\d+|kt\b|pantry)\b', norm_cap):
                        if pass_with_qual and base_key in seen_kitchen_keys:
                            continue
                        seen_kitchen_keys.add(base_key)
                        kitchen_count += 1
                    elif re.search(r'\b(?:dining|dinette|breakfast(?:\s*(?:room|rm|nook|area))?|brkfst|brkfast|din\b|nook)\b', norm_cap) or (not re.match(r'^\s*\d{1,6}\s+', norm_cap) and re.search(r'\bdr(?:\s*#?\s*\d+)?\b', norm_cap)):
                        if pass_with_qual and base_key in seen_dining_keys:
                            continue
                        seen_dining_keys.add(base_key)
                        dining_count += 1
                    else:
                        distinct_other.add(base_key)

            total_rooms = bed_count + full_bath_count + half_bath_count + living_count + kitchen_count + dining_count
            photo_room_counts = {
                "bedroom_count": bed_count,
                "full_bath_count": full_bath_count,
                "half_bath_count": half_bath_count,
                "living_count": living_count,
                "kitchen_count": kitchen_count,
                "dining_count": dining_count,
                "other_count": len(distinct_other),
                "total_room_count": total_rooms,
                "bedroom_display": str(bed_count) if bed_count else "—",
                "bathroom_display": f"{full_bath_count}.{half_bath_count}" if (full_bath_count or half_bath_count) else "—",
                "total_room_display": str(total_rooms) if total_rooms > 0 else "—",
            }

            for p in extracted_photos:
                cap_l = (p.get("caption") or "").lower()
                if ("water heater" in cap_l or "waterheater" in cap_l or "hwh" in cap_l) and not subject_data.get("Water heater double-strapped comment"):
                    wh_comm = f"Photo verified: {p.get('caption')}"
                    subject_data["Water heater double-strapped comment"] = wh_comm
                    subject_data["Water Heater Double-Strapped Comment"] = wh_comm
                    improvements_data["Water heater double-strapped comment"] = wh_comm
                if ("smoke" in cap_l or "co detector" in cap_l or "carbon monoxide" in cap_l) and not subject_data.get("Smoke detector comment"):
                    smk_comm = f"Photo verified: {p.get('caption')}"
                    subject_data["Smoke detector comment"] = smk_comm
                    improvements_data["Smoke detector comment"] = smk_comm

    meas_std = ""
    for el in root.iter():
        if _local_tag(el) == "MeasurementStandardPublisherType" and el.text:
            meas_std = el.text.strip()
            break
    if meas_std:
        ansi_val = "ANSI (American National Standards Institute)" if "american" in meas_std.lower() or "ansi" in meas_std.lower() else meas_std
        combined_fields["ANSI"] = ansi_val
        subject_data["ANSI"] = ansi_val
        improvements_data["ANSI"] = ansi_val

    exp_low = ""
    exp_high = ""
    exp_type = ""
    for el in root.iter():
        t_el = _local_tag(el)
        if t_el == "MarketingOrExposureLowRangeDaysCount" and el.text:
            exp_low = el.text.strip()
        elif t_el == "MarketingOrExposureHighRangeDaysCount" and el.text:
            exp_high = el.text.strip()
        elif t_el == "MarketingOrExposureTimeType" and el.text:
            exp_type = el.text.strip()
    if exp_low or exp_high:
        range_str = f"{exp_low}-{exp_high} days" if (exp_low and exp_high) else f"{exp_low or exp_high} days"
        exp_val = f"Reasonable Exposure Time: {range_str}"
        combined_fields["Exposure Comment"] = exp_val
        combined_fields["Exposure comment"] = exp_val
        subject_data["Exposure Comment"] = exp_val
        reconciliation_data["Reasonable Exposure Time"] = range_str

    prior_ind = ""
    for el in root.iter():
        if _local_tag(el) == "AppraiserPriorServicesPerformedIndicator" and el.text:
            prior_ind = el.text.strip().lower()
            break
    if prior_ind in ("false", "no", "0"):
        prior_val = "I have not performed any services regarding the subject property within the three years preceding this assignment."
    elif prior_ind in ("true", "yes", "1"):
        prior_val = "I have performed services regarding the subject property within the three years preceding this assignment."
    else:
        prior_val = ""
    if prior_val:
        combined_fields["Prior Service Comment"] = prior_val
        combined_fields["Prior service comment"] = prior_val
        subject_data["Prior Service Comment"] = prior_val
        reconciliation_data["Prior Service Comment"] = prior_val

    eo_photo = next(
        (
            p for p in (extracted_photos or [])
            if (p.get("category") or "").lower() == "e&o insurance"
            or any(k in (p.get("caption") or p.get("label") or "").lower() for k in ["e&o", "e & o", "errors & omissions", "errors and omissions", "insurance certificate"])
        ),
        None,
    )
    has_eo_detected = bool(eo_photo)
    eo_page = eo_photo.get("page", "") if eo_photo else ""

    inv_photo = next(
        (
            p for p in (extracted_photos or [])
            if (p.get("category") or "").lower() == "invoice"
            or "invoice" in (p.get("caption") or p.get("label") or "").lower()
        ),
        None,
    )
    has_inv_detected = bool(inv_photo)

    if not has_eo_detected or not has_inv_detected:
        for el in root.iter():
            t_txt = (el.text or "").strip().lower()
            if not has_eo_detected and any(k in t_txt for k in ["e&o", "e & o", "errors & omissions", "errors and omissions", "errorsandomissions", "insurance"]):
                if _local_tag(el) in ("ExhibitDescription", "SupplementalInformationExhibitType", "DocumentType", "DocumentTitle", "ImageCaptionDescription", "AttachmentType"):
                    has_eo_detected = True
            if not has_inv_detected and "invoice" in t_txt:
                if _local_tag(el) in ("ExhibitDescription", "SupplementalInformationExhibitType", "DocumentType", "DocumentTitle", "ImageCaptionDescription", "AttachmentType"):
                    has_inv_detected = True

    if (not has_eo_detected or not has_inv_detected) and companion_pdf_path and os.path.exists(companion_pdf_path):
        try:
            import fitz as _fitz_eo
            _eo_doc = _fitz_eo.open(companion_pdf_path)
            for _p_i, _p_obj in enumerate(_eo_doc):
                _ptxt = (_p_obj.get_text() or "").upper()
                if not has_eo_detected and any(k in _ptxt for k in ["E&O", "E & O", "E AND O", "ERRORS & OMISSIONS", "ERRORS AND OMISSIONS", "PROFESSIONAL LIABILITY"]):
                    has_eo_detected = True
                    eo_page = eo_page or (_p_i + 1)
                if not has_inv_detected and any(k in _ptxt for k in ["APPRAISAL INVOICE", "FEE INVOICE", "INVOICE #", "INVOICE NUMBER", "AMOUNT DUE", "TOTAL FEE"]):
                    has_inv_detected = True
            if not has_eo_detected:
                try:
                    from .eo_extractor import extract_eo_insurance_from_doc as _extract_eo_doc
                except ImportError:
                    from eo_extractor import extract_eo_insurance_from_doc as _extract_eo_doc
                _eo_fallback = _extract_eo_doc(_eo_doc, use_ocr=True, appraiser_hint=appr_name)
                if isinstance(_eo_fallback, dict) and (_eo_fallback.get("has_eo") or _eo_fallback.get("E&O") == "Present"):
                    has_eo_detected = True
                    eo_page = eo_page or _eo_fallback.get("E&O Page")
                    _eo_clean = {k: v for k, v in _eo_fallback.items() if k != "raw_text"}
                    combined_fields["EO"] = _eo_clean
                    combined_fields["eo_data"] = _eo_clean
                    clean_section_data["EO"] = _eo_clean
                    clean_section_data["eo_data"] = _eo_clean
                    for _ek in ("E&O Insurance", "Policy Period From", "Policy Period To", "E&O Insured", "E&O Carrier", "E&O Limit", "E&O Deductible"):
                        if _eo_clean.get(_ek):
                            combined_fields[_ek] = _eo_clean[_ek]
                            reconciliation_data[_ek] = _eo_clean[_ek]
            _eo_doc.close()
        except Exception:
            pass

    if has_eo_detected:
        combined_fields["E&O"] = "Present"
        combined_fields["E&O Present"] = "Present"
        combined_fields["E&O Attached"] = "Yes"
        combined_fields["has_eo"] = True
        if eo_page:
            combined_fields["E&O Page"] = str(eo_page)
        reconciliation_data["E&O"] = "Present"
        reconciliation_data["E&O Present"] = "Present"
        reconciliation_data["E&O Attached"] = "Yes"
        reconciliation_data["has_eo"] = True

        if companion_pdf_path and os.path.exists(companion_pdf_path) and eo_page:
            try:
                import fitz as _fitz_eo2
                try:
                    from .eo_extractor import extract_eo_copy_data as _extract_eo_copy
                except ImportError:
                    from eo_extractor import extract_eo_copy_data as _extract_eo_copy
                _eo_doc2 = _fitz_eo2.open(companion_pdf_path)
                _eo_p_idx = int(eo_page) - 1
                if 0 <= _eo_p_idx < len(_eo_doc2):
                    _eo_res = _extract_eo_copy(_eo_doc2[_eo_p_idx], int(eo_page), use_ocr=True, appraiser_hint=appr_name)
                    if not isinstance(_eo_res, dict) or (not _eo_res.get("E&O Insurance") and not _eo_res.get("Policy Period From") and not _eo_res.get("E&O Carrier")):
                        try:
                            from .eo_extractor import extract_eo_insurance_from_doc as _extract_eo_doc2
                        except ImportError:
                            from eo_extractor import extract_eo_insurance_from_doc as _extract_eo_doc2
                        _eo_full = _extract_eo_doc2(_eo_doc2, use_ocr=True, appraiser_hint=appr_name)
                        if isinstance(_eo_full, dict) and (_eo_full.get("E&O Insurance") or _eo_full.get("Policy Period From") or _eo_full.get("E&O Carrier")):
                            _eo_res = _eo_full
                            if _eo_full.get("E&O Page"):
                                eo_page = _eo_full["E&O Page"]
                                combined_fields["E&O Page"] = str(eo_page)
                    if isinstance(_eo_res, dict):
                        _eo_clean = {k: v for k, v in _eo_res.items() if k != "raw_text"}
                        combined_fields["EO"] = _eo_clean
                        combined_fields["eo_data"] = _eo_clean
                        clean_section_data["EO"] = _eo_clean
                        clean_section_data["eo_data"] = _eo_clean
                        for _ek in ("E&O Insurance", "Policy Period From", "Policy Period To", "E&O Insured", "E&O Carrier", "E&O Limit", "E&O Deductible"):
                            if _eo_clean.get(_ek):
                                combined_fields[_ek] = _eo_clean[_ek]
                                reconciliation_data[_ek] = _eo_clean[_ek]
                        if eo_photo is not None:
                            eo_photo["eo_data"] = _eo_clean
                _eo_doc2.close()
            except Exception:
                pass
    else:
        combined_fields.setdefault("E&O", "Absent")
        combined_fields.setdefault("E&O Present", "Absent")
        combined_fields.setdefault("E&O Attached", "No")
        reconciliation_data.setdefault("E&O", "Absent")
        reconciliation_data.setdefault("E&O Present", "Absent")
        reconciliation_data.setdefault("E&O Attached", "No")

    if has_inv_detected:
        combined_fields["Invoice Attached"] = "Yes"
        combined_fields["Invoice Present"] = "Present"
        reconciliation_data["Invoice Attached"] = "Yes"
        reconciliation_data["Invoice Present"] = "Present"
        subject_data["Invoice Attached"] = "Yes"
    else:
        combined_fields.setdefault("Invoice Attached", "No")
        combined_fields.setdefault("Invoice Present", "Absent")
        reconciliation_data.setdefault("Invoice Attached", "No")
        reconciliation_data.setdefault("Invoice Present", "Absent")

    combined_fields["EXTRACTED_PHOTOS"] = extracted_photos
    combined_fields["extracted_photos"] = extracted_photos
    combined_fields["MANDATORY_SUBJECT_PHOTOS"] = mandatory_subject_photos
    combined_fields["mandatory_subject_photos"] = mandatory_subject_photos
    combined_fields["PHOTO_ROOM_COUNTS"] = photo_room_counts
    combined_fields["photo_room_counts"] = photo_room_counts

    clean_section_data["EXTRACTED_PHOTOS"] = extracted_photos
    clean_section_data["extracted_photos"] = extracted_photos
    clean_section_data["MANDATORY_SUBJECT_PHOTOS"] = mandatory_subject_photos
    clean_section_data["PHOTO_ROOM_COUNTS"] = photo_room_counts


    file_path_str = str(xml_path_or_bytes) if isinstance(xml_path_or_bytes, (str, os.PathLike)) else ""
    map_exhibits_analysis = build_map_exhibits_analysis_from_uad36(
        clean_section_data,
        combined_fields,
        extracted_photos,
        file_path=file_path_str
    )
    combined_fields["MAP_EXHIBITS_ANALYSIS"] = map_exhibits_analysis
    combined_fields["map_exhibits_analysis"] = map_exhibits_analysis
    clean_section_data["MAP_EXHIBITS_ANALYSIS"] = map_exhibits_analysis
    clean_section_data["map_exhibits_analysis"] = map_exhibits_analysis

    return {
        "status": "success",
        "form_type": form_type,
        "fields": combined_fields,
        "clean_data": clean_section_data,
        "comparable_rent_schedule": comparable_rent_schedule,
        "Comparable Rent Schedule": comparable_rent_schedule,
        "comparable_rental_data": comparable_rent_schedule,
        "Comparable Rental Data": comparable_rent_schedule,
        "rental_grid": comparable_rent_schedule,
        "Rental Grid": comparable_rent_schedule,
        "single_family_rent_schedule": single_family_rent_schedule,
        "Single Family Rent Schedule": single_family_rent_schedule,
        "extracted_photos": extracted_photos,
        "EXTRACTED_PHOTOS": extracted_photos,
        "mandatory_subject_photos": mandatory_subject_photos,
        "MANDATORY_SUBJECT_PHOTOS": mandatory_subject_photos,
        "photo_room_counts": photo_room_counts,
        "PHOTO_ROOM_COUNTS": photo_room_counts,
        "map_exhibits_analysis": map_exhibits_analysis,
        "MAP_EXHIBITS_ANALYSIS": map_exhibits_analysis,
    }


def build_map_exhibits_analysis_from_uad36(
    clean_section_data: Dict[str, Any],
    combined_fields: Dict[str, Any],
    extracted_photos: List[Dict[str, Any]],
    file_path: str = "",
    exhibit_type: Optional[str] = None
) -> Dict[str, Any]:
    """
    Builds structured MAP_EXHIBITS_ANALYSIS for UAD 3.6 (Appraisal Version #1) reports:
    - Location Map & Comparables (Subject in red, Comps 1..N in blue with proximity & prices)
    - Aerial Map
    - Building Sketch / Floor Plan (GLA, Level sqft breakdown, room labels & summary)
    - Rentals / Other Maps
    - Comparable Photos Addenda
    """
    ex_type = (exhibit_type or "").lower().strip()
    file_name = os.path.basename(file_path) if file_path else "appraisal_report.xml"

    process_location = ex_type in ["", "all", "location", "location_map", "location_maps", "comps_map", "location_and_comps"]
    process_aerial = ex_type in ["", "all", "aerial", "aerial_map", "aerial_maps", "satellite"]
    process_sketches = ex_type in ["", "all", "sketch", "sketches", "building_sketch", "floor_plan", "building_sketch_floor_plan"]
    process_rentals = ex_type in ["", "all", "rental", "rentals", "rental_map", "rentals_map", "other_maps", "rentals_other_maps", "plat", "flood"]

    subj_clean = clean_section_data.get("Subject", {}) or combined_fields.get("Subject", {}) or {}
    st = subj_clean.get("Street Address") or subj_clean.get("Physical Address") or subj_clean.get("Property Address") or subj_clean.get("Address") or ""
    ci = subj_clean.get("City") or ""
    sa = subj_clean.get("State") or ""
    zp = subj_clean.get("Zip Code") or subj_clean.get("Zip") or ""
    fa = subj_clean.get("Physical Address") or subj_clean.get("Property Address") or subj_clean.get("Full Address") or f"{st}, {ci}, {sa} {zp}".strip(", ")

    clean_st = st
    if "," in clean_st and not ci:
        parts = [p.strip() for p in clean_st.split(",")]
        clean_st = parts[0]
        if len(parts) > 1 and not ci: ci = parts[1]
        if len(parts) > 2 and not sa:
            m_state_zip = re.search(r'([A-Za-z]{2})\s*(\d{5}(?:-\d{4})?)?', parts[2])
            if m_state_zip:
                sa = m_state_zip.group(1)
                zp = m_state_zip.group(2) or zp
    elif "," in clean_st and ci:
        clean_st = clean_st.split(",")[0].strip()

    subject_record = {
        "street": clean_st,
        "city": ci,
        "state": sa,
        "zipcode": zp,
        "address": fa or f"{clean_st}, {ci}, {sa} {zp}".strip(", ")
    }

    sales_grid = clean_section_data.get("Sales Grid", {}) or combined_fields.get("Sales Grid", {}) or {}
    sales_comps: List[Dict[str, Any]] = []

    comp_keys = [k for k in sales_grid.keys() if k != "Subject" and isinstance(sales_grid[k], dict) and re.search(r'\b(?:comp|comparable)\b', k, re.I)]
    seen_comp_nums = set()
    for ck in comp_keys:
        m = re.search(r'(\d+)', ck)
        cnum = int(m.group(1)) if m else len(sales_comps) + 1
        if cnum in seen_comp_nums:
            continue
        seen_comp_nums.add(cnum)
        cd = sales_grid[ck]
        c_addr = cd.get("Property Address") or cd.get("Address") or cd.get("Comparable Property Address") or ""
        m_c_st = re.match(r'^([^,]+)', c_addr)
        c_st = m_c_st.group(1).strip() if m_c_st else c_addr

        c_ci = cd.get("City") or ""
        c_sa = cd.get("State") or ""
        c_zp = cd.get("Zip Code") or cd.get("PostalCode") or ""
        if not c_ci and "," in c_addr:
            c_parts = [p.strip() for p in c_addr.split(",")]
            if len(c_parts) > 1 and not c_ci:
                c_ci = c_parts[1]
            if len(c_parts) > 2 and not c_sa:
                m_sz = re.search(r'([A-Za-z]{2})\s*(\d{5}(?:-\d{4})?)?', c_parts[2])
                if m_sz:
                    c_sa = m_sz.group(1)
                    c_zp = m_sz.group(2) or c_zp

        sales_comps.append({
            "comp_num": cnum,
            "street": c_st,
            "city": c_ci or ci,
            "state": c_sa or sa,
            "zipcode": c_zp or zp,
            "address": c_addr or f"{c_st}, {c_ci or ci}, {c_sa or sa} {c_zp or zp}".strip(", "),
            "proximity": cd.get("Proximity to Subject") or cd.get("Proximity") or "",
            "sale_price": cd.get("Sale Price") or cd.get("OwnershipTransferTransactionAmount") or "",
            "grid_data": cd
        })
    sales_comps.sort(key=lambda x: x["comp_num"])


    rental_grid = (
        clean_section_data.get("Comparable Rent Schedule") or
        clean_section_data.get("Rental Grid") or
        clean_section_data.get("Comparable Rental Data") or
        clean_section_data.get("RENT_SCHEDULE_GRID") or
        clean_section_data.get("RENTAL_GRID") or
        combined_fields.get("Comparable Rent Schedule") or
        combined_fields.get("Rental Grid") or
        combined_fields.get("Comparable Rental Data") or
        {}
    )
    rental_comps: List[Dict[str, Any]] = []
    seen_rental_nums = set()
    for rk in rental_grid.keys():
        if isinstance(rental_grid[rk], dict) and re.search(r'\b(?:rental|comp|comparable)\b', rk, re.I):
            m = re.search(r'(\d+)', rk)
            rnum = int(m.group(1)) if m else len(rental_comps) + 1
            if rnum in seen_rental_nums:
                continue
            seen_rental_nums.add(rnum)
            rd = rental_grid[rk]
            r_addr = rd.get("Address") or rd.get("Property Address") or rd.get("Street Address") or ""
            m_r_st = re.match(r'^([^,]+)', r_addr)
            r_st = rd.get("Street Address") or (m_r_st.group(1).strip() if m_r_st else r_addr)
            r_ci = rd.get("City") or subject_record.get("city", "")
            r_sa = rd.get("State") or subject_record.get("state", "")
            r_zp = rd.get("Zip Code") or rd.get("PostalCode") or subject_record.get("zipcode", "")
            rental_comps.append({
                "comp_num": rnum,
                "street": r_st,
                "city": r_ci,
                "state": r_sa,
                "zipcode": r_zp,
                "address": r_addr or f"{r_st}, {r_ci}, {r_sa} {r_zp}".strip(", "),
                "proximity": rd.get("Proximity to Subject") or rd.get("Proximity") or "",
                "monthly_rent": rd.get("Monthly Rental") or rd.get("Adjusted Monthly Rent") or rd.get("Monthly Rent") or "",
                "grid_data": rd
            })
    rental_comps.sort(key=lambda x: x["comp_num"])

    photos = extracted_photos or []

    loc_photo = next((p for p in photos if p.get("category") == "Maps & Aerials" and (
        re.search(r'\b(?:sales|location|vicinity|neighborhood)\b', p.get("label", "") or "", re.I) or
        re.search(r'\b(?:sales|location|vicinity|neighborhood)\b', p.get("caption", "") or "", re.I) or
        p.get("cat_type") == "SalesComparableMap"
    )), None)
    if not loc_photo:
        loc_photo = next((p for p in photos if p.get("category") == "Maps & Aerials" and not re.search(r'aerial|ariel|satellite|flood|plat', (p.get("label") or "") + " " + (p.get("caption") or ""), re.I)), None)

    aerial_photo = next((p for p in photos if p.get("category") == "Maps & Aerials" and (
        re.search(r'aerial|ariel|satellite', (p.get("label") or "") + " " + (p.get("caption") or ""), re.I) or
        p.get("cat_type") == "AerialMap"
    )), None)

    sketch_photo = next((p for p in photos if p.get("category") == "Building Sketch" or (
        re.search(r'sketch|floor\s*plan', (p.get("label") or "") + " " + (p.get("caption") or ""), re.I) or
        p.get("cat_type") == "SubjectPropertyImprovementSketch"
    )), None)

    other_map_photos = [p for p in photos if p.get("category") == "Maps & Aerials" and p != loc_photo and p != aerial_photo]

    comp_photos: List[Dict[str, Any]] = []
    c_photos_raw = [p for p in photos if p.get("category") in ["Comparable property", "Comparable", "Rental property"] or p.get("comp_num")]
    for cp in c_photos_raw:
        c_lbl = cp.get("label") or cp.get("caption") or ""
        m_c = re.search(r'#?(\d+)', c_lbl)
        c_num = int(m_c.group(1)) if m_c else (int(cp["comp_num"]) if cp.get("comp_num") else len(comp_photos) + 1)
        is_rental_p = cp.get("category") == "Rental property" or "rental" in (c_lbl + " " + (cp.get("category") or "")).lower()
        if is_rental_p:
            matched_g = next((rc for rc in rental_comps if rc["comp_num"] == c_num), None)
            comp_photos.append({
                "comp_num": c_num,
                "comp_number": c_num,
                "label": f"Rental Comp #{c_num}",
                "title": cp.get("title") or f"Rental Comp #{c_num}",
                "caption": cp.get("caption") or f"Rental Comp #{c_num}",
                "category": "Rental",
                "is_rental": True,
                "item_type": "Rental",
                "street": cp.get("address") or (matched_g.get("street") if matched_g else ""),
                "address": cp.get("address") or (matched_g.get("address") if matched_g else ""),
                "proximity": matched_g.get("proximity", "") if matched_g else (cp.get("proximity") or ""),
                "monthly_rent": matched_g.get("monthly_rent", "") if matched_g else "",
                "price": matched_g.get("monthly_rent", "") if matched_g else "",
                "thumbnail": cp.get("base64_preview") or cp.get("image_base64") or "",
                "base64_preview": cp.get("base64_preview") or cp.get("image_base64") or "",
                "page": cp.get("page", 1)
            })
        else:
            matched_g = next((sc for sc in sales_comps if sc["comp_num"] == c_num), None)
            comp_photos.append({
                "comp_num": c_num,
                "comp_number": c_num,
                "label": f"Comparable Sale #{c_num}",
                "title": cp.get("title") or f"Comparable Sale #{c_num}",
                "caption": cp.get("caption") or f"Comparable Sale #{c_num}",
                "category": "Comparable",
                "is_rental": False,
                "item_type": "Comparable",
                "street": cp.get("address") or (matched_g.get("street") if matched_g else ""),
                "address": cp.get("address") or (matched_g.get("address") if matched_g else ""),
                "proximity": matched_g.get("proximity", "") if matched_g else (cp.get("proximity") or ""),
                "sale_price": matched_g.get("sale_price", "") if matched_g else (cp.get("sale_price") or ""),
                "thumbnail": cp.get("base64_preview") or cp.get("image_base64") or "",
                "base64_preview": cp.get("base64_preview") or cp.get("image_base64") or "",
                "page": cp.get("page", 1)
            })

    maps_data: List[Dict[str, Any]] = []
    all_pins: List[Dict[str, Any]] = []

    loc_page = loc_photo.get("page", 1) if loc_photo else 1
    sub_pin = {
        "item_type": "Subject",
        "label": "Subject",
        "street": subject_record["street"],
        "city": subject_record["city"],
        "state": subject_record["state"],
        "zipcode": subject_record["zipcode"],
        "address": subject_record["address"],
        "proximity": "Subject",
        "map_type": "Location Map",
        "page_number": loc_page,
        "source_file": file_name,
        "status": "Verified Subject Property"
    }

    loc_b64 = loc_photo.get("base64_preview") or loc_photo.get("image_base64") if loc_photo else ""
    comp_pins: List[Dict[str, Any]] = []
    ocr_map_used = False
    if process_location and loc_b64 and isinstance(loc_b64, str) and "svg+xml" not in loc_b64.lower():
        try:
            import cv2 as _cv2
            import numpy as _np
            b64_payload = loc_b64.split(",", 1)[1] if "," in loc_b64 else loc_b64
            img_bytes = base64.b64decode(b64_payload)
            arr = _np.frombuffer(img_bytes, dtype=_np.uint8)
            img_bgr = _cv2.imdecode(arr, _cv2.IMREAD_COLOR)
            if img_bgr is not None:
                from map_extractor_cli import MapExtractor
                class _MemPix:
                    def __init__(self, im):
                        self.height, self.width, self.n = im.shape
                        self.samples = _cv2.cvtColor(im, _cv2.COLOR_BGR2RGB).tobytes()
                class _MemPage:
                    def __init__(self, im): self.im = im
                    def get_pixmap(self, dpi=150): return _MemPix(self.im)
                    def get_text(self, mode='text'): return [] if mode == 'blocks' else ''
                _mext = MapExtractor()
                detected_pins = _mext.process_map_page(_MemPage(img_bgr), loc_page, "Location Map", file_name)
                valid_detected = [
                    p for p in detected_pins
                    if p.get("item_type") == "Subject"
                    or re.search(r'\d+', p.get("label", ""))
                    or p.get("distance")
                    or p.get("price")
                ]
                if valid_detected:
                    ocr_map_used = True
                    det_sub = next((p for p in valid_detected if p.get("item_type") == "Subject"), None)
                    if det_sub:
                        sub_pin = det_sub
                    for p in valid_detected:
                        if p.get("item_type") == "Subject":
                            continue
                        if p.get("item_type") == "Rental":
                            continue
                        comp_pins.append(p)
        except Exception as _map_err:
            print(f"[uad36_extractor] Location Map OCR notice: {_map_err}")

    if not ocr_map_used:
        for sc in sales_comps:
            c_num = sc["comp_num"]
            matched_p = next((p for p in comp_photos if p["comp_num"] == c_num and p.get("item_type") != "Rental"), None)
            pin = {
                "item_type": "Comparable",
                "label": f"Comparable #{c_num}",
                "street": sc["street"],
                "city": sc["city"],
                "state": sc["state"],
                "zipcode": sc["zipcode"],
                "address": sc["address"],
                "proximity": sc["proximity"],
                "price": sc["sale_price"],
                "map_type": "Location Map",
                "page_number": loc_page,
                "source_file": file_name,
                "grid_data": sc["grid_data"],
                "photo_data": matched_p,
                "status": "Verified from UAD 3.6 Sales Grid"
            }
            comp_pins.append(pin)

    if not loc_b64:
        loc_b64 = _generate_map_svg_preview(
            title="Location Map & Comparables",
            subject_addr=subject_record["address"],
            comps=sales_comps
        )

    if process_location:
        loc_r_pins = []
        if rental_comps:
            for rc in rental_comps:
                matched_rp = next((p for p in comp_photos if p["comp_num"] == rc["comp_num"] and p.get("item_type") == "Rental"), None)
                loc_r_pins.append({
                    "item_type": "Rental",
                    "label": f"Rental #{rc['comp_num']}",
                    "street": rc["street"],
                    "city": rc.get("city") or subject_record["city"],
                    "state": rc.get("state") or subject_record["state"],
                    "zipcode": rc.get("zipcode") or subject_record["zipcode"],
                    "address": rc["address"],
                    "proximity": rc["proximity"],
                    "price": rc["monthly_rent"],
                    "map_type": "Location Map",
                    "page_number": loc_page,
                    "source_file": file_name,
                    "grid_data": rc["grid_data"],
                    "photo_data": matched_rp,
                    "status": "Verified from Rental Schedule"
                })

        loc_map_item = {
            "page_number": loc_page,
            "map_type": "Location Map",
            "subject": sub_pin,
            "comparables": comp_pins,
            "rentals": loc_r_pins,
            "comparables_only": comp_pins,
            "listings": [],
            "pins": [sub_pin, *comp_pins, *loc_r_pins],
            "has_rentals": len(loc_r_pins) > 0,
            "has_comparables": len(comp_pins) > 0,
            "image_preview": loc_b64
        }
        maps_data.append(loc_map_item)
        all_pins.extend([sub_pin, *comp_pins, *loc_r_pins])

    if process_aerial:
        aer_page = aerial_photo.get("page", 2) if aerial_photo else 2
        aer_b64 = aerial_photo.get("base64_preview") or aerial_photo.get("image_base64") if aerial_photo else ""
        if not aer_b64:
            aer_b64 = _generate_photo_svg_preview(
                title="Aerial Map Exhibit",
                category="Maps & Aerials",
                address=subject_record["address"]
            )
        aer_sub_pin = {**sub_pin, "map_type": "Aerial Map", "page_number": aer_page}
        maps_data.append({
            "page_number": aer_page,
            "map_type": "Aerial Map",
            "subject": aer_sub_pin,
            "comparables": [],
            "rentals": [],
            "comparables_only": [],
            "listings": [],
            "pins": [aer_sub_pin],
            "has_rentals": False,
            "has_comparables": False,
            "image_preview": aer_b64
        })
        all_pins.append(aer_sub_pin)

    if process_rentals:
        for omp in other_map_photos:
            om_lbl = omp.get("label") or omp.get("caption") or "Exhibits Map"
            om_page = omp.get("page", 3)
            om_b64 = omp.get("base64_preview") or omp.get("image_base64") or ""
            is_rental_map = "rental" in om_lbl.lower() or omp.get("cat_type") == "RentalComparableMap"

            r_pins = []
            if is_rental_map:
                for rc in rental_comps:
                    matched_rp = next((p for p in comp_photos if p["comp_num"] == rc["comp_num"] and p.get("item_type") == "Rental"), None)
                    r_pins.append({
                        "item_type": "Rental",
                        "label": f"Rental #{rc['comp_num']}",
                        "street": rc["street"],
                        "city": rc.get("city") or subject_record["city"],
                        "state": rc.get("state") or subject_record["state"],
                        "zipcode": rc.get("zipcode") or subject_record["zipcode"],
                        "address": rc["address"],
                        "proximity": rc["proximity"],
                        "price": rc["monthly_rent"],
                        "map_type": om_lbl,
                        "page_number": om_page,
                        "source_file": file_name,
                        "grid_data": rc["grid_data"],
                        "photo_data": matched_rp,
                        "status": "Verified on Rental Comparable Map"
                    })

            om_sub_pin = {**sub_pin, "map_type": om_lbl, "page_number": om_page}
            maps_data.append({
                "page_number": om_page,
                "map_type": om_lbl,
                "subject": om_sub_pin,
                "comparables": r_pins if is_rental_map else [],
                "rentals": r_pins,
                "comparables_only": [],
                "listings": [],
                "pins": [om_sub_pin, *r_pins],
                "has_rentals": len(r_pins) > 0,
                "has_comparables": False,
                "image_preview": om_b64
            })
            all_pins.extend([om_sub_pin, *r_pins])

        if len(rental_comps) > 0 and not any(m.get("has_rentals") and m.get("map_type") != "Location Map" for m in maps_data):
            r_pins = []
            for rc in rental_comps:
                r_pins.append({
                    "item_type": "Rental",
                    "label": f"Rental #{rc['comp_num']}",
                    "street": rc["street"],
                    "city": rc.get("city") or subject_record["city"],
                    "state": rc.get("state") or subject_record["state"],
                    "zipcode": rc.get("zipcode") or subject_record["zipcode"],
                    "address": rc["address"],
                    "proximity": rc["proximity"],
                    "price": rc["monthly_rent"],
                    "map_type": "Rental Comparables Map",
                    "page_number": 1,
                    "source_file": file_name,
                    "grid_data": rc["grid_data"],
                    "status": "Verified from Rental Schedule"
                })
            rent_sub_pin = {**sub_pin, "map_type": "Rental Comparables Map", "page_number": 1}
            maps_data.append({
                "page_number": 1,
                "map_type": "Rental Comparables Map",
                "subject": rent_sub_pin,
                "comparables": r_pins,
                "rentals": r_pins,
                "comparables_only": [],
                "listings": [],
                "pins": [rent_sub_pin, *r_pins],
                "has_rentals": True,
                "has_comparables": False,
                "image_preview": ""
            })
            all_pins.extend([rent_sub_pin, *r_pins])

    sketches_data: List[Dict[str, Any]] = []
    if process_sketches:
        imp = clean_section_data.get("Improvements", {}) or combined_fields.get("Improvements", {}) or {}
        gla_val = imp.get("Above Grade Finished Area") or imp.get("GLA / GBA") or imp.get("Square Feet of Gross Living Area Above Grade") or ""

        areas = []
        for r_idx in range(1, 10):
            lvl = imp.get(f"Level in Unit Row {r_idx}")
            if not lvl:
                break
            grd = imp.get(f"Grade Level Detail Row {r_idx}") or ""
            fin = imp.get(f"Finish Row {r_idx}") or ""
            area_str = imp.get(f"Area Row {r_idx}") or ""
            m_sf = re.search(r'([\d,]+)', area_str)
            sf_num = int(m_sf.group(1).replace(",", "")) if m_sf else 0
            areas.append({
                "label": f"{lvl} ({grd}) - {fin}".strip(" -"),
                "name": lvl,
                "sqft": sf_num,
                "factor": "1.0",
                "grade": grd,
                "finish": fin
            })

        tot_beds = 0
        try: tot_beds = int(imp.get("Total Bedrooms") or imp.get("Bedrooms") or 0)
        except Exception: pass
        tot_fbaths = 0
        try: tot_fbaths = int(imp.get("Total Bathrooms - Full") or imp.get("Bathrooms - Full") or 0)
        except Exception: pass
        tot_hbaths = 0
        try: tot_hbaths = int(imp.get("Total Bathrooms - Half") or imp.get("Bathrooms - Half") or 0)
        except Exception: pass

        rooms_by_cat = {"bedrooms": [], "bathrooms": [], "living": [], "kitchen_dining": []}
        rooms_by_lvl = {}
        all_room_labels = []

        for r_idx in range(1, 10):
            lvl = imp.get(f"Level in Unit Row {r_idx}")
            if not lvl:
                break
            r_sum = imp.get(f"Room Summary Row {r_idx}") or ""
            lvl_rooms = []
            if r_sum:
                parts = [p.strip() for p in r_sum.split(",") if p.strip()]
                for pt in parts:
                    m_cnt = re.match(r'(\d+)\s*-\s*(.*)', pt)
                    cnt = int(m_cnt.group(1)) if m_cnt else 1
                    r_name = m_cnt.group(2).strip() if m_cnt else pt
                    for ci in range(cnt):
                        label_item = f"{r_name} {ci + 1}" if cnt > 1 else r_name
                        lvl_rooms.append(label_item)
                        all_room_labels.append(label_item)
                        r_lower = r_name.lower()
                        if "bed" in r_lower: rooms_by_cat["bedrooms"].append(label_item)
                        elif "bath" in r_lower: rooms_by_cat["bathrooms"].append(label_item)
                        elif any(w in r_lower for w in ["living", "family", "great", "rec"]): rooms_by_cat["living"].append(label_item)
                        elif any(w in r_lower for w in ["kitchen", "dining", "nook"]): rooms_by_cat["kitchen_dining"].append(label_item)
            rooms_by_lvl[lvl] = lvl_rooms

        living_count = len(rooms_by_cat["living"]) or 1
        has_kitch = len(rooms_by_cat["kitchen_dining"]) > 0 or any("kitchen" in l.lower() for l in all_room_labels)
        has_din = any("dining" in l.lower() for l in all_room_labels)
        total_rooms_calc = tot_beds + tot_fbaths + tot_hbaths + living_count + (1 if has_kitch else 0) + (1 if has_din else 0)

        sketch_page = sketch_photo.get("page", 1) if sketch_photo else 1
        sketch_b64 = sketch_photo.get("base64_preview") or sketch_photo.get("image_base64") if sketch_photo else ""
        if sketch_b64 and isinstance(sketch_b64, str) and "svg+xml" not in sketch_b64.lower():
            try:
                import cv2 as _cv2
                import numpy as _np
                b64_payload = sketch_b64.split(",", 1)[1] if "," in sketch_b64 else sketch_b64
                sk_bytes = base64.b64decode(b64_payload)
                sk_arr = _np.frombuffer(sk_bytes, dtype=_np.uint8)
                sk_img = _cv2.imdecode(sk_arr, _cv2.IMREAD_COLOR)
                if sk_img is not None:
                    from map_extractor_cli import MapExtractor
                    _sk_ext = MapExtractor()
                    sk_ocr = _sk_ext.run_ocr(sk_img)
                    sk_tokens = [t.strip() for t, _ in sk_ocr if t and t.strip()]
                    for idx_t, tok in enumerate(sk_tokens):
                        if re.search(r'\b(?:garage|carport)\b', tok, re.I):
                            lbl_name = "Carport" if re.search(r'\bcarport\b', tok, re.I) else "Garage"
                            rooms_by_cat.setdefault("garage_parking", [])
                            if lbl_name not in rooms_by_cat["garage_parking"]:
                                rooms_by_cat["garage_parking"].append(lbl_name)
                            if lbl_name not in all_room_labels:
                                all_room_labels.append(lbl_name)
                            sf_val = 0
                            m_inline = re.search(r'(\d+(?:\.\d+)?)\s*(?:sq\s*ft|sqft|sf)\b', tok, re.I)
                            if m_inline:
                                sf_val = int(round(float(m_inline.group(1))))
                            elif idx_t + 1 < len(sk_tokens):
                                m_next = re.search(r'^(\d+(?:\.\d+)?)\s*(?:sq\s*ft|sqft|sf)\b', sk_tokens[idx_t + 1], re.I)
                                if m_next:
                                    sf_val = int(round(float(m_next.group(1))))
                            if not any(re.search(r'\b(?:garage|carport)\b', str(a.get("name", "")), re.I) for a in areas):
                                areas.append({
                                    "label": f"{lbl_name} ({sf_val} sqft)" if sf_val > 0 else lbl_name,
                                    "name": lbl_name,
                                    "sqft": sf_val,
                                    "is_non_living": True,
                                })
            except Exception as _sk_err:
                print(f"[uad36_extractor] Sketch OCR notice: {_sk_err}")

        if not sketch_b64:
            sketch_b64 = _generate_sketch_svg_preview(
                title="Building Sketch & Floor Plan",
                gla=gla_val,
                areas=areas,
                room_labels=all_room_labels
            )

        sketches_data.append({
            "sketch_type": (sketch_photo.get("label") or "Building Sketch") if sketch_photo else "Building Sketch",
            "page_number": sketch_page,
            "gla": gla_val,
            "areas": areas,
            "room_labels": all_room_labels,
            "room_summary": {
                "bedroom_count": tot_beds or len(rooms_by_cat["bedrooms"]),
                "living_rooms_count": living_count,
                "has_kitchen": has_kitch,
                "has_dining": has_din,
                "total_rooms": total_rooms_calc or len(all_room_labels)
            },
            "rooms_by_category": rooms_by_cat,
            "rooms_by_level": rooms_by_lvl,
            "dimensions": [],
            "image_preview": sketch_b64
        })

    return {
        "status": "success",
        "file_name": file_name,
        "exhibit_type": ex_type or "all",
        "total_maps": len(maps_data),
        "total_sketches": len(sketches_data),
        "total_comparable_photos": len(comp_photos),
        "maps": maps_data,
        "sketches": sketches_data,
        "comparable_photos": comp_photos,
        "all_pins": all_pins,
        "reference_records": {
            "subject": subject_record,
            "sales_comps": sales_comps,
            "rental_comps": rental_comps
        }
    }
