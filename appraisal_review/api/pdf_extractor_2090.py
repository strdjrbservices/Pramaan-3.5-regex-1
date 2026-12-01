"""
Dedicated AI/LLM PDF extraction configuration for Fannie Mae Form 2090
(Individual Cooperative Interest Appraisal Report).
"""

FORM_2090_CATEGORIES = [
    "SUBJECT",
    "CONTRACT",
    "NEIGHBORHOOD",
    "PROJECT_SITE",
    "PROJECT_INFO",
    "PROJECT_ANALYSIS",
    "UNIT_DESCRIPTIONS",
    "PRIOR_SALE_HISTORY",
    "SALES_GRID",
    "CONDO_FORECLOSURE",
    "SALES_TRANSFER",
    "INFO_OF_SALES",
    "RECONCILIATION",
    "INCOME_APPROACH",
    "CONDO",
    "MARKET_CONDITIONS",
    "CERTIFICATION",
]

FORM_2090_1007_CATEGORIES = FORM_2090_CATEGORIES + [
    "RENT_SCHEDULE_GRID",
    "RENT_SCHEDULE_RECONCILIATION",
]

FORM_2090_INSTRUCTIONS = (
    "\n--- Form 2090 (Individual Cooperative Interest Appraisal Report) Instructions ---\n"
    "1. Identify Form 2090 / Individual Cooperative Interest Appraisal Report as '2090' (or '2090 + 1007' if a 1007 Rent Schedule is attached).\n"
    "2. In SUBJECT, extract 'Unit #', 'Project Name', 'Phase #', 'Expiration Date of Proprietary Lease', 'Monthly Maintenance Fee', and 'Special Assessments'.\n"
    "3. In NEIGHBORHOOD, extract 'Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood?' (Yes/No and description if No).\n"
    "4. In PROJECT_INFO / PROJECT_ANALYSIS / UNIT_DESCRIPTIONS, extract Cooperative Corporation shares issued/outstanding, subject unit shares, pro-rata share of blanket financing, pro-rata share of each lien, Sponsor/Developer control, concessions, ground rent, leased facilities, tax abatements/exemptions, stock transfer/flip tax fees, 2+ month delinquent owners count, >10% single-entity ownership, Project Blanket Financing table rows, and Project Occupancy table rows.\n"
    "5. In SALES_GRID, extract 'Price per Share', 'Project Size/# of Units', 'Floor Location', 'Monthly Maintenance Fee', 'Project Amenities', 'Project Security Features', and 'Remodeling (Kitchen, Baths, etc.)' for Subject and all Comparable Sales.\n"
)
