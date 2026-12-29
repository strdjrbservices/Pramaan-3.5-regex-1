export const checkPhysicalDeficiencies = (field, text) => {
    const fieldName = "Are there any physical deficiencies or adverse conditions that affect the livability, soundness, or structural integrity of the property? If Yes, describe";
    if (field !== fieldName) return null;

    const value = String(text || '').trim().toLowerCase();
    if (value === 'yes') {
        return { isMatch: true };
    }
    if (value !== '') {
        return { isError: true, message: `Value must be 'Yes' for this field.` };
    }
    return null;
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
    return checkNotBlank(field, text, fieldsToCheck.find(f => f === field));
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
        const hasValueInContract = contractFields.some(f => contractData[f] && String(contractData[f]).trim() !== '');
        if (hasValueInContract) {
            return { isError: true, message: `When Assignment Type is 'Refinance Transaction', all contract fields must be blank.` };
        }
        return { isMatch: true };
    }

    if (assignmentType.includes('other')) {
        return { isError: true, message: `An explanatory comment is required when Assignment Type is 'Other'.` };
    }

    return { isError: true, message: `Assignment Type / Assignment Reason is required or invalid.` };
};

export const checkNotBlank = (field, text, fieldName) => {
    if (field === fieldName) {
        if (!text || String(text).trim() === '') {
            return { isError: true, message: `'${fieldName}' should not be blank.` };
        }
        return { isMatch: true };
    }
    return null;
};

export const checkDisallowedPhrases = (field, text) => {
    if (text === undefined || text === null) return null;

    const fieldLower = String(field || '').trim().toLowerCase();
    const isSupervisoryField = fieldLower.includes('supervisory');
    const isUadPresenceField = fieldLower.includes('uad pages present') || fieldLower === 'uad & certification addenda';

    const checkString = (val) => {
        if (val === undefined || val === null) return null;
        if (typeof val === 'function') return null;
        if (typeof val === 'object') {
            for (const v of Object.values(val)) {
                const sub = checkString(v);
                if (sub) return sub;
            }
            return null;
        }
        const str = String(val).trim().toLowerCase().replace(/\s+/g, ' ');
        if (!str) return null;

        if (str.includes('see attached addendun')) {
            return 'SEE ATTACHED ADDENDUN';
        }
        if (str.includes('see attached addendum')) {
            return 'SEE ATTACHED ADDENDUM';
        }
        if (str.includes('see plat map') || str.includes('see platmap')) {
            return 'SEE PLAT MAP';
        }
        if (str.includes('see attached')) {
            return 'SEE ATTACHED';
        }
        if (str.includes('see comment')) {
            return 'SEE COMMENT';
        }
        if (str.includes('not attached') || str.includes('not-attached')) {
            return 'NOT ATTACHED';
        }

        if (!isSupervisoryField && !isUadPresenceField) {
            if (str.includes('not present') || str.includes('not-present')) {
                return 'NOT PRESENT';
            }
            if (/\babsent\b/i.test(str)) {
                return 'ABSENT';
            }
        }

        return null;
    };

    const matched = checkString(text);
    if (matched) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: `'${field || 'This field'}' cannot contain placeholder text ('${matched}'). Please provide specific details.`
        };
    }
    return null;
};

