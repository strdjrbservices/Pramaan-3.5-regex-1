"""
Dedicated Offline PDF extraction enrichment for Fannie Mae Form 2090
(Individual Cooperative Interest Appraisal Report).

Called from pdf_extractor_offline.py only when base_form_type == '2090',
leaving all other form types completely untouched.
"""

import re
from typing import Any, Dict, List


def _find_2090_pages(doc) -> Dict[str, Any]:
    """Locate Form 2090 Page 1, Page 2, and Sales Comparison pages in a PyMuPDF document."""
    pages_info: Dict[str, Any] = {
        "p1": None,
        "p2": None,
        "sales_pages": [],
    }
    if not doc:
        return pages_info

    for i, page in enumerate(doc):
        txt = (page.get_text("text") or "").upper()
        if "FORM 2090" in txt or "INDIVIDUAL COOPERATIVE INTEREST APPRAISAL REPORT" in txt:
            if "PROJECT SITE" in txt and "NEIGHBORHOOD" in txt and pages_info["p1"] is None:
                pages_info["p1"] = i
            elif "COOPERATIVE PROJECT INFORMATION" in txt and "PROJECT BLANKET FINANCING" in txt and pages_info["p2"] is None:
                pages_info["p2"] = i
            elif "SALES COMPARISON APPROACH" in txt:
                pages_info["sales_pages"].append(i)
    return pages_info


def _extract_yes_no_after_label(text: str, label_pattern: str) -> str:
    """Best-effort Yes/No detection near a Form 2090 question label."""
    m = re.search(label_pattern + r".{0,120}?\b(Yes|No)\b", text, re.I | re.S)
    if m:
        return m.group(1).capitalize()
    return ""


def _parse_occupancy_from_p2(p2_text: str) -> List[Dict[str, str]]:
    """Parse Project Occupancy summary rows from Form 2090 Page 2 text."""
    lines = [l.strip() for l in p2_text.splitlines() if l.strip()]
    # Match lines like "111 100.00", "Co-op Owned 0 0.00", "0 0.00"
    num_pct_pairs = [
        l for l in lines
        if re.search(r"^(?:Co-op Owned\s+)?(\d[\d,]*)\s+(\d{1,3}\.\d{2})$", l, re.I)
    ]
    labels = [
        "Owner Occupied",
        "Sponsor/Developer - Vacant",
        "Sponsor/Developer - Tenant Occupied (Market Rent)",
        "Sponsor/Developer - Tenant Occupied (Regulated Rent)",
        "Investor Vacant",
        "Investor - Tenant Occupied (Market Rent)",
        "Investor - Tenant Occupied (Regulated Rent)",
        "Total",
    ]
    rows: List[Dict[str, str]] = []
    if len(num_pct_pairs) >= len(labels):
        for lbl, raw_pair in zip(labels, num_pct_pairs[-len(labels):]):
            m = re.search(r"(\d[\d,]*)\s+(\d{1,3}\.\d{2})$", raw_pair)
            if m:
                rows.append({
                    "Unit Ownership and Occupancy": lbl,
                    "# of Units": m.group(1),
                    "% of the Project": m.group(2),
                })
    return rows


def enrich_2090_pdf_offline(
    doc,
    full_doc_text: str,
    clean_data: Dict[str, Any],
    clean_section_data: Dict[str, Any],
    unified_fields: Dict[str, Any],
) -> None:
    """
    Enrich offline-extracted PDF data in-place with Form 2090 Cooperative fields.
    """
    p_info = _find_2090_pages(doc)
    p1_text = doc[p_info["p1"]].get_text("text") if p_info["p1"] is not None else full_doc_text[:6000]
    p2_text = doc[p_info["p2"]].get_text("text") if p_info["p2"] is not None else ""

    subj = clean_data.setdefault("SUBJECT", {})
    nb = clean_data.setdefault("NEIGHBORHOOD", {})
    proj_info = clean_data.setdefault("PROJECT_INFO", {})
    proj_analysis = clean_data.setdefault("PROJECT_ANALYSIS", {})
    unit_desc = clean_data.setdefault("UNIT_DESCRIPTIONS", {})

    # 1. Subject Cooperative fields from Page 1
    if not subj.get("Property Rights Appraised") or subj.get("Property Rights Appraised") == "Fee Simple":
        subj["Property Rights Appraised"] = "Cooperative"
    if not subj.get("Monthly Maintenance Fee"):
        m_fee = re.search(r"Monthly Maintenance Fee\s*\$?\s*([\d,]+(?:\.\d{2})?)", p1_text, re.I)
        if m_fee:
            subj["Monthly Maintenance Fee"] = m_fee.group(1)
    if not subj.get("Expiration Date of Proprietary Lease"):
        m_exp = re.search(r"Expiration Date of Proprietary Lease\s+([^\n]+)", p1_text, re.I)
        if m_exp:
            val = m_exp.group(1).strip()
            if val and "Special Assessments" not in val:
                subj["Expiration Date of Proprietary Lease"] = val

    # 2. Neighborhood Cooperative Market Acceptance
    if not nb.get("Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood?"):
        yn = _extract_yes_no_after_label(p1_text, r"demonstrated market acceptance of the cooperative form")
        if yn:
            nb["Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood?"] = yn

    # 3. Cooperative Project Information from Page 2
    if p2_text:
        # Shares & Maintenance Fee from Page 2
        m_shares = re.search(r"\b(N/A|\d[\d,]*)\s+(\d[\d,]*)\s*\n\s*(N/A|\$?[\d,]+(?:\.\d{2})?)\s+(N/A|\$?[\d,]+(?:\.\d{2})?)", p2_text)
        if m_shares:
            proj_info.setdefault("Number of shares issued and outstanding for the Cooperative Corporation", m_shares.group(1))
            proj_info.setdefault("Number of shares attributable to the subject unit", m_shares.group(2))
            unit_desc.setdefault("Number of shares attributable to the subject unit", m_shares.group(2))
            proj_info.setdefault("Pro-rata share of the project blanket financing attributable to the subject unit", m_shares.group(3))
            proj_info.setdefault("Pro-rata share of each lien attributable to the subject unit", m_shares.group(4))

        m_maint = re.search(r"(\d[\d,]*)\s+([\d,]+\.\d{2})\s*\n\s*([\d,]+\.\d{2})", p2_text)
        if m_maint:
            unit_desc.setdefault("Unit Charge$", m_maint.group(1))
            unit_desc.setdefault("per month X 12 = $", m_maint.group(2))
            unit_desc.setdefault("per year", m_maint.group(2))
            unit_desc.setdefault("Annual assessment charge per year per square feet of gross living area = $", m_maint.group(3))
            if not subj.get("Monthly Maintenance Fee"):
                subj["Monthly Maintenance Fee"] = m_maint.group(1)

        # Project Occupancy table
        occ_rows = _parse_occupancy_from_p2(p2_text)
        if occ_rows:
            clean_data["PROJECT_OCCUPANCY"] = occ_rows
            clean_section_data["PROJECT_OCCUPANCY"] = occ_rows
            unified_fields["PROJECT_OCCUPANCY"] = occ_rows

        # Budget analysis comment
        if not proj_analysis.get("I did did not analyze the cooperative project budget for the current year. Explain the results of the analysis of the budget (adequacy of fees, reserves, etc.), or why the analysis was not performed."):
            m_b = re.search(r"(The appraiser did (?:not )?[^\n]+budget[^\n]*(?:\n[^\n]+)?)", p2_text, re.I)
            if m_b:
                proj_analysis["I did did not analyze the cooperative project budget for the current year. Explain the results of the analysis of the budget (adequacy of fees, reserves, etc.), or why the analysis was not performed."] = " ".join(m_b.group(1).split())

    # Sync enriched sections into clean_section_data and unified_fields
    clean_section_data["Subject"] = subj
    clean_section_data["Neighborhood"] = nb
    clean_section_data["Project Information"] = proj_info
    clean_section_data["Project Analysis"] = proj_analysis
    clean_section_data["Unit Descriptions"] = unit_desc

    unified_fields["Subject"] = subj
    unified_fields["Neighborhood"] = nb
    unified_fields["Project Information"] = proj_info
    unified_fields["Project Analysis"] = proj_analysis
    unified_fields["Unit Descriptions"] = unit_desc
    unified_fields["PROJECT_INFO"] = proj_info
    unified_fields["PROJECT_ANALYSIS"] = proj_analysis
    unified_fields["UNIT_DESCRIPTIONS"] = unit_desc
