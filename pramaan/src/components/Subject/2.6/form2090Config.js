/**
 * Dedicated configuration for Fannie Mae Form 2090
 * (Individual Cooperative Interest Appraisal Report).
 */

export const HIDDEN_SECTIONS_2090 = [
  'comparable-rental-data',
  'subject-rent-schedule',
  'rent-schedule-section',
  'improvements-section',
  'site-section',
  'rent-schedule-reconciliation-section',
  'pud-info-section',
  'sales-history-section',
  'cost-approach-section',
];

export const HIDDEN_SECTIONS_2090_1007 = [
  'comparable-rental-data',
  'subject-rent-schedule',
  'improvements-section',
  'site-section',
  'pud-info-section',
  'sales-history-section',
  'cost-approach-section',
];

export const SUBJECT_EXTRA_FIELDS_2090 = [
  'Unit #',
  'Phase #',
  'Expiration Date of Proprietary Lease',
  'Monthly Maintenance Fee',
];

export const HIDDEN_SUBJECT_FIELDS_2090 = [
  '1004MC Addendum',
  'USPAP / Appraisal and Report Identification',
  'UAD Pages Present in the Report',
  'Statement of Assumptions and Limiting Conditions',
  "Appraiser's Certification",
];

export const NEIGHBORHOOD_EXTRA_FIELDS_2090 = [
  'Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood?',
  'Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood? If No, describe',
];

export const COOP_PROJECT_INFO_EXTRA_FIELDS = [
  'Data Source Type',
  'Number of shares issued and outstanding for the Cooperative Corporation',
  'Number of shares attributable to the subject unit',
  'Pro-rata share of the project blanket financing attributable to the subject unit',
  'Pro-rata share of each lien attributable to the subject unit',
  'Is the Sponsor/Developer in Control of the Cooperative Corporation?',
  'Is the Sponsor/Developer offering any types of sales or financing concessions (such as a maintenance fee rebate or credit, etc.) with the transfer of units in the project?',
  'Sponsor/Developer Concessions Description',
  'Is the project subject to ground rent?',
  'Ground Rent $ per year',
  'Ground Rent Terms and Conditions',
  'Are any of the project facilities leased to or by the Cooperative Corporation?',
  'Leased Facilities Description',
  'Is the subject property the recipient of any tax abatements or exemptions?',
  'Tax Abatements or Exemptions Description',
  'Are any of the units in the project subject to a stock transfer fee (such as waiver of options fees, flip taxes, etc.)?',
  'Stock Transfer Fee Description',
  'How many owners of units in the project are two or more months delinquent in the payment of their financial obligations to the Cooperative Corporation?',
  'Does any single entity (the same individual, investor group, partnership, or corporation, as well as the developer or sponsor) own more than 10% of the stock or shares in the Cooperative Corporation and the related occupancy rights?',
  '10% Ownership Description',
];

export const COOP_PROJECT_ANALYSIS_FIELDS = [
  'I did did not analyze the cooperative project budget for the current year. Explain the results of the analysis of the budget (adequacy of fees, reserves, etc.), or why the analysis was not performed.',
];

export const COOP_UNIT_DESCRIPTION_EXTRA_FIELDS = [
  'Is there any information known to the appraiser about the project that could make its marketability different than other properties in its market area?',
  'Marketability Difference Description',
  'Does the project generally conform to the neighborhood (style, condition, quality of construction, remodeling, appeal to market, etc.)?',
  'Is it typical to have these utilities included in the unit charge for projects in the market area?',
  'Number of shares attributable to the subject unit',
];

export const SALES_GRID_ROWS_2090 = [
  { label: 'Address', valueKey: 'Address', subjectValueKey: 'Property Address' },
  { label: 'Unit #', valueKey: 'Unit #', subjectValueKey: 'Unit #' },
  { label: 'Project Name', valueKey: 'Project Name', subjectValueKey: 'Project Name', usePre: true },
  { label: 'Proximity to Subject', valueKey: 'Proximity to Subject' },
  { label: 'Sale Price', valueKey: 'Sale Price' },
  { label: 'Sale Price/Gross Liv. Area', valueKey: 'Sale Price/Gross Liv. Area' },
  { label: 'Price per Share', valueKey: 'Price per Share' },
  { label: 'Data Source(s)', valueKey: 'Data Source(s)' },
  { label: 'Verification Source(s)', valueKey: 'Verification Source(s)' },
  { label: 'Sales or Financing Concessions', valueKey: 'Sales or Financing Concessions', adjustmentKey: 'Sales or Financing Concessions Adjustment' },
  { label: 'Date of Sale/Time', valueKey: 'Date of Sale/Time', adjustmentKey: 'Date of Sale/Time Adjustment' },
  { label: 'Location', valueKey: 'Location', adjustmentKey: 'Location Adjustment' },
  { label: 'Project Size/# of Units', valueKey: 'Project Size/# of Units', adjustmentKey: 'Project Size/# of Units Adjustment' },
  { label: 'View', valueKey: 'View', adjustmentKey: 'View Adjustment' },
  { label: 'Floor Location', valueKey: 'Floor Location', adjustmentKey: 'Floor Location Adjustment' },
  { label: 'Monthly Maintenance Fee', valueKey: 'Monthly Maintenance Fee', adjustmentKey: 'Monthly Maintenance Fee Adjustment' },
  { label: 'Project Amenities (Rec. Facilities, etc.)', valueKey: 'Project Amenities', adjustmentKey: 'Project Amenities Adjustment' },
  { label: 'Project Security Features', valueKey: 'Project Security Features', adjustmentKey: 'Project Security Features Adjustment' },
  { label: 'Design (Style)', valueKey: 'Design (Style)', adjustmentKey: 'Design (Style) Adjustment' },
  { label: 'Quality of Construction', valueKey: 'Quality of Construction', adjustmentKey: 'Quality of Construction Adjustment' },
  { label: 'Actual Age', valueKey: 'Actual Age', adjustmentKey: 'Actual Age Adjustment' },
  { label: 'Condition', valueKey: 'Condition', adjustmentKey: 'Condition Adjustment' },
  { label: 'Remodeling (Kitchen, Baths, etc.)', valueKey: 'Remodeling', adjustmentKey: 'Remodeling Adjustment' },
  { label: 'Total Rooms', valueKey: 'Total Rooms' },
  { label: 'Bedrooms', valueKey: 'Bedrooms', adjustmentKey: 'Bedrooms Adjustment' },
  { label: 'Baths', valueKey: 'Baths', adjustmentKey: 'Baths Adjustment' },
  { label: 'Above Grade Room Count', valueKey: 'Above Grade Room Count' },
  { label: 'Gross Living Area', valueKey: 'Gross Living Area', adjustmentKey: 'Gross Living Area Adjustment' },
  { label: 'Basement & Finished', valueKey: 'Basement Description', adjustmentKey: 'Basement Description Adjustment' },
  { label: 'Rooms Below Grade', valueKey: 'Basement Finished Rooms', adjustmentKey: 'Basement Finished Rooms Adjustment' },
  { label: 'Functional Utility', valueKey: 'Functional Utility', adjustmentKey: 'Functional Utility Adjustment' },
  { label: 'Heating/Cooling', valueKey: 'Heating/Cooling', adjustmentKey: 'Heating/Cooling Adjustment' },
  { label: 'Energy Efficient Items', valueKey: 'Energy Efficient Items', adjustmentKey: 'Energy Efficient Items Adjustment' },
  { label: 'Garage/Carport', valueKey: 'Garage/Carport', adjustmentKey: 'Garage/Carport Adjustment' },
  { label: 'Porch/Patio/Deck', valueKey: 'Porch/Patio/Deck', adjustmentKey: 'Porch/Patio/Deck Adjustment' },
  { label: 'Net Adjustment (Total)', valueKey: 'Net Adjustment (Total)' },
  { label: 'Adjusted Sale Price of Comparable', valueKey: 'Adjusted Sale Price of Comparable' },
];
