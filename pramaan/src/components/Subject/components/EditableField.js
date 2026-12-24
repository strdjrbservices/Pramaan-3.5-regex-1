import React from 'react';
import { checkContractFieldsMandatory, checkFinancialAssistanceInconsistency, checkContractAnalysisConsistency, checkYesNoOnly, checkContractPriceVsFinalValue, checkContractPriceVsValueComment, checkContractDateVsAsOfDate } from '../../../validations/contractValidation';
import { checkTaxYear, checkRETaxes, checkSpecialAssessments, checkPUD, checkHOA, checkHOAFrequency, checkOfferedForSale, checkReportDataSourceOfferingPriceDate, checkAnsi, checkFullAddressConsistency, checkPresence, checkAssignmentTypeConsistency, checkSubjectFieldsNotBlank, checkFhaCaseNo, checkOccupancy, checkPriorServicesDisclosure, checkAduFileCheck } from '../../../validations/subjectValidation';
import { checkZoning, checkNonconformingComment, checkZoningDescription, checkSpecificZoningClassification, checkHighestAndBestUse, checkFemaInconsistency, checkFemaFieldsConsistency, checkSiteSectionBlank, checkArea, checkYesNoWithComment, checkUtilities } from '../../../validations/siteValidation';
import { checkVersion1UtilitySubfields, checkZoningClassificationDescription, checkSiteSizesConsistency, checkVersion1EffectiveDatesConsistency, checkAboveGradeFinishedAreaConsistency, checkYearBuiltConsistency, checkAppraiserNameConsistency, checkVersion1ComparableListingStatusConsistency, checkVersion1ComparableTransferTermsConsistency, checkVersion1YearBuiltAdjustmentConsistency, checkVersion1ConstructionMethodAdjustmentConsistency, checkVersion1SiteSizeAdjustmentConsistency, checkVersion1LocationAdjustmentConsistency, checkVersion1AttachedDetachedAdjustmentConsistency, checkVersion1HeatingAdjustmentConsistency, checkVersion1AmenitiesAdjustmentConsistency, checkVersion1QualityConditionConsistency, checkVersion1AreaAdjustmentConsistency, checkVersion1OverallQualityConditionAdjustmentConsistency, checkVersion1VehicleStorageAdjustmentConsistency, checkVersion1ContractDateAdjustmentConsistency, checkVersion1ContractVsSaleDate, checkVersion1BathroomsAdjustmentConsistency } from '../Version1/version1Validation';
import { checkHousingPriceAndAge, checkPredominantPriceVsIndicatedValue, checkNeighborhoodUsageConsistency, checkSingleChoiceFields, checkNeighborhoodBoundaries, checkNeighborhoodFieldsNotBlank, checkOtherLandUseComment, checkOtherLandUse, checkSearchCriteriaDescription, checkNeighborhoodListPricesConsistency, checkNeighborhoodSalePricesConsistency, checkLocation, checkBuiltUp, checkGrowth, checkPropertyValues, checkDemandSupply } from '../../../validations/neighborhoodValidation';
import { checkUnits, checkAccessoryUnit, checkNumberOfStories, checkPropertyType, checkConstructionStatusAndReconciliation, checkExistingProposedUnderConst, checkDesignStyle, checkSubjectDesignStyleConsistency, checkYearBuilt, checkEffectiveAge, checkAdditionalFeatures, checkPhysicalDeficienciesImprovements, checkNeighborhoodConformity, checkFoundationType, checkBasementDetails, checkEvidenceOf, checkMaterialCondition, checkHeatingFuel, checkCarStorage, checkImprovementsFieldsNotBlank, checkAduSalesGridPresence, checkAduGridCell, isAduLabel, checkAdditionsOrModifications, checkManufacturedHomeConditionalField } from '../../../validations/improvementsValidation';
import { checkComparableAddressDuplicates, checkConditionAdjustment, checkBedroomsAdjustment, checkBathsAdjustment, checkQualityOfConstructionAdjustment, checkProximityToSubject, checkSiteAdjustment, checkGrossLivingAreaAdjustment, checkSubjectAddressInconsistency, checkDesignStyleAdjustment, checkFunctionalUtilityAdjustment, checkEnergyEfficientItemsAdjustment, checkPorchPatioDeckAdjustment, checkHeatingCoolingAdjustment, checkDataSourceDOM, checkActualAgeAdjustment, checkLeaseholdFeeSimpleConsistency, checkDateOfSale, checkLocationConsistency, checkSalePrice, checkSubjectAgeConsistency, checkViewAdjustment, checkCompSalePriceBracketing, checkCompAdjustedSalePriceBracketing, checkSalesConcessions, checkSalesConcessionsAdjustment, checkBasementAdjustment, checkGrossLivingAreaBracketing, checkSiteBracketing, checkBasementAreaBracketing, checkBasementFinishedAreaBracketing, checkGarageCarportAdjustment, checkGarageCarportBracketing, checkCompSalePriceWithinNeighborhoodRange, checkExtraSalesGridFieldAdjustment, checkVerificationSources } from '../../../validations/salesComparisonValidation';
import { checkFinalValueConsistency, checkCostApproachDeveloped, checkAppraisalCondition, checkAsOfDate, checkFinalValueBracketing, checkReconciliationFieldsNotBlank, checkFiveValuesConsistency, checkEffectiveDatesConsistency, checkPropertyQualityConsistency, checkPropertyConditionConsistency, checkHbuConsistency, checkCostApproachConsistency, checkAttachmentTypeConsistency, checkPropertyRightsConsistency, checkAppraiserCredentialLevelConsistency } from '../../../validations/reconciliationValidation';
import { checkLenderAddressInconsistency, checkLenderNameInconsistency, checkUnpaidLender, checkLenderClientFastappName, checkAppraiserFieldsNotBlank, checkLicenseNumberConsistency as checkAppraiserLicenseConsistency, checkDateGreaterThanToday, checkClientNameHtmlConsistency, checkClientAddressHtmlConsistency, checkBorrowerHtmlConsistency, checkAppraiserVendorNameConsistency, checkSupervisoryAppraiserFields, checkAppraiserLicenseGroup, checkUspapReportingOption, checkReasonableExposureTime, checkAppraiserInspection, checkSignatureDateVsEffectiveDate, checkUadAndCertificationAddenda } from '../../../validations/appraiserLenderValidation';
import { checkCostNew, checkSourceOfCostData, checkIndicatedValueByCostApproach, checkCostApproachFieldsNotBlank, checkOpinionOfSiteValue, checkRemainingEconomicLife, checkBplCostApproachReplication, checkCostApproachGlaConsistency } from '../../../validations/costApproachValidation';
import { checkResearchHistory, checkSubjectPriorSales, checkComparablePriorSales, checkDataSourceNotBlank, checkEffectiveDateIsCurrentYear, checkSubjectPriorSaleDate, checkCompPriorSaleDate, checkPriorSalePrice } from '../../../validations/salesHistoryValidation';
import { checkStateRequirements } from '../../../validations/stateValidation';
import { check1025SubjectUnitBreakdownConsistency, check1025UnitBreakdownBaAdjustment } from '../../../validations/form1025Validation';
import { checkLenderAddressInconsistency as checkLenderAddressHtmlInconsistency, checkSubjectLenderNameVsHtml, checkBorrowerNameVsHtml, checkTransactionTypeHtmlConsistency, checkAppraisalTypeHtmlConsistency, checkCountyHtmlConsistency, checkPropertyAddressHtmlConsistency, checkFhaCaseNumberHtmlConsistency } from '../../../validations/htmldatavaliadtion';
import {
  checkLeaseDates,
  checkOtherBasement,
  checkRentOtherBasementAdjustment,
  checkSubjectMonthlyRental,
  checkSubjectUtilities,
  checkSubjectFurniture,
  checkSubjectAdjustedMonthlyRent,
  checkRentSubjectDesignStyleConsistency,
  checkRentDesignAppealAdjustment,
  checkRentSubjectLocationViewConsistency,
  checkRentLocationViewAdjustment,
  checkRentSubjectAgeConsistency,
  checkRentAgeAdjustment,
  checkRentSubjectConditionConsistency,
  checkRentConditionAdjustment,
  checkRentSubjectRoomCountConsistency,
  checkRentRoomCountAdjustment,
  checkRentSubjectGrossLivingAreaConsistency,
  checkRentGrossLivingAreaAdjustment,
  checkRentSubjectOtherConsistency,
  checkRentOtherAdjustment,
  checkMinimumRentalComparables,
  checkRentalComparableAddressDuplicates,
  checkRentScheduleToBeBracketing,
  checkCompIndicatedMonthlyMarketRentBracketing,
  checkRentProximityToSubject
} from '../../../validations/rentScheduleValidation';
import { checkIncomeApproachFieldsNotBlank, checkIncomeApproach1007Required, INCOME_APPROACH_1007_REQUIRED_FIELDS } from '../../../validations/incomeApproachValidation';
import { checkPudInformationFieldsNotBlank, checkPudControlAndFees } from '../../../validations/pudInformationValidation';
import { checkMarketConditionsFieldsNotBlank } from '../../../validations/marketConditionsValidation';
import { checkProjectInfoFieldsNotBlank, checkCondoForeclosureFieldsNotBlank, checkProjectAndPropertyCondition, checkProjectUnitsConsistency, checkProjectUnitsBreakdownSum, findCondoConditionalConfig, PROJECT_INFO_FIELDS_TO_CHECK } from '../../../validations/form1073Validation';
import { checkProjectAnalysisFieldsNotBlank, findProjectAnalysisConditionalConfig, PROJECT_ANALYSIS_FIELDS_TO_CHECK } from '../../../validations/projectAnalysisValidation';
import { checkUnitDescriptionsFieldsNotBlank, checkUnitChargeCalculation, UNIT_DESCRIPTIONS_FIELDS_TO_CHECK } from '../../../validations/unitDescriptionsValidation';
import { checkProjectSiteFieldsNotBlank } from '../../../validations/projectSiteValidation';
import { checkPriorSaleHistoryFieldsNotBlank, checkSubjectPriorSaleValueIncrease, PRIOR_SALE_HISTORY_FIELDS_TO_CHECK } from '../../../validations/priorSaleHistoryValidation';
import { checkInfoOfSalesFieldsNotBlank } from '../../../validations/infoOfSalesValidation';
import { checkRentScheduleAsOfDateConsistency, checkRentScheduleToBeAmountConsistency, checkIncomeApproachIndicatedValueConsistency, checkCostApproachMatchConsistency } from '../../../validations/form1004And1007Validation';
import { checkDisallowedPhrases } from '../../../validations/generalValidation';
import { Tooltip, IconButton } from '@mui/material';
import { PlaylistAdd as PlaylistAddIcon, CheckCircle as CheckCircleIcon } from '@mui/icons-material';

export const HighlightKeywords = ({ text, keywords }) => {
  if (!keywords || !text) {
    return text;
  }
  const regex = new RegExp(`(${keywords.join('|')})`, 'gi');
  const parts = text.split(regex);

  return (
    <span>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} style={{ backgroundColor: '#91ff00ff', color: '#000000', padding: '1px 3px', borderRadius: '3px' }}>{part}</span>
        ) : (
          part
        )
      )}
    </span>
  );
};

export const EditableField = ({ fieldPath, value, onDataChange, editingField, setEditingField, usePre, isMissing, inputClassName, inputStyle, valueStyle, isEditable = true, isAdjustment, allData, saleName, manualValidations, handleManualValidation, revisionHandlers = {}, customValidation, showBlankValidation = false, disableValidation = false, prefix, suffix }) => {
  isMissing = false;
  const [internalEditing, setInternalEditing] = React.useState(false);
  const [isExpanded, setIsExpanded] = React.useState(false);
  const isFieldEditable = isEditable !== false;
  const isControlled = setEditingField !== undefined;
  const isEditing = isFieldEditable && (
    isControlled
      ? (Boolean(editingField) && JSON.stringify(editingField) === JSON.stringify(fieldPath))
      : internalEditing
  );

  const setEditing = (val) => {
    if (setEditingField) {
      setEditingField(val);
    }
    setInternalEditing(Boolean(val));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !usePre) {
      setEditing(null);
      if (onDataChange) onDataChange(fieldPath, e.target.value);

    } else if (e.key === 'Escape') {
      setEditing(null);
    }
  };

  const handleContainerClick = () => {
    if (!isEditing && isFieldEditable) {
      setEditing(fieldPath);
    }
  };

  const formTypeVal = allData ? (allData.formType || allData['From Type'] || '') : '';

  const validationRegistry = {
    // Site Validations
    'Zoning Compliance': [checkZoning],
    'Legal Nonconforming (Grandfathered Use) comment': [checkNonconformingComment],
    'Legal Nonconforming comment': [checkNonconformingComment],
    'Nonconforming comment': [checkNonconformingComment],
    'Zoning Compliance comment': [checkNonconformingComment],
    'Zoning Description': [checkZoningDescription],
    'Specific Zoning Classification': [checkSpecificZoningClassification],
    'Zoning Classification Description': [checkZoningClassificationDescription],
    'Classification Code Description': [checkZoningClassificationDescription],
    'Is the highest and best use of subject property as improved (or as proposed per plans and specifications) the present use?': [checkHighestAndBestUse],
    'FEMA Special Flood Hazard Area': [checkFemaInconsistency, checkFemaFieldsConsistency],
    'FEMA Flood Zone': [checkFemaInconsistency, checkFemaFieldsConsistency],
    'FEMA Map #': [checkFemaInconsistency, checkFemaFieldsConsistency],
    'FEMA Map Date': [checkFemaInconsistency, checkFemaFieldsConsistency],
    'Dimensions': [checkSiteSectionBlank],
    'Shape': [checkSiteSectionBlank],
    'View': [checkSiteSectionBlank, checkViewAdjustment], 'View Adjustment': [checkViewAdjustment],
    'Area': [checkArea],

    'Are the utilities and off-site improvements typical for the market area?': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Are the utilities and off-site improvements typical for the market area?', wantedValue: 'yes', unwantedValue: 'no' })],
    'Are the utilities and off-site improvements typical for the market area? If No, describe': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Are the utilities and off-site improvements typical for the market area? If No, describe', wantedValue: 'yes', unwantedValue: 'no' })],
    'Are there any adverse site conditions or external factors (easements, encroachments, environmental conditions, land uses, etc.)? If Yes, describe': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Are there any adverse site conditions or external factors (easements, encroachments, environmental conditions, land uses, etc.)? If Yes, describe', wantedValue: 'no', unwantedValue: 'yes' })],
    'Are there any adverse site conditions or external factors (easements, encroachments, environmental conditions, land uses, etc.)? Yes No If Yes, describe': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Are there any adverse site conditions or external factors (easements, encroachments, environmental conditions, land uses, etc.)? Yes No If Yes, describe', wantedValue: 'no', unwantedValue: 'yes' })],
    'Are there any adverse site conditions or external factors (easements, encroachments, environmental conditions, land uses, etc.)?': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Are there any adverse site conditions or external factors (easements, encroachments, environmental conditions, land uses, etc.)?', wantedValue: 'no', unwantedValue: 'yes' })],
    'Is the site size, shape and topography generally conforming to and acceptable in the market area? Yes No If No, explain': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Is the site size, shape and topography generally conforming to and acceptable in the market area? Yes No If No, explain', wantedValue: 'yes', unwantedValue: 'no' })],
    'Is the site size, shape and topography generally conforming to and acceptable in the market area?': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Is the site size, shape and topography generally conforming to and acceptable in the market area?', wantedValue: 'yes', unwantedValue: 'no' })],
    'Is there adequate vehicular access to the subject property? Yes No If No, describe': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Is there adequate vehicular access to the subject property? Yes No If No, describe', wantedValue: 'yes', unwantedValue: 'no' })],
    'Is there adequate vehicular access to the subject property?': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Is there adequate vehicular access to the subject property?', wantedValue: 'yes', unwantedValue: 'no' })],
    'Is the street properly maintained? Yes No If No, describe': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Is the street properly maintained? Yes No If No, describe', wantedValue: 'yes', unwantedValue: 'no' })],
    'Is the street properly maintained?': [(field, text, data) => checkYesNoWithComment(field, text, data, { name: 'Is the street properly maintained?', wantedValue: 'yes', unwantedValue: 'no' })],
    'Do the Wind, Roof Load, and Thermal Zones meet the minimum HUD requirements for the location of the subject property? Yes No If No, explain': [checkManufacturedHomeConditionalField],
    'Do the Wind, Roof Load, and Thermal Zones meet the minimum HUD requirements for the location of the subject property?': [checkManufacturedHomeConditionalField],
    'Wind, Roof Load, and Thermal Zones Explanation': [checkManufacturedHomeConditionalField],
    'Meets HUD Requirements For Location Description': [checkManufacturedHomeConditionalField],

    'Is the manufactured home attached to a permanent foundation system? Yes No If No, describe the foundation sytem and the manner of attachment.': [checkManufacturedHomeConditionalField],
    'Is the manufactured home attached to a permanent foundation system? Yes No If No, describe the foundation system and the manner of attachment.': [checkManufacturedHomeConditionalField],
    'Is the manufactured home attached to a permanent foundation system?': [checkManufacturedHomeConditionalField],
    'Permanent Foundation': [checkManufacturedHomeConditionalField],
    'Attached to Permanent Foundation': [checkManufacturedHomeConditionalField],
    'If No, describe the foundation system and the manner of attachment.': [checkManufacturedHomeConditionalField],
    'If No, describe the foundation system and the manner of attachment': [checkManufacturedHomeConditionalField],
    'If No, describe the foundation sytem and the manner of attachment.': [checkManufacturedHomeConditionalField],
    'If No, describe the foundation sytem and the manner of attachment': [checkManufacturedHomeConditionalField],
    'Foundation Attachment Description': [checkManufacturedHomeConditionalField],

    'Have the towing hitch, wheels, and axles been removed? Yes No If No, explain': [checkManufacturedHomeConditionalField],
    'Have the towing hitch, wheels, and axles been removed? Yes No If No, explain.': [checkManufacturedHomeConditionalField],
    'Have the towing hitch, wheels, and axles been removed?': [checkManufacturedHomeConditionalField],
    'Wheels/Axles Removed': [checkManufacturedHomeConditionalField],
    'Towing Hitch/Wheels/Axles Removed': [checkManufacturedHomeConditionalField],
    'Have the towing hitch, wheels, and axles been removed? explain': [checkManufacturedHomeConditionalField],
    'Have the towing hitch, wheels, and axles been removed? If No, explain': [checkManufacturedHomeConditionalField],
    'Wheels/Axles Removed Comment': [checkManufacturedHomeConditionalField],

    'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities? Yes No If No, explain': [checkManufacturedHomeConditionalField],
    'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities? Yes No If No, explain.': [checkManufacturedHomeConditionalField],
    'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities?': [checkManufacturedHomeConditionalField],
    'Connected to Utilities': [checkManufacturedHomeConditionalField],
    'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities? explain': [checkManufacturedHomeConditionalField],
    'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities? If No, explain': [checkManufacturedHomeConditionalField],
    'Connected to Utilities Comment': [checkManufacturedHomeConditionalField],

    'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market? Yes No If No, explain': [checkManufacturedHomeConditionalField],
    'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market? Yes No If No, explain.': [checkManufacturedHomeConditionalField],
    'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market?': [checkManufacturedHomeConditionalField],
    'Market Acceptability': [checkManufacturedHomeConditionalField],
    'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market? explain': [checkManufacturedHomeConditionalField],
    'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market? If No, explain': [checkManufacturedHomeConditionalField],
    'Market Acceptability Comment': [checkManufacturedHomeConditionalField],
    "Electricity": [checkUtilities], "Gas": [checkUtilities], "Water": [checkUtilities], "Sanitary Sewer": [checkUtilities], "Street": [checkUtilities], "Alley": [checkUtilities],

    'Electricity Detail': [checkVersion1UtilitySubfields],
    'Electricity Private Utility Impact': [checkVersion1UtilitySubfields],
    'Electricity Comment': [checkVersion1UtilitySubfields],
    'Sanitary Sewer Detail': [checkVersion1UtilitySubfields],
    'Sanitary Sewer Private Utility Impact': [checkVersion1UtilitySubfields],
    'Sanitary Sewer Comment': [checkVersion1UtilitySubfields],
    'Water Detail': [checkVersion1UtilitySubfields],
    'Water Private Utility Impact': [checkVersion1UtilitySubfields],
    'Water Comment': [checkVersion1UtilitySubfields],
    'Total Site Size': [checkSiteSizesConsistency],
    'Parcel Size': [checkSiteSizesConsistency],
    'Site Size': [checkSiteBracketing, checkSiteSizesConsistency, checkVersion1SiteSizeAdjustmentConsistency, checkSiteAdjustment],
    'Site Size Adjustment': [checkVersion1SiteSizeAdjustmentConsistency],
    'Above Grade Finished Area': [checkAboveGradeFinishedAreaConsistency],
    'Finished Area Above Grade': [checkAboveGradeFinishedAreaConsistency, checkVersion1AreaAdjustmentConsistency],
    'Finished Area Above Grade Adjustment': [checkVersion1AreaAdjustmentConsistency],
    'Finished Area Below Grade': [checkVersion1AreaAdjustmentConsistency],
    'Finished Area Below Grade Adjustment': [checkVersion1AreaAdjustmentConsistency],
    'Unfinished Area Below Grade': [checkVersion1AreaAdjustmentConsistency],
    'Unfinished Area Below Grade Adjustment': [checkVersion1AreaAdjustmentConsistency],

    // Subject Validations
    'Full Address': [checkPropertyAddressHtmlConsistency, checkFullAddressConsistency],
    'FULL ADDRESS': [checkPropertyAddressHtmlConsistency, checkFullAddressConsistency],
    'full address': [checkPropertyAddressHtmlConsistency, checkFullAddressConsistency],
    'Exposure comment': [checkPresence],
    'Prior service comment': [checkPriorServicesDisclosure],
    'Prior Service Comment': [checkPriorServicesDisclosure],
    'Prior Service Statement': [checkPriorServicesDisclosure],
    'PRIOR SERVICE STATEMENT': [checkPriorServicesDisclosure],
    'Prior Services Statement': [checkPriorServicesDisclosure],
    'Prior Services (3-Year Period Disclosure)': [checkPriorServicesDisclosure],
    'Prior Services (3-Year Period Disclosure):': [checkPriorServicesDisclosure],
    'Prior Service': [checkPriorServicesDisclosure],
    'ADU File Check': [checkAduFileCheck, checkAduSalesGridPresence, checkPresence],
    'ADU Check': [checkAduFileCheck, checkAduSalesGridPresence, checkPresence],
    'ADU': [checkAduGridCell, checkAduSalesGridPresence, checkAduFileCheck, checkPresence],
    'ADU Adjustment': [checkAduSalesGridPresence, checkExtraSalesGridFieldAdjustment],
    'Accessory Unit': [checkAduGridCell, checkAduSalesGridPresence, checkPresence],
    'Accessory Dwelling Unit': [checkAduGridCell, checkAduSalesGridPresence, checkPresence],
    'FHA Case No.': [checkFhaCaseNo, checkFhaCaseNumberHtmlConsistency],
    'FHA Case #': [checkFhaCaseNo, checkFhaCaseNumberHtmlConsistency],
    'FHA Case Number': [checkFhaCaseNo, checkFhaCaseNumberHtmlConsistency],
    'Tax Year': [checkTaxYear],
    'R.E. Taxes $': [checkRETaxes],
    'Special Assessments $': [checkSpecialAssessments],
    'Special Assessments': [checkSpecialAssessments],
    'Special Assessment': [checkSpecialAssessments],
    'Special Assessment $': [checkSpecialAssessments],
    'PUD': [checkPUD, checkHOA],
    'HOA $': [checkHOA],
    'HOA(per month)': [checkHOAFrequency],
    'HOA (per month)': [checkHOAFrequency],
    'HOA(per year)': [checkHOAFrequency],
    'HOA (per year)': [checkHOAFrequency],
    'Offered for Sale in Last 12 Months': [checkOfferedForSale],
    'ANSI': [checkAnsi],
    'State': [checkStateRequirements],
    'Property Address': [checkPropertyAddressHtmlConsistency, checkSubjectFieldsNotBlank, checkSubjectAddressInconsistency, checkComparableAddressDuplicates, checkRentalComparableAddressDuplicates],
    'PROPERTY ADDRESS': [checkPropertyAddressHtmlConsistency, checkSubjectFieldsNotBlank, checkSubjectAddressInconsistency, checkComparableAddressDuplicates, checkRentalComparableAddressDuplicates],
    'property address': [checkPropertyAddressHtmlConsistency],
    'County': [checkCountyHtmlConsistency, checkSubjectFieldsNotBlank],
    'COUNTY': [checkCountyHtmlConsistency, checkSubjectFieldsNotBlank],
    'county': [checkCountyHtmlConsistency, checkSubjectFieldsNotBlank],
    'Property County': [checkCountyHtmlConsistency],
    'PROPERTY COUNTY': [checkCountyHtmlConsistency],
    'property county': [checkCountyHtmlConsistency],
    'Borrower': [checkBorrowerNameVsHtml, checkSubjectFieldsNotBlank],
    'Owner of Public Record': [checkSubjectFieldsNotBlank],
    'Legal Description': [checkSubjectFieldsNotBlank],
    "Assessor's Parcel #": [checkSubjectFieldsNotBlank],
    'Neighborhood Name': [checkSubjectFieldsNotBlank],
    'Map Reference': [checkSubjectFieldsNotBlank],
    'MAP REFERENCE': [checkSubjectFieldsNotBlank],
    'Census Tract': [checkSubjectFieldsNotBlank],
    'Occupant': [checkSubjectFieldsNotBlank, checkOccupancy],
    'Occupancy': [checkOccupancy],
    'Property Rights Appraised': [checkSubjectFieldsNotBlank],
    'PROPERTY RIGHTS APPRAISED': [checkSubjectFieldsNotBlank],
    'Lender/Client': [checkSubjectLenderNameVsHtml, checkLenderNameInconsistency, checkUnpaidLender, checkSubjectFieldsNotBlank],
    'LENDER/CLIENT': [checkSubjectLenderNameVsHtml, checkLenderNameInconsistency, checkUnpaidLender, checkSubjectFieldsNotBlank],
    'Lender/Client Company Name': [checkSubjectLenderNameVsHtml, checkLenderNameInconsistency, checkUnpaidLender, checkClientNameHtmlConsistency],
    'Client/Lender Company Name': [checkSubjectLenderNameVsHtml, checkUnpaidLender, checkClientNameHtmlConsistency, checkLenderNameInconsistency],
    'Name': [checkAppraiserVendorNameConsistency],
    'NAME': [checkAppraiserVendorNameConsistency],
    'Appraiser Name': [checkAppraiserVendorNameConsistency, checkAppraiserNameConsistency],
    'APPRAISER NAME': [checkAppraiserVendorNameConsistency, checkAppraiserNameConsistency],
    'appraiser name': [checkAppraiserVendorNameConsistency],
    'Assigned to Vendor(s)': [checkAppraiserVendorNameConsistency],
    'ASSIGNED TO VENDOR(S)': [checkAppraiserVendorNameConsistency],
    'assigned to vendor(s)': [checkAppraiserVendorNameConsistency],
    'Assigned to Vendor': [checkAppraiserVendorNameConsistency],
    'ASSIGNED TO VENDOR': [checkAppraiserVendorNameConsistency],
    'assigned to vendor': [checkAppraiserVendorNameConsistency],
    'Address (Lender/Client)': [checkLenderAddressHtmlInconsistency, checkLenderAddressInconsistency, checkSubjectFieldsNotBlank],
    'ADDRESS (LENDER/CLIENT)': [checkLenderAddressHtmlInconsistency, checkLenderAddressInconsistency, checkSubjectFieldsNotBlank],

    // Neighborhood Validations
    'one unit housing price(high,low,pred)': [checkHousingPriceAndAge, checkPredominantPriceVsIndicatedValue, checkNeighborhoodFieldsNotBlank],
    'ONE UNIT HOUSING PRICE(HIGH,LOW,PRED)': [checkHousingPriceAndAge, checkPredominantPriceVsIndicatedValue, checkNeighborhoodFieldsNotBlank],
    'one unit housing age(high,low,pred)': [checkHousingPriceAndAge, checkNeighborhoodFieldsNotBlank],
    'ONE UNIT HOUSING AGE(HIGH,LOW,PRED)': [checkHousingPriceAndAge, checkNeighborhoodFieldsNotBlank],
    'condominium housing price(high,low,pred)': [checkHousingPriceAndAge, checkPredominantPriceVsIndicatedValue, checkNeighborhoodFieldsNotBlank],
    'CONDOMINIUM HOUSING PRICE(HIGH,LOW,PRED)': [checkHousingPriceAndAge, checkPredominantPriceVsIndicatedValue, checkNeighborhoodFieldsNotBlank],
    'condominium housing age(high,low,pred)': [checkHousingPriceAndAge, checkNeighborhoodFieldsNotBlank],
    'CONDOMINIUM HOUSING AGE(HIGH,LOW,PRED)': [checkHousingPriceAndAge, checkNeighborhoodFieldsNotBlank],
    "One-Unit": [checkNeighborhoodUsageConsistency, checkNeighborhoodFieldsNotBlank],
    "2-4 Unit": [checkNeighborhoodUsageConsistency, checkNeighborhoodFieldsNotBlank],
    "Multi-Family": [checkNeighborhoodUsageConsistency, checkNeighborhoodFieldsNotBlank],
    "Commercial": [checkNeighborhoodUsageConsistency, checkNeighborhoodFieldsNotBlank],
    "Other": [
      (field, arg2, arg3, arg4, arg5) => {
        const isSalesGrid = arg5 || (typeof arg3 === 'string' && (arg3 === 'Subject' || arg3.startsWith('Comp'))) || (Array.isArray(arg4) && (arg4[0] === 'Subject' || String(arg4[0]).startsWith('Comp') || arg4[0] === 'SALES_GRID' || arg4[0] === 'Sales Grid'));
        if (isSalesGrid) {
          return checkExtraSalesGridFieldAdjustment(field, arg2, arg3, arg4, arg5);
        }
        const res1 = checkOtherLandUseComment(field, arg2, arg3);
        if (res1) return res1;
        const res2 = checkNeighborhoodUsageConsistency(field, arg2);
        if (res2) return res2;
        return checkNeighborhoodFieldsNotBlank(field, arg2, arg3);
      }
    ],
    "Present Land Use for other": [checkOtherLandUse],
    "Neighborhood Boundaries": [checkNeighborhoodBoundaries, checkNeighborhoodFieldsNotBlank],
    "Built-Up": [checkBuiltUp, checkSingleChoiceFields, checkNeighborhoodFieldsNotBlank], "Growth": [checkGrowth, checkSingleChoiceFields, checkNeighborhoodFieldsNotBlank], "Property Values": [checkPropertyValues, checkSingleChoiceFields, checkNeighborhoodFieldsNotBlank], "Demand/Supply": [checkDemandSupply, checkSingleChoiceFields, checkNeighborhoodFieldsNotBlank], "Marketing Time": [checkSingleChoiceFields, checkNeighborhoodFieldsNotBlank],
    "Neighborhood Description": [checkNeighborhoodFieldsNotBlank],
    "Market Conditions:": [checkNeighborhoodFieldsNotBlank],
    "Market Conditions": [checkNeighborhoodFieldsNotBlank],
    'Legally Permissible': [checkNeighborhoodFieldsNotBlank],
    'Physically Possible': [checkNeighborhoodFieldsNotBlank],
    'Financially Feasible': [checkNeighborhoodFieldsNotBlank],
    'Maximally Productive': [checkNeighborhoodFieldsNotBlank],
    'Highest and Best Use as Improved (Present Use)': [checkNeighborhoodFieldsNotBlank],
    'Highest and Best Use Commentary': [checkNeighborhoodFieldsNotBlank],
    'Market Area Boundary': [checkNeighborhoodFieldsNotBlank],
    'Active Listings': [checkNeighborhoodFieldsNotBlank],
    'Median Days on Market': [checkNeighborhoodFieldsNotBlank],
    'Lowest List Price': [checkNeighborhoodFieldsNotBlank, checkNeighborhoodListPricesConsistency],
    'Median List Price': [checkNeighborhoodFieldsNotBlank, checkNeighborhoodListPricesConsistency],
    'Highest List Price': [checkNeighborhoodFieldsNotBlank, checkNeighborhoodListPricesConsistency],
    'Pending Sales': [checkNeighborhoodFieldsNotBlank],
    'Sales in Past 12 Months': [checkNeighborhoodFieldsNotBlank],
    'Lowest Sale Price': [checkNeighborhoodFieldsNotBlank, checkNeighborhoodSalePricesConsistency],
    'Median Sale Price': [checkNeighborhoodFieldsNotBlank, checkNeighborhoodSalePricesConsistency],
    'Highest Sale Price': [checkNeighborhoodFieldsNotBlank, checkNeighborhoodSalePricesConsistency],
    'Distressed Market Competition': [checkNeighborhoodFieldsNotBlank],
    'Price Trend Source': [checkNeighborhoodFieldsNotBlank],
    'Demand / Supply': [checkDemandSupply, checkSingleChoiceFields, checkNeighborhoodFieldsNotBlank],
    'Market Commentary': [checkNeighborhoodFieldsNotBlank],
    'Search Criteria Description': [checkNeighborhoodFieldsNotBlank, checkSearchCriteriaDescription],
    'Price Trend Analysis Commentary': [checkNeighborhoodFieldsNotBlank],
    'Listing Status': [checkVersion1ComparableListingStatusConsistency],
    'Transfer Terms': [checkVersion1ComparableTransferTermsConsistency],
    'Site Influence (Location)': [checkVersion1LocationAdjustmentConsistency],
    'Attached / Detached': [checkVersion1AttachedDetachedAdjustmentConsistency],
    'Attached / Detached Adjustment': [checkVersion1AttachedDetachedAdjustmentConsistency],
    'Heating': [checkVersion1HeatingAdjustmentConsistency],
    'Heating Adjustment': [checkVersion1HeatingAdjustmentConsistency],
    'Amenities': [checkVersion1AmenitiesAdjustmentConsistency],
    'Amenities Adjustment': [checkVersion1AmenitiesAdjustmentConsistency],


    'Units': [checkUnits, checkAccessoryUnit, checkAduSalesGridPresence],
    '# of Units': [checkUnits, checkAccessoryUnit, checkAduSalesGridPresence],
    'Number of Units': [checkUnits, checkAccessoryUnit, checkAduSalesGridPresence],
    '# of Stories': [checkNumberOfStories],
    'Type': [checkPropertyType],
    'Existing/Proposed/Under Const.': [checkExistingProposedUnderConst, checkConstructionStatusAndReconciliation],
    'Existing/Proposed/Under Construction': [checkExistingProposedUnderConst, checkConstructionStatusAndReconciliation],
    'Status': [checkExistingProposedUnderConst, checkConstructionStatusAndReconciliation],
    'Construction Status': [checkExistingProposedUnderConst, checkConstructionStatusAndReconciliation],
    'Design (Style)': [checkDesignStyle, checkSubjectDesignStyleConsistency, checkDesignStyleAdjustment],
    'Design and Appeal': [checkRentSubjectDesignStyleConsistency, checkRentDesignAppealAdjustment],
    'Design and Appeal Adjustment': [checkRentDesignAppealAdjustment],
    'Design & Appeal': [checkRentSubjectDesignStyleConsistency, checkRentDesignAppealAdjustment],
    'Design & Appeal Adjustment': [checkRentDesignAppealAdjustment],
    'Year Built': [checkYearBuilt, checkYearBuiltConsistency, checkVersion1YearBuiltAdjustmentConsistency],
    'Year Built Adjustment': [checkVersion1YearBuiltAdjustmentConsistency],
    'Construction Method': [checkVersion1ConstructionMethodAdjustmentConsistency],
    'Construction Method Adjustment': [checkVersion1ConstructionMethodAdjustmentConsistency],
    'Effective Age (Yrs)': [checkEffectiveAge],
    'Effective Age': [checkEffectiveAge],
    'Effective Age (Yrs.)': [checkEffectiveAge],
    'Effective Age (Years)': [checkEffectiveAge],
    'Additional features': [checkAdditionalFeatures],
    'Describe the condition of the project and quality of construction.': [checkProjectAndPropertyCondition],
    'Describe the condition of the project and quality of construction': [checkProjectAndPropertyCondition],
    'Describe the condition of the property (including needed repairs, deterioration, renovations, remodeling, etc.)': [checkProjectAndPropertyCondition],
    'Describe the condition of the property (including needed repairs, deterioration, renovations, remodeling, etc.).': [checkProjectAndPropertyCondition],
    'Describe the condition of the property': [checkProjectAndPropertyCondition],
    'Are there any physical deficiencies or adverse conditions that affect the livability, soundness, or structural integrity of the property? If Yes, describe': [checkPhysicalDeficienciesImprovements],
    'Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? If No, describe': [checkNeighborhoodConformity],
    'Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?': [checkNeighborhoodConformity],
    'Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)': [checkNeighborhoodConformity],
    'Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)Yes/NO If No, describe:': [checkNeighborhoodConformity],
    'Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.) Yes/No If No, describe': [checkNeighborhoodConformity],
    'Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?If Yes, describe': [checkNeighborhoodConformity],
    'Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? If Yes, describe': [checkNeighborhoodConformity],
    'Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? comment': [checkNeighborhoodConformity],
    'Neighborhood Conformance Comment': [checkNeighborhoodConformity],
    'If No, describe': [checkNeighborhoodConformity],
    'Foundation': [checkFoundationType],
    'Foundation Type': [checkFoundationType],
    'Full Basement': [checkFoundationType],
    'Partial Basement': [checkFoundationType],
    'Concrete Slab': [checkFoundationType],
    'Crawl Space': [checkFoundationType],
    'Basement Area': [checkBasementDetails],
    'Basement Area sq.ft.': [checkBasementDetails],
    'Basement Finish': [checkBasementDetails],
    'Basement Finish %': [checkBasementDetails],
    'Infestation': [checkEvidenceOf], 'Dampness': [checkEvidenceOf], 'Settlement': [checkEvidenceOf],
    'Foundation Walls (Material/Condition)': [checkMaterialCondition], 'Foundation Walls': [checkMaterialCondition],
    'Exterior Walls (Material/Condition)': [checkMaterialCondition], 'Exterior Walls': [checkMaterialCondition],
    'Roof Surface (Material/Condition)': [checkMaterialCondition], 'Roof Surface': [checkMaterialCondition],
    'Gutters & Downspouts (Material/Condition)': [checkMaterialCondition], 'Gutters & Downspouts': [checkMaterialCondition],
    'Window Type (Material/Condition)': [checkMaterialCondition], 'Window Type': [checkMaterialCondition],
    'Storm Sash/Insulated': [checkMaterialCondition], 'Storm Sash': [checkMaterialCondition], 'Storm Sash / Insulated': [checkMaterialCondition], 'Storm Sash/Insulated (Material/Condition)': [checkMaterialCondition],
    'Screens': [checkMaterialCondition], 'Screens (Material/Condition)': [checkMaterialCondition],
    'Doors': [checkMaterialCondition], 'Doors (Material/Condition)': [checkMaterialCondition],
    'Skirting': [checkMaterialCondition], 'Skirting (Material/Condition)': [checkMaterialCondition],
    'Floors (Material/Condition)': [checkMaterialCondition], 'Floors': [checkMaterialCondition],
    'Walls (Material/Condition)': [checkMaterialCondition], 'Walls': [checkMaterialCondition],
    'Trim/Finish (Material/Condition)': [checkMaterialCondition], 'Trim/Finish': [checkMaterialCondition],
    'Bath Floor (Material/Condition)': [checkMaterialCondition], 'Bath Floor': [checkMaterialCondition],
    'Bath Wainscot (Material/Condition)': [checkMaterialCondition], 'Bath Wainscot': [checkMaterialCondition],
    'Fuel': [checkHeatingFuel, checkImprovementsFieldsNotBlank],
    'Car Storage': [checkCarStorage, checkImprovementsFieldsNotBlank],
    'Driveway # of Cars': [checkCarStorage],
    'Driveway Cars': [checkCarStorage],
    'Driveway Surface': [checkCarStorage, checkImprovementsFieldsNotBlank],
    'Garage # of Cars': [checkCarStorage],
    'Garage Cars': [checkCarStorage],
    'Carport # of Cars': [checkCarStorage],
    'Carport Cars': [checkCarStorage],
    'Att./Det./Built-in': [checkCarStorage, checkImprovementsFieldsNotBlank],
    'Garage Att./Det./Built-in': [checkCarStorage, checkImprovementsFieldsNotBlank],
    'Car Storage Att/Det': [checkCarStorage],
    'Garage Type': [checkCarStorage],
    'Garage/Carport': [checkGarageCarportAdjustment, checkGarageCarportBracketing],
    'Garage/Carport Adjustment': [checkGarageCarportAdjustment],
    'Garage/Carport ': [checkGarageCarportAdjustment, checkGarageCarportBracketing],
    'Garage/Carport  Adjustment': [checkGarageCarportAdjustment],
    'Attic': [checkImprovementsFieldsNotBlank],
    'Heating Type': [checkImprovementsFieldsNotBlank],
    'Cooling Type': [checkImprovementsFieldsNotBlank],
    'Fireplace(s) #': [checkImprovementsFieldsNotBlank],
    'Patio/Deck': [checkImprovementsFieldsNotBlank],
    'Pool': [checkImprovementsFieldsNotBlank],
    'Woodstove(s) #': [checkImprovementsFieldsNotBlank],
    'Fence': [checkImprovementsFieldsNotBlank],
    'Porch': [checkImprovementsFieldsNotBlank],
    'Other Amenities': [checkImprovementsFieldsNotBlank],
    'Appliances': [checkImprovementsFieldsNotBlank],
    'Amenity Category': [checkImprovementsFieldsNotBlank],
    'Subject Property Amenity': [checkImprovementsFieldsNotBlank],
    'Amenity Material': [checkImprovementsFieldsNotBlank],
    'Amenity Detail': [checkImprovementsFieldsNotBlank],
    'Apparent Defects, Damages, Deficiencies (Subject Property Amenities)': [checkImprovementsFieldsNotBlank],
    'Subject Property Amenities Exhibits': [checkImprovementsFieldsNotBlank],
    'Overall Quality': [checkImprovementsFieldsNotBlank, checkVersion1OverallQualityConditionAdjustmentConsistency],
    'Overall Quality Adjustment': [checkVersion1OverallQualityConditionAdjustmentConsistency],
    'Exterior Quality': [checkImprovementsFieldsNotBlank, checkVersion1QualityConditionConsistency],
    'Interior Quality': [checkImprovementsFieldsNotBlank, checkVersion1QualityConditionConsistency],
    'Overall Condition': [checkImprovementsFieldsNotBlank, checkVersion1OverallQualityConditionAdjustmentConsistency],
    'Overall Condition Adjustment': [checkVersion1OverallQualityConditionAdjustmentConsistency],
    'Exterior Condition': [checkImprovementsFieldsNotBlank, checkVersion1QualityConditionConsistency],
    'Interior Condition': [checkImprovementsFieldsNotBlank, checkVersion1QualityConditionConsistency],
    'Reconciliation of Overall Quality and Condition': [checkImprovementsFieldsNotBlank],

    'Vehicle Storage Type': [checkVersion1VehicleStorageAdjustmentConsistency],
    'Vehicle Storage Spaces': [checkVersion1VehicleStorageAdjustmentConsistency],
    'Vehicle Storage Adjustment': [checkVersion1VehicleStorageAdjustmentConsistency],

    // Sales Comparison Validations
    'Address': [checkSubjectAddressInconsistency, checkComparableAddressDuplicates, checkMinimumRentalComparables, checkRentalComparableAddressDuplicates],
    'Comparable Property Address': [checkComparableAddressDuplicates],
    'Condition': [checkRentSubjectConditionConsistency, checkRentConditionAdjustment, checkConditionAdjustment], 'Condition Adjustment': [checkRentConditionAdjustment, checkConditionAdjustment],
    'Age': [checkRentSubjectAgeConsistency, checkRentAgeAdjustment, checkActualAgeAdjustment, checkSubjectAgeConsistency], 'Age Adjustment': [checkRentAgeAdjustment, checkActualAgeAdjustment],
    'Bedrooms': [checkBedroomsAdjustment], 'Bedrooms Adjustment': [checkBedroomsAdjustment],
    'Baths': [checkBathsAdjustment], 'Baths Adjustment': [checkBathsAdjustment],
    'Room Count Total': [checkRentSubjectRoomCountConsistency, checkRentRoomCountAdjustment],
    'Room Count Total Adjustment': [checkRentRoomCountAdjustment],
    'Room Count Bdrms': [checkRentSubjectRoomCountConsistency, checkRentRoomCountAdjustment, checkBedroomsAdjustment],
    'Room Count Baths': [checkRentSubjectRoomCountConsistency, checkRentRoomCountAdjustment, checkBathsAdjustment],
    'Quality of Construction': [checkQualityOfConstructionAdjustment], 'Quality of Construction Adjustment': [checkQualityOfConstructionAdjustment],
    'Proximity to Subject': [checkRentProximityToSubject, checkProximityToSubject],
    'Proximity to Subject comment': [checkRentProximityToSubject, checkProximityToSubject],
    'Site': [checkSiteBracketing, checkSiteAdjustment, checkSiteSizesConsistency], 'Site Adjustment': [checkSiteAdjustment],
    'Gross Living Area': [checkGrossLivingAreaBracketing, checkRentSubjectGrossLivingAreaConsistency, checkRentGrossLivingAreaAdjustment, checkGrossLivingAreaAdjustment], 'Gross Living Area Adjustment': [checkRentGrossLivingAreaAdjustment, checkGrossLivingAreaAdjustment],
    'Gross Living Area (GLA)': [checkGrossLivingAreaBracketing, checkRentSubjectGrossLivingAreaConsistency, checkRentGrossLivingAreaAdjustment, checkGrossLivingAreaAdjustment],
    'GLA': [checkGrossLivingAreaBracketing, checkRentSubjectGrossLivingAreaConsistency, checkRentGrossLivingAreaAdjustment, checkGrossLivingAreaAdjustment],
    'Design (Style) Adjustment': [checkDesignStyleAdjustment],
    'Functional Utility': [checkFunctionalUtilityAdjustment], 'Functional Utility Adjustment': [checkFunctionalUtilityAdjustment],
    'Basement & Finished Rooms Below Grade': [checkBasementAdjustment, checkBasementAreaBracketing, checkBasementFinishedAreaBracketing],
    'Basement & Finished Rooms Below Grade Adjustment': [checkBasementAdjustment],
    'Basement & Finished Rooms': [checkBasementAdjustment, checkBasementAreaBracketing, checkBasementFinishedAreaBracketing],
    'Basement & Finished Rooms Adjustment': [checkBasementAdjustment],
    'Basement Description': [checkBasementAdjustment, checkBasementAreaBracketing, checkBasementFinishedAreaBracketing],
    'Basement Description Adjustment': [checkBasementAdjustment],
    'Energy Efficient Items': [checkEnergyEfficientItemsAdjustment], 'Energy Efficient Items Adjustment': [checkEnergyEfficientItemsAdjustment],
    'Porch/Patio/Deck': [checkPorchPatioDeckAdjustment], 'Porch/Patio/Deck Adjustment': [checkPorchPatioDeckAdjustment],
    'Heating/Cooling': [checkHeatingCoolingAdjustment], 'Heating/Cooling Adjustment': [checkHeatingCoolingAdjustment],
    'Data Source(s)': [checkDataSourceDOM],
    'Verification Source(s)': [checkVerificationSources],
    'Verification Source': [checkVerificationSources],
    'Verification Sources': [checkVerificationSources],
    'Actual Age': [checkActualAgeAdjustment, checkSubjectAgeConsistency], 'Actual Age Adjustment': [checkActualAgeAdjustment],
    'Sale Price': [checkCompSalePriceWithinNeighborhoodRange, checkSalePrice, checkCompSalePriceBracketing],
    'Sale Price $': [checkCompSalePriceWithinNeighborhoodRange, checkSalePrice, checkCompSalePriceBracketing],
    'Adjusted Sale Price of Comparable': [checkCompAdjustedSalePriceBracketing],
    'Adjusted Sale Price of Comparables': [checkCompAdjustedSalePriceBracketing],
    'Adjusted Sale Price': [checkCompAdjustedSalePriceBracketing],
    'AdjustedSalePrice': [checkCompAdjustedSalePriceBracketing],
    'Adjusted Sale Price of Comparable $': [checkCompAdjustedSalePriceBracketing],
    'Leasehold/Fee Simple': [checkLeaseholdFeeSimpleConsistency], 'Leasehold/Fee Simple Adjustment': [checkLeaseholdFeeSimpleConsistency],
    'Sales or Financing Concessions': [checkSalesConcessions],
    'Sales Concessions': [checkSalesConcessions],
    'Sale or Financing': [checkSalesConcessions],
    'Sales or Financing Concessions Adjustment': [checkSalesConcessionsAdjustment],
    'Sales Concessions Adjustment': [checkSalesConcessionsAdjustment],
    'Sale or Financing Adjustment': [checkSalesConcessionsAdjustment],
    'Date of Sale/Time': [checkDateOfSale],
    'Date of Sale': [checkDateOfSale],
    'Date of Sale / Time': [checkDateOfSale],
    'Location': [checkLocation, checkLocationConsistency, checkNeighborhoodFieldsNotBlank, checkVersion1LocationAdjustmentConsistency], 'Location Adjustment': [checkLocationConsistency, checkVersion1LocationAdjustmentConsistency],
    'Location/View': [checkRentSubjectLocationViewConsistency, checkRentLocationViewAdjustment], 'Location/View Adjustment': [checkRentLocationViewAdjustment],

    // Rent Schedule Validations
    'Date Lease Begins': [checkLeaseDates],
    'Date Lease Expires': [checkLeaseDates],
    'Monthly Rental': [checkSubjectMonthlyRental],
    'Less: Utilities': [checkSubjectUtilities],
    'Furniture': [checkSubjectFurniture],
    'Adjusted Monthly Rent': [checkSubjectAdjustedMonthlyRent],
    'Other (e.g., basement, etc.)': [checkOtherBasement],
    'Other (e.g., basement)': [checkOtherBasement],
    'Other (e.g., basement etc.)': [checkOtherBasement],
    'Other Basement': [checkOtherBasement],
    'Other (e.g., basement, etc.) Adjustment': [checkRentOtherBasementAdjustment],
    'Other (e.g., basement) Adjustment': [checkRentOtherBasementAdjustment],
    'Other Basement Adjustment': [checkRentOtherBasementAdjustment],
    'Other (e.g., basement, etc.) Adj': [checkRentOtherBasementAdjustment],
    'Other (e.g., basement) Adj': [checkRentOtherBasementAdjustment],
    'Other Basement Adj': [checkRentOtherBasementAdjustment],
    'Other:': [checkRentSubjectOtherConsistency, checkRentOtherAdjustment],
    'Other: Adjustment': [checkRentOtherAdjustment],
    'Other Adjustment': [checkExtraSalesGridFieldAdjustment, checkRentOtherAdjustment],
    'Other Feature 1': [checkExtraSalesGridFieldAdjustment],
    'Other Feature 1 Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Other Feature 2': [checkExtraSalesGridFieldAdjustment],
    'Other Feature 2 Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Other Feature 3': [checkExtraSalesGridFieldAdjustment],
    'Other Feature 3 Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Other Feature 4': [checkExtraSalesGridFieldAdjustment],
    'Other Feature 4 Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Other Feature 5': [checkExtraSalesGridFieldAdjustment],
    'Other Feature 5 Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Additional Description': [checkExtraSalesGridFieldAdjustment],
    'Additional Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Additional Description Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Fireplace (s), etc.': [checkExtraSalesGridFieldAdjustment],
    'Fireplace (s), etc. Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Fireplace': [checkExtraSalesGridFieldAdjustment],
    'Fireplace Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Fireplace(s)': [checkExtraSalesGridFieldAdjustment],
    'Fireplace(s) Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Fence, Pool, etc.': [checkExtraSalesGridFieldAdjustment],
    'Fence, Pool, etc. Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Fence/Pool': [checkExtraSalesGridFieldAdjustment],
    'Fence/Pool Adjustment': [checkExtraSalesGridFieldAdjustment],
    'Woodstove': [checkExtraSalesGridFieldAdjustment],
    'Woodstove Adjustment': [checkExtraSalesGridFieldAdjustment],
    'I (WE) ESTIMATE THE MONTHLY MARKET RENT OF THE SUBJECT AS OF': [checkRentScheduleAsOfDateConsistency],
    'TO BE $': [checkRentScheduleToBeBracketing, checkRentScheduleToBeAmountConsistency],
    'To be $': [checkRentScheduleToBeBracketing, checkRentScheduleToBeAmountConsistency],
    'TO BE': [checkRentScheduleToBeBracketing, checkRentScheduleToBeAmountConsistency],
    'Indicated Monthly Market Rent': [checkCompIndicatedMonthlyMarketRentBracketing],
    'INDICATED MONTHLY MARKET RENT': [checkCompIndicatedMonthlyMarketRentBracketing],
    'Indicated Monthly Market Rent $': [checkCompIndicatedMonthlyMarketRentBracketing],

    // Reconciliation Validations
    'Indicated Value by: Sales Comparison Approach $': [checkFinalValueConsistency, checkCostApproachDeveloped],
    'opinion of the market value, as defined, of the real property that is the subject of this report is $': [checkFinalValueConsistency, checkFinalValueBracketing],
    'OPINION OF THE MARKET VALUE, AS DEFINED, OF THE REAL PROPERTY THAT IS THE SUBJECT OF THIS REPORT IS $': [checkFinalValueConsistency, checkFinalValueBracketing],
    'Indicated Value by Sales Comparison Approach $': [checkFinalValueConsistency, checkFinalValueBracketing, checkPredominantPriceVsIndicatedValue],
    'Final Value $': [checkFinalValueConsistency, checkFinalValueBracketing],
    'APPRAISED VALUE OF SUBJECT PROPERTY $': [checkFinalValueConsistency],
    'Cost Approach (if developed)': [checkCostApproachDeveloped, checkCostApproachMatchConsistency],
    'This appraisal is made "as is", subject to completion per plans and specifications on the basis of a hypothetical condition that the improvements have been completed, subject to the following repairs or alterations on the basis of a hypothetical condition that the repairs or alterations have been completed, or subject to the following required inspection based on the extraordinary assumption that the condition or deficiency does not require alteration or repair:': [checkAppraisalCondition],
    'Reconciliation Status': [checkAppraisalCondition],
    'as of': [checkAsOfDate, checkRentScheduleAsOfDateConsistency, checkContractDateVsAsOfDate],
    'as of date': [checkAsOfDate, checkContractDateVsAsOfDate],
    'as of Date': [checkAsOfDate, checkContractDateVsAsOfDate],

    'final value': [checkFinalValueBracketing, checkReconciliationFieldsNotBlank],
    // Appraiser/Lender Validations
    'Lender/Client Company Address': [checkLenderAddressHtmlInconsistency, checkLenderAddressInconsistency],
    'Supervisory Signature': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Signature': [checkSupervisoryAppraiserFields],
    'Supervisory Name': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Name': [checkSupervisoryAppraiserFields],
    'Supervisory Company Name': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Company Name': [checkSupervisoryAppraiserFields],
    'Supervisory Company Address': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Company Address': [checkSupervisoryAppraiserFields],
    'Supervisory Telephone Number': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Telephone Number': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Phone': [checkSupervisoryAppraiserFields],
    'Supervisory Email Address': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Email Address': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Email': [checkSupervisoryAppraiserFields],
    'Supervisory Date of Signature': [checkSupervisoryAppraiserFields],
    'Supervisory Date Signed': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Date of Signature': [checkSupervisoryAppraiserFields],
    'Supervisory State Certification #': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser State Certification #': [checkSupervisoryAppraiserFields],
    'Supervisory or State License #': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser or State License #': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser State License #': [checkSupervisoryAppraiserFields],
    'Supervisory State': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser State': [checkSupervisoryAppraiserFields],
    'Supervisory Expiration Date of Certification or License': [checkSupervisoryAppraiserFields],
    'Supervisory Expiration Date': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Expiration Date': [checkSupervisoryAppraiserFields],
    'Supervisory Appraiser Expiration Date of Certification or License': [checkSupervisoryAppraiserFields],
    'Did not inspect subject property': [checkSupervisoryAppraiserFields],
    'Did inspect exterior of subject property from street': [checkSupervisoryAppraiserFields],
    'Subject Property Date of Inspection (Exterior)': [checkSupervisoryAppraiserFields],
    'Did inspect interior and exterior of subject property': [checkSupervisoryAppraiserFields],
    'Subject Property Date of Inspection (Interior/Exterior)': [checkSupervisoryAppraiserFields],
    'Did not inspect exterior of comparable sales from street': [checkSupervisoryAppraiserFields],
    'Did inspect exterior of comparable sales from street': [checkSupervisoryAppraiserFields],
    'Comparable Sales Date of Inspection': [checkSupervisoryAppraiserFields],
    'Appraiser License': [checkAppraiserFieldsNotBlank],
    'E&O': [checkAppraiserFieldsNotBlank],
    'E&O Present': [checkAppraiserFieldsNotBlank],
    'E&O Insurance': [checkAppraiserFieldsNotBlank],
    'Policy Period From': [checkAppraiserFieldsNotBlank],
    'Policy Period To': [checkAppraiserFieldsNotBlank, checkDateGreaterThanToday],
    'License Valid To': [checkAppraiserFieldsNotBlank, checkDateGreaterThanToday],
    'License Vaild To': [checkAppraiserFieldsNotBlank, checkDateGreaterThanToday],
    'LICENSE/REGISTRATION/CERTIFICATION #': [checkAppraiserFieldsNotBlank, checkAppraiserLicenseConsistency],
    'State Certification #': [checkAppraiserLicenseGroup],
    'or State License #': [checkAppraiserLicenseGroup],
    'or Other (describe)': [checkAppraiserLicenseGroup],
    'State #': [checkAppraiserLicenseGroup],
    'This report was prepared under the following USPAP reporting option:\nAppraisal Report A written report prepared under Standards Rule 2-2(a).\nRestricted Appraisal Report A written report prepared under Standards Rule 2-2(b).': [checkUspapReportingOption],
    'This report was prepared under the following USPAP reporting option: Appraisal Report A written report prepared under Standards Rule 2-2(a). Restricted Appraisal Report A written report prepared under Standards Rule 2-2(b).': [checkUspapReportingOption],
    'This report was prepared under the following USPAP reporting option:': [checkUspapReportingOption],
    'USPAP Reporting Option': [checkUspapReportingOption],
    'This Report is one of the following types:': [checkUspapReportingOption],
    'UAD pages present in the report': [checkUadAndCertificationAddenda],
    'UAD Pages Present in the Report': [checkUadAndCertificationAddenda],
    'UAD Pages Present': [checkUadAndCertificationAddenda],
    'UAD & Certification Addenda': [checkUadAndCertificationAddenda],
    'UAD Definitions Addendum': [checkUadAndCertificationAddenda],
    'Limiting Conditions': [checkUadAndCertificationAddenda],
    'Statement of Assumptions and Limiting Conditions': [checkUadAndCertificationAddenda],
    'Appraiser Certification': [checkUadAndCertificationAddenda],
    "Appraiser's Certification": [checkUadAndCertificationAddenda],
    'Reasonable Exposure Time': [checkReasonableExposureTime],
    'Reasonable Exposure Time Comment': [checkReasonableExposureTime],
    'Exposure Comment': [checkReasonableExposureTime],
    'Appraiser Did not inspect subject property': [checkAppraiserInspection],
    'Did not inspect subject property (Appraiser)': [checkAppraiserInspection],
    'Appraiser Did Not Inspect': [checkAppraiserInspection],
    'Appraiser Did inspect exterior of subject property from street': [checkAppraiserInspection],
    'Did inspect exterior of subject property from street (Appraiser)': [checkAppraiserInspection],
    'Appraiser Did Inspect Exterior': [checkAppraiserInspection],
    'Appraiser Did inspect interior and exterior of subject property': [checkAppraiserInspection],
    'Did inspect interior and exterior of subject property (Appraiser)': [checkAppraiserInspection],
    'Appraiser Did Inspect Interior and Exterior': [checkAppraiserInspection],

    // General Validations
    'Assignment Type': [checkAssignmentTypeConsistency, checkTransactionTypeHtmlConsistency],
    'ASSIGNMENT TYPE': [checkAssignmentTypeConsistency, checkTransactionTypeHtmlConsistency],

    // Contract Section Validations
    "I did did not analyze the contract for sale for the subject purchase transaction. Explain the results of the analysis of the contract for sale or why the analysis was not performed.": [checkContractFieldsMandatory, checkContractAnalysisConsistency],
    "Contract Price $": [checkContractFieldsMandatory, checkContractAnalysisConsistency, checkContractPriceVsFinalValue],
    "Contract Price": [checkContractFieldsMandatory, checkContractAnalysisConsistency, checkContractPriceVsFinalValue],
    "Purchase Price $": [checkContractFieldsMandatory, checkContractAnalysisConsistency, checkContractPriceVsFinalValue],
    "Purchase Price": [checkContractFieldsMandatory, checkContractAnalysisConsistency, checkContractPriceVsFinalValue],
    "Purchase / Contract Price vs. Appraised Value Comment": [checkContractPriceVsValueComment],
    "Contract Price vs. Appraised Value Comment": [checkContractPriceVsValueComment],
    "Date of Contract": [checkContractFieldsMandatory, checkContractAnalysisConsistency, checkContractDateVsAsOfDate],
    "Date Of Contract": [checkContractFieldsMandatory, checkContractAnalysisConsistency, checkContractDateVsAsOfDate],
    "Contract Date": [checkContractFieldsMandatory, checkContractAnalysisConsistency, checkContractDateVsAsOfDate, checkVersion1ContractDateAdjustmentConsistency, checkVersion1ContractVsSaleDate],
    "Contract Date Adjustment": [checkVersion1ContractDateAdjustmentConsistency],
    "Sale Date": [checkVersion1ContractVsSaleDate],
    "Bathrooms - Full": [checkVersion1BathroomsAdjustmentConsistency],
    "Bathrooms - Full Adjustment": [checkVersion1BathroomsAdjustmentConsistency],
    "Bathrooms - Half": [checkVersion1BathroomsAdjustmentConsistency],
    "Bathrooms - Half Adjustment": [checkVersion1BathroomsAdjustmentConsistency],
    "Is property seller owner of public record?": [
      checkContractFieldsMandatory,
      checkContractAnalysisConsistency,
      (field, text, data) => checkYesNoOnly(field, text, data, {
        name: 'Is property seller owner of public record?'
      })],
    "Data Source(s) (Contract)": [checkContractFieldsMandatory, checkContractAnalysisConsistency],
    "Is there any financial assistance (loan charges, sale concessions, gift or downpayment assistance, etc.) to be paid by any party on behalf of the borrower?": [
      checkContractFieldsMandatory,
      checkContractAnalysisConsistency,
      (field, text, data) => checkYesNoOnly(field, text, data, {
        name: 'Is there any financial assistance (loan charges, sale concessions, gift or downpayment assistance, etc.) to be paid by any party on behalf of the borrower?'
      }),
      checkFinancialAssistanceInconsistency],
    "If Yes, report the total dollar amount and describe the items to be paid": [checkContractFieldsMandatory, checkFinancialAssistanceInconsistency, checkContractAnalysisConsistency],
  };

  validationRegistry['final value'] = [checkFinalValueConsistency, checkFinalValueBracketing, checkSubjectPriorSaleValueIncrease];
  validationRegistry['Final Value $'] = [checkFinalValueConsistency, checkFinalValueBracketing, checkSubjectPriorSaleValueIncrease];
  validationRegistry['opinion of the market value, as defined, of the real property that is the subject of this report is $'] = [checkFinalValueConsistency, checkFinalValueBracketing, checkSubjectPriorSaleValueIncrease];
  validationRegistry['OPINION OF THE MARKET VALUE, AS DEFINED, OF THE REAL PROPERTY THAT IS THE SUBJECT OF THIS REPORT IS $'] = [checkFinalValueConsistency, checkFinalValueBracketing, checkSubjectPriorSaleValueIncrease];
  validationRegistry['Opinion of Market Value'] = [checkFinalValueConsistency, checkFinalValueBracketing, checkSubjectPriorSaleValueIncrease];
  validationRegistry['Comment on Increase in Value'] = [checkSubjectPriorSaleValueIncrease];
  validationRegistry['Prior Sale Increase Comment'] = [checkSubjectPriorSaleValueIncrease];
  validationRegistry['Comment on Value Increase (>15%)'] = [checkSubjectPriorSaleValueIncrease];
  validationRegistry['Comment for increase in value'] = [checkSubjectPriorSaleValueIncrease];
  const indicatedValValidators = [checkFinalValueConsistency, checkFinalValueBracketing, checkPredominantPriceVsIndicatedValue, checkSubjectPriorSaleValueIncrease, checkPriorSaleHistoryFieldsNotBlank];
  validationRegistry['Indicated Value by Sales Comparison Approach $'] = indicatedValValidators;
  validationRegistry['Indicated Value by Sales Comparison Approach'] = indicatedValValidators;
  validationRegistry['Indicated Value by: Sales Comparison Approach $'] = indicatedValValidators;
  validationRegistry['Prior Sale History: Indicated Value by Sales Comparison Approach $'] = indicatedValValidators;
  validationRegistry['Prior Sale History: Indicated Value by Sales Comparison Approach'] = indicatedValValidators;

  const reconciliationFieldsToValidate = [
    'Indicated Value by: Sales Comparison Approach $',
    'Cost Approach (if developed)',
    'Income Approach (if developed) $',
    'Income Approach (if developed) $ Comment',
    'This appraisal is made "as is", subject to completion per plans and specifications on the basis of a hypothetical condition that the improvements have been completed, subject to the following repairs or alterations on the basis of a hypothetical condition that the repairs or alterations have been completed, or subject to the following required inspection based on the extraordinary assumption that the condition or deficiency does not require alteration or repair:',
    "opinion of the market value, as defined, of the real property that is the subject of this report is $",
    "as of", "final value",
    "Sales Comparison Approach Indicated Value",
    "Income Approach Indicated Value",
    "Cost Approach Indicated Value",
    "Reason for Exclusion (Income Approach)",
    "Opinion of Market Value",
    "Market Value Condition",
    "Reasonable Exposure Time",
    "Effective Date of Appraisal",
    "Reconciliation of Market Value",
    "Apparent Defects, Damages, Deficiencies"
  ];
  reconciliationFieldsToValidate.forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    validationRegistry[field].push(checkReconciliationFieldsNotBlank);
  });
  // Appraiser Validations
  const appraiserFieldsToValidate = [
    "Signature", "Name", "Company Name", "Company Address", "Telephone Number",
    "Email Address", "Date of Signature and Report", "Effective Date of Appraisal",
    "State Certification #", "or State License #", "or Other (describe)", "State #",
    "State", "Expiration Date of Certification or License", "ADDRESS OF PROPERTY APPRAISED",
    "APPRAISED VALUE OF SUBJECT PROPERTY $", "LENDER/CLIENT Name", "Lender/Client Company Name",
    "Lender/Client Company Address", "Lender/Client Email Address",
    "Appraiser Certifications",
    "Appraiser Signature",
    "Appraiser Name",
    "Appraiser Credential Level",
    "Appraiser ID",
    "Appraiser State",
    "Appraiser License Expiration Date"
  ];

  appraiserFieldsToValidate.forEach(field => {
    if (!validationRegistry[field]) {
      validationRegistry[field] = [];
    }
    validationRegistry[field].push(checkAppraiserFieldsNotBlank);
  });

  ['Date of Signature and Report', 'Date of Signature', 'Date Signed', 'Report Signed Date'].forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    if (!validationRegistry[field].includes(checkSignatureDateVsEffectiveDate)) {
      validationRegistry[field].push(checkSignatureDateVsEffectiveDate);
    }
  });
  ['Effective Date of Appraisal', 'Effective Date'].forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    if (!validationRegistry[field].includes(checkSignatureDateVsEffectiveDate)) {
      validationRegistry[field].push(checkSignatureDateVsEffectiveDate);
    }
  });

  validationRegistry['Lender/Client Company Address'].push(checkLenderAddressInconsistency);
  validationRegistry['Lender/Client Company Name'].push(checkSubjectLenderNameVsHtml, checkLenderNameInconsistency, checkClientNameHtmlConsistency, checkUnpaidLender);
  validationRegistry['LENDER/CLIENT Name'] = [checkLenderClientFastappName, checkUnpaidLender];
  validationRegistry['Lender/Client Name'] = [checkLenderClientFastappName, checkUnpaidLender];
  validationRegistry['LICENSE/REGISTRATION/CERTIFICATION #'] = [checkAppraiserLicenseConsistency];

  // HTML Data Validations
  validationRegistry['Client Name'] = [checkSubjectLenderNameVsHtml, checkClientNameHtmlConsistency];
  validationRegistry['CLIENT NAME'] = [checkSubjectLenderNameVsHtml, checkClientNameHtmlConsistency];
  validationRegistry['Client/Lender on Report'] = [checkSubjectLenderNameVsHtml, checkClientNameHtmlConsistency];
  validationRegistry['CLIENT/LENDER ON REPORT'] = [checkSubjectLenderNameVsHtml, checkClientNameHtmlConsistency];
  validationRegistry['Client Address'] = [checkLenderAddressHtmlInconsistency, checkClientAddressHtmlConsistency];
  validationRegistry['CLIENT ADDRESS'] = [checkLenderAddressHtmlInconsistency, checkClientAddressHtmlConsistency];
  validationRegistry['Lender Address'] = [checkLenderAddressHtmlInconsistency, checkClientAddressHtmlConsistency];
  validationRegistry['LENDER ADDRESS'] = [checkLenderAddressHtmlInconsistency, checkClientAddressHtmlConsistency];
  validationRegistry['Borrower (and Co-Borrower)'] = [checkBorrowerHtmlConsistency];
  validationRegistry['Transaction Type'] = [checkTransactionTypeHtmlConsistency];
  validationRegistry['TRANSACTION TYPE'] = [checkTransactionTypeHtmlConsistency];
  validationRegistry['Appraisal Type'] = [checkAppraisalTypeHtmlConsistency];
  validationRegistry['APPRAISAL TYPE'] = [checkAppraisalTypeHtmlConsistency];
  validationRegistry['appraisal type'] = [checkAppraisalTypeHtmlConsistency];
  validationRegistry['From Type'] = [checkAppraisalTypeHtmlConsistency];
  validationRegistry['FROM TYPE'] = [checkAppraisalTypeHtmlConsistency];
  validationRegistry['from type'] = [checkAppraisalTypeHtmlConsistency];
  validationRegistry['Form Type'] = [checkAppraisalTypeHtmlConsistency];
  validationRegistry['FORM TYPE'] = [checkAppraisalTypeHtmlConsistency];
  validationRegistry['form type'] = [checkAppraisalTypeHtmlConsistency];
  validationRegistry['Property County'] = [checkCountyHtmlConsistency];
  validationRegistry['PROPERTY COUNTY'] = [checkCountyHtmlConsistency];
  validationRegistry['property county'] = [checkCountyHtmlConsistency];
  validationRegistry['Assigned to Vendor(s)'] = [checkAppraiserVendorNameConsistency];
  validationRegistry['ASSIGNED TO VENDOR(S)'] = [checkAppraiserVendorNameConsistency];
  validationRegistry['assigned to vendor(s)'] = [checkAppraiserVendorNameConsistency];
  validationRegistry['Assigned to Vendor'] = [checkAppraiserVendorNameConsistency];
  validationRegistry['ASSIGNED TO VENDOR'] = [checkAppraiserVendorNameConsistency];
  validationRegistry['assigned to vendor'] = [checkAppraiserVendorNameConsistency];

  validationRegistry['Policy Period To'] = [checkDateGreaterThanToday];
  validationRegistry['License Vaild To'] = [checkDateGreaterThanToday];

  // Cost Approach Validations
  validationRegistry["ESTIMATED/REPRODUCTION / REPLACEMENT COST NEW"] = [checkCostNew];
  validationRegistry["Estimated"] = [checkCostNew];
  validationRegistry["ESTIMATED COST NEW TYPE"] = [checkCostNew];
  validationRegistry["Estimated Cost New Type"] = [checkCostNew];
  validationRegistry["Source of cost data"] = [checkSourceOfCostData];
  validationRegistry["Source of Cost Data"] = [checkSourceOfCostData];
  validationRegistry["Indicated Value By Cost Approach......................................................=$"] = [checkIndicatedValueByCostApproach];
  validationRegistry["Indicated Value by Cost Approach"] = [checkIndicatedValueByCostApproach];

  const costReplicationFields = [
    "Provide adequate information for the lender/client to replicate the below cost figures and calculations.",
    "Provide adequate information for the lender/client to replicate the below cost figures and calculations",
    "Comments on Cost Approach (gross living area calculations, depreciation, etc.)",
    "Support for the opinion of site value (summary of comparable land sales or other methods for estimating site value)"
  ];
  costReplicationFields.forEach(f => {
    if (!validationRegistry[f]) validationRegistry[f] = [];
    validationRegistry[f].push(checkBplCostApproachReplication);
  });

  const opinionOfSiteFields = [
    "OPINION OF SITE VALUE = $ ................................................",
    "OPINION OF SITE VALUE",
    "Opinion of Site Value",
    "Opinion of Site Value $",
    "OPINION OF SITE VALUE $"
  ];
  opinionOfSiteFields.forEach(f => {
    validationRegistry[f] = [checkOpinionOfSiteValue];
  });

  const remainingEconomicLifeFields = [
    "Estimated Remaining Economic Life (HUD and VA only)",
    "Remaining Economic Life",
    "Estimated Remaining Economic Life",
    "Estimated Remaining Economic Life Years"
  ];
  remainingEconomicLifeFields.forEach(f => {
    validationRegistry[f] = [checkRemainingEconomicLife];
  });

  const costApproachFieldsToValidate = [
    "Estimated", "Source of cost data", "Quality rating from cost service ",
    "Effective date of cost data ", "Comments on Cost Approach (gross living area calculations, depreciation, etc.)",
    "Dwelling", "Garage/Carport ",
    " Total Estimate of Cost-New  = $ ...................", "Depreciation ",
    "Depreciated Cost of Improvements......................................................=$ ",
    "“As-is” Value of Site Improvements......................................................=$",
    "Indicated Value By Cost Approach......................................................=$",
    "Indicated Value by Cost Approach",
    "Depreciated Cost of Dwellings",
    "As Is Value of Site Improvements",
    "Above Grade Finished Area",
    "Cost Per Square Foot",
    "Depreciated Cost",
    "Physical Depreciation",
    "Functional Depreciation",
    "External Depreciation",
    "Total Depreciation",
    "Effective Age",
    "Site Improvement Description",
    "Site Improvement Amount",
    "Primary Site Valuation Method",
    "Land Comparable Number",
    "Land Comparable Address",
    "Land Comparable County",
    "Land Comparable Data Source",
    "Land Comparable Assessor Parcel Number (APN)",
    "Land Comparable Site Size",
    "Land Comparable Sale Date",
    "Land Comparable Sale Price",
    "Commentary on Remaining Economic Life",
    "Commentary on Effective Age",
    "Reconciliation of Site Value",
    "General Description",
    "Cost Type",
    "Cost Data Source",
    "Quality Rating",
    "Effective Date",
    "Cost Method",
    "Depreciation Method",
    "Cost Approach Commentary",
    "Cost Approach Exhibits"
  ];
  costApproachFieldsToValidate.forEach(field => {
    if (!validationRegistry[field]) {
      validationRegistry[field] = [];
    }
    validationRegistry[field].push(checkCostApproachFieldsNotBlank);
  });


  [
    "I did did not research the sale or transfer history of the subject property and comparable sales. If not, explain",
    "I did did not research the sale or transfer history of the subject property and comparable sales",
    "Prior Sale History: I did did not research the sale or transfer history of the subject property and comparable sales"
  ].forEach(f => {
    if (!validationRegistry[f]) validationRegistry[f] = [];
    if (!validationRegistry[f].includes(checkResearchHistory)) validationRegistry[f].push(checkResearchHistory);
  });

  [
    "My research did did not reveal any prior sales or transfers of the subject property for the three years prior to the effective date of this appraisal.",
    "My research did did not reveal any prior sales or transfers of the subject property for the three years prior to the effective date of this appraisal",
    "Prior Sale History: My research did did not reveal any prior sales or transfers of the subject property for the three years prior to the effective date of this appraisal"
  ].forEach(f => {
    if (!validationRegistry[f]) validationRegistry[f] = [];
    if (!validationRegistry[f].includes(checkSubjectPriorSales)) validationRegistry[f].push(checkSubjectPriorSales);
  });

  [
    "My research did did not reveal any prior sales or transfers of the comparable sales for the year prior to the date of sale of the comparable sale.",
    "My research did did not reveal any prior sales or transfers of the comparable sales for the year prior to the date of sale of the comparable sale",
    "Prior Sale History: My research did did not reveal any prior sales or transfers of the comparable sales for the year prior to the date of sale of the comparable sale"
  ].forEach(f => {
    if (!validationRegistry[f]) validationRegistry[f] = [];
    if (!validationRegistry[f].includes(checkComparablePriorSales)) validationRegistry[f].push(checkComparablePriorSales);
  });

  [
    "Data Source(s) for subject property research",
    "Data source(s) for subject property research",
    "Data source(s) for subject",
    "Prior Sale History: Data source(s) for subject",
    "Subject Transfer History Data Source",
    "Data Source(s) for comparable sales research",
    "Data source(s) for comparable sales research",
    "Data source(s) for comparables",
    "Prior Sale History: Data source(s) for comparables",
    "Summary of Sales Comparison Approach"
  ].forEach(f => {
    if (!validationRegistry[f]) validationRegistry[f] = [];
    if (!validationRegistry[f].includes(checkDataSourceNotBlank)) validationRegistry[f].push(checkDataSourceNotBlank);
  });

  [
    "Effective Date of Data Source(s) for prior sale",
    "Effective Date of Data Source(s)",
    "Effective date of data source(s)",
    "Prior Sale History: Effective Date of Data Source(s)",
    "Prior Sale History: Effective date of data source(s)"
  ].forEach(f => {
    if (!validationRegistry[f]) validationRegistry[f] = [];
    if (!validationRegistry[f].includes(checkEffectiveDateIsCurrentYear)) validationRegistry[f].push(checkEffectiveDateIsCurrentYear);
  });

  [
    "Date of Prior Sale/Transfer",
    "Prior Sale History: Date of Prior Sale/Transfer"
  ].forEach(f => {
    if (!validationRegistry[f]) validationRegistry[f] = [];
    if (!validationRegistry[f].includes(checkSubjectPriorSaleDate)) validationRegistry[f].push(checkSubjectPriorSaleDate, checkCompPriorSaleDate);
  });

  [
    "Price of Prior Sale/Transfer",
    "Prior Sale History: Price of Prior Sale/Transfer",
    "Comparable Transfer Amount"
  ].forEach(f => {
    if (!validationRegistry[f]) validationRegistry[f] = [];
    if (!validationRegistry[f].includes(checkPriorSalePrice)) validationRegistry[f].push(checkPriorSalePrice);
  });

  const incomeApproachFieldsToValidate = [
    "Estimated Monthly Market Rent $", "X Gross Rent Multiplier  = $",
    "Indicated Value by Income Approach", "Summary of Income Approach (including support for market rent and GRM) "
  ];
  incomeApproachFieldsToValidate.forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    validationRegistry[field].push(checkIncomeApproachFieldsNotBlank);
    if (INCOME_APPROACH_1007_REQUIRED_FIELDS.includes(field)) {
      validationRegistry[field].push((f, text, d, path, sName) =>
        checkIncomeApproach1007Required(f, text, d, path, sName, formTypeVal)
      );
    }
  });

  if (!validationRegistry['Estimated Monthly Market Rent $']) validationRegistry['Estimated Monthly Market Rent $'] = [];
  validationRegistry['Estimated Monthly Market Rent $'].push(checkRentScheduleToBeAmountConsistency);

  if (!validationRegistry['Indicated Value by Income Approach']) validationRegistry['Indicated Value by Income Approach'] = [];
  validationRegistry['Indicated Value by Income Approach'].push(checkIncomeApproachIndicatedValueConsistency);

  if (!validationRegistry['Income Approach (if developed) $']) validationRegistry['Income Approach (if developed) $'] = [];
  validationRegistry['Income Approach (if developed) $'].push(checkIncomeApproachIndicatedValueConsistency);

  if (!validationRegistry['Cost Approach (if developed)']) validationRegistry['Cost Approach (if developed)'] = [];
  validationRegistry['Cost Approach (if developed)'].push(checkCostApproachMatchConsistency);

  if (!validationRegistry['Cost Approach (if developed) $']) validationRegistry['Cost Approach (if developed) $'] = [];
  validationRegistry['Cost Approach (if developed) $'].push(checkCostApproachMatchConsistency);

  if (!validationRegistry['Indicated Value By Cost Approach......................................................=$']) validationRegistry['Indicated Value By Cost Approach......................................................=$'] = [];
  validationRegistry['Indicated Value By Cost Approach......................................................=$'].push(checkCostApproachMatchConsistency);

  if (!validationRegistry['Indicated Value by Cost Approach']) validationRegistry['Indicated Value by Cost Approach'] = [];
  validationRegistry['Indicated Value by Cost Approach'].push(checkCostApproachMatchConsistency);

  const pudInformationFieldsToValidate = [
    "PUD Fees $", "PUD Fees (per month)", "PUD Fees (per year)",
    "Is the developer/builder in control of the Homeowners' Association (HOA)?", "Unit type(s)",
    "Provide the following information for PUDs ONLY if the developer/builder is in control of the HOA and the subject property is an attached dwelling unit.",
    "Legal Name of Project", "Total number of phases", "Total number of units",
    "Total number of units sold", "Total number of units rented", "Total number of units for sale",
    "Data source(s)", "Was the project created by the conversion of existing building(s) into a PUD?",
    " If Yes, date of conversion", "Does the project contain any multi-dwelling units? Yes No Data",
    "Are the units, common elements, and recreation facilities complete?", "If No, describe the status of completion.",
    "Are the common elements leased to or by the Homeowners' Association?",
    "If Yes, describe the rental terms and options.", "Describe common elements and recreational facilities."
  ];
  pudInformationFieldsToValidate.forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    validationRegistry[field].push(checkPudInformationFieldsNotBlank, checkPudControlAndFees);
  });

  const marketConditionsFieldsToValidate = [
    "Instructions:", "Seller-(developer, builder, etc.)paid financial assistance prevalent?",
    "Explain in detail the seller concessions trends for the past 12 months (e.g., seller contributions increased from 3% to 5%, increasing use of buydowns, closing costs, condo fees, options, etc.).",
    "Are foreclosure sales (REO sales) a factor in the market?", "If yes, explain (including the trends in listings and sales of foreclosed properties).",
    "Cite data sources for above information.", "Summarize the above information as support for your conclusions in the Neighborhood section of the appraisal report form. If you used any additional information, such as an analysis of pending sales and/or expired and withdrawn listings, to formulate your conclusions, provide both an explanation and support for your conclusions."
  ];
  marketConditionsFieldsToValidate.forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    validationRegistry[field].push(checkMarketConditionsFieldsNotBlank);
  });

  PROJECT_INFO_FIELDS_TO_CHECK.forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    if (!validationRegistry[field].includes(checkProjectInfoFieldsNotBlank)) {
      validationRegistry[field].push(checkProjectInfoFieldsNotBlank);
    }
  });

  if (!validationRegistry['# of Units']) validationRegistry['# of Units'] = [];
  validationRegistry['# of Units'].push(checkProjectUnitsConsistency, checkProjectUnitsBreakdownSum);

  if (!validationRegistry['# of Units Completed']) validationRegistry['# of Units Completed'] = [];
  validationRegistry['# of Units Completed'].push(checkProjectUnitsConsistency);

  if (!validationRegistry['# of Units (Project Completed)']) validationRegistry['# of Units (Project Completed)'] = [];
  validationRegistry['# of Units (Project Completed)'].push(checkProjectUnitsConsistency);

  if (!validationRegistry['# of Units For Sale']) validationRegistry['# of Units For Sale'] = [];
  validationRegistry['# of Units For Sale'].push(checkProjectUnitsBreakdownSum);

  if (!validationRegistry['# of Units for Sale']) validationRegistry['# of Units for Sale'] = [];
  validationRegistry['# of Units for Sale'].push(checkProjectUnitsBreakdownSum);

  if (!validationRegistry['# of Units Rented']) validationRegistry['# of Units Rented'] = [];
  validationRegistry['# of Units Rented'].push(checkProjectUnitsBreakdownSum);

  if (!validationRegistry['# of Owner Occupied Units']) validationRegistry['# of Owner Occupied Units'] = [];
  validationRegistry['# of Owner Occupied Units'].push(checkProjectUnitsBreakdownSum);

  PROJECT_ANALYSIS_FIELDS_TO_CHECK.forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    if (!validationRegistry[field].includes(checkProjectAnalysisFieldsNotBlank)) {
      validationRegistry[field].push(checkProjectAnalysisFieldsNotBlank);
    }
  });

  UNIT_DESCRIPTIONS_FIELDS_TO_CHECK.forEach(field => {
    if (!validationRegistry[field]) {
      validationRegistry[field] = [];
    }
    if (!validationRegistry[field].includes(checkUnitDescriptionsFieldsNotBlank)) {
      validationRegistry[field].push(checkUnitDescriptionsFieldsNotBlank);
    }
  });

  ['Unit Charge$', 'Unit Charge $', 'per month X 12 = $', ' per month X 12 = $'].forEach(field => {
    if (!validationRegistry[field]) {
      validationRegistry[field] = [];
    }
    if (!validationRegistry[field].includes(checkUnitChargeCalculation)) {
      validationRegistry[field].unshift(checkUnitChargeCalculation);
    }
  });

  const projectSiteFieldsToValidate = [
    "Topography", "Size", "Density", "View", "Specific Zoning Classification", "Zoning Description",
    "Zoning Compliance", "Is the highest and best use of subject property as improved (or as proposed per plans and specifications) the present use?",
    "Electricity", "Gas", "Water", "Sanitary Sewer", "Street", "Alley", "FEMA Special Flood Hazard Area",
    "FEMA Flood Zone", "FEMA Map #", "FEMA Map Date", "Are the utilities and off-site improvements typical for the market area? If No, describe",
    "Are there any adverse site conditions or external factors (easements, encroachments, environmental conditions, land uses, etc.)? If Yes, describe",
  ];
  projectSiteFieldsToValidate.forEach(field => {
    if (!validationRegistry[field]) {
      validationRegistry[field] = [];
    }
    validationRegistry[field].push(checkProjectSiteFieldsNotBlank);
  });

  ['TOPOGRAPHY', 'SIZE', 'DENSITY'].forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    validationRegistry[field].push(checkProjectSiteFieldsNotBlank);
  });

  PRIOR_SALE_HISTORY_FIELDS_TO_CHECK.forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    validationRegistry[field].push(checkPriorSaleHistoryFieldsNotBlank);
    validationRegistry[field].push(checkSubjectPriorSaleValueIncrease);
  });

  const infoOfSalesFieldsToValidate = [
    "There are ____ comparable properties currently offered for sale in the subject neighborhood ranging in price from$ ___to $___",
    "There are ___comparable sales in the subject neighborhoodwithin the past twelvemonths ranging in sale price from$___ to $____",
    "THERE ARE ____ COMPARABLE PROPERTIES CURRENTLY OFFERED FOR SALE IN THE SUBJECT NEIGHBORHOOD RANGING IN PRICE FROM $ ___ TO $ ___",
    "THERE ARE ___ COMPARABLE PROPERTIES CURRENTLY OFFERED FOR SALE IN THE SUBJECT NEIGHBORHOOD RANGING IN PRICE FROM$ ___TO $___",
    "THERE ARE ___COMPARABLE SALES IN THE SUBJECT NEIGHBORHOODWITHIN THE PAST TWELVEMONTHS RANGING IN SALE PRICE FROM$___ TO $____",
    "THERE ARE ___ COMPARABLE SALES IN THE SUBJECT NEIGHBORHOOD WITHIN THE PAST TWELVE MONTHS RANGING IN SALE PRICE FROM $ ___ TO $ ___",
    "Comparable Properties Currently Offered for Sale",
    "Comparable Sales in the Subject Neighborhood within the Past Twelve Months"
  ];
  infoOfSalesFieldsToValidate.forEach(field => {
    if (!validationRegistry[field]) {
      validationRegistry[field] = [];
    }
    validationRegistry[field].push(checkInfoOfSalesFieldsNotBlank);
  });

  const condoForeclosureFieldsToValidate = [
    "Are foreclosure sales (REO sales) a factor in the project?",
    "If yes, indicate the number of REO listings and explain the trends in listings and sales of foreclosed properties.",
    "Summarize the above trends and address the impact on the subject unit and project."
  ];
  condoForeclosureFieldsToValidate.forEach(field => {
    if (!validationRegistry[field]) validationRegistry[field] = [];
    validationRegistry[field].push(checkCondoForeclosureFieldsNotBlank);
  });

  if (!validationRegistry['Sales Comparison Approach Indicated Value']) validationRegistry['Sales Comparison Approach Indicated Value'] = [];
  validationRegistry['Sales Comparison Approach Indicated Value'].push(checkFiveValuesConsistency);

  const isV1Form = formTypeVal === 'Appraisal Version #1' || formTypeVal === 'Version 1' || formTypeVal === 'Version1';

  if (!validationRegistry['Effective Date of Appraisal']) validationRegistry['Effective Date of Appraisal'] = [];
  validationRegistry['Effective Date of Appraisal'].push(checkEffectiveDatesConsistency);

  if (!validationRegistry['Inspection Date']) validationRegistry['Inspection Date'] = [];
  validationRegistry['Inspection Date'].push(checkEffectiveDatesConsistency);

  if (!validationRegistry['Effective Date']) validationRegistry['Effective Date'] = [];
  validationRegistry['Effective Date'].push(checkEffectiveDatesConsistency);

  if (isV1Form) {
    if (!validationRegistry['Opinion of Market Value']) validationRegistry['Opinion of Market Value'] = [];
    validationRegistry['Opinion of Market Value'].push(checkFiveValuesConsistency);

    if (!validationRegistry['Median Sale Price']) validationRegistry['Median Sale Price'] = [];
    validationRegistry['Median Sale Price'].push(checkFiveValuesConsistency);

    if (!validationRegistry['Indicated Value by Sales Comparison Approach']) validationRegistry['Indicated Value by Sales Comparison Approach'] = [];
    validationRegistry['Indicated Value by Sales Comparison Approach'].push(checkFiveValuesConsistency);

    if (!validationRegistry['Indicated Value by Sales Comparison Approach $']) validationRegistry['Indicated Value by Sales Comparison Approach $'] = [];
    validationRegistry['Indicated Value by Sales Comparison Approach $'].push(checkFiveValuesConsistency);

    if (!validationRegistry['Indicated Value by Sales Comparison Approach Indicated']) validationRegistry['Indicated Value by Sales Comparison Approach Indicated'] = [];
    validationRegistry['Indicated Value by Sales Comparison Approach Indicated'].push(checkFiveValuesConsistency);

    validationRegistry['Effective Date of Appraisal'].push(checkVersion1EffectiveDatesConsistency);
    validationRegistry['Inspection Date'].push(checkVersion1EffectiveDatesConsistency);
    validationRegistry['Effective Date'].push(checkVersion1EffectiveDatesConsistency);

    if (!validationRegistry['Overall Quality']) validationRegistry['Overall Quality'] = [];
    validationRegistry['Overall Quality'].push(checkVersion1OverallQualityConditionAdjustmentConsistency);

    if (!validationRegistry['Overall Quality Adjustment']) validationRegistry['Overall Quality Adjustment'] = [];
    validationRegistry['Overall Quality Adjustment'].push(checkVersion1OverallQualityConditionAdjustmentConsistency);

    if (!validationRegistry['Overall Condition']) validationRegistry['Overall Condition'] = [];
    validationRegistry['Overall Condition'].push(checkVersion1OverallQualityConditionAdjustmentConsistency);

    if (!validationRegistry['Overall Condition Adjustment']) validationRegistry['Overall Condition Adjustment'] = [];
    validationRegistry['Overall Condition Adjustment'].push(checkVersion1OverallQualityConditionAdjustmentConsistency);

    ['Overall Quality', 'Exterior Quality', 'Interior Quality', 'Exterior Quality Rating', 'Interior Quality Rating'].forEach(field => {
      if (!validationRegistry[field]) validationRegistry[field] = [];
      validationRegistry[field].push(checkPropertyQualityConsistency);
    });

    ['Overall Condition', 'Exterior Condition', 'Interior Condition', 'Exterior Condition Rating', 'Interior Condition Rating'].forEach(field => {
      if (!validationRegistry[field]) validationRegistry[field] = [];
      validationRegistry[field].push(checkPropertyConditionConsistency);
    });

    ['Highest and Best Use as Improved (Present Use)', 'Legally Permissible', 'Physically Possible', 'Financially Feasible', 'Maximally Productive'].forEach(field => {
      if (!validationRegistry[field]) validationRegistry[field] = [];
      validationRegistry[field].push(checkHbuConsistency);
    });

    ['Indicated Value by Cost Approach', 'Cost Approach Indicated Value'].forEach(field => {
      if (!validationRegistry[field]) validationRegistry[field] = [];
      validationRegistry[field].push(checkCostApproachConsistency);
    });

    ['Attachment Type', 'Attached / Detached'].forEach(field => {
      if (!validationRegistry[field]) validationRegistry[field] = [];
      validationRegistry[field].push(checkAttachmentTypeConsistency);
    });

    ['Property Rights Appraised'].forEach(field => {
      if (!validationRegistry[field]) validationRegistry[field] = [];
      validationRegistry[field].push(checkPropertyRightsConsistency);
    });

    ['Appraiser Credential Level'].forEach(field => {
      if (!validationRegistry[field]) validationRegistry[field] = [];
      validationRegistry[field].push(checkAppraiserCredentialLevelConsistency);
    });

    ['Total Gross Living Area', 'Total Gross Living Area:', 'Square Feet of Gross Living Area Above Grade', 'Gross Living Area', 'Gross Living Area sq.ft.'].forEach(field => {
      if (!validationRegistry[field]) validationRegistry[field] = [];
      validationRegistry[field].push(checkCostApproachGlaConsistency);
    });

    [
      'Describe any additions or modifications (decks, rooms, remodeling, etc.):',
      'Describe any additions or modifications (decks, rooms, remodeling, etc.)',
      'Describe any additions or modifications (decks, rooms, remodeling, etc.',
      'Additions/Modifications Description',
      'Additions or Modifications'
    ].forEach(field => {
      if (!validationRegistry[field]) validationRegistry[field] = [];
      validationRegistry[field].push(checkAdditionsOrModifications);
    });
  }

  const getValidationInfo = (lookupField, text, data, fieldPath, saleName, manualValidations, isAdjustment) => {
    let validationResult = null;
    let isValBlank = (text === undefined || text === null || String(text).trim() === '');

    const disallowedRes = checkDisallowedPhrases(lookupField, text);
    if (disallowedRes && disallowedRes.isError) {
      const msgUpper = String(disallowedRes.message || '').toUpperCase();
      const isSeeAttachedOnly =
        msgUpper.includes("'SEE ATTACHED'") ||
        msgUpper.includes("'SEE ATTACHED ADDENDUM'") ||
        msgUpper.includes("'SEE ATTACHED ADDENDUN'");
      let hasExtractedComment = false;
      if (isSeeAttachedOnly && typeof lookupField === 'string') {
        const cKey1 = `${lookupField} Comment`;
        const cKey2 = `${lookupField} Commentary`;
        const secKey = Array.isArray(fieldPath) && fieldPath.length > 1 ? fieldPath[0] : null;
        const cVal =
          data?.[cKey1] ??
          data?.[cKey2] ??
          (secKey ? data?.[secKey]?.[cKey1] ?? data?.[secKey]?.[cKey2] : undefined) ??
          allData?.[cKey1] ??
          allData?.[cKey2] ??
          (secKey ? allData?.[secKey]?.[cKey1] ?? allData?.[secKey]?.[cKey2] : undefined) ??
          '';
        if (String(cVal).trim() !== '' && !/^see\s+(?:attached|addend)/i.test(String(cVal).trim())) {
          hasExtractedComment = true;
        }
      }
      if (!hasExtractedComment) {
        validationResult = disallowedRes;
      }
    }

    if (!validationResult && customValidation && typeof customValidation === 'function') {
      const customRes = customValidation(lookupField, text, data, fieldPath, saleName);
      if (customRes) validationResult = customRes;
    }

    const isSupervisory = String(lookupField || '').toLowerCase().includes('supervisory') ||
      (Array.isArray(fieldPath) && fieldPath.some(p => String(p).toLowerCase().includes('supervisory')));

    if (!disableValidation && !validationResult) {
      let checksToRun = [...(validationRegistry[lookupField] || [])];
      if (checksToRun.length === 0 && typeof lookupField === 'string') {
        const matchingKey = Object.keys(validationRegistry).find(
          k => k.trim().toLowerCase() === lookupField.trim().toLowerCase()
        );
        if (matchingKey) {
          checksToRun = [...(validationRegistry[matchingKey] || [])];
        }
      }
      if (checksToRun.length === 0 && typeof lookupField === 'string') {
        const lowerLookup = lookupField.toLowerCase();
        if (lowerLookup.includes('replicate the below cost figures')) {
          checksToRun = [checkBplCostApproachReplication];
        } else if (lowerLookup.includes('comparable properties currently offered for sale') ||
          lowerLookup.includes('properties currently offered for sale') ||
          lowerLookup.includes('comparable sales in the subject neighborhood') ||
          (lowerLookup.includes('comparable sales') && lowerLookup.includes('twelve'))) {
          checksToRun = [checkInfoOfSalesFieldsNotBlank];
        } else if (lowerLookup.includes('report data source(s) used') || lowerLookup.includes('offering price(s)')) {
          checksToRun = [checkReportDataSourceOfferingPriceDate, checkSubjectFieldsNotBlank];
        } else if (lowerLookup.includes('condition of the project') || lowerLookup.includes('condition of the property')) {
          checksToRun = [checkProjectAndPropertyCondition];
        } else if (lowerLookup === '# of units') {
          checksToRun = [checkProjectInfoFieldsNotBlank, checkProjectUnitsConsistency, checkProjectUnitsBreakdownSum];
        } else if (lowerLookup === '# of units completed' || lowerLookup === '# of units (project completed)' || lowerLookup === '# of units (if project completed)') {
          checksToRun = [checkProjectInfoFieldsNotBlank, checkProjectUnitsConsistency];
        } else if (lowerLookup === '# of units for sale' || lowerLookup === '# of units rented' || lowerLookup === '# of owner occupied units') {
          checksToRun = [checkProjectInfoFieldsNotBlank, checkProjectUnitsBreakdownSum];
        } else if (PROJECT_INFO_FIELDS_TO_CHECK.some(f => f.trim().toLowerCase() === lowerLookup.trim()) || (findCondoConditionalConfig && findCondoConditionalConfig(lookupField))) {
          checksToRun = [checkProjectInfoFieldsNotBlank];
        } else if (PROJECT_ANALYSIS_FIELDS_TO_CHECK.some(f => f.trim().toLowerCase() === lowerLookup.trim()) || (findProjectAnalysisConditionalConfig && findProjectAnalysisConditionalConfig(lookupField))) {
          checksToRun = [checkProjectAnalysisFieldsNotBlank];
        } else if (UNIT_DESCRIPTIONS_FIELDS_TO_CHECK.some(f => f.trim().toLowerCase() === lowerLookup.trim())) {
          checksToRun = [checkUnitDescriptionsFieldsNotBlank];
        } else if (PRIOR_SALE_HISTORY_FIELDS_TO_CHECK.some(f => f.trim().toLowerCase() === lowerLookup.trim())) {
          checksToRun = [checkPriorSaleHistoryFieldsNotBlank];
        } else if (lowerLookup.includes('this appraisal is made') || lowerLookup === 'reconciliation status') {
          checksToRun = [checkAppraisalCondition];
        } else if (lowerLookup === 'existing/proposed/under const.' || lowerLookup === 'existing/proposed/under construction' || lowerLookup === 'status' || lowerLookup === 'construction status' || lowerLookup.includes('existing/proposed')) {
          checksToRun = [checkExistingProposedUnderConst, checkConstructionStatusAndReconciliation];
        } else if (lowerLookup === 'appraisal type' || lowerLookup === 'appraisal_type') {
          checksToRun = [checkAppraisalTypeHtmlConsistency];
        } else if (lowerLookup === 'property address' || lowerLookup === 'property_address') {
          checksToRun = [checkPropertyAddressHtmlConsistency, checkSubjectFieldsNotBlank];
        } else if (lowerLookup === 'full address' || lowerLookup === 'full_address') {
          checksToRun = [checkPropertyAddressHtmlConsistency, checkFullAddressConsistency];
        } else if (lowerLookup === 'property county' || lowerLookup === 'property_county') {
          checksToRun = [checkCountyHtmlConsistency];
        } else if (lowerLookup === 'from type' || lowerLookup === 'form type' || lowerLookup === 'form_type') {
          checksToRun = [checkAppraisalTypeHtmlConsistency];
        } else if (lowerLookup === 'fha case no.' || lowerLookup === 'fha case #' || lowerLookup === 'fha case number' || lowerLookup === 'fha_case_no' || lowerLookup === 'fha_case_number') {
          checksToRun = [checkFhaCaseNo, checkFhaCaseNumberHtmlConsistency];
        } else if (lowerLookup === 'assigned to vendor(s)' || lowerLookup === 'assigned to vendor' || lowerLookup === 'assigned_to_vendor' || lowerLookup.includes('assigned to vendor')) {
          checksToRun = [checkAppraiserVendorNameConsistency];
        } else if (lowerLookup === 'appraiser name' || lowerLookup === 'appraiser_name' || lowerLookup === 'name') {
          checksToRun = [checkAppraiserVendorNameConsistency];
        } else if (lowerLookup.includes('prior service') || lowerLookup.includes('3-year period disclosure')) {
          checksToRun = [checkPriorServicesDisclosure];
        } else if (lowerLookup.includes('exposure time') || lowerLookup.includes('exposure comment')) {
          checksToRun = [checkReasonableExposureTime];
        } else if (lowerLookup.includes('appraiser did') || lowerLookup.includes('inspect subject property (appraiser)')) {
          checksToRun = [checkAppraiserInspection];
        } else if (lowerLookup === 'adu file check' || lowerLookup === 'adu check') {
          checksToRun = [checkAduFileCheck, checkAduSalesGridPresence, checkPresence];
        } else if (isAduLabel(lookupField)) {
          checksToRun = (saleName === 'Subject' || (saleName && String(saleName).startsWith('Comp')))
            ? [checkAduGridCell, checkExtraSalesGridFieldAdjustment]
            : [checkAduFileCheck, checkAduSalesGridPresence, checkPresence];
        } else if (lowerLookup === 'special assessments' || lowerLookup === 'special assessment' || lowerLookup === 'special assessments $' || lowerLookup === 'special assessment $') {
          checksToRun = [checkSpecialAssessments];
        } else if (
          lowerLookup === 'skirting' || lowerLookup.includes('skirting') ||
          lowerLookup === 'storm sash/insulated' || lowerLookup === 'storm sash' || lowerLookup.includes('storm sash') ||
          lowerLookup === 'screens' || lowerLookup.includes('screens')
        ) {
          checksToRun = [checkMaterialCondition];
        } else if (
          lowerLookup === 'total gross living area' || lowerLookup === 'total gross living area:' ||
          lowerLookup.includes('total gross living area') ||
          (Array.isArray(fieldPath) && (fieldPath[0] === 'COST_APPROACH' || fieldPath[0] === 'Cost Approach') && (lowerLookup.includes('gross living area') || lowerLookup.includes('gla')))
        ) {
          checksToRun = [checkCostApproachGlaConsistency];
        } else if (lowerLookup.includes('additions or modifications') || lowerLookup.includes('additions/modifications')) {
          checksToRun = [checkAdditionsOrModifications];
        } else if (lowerLookup.includes('conform to the neighborhood') || lowerLookup === 'if no, describe' || lowerLookup.includes('neighborhood conformance')) {
          checksToRun = [checkNeighborhoodConformity];
        } else if (
          lowerLookup.startsWith('other feature') ||
          lowerLookup === 'other' || lowerLookup === 'other adjustment' ||
          lowerLookup.includes('additional description') || lowerLookup.includes('additional adjustment') ||
          lowerLookup.includes('fireplace') || lowerLookup.includes('woodstove') || lowerLookup.includes('fence, pool') ||
          (saleName && (String(saleName).startsWith('Comp') || saleName === 'Subject') && (
            (allData?.sales_grid_custom_rows && allData.sales_grid_custom_rows.some(r => r.label?.toLowerCase() === lowerLookup || r.valueKey?.toLowerCase() === lowerLookup || r.adjustmentKey?.toLowerCase() === lowerLookup)) ||
            (allData?.SALES_GRID?.custom_rows && allData.SALES_GRID.custom_rows.some(r => r.label?.toLowerCase() === lowerLookup || r.valueKey?.toLowerCase() === lowerLookup || r.adjustmentKey?.toLowerCase() === lowerLookup)) ||
            (data?.sales_grid_custom_rows && data.sales_grid_custom_rows.some(r => r.label?.toLowerCase() === lowerLookup || r.valueKey?.toLowerCase() === lowerLookup || r.adjustmentKey?.toLowerCase() === lowerLookup)) ||
            (data?.SALES_GRID?.custom_rows && data.SALES_GRID.custom_rows.some(r => r.label?.toLowerCase() === lowerLookup || r.valueKey?.toLowerCase() === lowerLookup || r.adjustmentKey?.toLowerCase() === lowerLookup))
          ))
        ) {
          checksToRun = [checkExtraSalesGridFieldAdjustment];
        } else if (lowerLookup.includes('verification source')) {
          checksToRun = [checkVerificationSources];
        } else if (
          lowerLookup.includes('permanent foundation') ||
          lowerLookup.includes('towing hitch') ||
          lowerLookup.includes('septic tank') ||
          lowerLookup.includes('acceptable to the market') ||
          lowerLookup.includes('manner of attachment') ||
          lowerLookup.includes('wheels/axles removed') ||
          lowerLookup.includes('connected to utilities') ||
          lowerLookup.includes('market acceptability')
        ) {
          checksToRun = [checkManufacturedHomeConditionalField];
        } else if (
          (!saleName || saleName === 'Subject') &&
          (!Array.isArray(fieldPath) || !String(fieldPath[0] || '').toUpperCase().startsWith('COMPARABLE')) &&
          (
            /^unit\s*#\s*[1-4]\s+(rooms|bedroom\(s\)|bath\(s\)|gla)$/i.test(lowerLookup) ||
            /^unit\s+breakdown\s+(tot|br|ba|rm count tot|rm count br|rm count ba|size)\s+unit\s*#\s*[1-4]$/i.test(lowerLookup)
          )
        ) {
          checksToRun = [check1025SubjectUnitBreakdownConsistency];
        } else if (
          ((saleName && saleName !== 'Subject') || (Array.isArray(fieldPath) && String(fieldPath[0] || '').toUpperCase().startsWith('COMPARABLE'))) &&
          /^unit\s+breakdown\s+(ba|adjustment)\s+unit\s*#\s*[1-4]$/i.test(lowerLookup)
        ) {
          checksToRun = [check1025UnitBreakdownBaAdjustment];
        }
      }
      if (isSupervisory && !checksToRun.includes(checkSupervisoryAppraiserFields)) {
        checksToRun = [checkSupervisoryAppraiserFields, ...checksToRun];
      }
      const isCostApproachField = Array.isArray(fieldPath) && fieldPath.some(p => /cost[_\s]*approach/i.test(String(p)));
      if (isCostApproachField) {
        checksToRun = checksToRun.filter(fn => fn !== checkGarageCarportAdjustment && fn !== checkGarageCarportBracketing);
      }
      for (const check of checksToRun) {
        if (typeof check === 'function') {
          let res = check(lookupField, text, data, fieldPath, saleName);
          if (!res && saleName) {
            try {
              const res2 = check(lookupField, data, saleName);
              if (res2) res = res2;
            } catch (e) { }
          }
          if (res) {
            // Errors always take priority — keep checking if we only have isMatch so far
            if (res.isError) {
              validationResult = res;
              break;
            } else if (!validationResult) {
              validationResult = res;
              // Don't break — a later check might find an error
            } else if (validationResult && !validationResult.isError && (
              !validationResult.message ||
              validationResult.message.includes('contains all 3 values and is validated')
            ) && res.message) {
              validationResult = res;
            }
          }
        }
      }
    }

    if (validationResult?.message && !validationResult.skipBlankFilter) {
      const isMsgBlank = (
        validationResult.message.includes('should not be blank') ||
        validationResult.message.includes('must not be blank') ||
        validationResult.message.includes('cannot be blank') ||
        validationResult.message.includes('is mandatory') ||
        validationResult.message.includes('cannot be empty')
      );
      if (isMsgBlank && !showBlankValidation && !isMissing) {
        validationResult = null;
      }
    }

    let style = {};
    let message = validationResult?.message || null;

    const isManuallyValidated = manualValidations && manualValidations[JSON.stringify(fieldPath)];

    if (isManuallyValidated) {
      style = { backgroundColor: '#87ceeb', color: '#000000', padding: '2px 5px', borderRadius: '4px' };
      message = "Manually validated.";
    } else if (validationResult?.isError) {
      style = { backgroundColor: '#ff0015ff', color: '#ffffff', padding: '2px 5px', borderRadius: '4px', border: '1px solid #721c24' };
    } else if (validationResult?.isMatch) {
      style = { backgroundColor: '#91ff00ff', color: '#000000', padding: '2px 5px', borderRadius: '4px' };
      message = validationResult.message || "Validation successful!";
    } else if (showBlankValidation && !isValBlank) {
      style = { backgroundColor: '#91ff00ff', color: '#000000', padding: '2px 5px', borderRadius: '4px' };
      message = 'Value is present';
    } else if (lookupField === 'Zoning Compliance' && String(text || '').toLowerCase().includes('nonconforming')) {
      style = { backgroundColor: '#ff9d0bff', color: '#ffffff', padding: '2px 5px', borderRadius: '4px' };
    }

    return { style, message, validationResult };
  };

  const validation = getValidationInfo(fieldPath.slice(-1)[0], value, allData, fieldPath, saleName, manualValidations, isAdjustment); // Pass allData here
  const isManuallyValidated = manualValidations && manualValidations[JSON.stringify(fieldPath)];
  const strVal = (value !== undefined && value !== null) ? String(value) : '';
  const isValEmpty = strVal.trim() === '';

  const fieldContent = (
    <div
      className={`editable-field-container ${isAdjustment ? 'adjustment-value' : ''}`}
      onClick={handleContainerClick}
      style={{
        ...(isMissing ? { border: '2px solid #ff50315b' } : {}),
        ...validation.style,
        position: 'relative',
        paddingRight: handleManualValidation ? '50px' : '28px',
        cursor: isFieldEditable ? 'pointer' : 'default',
        minHeight: '26px',
        display: 'flex',
        alignItems: 'center'
      }}
    >
      {isEditing ? (
        React.createElement(usePre ? 'textarea' : 'input', {
          type: "text",
          value: value ?? '',
          onChange: (e) => onDataChange && onDataChange(fieldPath, e.target.value),
          onBlur: () => setEditing(null),
          onKeyDown: handleKeyDown,
          autoFocus: true,
          spellCheck: true,
          className: inputClassName || `form-control form-control-sm ${isAdjustment ? 'adjustment-value' : ''}`,
          style: inputStyle || { width: '100%', border: '1px solid #005A9C', background: '#fff', padding: '2px 4px', height: 'auto', resize: usePre ? 'vertical' : 'none' },
          rows: usePre ? 3 : undefined
        })
      ) : (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', flexWrap: 'nowrap', width: '100%', minHeight: '20px', ...(valueStyle || {}) }}>
          {prefix && !isValEmpty && <span style={{ opacity: 0.85, fontWeight: 500 }}>{prefix}</span>}
          {(() => {
            if (typeof value === 'object' && value !== null && !React.isValidElement(value)) {
              return JSON.stringify(value);
            }
            if (usePre && typeof value === 'string' && value.includes('\n')) {
              return <div style={{ whiteSpace: 'pre-wrap' }}>{value}</div>;
            }
            if (isValEmpty) {
              return null;
            }
            const isLongText = strVal.length > 220;
            const displayStr = isLongText && !isExpanded ? `${strVal.slice(0, 200).trim()}...` : strVal;
            return (
              <>
                <HighlightKeywords
                  text={displayStr}
                  keywords={['suburban', 'urban', 'rural', 'one-unit', '2-4 unit', 'multi-family', 'commercial']}
                />
                {isLongText && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsExpanded(prev => !prev);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsExpanded(prev => !prev);
                      }
                    }}
                    style={{
                      marginLeft: '6px',
                      fontWeight: 700,
                      fontSize: '0.75rem',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                      color: '#0f172a',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {isExpanded ? 'Show less' : 'Read more'}
                  </span>
                )}
              </>
            );
          })()}
          {suffix && !isValEmpty && <span style={{ opacity: 0.85, fontSize: '0.75rem', marginLeft: '2px' }}>{suffix}</span>}
        </span>
      )}

      <div style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', gap: '2px', zIndex: 2 }}>
        <Tooltip title="Revision Language">
          <IconButton
            onClick={(e) => {
              e.stopPropagation();
              const fieldName = Array.isArray(fieldPath) ? fieldPath[fieldPath.length - 1] : String(fieldPath);
              const sectionName = Array.isArray(fieldPath) && fieldPath.length > 1 ? fieldPath[0] : '';
              let handled = false;
              if (revisionHandlers && typeof revisionHandlers === 'object') {
                const cleanName = String(fieldName).toLowerCase().replace(/[^a-z0-9]/g, '');
                for (const [key, fn] of Object.entries(revisionHandlers)) {
                  if (typeof fn === 'function') {
                    const cleanKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
                    if (cleanKey.includes(cleanName)) {
                      fn();
                      handled = true;
                      break;
                    }
                  }
                }
              }
              if (!handled) {
                const cleanVal = (value !== undefined && value !== null && String(value).trim() !== '')
                  ? String(value).trim()
                  : '';
                const cleanSection = sectionName ? sectionName.replace(/[-_]/g, ' ') : '';
                const sectionPart = cleanSection ? ` in the ${cleanSection} section` : '';
                const text = cleanVal
                  ? `Please review and revise '${fieldName}' (Current Value: "${cleanVal}")${sectionPart}.`
                  : `Please provide '${fieldName}'${sectionPart || ' in the report'}.`;
                if (navigator.clipboard) navigator.clipboard.writeText(text);
                if (window.dispatchEvent) {
                  window.dispatchEvent(new CustomEvent('showNotification', { detail: `'${fieldName}' revision text copied to clipboard!` }));
                }
              }
            }}
            size="small"
            sx={{ padding: '2px' }}
          >
            <PlaylistAddIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        {handleManualValidation && (
          <Tooltip title={isManuallyValidated ? "Remove Manual Validation" : "Mark as Validated"}>
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                handleManualValidation(fieldPath);
              }}
              size="small"
              sx={{
                opacity: isManuallyValidated ? 1 : 0,
                transition: 'opacity 0.2s ease-in-out',
                '.editable-field-container:hover &': { opacity: 1 },
                padding: '2px', color: isManuallyValidated ? 'green' : 'inherit'
              }}
            >
              <CheckCircleIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </div>
    </div>
  );

  if (validation.message) {
    return <Tooltip title={validation.message} placement="top" arrow>{fieldContent}</Tooltip>;
  }

  return (
    <div>
      {fieldContent}
    </div>
  );
};

export default EditableField;
