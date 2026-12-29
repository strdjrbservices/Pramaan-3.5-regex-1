import { getSubjectRentFieldVal, parseMMDDYYYY, is1007Active, isBlankOrNA, isNA, isLeaseExpired, isBlankOrZeroOrNA, isLeaseTermKeyword, isValidLeaseDateFormat } from './rentScheduleValidation';
import { isPositiveAdu, isNegativeAdu, isUnitsAccessoryChecked, getAduFileCheckValue, getUnitsValue, getAduSalesGridStatus, checkAduSalesGridPresence, getAduPhotoLabels } from './improvementsValidation';

export { checkAduSalesGridPresence };

const ALWAYS_SHOW_BLANK_SUBJECT_FIELDS = new Set(['Map Reference', 'Property Rights Appraised']);

const checkNotBlank = (field, text, fieldName) => {
    if (field && fieldName && field.trim().toLowerCase() === fieldName.trim().toLowerCase()) {
        const trimmed = String(text ?? '').trim();
        if (!trimmed) {
            return {
                isError: true,
                ...(ALWAYS_SHOW_BLANK_SUBJECT_FIELDS.has(fieldName) ? { skipBlankFilter: true } : {}),
                message: `'${fieldName}' should not be blank.`
            };
        }
        return { isMatch: true };
    }
    return null;
};

export const checkTaxYear = (field, text) => {
    if (field !== 'Tax Year') return null;
    const taxYearValue = String(text || '').trim();
    if (!taxYearValue) {
        return { isError: true, message: 'Tax Year should not be blank.' };
    }
    const taxYear = parseInt(taxYearValue, 10);
    if (isNaN(taxYear)) {
        return { isError: true, message: 'Tax Year must be a valid year.' };
    }
    const currentYear = new Date().getFullYear();
    if (taxYear > currentYear || taxYear < currentYear - 1) {
        return { isError: true, message: `Tax Year must be the current year (${currentYear}) or the previous year (${currentYear - 1}).` };
    }
    return { isMatch: true };
};

export const checkSubjectFieldsNotBlank = (field, text) => {
    const fieldsToCheck = [
        'Property Address',
        'County',
        'Borrower',
        'City',
        'Zip Code',
        'Owner of Public Record',
        'Legal Description',
        "Assessor's Parcel #",
        'Neighborhood Name',
        'Map Reference',
        'Census Tract',
        'Occupant',
        'Property Rights Appraised',
        'Lender/Client',
        'Address (Lender/Client)',
        'Report data source(s) used, offering price(s), and date(s)'
    ];
    const matchedField = fieldsToCheck.find(f => f.toLowerCase() === String(field || '').trim().toLowerCase());
    return checkNotBlank(field, text, matchedField);
};

export const checkAssignmentTypeConsistency = (field, text, data) => {
    if (field !== 'Assignment Type' && field !== 'Assignment Reason') return null;

    const assignmentType = String(
        text ||
        data?.['Assignment Type'] ||
        data?.['Assignment Reason'] ||
        data?.SUMMARY?.['Assignment Reason'] ||
        data?.ASSIGNMENT?.['Assignment Reason'] ||
        data?.Subject?.['Assignment Type'] ||
        data?.Subject?.['Assignment Reason'] ||
        data?.CONTRACT?.['Assignment Type'] ||
        data?.CONTRACT?.['Assignment Reason'] ||
        ''
    ).trim().toLowerCase();
    const contractData = data?.CONTRACT || {};

    if (assignmentType.includes('purchase')) {
        const isAssistanceYes = String(contractData["Is there any financial assistance (loan charges, sale concessions, gift or downpayment assistance, etc.) to be paid by any party on behalf of the borrower?"] || '').trim().toLowerCase().includes('yes');

        const isContractIncomplete = [
            "I did did not analyze the contract for sale for the subject purchase transaction. Explain the results of the analysis of the contract for sale or why the analysis was not performed.",
            "Contract Price $",
            "Date of Contract",
            "Is property seller owner of public record?",
            "Is there any financial assistance (loan charges, sale concessions, gift or downpayment assistance, etc.) to be paid by any party on behalf of the borrower?"
        ].some(f => !contractData[f] || String(contractData[f]).trim() === '') ||
            (!contractData["Data Source(s)"] && !contractData["Data Source(s) (Contract)"]) ||
            (isAssistanceYes && (!contractData["If Yes, report the total dollar amount and describe the items to be paid"] || String(contractData["If Yes, report the total dollar amount and describe the items to be paid"]).trim() === ''));

        if (isContractIncomplete) {
            return { isError: true, message: `When Assignment Type is 'Purchase Transaction', all required contract fields must be completed.` };
        }
        return { isMatch: true };
    }

    if (assignmentType.includes('refinance')) {
        const contractFields = [
            "I did did not analyze the contract for sale for the subject purchase transaction. Explain the results of the analysis of the contract for sale or why the analysis was not performed.",
            "Contract Price $",
            "Date of Contract",
            "Is property seller owner of public record?",
            "Data Source(s)",
            "Data Source(s) (Contract)",
            "Is there any financial assistance (loan charges, sale concessions, gift or downpayment assistance, etc.) to be paid by any party on behalf of the borrower?",
            "If Yes, report the total dollar amount and describe the items to be paid"
        ];
        const invalidFieldsExist = contractFields.some(f => {
            const val = String(contractData[f] || '').trim().toLowerCase();
            return val !== '' && val !== 'did not' && val !== 'no' && val !== 'n/a';
        });

        if (invalidFieldsExist) {
            return { isError: true, message: `When Assignment Type is 'Refinance Transaction', all contract fields must be blank, 'No', 'N/A', or 'Did not'.` };
        }
        return { isMatch: true };
    }

    if (assignmentType.includes('other')) {
        return { isError: true, message: `An explanatory comment is required when Assignment Type is 'Other'.` };
    }

    return { isError: true, message: `Assignment Type / Assignment Reason is required or invalid.` };
};
export const checkRETaxes = (field, text) => {
    if (field !== 'R.E. Taxes $') return null;
    const taxesValue = String(text || '').trim();
    if (!taxesValue) {
        return { isError: true, message: 'R.E. Taxes $ should not be blank.' };
    }
    if (/[a-zA-Z]/.test(taxesValue)) {
        return { isError: true, message: 'R.E. Taxes $ must only contain numbers and currency symbols.' };
    }
    return { isMatch: true };
};

export const checkSpecialAssessments = (field, text) => {
    const cleanField = String(field || '').trim().toLowerCase();
    if (
        cleanField !== 'special assessments $' &&
        cleanField !== 'special assessments' &&
        cleanField !== 'special assessment $' &&
        cleanField !== 'special assessment'
    ) {
        return null;
    }

    const fieldLabel = field || 'Special Assessments $';
    const rawStr = String(text ?? '').trim();
    const lowerStr = rawStr.toLowerCase();

    // 0, none, n/a, no, or empty are considered 0 / no special assessment (valid)
    if (
        lowerStr === '' ||
        lowerStr === '0' ||
        lowerStr === '$0' ||
        lowerStr === '0.00' ||
        lowerStr === '$0.00' ||
        lowerStr === 'none' ||
        lowerStr === 'n/a' ||
        lowerStr === 'na' ||
        lowerStr === 'no'
    ) {
        return { isMatch: true };
    }

    // Explicit affirmative indicates special assessment exists (> 0)
    if (lowerStr === 'yes' || lowerStr === 'true') {
        return { isError: true, message: `${fieldLabel} cannot exceed $0.` };
    }

    const cleanNumber = rawStr.replace(/[^0-9.-]+/g, "");
    if (!cleanNumber) {
        return { isError: true, message: `${fieldLabel} must only contain numbers and currency symbols.` };
    }

    const value = parseFloat(cleanNumber);
    if (isNaN(value)) {
        return { isError: true, message: `${fieldLabel} must only contain numbers and currency symbols.` };
    }

    if (value < 0) {
        return { isError: true, message: `${fieldLabel} must be at least 0.` };
    }

    if (value > 0) {
        return { isError: true, message: `${fieldLabel} cannot exceed $0.` };
    }

    return { isMatch: true };
};

export const checkPUD = (field, text) => {
    if (field !== 'PUD' && field !== 'Planned Unit Development (PUD)') return null;
    let value = String(text || '').trim().toLowerCase();
    if (value.startsWith('yes')) value = 'yes';
    else if (value.startsWith('no')) value = 'no';
    if (value !== 'yes' && value !== 'no') {
        return { isError: true, message: "PUD must be 'Yes' or 'No'." };
    }
    return { isMatch: true };
};

export const checkHOA = (field, text, data) => {
    if (field !== 'HOA $' && field !== 'HOA') return null;
    const pudValue = String(data?.['PUD'] || data?.['Planned Unit Development (PUD)'] || '').trim().toLowerCase();
    if (pudValue.startsWith('yes')) {
        const hoaValue = parseFloat(String(text || '').replace(/[^0-9.-]+/g, ""));
        if (isNaN(hoaValue) || hoaValue <= 0) {
            return { isError: true, message: "'HOA $' must be greater than 0 when PUD is 'Yes'." };
        }
        const hasPerYear = data?.['HOA(per year)'] || data?.['HOA (per year)'] || data?.['PUD Fees (per year)'];
        const hasPerMonth = data?.['HOA(per month)'] || data?.['HOA (per month)'] || data?.['PUD Fees (per month)'];
        if (!hasPerYear && !hasPerMonth) {
            return { isError: true, message: "If PUD is 'Yes', at least one of 'HOA (per year)' or 'HOA (per month)' must be specified." };
        }
    }
    return { isMatch: true };
};

export const checkHOAFrequency = (field, text, data) => {
    if (field !== 'HOA(per month)' && field !== 'HOA (per month)' && field !== 'HOA(per year)' && field !== 'HOA (per year)') return null;
    const val = String(text || '').trim();
    if (!val) return null;
    return { isMatch: true };
};
export const checkOfferedForSale = (field, text, data) => {
    if (field === 'Offered for Sale in Last 12 Months') {
        const value = String(text || '').trim().toLowerCase();
        if (value !== 'yes' && value !== 'no') {
            return { isError: true, message: "This field must be 'Yes' or 'No'." };
        }
        if (value === 'yes') {
            const detailsField = data['Report data source(s) used, offering price(s), and date(s)'];
            if (!detailsField) {
                return { isError: true, message: "When answered 'Yes', details must be provided in the data source field below." };
            }
            const detailsValue = String(detailsField || '').toLowerCase();
            const keywords = ['dom', 'listed', 'listing', 'mls', 'multiple listing service'];
            const hasKeyword = keywords.some(keyword => detailsValue.includes(keyword));

            if (!hasKeyword) {
                return { isError: true, message: `If 'Yes', details must include one of: ${keywords.join(', ')}.` };
            }
        }
    }
    return { isMatch: true };
};

export const checkReportDataSourceOfferingPriceDate = (field, text, data) => {
    const cleanField = String(field || '').trim().toLowerCase().replace(/\.+$/, '');
    if (cleanField !== 'report data source(s) used, offering price(s), and date(s)') {
        return null;
    }

    const val = String(text || '').trim();
    if (!val) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: "'Report data source(s) used, offering price(s), and date(s)' must not be blank."
        };
    }

    const upperVal = val.toUpperCase();

    // Check if property is NOT currently listed for sale
    const isNotListed = (
        upperVal.includes('NOT CURRENTLY LISTED FOR SALE') ||
        upperVal.includes('NOT CURRENTLY LISTED') ||
        upperVal.includes('NOT BEEN LISTED FOR SALE') ||
        upperVal.includes('NOT LISTED FOR SALE') ||
        upperVal.includes('NOT BEEN LISTED') ||
        upperVal.includes('NOT OFFERED FOR SALE') ||
        upperVal.includes('NOT LISTED') ||
        upperVal.includes('NO LISTINGS') ||
        upperVal.includes('NO CURRENT LISTING') ||
        upperVal.includes('NO LISTING HISTORY') ||
        upperVal.includes('NEVER LISTED')
    );

    if (isNotListed) {
        return {
            isMatch: true,
            message: "Validation successful: Subject is not currently listed for sale."
        };
    }

    // Check if property is LISTED / OFFERED for sale
    const isListed = (
        upperVal.includes('LISTED FOR SALE') ||
        upperVal.includes('OFFERED FOR SALE') ||
        upperVal.includes('FOR SALE') ||
        upperVal.includes('WAS LISTED') ||
        upperVal.includes('WAS OFFERED') ||
        upperVal.includes('LISTED') ||
        String(data?.['Offered for Sale in Last 12 Months'] || '').trim().toLowerCase() === 'yes'
    );

    if (isListed) {
        // 1. Offering / listing date (supports "on 09/25/2026", "listed 07/22/2026", "10/26", "Sept 25, 2026", etc.)
        const hasOfferingDate = (
            /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/.test(val) ||
            /\b(?:0?[1-9]|1[0-2])[/.-]\d{2,4}\b/.test(val) ||
            /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(?:\d{1,2},?\s+)?\d{4}\b/i.test(val)
        );

        // 2. Offering / list price (e.g. "for $418,000", "at $249,900", "Original Price $299,000", "list price")
        const hasOfferingPrice = (
            /\$\s*[\d,]+(?:\.\d+)?/.test(val) ||
            /\b(?:for|at|price)\s*[:$]?\s*\$?\s*[\d,]{4,}(?:\.\d+)?/i.test(val) ||
            /\b(?:list\s+price|listing\s+price|offering\s+price)\b/i.test(val)
        );

        // 3. Data source (e.g. FLEXMLS #22630440, MLS, CLAW, LAW, Public Records, FSBO, etc.)
        const hasDataSource = (
            /\b(?:claw|law|mls|fsbo|realtor|zillow|redfin|public\s+records?|tax\s+records?|county\s+records?|contract)\b/i.test(val) ||
            /[A-Z0-9]*MLS\b/i.test(val) ||
            /#\s*[A-Z0-9-]+/i.test(val) ||
            upperVal.includes('MULTIPLE LISTING') ||
            upperVal.includes('DATA SOURCE')
        );

        const missing = [];
        if (!hasDataSource) missing.push("data source (e.g., MLS)");
        if (!hasOfferingPrice) missing.push("offering price");
        if (!hasOfferingDate) missing.push("offering date");

        if (missing.length > 0) {
            return {
                isError: true,
                message: `Property is listed for sale, but the following required details are missing: ${missing.join(', ')}.`
            };
        }

        return {
            isMatch: true,
            message: "Validation successful: All listing details verified."
        };
    }

    // Neither listed nor not listed
    return {
        isError: true,
        message: "Please state whether the property is currently offered/listed for sale (including data source, offering price, and date) or 'NOT CURRENTLY LISTED FOR SALE'."
    };
};

export const checkPropertyRightsInconsistency = (field, text, data) => {
    if (field !== 'Property Rights Appraised' || !data.Subject) return null;
    const subjectPropertyRights = String(text || '').trim();
    const salesGridPropertyRights = String(data.SALES_GRID?.Subject?.['Leasehold/Fee Simple'] || data['Sales Grid']?.Subject?.['Leasehold/Fee Simple'] || data.Subject?.['Leasehold/Fee Simple'] || '').trim();
    if (subjectPropertyRights && salesGridPropertyRights && subjectPropertyRights !== salesGridPropertyRights) {
        return { isError: true, message: `Property Rights mismatch: Subject section has '${subjectPropertyRights}', but Sales Comparison has '${salesGridPropertyRights}'.` };
    }
    return { isMatch: true };
};

export const checkAnsi = (field, text, data) => {
    if (field !== 'ANSI') return null;
    const formTypeRaw = String(
        data?.selectedFormType ||
        data?.formType ||
        data?.['Form Type'] ||
        data?.['From Type'] ||
        data?.Subject?.['Form Type'] ||
        ''
    ).toLowerCase();
    if (formTypeRaw.includes('1025') || formTypeRaw.includes('small residential')) {
        return { isMatch: true, message: 'ANSI comment is not required for Form 1025.' };
    }
    const isFha = data && (
        (data['FHA Case No.'] && String(data['FHA Case No.']).trim() !== '') ||
        (data['FHA Case #'] && String(data['FHA Case #']).trim() !== '') ||
        (data['FHA Case Number'] && String(data['FHA Case Number']).trim() !== '') ||
        (data?.Subject?.['FHA Case No.'] && String(data.Subject['FHA Case No.']).trim() !== '') ||
        (data?.Subject?.['FHA Case #'] && String(data.Subject['FHA Case #']).trim() !== '') ||
        (data?.Subject?.['FHA Case Number'] && String(data.Subject['FHA Case Number']).trim() !== '') ||
        (data?.SUBJECT?.['FHA Case No.'] && String(data.SUBJECT['FHA Case No.']).trim() !== '') ||
        (data?.SUBJECT?.['FHA Case #'] && String(data.SUBJECT['FHA Case #']).trim() !== '') ||
        (data?.SUBJECT?.['FHA Case Number'] && String(data.SUBJECT['FHA Case Number']).trim() !== '')
    );
    const ansiComment = String(text || '').trim();
    if (ansiComment.toUpperCase().includes('GX001')) {
        return { isError: true, message: "ANSI comment must not include code 'GX001'." };
    }

    if (!isFha && !ansiComment) {
        return { isError: true, message: "ANSI comment is mandatory for conventional loans." };
    }

    return { isMatch: true };
};

export const checkCensusTract = (field, text) => {
    if (field !== 'Census Tract') return null;
    const value = String(text || '').trim();
    if (!value) return null;

    if (!/^\d+(\.\d+)?$/.test(value)) {
        return { isError: true, message: 'Census Tract must only contain numbers.' };
    }
    return { isMatch: true };
};

export const checkFullAddressConsistency = (field, text) => {
    if (field !== 'Full Address') return null;
    const value = String(text || '').trim();
    if (value.includes('Inconsistent')) {
        return { isError: true, message: "Full Address does not match the Property Address, City, State, and Zip Code." };
    }
    return { isMatch: true };
};

export const checkPresence = (field, text) => {
    const value = String(text || '').trim();
    if (!value) return { isError: true, message: `'${field}' cannot be empty.` };

    const lowerValue = value.toLowerCase();
    if (lowerValue.includes('not present')) {
        return { isError: true, message: `'${field}' is marked as 'Not Present'. Please verify or provide the actual value.` };
    }
    return { isMatch: true };
};

export const checkAduFileCheck = (field, text, data = {}) => {
    const rawVal = text !== undefined && text !== null ? String(text).trim() : '';
    const aduValue = rawVal || String(getAduFileCheckValue(data) || '').trim();

    if (!aduValue) {
        return {
            isError: true,
            message: "'ADU File Check' cannot be empty."
        };
    }

    const unitsVal = getUnitsValue(data);
    const hasAccUnit = isUnitsAccessoryChecked(data, unitsVal);
    const aduPhotoLabels = getAduPhotoLabels(data);

    if (isPositiveAdu(aduValue)) {
        if (!hasAccUnit) {
            return {
                isError: true,
                message: `ADU is marked 'Yes', but Improvements section must be marked on 'One with Accessory Unit' (currently '${unitsVal || 'One'}').`
            };
        }
        const status = getAduSalesGridStatus(data);
        const aduLabel = status.aduFieldLabel || 'ADU';
        if (!status.hasAduRowInGrid) {
            return {
                isError: true,
                skipBlankFilter: true,
                message: "ADU is marked 'Yes', but 'ADU' or 'Accessory Unit' field is not present in the Sales Comparison Grid."
            };
        }
        if (!status.hasNonEmptySubjectAdu) {
            return {
                isError: true,
                skipBlankFilter: true,
                message: `ADU is marked 'Yes', and '${aduLabel}' is present in the Sales Comparison Grid, but Subject '${aduLabel}' is blank.`
            };
        }
        return {
            isMatch: true,
            message: `Verified: ADU is marked 'Yes', Improvements section is marked on 'One with Accessory Unit', and '${aduLabel}' is present in the Sales Grid.`
        };
    }

    if (isNegativeAdu(aduValue)) {
        if (hasAccUnit) {
            return {
                isError: true,
                message: "ADU is marked 'No', but Improvements section is marked on 'One with Accessory Unit'."
            };
        }
        if (aduPhotoLabels.length > 0) {
            const preview = aduPhotoLabels.slice(0, 3).join(', ') +
                (aduPhotoLabels.length > 3 ? `, +${aduPhotoLabels.length - 3} more` : '');
            return {
                isError: true,
                skipBlankFilter: true,
                message: `ADU is present in extracted photos (${preview}), so ADU File Check cannot be '${aduValue}'.`
            };
        }
        return {
            isMatch: true,
            message: "Verified: ADU is marked 'No' and Improvements section is not marked on 'One with Accessory Unit'."
        };
    }

    if (aduPhotoLabels.length > 0) {
        const preview = aduPhotoLabels.slice(0, 3).join(', ') +
            (aduPhotoLabels.length > 3 ? `, +${aduPhotoLabels.length - 3} more` : '');
        return {
            isError: true,
            skipBlankFilter: true,
            message: `ADU is present in extracted photos (${preview}), so ADU File Check must reflect ADU presence (currently '${aduValue}').`
        };
    }

    return {
        isMatch: true,
        message: `ADU File Check: ${aduValue}`
    };
};

export const checkPriorServicesDisclosure = (field, text) => {
    const value = String(text || '').trim();
    if (!value) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: "Prior Services (3-Year Period Disclosure) must not be blank."
        };
    }

    // 1. Negative phrasing: "not have performed", "have not performed", "did not perform", "never performed", "not performed", "no services", etc.
    const isNegative = (
        /\b(?:not\s+have\s+performed|have\s+not\s+performed|have\s+not\s+provided|not\s+performed|did\s+not\s+perform|never\s+performed|no\s+prior\s+services?|no\s+services|not\s+provided)\b/i.test(value) ||
        /\b(?:i|appraiser)\s+(?:have\s+|has\s+)?not\b/i.test(value) ||
        /\b(?:i|appraiser)\s+did\s+not\b/i.test(value) ||
        /\bperformed\s+no\s+services\b/i.test(value) ||
        /\bnot\s+present\b/i.test(value)
    );

    if (isNegative) {
        return {
            isMatch: true,
            message: "Verified: Prior services disclosure confirms no services were performed ('I have NOT performed services...')."
        };
    }

    // 2. Positive phrasing: "I HAVE performed", "have performed", "performed services", "has performed"
    const isPositive = (
        /\b(?:i|appraiser)?\s*(?:have|has)\s+performed\b/i.test(value) ||
        /\bperformed\s+(?:prior\s+)?services\b/i.test(value)
    );

    if (isPositive) {
        return {
            isError: true,
            message: "Prior services were performed on the subject property within the past 3 years. Please verify that a supporting explanation is included in the report comments."
        };
    }

    // 3. Compliant if statement contains standard disclosure text
    if (value.toLowerCase().includes('three-year period') || value.toLowerCase().includes('prior services')) {
        return {
            isMatch: true,
            message: "Verified: Prior services disclosure present."
        };
    }

    return {
        isError: true,
        message: "Invalid Prior Services disclosure format."
    };
};

export const checkFhaCaseNo = (field, text) => {
    if (field !== 'FHA Case No.' && field !== 'FHA Case #' && field !== 'FHA Case Number') return null;
    const value = String(text || '').trim();
    if (value === '000-0000000') {
        return { isError: true, message: "FHA Case No. cannot be 000-0000000." };
    }
    return { isMatch: true };
};

export const checkOccupancy = (field, text, allData) => {
    const targetFields = ['Occupant', 'Occupancy'];
    if (!targetFields.includes(field)) return null;

    const value = String(text || '').trim();
    if (!value) return null;

    const validOptions = ['owner', 'tenant', 'vacant'];
    const valueLower = value.toLowerCase();

    const matchedOption = validOptions.find(opt => valueLower === opt || valueLower.includes(opt));

    if (!matchedOption) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: `Invalid value for '${field}': '${value}'. Expected one of: Owner, Tenant, Vacant.`
        };
    }

    if (!allData) return { isMatch: true };

    if (is1007Active(allData)) {
        const leaseBegins = getSubjectRentFieldVal(allData, 'Date Lease Begins');
        const leaseExpires = getSubjectRentFieldVal(allData, 'Date Lease Expires');

        // If occupant is owner or vacant, lease dates and rents must be blank or N/A
        if (matchedOption === 'owner' || matchedOption === 'vacant') {
            if (!isBlankOrNA(leaseBegins) || !isBlankOrNA(leaseExpires)) {
                return {
                    isError: true,
                    skipBlankFilter: true,
                    message: `Occupant is '${value}', but lease dates are present in Rental Grid. Lease start and end dates must be blank or N/A.`
                };
            }
            const monthlyRental = getSubjectRentFieldVal(allData, 'Monthly Rental');
            const adjRent = getSubjectRentFieldVal(allData, 'Adjusted Monthly Rent');
            const utilities = getSubjectRentFieldVal(allData, 'Less: Utilities');
            const furniture = getSubjectRentFieldVal(allData, 'Furniture');
            if (!isBlankOrZeroOrNA(monthlyRental) || !isBlankOrZeroOrNA(adjRent) || !isBlankOrZeroOrNA(utilities) || !isBlankOrZeroOrNA(furniture)) {
                return {
                    isError: true,
                    skipBlankFilter: true,
                    message: `Occupant is '${value}', but in Rental Grid 'Monthly Rental', 'Adjusted Monthly Rent', 'Less: Utilities' and 'Furniture' must be blank or zero.`
                };
            }
        } else if (matchedOption === 'tenant') {
            // If occupant is tenant, blank/N/A lease dates and rental fields are valid; if provided, validate them
            const beginsProvided = Boolean(leaseBegins && !isNA(leaseBegins));
            const expiresProvided = Boolean(leaseExpires && !isNA(leaseExpires));
            const beginsIsKeyword = beginsProvided && isLeaseTermKeyword(leaseBegins);
            const expiresIsKeyword = expiresProvided && isLeaseTermKeyword(leaseExpires);

            if (beginsProvided && !beginsIsKeyword && !isValidLeaseDateFormat(leaseBegins)) {
                return {
                    isError: true,
                    skipBlankFilter: true,
                    message: `Occupant is 'Tenant', but 'Date Lease Begins' (${leaseBegins}) in Rental Grid must be in MM/dd/yyyy, yyyy/yyyy, mm/yyyy, yyyy/mm/dd format or a valid lease term.`
                };
            }

            if (expiresProvided && !expiresIsKeyword && !isValidLeaseDateFormat(leaseExpires)) {
                return {
                    isError: true,
                    skipBlankFilter: true,
                    message: `Occupant is 'Tenant', but 'Date Lease Expires' (${leaseExpires}) in Rental Grid must be in MM/dd/yyyy, yyyy/yyyy, mm/yyyy, yyyy/mm/dd format or a valid lease term.`
                };
            }

            const beginsDateObj = (beginsProvided && !beginsIsKeyword) ? parseMMDDYYYY(leaseBegins, false) : null;
            const expiresDateObj = (expiresProvided && !expiresIsKeyword) ? parseMMDDYYYY(leaseExpires, true) : null;

            if ((beginsProvided && !beginsIsKeyword && !beginsDateObj) || (expiresProvided && !expiresIsKeyword && !expiresDateObj)) {
                return {
                    isError: true,
                    skipBlankFilter: true,
                    message: `Occupant is 'Tenant', but lease dates in Rental Grid must be valid calendar dates.`
                };
            }

            // Logical: end date should be greater than start date
            if (beginsDateObj && expiresDateObj && beginsDateObj >= expiresDateObj) {
                return {
                    isError: true,
                    skipBlankFilter: true,
                    message: `Occupant is 'Tenant', but in Rental Grid 'Date Lease Expires' (${leaseExpires}) must be greater than 'Date Lease Begins' (${leaseBegins}).`
                };
            }

            // Logical: end date cannot be expired / previous to current date
            if (expiresProvided && !expiresIsKeyword && isLeaseExpired(leaseExpires)) {
                return {
                    isError: true,
                    skipBlankFilter: true,
                    message: `Occupant is 'Tenant', but in Rental Grid 'Date Lease Expires' (${leaseExpires}) cannot be in the past (expired).`
                };
            }
        }
    }

    return { isMatch: true };
};

export { checkTransactionTypeHtmlConsistency, checkAssignmentTypeHtmlConsistency, checkSubjectLenderNameVsHtml, checkLenderAddressHtmlConsistency, checkLenderAddressInconsistency } from './htmldatavaliadtion';
