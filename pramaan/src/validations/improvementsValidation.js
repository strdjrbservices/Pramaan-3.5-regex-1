import { checkProjectAndPropertyCondition } from './form1073Validation.js';
import { getSubjectExpectedActualAge, getSubjectGridActualAge } from './salesComparisonValidation.js';

export const isPositiveAdu = (val) => {
    if (val === undefined || val === null) return false;
    const s = String(val).trim().toLowerCase();
    return s === 'yes' || s === 'y' || s === 'true' || s === '1' || s === 'checked' || s === 'x' || s === '[x]' || (s.includes('yes') && !s.includes('no'));
};

export const isNegativeAdu = (val) => {
    if (val === undefined || val === null) return false;
    const s = String(val).trim().toLowerCase();
    return s === 'no' || s === 'n' || s === 'false' || s === '0' || s === 'none' || (s.includes('no') && !s.includes('yes'));
};

export const isOneWithAccessoryUnit = (val) => {
    if (val === undefined || val === null) return false;
    const s = String(val).trim().toLowerCase();
    return s.includes('accessory') || s.includes('adu') || s.includes('one with accessory unit');
};

const unwrapFieldValue = (v) => {
    if (v && typeof v === 'object') {
        return v.value !== undefined ? v.value : (v.comment !== undefined ? v.comment : '');
    }
    return v ?? '';
};

export const getAduFileCheckValue = (data = {}) => {
    if (!data || typeof data !== 'object') return '';
    return unwrapFieldValue(
        data['ADU File Check'] ??
        data?.Subject?.['ADU File Check'] ??
        data?.IMPROVEMENTS?.['ADU File Check'] ??
        data?.Improvements?.['ADU File Check'] ??
        data?.GENERAL_DESCRIPTION?.['ADU File Check'] ??
        data['ADU Check'] ??
        data?.Subject?.['ADU Check'] ??
        data['ADU'] ??
        data?.Subject?.['ADU'] ??
        data['Accessory Dwelling Units (ADUs)'] ??
        data['Accessory Dwelling Units'] ??
        data['Accessory Dwelling Unit'] ??
        ''
    );
};

export const getUnitsValue = (data = {}) => {
    if (!data || typeof data !== 'object') return '';
    return unwrapFieldValue(
        data['Units'] ??
        data?.Subject?.['Units'] ??
        data?.IMPROVEMENTS?.['Units'] ??
        data?.Improvements?.['Units'] ??
        data?.GENERAL_DESCRIPTION?.['Units'] ??
        ''
    );
};

export const isUnitsAccessoryChecked = (data = {}, textVal = null) => {
    const rawToCheck = textVal !== null && textVal !== undefined && String(textVal).trim() !== ''
        ? String(textVal).trim()
        : String(getUnitsValue(data) || '').trim();

    if (rawToCheck) {
        return isOneWithAccessoryUnit(rawToCheck);
    }

    const accUnitRaw = unwrapFieldValue(
        data?.['One with Accessory Unit'] ??
        data?.Subject?.['One with Accessory Unit'] ??
        data?.IMPROVEMENTS?.['One with Accessory Unit'] ??
        data?.Improvements?.['One with Accessory Unit'] ??
        data?.GENERAL_DESCRIPTION?.['One with Accessory Unit'] ??
        ''
    );
    return isPositiveAdu(accUnitRaw) || isOneWithAccessoryUnit(accUnitRaw);
};

export const isAduLabel = (lbl) => {
    if (!lbl) return false;
    const s = String(lbl).trim().toLowerCase();
    if (s === 'adu file check' || s === 'adu check') return false;
    if (s.endsWith('adjustment') || s.endsWith('adj')) return false;
    return s === 'adu' ||
        s.includes('accessory unit') ||
        s.includes('accessory dwelling') ||
        /\badu\b/i.test(s);
};

/**
 * Extracts Subject photo labels indicating the presence of an ADU / Accessory Dwelling Unit.
 * Ignores comparable, rental, map, and sketch photos so comparable ADUs do not trigger subject errors.
 */
export const getAduPhotoLabels = (data = {}) => {
    const candidates = [
        data?.EXTRACTED_PHOTOS,
        data?.extracted_photos,
        data?.clean_data?.EXTRACTED_PHOTOS,
        data?.clean_data?.extracted_photos,
        data?.Subject?.EXTRACTED_PHOTOS,
        data?.Subject?.extracted_photos,
        data?.fields?.EXTRACTED_PHOTOS,
        data?.fields?.extracted_photos,
    ];
    let photos = null;
    for (const c of candidates) {
        if (Array.isArray(c) && c.length > 0) {
            photos = c;
            break;
        }
    }
    if (!photos) return [];

    const aduRe = /\b(?:ADU|A\.D\.U\.?|Accessory\s+(?:Dwelling\s+)?Unit)\b/i;
    const seen = new Set();
    const matches = [];

    for (const p of photos) {
        if (!p || typeof p !== 'object') continue;
        const cat = String(p.category || '').toLowerCase();
        if (
            cat.includes('comparable') ||
            cat.includes('rental') ||
            cat.includes('map') ||
            cat.includes('sketch')
        ) {
            continue;
        }
        const texts = [p.caption, p.title, p.label, p.original_label, p.normalized_label];
        for (const raw of texts) {
            const t = String(raw || '').trim();
            if (!t) continue;
            if (aduRe.test(t)) {
                const key = t.toLowerCase();
                if (!seen.has(key)) {
                    seen.add(key);
                    matches.push(t);
                }
                break;
            }
        }
    }
    return matches;
};

export const getAduSalesGridStatus = (data = {}) => {
    if (!data || typeof data !== 'object') {
        return {
            hasAduRowInGrid: false,
            hasNonEmptySubjectAdu: false,
            hasAnyNonEmptyAduValue: false,
            aduFieldLabel: ''
        };
    }

    let hasAduRowInGrid = false;
    let hasNonEmptySubjectAdu = false;
    let hasAnyNonEmptyAduValue = false;
    let aduFieldLabel = '';

    // 1. Check custom rows arrays
    const customRows = [
        ...(Array.isArray(data?.sales_grid_custom_rows) ? data.sales_grid_custom_rows : []),
        ...(Array.isArray(data?.SALES_GRID?.sales_grid_custom_rows) ? data.SALES_GRID.sales_grid_custom_rows : []),
        ...(Array.isArray(data?.SALES_GRID?.custom_rows) ? data.SALES_GRID.custom_rows : []),
        ...(Array.isArray(data?.['Sales Grid']?.sales_grid_custom_rows) ? data['Sales Grid'].sales_grid_custom_rows : []),
        ...(Array.isArray(data?.['Sales Grid']?.custom_rows) ? data['Sales Grid'].custom_rows : []),
        ...(Array.isArray(data?.salesGridRows) ? data.salesGridRows : []),
        ...(Array.isArray(data?.SALES_GRID?.salesGridRows) ? data.SALES_GRID.salesGridRows : []),
    ];

    const matchedCustomRow = customRows.find(r => isAduLabel(r?.label) || isAduLabel(r?.valueKey));
    if (matchedCustomRow) {
        hasAduRowInGrid = true;
        aduFieldLabel = matchedCustomRow.label || matchedCustomRow.valueKey || 'ADU';
    }

    const inspectObj = (obj, isSubjectObj = false) => {
        if (!obj || typeof obj !== 'object') return;
        for (const [k, v] of Object.entries(obj)) {
            if (isAduLabel(k)) {
                hasAduRowInGrid = true;
                if (!aduFieldLabel) aduFieldLabel = k;
                const valStr = typeof v === 'object' && v !== null ? (v.value ?? v.comment ?? '') : v;
                if (valStr !== undefined && valStr !== null && String(valStr).trim() !== '') {
                    hasAnyNonEmptyAduValue = true;
                    if (isSubjectObj) {
                        hasNonEmptySubjectAdu = true;
                    }
                }
            }
        }
    };

    // 2. Check Subject in sales grid sources
    inspectObj(data?.SALES_GRID?.Subject, true);
    inspectObj(data?.['Sales Grid']?.Subject, true);
    inspectObj(data?.SALES_GRID?.subject, true);
    inspectObj(data?.sales_grid?.Subject, true);
    inspectObj(data?.Subject, true);
    inspectObj(data?.SUBJECT, true);
    inspectObj(data?.SALES_GRID, false);

    // 3. Check all Comparable Sales
    const gridSources = [data?.SALES_GRID, data?.['Sales Grid'], data];
    for (const src of gridSources) {
        if (src && typeof src === 'object') {
            for (const [key, compObj] of Object.entries(src)) {
                if (/^(?:comparable|comp|sale)\s*(?:sale\s*)?#?\d+/i.test(key) || key.startsWith('COMPARABLE SALE')) {
                    inspectObj(compObj, false);
                }
            }
        }
    }

    // 4. Check comparableSales array
    const compSales = data?.comparableSales || data?.SALES_GRID?.comparableSales || [];
    if (Array.isArray(compSales)) {
        for (const comp of compSales) {
            inspectObj(comp, false);
        }
    }

    return {
        hasAduRowInGrid,
        hasNonEmptySubjectAdu,
        hasAnyNonEmptyAduValue,
        aduFieldLabel
    };
};

export const isAduPresentInSalesGrid = (data = {}) => {
    const status = getAduSalesGridStatus(data);
    return status.hasAduRowInGrid && status.hasAnyNonEmptyAduValue;
};

export const checkAduSalesGridPresence = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let textVal = null;

    if (arg3 && typeof arg3 === 'object' && !arg3.hasOwnProperty('prototype') && !Array.isArray(arg3)) {
        allData = arg3;
        textVal = arg2;
    } else if (arg2 && typeof arg2 === 'object') {
        allData = arg2;
    } else {
        allData = arg3 || {};
        textVal = arg2;
    }

    const fLower = String(field || '').trim().toLowerCase();
    const isUnitsField = fLower === 'units' || fLower === '# of units' || fLower === 'number of units';

    const rawAduVal = (!isUnitsField && textVal && (isPositiveAdu(textVal) || isNegativeAdu(textVal)))
        ? textVal
        : getAduFileCheckValue(allData);

    const isAduYes = isPositiveAdu(rawAduVal) || isUnitsAccessoryChecked(allData, isUnitsField ? textVal : null);

    if (isAduYes) {
        const status = getAduSalesGridStatus(allData);
        const aduLabel = status.aduFieldLabel || 'ADU';
        if (!status.hasAduRowInGrid) {
            return {
                isError: true,
                skipBlankFilter: true,
                section: "Sales Comparison Approach",
                field: "ADU",
                message: "ADU is marked 'Yes', but 'ADU' or 'Accessory Unit' field is not present in the Sales Comparison Grid."
            };
        }
        if (!status.hasNonEmptySubjectAdu) {
            return {
                isError: true,
                skipBlankFilter: true,
                section: "Sales Comparison Approach",
                field: aduLabel,
                message: `ADU is marked 'Yes', and '${aduLabel}' is present in the Sales Comparison Grid, but Subject '${aduLabel}' is blank.`
            };
        }
        return {
            isMatch: true,
            section: "Sales Comparison Approach",
            field: aduLabel,
            message: `Verified: ADU is marked 'Yes' and '${aduLabel}' is present in the Sales Comparison Grid.`
        };
    }

    return { isMatch: true };
};

export const checkAduGridCell = (field, arg2, arg3, arg4, arg5) => {
    if (!isAduLabel(field)) return null;

    let allData = null;
    let saleName = null;
    let textVal = null;

    if (arg3 && typeof arg3 === 'object' && !arg3.hasOwnProperty('prototype') && !Array.isArray(arg3)) {
        allData = arg3;
        saleName = arg5;
        if (!saleName && typeof arg4 === 'string') saleName = arg4;
        if (!saleName && Array.isArray(arg4) && arg4.length > 0) saleName = arg4[0];
        textVal = arg2;
    } else {
        allData = arg2 || {};
        saleName = arg3;
        if (typeof arg4 === 'string') saleName = arg4;
    }

    const isAduYes = isPositiveAdu(getAduFileCheckValue(allData)) || isUnitsAccessoryChecked(allData);
    if (!isAduYes) return null;

    let val = textVal;
    if (val === null || val === undefined) {
        const targetObj = (!saleName || saleName === 'Subject')
            ? (allData?.SALES_GRID?.Subject || allData?.['Sales Grid']?.Subject || allData?.Subject || {})
            : (allData?.[saleName] || allData?.SALES_GRID?.[saleName] || {});
        val = targetObj?.[field] ?? '';
    }
    const strVal = typeof val === 'object' && val !== null ? (val.value ?? val.comment ?? '') : val;

    if (String(strVal ?? '').trim() === '') {
        const prefix = (!saleName || saleName === 'Subject') ? 'Subject' : saleName;
        return {
            isError: true,
            skipBlankFilter: true,
            section: 'Sales Comparison',
            field: String(field),
            message: `ADU is marked 'Yes', so ${prefix} '${field}' in the Sales Comparison Grid cannot be blank.`
        };
    }

    return null;
};

export const checkUnits = (field, text, data = {}) => {
    const fLower = String(field || '').trim().toLowerCase();
    if (fLower !== 'units' && fLower !== '# of units' && fLower !== 'number of units') return null;

    const value = String(text || '').trim();
    if (!value) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: "'# of Units' cannot be blank. One of the fields must be selected."
        };
    }

    const formTypeStr = String(
        data?.formType ||
        data?.selectedFormType ||
        data?.['Form Type'] ||
        data?.['From Type'] ||
        data?.Subject?.['Form Type'] ||
        ''
    ).toLowerCase();
    if (formTypeStr.includes('1025') || formTypeStr.includes('small residential')) {
        const vLow = value.toLowerCase();
        const unitNum = (vLow === '2' || /\btwo\b/i.test(vLow)) ? 2
            : (vLow === '3' || /\bthree\b/i.test(vLow)) ? 3
            : (vLow === '4' || /\bfour\b/i.test(vLow)) ? 4
            : null;
        if (unitNum !== null) {
            const impSrc = data?.IMPROVEMENTS || data?.Improvements || data || {};
            const populatedUnits = [];
            for (let u = 1; u <= 4; u++) {
                const hasAny = [
                    impSrc[`Unit # ${u} Rooms`], data?.[`Unit # ${u} Rooms`],
                    impSrc[`Unit # ${u} Bedroom(s)`], data?.[`Unit # ${u} Bedroom(s)`],
                    impSrc[`Unit # ${u} Bath(s)`], data?.[`Unit # ${u} Bath(s)`],
                    impSrc[`Unit # ${u} GLA`], data?.[`Unit # ${u} GLA`],
                ].some(v => v !== undefined && v !== null && String(v).trim() !== '');
                if (hasAny) populatedUnits.push(u);
            }
            if (populatedUnits.length > 0) {
                const expected = Array.from({ length: unitNum }, (_, i) => i + 1);
                const matchesExact = populatedUnits.length === unitNum && expected.every((u, idx) => populatedUnits[idx] === u);
                if (!matchesExact) {
                    return {
                        isError: true,
                        skipBlankFilter: true,
                        message: `Units is '${value}' (${unitNum}), which does not match populated Unit # rows (${populatedUnits.map(u => `Unit #${u}`).join(', ') || 'None'}).`
                    };
                }
            }
            return { isMatch: true, message: `Verified Form 1025 Units (${value}) matches populated Unit #1-#${unitNum} rows.` };
        }
        return {
            isError: true,
            skipBlankFilter: true,
            message: `Form 1025 '# of Units' must be Two (2), Three (3), or Four (4). Got '${value}'.`
        };
    }

    const aduVal = getAduFileCheckValue(data);
    const hasAdditions = value.toLowerCase().includes('addition');
    const isOne = value === '1' || value.toLowerCase().includes('one');
    const aduPhotoLabels = getAduPhotoLabels(data);

    if (aduPhotoLabels.length > 0 && !isOneWithAccessoryUnit(value) && !hasAdditions) {
        const preview = aduPhotoLabels.slice(0, 3).join(', ') +
            (aduPhotoLabels.length > 3 ? `, +${aduPhotoLabels.length - 3} more` : '');
        return {
            isError: true,
            skipBlankFilter: true,
            message: `ADU is present in extracted photos (${preview}), so '# of Units' must be marked on 'One with Accessory Unit' (currently '${value}').`
        };
    }

    if (isPositiveAdu(aduVal)) {
        if (isOneWithAccessoryUnit(value) || hasAdditions) {
            return {
                isMatch: true,
                message: "Verified: ADU is marked 'Yes' and Improvements section is correctly marked on '" + (hasAdditions ? 'Additions' : 'One with Accessory Unit') + "'."
            };
        }
        return {
            isError: true,
            skipBlankFilter: true,
            message: `ADU is marked 'Yes', so Improvements section '# of Units' must be marked on 'One with Accessory Unit' or 'Additions' (currently '${value}').`
        };
    }

    if (isNegativeAdu(aduVal)) {
        if (isOneWithAccessoryUnit(value) || (hasAdditions && !isOne)) {
            return {
                isError: true,
                skipBlankFilter: true,
                message: "Improvements '# of Units' is marked on '" + (hasAdditions ? 'Additions' : 'One with Accessory Unit') + "', but ADU is marked 'No'."
            };
        }
    }

    if (isOneWithAccessoryUnit(value) || hasAdditions) {
        return {
            isMatch: true,
            message: "Verified: " + (hasAdditions ? "Additions" : "One with Accessory Unit") + "."
        };
    }

    if (!isOne) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: "For a single unit property, '# of Units' must be 'One' or 'Additions'."
        };
    }

    return {
        isMatch: true,
        message: `Verified: '# of Units' is selected (${value}).`
    };
};

export const checkAdditionsOrModifications = (field, text, data = {}) => {
    const fLower = String(field || '').trim().toLowerCase();
    const isTargetField = (
        fLower === 'describe any additions or modifications (decks, rooms, remodeling, etc.):' ||
        fLower === 'describe any additions or modifications (decks, rooms, remodeling, etc.)' ||
        fLower === 'describe any additions or modifications (decks, rooms, remodeling, etc.' ||
        fLower === 'additions/modifications description' ||
        fLower === 'additions or modifications' ||
        fLower.includes('additions or modifications') ||
        fLower.includes('additions/modifications')
    );

    if (!isTargetField) return null;

    const val = String(
        text !== undefined && text !== null
            ? (typeof text === 'object' ? (text.value ?? text.choice ?? '') : text)
            : ''
    ).trim();

    if (!val) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: "'Describe any additions or modifications (decks, rooms, remodeling, etc.):' field must not be blank."
        };
    }

    return {
        isMatch: true,
        message: "Verified: 'Describe any additions or modifications' is provided."
    };
};

export const calculateFinishedBasementArea = (area, finishPct) => {
    const areaNum = typeof area === 'number' ? area : parseFloat(String(area || '').replace(/[^0-9.]/g, ''));
    const pctNum = typeof finishPct === 'number' ? finishPct : parseFloat(String(finishPct || '').replace(/[^0-9.]/g, ''));
    if (isNaN(areaNum) || areaNum <= 0 || isNaN(pctNum) || pctNum <= 0) return 0;
    return Math.round(areaNum * (pctNum / 100));
};

export const getFoundationStatus = (data = {}) => {
    const checkIsYes = (val) => {
        if (!val) return false;
        const s = String(val).trim().toLowerCase();
        return s === 'yes' || s === 'true' || s === '1' || s === 'checked' || s === 'x' || s === '[x]' || s === 'y';
    };

    const getVal = (key) => (
        data[key] ??
        data?.Subject?.[key] ??
        data?.IMPROVEMENTS?.[key] ??
        data?.Improvements?.[key] ??
        data?.FOUNDATION?.[key] ??
        data?.Foundation?.[key] ??
        null
    );

    let hasFullBasement = checkIsYes(getVal('Full Basement'));
    let hasPartialBasement = checkIsYes(getVal('Partial Basement'));
    let hasConcreteSlab = checkIsYes(getVal('Concrete Slab'));
    let hasCrawlSpace = checkIsYes(getVal('Crawl Space'));

    const foundStr = String(
        getVal('Foundation Type') ||
        getVal('Foundation') ||
        ''
    ).toLowerCase();

    if (foundStr) {
        if (foundStr.includes('full basement') || (foundStr.includes('basement') && !foundStr.includes('partial'))) {
            hasFullBasement = true;
        }
        if (foundStr.includes('partial')) {
            hasPartialBasement = true;
        }
        if (foundStr.includes('slab')) {
            hasConcreteSlab = true;
        }
        if (foundStr.includes('crawl')) {
            hasCrawlSpace = true;
        }
    }

    return { hasFullBasement, hasPartialBasement, hasConcreteSlab, hasCrawlSpace };
};

export const checkBasementDetails = (field, text, data = {}) => {
    const basementAreaFields = ['Basement Area sq.ft.', 'Basement Area'];
    const basementFinishFields = ['Basement Finish %', 'Basement Finish'];
    if (!basementAreaFields.includes(field) && !basementFinishFields.includes(field)) return null;

    const currentData = { ...data, [field]: text };
    const { hasFullBasement, hasPartialBasement } = getFoundationStatus(currentData);

    if (hasFullBasement && hasPartialBasement) {
        return { isError: true, field, message: "Only one of 'Full Basement' or 'Partial Basement' can be selected. Both checkmarks are not allowed." };
    }

    const { hasConcreteSlab, hasCrawlSpace } = getFoundationStatus(currentData);

    if (basementAreaFields.includes(field)) {
        const rawStr = String(text ?? '').trim();
        const numStr = rawStr.replace(/[^0-9.]/g, '');
        const area = numStr === '' ? NaN : parseFloat(numStr);

        if (hasFullBasement || hasPartialBasement) {
            if (isNaN(area) || area <= 1) {
                return {
                    isError: true,
                    field,
                    message: `'Basement Area' cannot be 0 and must be greater than 1 when ${hasFullBasement ? 'Full Basement' : 'Partial Basement'} is selected.`
                };
            }
            return {
                isMatch: true,
                field,
                message: `Valid: Basement Area (${area.toLocaleString()} sq.ft.) is greater than 1.`
            };
        } else {
            const isZero = area === 0 || rawStr === '0' || rawStr.toLowerCase() === '0 sq.ft.' || rawStr.toLowerCase() === '0 sq ft';
            if (!isZero) {
                const specificFoundation = (hasConcreteSlab || hasCrawlSpace)
                    ? "when Concrete Slab or Crawl Space is selected"
                    : "when neither Full Basement nor Partial Basement is selected";
                return {
                    isError: true,
                    field,
                    message: `'Basement Area' must be '0' ${specificFoundation}.`
                };
            }
            return {
                isMatch: true,
                field,
                message: "Valid: Basement Area is '0' when no basement is selected."
            };
        }
    }

    if (basementFinishFields.includes(field)) {
        const rawStr = String(text ?? '').trim();
        const numStr = rawStr.replace(/[^0-9.]/g, '');
        const finish = numStr === '' ? NaN : parseFloat(numStr);

        if (hasFullBasement || hasPartialBasement) {
            if (rawStr === '' || isNaN(finish)) {
                return {
                    isError: true,
                    field,
                    message: `'Basement Finish' cannot be blank when ${hasFullBasement ? 'Full Basement' : 'Partial Basement'} is selected (enter 0% if unfinished).`
                };
            }
            if (finish === 0) {
                return {
                    isMatch: true,
                    field,
                    message: "Valid: Basement Finish is 0% (unfinished basement)."
                };
            }
            const areaRaw = String(
                currentData['Basement Area sq.ft.'] ??
                currentData['Basement Area'] ??
                currentData?.Subject?.['Basement Area sq.ft.'] ??
                currentData?.Subject?.['Basement Area'] ??
                currentData?.IMPROVEMENTS?.['Basement Area sq.ft.'] ??
                currentData?.IMPROVEMENTS?.['Basement Area'] ??
                ''
            ).replace(/[^0-9.]/g, '');
            const areaNum = areaRaw ? parseFloat(areaRaw) : NaN;
            const finishedArea = (!isNaN(areaNum) && areaNum > 0) ? Math.round(areaNum * (finish / 100)) : null;

            return {
                isMatch: true,
                field,
                message: finishedArea !== null
                    ? `Valid: Basement Finish is ${finish}% (calculated finished area: ${finishedArea.toLocaleString()} sq.ft. based on ${areaNum.toLocaleString()} sq.ft. basement).`
                    : `Valid: Basement Finish is ${finish}%.`
            };
        } else {
            const isZero = finish === 0 || rawStr === '0' || rawStr === '0%' || rawStr.toLowerCase() === '0 %';
            if (!isZero) {
                return {
                    isError: true,
                    field,
                    message: "'Basement Finish' must be 0% when neither Full Basement nor Partial Basement is selected."
                };
            }
            return {
                isMatch: true,
                field,
                message: "Valid: Basement Finish is 0% when no basement is selected."
            };
        }
    }

    return { isMatch: true };
};

export const checkEvidenceOf = (field, text) => {
    const evidenceFields = ['Infestation', 'Dampness', 'Settlement'];
    if (!evidenceFields.some(f => field.includes(f))) return null;

    const value = String(text || '').trim().toLowerCase();
    if (value.includes('yes') || value.includes('checked')) {
        return { isError: true, message: `Evidence of '${field}' is checked. Please verify with photos and comments.` };
    }
    return { isMatch: true };
};

export const checkMaterialCondition = (field, text) => {
    const fLower = String(field || '').trim().toLowerCase();
    const cleanField = fLower.replace(/\s*\(material\/condition\)/g, '').trim();

    const allowedFields = [
        'foundation walls', 'exterior walls', 'roof surface', 'gutters & downspouts',
        'window type', 'storm sash/insulated', 'storm sash', 'storm sash / insulated',
        'screens', 'doors', 'skirting', 'floors', 'walls', 'trim/finish',
        'bath floor', 'bath wainscot'
    ];

    if (!allowedFields.includes(cleanField) && !allowedFields.includes(fLower)) {
        return null;
    }

    const value = String(text || '').trim();
    if (!value) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: `'${field}' cannot be blank.`
        };
    }

    const valLower = value.toLowerCase();
    if (valLower.includes('none') || valLower === 'n/a' || valLower === 'not present' || valLower === 'no') {
        return {
            isMatch: true,
            message: `Verified: '${field}' is marked '${value}'.`
        };
    }

    if (!value.includes('/') || value.split('/').length < 2 || value.split('/').some(part => !part.trim())) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: `Both Material and Condition are required for '${field}', separated by '/'.`
        };
    }

    return {
        isMatch: true,
        message: `Verified: '${field}' has material and condition '${value}'.`
    };
};

export const checkHeatingFuel = (field, text) => {
    if (field !== 'Fuel') return null;
    const value = String(text || '').trim().toLowerCase();
    if (!value) return null;
    const validFuels = ['gas', 'oil', 'propane', 'electric', 'elec', 'ele', 'solar', 'wood', 'pellet', 'coal', 'geo', 'geothermal'];
    const parts = value.split(/[/,\s]+/).map(p => p.trim()).filter(Boolean);
    const allValid = parts.length > 0 && parts.every(part => validFuels.includes(part));
    if (!allValid) {
        return { isError: true, message: `Fuel is '${text}'. Expected 'Propane', 'Gas', 'Electric', or 'Oil'. Please verify.` };
    }
    return { isMatch: true };
};

export const getCarStorageStatus = (data = {}) => {
    const checkIsYes = (val) => {
        if (!val) return false;
        const s = String(val).trim().toLowerCase();
        return s === 'yes' || s === 'true' || s === '1' || s === 'checked' || s === 'x' || s === '[x]' || s === 'y';
    };

    const getVal = (...keys) => {
        for (const k of keys) {
            if (data[k] !== undefined && data[k] !== null && String(data[k]).trim() !== '') return String(data[k]).trim();
            if (data.IMPROVEMENTS?.[k] !== undefined && data.IMPROVEMENTS?.[k] !== null && String(data.IMPROVEMENTS[k]).trim() !== '') return String(data.IMPROVEMENTS[k]).trim();
            if (data.Improvements?.[k] !== undefined && data.Improvements?.[k] !== null && String(data.Improvements[k]).trim() !== '') return String(data.Improvements[k]).trim();
            if (data.Subject?.[k] !== undefined && data.Subject?.[k] !== null && String(data.Subject[k]).trim() !== '') return String(data.Subject[k]).trim();
        }
        return '';
    };

    const csRaw = getVal('Car Storage', 'CAR STORAGE', 'Car Storage None', 'Vehicle Storage');
    const csNoneFlag = getVal('Car Storage None', 'Car Storage - None');

    const checkOptionMatches = (valStr, opt) => {
        if (!valStr || !opt) return false;
        const v = String(valStr).trim().toLowerCase();
        const o = String(opt).trim().toLowerCase();
        if (v === o) return true;
        const tokens = v.split(/[,;/]+/).map(t => t.trim().toLowerCase()).filter(Boolean);
        return tokens.some(t => t === o || t.includes(o));
    };

    // Scenario 1: None is marked
    const isNoneChecked = (
        checkOptionMatches(csRaw, 'none') ||
        checkIsYes(csNoneFlag) ||
        checkIsYes(data['Car Storage None']) ||
        checkIsYes(data.IMPROVEMENTS?.['Car Storage None']) ||
        checkIsYes(data.Improvements?.['Car Storage None'])
    );

    const isDrivewayChecked = (
        checkOptionMatches(csRaw, 'driveway') ||
        checkIsYes(data['Driveway']) ||
        checkIsYes(data.IMPROVEMENTS?.['Driveway']) ||
        checkIsYes(data.Improvements?.['Driveway']) ||
        checkIsYes(data['Driveway Checked'])
    );

    const isGarageChecked = (
        checkOptionMatches(csRaw, 'garage') ||
        checkIsYes(data['Garage']) ||
        checkIsYes(data.IMPROVEMENTS?.['Garage']) ||
        checkIsYes(data.Improvements?.['Garage']) ||
        checkIsYes(data['Garage Checked'])
    );

    const isCarportChecked = (
        checkOptionMatches(csRaw, 'carport') ||
        checkIsYes(data['Carport']) ||
        checkIsYes(data.IMPROVEMENTS?.['Carport']) ||
        checkIsYes(data.Improvements?.['Carport']) ||
        checkIsYes(data['Carport Checked'])
    );

    const driveCarsStr = getVal('Driveway # of Cars', 'Driveway Cars', '# of Cars');
    const garageCarsStr = getVal('Garage # of Cars', 'Garage Cars', 'Garage');
    const carportCarsStr = getVal('Carport # of Cars', 'Carport Cars', 'Carport');
    const drivewaySurface = getVal('Driveway Surface', 'Driveway Surface Material');

    const parseNum = (v) => {
        if (v === undefined || v === null || String(v).trim() === '') return NaN;
        const m = String(v).match(/(\d+)/);
        return m ? parseInt(m[1], 10) : NaN;
    };

    const drivewayCars = parseNum(driveCarsStr);
    const garageCars = parseNum(garageCarsStr);
    const carportCars = parseNum(carportCarsStr);

    const attTypeRaw = getVal(
        'Att./Det./Built-in',
        'Garage Att./Det./Built-in',
        'Car Storage Att/Det',
        'Garage Type',
        'ATT./DET./BUILT-IN',
        'Garage Attachment'
    );
    const garAttFlag = getVal('Garage Att.', 'Garage Att');
    const garDetFlag = getVal('Garage Detached', 'Garage Det');
    const garBuiltFlag = getVal('Garage Built-in', 'Garage Built-In', 'Garage Builtin');

    let attachmentType = '';
    const combAtt = `${attTypeRaw} ${garAttFlag} ${garDetFlag} ${garBuiltFlag}`.toLowerCase();
    if (checkIsYes(garDetFlag) || /\b(?:det|detached)\b/i.test(combAtt)) {
        attachmentType = 'Detached';
    } else if (checkIsYes(garBuiltFlag) || /\b(?:built[\s-]?in|builtin)\b/i.test(combAtt)) {
        attachmentType = 'Built-in';
    } else if (checkIsYes(garAttFlag) || /\b(?:att|attached)\b/i.test(combAtt)) {
        attachmentType = 'Attached';
    }

    return {
        isNoneChecked,
        isDrivewayChecked,
        drivewayCars: isNaN(drivewayCars) ? 0 : drivewayCars,
        hasDrivewayCars: !isNaN(drivewayCars) && drivewayCars > 0,
        drivewayCarsRaw: driveCarsStr,
        drivewaySurface,
        isGarageChecked,
        garageCars: isNaN(garageCars) ? 0 : garageCars,
        hasGarageCars: !isNaN(garageCars) && garageCars > 0,
        garageCarsRaw: garageCarsStr,
        isCarportChecked,
        carportCars: isNaN(carportCars) ? 0 : carportCars,
        hasCarportCars: !isNaN(carportCars) && carportCars > 0,
        carportCarsRaw: carportCarsStr,
        attachmentType
    };
};

export const getSketchGarageCarport = (allData = {}) => {
    if (!allData || typeof allData !== 'object') return null;

    const candidates = [];
    const sketches = allData.sketches || allData.clean_data?.sketches || allData.extracted_sketches || (allData.building_sketch ? [allData.building_sketch] : []);
    if (Array.isArray(sketches)) {
        sketches.forEach(sk => {
            if (Array.isArray(sk?.areas)) {
                sk.areas.forEach(a => { if (a?.name) candidates.push(String(a.name)); });
            }
            if (Array.isArray(sk?.room_labels)) {
                sk.room_labels.forEach(lbl => candidates.push(String(lbl)));
            }
            if (sk?.rooms_by_category?.garage_parking) {
                sk.rooms_by_category.garage_parking.forEach(g => { if (g?.label) candidates.push(String(g.label)); });
            }
            if (sk?.room_summary?.garage) {
                candidates.push(String(sk.room_summary.garage));
            }
            if (sk?.raw_text_sample) {
                candidates.push(...sk.raw_text_sample.split('|').map(s => s.trim()));
            }
        });
    }

    if (Array.isArray(allData.areas)) {
        allData.areas.forEach(a => { if (a?.name) candidates.push(String(a.name)); });
    }
    if (Array.isArray(allData.room_labels)) {
        allData.room_labels.forEach(lbl => candidates.push(String(lbl)));
    }

    if (candidates.length === 0) return null;

    let hasGarage = false;
    let garageType = null;
    let garageCars = 0;
    let hasCarport = false;
    let carportType = null;
    let carportCars = 0;
    const detectedLabels = [];

    for (const cand of candidates) {
        const lower = cand.toLowerCase();
        if (lower.includes('garage') || /\b\d+\s*car\s*(?:att|det|detached|attached)\b/i.test(lower)) {
            hasGarage = true;
            detectedLabels.push(cand);
            if (/\b(?:det|detached)\b/i.test(lower)) garageType = 'Detached';
            else if (/\b(?:built[\s-]?in|builtin)\b/i.test(lower)) garageType = 'Built-in';
            else if (/\b(?:att|attached)\b/i.test(lower)) garageType = 'Attached';

            const mCars = cand.match(/(\d+)\s*car/i);
            if (mCars) garageCars = parseInt(mCars[1], 10);
        }
        if (lower.includes('carport')) {
            hasCarport = true;
            detectedLabels.push(cand);
            if (/\b(?:det|detached)\b/i.test(lower)) carportType = 'Detached';
            else if (/\b(?:att|attached)\b/i.test(lower)) carportType = 'Attached';

            const mCars = cand.match(/(\d+)[\s-]*car/i);
            if (mCars) carportCars = parseInt(mCars[1], 10);
        }
    }

    return {
        hasGarage,
        garageType,
        garageCars,
        hasCarport,
        carportType,
        carportCars,
        detectedLabels
    };
};

export const checkCarStorage = (field, text, data = {}) => {
    const carStorageFields = [
        'Car Storage', 'CAR STORAGE',
        'Driveway # of Cars', 'Driveway Cars', '# of Cars',
        'Driveway Surface',
        'Garage # of Cars', 'Garage Cars', 'Garage',
        'Carport # of Cars', 'Carport Cars', 'Carport',
        'Att./Det./Built-in', 'Garage Att./Det./Built-in', 'Car Storage Att/Det', 'Garage Type', 'ATT./DET./BUILT-IN'
    ];
    if (!carStorageFields.includes(field) && !String(field || '').toLowerCase().includes('car storage')) return null;

    const currentData = { ...(data || {}) };
    if (text !== undefined && text !== null) {
        currentData[field] = text;
    }

    const status = getCarStorageStatus(currentData);
    const {
        isNoneChecked,
        isDrivewayChecked,
        drivewayCars,
        hasDrivewayCars,
        drivewaySurface,
        isGarageChecked,
        garageCars,
        hasGarageCars,
        isCarportChecked,
        carportCars,
        hasCarportCars,
        attachmentType
    } = status;

    // SCENARIO 1: if NONE is marked and so all details should be disregarded
    if (isNoneChecked) {
        return {
            isMatch: true,
            field,
            message: "Valid: Car Storage is marked 'None'. All other parking details disregarded."
        };
    }

    // SCENARIO 2: if none is not marked, then at least a driveway, garage or carport should be checked
    if (!isDrivewayChecked && !isGarageChecked && !isCarportChecked) {
        return {
            isError: true,
            field,
            message: "If 'None' is not marked, at least one of 'Driveway', 'Garage', or 'Carport' must be checked."
        };
    }

    // Individual field: Driveway # of Cars
    if (field === 'Driveway # of Cars' || field === 'Driveway Cars') {
        if (isDrivewayChecked) {
            if (!hasDrivewayCars || drivewayCars <= 0) {
                return {
                    isError: true,
                    field,
                    message: "Driveway is checked; '# of Cars' must be greater than 0 (entered 0 or blank is not allowed)."
                };
            }
            return { isMatch: true, field, message: `Valid: Driveway '# of Cars' is ${drivewayCars}.` };
        } else {
            if (hasDrivewayCars && drivewayCars > 0) {
                return {
                    isError: true,
                    field,
                    message: `Driveway '# of Cars' is ${drivewayCars}, but Driveway checkmark is not checked.`
                };
            }
            return { isMatch: true, field, message: "Valid: Driveway is not checked." };
        }
    }

    // Individual field: Driveway Surface
    if (field === 'Driveway Surface') {
        if (isDrivewayChecked) {
            if (!drivewaySurface || drivewaySurface.trim() === '' || drivewaySurface.toLowerCase() === 'none') {
                return {
                    isError: true,
                    field,
                    message: "Driveway is checked; 'Driveway Surface' is mandatory."
                };
            }
            return { isMatch: true, field, message: `Valid: Driveway Surface is '${drivewaySurface}'.` };
        }
        return { isMatch: true, field, message: "Valid: Driveway is not checked." };
    }

    // Individual field: Garage # of Cars
    if (field === 'Garage # of Cars' || field === 'Garage Cars') {
        if (isGarageChecked) {
            if (!hasGarageCars || garageCars <= 0) {
                return {
                    isError: true,
                    field,
                    message: "Garage is checked; '# of Cars' must be greater than 0 (entered 0 or blank is not allowed)."
                };
            }
            return { isMatch: true, field, message: `Valid: Garage '# of Cars' is ${garageCars}.` };
        } else {
            if (hasGarageCars && garageCars > 0) {
                return {
                    isError: true,
                    field,
                    message: `Garage '# of Cars' is ${garageCars}, but Garage checkmark is not checked.`
                };
            }
            return { isMatch: true, field, message: "Valid: Garage is not checked." };
        }
    }

    // Individual field: Carport # of Cars
    if (field === 'Carport # of Cars' || field === 'Carport Cars') {
        if (isCarportChecked) {
            if (!hasCarportCars || carportCars <= 0) {
                return {
                    isError: true,
                    field,
                    message: "Carport is checked; '# of Cars' must be greater than 0 (entered 0 or blank is not allowed)."
                };
            }
            return { isMatch: true, field, message: `Valid: Carport '# of Cars' is ${carportCars}.` };
        } else {
            if (hasCarportCars && carportCars > 0) {
                return {
                    isError: true,
                    field,
                    message: `Carport '# of Cars' is ${carportCars}, but Carport checkmark is not checked.`
                };
            }
            return { isMatch: true, field, message: "Valid: Carport is not checked." };
        }
    }

    // Individual field: Att./Det./Built-in
    if (field.includes('Att') || field.includes('Type') || field === 'ATT./DET./BUILT-IN') {
        if (isGarageChecked || isCarportChecked) {
            if (!attachmentType) {
                return {
                    isError: true,
                    field,
                    message: `${isGarageChecked ? 'Garage' : 'Carport'} is checked; Attachment type ('Attached', 'Detached', or 'Built-in') is mandatory.`
                };
            }

            // Sketch consistency check
            const sketchInfo = getSketchGarageCarport(currentData);
            if (sketchInfo && sketchInfo.detectedLabels.length > 0) {
                if (isGarageChecked && sketchInfo.hasGarage && sketchInfo.garageType) {
                    if (attachmentType.toLowerCase() !== sketchInfo.garageType.toLowerCase()) {
                        return {
                            isError: true,
                            field,
                            message: `Improvements indicates '${attachmentType}' Garage; however, building sketch depicts '${sketchInfo.garageType}' Garage (${sketchInfo.detectedLabels.join(', ')}). Please reconcile.`
                        };
                    }
                }
                if (isCarportChecked && sketchInfo.hasCarport && sketchInfo.carportType) {
                    if (attachmentType.toLowerCase() !== sketchInfo.carportType.toLowerCase()) {
                        return {
                            isError: true,
                            field,
                            message: `Improvements indicates '${attachmentType}' Carport; however, building sketch depicts '${sketchInfo.carportType}' Carport (${sketchInfo.detectedLabels.join(', ')}). Please reconcile.`
                        };
                    }
                }
            }

            return { isMatch: true, field, message: `Valid: Attachment type is '${attachmentType}'.` };
        }
        return { isMatch: true, field, message: "Valid: No garage or carport checked." };
    }

    // Section field: Car Storage (comprehensive check)
    if (isDrivewayChecked) {
        if (!hasDrivewayCars || drivewayCars <= 0) {
            return {
                isError: true,
                field,
                message: "Driveway is checked; '# of Cars' must be greater than 0 (entered 0 or blank is not allowed)."
            };
        }
        if (!drivewaySurface || drivewaySurface.trim() === '' || drivewaySurface.toLowerCase() === 'none') {
            return {
                isError: true,
                field,
                message: "Driveway is checked; 'Driveway Surface' is mandatory."
            };
        }
    }

    if (isGarageChecked) {
        if (!hasGarageCars || garageCars <= 0) {
            return {
                isError: true,
                field,
                message: "Garage is checked; '# of Cars' must be greater than 0 (entered 0 or blank is not allowed)."
            };
        }
        if (!attachmentType) {
            return {
                isError: true,
                field,
                message: "Garage is checked; Attachment type ('Attached', 'Detached', or 'Built-in') is mandatory."
            };
        }
    }

    if (isCarportChecked) {
        if (!hasCarportCars || carportCars <= 0) {
            return {
                isError: true,
                field,
                message: "Carport is checked; '# of Cars' must be greater than 0 (entered 0 or blank is not allowed)."
            };
        }
        if (!attachmentType) {
            return {
                isError: true,
                field,
                message: "Carport is checked; Attachment type ('Attached', 'Detached', or 'Built-in') is mandatory."
            };
        }
    }

    // Sketch check
    const sketchInfo = getSketchGarageCarport(currentData);
    if (sketchInfo && sketchInfo.detectedLabels.length > 0) {
        if (isGarageChecked && sketchInfo.hasGarage && sketchInfo.garageType) {
            if (attachmentType && attachmentType.toLowerCase() !== sketchInfo.garageType.toLowerCase()) {
                return {
                    isError: true,
                    field,
                    message: `Improvements indicates '${attachmentType}' Garage; however, building sketch depicts '${sketchInfo.garageType}' Garage (${sketchInfo.detectedLabels.join(', ')}). Please reconcile.`
                };
            }
        }
        if (isCarportChecked && sketchInfo.hasCarport && sketchInfo.carportType) {
            if (attachmentType && attachmentType.toLowerCase() !== sketchInfo.carportType.toLowerCase()) {
                return {
                    isError: true,
                    field,
                    message: `Improvements indicates '${attachmentType}' Carport; however, building sketch depicts '${sketchInfo.carportType}' Carport (${sketchInfo.detectedLabels.join(', ')}). Please reconcile.`
                };
            }
        }
    }

    const summaryParts = [];
    if (isGarageChecked) summaryParts.push(`${garageCars} Car ${attachmentType || ''} Garage`.replace(/\s+/g, ' ').trim());
    if (isCarportChecked) summaryParts.push(`${carportCars} Car ${attachmentType || ''} Carport`.replace(/\s+/g, ' ').trim());
    if (isDrivewayChecked) summaryParts.push(`${drivewayCars} Car Driveway (${drivewaySurface || 'Surface specified'})`);

    const sketchVerifiedText = (sketchInfo && ((isGarageChecked && sketchInfo.hasGarage) || (isCarportChecked && sketchInfo.hasCarport)))
        ? ' (verified on sketch)'
        : '';

    return {
        isMatch: true,
        field,
        message: `Valid: Car Storage (${summaryParts.join(', ')})${sketchVerifiedText}.`
    };
};

export const checkAccessoryUnit = (field, textOrData, maybeData) => {
    const fLower = String(field || '').trim().toLowerCase();
    if (fLower !== 'units') return null;

    let text = '';
    let data = {};
    if (typeof textOrData === 'string') {
        text = textOrData;
        data = maybeData || {};
    } else if (textOrData && typeof textOrData === 'object') {
        data = textOrData;
        text = String(getUnitsValue(data) || '').trim();
    }

    const unitValue = String(text || getUnitsValue(data) || '').trim().toLowerCase();
    if (isOneWithAccessoryUnit(unitValue)) {
        const aduVal = getAduFileCheckValue(data);
        if (isNegativeAdu(aduVal)) {
            return {
                isError: true,
                message: "Improvements 'Units' is marked on 'One with Accessory Unit', but ADU is marked 'No'."
            };
        }
        if (isPositiveAdu(aduVal)) {
            return {
                isMatch: true,
                message: "Verified: ADU is marked 'Yes' and Improvements section is correctly marked on 'One with Accessory Unit'."
            };
        }
        const additionalFeatures = String(
            data['Additional features'] ??
            data?.Subject?.['Additional features'] ??
            data?.IMPROVEMENTS?.['Additional features'] ??
            data?.Improvements?.['Additional features'] ??
            ''
        ).toLowerCase();
        if (additionalFeatures && (additionalFeatures.includes('adu') || additionalFeatures.includes('accessory'))) {
            return {
                isMatch: true,
                message: "Verified: Accessory unit details noted in Additional Features."
            };
        }
    }
    return { isMatch: true };
};

export const checkNumberOfStories = (field, text) => {
    if (field !== '# of Stories') return null;
    const value = String(text || '').trim();
    if (!value || value === '0') {
        return { isError: true, message: "'# of Stories' cannot be blank or 0." };
    }
    return { isMatch: true };
};

export const checkPropertyType = (field, text) => {
    if (field !== 'Type') return null;
    if (!String(text || '').trim()) {
        return { isError: true, message: "A 'Type' (e.g., Detached, Attached) must be selected." };
    }
    return { isMatch: true };
};

export const checkConstructionStatusAndReconciliation = (
    field,
    text,
    data
) => {
    const fLower = String(field || '').trim().toLowerCase();
    const isStatusField =
        fLower === 'existing/proposed/under const.' ||
        fLower === 'status' ||
        fLower === 'construction status' ||
        fLower.includes('existing/proposed');

    if (!isStatusField) return null;

    const normalize = (val) =>
        String(val || '')
            .toLowerCase()
            .replace(/[^a-z]/g, '');

    const statusRaw = normalize(text);

    const reconciliationField =
        'This appraisal is made "as is", subject to completion per plans and specifications on the basis of a hypothetical condition that the improvements have been completed, subject to the following repairs or alterations on the basis of a hypothetical condition that the repairs or alterations have been completed, or subject to the following required inspection based on the extraordinary assumption that the condition or deficiency does not require alteration or repair:';

    const rawReconciliation =
        data?.[reconciliationField] ||
        data?.RECONCILIATION?.[reconciliationField] ||
        data?.Reconciliation?.[reconciliationField] ||
        data?.['Reconciliation Status'] ||
        data?.RECONCILIATION?.['Reconciliation Status'] ||
        data?.Reconciliation?.['Reconciliation Status'] ||
        '';

    const reconciliationRaw = normalize(rawReconciliation);

    let status = null;

    if (statusRaw.startsWith('existing')) status = 'existing';
    else if (statusRaw.startsWith('proposed')) status = 'proposed';
    else if (statusRaw.includes('under') && statusRaw.includes('const'))
        status = 'under const.';

    if (!status) {
        return {
            isError: true,
            skipBlankFilter: true,
            message:
                "One of 'Existing', 'Under Construction', or 'Proposed' must be selected."
        };
    }

    const hasAsIs = reconciliationRaw.includes('asis');
    const hasSubjectTo = reconciliationRaw.includes('subject');

    if (status === 'existing' && !hasAsIs) {
        return {
            isError: true,
            message:
                "If construction status is 'Existing', reconciliation must be 'As Is'."
        };
    }

    if (
        (status === 'proposed' || status === 'under const.') &&
        !hasSubjectTo
    ) {
        return {
            isError: true,
            message:
                "If construction status is 'Proposed' or 'Under Const.', reconciliation must be 'Subject To'."
        };
    }

    return { isMatch: true };
};

/**
 * Validates that exactly one of 'Existing', 'Under Construction', or 'Proposed' is selected.
 */
export const checkExistingProposedUnderConst = (field, text, allData) => {
    const cleanField = String(field || '').trim().toLowerCase();
    const isStatusField =
        cleanField === 'existing/proposed/under const.' ||
        cleanField === 'existing/proposed/under construction' ||
        cleanField === 'status' ||
        cleanField === 'construction status' ||
        cleanField.includes('existing/proposed');

    if (!isStatusField) return null;

    const val = String(text || '').trim().toLowerCase();
    if (!val) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: "One of 'Existing', 'Under Construction', or 'Proposed' must be selected."
        };
    }

    const hasExisting = val.includes('exist');
    const hasProposed = val.includes('proposed');
    const hasUnderConst = val.includes('under') && (val.includes('const') || val.includes('construct'));

    const count = [hasExisting, hasProposed, hasUnderConst].filter(Boolean).length;

    if (count === 0) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: "One of 'Existing', 'Under Construction', or 'Proposed' must be selected."
        };
    }

    if (count > 1) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: "Only one of 'Existing', 'Under Construction', or 'Proposed' must be selected."
        };
    }

    if (allData && typeof allData === 'object') {
        const recCheck = checkConstructionStatusAndReconciliation(field, text, allData);
        if (recCheck && recCheck.isError) {
            return recCheck;
        }
    }

    return {
        isMatch: true,
        message: "Construction status is valid."
    };
};

export const checkDesignStyle = (field, text, allData, fieldPath, saleName) => {
    if (field !== 'Design (Style)') return null;
    if (saleName && saleName !== 'Subject') {
        const comp = allData?.[saleName];
        if (!comp || (!comp.Address && !comp['Sale Price'])) return null;
    }
    if (!String(text || '').trim()) {
        return { isError: true, message: "'Design (Style)' cannot be blank." };
    }
    return { isMatch: true };
};

/**
 * Extracts architectural style from a UAD-formatted Design (Style) string.
 * Example: 'DT1;R Ranch'   -> { prefix: 'DT1', style: 'R Ranch' }
 * Example: 'DT1.5;Colonial' -> { prefix: 'DT1.5', style: 'Colonial' }
 * Example: 'R Ranch'       -> { prefix: '', style: 'R Ranch' }
 */
export const parseDesignStyle = (rawVal) => {
    const str = String(rawVal || '').trim();
    if (!str) return { prefix: '', style: '' };

    if (str.includes(';')) {
        const parts = str.split(';');
        return {
            prefix: parts[0].trim(),
            style: parts.slice(1).join(';').trim()
        };
    }
    return { prefix: '', style: str };
};

const normalizeDesignForCompare = (val) =>
    String(val || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

/**
 * Validates consistency between:
 * 1) IMPROVEMENTS -> Design (Style) (e.g., 'R Ranch')
 * 2) SALES COMPARISON APPROACH -> Subject -> Design (Style) (e.g., 'DT1;R Ranch')
 */
export const checkSubjectDesignStyleConsistency = (field, text, allData, fieldPath, saleName) => {
    if (field !== 'Design (Style)') return null;
    // Only validate the Subject property (comparable sales use checkDesignStyleAdjustment)
    if (saleName && saleName !== 'Subject') return null;
    if (!allData) return null;

    // 1. Retrieve Improvements Design (Style)
    const isImprovementsField = fieldPath && (fieldPath[0] === 'IMPROVEMENTS' || fieldPath[0] === 'Improvements');
    const impRaw = isImprovementsField && text !== undefined && text !== null
        ? String(typeof text === 'object' ? (text.value ?? '') : text).trim()
        : String(
            allData.IMPROVEMENTS?.['Design (Style)'] ||
            allData.Improvements?.['Design (Style)'] ||
            allData.clean_data?.IMPROVEMENTS?.['Design (Style)'] ||
            allData.clean_data?.Improvements?.['Design (Style)'] ||
            allData['Design (Style)'] ||
            ''
        ).trim();

    // 2. Retrieve Sales Comparison Grid (Subject) Design (Style)
    const isGridSubjectField = saleName === 'Subject' || (fieldPath && fieldPath[0] === 'Subject');
    const gridRaw = isGridSubjectField && text !== undefined && text !== null
        ? String(typeof text === 'object' ? (text.value ?? '') : text).trim()
        : String(
            allData.SALES_GRID?.Subject?.['Design (Style)'] ||
            allData['Sales Grid']?.Subject?.['Design (Style)'] ||
            allData.SALES_GRID?.SUBJECT?.['Design (Style)'] ||
            allData['Sales Grid']?.SUBJECT?.['Design (Style)'] ||
            allData.Subject?.['Design (Style)'] ||
            allData.clean_data?.Subject?.['Design (Style)'] ||
            allData.comparisonData?.Subject?.['Design (Style)'] ||
            ''
        ).trim();

    // If either value is blank, allow the blank check validators to handle it
    if (!impRaw || !gridRaw) return null;

    // 3. Extract architectural styles (stripping UAD prefix like 'DT1;')
    const impParsed = parseDesignStyle(impRaw);
    const gridParsed = parseDesignStyle(gridRaw);

    const impStyleNorm = normalizeDesignForCompare(impParsed.style);
    const gridStyleNorm = normalizeDesignForCompare(gridParsed.style);

    if (!impStyleNorm || !gridStyleNorm) return null;

    // 4. Compare styles
    const isExactMatch = impStyleNorm === gridStyleNorm;
    const isSubstringMatch = impStyleNorm.includes(gridStyleNorm) || gridStyleNorm.includes(impStyleNorm);

    // Common architectural style abbreviations / synonyms
    const isAbbrMatch = (
        (impStyleNorm.includes('rranch') && gridStyleNorm.includes('raisedranch')) ||
        (gridStyleNorm.includes('rranch') && impStyleNorm.includes('raisedranch')) ||
        (impStyleNorm.includes('splitlvl') && gridStyleNorm.includes('splitlevel')) ||
        (gridStyleNorm.includes('splitlvl') && impStyleNorm.includes('splitlevel')) ||
        (impStyleNorm.includes('contemp') && gridStyleNorm.includes('contemporary')) ||
        (gridStyleNorm.includes('contemp') && impStyleNorm.includes('contemporary')) ||
        (impStyleNorm.includes('trad') && gridStyleNorm.includes('traditional')) ||
        (gridStyleNorm.includes('trad') && impStyleNorm.includes('traditional')) ||
        (impStyleNorm.includes('col') && gridStyleNorm.includes('colonial')) ||
        (gridStyleNorm.includes('col') && impStyleNorm.includes('colonial'))
    );

    if (!isExactMatch && !isSubstringMatch && !isAbbrMatch) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: `Design (Style) mismatch: Improvements section indicates '${impRaw}', but Sales Comparison Grid (Subject) indicates '${gridRaw}'. Please reconcile and revise.`
        };
    }

    // In Form Type 1004 + 1007, also cross-check with Rental Grid Subject 'Design and Appeal'
    const formTypeStr = String(allData?.formType || allData?.selectedFormType || allData?.['Form Type'] || allData?.['From Type'] || '').toLowerCase();
    if (formTypeStr.includes('1007')) {
        const rentRaw = String(
            allData['Single Family Rent Schedule']?.['Design and Appeal'] ||
            allData['Subject Rent Schedule']?.['Design and Appeal'] ||
            allData.Subject?.['Design and Appeal'] ||
            allData.clean_data?.['Single Family Rent Schedule']?.['Design and Appeal'] ||
            allData.clean_data?.['Subject Rent Schedule']?.['Design and Appeal'] ||
            allData.clean_data?.Subject?.['Design and Appeal'] ||
            ''
        ).trim();

        if (rentRaw) {
            const rentParsed = parseDesignStyle(rentRaw);
            const rentStyleNorm = normalizeDesignForCompare(rentParsed.style);
            if (rentStyleNorm && impStyleNorm) {
                const rentMatch = impStyleNorm === rentStyleNorm ||
                    impStyleNorm.includes(rentStyleNorm) || rentStyleNorm.includes(impStyleNorm) ||
                    ((impStyleNorm.includes('rranch') && rentStyleNorm.includes('raisedranch')) || (rentStyleNorm.includes('rranch') && impStyleNorm.includes('raisedranch'))) ||
                    ((impStyleNorm.includes('splitlvl') && rentStyleNorm.includes('splitlevel')) || (rentStyleNorm.includes('splitlvl') && impStyleNorm.includes('splitlevel')));

                if (!rentMatch) {
                    return {
                        isError: true,
                        skipBlankFilter: true,
                        message: `Design mismatch: Improvements section indicates '${impRaw}', but Rental Grid (Subject) indicates '${rentRaw}'. Please reconcile and revise.`
                    };
                }
            }
        }
    }

    return { isMatch: true, message: "validated" };
};

export const checkYearBuilt = (field, text) => {
    if (field !== 'Year Built') return null;
    if (!String(text || '').trim()) {
        return { isError: true, message: "'Year Built' cannot be blank." };
    }
    return { isMatch: true };
};

export const checkEffectiveAge = (field, text, allData) => {
    const fieldName = String(field || '').trim();
    const isEffectiveAgeField = fieldName === 'Effective Age (Yrs)' ||
        fieldName === 'Effective Age' ||
        fieldName === 'Effective Age (Yrs.)' ||
        fieldName === 'Effective Age (Years)' ||
        fieldName.toLowerCase().includes('effective age');

    if (!isEffectiveAgeField) return null;

    const valStr = typeof text === 'object' && text !== null ? (text.value ?? '') : String(text || '');
    const trimmed = valStr.trim();
    if (!trimmed) {
        return { isError: true, message: `'${fieldName || 'Effective Age (Yrs)'}' cannot be blank.` };
    }

    let effNum = parseInt(trimmed.replace(/[^0-9]/g, ''), 10);
    if (isNaN(effNum) && trimmed.toLowerCase().includes('new')) {
        effNum = 0;
    }
    if (isNaN(effNum)) {
        return { isError: true, message: "Effective Age must be a valid number." };
    }

    let actualAge = getSubjectExpectedActualAge(allData);
    if (actualAge === null) {
        actualAge = getSubjectGridActualAge(allData);
    }

    if (actualAge !== null && !isNaN(actualAge)) {
        if (effNum >= actualAge) {
            return {
                isError: true,
                message: `Effective Age (${effNum}) must be less than Actual Age (${actualAge}).`
            };
        }
        return {
            isMatch: true,
            message: `Effective Age (${effNum}) is less than Actual Age (${actualAge}) and validated.`
        };
    }

    return { isMatch: true };
};

export const checkAdditionalFeatures = (field, text) => {
    if (field !== 'Additional features') return null;
    if (!String(text || '').trim()) {
        return { isError: true, message: "'Additional features' should not be blank. If none, state 'None'." };
    }
    return { isMatch: true };
};

export const checkPropertyConditionDescription = (field, text, allData) => {
    return checkProjectAndPropertyCondition(field, text, allData);
};

export const checkPhysicalDeficienciesImprovements = (field, text) => {
    const fieldName = "Are there any physical deficiencies or adverse conditions that affect the livability, soundness, or structural integrity of the property? If Yes, describe";
    if (field !== fieldName) return null;

    const value = String(text || '').trim().toLowerCase();
    if (!value) {
        return { isError: true, message: `'${fieldName}' cannot be blank.` };
    }
    if (value.startsWith('yes') && value.length < 10) {
        return { isError: true, message: "If 'Yes', a description is required." };
    }
    return { isMatch: true };
};

export const checkNeighborhoodConformity = (field, text, data = {}, fieldPath = [], saleName = null) => {
    const fLower = String(field || '').trim().toLowerCase();
    const isQuestionField = (
        fLower === 'does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?' ||
        fLower === 'does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? if no, describe' ||
        fLower === 'does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)' ||
        fLower === 'does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)yes/no if no, describe:' ||
        fLower === 'does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.) yes/no if no, describe' ||
        fLower === 'does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?if yes, describe' ||
        fLower === 'does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? if yes, describe' ||
        fLower.includes('conform to the neighborhood')
    );

    const isCommentField = (
        fLower === 'if no, describe' ||
        fLower === 'neighborhood conformance comment' ||
        fLower === 'does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? comment' ||
        fLower === 'does the property generally conform to the neighborhood comment'
    );

    if (!isQuestionField && !isCommentField) {
        return null;
    }

    const rawText = String(
        text !== undefined && text !== null
            ? (typeof text === 'object' ? (text.value ?? text.choice ?? '') : text)
            : ''
    ).trim();

    // Helper to resolve question answer ('Yes' or 'No') from text or data
    const getQuestionAnswer = () => {
        if (isQuestionField && rawText) {
            return rawText;
        }
        if (!data || typeof data !== 'object') return '';
        const candidates = [
            data['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? If No, describe'],
            data['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)'],
            data.IMPROVEMENTS?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data.IMPROVEMENTS?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? If No, describe'],
            data.Improvements?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data.Improvements?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? If No, describe'],
            data.clean_data?.Improvements?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data.clean_data?.Improvements?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? If No, describe'],
            data.UNIT_DESCRIPTIONS?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data['Unit Descriptions']?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data.clean_data?.['Unit Descriptions']?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data.clean_data?.UNIT_DESCRIPTIONS?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data.data?.clean_data?.Improvements?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data.data?.Improvements?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data.data?.clean_data?.['Unit Descriptions']?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?'],
            data.data?.['Unit Descriptions']?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?']
        ];
        for (const c of candidates) {
            if (c !== undefined && c !== null && c !== '') {
                const s = String(typeof c === 'object' ? (c.value ?? c.choice ?? '') : c).trim();
                if (s) return s;
            }
        }
        return '';
    };

    // Helper to resolve comment text from text or data
    const getCommentText = () => {
        if (isCommentField && rawText) {
            return rawText;
        }
        // If question field has combined format e.g. "No: some description"
        if (isQuestionField && rawText) {
            const stripped = rawText.replace(/^(no|n|false)\b[:\s-]*/i, '').trim();
            if (stripped && stripped.toLowerCase() !== 'no' && stripped.toLowerCase() !== 'n/a') {
                return stripped;
            }
        }
        if (!data || typeof data !== 'object') return '';
        const candidates = [
            data['If No, describe'],
            data['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? comment'],
            data['Neighborhood Conformance Comment'],
            data['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? If No, describe'],
            data.IMPROVEMENTS?.['If No, describe'],
            data.IMPROVEMENTS?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? comment'],
            data.IMPROVEMENTS?.['Neighborhood Conformance Comment'],
            data.Improvements?.['If No, describe'],
            data.Improvements?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? comment'],
            data.Improvements?.['Neighborhood Conformance Comment'],
            data.clean_data?.Improvements?.['If No, describe'],
            data.clean_data?.Improvements?.['Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)? comment'],
            data.clean_data?.Improvements?.['Neighborhood Conformance Comment'],
            data.UNIT_DESCRIPTIONS?.['If No, describe'],
            data['Unit Descriptions']?.['If No, describe'],
            data.clean_data?.['Unit Descriptions']?.['If No, describe'],
            data.clean_data?.UNIT_DESCRIPTIONS?.['If No, describe'],
            data.data?.clean_data?.Improvements?.['If No, describe'],
            data.data?.clean_data?.Improvements?.['Neighborhood Conformance Comment'],
            data.data?.clean_data?.['Unit Descriptions']?.['If No, describe'],
            data.data?.['Unit Descriptions']?.['If No, describe']
        ];
        for (const c of candidates) {
            if (c !== undefined && c !== null && c !== '') {
                const s = String(typeof c === 'object' ? (c.value ?? c.choice ?? '') : c).trim();
                const stripped = s.replace(/^(no|n|false)\b[:\s-]*/i, '').trim();
                if (stripped && stripped.toLowerCase() !== 'n/a') return stripped;
                if (s && s.toLowerCase() !== 'no' && s.toLowerCase() !== 'n/a') return s;
            }
        }
        return '';
    };

    const qVal = getQuestionAnswer();
    const commentVal = getCommentText();

    const isYes = /^(yes|y|true)\b/i.test(qVal);
    const isNo = /^(no|n|false)\b/i.test(qVal);

    if (isYes) {
        return {
            isMatch: true,
            message: "Verified: Property generally conforms to the neighborhood (Yes)."
        };
    }

    if (isNo) {
        if (!commentVal) {
            return {
                isError: true,
                skipBlankFilter: true,
                message: "'Does the property generally conform to the neighborhood' is marked 'No', but explanation is missing. 'If No, describe' is required."
            };
        }
        return {
            isMatch: true,
            message: `Verified: 'No' selected with non-conformance description provided ("${commentVal}").`
        };
    }

    if (isQuestionField) {
        return {
            isError: true,
            skipBlankFilter: true,
            message: "'Does the property generally conform to the neighborhood (functional utility, style, condition, use, construction, etc.)?' must be answered 'Yes' or 'No'."
        };
    }

    return null;
};

export const checkFoundationType = (field, text, data = {}) => {
    const targetFields = ['Foundation Type', 'Foundation', 'Full Basement', 'Partial Basement', 'Concrete Slab', 'Crawl Space'];
    if (!targetFields.includes(field)) return null;

    const value = String(text ?? '').trim();
    if ((field === 'Foundation Type' || field === 'Foundation') && !value) {
        return { isError: true, field, message: "'Foundation Type' cannot be blank." };
    }

    const currentData = { ...data, [field]: value };
    const { hasFullBasement, hasPartialBasement, hasConcreteSlab, hasCrawlSpace } = getFoundationStatus(currentData);

    if (hasFullBasement && hasPartialBasement) {
        return { isError: true, field, message: "Only one of 'Full Basement' or 'Partial Basement' can be selected. Both checkmarks are not allowed." };
    }

    const areaRaw = String(
        currentData['Basement Area sq.ft.'] ??
        currentData['Basement Area'] ??
        currentData?.Subject?.['Basement Area sq.ft.'] ??
        currentData?.Subject?.['Basement Area'] ??
        currentData?.IMPROVEMENTS?.['Basement Area sq.ft.'] ??
        currentData?.IMPROVEMENTS?.['Basement Area'] ??
        currentData?.Improvements?.['Basement Area sq.ft.'] ??
        currentData?.Improvements?.['Basement Area'] ??
        ''
    ).trim();
    const numStr = areaRaw.replace(/[^0-9.]/g, '');
    const area = numStr === '' ? NaN : parseFloat(numStr);

    const finishRaw = String(
        currentData['Basement Finish %'] ??
        currentData['Basement Finish'] ??
        currentData?.Subject?.['Basement Finish %'] ??
        currentData?.Subject?.['Basement Finish'] ??
        currentData?.IMPROVEMENTS?.['Basement Finish %'] ??
        currentData?.IMPROVEMENTS?.['Basement Finish'] ??
        currentData?.Improvements?.['Basement Finish %'] ??
        currentData?.Improvements?.['Basement Finish'] ??
        ''
    ).trim();
    const finishNumStr = finishRaw.replace(/[^0-9.]/g, '');
    const finish = finishNumStr === '' ? NaN : parseFloat(finishNumStr);

    if (hasFullBasement || hasPartialBasement) {
        if (isNaN(area) || area <= 1) {
            return {
                isError: true,
                field,
                message: `'Basement Area' cannot be 0 and must be greater than 1 when ${hasFullBasement ? 'Full Basement' : 'Partial Basement'} is selected.`
            };
        }
        if (finishRaw !== '' && isNaN(finish)) {
            return {
                isError: true,
                field,
                message: "'Basement Finish' must be a valid percentage."
            };
        }
        return {
            isMatch: true,
            field,
            message: `Valid: ${hasFullBasement ? 'Full Basement' : 'Partial Basement'} selected.`
        };
    } else {
        if (!isNaN(area) && area !== 0) {
            const specificFoundation = (hasConcreteSlab || hasCrawlSpace)
                ? "when Concrete Slab or Crawl Space is selected"
                : "when neither Full Basement nor Partial Basement is selected";
            return {
                isError: true,
                field,
                message: `'Basement Area' must be '0' ${specificFoundation}.`
            };
        }
        if (!isNaN(finish) && finish !== 0) {
            const specificFoundation = (hasConcreteSlab || hasCrawlSpace)
                ? "when Concrete Slab or Crawl Space is selected"
                : "when neither Full Basement nor Partial Basement is selected";
            return {
                isError: true,
                field,
                message: `'Basement Finish' must be 0% ${specificFoundation}.`
            };
        }
        return {
            isMatch: true,
            field,
            message: `Valid: Foundation (${hasConcreteSlab ? 'Concrete Slab' : hasCrawlSpace ? 'Crawl Space' : 'None'}) with 0 basement area and 0% finish.`
        };
    }
};

export const checkImprovementsFieldsNotBlank = (field, text) => {
    const fieldsToCheck = [
        'Attic',
        'Heating Type',
        'Fuel',
        'Cooling Type',
        'Fireplace(s) #',
        'Patio/Deck',
        'Pool',
        'Woodstove(s) #',
        'Fence',
        'Porch',
        'Other Amenities',
        'Car Storage',
        'Driveway # of Cars',
        'Driveway Surface',
        'Garage # of Cars',
        'Carport # of Cars',
        'Appliances',
        'Finished area above grade Rooms',
        'Finished area above grade Bedrooms',
        'Finished area above grade Bath(s)',
        'Square Feet of Gross Living Area Above Grade',
        'Amenity Category',
        'Subject Property Amenity',
        'Amenity Material',
        'Amenity Detail',
        'Apparent Defects, Damages, Deficiencies (Subject Property Amenities)',
        'Subject Property Amenities Exhibits',
        'Overall Quality',
        'Exterior Quality',
        'Interior Quality',
        'Overall Condition',
        'Exterior Condition',
        'Interior Condition',
        'Reconciliation of Overall Quality and Condition'
    ];

    if (fieldsToCheck.includes(field) && !String(text || '').trim()) {
        return { isError: true, message: `'${field}' should not be blank.` };
    }
    return null;
};

export const isAnswerAffirmative = (val) => {
    if (val === null || val === undefined) return false;
    if (typeof val === 'boolean') return val;
    const s = String(val).trim().toLowerCase();
    return s === 'yes' || s === 'y' || s === 'true' || s === '1' || s === 'checked' || s === 'x' || s === '[x]' || (s.startsWith('yes') && !s.includes('no'));
};

export const isAnswerNegative = (val) => {
    if (val === null || val === undefined) return false;
    if (typeof val === 'boolean') return !val;
    const s = String(val).trim().toLowerCase();
    return s === 'no' || s === 'n' || s === 'false' || s === '0' || s === 'none' || (s.startsWith('no') && !s.includes('yes'));
};

export const MANUFACTURED_HOME_CONDITIONAL_CONFIGS = [
    {
        id: 'permanent_foundation',
        triggerType: 'no',
        triggerLabel: 'No',
        nonTriggerLabel: 'Yes',
        questionLabel: 'Is the manufactured home attached to a permanent foundation system?',
        commentLabel: 'If No, describe the foundation system and the manner of attachment',
        questionKeys: [
            'Is the manufactured home attached to a permanent foundation system? Yes No If No, describe the foundation sytem and the manner of attachment.',
            'Is the manufactured home attached to a permanent foundation system? Yes No If No, describe the foundation system and the manner of attachment.',
            'Is the manufactured home attached to a permanent foundation system? Yes No If No, describe the foundation sytem and the manner of attachment',
            'Is the manufactured home attached to a permanent foundation system? Yes No If No, describe the foundation system and the manner of attachment',
            'Is the manufactured home attached to a permanent foundation system?',
            'Permanent Foundation',
            'Attached to Permanent Foundation'
        ],
        commentKeys: [
            'If No, describe the foundation system and the manner of attachment.',
            'If No, describe the foundation system and the manner of attachment',
            'If No, describe the foundation sytem and the manner of attachment.',
            'If No, describe the foundation sytem and the manner of attachment',
            'If No, describe the foundation system and the manner of attachment:',
            'If No, describe the foundation sytem and the manner of attachment:',
            'Foundation Attachment Description',
            'describe the foundation system and the manner of attachment',
            'describe the foundation sytem and the manner of attachment'
        ]
    },
    {
        id: 'towing_hitch_removed',
        triggerType: 'no',
        triggerLabel: 'No',
        nonTriggerLabel: 'Yes',
        questionLabel: 'Have the towing hitch, wheels, and axles been removed?',
        commentLabel: 'If No, explain (towing hitch, wheels, and axles)',
        questionKeys: [
            'Have the towing hitch, wheels, and axles been removed? Yes No If No, explain',
            'Have the towing hitch, wheels, and axles been removed? Yes No If No, explain.',
            'Have the towing hitch, wheels, and axles been removed?',
            'Wheels/Axles Removed',
            'Towing Hitch/Wheels/Axles Removed'
        ],
        commentKeys: [
            'Have the towing hitch, wheels, and axles been removed? explain',
            'Have the towing hitch, wheels, and axles been removed? If No, explain',
            'Have the towing hitch, wheels, and axles been removed? explain:',
            'Wheels/Axles Removed Comment',
            'Towing Hitch Removed Comment'
        ]
    },
    {
        id: 'connected_to_utilities',
        triggerType: 'no',
        triggerLabel: 'No',
        nonTriggerLabel: 'Yes',
        questionLabel: 'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities?',
        commentLabel: 'If No, explain (septic tank, sewage system, and other utilities)',
        questionKeys: [
            'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities? Yes No If No, explain',
            'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities? Yes No If No, explain.',
            'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities?',
            'Connected to Utilities'
        ],
        commentKeys: [
            'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities? explain',
            'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities? If No, explain',
            'Is the manufactured home permanently connected to a septic tank or sewage system and other utilities? explain:',
            'Connected to Utilities Comment'
        ]
    },
    {
        id: 'market_acceptability',
        triggerType: 'no',
        triggerLabel: 'No',
        nonTriggerLabel: 'Yes',
        questionLabel: 'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market?',
        commentLabel: 'If No, explain (sufficient gross living area and room dimensions)',
        questionKeys: [
            'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market? Yes No If No, explain',
            'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market? Yes No If No, explain.',
            'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market?',
            'Market Acceptability'
        ],
        commentKeys: [
            'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market? explain',
            'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market? If No, explain',
            'Does the dwelling have sufficient gross living area and room dimensions to be acceptable to the market? explain:',
            'Market Acceptability Comment'
        ]
    },
    {
        id: 'hud_zones_meet',
        triggerType: 'no',
        triggerLabel: 'No',
        nonTriggerLabel: 'Yes',
        questionLabel: 'Do the Wind, Roof Load, and Thermal Zones meet the minimum HUD requirements for the location of the subject property?',
        commentLabel: 'If No, explain (minimum HUD requirements)',
        questionKeys: [
            'Do the Wind, Roof Load, and Thermal Zones meet the minimum HUD requirements for the location of the subject property? Yes No If No, explain',
            'Do the Wind, Roof Load, and Thermal Zones meet the minimum HUD requirements for the location of the subject property? Yes No If No, explain.',
            'Do the Wind, Roof Load, and Thermal Zones meet the minimum HUD requirements for the location of the subject property?',
            'Wind/Roof/Thermal Zones Meet HUD Requirements'
        ],
        commentKeys: [
            'Wind, Roof Load, and Thermal Zones Explanation',
            'Meets HUD Requirements For Location Description',
            'Do the Wind, Roof Load, and Thermal Zones meet the minimum HUD requirements for the location of the subject property? explain'
        ]
    }
];

export const findManufacturedHomeConditionalConfig = (field) => {
    if (!field) return null;
    const clean = String(field).trim().toLowerCase().replace(/[\s\r\n\t]+/g, ' ');

    for (const cfg of MANUFACTURED_HOME_CONDITIONAL_CONFIGS) {
        const matchesComment = cfg.commentKeys.some(k => clean === k.trim().toLowerCase().replace(/[\s\r\n\t]+/g, ' '));
        if (matchesComment) {
            return { config: cfg, isComment: true, isQuestion: false };
        }
        const matchesQuestion = cfg.questionKeys.some(k => clean === k.trim().toLowerCase().replace(/[\s\r\n\t]+/g, ' '));
        if (matchesQuestion) {
            return { config: cfg, isComment: false, isQuestion: true };
        }
    }

    // Flexible fallback
    for (const cfg of MANUFACTURED_HOME_CONDITIONAL_CONFIGS) {
        if (cfg.id === 'permanent_foundation') {
            if (clean.includes('foundation') && (clean.includes('describe') || clean.includes('attachment') || clean.includes('sytem') || clean.includes('system'))) {
                return { config: cfg, isComment: true, isQuestion: false };
            }
            if (clean.includes('foundation') && clean.includes('permanent')) {
                return { config: cfg, isComment: false, isQuestion: true };
            }
        } else if (cfg.id === 'towing_hitch_removed') {
            if ((clean.includes('hitch') || clean.includes('wheels') || clean.includes('axles')) && (clean.includes('explain') || clean.includes('comment'))) {
                return { config: cfg, isComment: true, isQuestion: false };
            }
            if ((clean.includes('hitch') || clean.includes('wheels') || clean.includes('axles')) && clean.includes('removed')) {
                return { config: cfg, isComment: false, isQuestion: true };
            }
        } else if (cfg.id === 'connected_to_utilities') {
            if ((clean.includes('septic') || clean.includes('sewage') || clean.includes('utilities')) && (clean.includes('explain') || clean.includes('comment'))) {
                return { config: cfg, isComment: true, isQuestion: false };
            }
            if ((clean.includes('septic') || clean.includes('sewage') || clean.includes('utilities')) && clean.includes('connected')) {
                return { config: cfg, isComment: false, isQuestion: true };
            }
        } else if (cfg.id === 'market_acceptability') {
            if ((clean.includes('gross living') || clean.includes('room dimensions') || clean.includes('acceptable to the market')) && (clean.includes('explain') || clean.includes('comment'))) {
                return { config: cfg, isComment: true, isQuestion: false };
            }
            if (clean.includes('gross living') || clean.includes('room dimensions') || clean.includes('acceptable to the market')) {
                return { config: cfg, isComment: false, isQuestion: true };
            }
        } else if (cfg.id === 'hud_zones_meet') {
            if ((clean.includes('wind') || clean.includes('roof load') || clean.includes('thermal zones')) && (clean.includes('explain') || clean.includes('comment') || clean.includes('description'))) {
                return { config: cfg, isComment: true, isQuestion: false };
            }
            if (clean.includes('wind') && clean.includes('roof load') && clean.includes('hud')) {
                return { config: cfg, isComment: false, isQuestion: true };
            }
        }
    }
    return null;
};

export const getManufacturedHomeValue = (allData, keys) => {
    if (!allData || typeof allData !== 'object') return '';
    const keyList = Array.isArray(keys) ? keys : [keys];
    for (const k of keyList) {
        const candidates = [
            allData?.[k],
            allData?.IMPROVEMENTS?.[k],
            allData?.Improvements?.[k],
            allData?.['Manufactured Home']?.[k],
            allData?.MANUFACTURED_HOME?.[k],
            allData?.clean_data?.Improvements?.[k],
            allData?.clean_data?.IMPROVEMENTS?.[k],
            allData?.clean_data?.['Manufactured Home']?.[k],
            allData?.clean_data?.[k]
        ];
        for (const val of candidates) {
            if (val !== undefined && val !== null && val !== '') {
                const extracted = typeof val === 'object' && val !== null ? (val.value ?? val.choice ?? '') : val;
                if (extracted !== undefined && extracted !== null && String(extracted).trim() !== '') {
                    return String(extracted).trim();
                }
            }
        }
    }
    return '';
};

export const checkManufacturedHomeConditionalField = (field, text, arg3, arg4, arg5) => {
    let allData = null;
    let textVal = text;

    if (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) {
        allData = arg3;
    } else if (text && typeof text === 'object' && !Array.isArray(text)) {
        allData = text;
        textVal = null;
    } else {
        allData = arg3 || {};
    }

    const match = findManufacturedHomeConditionalConfig(field);
    if (!match) return null;

    const { config, isComment, isQuestion } = match;

    let currentVal = textVal !== undefined && textVal !== null
        ? (typeof textVal === 'object' ? (textVal.value ?? textVal.choice ?? '') : String(textVal)).trim()
        : '';

    if (!currentVal && allData) {
        currentVal = getManufacturedHomeValue(allData, isComment ? config.commentKeys : config.questionKeys);
    }

    if (isComment) {
        const questionVal = getManufacturedHomeValue(allData, config.questionKeys);
        const isTrigger = config.triggerType === 'no' ? isAnswerNegative(questionVal) : isAnswerAffirmative(questionVal);
        const isNonTrigger = config.triggerType === 'no' ? isAnswerAffirmative(questionVal) : isAnswerNegative(questionVal);

        if (isTrigger) {
            if (!currentVal) {
                return {
                    isError: true,
                    skipBlankFilter: true,
                    section: 'Improvements',
                    field: field,
                    message: `'${field}' is required when '${config.questionLabel}' is answered '${config.triggerLabel}'.`
                };
            }
            return {
                isMatch: true,
                skipBlankFilter: true,
                section: 'Improvements',
                field: field,
                message: `Valid: Explanation is provided for '${config.questionLabel}'.`
            };
        }

        if (isNonTrigger) {
            if (!currentVal) {
                return null;
            }
            return {
                isMatch: true,
                skipBlankFilter: true,
                section: 'Improvements',
                field: field,
                message: `Valid: Value is present.`
            };
        }

        // If question is not answered in data
        if (!currentVal) {
            return {
                isError: true,
                skipBlankFilter: true,
                section: 'Improvements',
                field: field,
                message: `'${config.questionLabel}' must be answered (Yes or No).`
            };
        }
        return {
            isMatch: true,
            skipBlankFilter: true,
            section: 'Improvements',
            field: field,
            message: `Valid: Value is present.`
        };
    }

    if (isQuestion) {
        if (!currentVal) {
            return {
                isError: true,
                skipBlankFilter: true,
                section: 'Improvements',
                field: field,
                message: `'${field}' must not be blank.`
            };
        }

        const isAffirmative = isAnswerAffirmative(currentVal);
        const isNegative = isAnswerNegative(currentVal);
        const isTrigger = config.triggerType === 'no' ? isNegative : isAffirmative;

        if (!isTrigger) {
            return {
                isMatch: true,
                skipBlankFilter: true,
                section: 'Improvements',
                field: field,
                message: `Valid: '${config.questionLabel}' is answered '${config.nonTriggerLabel}'.`
            };
        }

        // Trigger condition ("No")
        const commentVal = getManufacturedHomeValue(allData, config.commentKeys);
        const hasInlineComment = currentVal.replace(/^(no|yes|n|y)\b/i, '').replace(/^[\s;:,\-./]+/, '').trim().length > 0;

        if (!commentVal && !hasInlineComment) {
            return {
                isError: true,
                skipBlankFilter: true,
                section: 'Improvements',
                field: field,
                message: `'${config.commentLabel}' is required when '${field}' is answered '${config.triggerLabel}'.`
            };
        }

        return {
            isMatch: true,
            skipBlankFilter: true,
            section: 'Improvements',
            field: field,
            message: `Valid: '${field}' is answered '${config.triggerLabel}' and explanation is provided.`
        };
    }

    return null;
};

export {
    checkPredominantPriceVsIndicatedValue,
    getPredominantPriceValue,
    getIndicatedSalesComparisonValue,
    getImprovementsComments
} from './neighborhoodValidation.js';
