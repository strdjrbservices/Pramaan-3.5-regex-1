"""
Dedicated UAD 3.6 / Appraisal Version #1 Photo & Exhibit Extraction Engine.

Handles:
1. Direct disk `Images/` folder resolution (from MISMO 3.6 XML <ImageFileLocationIdentifier>).
2. ZIP package resolution (when XML + Images/ + PDF are bundled in a .zip).
3. Embedded base64 PDF streams inside XML (<DOCUMENT>, <EMBEDDED_FILE>, <ObjectData>).
4. Smart companion PDF discovery (explicit path, ObjectURL stem, XML stem, AppraiserFileIdentifier, subject street).
5. High-accuracy UAD 3.6 PDF photo & exhibit extraction (without clipping captions or mislabeling multi-photo pages).
6. Multi-signal matching between XML <IMAGE> metadata and extracted PDF photos/exhibits.
7. Crisp SVG fallback when only XML metadata is available (no binary image / no companion PDF).
"""

import base64
import html
import os
import re
import zipfile
import xml.etree.ElementTree as ET
from typing import Any, Dict, List, Optional, Tuple

try:
    import pymupdf as fitz
except ImportError:
    try:
        import fitz  # type: ignore
    except ImportError:
        fitz = None


def _local_tag(el: Optional[ET.Element]) -> str:
    if el is None:
        return ""
    return el.tag.split("}")[-1]


def _get_val(elem: Optional[ET.Element], tag_name: str) -> str:
    if elem is None:
        return ""
    target_name = tag_name.split(":")[-1].split("}")[-1]
    for sub in elem.iter():
        if _local_tag(sub) == target_name and sub.text:
            return sub.text.strip()
    return ""


def _normalize_txt(t: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (t or "").lower())


def _generate_photo_svg_preview(title: str, category: str, address: str = "", room_type: str = "") -> str:
    """Generates a vector SVG preview card when no binary image is available."""
    cat_lower = (category or "").lower()
    if "sketch" in cat_lower or "floor" in cat_lower:
        bg1, bg2, accent, icon_char, badge_text = "#0f172a", "#1e293b", "#f97316", "SKETCH", "Building Sketch"
    elif "map" in cat_lower or "aerial" in cat_lower:
        bg1, bg2, accent, icon_char, badge_text = "#064e3b", "#065f46", "#10b981", "MAP", "Maps & Aerials"
    elif "comparable" in cat_lower:
        bg1, bg2, accent, icon_char, badge_text = "#1e1b4b", "#312e81", "#8b5cf6", "COMP", "Comparable Property"
    elif "rental" in cat_lower:
        bg1, bg2, accent, icon_char, badge_text = "#3b0764", "#581c87", "#d946ef", "RENT", "Rental Property"
    elif "interior" in cat_lower:
        bg1, bg2, accent, icon_char, badge_text = "#083344", "#164e63", "#06b6d4", "INT", "Subject Interior"
    else:
        bg1, bg2, accent, icon_char, badge_text = "#0f172a", "#172554", "#3b82f6", "PROP", "Subject Property"

    safe_title = html.escape((title or "Property Exhibit")[:42])
    safe_addr = html.escape((address or "UAD 3.6 Appraisal Exhibit")[:48])
    safe_badge = html.escape(badge_text)

    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">'
        f'<defs>'
        f'<linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">'
        f'<stop offset="0%" stop-color="{bg1}"/><stop offset="100%" stop-color="{bg2}"/>'
        f'</linearGradient>'
        f'<pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">'
        f'<path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>'
        f'</pattern>'
        f'</defs>'
        f'<rect width="640" height="480" fill="url(#bg)"/>'
        f'<rect width="640" height="480" fill="url(#grid)"/>'
        f'<rect x="24" y="24" width="592" height="432" rx="16" fill="none" stroke="{accent}" stroke-opacity="0.35" stroke-width="2"/>'
        f'<rect x="255" y="135" width="130" height="34" rx="17" fill="{accent}" fill-opacity="0.2" stroke="{accent}" stroke-width="1.5"/>'
        f'<text x="320" y="157" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700" fill="{accent}" text-anchor="middle">{icon_char}</text>'
        f'<rect x="220" y="190" width="200" height="32" rx="16" fill="{accent}" fill-opacity="0.18" stroke="{accent}" stroke-width="1.2"/>'
        f'<text x="320" y="211" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700" fill="{accent}" text-anchor="middle">{safe_badge}</text>'
        f'<text x="320" y="265" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="800" fill="#ffffff" text-anchor="middle">{safe_title}</text>'
        f'<text x="320" y="302" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="500" fill="#94a3b8" text-anchor="middle">{safe_addr}</text>'
        f'<rect x="210" y="405" width="220" height="26" rx="13" fill="rgba(255,255,255,0.06)"/>'
        f'<text x="320" y="423" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="600" fill="#cbd5e1" text-anchor="middle">UAD 3.6 XML METADATA</text>'
        f'</svg>'
    )
    b64_svg = base64.b64encode(svg.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{b64_svg}"


def _is_boilerplate_line(line: str) -> bool:
    l = (line or "").strip()
    if not l or len(l) < 2:
        return True
    if re.search(
        r"Page\s+\d+\s+of\s+\d+|Appraisal\s+Version\s*#?\d+|Uniform\s+Residential\s+Appraisal|"
        r"Fannie\s+Mae|Freddie\s+Mac|September\s+2024|Powered\s+by|Form\s+\d+|UAD\s+3\.6",
        l,
        re.I,
    ):
        return True
    return False


def _extract_caption_from_words(words: List[Any], x0: float, y0: float, x1: float, y1: float) -> str:
    """Reconstructs clean text lines from PyMuPDF word tuples inside a bounding box."""
    matched = [
        w for w in words
        if w[2] >= x0 and w[0] <= x1 and w[3] >= y0 and w[1] <= y1
    ]
    if not matched:
        return ""
    matched.sort(key=lambda w: (round(w[1] / 6), w[0]))
    lines: List[str] = []
    cur_y: Optional[float] = None
    cur_words: List[str] = []
    for w in matched:
        if cur_y is None or abs(w[1] - cur_y) <= 6:
            cur_words.append(w[4])
            if cur_y is None:
                cur_y = w[1]
        else:
            line_str = " ".join(cur_words).strip()
            if line_str and not _is_boilerplate_line(line_str):
                lines.append(line_str)
            cur_words = [w[4]]
            cur_y = w[1]
    if cur_words:
        line_str = " ".join(cur_words).strip()
        if line_str and not _is_boilerplate_line(line_str):
            lines.append(line_str)
    return " - ".join(lines)


def _classify_pdf_photo(raw_caption: str, section_header: str, p_idx: int, bbox: Tuple[float, float, float, float]) -> Tuple[str, str]:
    """
    Classifies a UAD 3.6 PDF photo/exhibit based primarily on its own caption,
    using section_header only as secondary context (never overriding specific captions).
    """
    cap = (raw_caption or "").strip()
    cap_l = cap.lower()
    hdr_l = (section_header or "").lower()

    # Page 1 hero photo
    if p_idx == 0 and bbox[1] < 600:
        return "Subject property", "Subject Front View"

    # Explicit Sketch
    if any(k in cap_l for k in ["sketch", "floor plan", "floorplan"]) or (
        not cap_l and "sketch" in hdr_l
    ):
        return "Building Sketch", cap if cap and cap_l != "sketch" else "Building Sketch"

    # Explicit Map (only if THIS image's caption is a map, or it's a standalone map page)
    if any(k in cap_l for k in [
        "sales comparison map", "comparison map", "location map", "plat map",
        "aerial map", "flood map", "neighborhood map", "aerial view", "map of rental"
    ]):
        clean = re.sub(r"^property\s+boundaries\s*-\s*", "", cap, flags=re.I).strip()
        return "Maps & Aerials", clean

    # Section header context (used to disambiguate Rental/Comparable exhibits from Subject views)
    hdr_is_rental = any(k in hdr_l for k in ("rental", "market rent", "rent schedule"))
    hdr_is_comp = any(k in hdr_l for k in ("comparable", "sales comparison")) and not hdr_is_rental

    # Explicit Comparable # (check Rental Information section vs Sales Comparison)
    m_comp = (
        re.search(r"(?:comparable\s*(?:sale\s*)?|comp\s*)#?\s*(\d+)", cap_l)
        or (re.search(r"\bsale\s*#?\s*(\d+)", cap_l) if "prior sale" not in cap_l and "for sale" not in cap_l else None)
    )
    if m_comp and "prior sale" not in cap_l:
        if hdr_is_rental or "rent" in cap_l:
            return "Rental property", f"Rental Comp #{m_comp.group(1)}"
        return "Comparable property", cap if "-" in cap else f"Comparable Sale #{m_comp.group(1)}"

    # Explicit Rental #
    m_rent = re.search(r"(?:rental\s*(?:comp(?:arable)?\s*)?|rent\s*(?:comp\s*)?)#?\s*(\d+)", cap_l)
    if m_rent:
        return "Rental property", f"Rental Comp #{m_rent.group(1)}"

    # If the page section is Rental or Comparable (and caption doesn't explicitly say Subject),
    # classify as Rental property / Comparable property before Subject view checks.
    if hdr_is_rental and "subject" not in cap_l:
        return "Rental property", cap or f"Rental Exhibit Page {p_idx + 1}"
    if hdr_is_comp and "subject" not in cap_l and not re.match(r"^page\s*\d+$", cap_l):
        return "Comparable property", cap or f"Comparable Exhibit Page {p_idx + 1}"

    # Explicit Subject views (preserve descriptive suffixes like "CAC UNIT", "View to right", etc.)
    if any(k in cap_l for k in ["front view", "dwelling front", "subject front", "front of subject"]) or cap_l == "front":
        return "Subject property", cap if ("-" in cap or "additional" in cap_l) else "Subject Front View"
    if any(k in cap_l for k in ["rear view", "dwelling rear", "subject rear", "rear of subject"]) or cap_l == "rear":
        return "Subject property", cap if ("-" in cap or "cac" in cap_l or "alley" in cap_l or "fencing" in cap_l) else "Subject Rear View"
    if any(k in cap_l for k in ["side view", "subject side", "left side", "right side"]) or cap_l == "side":
        return "Subject property", cap if "-" in cap else "Subject Side View"
    if any(k in cap_l for k in ["street scene", "street view", "property access", "street sign"]):
        return "Subject property", cap if ("-" in cap or "additional" in cap_l or "sign" in cap_l or "busy" in cap_l) else "Subject Street Scene"

    # E&O / License
    if any(k in cap_l for k in ["e&o", "e & o", "errors", "insurance certificate"]):
        return "E&O Insurance", "E&O Insurance Certificate"
    if "license" in cap_l:
        return "General", "Appraiser License"

    # Interior rooms & components
    if any(k in cap_l for k in [
        "kitchen", "bedroom", "bath", "living", "dining", "interior", "den",
        "family room", "basement", "foyer", "laundry", "closet", "utility",
        "smoke", "flooring", "walls", "ceiling", "mudroom", "attic", "hallway",
        "furnace", "water heater", "electrical panel", "level b1", "level 1", "level 2"
    ]):
        return "Subject interior", cap

    # Exterior features / mechanicals / defects
    if any(k in cap_l for k in [
        "mechanical", "hvac", "thermostat", "hwh", "apparent defects",
        "roof", "porch", "patio", "deck", "garage", "driveway", "carport", "shed", "pool",
        "undeveloped land"
    ]):
        return "Subject property", cap

    # Section-header fallbacks when caption is generic (e.g. "Page 1", "Page 2")
    if "market" in hdr_l and re.match(r"^page\s*\d+$", cap_l):
        return "General", f"Market Analysis {cap}"
    if "sales comparison" in hdr_l and re.match(r"^page\s*\d+$", cap_l):
        return "General", f"Sales Comparison {cap}"
    if "unit interior" in hdr_l:
        return "Subject interior", cap or "Unit Interior"
    if "dwelling exterior" in hdr_l:
        return "Subject property", cap or "Dwelling Exterior"
    if "subject property amenities" in hdr_l:
        return "Subject property", cap or "Subject Amenity"

    return "General", cap or f"Exhibit Page {p_idx + 1}"


def extract_uad36_pdf_photos(doc: Any, dpi: int = 150) -> List[Dict[str, Any]]:
    """
    Extracts all photos and visual exhibits from a UAD 3.6 companion PDF
    with accurate non-clipped captions and real bounding box dimensions.
    """
    if doc is None or fitz is None:
        return []

    results: List[Dict[str, Any]] = []
    for p_idx, page in enumerate(doc):
        p_no = p_idx + 1
        page_w = float(page.rect.width)
        page_h = float(page.rect.height)
        page_text = page.get_text("text") or ""
        words = page.get_text("words") or []

        # Top section header (y < 75)
        section_header = _extract_caption_from_words(words, 0, 0, page_w, 75)

        img_infos = page.get_image_info(hashes=False, xrefs=True) or []
        if not img_infos:
            continue

        # Merge sliced strips if any, and filter out tiny icons/logos
        raw_items: List[Tuple[fitz.Rect, int]] = []
        for item in img_infos:
            bbox = item.get("bbox")
            if not bbox:
                continue
            r = fitz.Rect(bbox)
            if r.width >= 50 and r.height >= 6:
                raw_items.append((r, int(item.get("xref", 0) or 0)))

        if not raw_items:
            continue

        raw_items.sort(key=lambda rx: (round(rx[0].x0 / 20), rx[0].y0))
        clusters: List[fitz.Rect] = []
        cluster_xrefs: List[List[int]] = []
        for r, xref_id in raw_items:
            merged = False
            for idx_c, c in enumerate(clusters):
                is_slice = c.height < 75 or r.height < 75
                overlaps = r.y0 < c.y1 - 5
                if abs(c.x0 - r.x0) < 18 and abs(c.x1 - r.x1) < 18 and (overlaps or (is_slice and r.y0 <= c.y1 + 12)):
                    c.y1 = max(c.y1, r.y1)
                    if xref_id and xref_id not in cluster_xrefs[idx_c]:
                        cluster_xrefs[idx_c].append(xref_id)
                    merged = True
                    break
                inter = c & r
                min_area = min(c.get_area(), r.get_area())
                if min_area > 0 and (inter.get_area() / min_area) > 0.80:
                    c.x0 = min(c.x0, r.x0)
                    c.y0 = min(c.y0, r.y0)
                    c.x1 = max(c.x1, r.x1)
                    c.y1 = max(c.y1, r.y1)
                    if xref_id and xref_id not in cluster_xrefs[idx_c]:
                        cluster_xrefs[idx_c].append(xref_id)
                    merged = True
                    break
            if not merged:
                clusters.append(fitz.Rect(r))
                cluster_xrefs.append([xref_id] if xref_id else [])

        # Filter out tiny decorative icons & page-footer software logos
        frames: List[Tuple[fitz.Rect, List[int]]] = [
            (c, xlist) for c, xlist in zip(clusters, cluster_xrefs)
            if c.width >= 55 and c.height >= 45 and (c.width * c.height) >= 3000
        ]
        if not frames:
            continue

        # Sort top-to-bottom, left-to-right
        frames.sort(key=lambda fp: (round(fp[0].y0 / 40), fp[0].x0))

        for rect, xrefs in frames:
            # Generous horizontal expansion so captions wider than image frame are not clipped
            cap_x0 = max(0.0, rect.x0 - 45.0)
            cap_x1 = min(page_w, rect.x1 + 45.0)

            # Avoid bleeding into horizontal neighbor's caption
            for other_r, _ in frames:
                if other_r is rect or abs(other_r.y0 - rect.y0) > 60:
                    continue
                if other_r.x1 <= rect.x0:
                    cap_x0 = max(cap_x0, (other_r.x1 + rect.x0) / 2.0)
                elif other_r.x0 >= rect.x1:
                    cap_x1 = min(cap_x1, (rect.x1 + other_r.x0) / 2.0)

            cap_above = _extract_caption_from_words(words, cap_x0, max(0.0, rect.y0 - 42.0), cap_x1, rect.y0 + 4.0)
            cap_below = _extract_caption_from_words(words, cap_x0, rect.y1 - 4.0, cap_x1, min(page_h, rect.y1 + 28.0))
            has_right_img = any(
                other_r is not rect and other_r.x0 >= rect.x1 - 15 and abs(other_r.y0 - rect.y0) < 80
                for other_r, _ in frames
            )
            cap_right = ""
            if not has_right_img and rect.width < page_w * 0.70:
                cap_right = _extract_caption_from_words(
                    words,
                    rect.x1 - 10.0,
                    max(0.0, rect.y0 - 5.0),
                    min(page_w, rect.x1 + 240.0),
                    min(page_h, rect.y0 + 75.0),
                )

            raw_caption = cap_above or cap_below or cap_right or section_header or f"Exhibit Page {p_no}"

            # Check if this is a Sales Comparison or Rental Grid thumbnail
            sec_l = (section_header or "").lower()
            page_top_l = page_text[:450].lower()
            is_grid_page = any(k in sec_l or k in page_top_l for k in ("sales comparison", "rental", "comparable"))
            is_grid_thumb = rect.width <= 165 and rect.height <= 120 and is_grid_page
            col_hdr = ""
            if is_grid_thumb:
                # Look in the same column from y=35 down to rect.y0 for column header (e.g. "Comparable #4", "Subject Property", "Rental #1")
                col_text = _extract_caption_from_words(words, max(0.0, rect.x0 - 15), 35.0, min(page_w, rect.x1 + 15), rect.y0 + 2)
                if col_text:
                    m_ch = re.search(
                        r"\b(Subject\s+Property|Comparable\s*(?:Sale\s*)?#?\s*\d+|Rental\s*(?:Comp(?:arable)?\s*)?#?\s*\d+|Rent\s*#?\s*\d+)\b",
                        col_text,
                        re.I,
                    )
                    if m_ch:
                        col_hdr = m_ch.group(1).strip()
                if col_hdr and col_hdr.lower() not in (cap_above or "").lower():
                    raw_caption = f"{col_hdr} - {cap_above}" if cap_above else col_hdr
                elif col_hdr:
                    raw_caption = cap_above or col_hdr

            # Extract street address from cap_above / cap_below if present (even after "Comparable #N - ")
            extracted_addr = ""
            for cand_txt in (cap_above, cap_below):
                if not cand_txt:
                    continue
                cand_s = re.sub(
                    r"^(?:Subject\s+Property|Comparable\s*(?:Sale\s*)?#?\s*\d+|Rental\s*(?:Comp(?:arable)?\s*)?#?\s*\d+|Rent\s*#?\s*\d+)\s*[-:]\s*",
                    "",
                    cand_txt.strip(),
                    flags=re.I,
                ).strip()
                if re.search(r"^\d{1,6}\s+[A-Za-z]", cand_s):
                    extracted_addr = cand_s
                    break

            category, caption = _classify_pdf_photo(
                raw_caption, section_header, p_idx, (rect.x0, rect.y0, rect.x1, rect.y1)
            )
            if col_hdr and col_hdr.lower().startswith("subject"):
                category = "Subject property"
                caption = f"Subject Property - {extracted_addr}" if extracted_addr else "Subject Property"

            # Extract image bytes
            img_b64 = ""
            img_ext = "jpeg"
            if len(xrefs) == 1 and xrefs[0] > 0:
                try:
                    b_img = doc.extract_image(xrefs[0])
                    img_bytes = b_img.get("image")
                    img_ext = b_img.get("ext", "jpeg")
                    if img_bytes and len(img_bytes) > 500:
                        img_b64 = f"data:image/{img_ext};base64," + base64.b64encode(img_bytes).decode("ascii")
                except Exception:
                    img_b64 = ""

            if not img_b64:
                try:
                    pix = page.get_pixmap(clip=rect, dpi=dpi)
                    img_bytes = pix.tobytes("jpeg")
                    img_ext = "jpeg"
                    img_b64 = "data:image/jpeg;base64," + base64.b64encode(img_bytes).decode("ascii")
                except Exception:
                    img_b64 = ""

            if img_b64:
                m_cnum = (
                    re.search(r"#\s*(\d+)", caption or "")
                    or re.search(r"#\s*(\d+)", raw_caption or "")
                    or re.search(r"(?:comp(?:arable)?|sale|rental|rent)\s*#?\s*(\d+)", raw_caption or "", re.I)
                )
                cnum_val = m_cnum.group(1) if (m_cnum and category in ("Comparable property", "Rental property")) else ""
                results.append({
                    "page": p_no,
                    "category": category,
                    "is_rental": category == "Rental property",
                    "comp_num": cnum_val,
                    "comp_number": cnum_val,
                    "address": extracted_addr,
                    "label": caption,
                    "caption": caption,
                    "title": caption,
                    "original_label": raw_caption,
                    "original_caption": raw_caption,
                    "raw_caption": raw_caption,
                    "section_header": section_header,
                    "is_grid_thumb": is_grid_thumb,
                    "type": img_ext,
                    "format": img_ext,
                    "width": round(rect.width, 1),
                    "height": round(rect.height, 1),
                    "rect": [round(rect.x0, 1), round(rect.y0, 1), round(rect.x1, 1), round(rect.y1, 1)],
                    "base64_preview": img_b64,
                    "image_base64": img_b64,
                })

    return results


def _find_companion_pdf(
    root: ET.Element,
    xml_filepath: Optional[str],
    companion_pdf_path: Optional[str],
) -> Optional[Any]:
    """Locates and opens the companion PDF for a UAD 3.6 XML file."""
    if fitz is None:
        return None

    if companion_pdf_path and os.path.exists(companion_pdf_path):
        try:
            doc = fitz.open(companion_pdf_path)
            if doc and len(doc) > 0:
                return doc
        except Exception:
            pass

    obj_urls: List[str] = []
    obj_stems: List[str] = []
    extra_keywords: List[str] = []

    for el in root.iter():
        t = _local_tag(el)
        txt = (el.text or "").strip()
        if not txt:
            continue
        if t == "ObjectURL":
            clean_name = os.path.basename(txt.replace("\\", "/").lstrip("/"))
            if clean_name:
                obj_urls.append(clean_name)
                stem = os.path.splitext(clean_name)[0]
                if stem:
                    obj_stems.append(stem)
        elif t in ("AdditionalValuationIdentifier", "AppraiserFileIdentifier"):
            extra_keywords.append(txt)
        elif t == "AddressLineText":
            m_st = re.match(r"(\d+\s+[A-Za-z0-9]+)", txt)
            if m_st:
                extra_keywords.append(m_st.group(1))

    candidate_dirs: List[str] = []
    if xml_filepath:
        candidate_dirs.append(os.path.dirname(os.path.abspath(xml_filepath)))
    downloads_dir = os.path.join(os.path.expanduser("~"), "Downloads")
    if os.path.isdir(downloads_dir) and downloads_dir not in candidate_dirs:
        candidate_dirs.append(downloads_dir)

    candidate_names: List[str] = []
    candidate_names.extend(obj_urls)
    for stem in obj_stems:
        candidate_names.extend([f"{stem}.pdf", f"{stem}_Revised.pdf", f"{stem}_revised.pdf"])

    xml_stem = ""
    if xml_filepath:
        xml_stem = os.path.splitext(os.path.basename(xml_filepath))[0]
        base_stem = re.sub(r"_(?:revised|old|new)(?:_\d+)?$", "", xml_stem, flags=re.I)
        candidate_names.extend([
            f"{xml_stem}.pdf",
            f"{xml_stem}.PDF",
            f"{base_stem}.pdf",
            f"{base_stem}_Revised.pdf",
            f"{base_stem}_revised.pdf",
        ])

    for kw in extra_keywords:
        candidate_names.extend([f"{kw}.pdf", f"{kw}_Revised.pdf", f"{kw}_revised.pdf"])

    for c_dir in candidate_dirs:
        if not os.path.isdir(c_dir):
            continue
        for c_name in candidate_names:
            p = os.path.join(c_dir, c_name)
            if os.path.exists(p):
                try:
                    doc = fitz.open(p)
                    if doc and len(doc) > 0:
                        return doc
                except Exception:
                    pass

        # Substring / case-insensitive match in directory
        try:
            for fname in os.listdir(c_dir):
                if not fname.lower().endswith(".pdf"):
                    continue
                fname_l = fname.lower()
                matched = False
                if xml_stem and len(xml_stem) >= 5 and xml_stem.lower() in fname_l:
                    matched = True
                elif any(len(s) >= 6 and s.lower() in fname_l for s in obj_stems):
                    matched = True
                elif any(len(kw) >= 4 and kw.lower() in fname_l for kw in extra_keywords):
                    matched = True
                if matched:
                    try:
                        doc = fitz.open(os.path.join(c_dir, fname))
                        if doc and len(doc) > 0:
                            return doc
                    except Exception:
                        pass
        except Exception:
            pass

    return None


def _load_image_from_disk_or_zip(
    xml_filepath: Optional[str],
    loc_id: str,
    mime_id: str,
) -> Optional[Tuple[str, str]]:
    """Attempts to read a referenced image file from disk or an adjacent ZIP package."""
    if not xml_filepath or not loc_id:
        return None

    xml_dir = os.path.dirname(os.path.abspath(xml_filepath))
    clean_filename = os.path.basename(loc_id.replace("\\", "/"))
    rel_loc = loc_id.lstrip("\\/").replace("\\", os.sep)

    cand_paths = [
        os.path.join(xml_dir, "Images", clean_filename),
        os.path.join(xml_dir, rel_loc),
        os.path.join(xml_dir, clean_filename),
    ]
    for cp in cand_paths:
        if os.path.isfile(cp):
            try:
                with open(cp, "rb") as f:
                    b64 = base64.b64encode(f.read()).decode("ascii")
                return f"data:{mime_id};base64,{b64}", "disk_image"
            except Exception:
                pass

    # Check adjacent ZIP with same stem
    xml_stem = os.path.splitext(os.path.basename(xml_filepath))[0]
    zip_cands = [os.path.join(xml_dir, f"{xml_stem}.zip")]
    for zp in zip_cands:
        if os.path.isfile(zp):
            try:
                with zipfile.ZipFile(zp, "r") as zf:
                    for zname in zf.namelist():
                        if os.path.basename(zname).lower() == clean_filename.lower():
                            b64 = base64.b64encode(zf.read(zname)).decode("ascii")
                            return f"data:{mime_id};base64,{b64}", "zip_image"
            except Exception:
                pass

    return None


def extract_photos_from_uad36_xml(
    xml_path_or_bytes: Any,
    max_photos: int = 250,
    dpi: int = 72,
    include_images: bool = True,
    reference_records: Optional[Dict[str, Any]] = None,
    companion_pdf_path: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """
    Main entry point for UAD 3.6 / Appraisal Version #1 photo & exhibit extraction.
    """
    root: Optional[ET.Element] = None
    xml_filepath: Optional[str] = None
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

    # Subject property address
    subject_addr = ""
    for prop in root.iter():
        if _local_tag(prop) == "PROPERTY" and prop.attrib.get("ValuationUseType") == "SubjectProperty":
            addr_line = _get_val(prop, "AddressLineText")
            city = _get_val(prop, "CityName")
            state = _get_val(prop, "StateCode")
            zipc = _get_val(prop, "PostalCode")
            subject_addr = f"{addr_line}, {city} {state} {zipc}".strip(", ")
            break

    # 1. Open companion PDF (embedded or on disk)
    pdf_doc = None
    if xml_text and fitz is not None:
        m_doc = (
            re.search(r"<DOCUMENT[^>]*>([^<]{1000,})</DOCUMENT>", xml_text)
            or re.search(r"<EMBEDDED_FILE[^>]*>([^<]{1000,})</EMBEDDED_FILE>", xml_text)
            or re.search(r"<ObjectData[^>]*>([^<]{1000,})</ObjectData>", xml_text)
        )
        if m_doc:
            try:
                raw_b64 = base64.b64decode(m_doc.group(1).strip())
                pdf_doc = fitz.open(stream=raw_b64, filetype="pdf")
            except Exception:
                pdf_doc = None

    if pdf_doc is None:
        pdf_doc = _find_companion_pdf(root, xml_filepath, companion_pdf_path)

    pdf_photos_pool: List[Dict[str, Any]] = []
    if pdf_doc is not None and include_images:
        pdf_photos_pool = extract_uad36_pdf_photos(pdf_doc, dpi=max(120, dpi))

    # 2. Parse all <IMAGE> nodes in XML
    parsed_xml_images: List[Dict[str, Any]] = []
    for img_node in root.iter():
        if _local_tag(img_node) != "IMAGE":
            continue

        curr = parent_map.get(img_node)
        prop_node = room_node = car_storage_node = interior_node = amenity_node = None
        while curr is not None and curr != root:
            tag = _local_tag(curr)
            if tag == "PROPERTY" and prop_node is None:
                prop_node = curr
            elif tag == "ROOM" and room_node is None:
                room_node = curr
            elif tag == "CAR_STORAGE" and car_storage_node is None:
                car_storage_node = curr
            elif tag == "INTERIOR_COMPONENT" and interior_node is None:
                interior_node = curr
            elif tag == "AMENITY" and amenity_node is None:
                amenity_node = curr
            curr = parent_map.get(curr)

        caption_raw = _get_val(img_node, "ImageCaptionCommentDescription")
        cat_type = _get_val(img_node, "ImageCategoryType")
        loc_id = _get_val(img_node, "ImageFileLocationIdentifier")
        mime_id = _get_val(img_node, "MIMETypeIdentifier") or "image/jpeg"

        val_use = (
            (prop_node.attrib.get("ValuationUseType") or _get_val(prop_node, "ValuationUseType") or "")
            if prop_node is not None
            else "SubjectProperty"
        )
        prop_addr = ""
        street_only = ""
        comp_num = ""
        if prop_node is not None:
            street_only = _get_val(prop_node, "AddressLineText")
            c_city = _get_val(prop_node, "CityName")
            c_state = _get_val(prop_node, "StateCode")
            c_zip = _get_val(prop_node, "PostalCode")
            prop_addr = f"{street_only}, {c_city} {c_state} {c_zip}".strip(", ")
            comp_num = _get_val(prop_node, "PropertyOrdinalNumber")

        category = "General"
        caption = caption_raw
        is_mandatory = False
        view_type = ""

        if val_use == "SubjectProperty":
            prop_addr = prop_addr or subject_addr
            if car_storage_node is not None:
                category = "Subject property"
                caption = caption or _get_val(car_storage_node, "CarStorageType") or "Garage"
            elif room_node is not None:
                category = "Subject interior"
                r_type = _get_val(room_node, "RoomType")
                pretty_room = re.sub(r"([a-z])([A-Z])", r"\1 \2", r_type).strip() if r_type else "Interior Room"
                caption = caption or pretty_room
            elif interior_node is not None:
                category = "Subject interior"
                comp_desc = (
                    _get_val(interior_node, "ImprovementComponentTypeOtherDescription")
                    or _get_val(interior_node, "ImprovementComponentTypeAdditionalDescription")
                    or _get_val(interior_node, "ImprovementComponentType")
                )
                caption = caption or comp_desc or "Interior Feature"
            elif amenity_node is not None:
                category = "Subject property"
                caption = caption or _get_val(amenity_node, "AmenityType") or "Outdoor Living"
            elif cat_type:
                if cat_type == "DwellingFront":
                    category = "Subject property"
                    caption = caption or "Subject Front View"
                    view_type = "Subject Front View"
                    is_mandatory = True
                elif cat_type == "DwellingRear":
                    category = "Subject property"
                    if "side" in (caption or "").lower():
                        view_type = "Subject Side View"
                    else:
                        caption = caption or "Subject Rear View"
                        view_type = "Subject Rear View"
                    is_mandatory = True
                elif cat_type == "PropertyAccess":
                    category = "Subject property"
                    caption = caption or "Subject Street Scene"
                    view_type = "Subject Street Scene"
                    is_mandatory = True
                elif cat_type == "SubjectPropertyImprovementSketch":
                    category = "Building Sketch"
                    caption = caption or "Building Sketch"
                elif cat_type in ("SalesComparableMap", "RentalComparableMap", "GrossRentMultiplierComparableMap", "PropertyBoundaries") or "map" in cat_type.lower():
                    category = "Maps & Aerials"
                    caption = caption or re.sub(r"([a-z])([A-Z])", r"\1 \2", cat_type).strip()
                else:
                    cap_l = (caption or "").lower()
                    if any(w in cap_l for w in ["smoke", "co2", "c02", "detector", "furnace", "hwh", "water heater", "panel", "basement"]):
                        category = "Subject interior"
                    elif any(w in cap_l for w in ["map", "aerial", "plat", "site map", "flood"]):
                        category = "Maps & Aerials"
                    elif "sketch" in cap_l:
                        category = "Building Sketch"
                    elif any(w in cap_l for w in ["e&o", "e & o", "insurance"]):
                        category = "E&O Insurance"
                    elif any(w in cap_l for w in ["rear", "side", "front", "street", "porch", "patio", "garage", "hvac", "thermostat", "driveway"]):
                        category = "Subject property"
                    elif cat_type in ("SubjectPropertyExhibit", "PropertyPhoto"):
                        category = "Subject property"
                    else:
                        category = "General"
                    caption = caption or re.sub(r"([a-z])([A-Z])", r"\1 \2", cat_type).strip()
            else:
                cap_l = (caption or "").lower()
                if any(w in cap_l for w in ["smoke", "co2", "detector", "kitchen", "bath", "bedroom", "living"]):
                    category = "Subject interior"
                else:
                    category = "Subject property"
                caption = caption or "Subject Property"
        elif val_use in ("SalesComparable", "ComparableSale"):
            category = "Comparable property"
            c_label = f"Comparable Sale #{comp_num}" if comp_num else "Comparable Sale"
            caption = caption or (f"{c_label} - {prop_addr}" if prop_addr else c_label)
        elif val_use in ("RentalComparable", "GrossRentMultiplierComparable", "Rental"):
            category = "Rental property"
            c_label = f"Rental Comp #{comp_num}" if comp_num else "Rental Comparable"
            caption = caption or (f"{c_label} - {prop_addr}" if prop_addr else c_label)
        else:
            category = "General"
            caption = caption or "Report Exhibit"

        parsed_xml_images.append({
            "caption": caption,
            "caption_raw": caption_raw,
            "cat_type": cat_type,
            "val_use": val_use,
            "comp_num": comp_num,
            "category": category,
            "is_mandatory": is_mandatory,
            "view_type": view_type,
            "prop_addr": prop_addr,
            "street_only": street_only,
            "loc_id": loc_id,
            "mime_id": mime_id,
        })

    # 3. Match XML <IMAGE> metadata with PDF extracted photos
    used_pdf_indices = set()
    matched_pdf_map: Dict[int, int] = {}

    if pdf_photos_pool:
        # Pass 1: Semantic & multi-signal scoring (most specific XML items first)
        def _specificity_key(idx: int) -> Tuple[int, int]:
            it = parsed_xml_images[idx]
            if it["is_mandatory"] or "comparable" in it["val_use"].lower():
                return (0, idx)
            if it["caption_raw"] or (it["cat_type"] and it["cat_type"] != "PropertyPhoto"):
                return (1, idx)
            return (2, idx)

        ordered_indices = sorted(range(len(parsed_xml_images)), key=_specificity_key)
        for i in ordered_indices:
            item = parsed_xml_images[i]
            cap_norm = _normalize_txt(item["caption"])
            cat_type = item["cat_type"]
            val_use = item["val_use"]
            comp_num = item["comp_num"]
            street_norm = _normalize_txt(item["street_only"])

            best_idx = None
            best_score = 0

            for p_idx, p_cand in enumerate(pdf_photos_pool):
                if p_idx in used_pdf_indices:
                    continue
                cand_cap = p_cand.get("caption") or ""
                cand_raw = p_cand.get("raw_caption") or ""
                cand_hdr = p_cand.get("section_header") or ""
                p_norm = _normalize_txt(cand_cap)
                raw_norm = _normalize_txt(cand_raw)
                hdr_norm = _normalize_txt(cand_hdr)
                score = 0

                # Exact or strong caption substring match
                if cap_norm and len(cap_norm) >= 3:
                    if cap_norm == p_norm or cap_norm == raw_norm:
                        score += 95
                    elif cap_norm in p_norm or p_norm in cap_norm or cap_norm in raw_norm:
                        score += 65

                # Exhibit Page N disambiguation (Market vs Sales Comparison)
                if cat_type == "MarketAnalysisExhibit" and "market" in hdr_norm and cap_norm and cap_norm in raw_norm:
                    score += 80
                elif cat_type == "SalesComparisonApproachExhibit" and "salescomparison" in hdr_norm and cap_norm and cap_norm in raw_norm:
                    score += 80

                # Comparable / Rental number & street address matching
                if "comparable" in val_use.lower() and comp_num:
                    if f"#{comp_num}" in cand_cap or f"sale{comp_num}" in p_norm or f"comp{comp_num}" in p_norm:
                        score += 85
                        if not p_cand.get("is_grid_thumb"):
                            score += 15  # Prefer full photo exhibit over small 100x84 grid thumb
                    if street_norm and len(street_norm) >= 5 and (street_norm in p_norm or street_norm in raw_norm):
                        score += 65

                # View type matching
                if cat_type == "DwellingFront" and "front" in p_norm:
                    score += 85
                elif cat_type == "DwellingRear":
                    if "side" in cap_norm and "side" in p_norm:
                        score += 85
                    elif "rear" in p_norm:
                        score += 85
                elif cat_type == "PropertyAccess" and ("street" in p_norm or "busy" in p_norm):
                    score += 85

                # Sketch & Map matching
                if cat_type == "SubjectPropertyImprovementSketch" and "sketch" in p_norm:
                    score += 85
                if cat_type == "SalesComparableMap" and "sales" in p_norm and "map" in p_norm:
                    score += 90
                elif cat_type == "PropertyBoundaries" and ("plat" in p_norm or "boundaries" in raw_norm):
                    score += 90

                # Feature / Room keywords
                for kw in [
                    "hvac", "thermostat", "smoke", "furnace", "attic", "porch", "patio",
                    "license", "plat", "garage", "driveway", "eoinsurance", "flooring",
                    "walls", "ceiling", "kitchen", "living", "dining", "laundry",
                    "bedroom", "bathroom", "basement", "aerial", "mechanical",
                ]:
                    if kw in cap_norm and (kw in p_norm or kw in raw_norm):
                        score += 55

                if score > best_score:
                    best_score = score
                    best_idx = p_idx

            if best_idx is not None and best_score >= 40:
                used_pdf_indices.add(best_idx)
                matched_pdf_map[i] = best_idx

        # Pass 2: Category-level fallback for remaining unmatched items
        for i, item in enumerate(parsed_xml_images):
            if i in matched_pdf_map:
                continue
            cat_l = item["category"].lower()
            for p_idx, p_cand in enumerate(pdf_photos_pool):
                if p_idx in used_pdf_indices:
                    continue
                if p_cand.get("is_grid_thumb"):
                    continue
                cand_cat = (p_cand.get("category") or "").lower()
                if cat_l == cand_cat or (cat_l == "subject property" and cand_cat == "subject"):
                    used_pdf_indices.add(p_idx)
                    matched_pdf_map[i] = p_idx
                    break

    # 4. Assemble final photo objects
    photos: List[Dict[str, Any]] = []
    for i, item in enumerate(parsed_xml_images):
        if len(photos) >= max_photos:
            break

        base64_preview = ""
        matched_page = 1
        width = 640.0
        height = 480.0
        source_type = "xml_svg_fallback"
        has_binary = False

        # Priority A: Direct disk or ZIP image
        disk_res = _load_image_from_disk_or_zip(xml_filepath, item["loc_id"], item["mime_id"])
        if disk_res:
            base64_preview, source_type = disk_res
            has_binary = True

        # Priority B: Matched companion PDF photo
        if not base64_preview and i in matched_pdf_map:
            p_match = pdf_photos_pool[matched_pdf_map[i]]
            base64_preview = p_match.get("base64_preview") or ""
            matched_page = p_match.get("page", 1)
            width = p_match.get("width", 640.0)
            height = p_match.get("height", 480.0)
            source_type = "companion_pdf"
            has_binary = bool(base64_preview)

        # Priority C: SVG fallback
        if not base64_preview:
            base64_preview = _generate_photo_svg_preview(
                title=item["caption"],
                category=item["category"],
                address=item["prop_addr"],
                room_type=item["caption"],
            )

        photos.append({
            "id": f"photo_{len(photos) + 1}",
            "label": item["caption"],
            "caption": item["caption"],
            "title": item["caption"],
            "original_caption": item["caption_raw"] or item["caption"],
            "original_label": item["caption_raw"] or item["caption"],
            "category": item["category"],
            "is_rental": item["category"] == "Rental property",
            "comp_num": item["comp_num"],
            "comp_number": item["comp_num"],
            "page": matched_page,
            "index": len(photos),
            "match_status": "matched" if has_binary else "metadata_only",
            "match_confidence": "high" if has_binary else "low",
            "source": source_type,
            "has_binary_image": has_binary,
            "is_mandatory": item["is_mandatory"],
            "view_type": item["view_type"],
            "filename": os.path.basename(item["loc_id"].replace("\\", "/")) if item["loc_id"] else f"photo_{len(photos) + 1}.jpg",
            "width": width,
            "height": height,
            "dpi": dpi,
            "address": item["prop_addr"],
            "base64_preview": base64_preview,
            "image_base64": base64_preview,
        })

    # Append any remaining non-thumbnail PDF exhibits not in XML
    for p_idx, p_cand in enumerate(pdf_photos_pool):
        if len(photos) >= max_photos:
            break
        if p_idx in used_pdf_indices or p_cand.get("is_grid_thumb"):
            continue
        p_cap = p_cand.get("caption") or "Report Exhibit"
        if any(bad in p_cap.lower() for bad in ["signature", "uniform residential"]):
            continue
        p_b64 = p_cand.get("base64_preview") or ""
        if p_b64:
            photos.append({
                "id": f"photo_{len(photos) + 1}",
                "label": p_cap,
                "caption": p_cap,
                "title": p_cap,
                "original_caption": p_cap,
                "original_label": p_cap,
                "category": p_cand.get("category") or "General",
                "is_rental": bool(p_cand.get("is_rental")) or (p_cand.get("category") == "Rental property"),
                "comp_num": p_cand.get("comp_num") or "",
                "comp_number": p_cand.get("comp_number") or p_cand.get("comp_num") or "",
                "page": p_cand.get("page", 1),
                "index": len(photos),
                "match_status": "matched",
                "match_confidence": "high",
                "source": "companion_pdf_extra",
                "has_binary_image": True,
                "is_mandatory": False,
                "view_type": "",
                "filename": f"photo_{len(photos) + 1}.jpg",
                "width": p_cand.get("width", 640.0),
                "height": p_cand.get("height", 480.0),
                "dpi": dpi,
                "address": subject_addr,
                "base64_preview": p_b64,
                "image_base64": p_b64,
            })

    return photos
