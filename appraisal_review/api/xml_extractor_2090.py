"""
Dedicated MISMO 2.6 XML enrichment module for Fannie Mae Form 2090
(Individual Cooperative Interest Appraisal Report).

Called from xml_extractor.py only when the detected form type is '2090' or '2090 + 1007',
keeping existing form-type logic untouched.
"""

from typing import Any, Dict, List
import xml.etree.ElementTree as ET


def _yn(val: Any) -> str:
    """Convert MISMO Y/N indicator to Yes/No, preserving empty/other strings."""
    s = str(val or "").strip()
    if s.upper() == "Y":
        return "Yes"
    if s.upper() == "N":
        return "No"
    return s


def _map_data_source_type(raw: str) -> str:
    mapping = {
        "ManagementAgent": "Management Agent",
        "CooperativeBoard": "Cooperative Board",
        "SponsorDeveloper": "Sponsor/Developer",
        "Developer": "Sponsor/Developer",
        "Other": "Other",
    }
    return mapping.get(raw, raw)


def _map_lien_priority(raw: str) -> str:
    mapping = {
        "FirstLien": "First",
        "SecondLien": "Second",
        "Other": "Other",
    }
    return mapping.get(raw, raw)


def _map_occupancy_type(raw: str) -> str:
    mapping = {
        "OwnerOccupied": "Owner Occupied",
        "DeveloperVacant": "Sponsor/Developer - Vacant",
        "DeveloperTenantMarketRent": "Sponsor/Developer - Tenant Occupied (Market Rent)",
        "DeveloperTenantRegulatedRent": "Sponsor/Developer - Tenant Occupied (Regulated Rent)",
        "InvestorVacant": "Investor Vacant",
        "InvestorTenantMarketRent": "Investor - Tenant Occupied (Market Rent)",
        "InvestorTenantRegulatedRent": "Investor - Tenant Occupied (Regulated Rent)",
    }
    return mapping.get(raw, raw)


def _extract_blanket_financing(proj_elem: ET.Element) -> List[Dict[str, str]]:
    """Extract Project Blanket Financing rows from PROPERTY/PROJECT/_BLANKET_FINANCING."""
    rows: List[Dict[str, str]] = []
    for bf in proj_elem.findall("_BLANKET_FINANCING"):
        a = bf.attrib
        rows.append({
            "Lien Priority": _map_lien_priority(a.get("LienPriorityType", "")),
            "Lien Type": a.get("LienDescription", ""),
            "Mortgage Balance": a.get("LiabilityUnpaidBalanceAmount", ""),
            "Balloon Mortgage": _yn(a.get("BalloonIndicator", "")),
            "Remaining Term": a.get("RemainingTermDescription", ""),
            "Monthly Payment": a.get("LiabilityMonthlyPaymentAmount", ""),
            "Interest Rate": a.get("CurrentInterestRate", ""),
            "Fixed/Variable Rate": a.get("RateType", ""),
            "Lien Holder": a.get("LienHolderName", ""),
        })
    return rows


def _extract_project_occupancy(proj_elem: ET.Element) -> List[Dict[str, str]]:
    """Extract Project Occupancy rows from PROPERTY/PROJECT/_OCCUPANCY."""
    rows: List[Dict[str, str]] = []
    total_units = 0
    for occ in proj_elem.findall("_OCCUPANCY"):
        a = occ.attrib
        cnt_str = (a.get("LivingUnitCount") or "").strip()
        try:
            total_units += int(float(cnt_str.replace(",", "")))
        except Exception:
            pass
        rows.append({
            "Unit Ownership and Occupancy": _map_occupancy_type(a.get("_Type", "")),
            "# of Units": cnt_str,
            "% of the Project": a.get("_Percent", ""),
        })
    if rows:
        rows.append({
            "Unit Ownership and Occupancy": "Total",
            "# of Units": str(total_units) if total_units else "",
            "% of the Project": "100.00" if total_units else "",
        })
    return rows


def _enrich_sales_grid_2090(root: ET.Element, sales_grid: Dict[str, Any]) -> None:
    """Add Form 2090-specific sales comparison fields to Subject and Comparable Sale dicts."""
    if not isinstance(sales_grid, dict):
        return

    comp_elems = root.findall(".//VALUATION_METHODS/SALES_COMPARISON/COMPARABLE_SALE")
    for comp in comp_elems:
        seq = (comp.attrib.get("PropertySequenceIdentifier") or "").strip()
        target_key = "Subject" if seq == "0" else f"Comparable Sale {seq}"
        target = sales_grid.get(target_key)
        if not isinstance(target, dict):
            continue

        # Price per Share
        pps = (comp.attrib.get("SalesPricePerOwnershipShareAmount") or "").strip()
        if pps:
            target["Price per Share"] = pps

        # Fix Unit # if LOCATION/@UnitIdentifier mistakenly holds City State Zip
        loc = comp.find("LOCATION")
        if loc is not None:
            st_addr = (loc.attrib.get("PropertyStreetAddress") or "").strip()
            unit_id = (loc.attrib.get("UnitIdentifier") or "").strip()
            csz = (loc.attrib.get("PropertyStreetAddress2") or "").strip()
            if unit_id and csz and unit_id == csz:
                # Try extracting unit from street address (e.g., "3 Edwards St, # 1F" or "1 Edwards St Apt 3C")
                import re
                m_u = re.search(r"(?:#|Apt\.?|Unit)\s*([A-Za-z0-9-]+)", st_addr, re.I)
                if m_u:
                    target["Unit #"] = m_u.group(1).strip()
                    target["Unit Number"] = m_u.group(1).strip()

        adj_map: Dict[str, Dict[str, str]] = {}
        for adj in comp.findall("SALE_PRICE_ADJUSTMENT"):
            atype = (adj.attrib.get("_Type") or "").strip()
            aother = (adj.attrib.get("_TypeOtherDescription") or "").strip()
            adesc = (adj.attrib.get("_Description") or "").strip()
            aamt = (adj.attrib.get("_Amount") or "").strip()
            key = aother if (atype == "Other" and aother) else atype
            if key:
                adj_map[key] = {"desc": adesc, "amt": aamt}

        def _set_grid_row(label: str, keys: List[str], sep: str = " / ") -> None:
            descs = [adj_map[k]["desc"] for k in keys if k in adj_map and adj_map[k]["desc"]]
            amts = [adj_map[k]["amt"] for k in keys if k in adj_map and adj_map[k]["amt"]]
            if descs and not target.get(label):
                target[label] = sep.join(descs) if len(descs) > 1 and len(set(descs)) > 1 else descs[0]
            if amts and not target.get(f"{label} Adjustment"):
                target[f"{label} Adjustment"] = amts[0]

        _set_grid_row("Project Size/# of Units", ["ProjectSize"])
        _set_grid_row("Floor Location", ["FloorLocation"])
        _set_grid_row("Monthly Maintenance Fee", ["MaintenanceFees", "MonthlyFacilityFee"])
        _set_grid_row("Project Amenities", ["CommonElements", "RecreationFacilities"])
        _set_grid_row("Project Security Features", ["ProjectSecurity", "SecurityFeatures"])
        _set_grid_row("Remodeling", ["RemodelKitchen", "RemodelBath"])


def apply_2090_xml_extraction(
    root: ET.Element,
    fields: Dict[str, Any],
    clean_data: Dict[str, Any],
) -> None:
    """
    Enrich extracted MISMO 2.6 fields and clean_data in-place with
    Fannie Mae Form 2090 (Cooperative) specific elements and attributes.
    """
    prop = root.find(".//PROPERTY")
    nb = root.find(".//PROPERTY/NEIGHBORHOOD")
    proj = root.find(".//PROPERTY/PROJECT")
    proj_analysis = root.find(".//PROPERTY/PROJECT/PROJECT_ANALYSIS")
    proj_car = root.find(".//PROPERTY/PROJECT/PROJECT_CAR_STORAGE")
    struct_elem = root.find(".//PROPERTY/STRUCTURE")
    struct_unit = root.find(".//PROPERTY/STRUCTURE/_UNIT")

    subject_sec = clean_data.get("Subject")
    if not isinstance(subject_sec, dict):
        subject_sec = {}
        clean_data["Subject"] = subject_sec

    nb_sec = clean_data.get("Neighborhood")
    if not isinstance(nb_sec, dict):
        nb_sec = {}
        clean_data["Neighborhood"] = nb_sec

    proj_info = clean_data.get("Project Information")
    if not isinstance(proj_info, dict):
        proj_info = {}
        clean_data["Project Information"] = proj_info

    proj_analysis_sec = clean_data.get("Project Analysis")
    if not isinstance(proj_analysis_sec, dict):
        proj_analysis_sec = {}
        clean_data["Project Analysis"] = proj_analysis_sec

    unit_desc = clean_data.get("Unit Descriptions")
    if not isinstance(unit_desc, dict):
        unit_desc = {}
        clean_data["Unit Descriptions"] = unit_desc

    # 1. Subject Cooperative Fields
    if struct_unit is not None:
        unit_id = (struct_unit.attrib.get("UnitIdentifier") or "").strip()
        if unit_id:
            subject_sec["Unit #"] = unit_id
            fields["Unit #"] = unit_id
        shares_unit = (struct_unit.attrib.get("_SharesCount") or "").strip()
        if shares_unit:
            proj_info["Number of shares attributable to the subject unit"] = shares_unit
            unit_desc["Number of shares attributable to the subject unit"] = shares_unit

    if prop is not None:
        lease_exp = (prop.attrib.get("LeaseExpirationDate") or "").strip()
        if lease_exp:
            subject_sec["Expiration Date of Proprietary Lease"] = lease_exp
            fields["Expiration Date of Proprietary Lease"] = lease_exp

    if proj is not None:
        phase_id = (proj.attrib.get("_PhaseIdentifier") or "").strip()
        if phase_id:
            subject_sec["Phase #"] = phase_id
            fields["Phase #"] = phase_id
        per_unit_fee = proj.find("_PER_UNIT_FEE")
        if per_unit_fee is not None:
            fee_amt = (per_unit_fee.attrib.get("_Amount") or "").strip()
            fee_per = (per_unit_fee.attrib.get("_PeriodType") or "").strip()
            if fee_amt:
                subject_sec["Monthly Maintenance Fee"] = fee_amt
                subject_sec["Monthly Maintenance Fee Period"] = fee_per or "Monthly"
                fields["Monthly Maintenance Fee"] = fee_amt

    # 2. Neighborhood Cooperative Market Acceptance
    if nb is not None:
        coop_acc = _yn(nb.attrib.get("_AcceptanceOfCooperativeOwnershipIndicator", ""))
        coop_acc_desc = (nb.attrib.get("_AcceptabilityOfCooperativeOwnershipDescription") or "").strip()
        if coop_acc:
            nb_sec["Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood?"] = coop_acc
        if coop_acc_desc:
            nb_sec["Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood? If No, describe"] = coop_acc_desc

    # 3. Cooperative Project Description & Information
    if struct_elem is not None:
        sa = struct_elem.attrib
        if sa.get("LivingUnitCount"):
            proj_info["# of Units"] = sa.get("LivingUnitCount", "")
        if sa.get("BuildingCount"):
            proj_info["# of Buildings"] = sa.get("BuildingCount", "")
        if sa.get("StoriesCount"):
            proj_info["# of Stories"] = sa.get("StoriesCount", "")
        if sa.get("BuildingStatusType"):
            proj_info["Existing/Proposed/Under Construction"] = sa.get("BuildingStatusType", "")
        if sa.get("PropertyStructureBuiltYear"):
            proj_info["Year Built"] = sa.get("PropertyStructureBuiltYear", "")
        for ef in struct_elem.findall("EXTERIOR_FEATURE"):
            et = (ef.attrib.get("_Type") or "").strip()
            ed = (ef.attrib.get("_Description") or "").strip()
            if et == "Condition" and ed:
                proj_info["Condition"] = ed
            elif et == "Walls" and ed:
                proj_info["Exterior Walls"] = ed
            elif et == "RoofSurface" and ed:
                proj_info["Roof Surface"] = ed
            elif et == "WindowType" and ed:
                proj_info["Window Type"] = ed

    if proj_car is not None:
        pca = proj_car.attrib
        if pca.get("_Description"):
            proj_info["Type of Parking"] = pca.get("_Description", "")
        gp_yn = _yn(pca.get("GuestParkingIndicator", ""))
        if gp_yn:
            proj_info["Guest Parking"] = gp_yn
        if pca.get("ParkingSpacesCount"):
            proj_info["Total # of Parking Spaces"] = pca.get("ParkingSpacesCount", "")
        if pca.get("_SpacesToUnitsRatioNumber"):
            proj_info["Ratio (spaces/units)"] = pca.get("_SpacesToUnitsRatioNumber", "")

    if proj is not None:
        pa = proj.attrib
        if pa.get("_DesignType") == "Other" and pa.get("_DesignTypeOtherDescription"):
            proj_info["Project Description"] = pa.get("_DesignTypeOtherDescription", "")
        if pa.get("PropertyCurrentUsageType"):
            usage_map = {
                "PrimaryResidence": "Principal Residence",
                "PrincipalResidence": "Principal Residence",
                "SecondHome": "Second Home or Recreational",
                "Investment": "Tenant",
                "Tenant": "Tenant",
            }
            proj_info["Project Primary Occupancy"] = usage_map.get(pa.get("PropertyCurrentUsageType", ""), pa.get("PropertyCurrentUsageType", ""))

        mgmt_type = pa.get("_ManagementType", "")
        mgmt_name = (pa.get("_ManagementAgentName") or "").strip()
        mgmt_map = {
            "ManagementAgent": "Management Agent",
            "CooperativeBoard": "Cooperative Board",
            "SponsorDeveloper": "Sponsor/Developer",
        }
        if mgmt_type or mgmt_name:
            proj_info["Cooperative Project Management"] = mgmt_map.get(mgmt_type, mgmt_type)
            proj_info["Management Company"] = mgmt_name

        master_assoc = _yn(pa.get("_PartOfMasterAssociationIndicator", ""))
        if master_assoc:
            proj_info["Is the cooperative project part of a master association?"] = master_assoc
        if pa.get("_MasterAssociationDescription"):
            proj_info["Master Association Description"] = pa.get("_MasterAssociationDescription", "")

        conv_ind = _yn(pa.get("_ConversionIndicator", ""))
        if conv_ind:
            proj_info["Was the project created by the conversion of existing building(s) into a cooperative?"] = conv_ind
        if pa.get("_ConversionOriginalUseDescription"):
            proj_info["Conversion Original Use and Date"] = pa.get("_ConversionOriginalUseDescription", "")

        comm_ind = _yn(pa.get("_CommercialSpaceIndicator", ""))
        if comm_ind:
            proj_info["Is there any commercial space in the project?"] = comm_ind
        if pa.get("CommercialSpaceDescription"):
            proj_info["Commercial Space Description"] = pa.get("CommercialSpaceDescription", "")

        if pa.get("_CommonElementsDescription"):
            proj_info["Describe the project amenities (including security features, recreational facilities, etc.)."] = pa.get("_CommonElementsDescription", "")
        comp_ind = _yn(pa.get("_CommonElementsCompletedIndicator", ""))
        if comp_ind:
            proj_info["Are the units and project amenities typical and complete?"] = comp_ind
        if pa.get("_CommonElementsStatusDescription"):
            proj_info["Units and Amenities Incomplete Description"] = pa.get("_CommonElementsStatusDescription", "")
        if pa.get("_ConditionAndQualityDescription"):
            proj_info["Describe the condition of the project and quality of construction."] = pa.get("_ConditionAndQualityDescription", "")

        ds_type = _map_data_source_type(pa.get("_DataSourceType", ""))
        ds_desc = (pa.get("DataSourceDescription") or "").strip()
        if ds_type:
            proj_info["Data Source Type"] = ds_type
        if ds_desc:
            proj_info["Data source(s) for project information"] = ds_desc

        if pa.get("_TotalSharesCount"):
            proj_info["Number of shares issued and outstanding for the Cooperative Corporation"] = pa.get("_TotalSharesCount", "")
        if pa.get("_PerUnitFinancingAmount"):
            proj_info["Pro-rata share of the project blanket financing attributable to the subject unit"] = pa.get("_PerUnitFinancingAmount", "")
        if pa.get("_PerUnitLienAmount"):
            proj_info["Pro-rata share of each lien attributable to the subject unit"] = pa.get("_PerUnitLienAmount", "")

        dev_ctrl = _yn(pa.get("_DeveloperControlsProjectManagementIndicator", ""))
        if dev_ctrl:
            proj_info["Is the Sponsor/Developer in Control of the Cooperative Corporation?"] = dev_ctrl

        dev_conc = _yn(pa.get("_DeveloperTransferConcessionsIndicator", ""))
        if dev_conc:
            proj_info["Is the Sponsor/Developer offering any types of sales or financing concessions (such as a maintenance fee rebate or credit, etc.) with the transfer of units in the project?"] = dev_conc
        if pa.get("_DeveloperTransferConcessionsDescription"):
            proj_info["Sponsor/Developer Concessions Description"] = pa.get("_DeveloperTransferConcessionsDescription", "")

        leased_fac = _yn(pa.get("_CommonElementsLeasedIndicator", ""))
        if leased_fac:
            proj_info["Are any of the project facilities leased to or by the Cooperative Corporation?"] = leased_fac
        if pa.get("_CommonElementsLeasedDescription"):
            proj_info["Leased Facilities Description"] = pa.get("_CommonElementsLeasedDescription", "")

        tax_abate = _yn(pa.get("_TaxAbatementsOrExemptionsIndicator", ""))
        if tax_abate:
            proj_info["Is the subject property the recipient of any tax abatements or exemptions?"] = tax_abate
        if pa.get("_TaxAbatementsOrExemptionsDescription"):
            proj_info["Tax Abatements or Exemptions Description"] = pa.get("_TaxAbatementsOrExemptionsDescription", "")

        flip_tax = _yn(pa.get("_StockTransferFeeIndicator", ""))
        if flip_tax:
            proj_info["Are any of the units in the project subject to a stock transfer fee (such as waiver of options fees, flip taxes, etc.)?"] = flip_tax
        if pa.get("_StockTransferFeeDescription"):
            proj_info["Stock Transfer Fee Description"] = pa.get("_StockTransferFeeDescription", "")

        delinq = (pa.get("OwnersWithinProjectMoreThanTwoMonthsDelinquentCount") or "").strip()
        if delinq:
            proj_info["How many owners of units in the project are two or more months delinquent in the payment of their financial obligations to the Cooperative Corporation?"] = delinq

        conc_own = _yn(pa.get("_ConcentratedOwnershipIndicator", ""))
        if conc_own:
            proj_info["Does any single entity (the same individual, investor group, partnership, or corporation, as well as the developer or sponsor) own more than 10% of the stock or shares in the Cooperative Corporation and the related occupancy rights?"] = conc_own
        if pa.get("_ConcentratedOwnershipDescription"):
            proj_info["10% Ownership Description"] = pa.get("_ConcentratedOwnershipDescription", "")

        # Blanket Financing & Occupancy tables
        blanket_rows = _extract_blanket_financing(proj)
        if blanket_rows:
            clean_data["PROJECT_BLANKET_FINANCING"] = blanket_rows
            fields["PROJECT_BLANKET_FINANCING"] = blanket_rows

        occ_rows = _extract_project_occupancy(proj)
        if occ_rows:
            clean_data["PROJECT_OCCUPANCY"] = occ_rows
            fields["PROJECT_OCCUPANCY"] = occ_rows

    # 4. Project Analysis Cooperative Fields
    if proj_analysis is not None:
        paa = proj_analysis.attrib
        ground_rent = _yn(paa.get("_GroundRentIndicator", ""))
        if ground_rent:
            proj_info["Is the project subject to ground rent?"] = ground_rent
        if paa.get("_GroundRentAmount"):
            proj_info["Ground Rent $ per year"] = paa.get("_GroundRentAmount", "")
        if paa.get("_GroundRentDescription"):
            proj_info["Ground Rent Terms and Conditions"] = paa.get("_GroundRentDescription", "")

        budget_ind = _yn(paa.get("_BudgetAnalyzedIndicator", ""))
        budget_comm = (paa.get("_BudgetAnalysisComment") or "").strip()
        if budget_ind or budget_comm:
            proj_analysis_sec["I did did not analyze the cooperative project budget for the current year. Explain the results of the analysis of the budget (adequacy of fees, reserves, etc.), or why the analysis was not performed."] = (
                f"{'Did' if budget_ind == 'Yes' else 'Did Not'}: {budget_comm}".strip(": ")
                if budget_ind else budget_comm
            )

        add_fee_ind = _yn(paa.get("_AdditionalFacilitiesFeeIndicator", ""))
        if add_fee_ind:
            proj_info["Are there fees, other than regular monthly maintenance fees or monthly assessments, such as special assessments, etc. for use of facilities?"] = add_fee_ind
        if paa.get("_AdditionalFacilitiesFeeDescription"):
            proj_info["Additional Facilities Fee Description"] = paa.get("_AdditionalFacilitiesFeeDescription", "")

        util_typical = _yn(paa.get("_UnitChargesIncludeUtilitiesIndicator", ""))
        if util_typical:
            unit_desc["Is it typical to have these utilities included in the unit charge for projects in the market area?"] = util_typical

        mkt_diff = _yn(paa.get("_CharacteristicsAffectMarketabilityIndicator", ""))
        mkt_diff_desc = (paa.get("CharacteristicsAffectMarketabilityDescription") or "").strip()
        if mkt_diff:
            unit_desc["Is there any information known to the appraiser about the project that could make its marketability different than other properties in its market area?"] = mkt_diff
        if mkt_diff_desc:
            unit_desc["Marketability Difference Description"] = mkt_diff_desc
            unit_desc["Does the project generally conform to the neighborhood (style, condition, quality of construction, remodeling, appeal to market, etc.)?"] = "Yes" if "conform" in mkt_diff_desc.lower() and "not conform" not in mkt_diff_desc.lower() else ""

    # 5. Enrich Sales Grid for Form 2090
    for sg_key in ("Sales Grid", "SALES_GRID"):
        sg = clean_data.get(sg_key) or fields.get(sg_key)
        if isinstance(sg, dict):
            _enrich_sales_grid_2090(root, sg)

    # Sync alias keys
    clean_data["SUBJECT"] = subject_sec
    clean_data["NEIGHBORHOOD"] = nb_sec
    clean_data["PROJECT_INFO"] = proj_info
    clean_data["PROJECT_ANALYSIS"] = proj_analysis_sec
    clean_data["UNIT_DESCRIPTIONS"] = unit_desc
    fields["PROJECT_INFO"] = proj_info
    fields["PROJECT_ANALYSIS"] = proj_analysis_sec
    fields["UNIT_DESCRIPTIONS"] = unit_desc
