const normalizeForCompare = (val) =>
    String(val || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

export const parseAdjustmentValue = (adjStr) => {
    if (adjStr === null || adjStr === undefined) return 0;
    const str = String(adjStr).trim();
    if (!str) return 0;

    // Check if explicitly negative via minus sign (-) or parentheses like (5000)
    const isNegative = str.includes('-') || /^\s*\(\s*\d+/.test(str);

    // Extract numeric value
    const digits = str.replace(/[^0-9.]/g, '');
    const num = parseFloat(digits);
    if (isNaN(num)) return 0;

    // If sign is not present or explicit +, treat as positive. If -, treat as negative.
    return isNegative ? -num : num;
};

const getSubjectGridData = (allData) => {
    if (!allData || typeof allData !== 'object') return {};
    return (
        allData.SALES_GRID?.Subject ||
        allData['Sales Grid']?.Subject ||
        allData.SALES_GRID?.SUBJECT ||
        allData['Sales Grid']?.SUBJECT ||
        allData.Subject ||
        allData.SUBJECT ||
        {}
    );
};

const getComparableGridData = (allData, saleName) => {
    if (!allData || !saleName || typeof allData !== 'object') return {};
    if (allData[saleName] && typeof allData[saleName] === 'object') return allData[saleName];
    if (allData.SALES_GRID?.[saleName] && typeof allData.SALES_GRID[saleName] === 'object') return allData.SALES_GRID[saleName];
    if (allData['Sales Grid']?.[saleName] && typeof allData['Sales Grid'][saleName] === 'object') return allData['Sales Grid'][saleName];
    if (allData.sales_grid?.[saleName] && typeof allData.sales_grid[saleName] === 'object') return allData.sales_grid[saleName];

    const str = String(saleName);
    const noSpace = str.replace('# ', '#');
    const withSpace = str.replace('#', '# ');
    const numMatch = str.match(/\d+/);
    const num = numMatch ? numMatch[0] : null;

    const candidates = [
        noSpace,
        withSpace,
        num ? `Comparable ${num}` : null,
        num ? `Comparable #${num}` : null,
        num ? `Comparable # ${num}` : null,
        num ? `Comp ${num}` : null,
        num ? `#${num}` : null,
        num ? `# ${num}` : null
    ].filter(Boolean);

    for (const c of candidates) {
        if (allData[c] && typeof allData[c] === 'object') return allData[c];
        if (allData.SALES_GRID?.[c] && typeof allData.SALES_GRID[c] === 'object') return allData.SALES_GRID[c];
        if (allData['Sales Grid']?.[c] && typeof allData['Sales Grid'][c] === 'object') return allData['Sales Grid'][c];
        if (allData.sales_grid?.[c] && typeof allData.sales_grid[c] === 'object') return allData.sales_grid[c];
    }
    return {};
};

const normalizeCheckArgs = (field, arg2, arg3, arg4, arg5) => {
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
        allData = arg2;
        saleName = arg3;
        if (typeof arg4 === 'string') saleName = arg4;
    }
    return { allData, saleName, textVal };
};

export const checkConditionAdjustment = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let saleName = null;
    let textVal = null;

    if (arg3 && typeof arg3 === 'object' && !arg3.hasOwnProperty('prototype') && !Array.isArray(arg3)) {
        allData = arg3;
        saleName = arg5;
        textVal = arg2;
    } else {
        allData = arg2;
        saleName = arg3;
    }

    const isConditionField = field === 'Condition';
    const isAdjustmentField = field === 'Condition Adjustment';

    if ((!isConditionField && !isAdjustmentField) || !saleName || saleName === 'Subject' || !allData) return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectCondition = String(
        subjGrid['Condition'] ||
        allData['Condition'] ||
        allData.Subject?.['Condition'] ||
        ''
    ).trim().toUpperCase();

    const compIndexMatch = String(saleName).match(/\d+/);
    const compIndex = compIndexMatch ? compIndexMatch[0] : '';

    let compCondition = '';
    if (isConditionField && textVal !== null && textVal !== undefined) {
        compCondition = String(textVal).trim().toUpperCase();
    } else {
        compCondition = String(
            allData[saleName]?.['Condition'] ||
            (compIndex ? allData[`Comp ${compIndex} Condition`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} Condition`] : '') ||
            ''
        ).trim().toUpperCase();
    }

    let adjustmentStr = '';
    if (isAdjustmentField && textVal !== null && textVal !== undefined) {
        adjustmentStr = String(textVal).trim();
    } else {
        adjustmentStr = String(
            allData[saleName]?.['Condition Adjustment'] ||
            (compIndex ? allData[`Comp ${compIndex} Condition Adjustment`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} Condition Adjustment`] : '') ||
            ''
        ).trim();
    }

    if (!subjectCondition || !compCondition) return null;

    const getConditionRating = (condStr) => {
        const match = condStr.match(/C([1-5])/i);
        return match ? parseInt(match[1], 10) : NaN;
    };

    const subjectConditionNum = getConditionRating(subjectCondition);
    const compConditionNum = getConditionRating(compCondition);

    const is1025 = allData?.['Form Type'] === '1025' || allData?.['From Type'] === '1025';
    if (isNaN(subjectConditionNum) || isNaN(compConditionNum)) {
        if (is1025 || (isNaN(subjectConditionNum) && isNaN(compConditionNum))) {
            const adjustmentValue = parseAdjustmentValue(adjustmentStr);
            if (normalizeForCompare(subjectCondition) === normalizeForCompare(compCondition)) {
                if (adjustmentValue !== 0) {
                    return { isError: true, message: `Warning: Condition is the same (${subjectCondition}), so no adjustment is required.` };
                }
                return { isMatch: true };
            }
        }
        if (isNaN(subjectConditionNum)) {
            return { isError: true, message: `Subject condition must be between C1-C5. Got '${subjectCondition}'.` };
        }
        if (isNaN(compConditionNum)) {
            return { isError: true, message: `Comp condition must be between C1-C5. Got '${compCondition}'.` };
        }
    }

    const adjustmentValue = parseAdjustmentValue(adjustmentStr);

    if (subjectConditionNum === compConditionNum) {
        if (adjustmentValue !== 0) {
            return { isError: true, message: `Warning: Condition is the same (${subjectCondition}), so no adjustment is required.` };
        }
    } else if (compConditionNum < subjectConditionNum) {
        if (!adjustmentStr) {
            return { isError: true, message: `Warning: Comp condition (${compCondition}) is superior to Subject (${subjectCondition}), so a negative adjustment is required.` };
        }
        if (adjustmentValue > 0) {
            return { isError: true, message: `Warning: Comp condition (${compCondition}) is superior to Subject (${subjectCondition}), so a negative adjustment or $0 is expected.` };
        }
    } else {
        if (!adjustmentStr) {
            return { isError: true, message: `Warning: Comp condition (${compCondition}) is inferior to Subject (${subjectCondition}), so a positive adjustment is required.` };
        }
        if (adjustmentValue < 0) {
            return { isError: true, message: `Warning: Comp condition (${compCondition}) is inferior to Subject (${subjectCondition}), so a positive adjustment or $0 is expected.` };
        }
    }
    return { isMatch: true };
};

export const checkBedroomsAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isBedroomField = field === 'Bedrooms';
    const isAdjustmentField = field === 'Bedrooms Adjustment';

    if ((!isBedroomField && !isAdjustmentField) || !allData || !saleName || saleName === 'Subject') return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectBedrooms = parseInt(String(subjGrid['Bedrooms'] || allData.Subject?.['Bedrooms'] || '0').trim(), 10);
    const compBedrooms = parseInt(String(allData[saleName]?.['Bedrooms'] || '0').trim(), 10);

    const compIndexMatch = String(saleName).match(/\d+/);
    const compIndex = compIndexMatch ? compIndexMatch[0] : '';

    let adjustmentText = '';
    if (isAdjustmentField && textVal !== null && textVal !== undefined) {
        adjustmentText = String(textVal).trim();
    } else {
        const directBedAdj = allData[saleName]?.['Bedrooms Adjustment'] ??
            (compIndex ? allData[`Comp ${compIndex} Bedrooms Adjustment`] : undefined) ??
            (compIndex ? allData[`Comparable ${compIndex} Bedrooms Adjustment`] : undefined);
        if (directBedAdj !== undefined && directBedAdj !== null) {
            adjustmentText = String(directBedAdj).trim();
        } else {
            const subjectBathsStr = String(subjGrid['Baths'] || allData.Subject?.['Baths'] || '').trim();
            const compBathsStr = String(allData[saleName]?.['Baths'] || '').trim();
            if (compBedrooms !== subjectBedrooms && subjectBathsStr && compBathsStr && subjectBathsStr === compBathsStr) {
                adjustmentText = String(
                    allData[saleName]?.['Above Grade Room Count Adjustment'] ||
                    (compIndex ? allData[`Comp ${compIndex} Above Grade Room Count Adjustment`] : '') ||
                    ''
                ).trim();
            }
        }
    }
    const adjustmentValue = parseAdjustmentValue(adjustmentText);

    if (isNaN(subjectBedrooms) || isNaN(compBedrooms)) return null;

    if (subjectBedrooms === compBedrooms) {
        if (adjustmentValue !== 0 && adjustmentText !== '') {
            return { isError: true, message: `Warning: Bedroom count is the same (${subjectBedrooms}), but adjustment is not $0 or blank.` };
        }
    } else if (compBedrooms > subjectBedrooms) {
        if (adjustmentValue > 0) {
            return { isError: true, message: `Warning: Comp has more bedrooms (${compBedrooms}) than Subject (${subjectBedrooms}), so a negative adjustment is expected.` };
        }
    } else {
        if (adjustmentValue < 0) {
            return { isError: true, message: `Warning: Comp has fewer bedrooms (${compBedrooms}) than Subject (${subjectBedrooms}), so a positive adjustment is expected.` };
        }
    }
    return { isMatch: true };
};

export const checkBathsAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isBathField = field === 'Baths';
    const isAdjustmentField = field === 'Baths Adjustment';

    if ((!isBathField && !isAdjustmentField) || !saleName || saleName === 'Subject' || !allData) return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectBathsStr = String(
        subjGrid['Baths'] ||
        allData['Baths'] ||
        allData.Subject?.['Baths'] ||
        ''
    ).trim();

    const compIndexMatch = String(saleName).match(/\d+/);
    const compIndex = compIndexMatch ? compIndexMatch[0] : '';

    let compBathsStr = '';
    if (isBathField && textVal !== null && textVal !== undefined) {
        compBathsStr = String(textVal).trim();
    }
    if (!compBathsStr) {
        compBathsStr = String(
            allData[saleName]?.['Baths'] ||
            (compIndex ? allData[`Comp ${compIndex} Baths`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} Baths`] : '') ||
            ''
        ).trim();
    }

    if (!subjectBathsStr || !compBathsStr) return null;

    const parseBaths = (bathStr) => {
        const numericVal = parseFloat(bathStr.replace(/[^0-9.]/g, ''));
        return isNaN(numericVal) ? NaN : numericVal;
    };

    const subjectBaths = parseBaths(subjectBathsStr);
    const compBaths = parseBaths(compBathsStr);

    if (isNaN(subjectBaths) || isNaN(compBaths)) return null;

    let adjustmentStr = '';
    if (isAdjustmentField && textVal !== null && textVal !== undefined) {
        adjustmentStr = String(textVal).trim();
    } else {
        const directBathAdj = allData[saleName]?.['Baths Adjustment'] ??
            allData[saleName]?.['Bathrooms Adjustment'] ??
            (compIndex ? allData[`Comp ${compIndex} Baths Adjustment`] : undefined) ??
            (compIndex ? allData[`Comparable ${compIndex} Baths Adjustment`] : undefined);
        if (directBathAdj !== undefined && directBathAdj !== null) {
            adjustmentStr = String(directBathAdj).trim();
        } else {
            const subjectBedStr = String(subjGrid['Bedrooms'] || allData.Subject?.['Bedrooms'] || '').trim();
            const compBedStr = String(allData[saleName]?.['Bedrooms'] || (compIndex ? allData[`Comp ${compIndex} Bedrooms`] : '') || '').trim();
            if (compBaths !== subjectBaths && subjectBedStr && compBedStr && subjectBedStr === compBedStr) {
                adjustmentStr = String(
                    allData[saleName]?.['Above Grade Room Count Adjustment'] ||
                    (compIndex ? allData[`Comp ${compIndex} Above Grade Room Count Adjustment`] : '') ||
                    ''
                ).trim();
            }
        }
    }

    const adjustmentValue = parseAdjustmentValue(adjustmentStr);

    if (compBaths === subjectBaths) {
        if (adjustmentValue !== 0 && adjustmentStr !== '') {
            return { isError: true, message: `Warning: Bath count is the same (${subjectBaths}), so no adjustment is required.` };
        }
    } else if (compBaths > subjectBaths) {
        if (!adjustmentStr) {
            return { isError: true, message: `Warning: Comp has more baths (${compBaths}) than Subject (${subjectBaths}), so a negative adjustment is required.` };
        }
        if (adjustmentValue > 0) {
            return { isError: true, message: `Warning: Comp has more baths (${compBaths}) than Subject (${subjectBaths}), so a negative adjustment or $0 is expected.` };
        }
    } else {
        if (!adjustmentStr) {
            return { isError: true, message: `Warning: Comp has fewer baths (${compBaths}) than Subject (${subjectBaths}), so a positive adjustment is required.` };
        }
        if (adjustmentValue < 0) {
            return { isError: true, message: `Warning: Comp has fewer baths (${compBaths}) than Subject (${subjectBaths}), so a positive adjustment or $0 is expected.` };
        }
    }
    return { isMatch: true };
};

export const checkQualityOfConstructionAdjustment = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let saleName = null;
    let textVal = null;

    if (arg3 && typeof arg3 === 'object' && !arg3.hasOwnProperty('prototype') && !Array.isArray(arg3)) {
        allData = arg3;
        saleName = arg5;
        textVal = arg2;
    } else {
        allData = arg2;
        saleName = arg3;
    }

    const isQualityField = field === 'Quality of Construction';
    const isAdjustmentField = field === 'Quality of Construction Adjustment';

    if ((!isQualityField && !isAdjustmentField) || !saleName || saleName === 'Subject' || !allData) return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectQoCStr = String(
        subjGrid['Quality of Construction'] ||
        allData['Quality of Construction'] ||
        allData.Subject?.['Quality of Construction'] ||
        ''
    ).trim().toUpperCase();

    const compIndexMatch = String(saleName).match(/\d+/);
    const compIndex = compIndexMatch ? compIndexMatch[0] : '';

    let compQoCStr = '';
    if (isQualityField && textVal !== null && textVal !== undefined) {
        compQoCStr = String(textVal).trim().toUpperCase();
    } else {
        compQoCStr = String(
            allData[saleName]?.['Quality of Construction'] ||
            (compIndex ? allData[`Comp ${compIndex} Quality of Construction`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} Quality of Construction`] : '') ||
            ''
        ).trim().toUpperCase();
    }

    let adjustmentStr = '';
    if (isAdjustmentField && textVal !== null && textVal !== undefined) {
        adjustmentStr = String(textVal).trim();
    } else {
        adjustmentStr = String(
            allData[saleName]?.['Quality of Construction Adjustment'] ||
            (compIndex ? allData[`Comp ${compIndex} Quality of Construction Adjustment`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} Quality of Construction Adjustment`] : '') ||
            ''
        ).trim();
    }

    if (!subjectQoCStr || !compQoCStr) return null;

    const getQualityRating = (qocStr) => {
        const match = qocStr.match(/Q([1-5])/i);
        return match ? parseInt(match[1], 10) : NaN;
    };

    const subjectQualityNum = getQualityRating(subjectQoCStr);
    const compQualityNum = getQualityRating(compQoCStr);

    const is1025 = allData?.['Form Type'] === '1025' || allData?.['From Type'] === '1025';
    if (isNaN(subjectQualityNum) || isNaN(compQualityNum)) {
        if (is1025 || (isNaN(subjectQualityNum) && isNaN(compQualityNum))) {
            const adjustmentValue = parseAdjustmentValue(adjustmentStr);
            if (normalizeForCompare(subjectQoCStr) === normalizeForCompare(compQoCStr)) {
                if (adjustmentValue !== 0) {
                    return { isError: true, message: `Warning: Quality of Construction is the same (${subjectQoCStr}), so no adjustment is required.` };
                }
                return { isMatch: true };
            }
        }
        if (isNaN(subjectQualityNum)) {
            return { isError: true, message: `Subject Quality of Construction must be between Q1-Q5. Got '${subjectQoCStr}'.` };
        }
        if (isNaN(compQualityNum)) {
            return { isError: true, message: `Comp Quality of Construction must be between Q1-Q5. Got '${compQoCStr}'.` };
        }
    }

    const adjustmentValue = parseAdjustmentValue(adjustmentStr);

    if (subjectQualityNum === compQualityNum) {
        if (adjustmentValue !== 0) {
            return { isError: true, message: `Warning: Quality of Construction is the same (${subjectQoCStr}), so no adjustment is required.` };
        }
    } else if (compQualityNum < subjectQualityNum) {
        if (!adjustmentStr) {
            return { isError: true, message: `Warning: Comp Quality of Construction (${compQoCStr}) is superior to Subject (${subjectQoCStr}), so a negative adjustment is required.` };
        }
        if (adjustmentValue > 0) {
            return { isError: true, message: `Warning: Comp Quality of Construction (${compQoCStr}) is superior to Subject (${subjectQoCStr}), so a negative adjustment or $0 is expected.` };
        }
    } else {
        if (!adjustmentStr) {
            return { isError: true, message: `Warning: Comp Quality of Construction (${compQoCStr}) is inferior to Subject (${subjectQoCStr}), so a positive adjustment is required.` };
        }
        if (adjustmentValue < 0) {
            return { isError: true, message: `Warning: Comp Quality of Construction (${compQoCStr}) is inferior to Subject (${subjectQoCStr}), so a positive adjustment or $0 is expected.` };
        }
    }
    return { isMatch: true };
};

export const evaluateProximityGuideline = ({
    proximityText,
    allData,
    compObj = {},
    saleName = '',
    currentComment = '',
    isCommentField = false,
    extraNarratives = [],
    compPrefixes = ['comp', 'comparable', 'comparable sale'],
}) => {
    const match = String(proximityText || '').match(/\d*\.?\d+/);
    const proximityValue = match ? parseFloat(match[0]) : NaN;
    if (isNaN(proximityValue)) {
        if (isCommentField && currentComment) {
            return { isMatch: true, message: 'Proximity comment is present.' };
        }
        return null;
    }

    const rawLocation = String(
        allData?.NEIGHBORHOOD?.Location ||
        allData?.Neighborhood?.Location ||
        allData?.neighborhood?.location ||
        allData?.Location ||
        allData?.location ||
        allData?.NEIGHBORHOOD?.['Location'] ||
        ''
    ).toLowerCase().trim();

    let threshold = 1.0;
    let displayLocation = 'Suburban';

    if (rawLocation.includes('suburban')) {
        threshold = 1.0;
        displayLocation = 'Suburban';
    } else if (rawLocation.includes('urban')) {
        threshold = 1.0;
        displayLocation = 'Urban';
    } else if (rawLocation.includes('rural')) {
        threshold = 5.0;
        displayLocation = 'Rural';
    }

    const article = displayLocation === 'Urban' ? 'an' : 'a';
    const mileWord = threshold === 1.0 ? '1.0 mile' : `${threshold}.0 miles`;

    const commentaryFromNarrative = [
        allData?.['Summary of Sales Comparison Approach Commentary'],
        allData?.['Summary of Sales Comparison Approach'],
        allData?.['Sales Comparison Commentary'],
        allData?.Subject?.['Summary of Sales Comparison Approach'],
        allData?.SALES_GRID?.Subject?.['Summary of Sales Comparison Approach'],
        ...extraNarratives,
    ]
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
        .map((v) => String(v).trim())
        .join('\n');

    const compNumMatch = String(saleName).match(/\d+/);
    const compNum = compNumMatch ? compNumMatch[0] : '';
    let narrativeMentionsCompDistance = false;

    if (commentaryFromNarrative && compNum) {
        const normNarr = commentaryFromNarrative.toLowerCase();
        const mentionsComp = compPrefixes.some((pfx) => {
            const p = pfx.toLowerCase();
            return normNarr.includes(`${p} ${compNum}`) || normNarr.includes(`${p} #${compNum}`);
        });
        const mentionsDistance = normNarr.includes('mile') ||
            normNarr.includes('distance') ||
            normNarr.includes('proximity') ||
            normNarr.includes(String(proximityText).toLowerCase());
        if (mentionsComp && mentionsDistance) {
            narrativeMentionsCompDistance = true;
        }
    }

    // Strip out distance, units (miles, mi), direction words/abbreviations to check if real comment text exists
    const strippedComment = String(currentComment || '').toLowerCase()
        .replace(/([0-9.]+|\b(miles|mile|mi|north|south|east|west|ne|nw|se|sw|n|s|e|w|approx|approximately)\b|[^a-z0-9])/g, '')
        .trim();

    const hasSpecificCompComment = Boolean(currentComment && strippedComment.length > 0);
    const hasExplanatoryComment = Boolean(hasSpecificCompComment || narrativeMentionsCompDistance);

    if (proximityValue > threshold) {
        if (!hasExplanatoryComment) {
            if (isCommentField) {
                return {
                    isError: true,
                    skipBlankFilter: true,
                    message: `An explanatory comment is required because Proximity to Subject (${proximityText}) exceeds ${mileWord} for ${article} ${displayLocation} location.`
                };
            }
            return {
                isError: true,
                skipBlankFilter: true,
                message: `Proximity to Subject (${proximityText}) is greater than ${mileWord} for ${article} ${displayLocation} location. An explanatory comment is required.`
            };
        }
        if (isCommentField) {
            return {
                isMatch: true,
                message: `Explanatory comment provided for comp exceeding distance guideline (${proximityText} > ${mileWord}).`
            };
        }
        return {
            isMatch: true,
            message: `Proximity to Subject (${proximityText}) exceeds ${mileWord} for ${article} ${displayLocation} location, supported by explanatory comment.`
        };
    }

    if (isCommentField) {
        return currentComment
            ? {
                isMatch: true,
                message: `Proximity to Subject (${proximityText}) is within the ${threshold}.0 mile guideline for ${article} ${displayLocation} location.`
            }
            : null;
    }

    return {
        isMatch: true,
        message: `Proximity to Subject (${proximityText}) is within the ${threshold}.0 mile guideline for ${article} ${displayLocation} location.`
    };
};

export const checkProximityToSubject = (field, arg2, arg3, arg4, arg5) => {
    let { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!saleName && Array.isArray(arg4) && arg4.length > 0) saleName = arg4[0];
    if (!saleName && typeof arg4 === 'string') saleName = arg4;
    if (!saleName && typeof arg5 === 'string') saleName = arg5;

    if (!allData || !saleName || String(saleName).trim().toLowerCase() === 'subject') return null;

    const normSale = String(saleName || '').toUpperCase();
    if (normSale.startsWith('COMPARABLE NO') || (normSale.includes('RENT') && !normSale.includes('SALE')) || normSale.startsWith('RENTAL')) {
        return null;
    }

    const normField = String(field || '').trim().toLowerCase();
    const isProximityField = normField === 'proximity to subject';
    const isCommentField = normField === 'proximity to subject comment' || normField === 'proximity comment';

    if (!isProximityField && !isCommentField) return null;

    const compObj = (typeof getComparableGridData === 'function')
        ? getComparableGridData(allData, saleName)
        : (allData?.[saleName] || allData?.SALES_GRID?.[saleName] || allData?.['Sales Grid']?.[saleName] || {});

    let rawProxText = '';
    if (isProximityField) {
        if (textVal !== null && textVal !== undefined && String(textVal).trim() !== '') {
            rawProxText = String(textVal).trim();
        } else {
            rawProxText = String(compObj['Proximity to Subject'] || compObj['Proximity'] || '').trim();
        }
    } else {
        rawProxText = String(compObj['Proximity to Subject'] || compObj['Proximity'] || '').trim();
        if (!rawProxText && textVal && /\d*\.?\d+\s*(?:mi|mile|miles)/i.test(String(textVal))) {
            rawProxText = String(textVal).trim();
        }
    }

    const proximityText = String(rawProxText || '').trim();
    if (!proximityText) {
        if (isCommentField && textVal && String(textVal).trim()) {
            return { isMatch: true, message: 'Proximity comment is present.' };
        }
        return null;
    }

    const commentFromComp = String(
        compObj['Proximity to Subject comment'] ||
        compObj['Proximity to Subject Comment'] ||
        compObj['Proximity Comment'] ||
        compObj['comment'] ||
        allData?.[saleName]?.['Proximity to Subject comment'] ||
        allData?.SALES_GRID?.[saleName]?.['Proximity to Subject comment'] ||
        allData?.['Sales Grid']?.[saleName]?.['Proximity to Subject comment'] ||
        ''
    ).trim();

    const currentComment = isCommentField && textVal !== null && textVal !== undefined && String(textVal).trim() !== ''
        ? String(textVal).trim()
        : commentFromComp;

    return evaluateProximityGuideline({
        proximityText,
        allData,
        compObj,
        saleName,
        currentComment,
        isCommentField,
    });
};

export const parseAreaToSqFt = (areaStr) => {
    const str = String(areaStr || '').trim().toLowerCase();
    const value = parseFloat(str.replace(/[^0-9.-]+/g, ""));
    if (isNaN(value)) return NaN;
    if (str.includes('ac') || str.includes('acre')) {
        return value * 43560;
    }
    return value;
};

export const checkSiteAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isSiteField = field === 'Site';
    const isAdjustmentField = field === 'Site Adjustment';

    if ((!isSiteField && !isAdjustmentField) || !allData || !saleName || saleName === 'Subject') return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectSiteText = String(subjGrid['Site'] || allData.Subject?.['Site'] || '').trim();
    const compSiteText = String(allData[saleName]?.['Site'] || '').trim();
    const adjustmentText = String(allData[saleName]?.['Site Adjustment'] || '').trim();

    if (!subjectSiteText || !compSiteText) return null;

    const subjectSiteValue = parseAreaToSqFt(subjectSiteText);
    const compSiteValue = parseAreaToSqFt(compSiteText);
    const adjustmentValue = parseAdjustmentValue(adjustmentText);

    if (isNaN(subjectSiteValue) || isNaN(compSiteValue)) return null;

    if (compSiteValue > subjectSiteValue && (isNaN(adjustmentValue) || adjustmentValue > 0)) {
        return { isError: true, message: `Warning: Comp site value (${compSiteText}) is superior to Subject (${subjectSiteText}), but adjustment is not negative.` };
    }
    if (compSiteValue < subjectSiteValue && (isNaN(adjustmentValue) || adjustmentValue < 0)) {
        return { isError: true, message: `Warning: Comp site value (${compSiteText}) is inferior to Subject (${subjectSiteText}), but adjustment is not positive.` };
    }
    return { isMatch: true };
};

export const checkGrossLivingAreaAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isGlaField = field === 'Gross Living Area';
    const isAdjustmentField = field === 'Gross Living Area Adjustment';

    if ((!isGlaField && !isAdjustmentField) || !allData || !saleName || saleName === 'Subject') return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectGlaText = String(subjGrid['Gross Living Area'] || allData.Subject?.['Gross Living Area'] || '').trim();
    const compGlaText = String(allData[saleName]?.['Gross Living Area'] || '').trim();
    const adjustmentText = String(allData[saleName]?.['Gross Living Area Adjustment'] || '').trim();

    if (!subjectGlaText || !compGlaText) return null;

    const subjectGlaValue = parseAreaToSqFt(subjectGlaText);
    const compGlaValue = parseAreaToSqFt(compGlaText);

    if (isNaN(subjectGlaValue) || isNaN(compGlaValue)) return null;

    if (adjustmentText === '') {
        return { isError: true, message: `Warning: Gross Living Area Adjustment cannot be blank.` };
    }

    const adjustmentValue = parseAdjustmentValue(adjustmentText);

    if (isNaN(adjustmentValue)) {
        return { isError: true, message: `Warning: Gross Living Area Adjustment must be a valid number.` };
    }

    if (adjustmentValue === 0) {
        return { isMatch: true };
    }
    if (compGlaValue === subjectGlaValue) {
        return { isError: true, message: `Warning: Gross Living Area is the same (${subjectGlaText}), but adjustment is not $0.` };
    }

    if (compGlaValue > subjectGlaValue && adjustmentValue > 0) {
        return { isError: true, message: `Warning: Comp GLA (${compGlaText}) is superior to Subject (${subjectGlaText}), but adjustment is not negative.` };
    }
    if (compGlaValue < subjectGlaValue && adjustmentValue < 0) {
        return { isError: true, message: `Warning: Comp GLA (${compGlaText}) is inferior to Subject (${subjectGlaText}), but adjustment is not positive.` };
    }

    return { isMatch: true };
};

export const checkSubjectAddressInconsistency = (
    field,
    text,
    data,
    fieldPath
) => {
    if ((field !== 'Property Address' && field !== 'Address') || !data?.Subject) {
        return null;
    }
    if (field === 'Address' && fieldPath[0] !== 'Subject') {
        return null;
    }

    const normalize = (val) =>
        String(val || '')
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '');

    const propertyAddress = normalize(data['Property Address']);
    const subjectGridAddress = normalize(data.Subject?.Address);

    if (!propertyAddress || !subjectGridAddress) {
        return null;
    }

    if (subjectGridAddress === propertyAddress) {
        return { isMatch: true };
    }
    const fullAddress = normalize(
        `${data['Property Address']} ${data.Subject?.City} ${data.Subject?.State} ${data.Subject?.['Zip Code']}`
    );

    if (subjectGridAddress === fullAddress) {
        return { isMatch: true };
    }

    return {
        isError: true,
        message: `Subject Address mismatch.
Expected:
1) '${data['Property Address']}'
OR
2) '${data['Property Address']} ${data.Subject?.City} ${data.Subject?.State} ${data.Subject?.['Zip Code']}'
But found '${data.Subject?.Address}'.`
    };
};

export const normalizeAddressForDuplicateCheck = (val) => {
    if (!val) return '';
    let s = String(val).toLowerCase().trim();
    s = s.replace(/\bcourt\b/g, 'ct')
        .replace(/\bstreet\b/g, 'st')
        .replace(/\broad\b/g, 'rd')
        .replace(/\bavenue\b/g, 'ave')
        .replace(/\bdrive\b/g, 'dr')
        .replace(/\blane\b/g, 'ln')
        .replace(/\bboulevard\b/g, 'blvd')
        .replace(/\bcircle\b/g, 'cir')
        .replace(/\bparkway\b/g, 'pkwy')
        .replace(/\bterrace\b/g, 'ter')
        .replace(/\bplace\b/g, 'pl');
    return s.replace(/[^a-z0-9]/g, '');
};

export const getAllComparableSales = (allData) => {
    const comps = [];
    if (!allData || typeof allData !== 'object') return comps;

    const seenComps = new Set();

    const addComp = (compObj, identifier, defaultLabel) => {
        if (!compObj || typeof compObj !== 'object' || Array.isArray(compObj)) return;

        let compNum = null;
        const match = String(identifier || defaultLabel || '').match(/\d+/);
        if (match) compNum = parseInt(match[0], 10);

        const key = compNum !== null ? `comp_${compNum}` : String(identifier || defaultLabel).toLowerCase().trim();
        if (seenComps.has(key)) return;
        seenComps.add(key);

        const rawAddr = compObj['Address'] ?? compObj['Property Address'] ?? compObj['Street Address'] ?? compObj['PropertyStreetAddress'] ?? compObj['full address'] ?? compObj['Full Address'];
        const address = String(typeof rawAddr === 'object' && rawAddr !== null ? (rawAddr.value ?? '') : (rawAddr ?? '')).trim();

        const label = defaultLabel || (compNum !== null ? `COMPARABLE SALE #${compNum}` : identifier);
        comps.push({ compNum, label, address, raw: compObj });
    };

    if (Array.isArray(allData.comparableSales)) {
        allData.comparableSales.forEach(s => {
            const compObj = getComparableGridData(allData, s);
            addComp(compObj, s, s);
        });
    }

    for (let i = 1; i <= 12; i++) {
        const compObj = getComparableGridData(allData, `COMPARABLE SALE #${i}`);
        if (compObj && typeof compObj === 'object' && Object.keys(compObj).length > 0) {
            addComp(compObj, `comp_${i}`, `COMPARABLE SALE #${i}`);
        }
    }

    Object.entries(allData).forEach(([k, v]) => {
        if (!v || typeof v !== 'object' || Array.isArray(v)) return;
        if (k.toLowerCase().trim() === 'subject') return;
        const upper = k.toUpperCase();
        if (upper.startsWith('COMPARABLE NO') || (upper.includes('RENT') && !upper.includes('SALE')) || upper.startsWith('RENTAL')) return;
        const match = k.match(/^(?:comparable(?:\s*sale)?|comp)[\s#]*(\d+)$/i);
        if (match) {
            addComp(v, k, `COMPARABLE SALE #${match[1]}`);
        }
    });

    const gridContainers = [
        allData.SALES_GRID,
        allData['Sales Grid'],
        allData.SALES_COMPARISON,
        allData.clean_data?.['Sales Grid'],
        allData.clean_data?.SALES_GRID
    ];
    gridContainers.forEach(container => {
        if (container && typeof container === 'object') {
            Object.entries(container).forEach(([k, v]) => {
                if (!v || typeof v !== 'object' || Array.isArray(v)) return;
                if (k.toLowerCase().trim() === 'subject') return;
                const upper = k.toUpperCase();
                if (upper.startsWith('COMPARABLE NO') || (upper.includes('RENT') && !upper.includes('SALE')) || upper.startsWith('RENTAL')) return;
                const match = k.match(/(?:comparable(?:\s*sale)?|comp)[\s#]*(\d+)/i);
                if (match) {
                    addComp(v, k, `COMPARABLE SALE #${match[1]}`);
                }
            });
        }
    });

    return comps;
};

export const checkComparableAddressDuplicates = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let saleName = null;
    let textVal = null;
    let fieldPath = null;

    if (arg3 && typeof arg3 === 'object' && !arg3.hasOwnProperty('prototype') && !Array.isArray(arg3)) {
        allData = arg3;
        saleName = arg5;
        fieldPath = arg4;
        if (!saleName && typeof arg4 === 'string') saleName = arg4;
        if (!saleName && Array.isArray(arg4) && arg4.length > 0) saleName = arg4[0];
        textVal = arg2;
    } else {
        allData = arg2;
        saleName = arg3;
        if (typeof arg4 === 'string') saleName = arg4;
    }

    if (!saleName && Array.isArray(fieldPath)) {
        const found = fieldPath.find(p => typeof p === 'string' && (
            p.toLowerCase().includes('comp') ||
            p.toLowerCase().includes('sale') ||
            /^#?\d+$/.test(String(p).trim())
        ));
        if (found) saleName = found;
        if (!saleName && fieldPath.length >= 2 && String(fieldPath[fieldPath.length - 1]).toLowerCase() === 'address') {
            saleName = fieldPath[fieldPath.length - 2];
        }
    }

    const normField = String(field || '').trim().toLowerCase();
    if (normField !== 'address' && normField !== 'property address' && normField !== 'comparable property address') {
        return null;
    }

    if (!saleName || String(saleName).trim().toLowerCase() === 'subject' ||
        (Array.isArray(fieldPath) && String(fieldPath[0] || '').trim().toLowerCase() === 'subject')) {
        return null;
    }

    const normSale = String(saleName || '').toUpperCase();
    if (normSale.startsWith('COMPARABLE NO') || (normSale.includes('RENT') && !normSale.includes('SALE')) || normSale.startsWith('RENTAL')) {
        return null;
    }

    let currentAddressStr = '';
    if (textVal !== null && textVal !== undefined) {
        currentAddressStr = String(typeof textVal === 'object' ? (textVal.value ?? '') : textVal).trim();
    } else if (allData) {
        const compObj = (typeof getComparableGridData === 'function')
            ? getComparableGridData(allData, saleName)
            : (allData?.[saleName] || allData?.SALES_GRID?.[saleName] || allData?.['Sales Grid']?.[saleName] || {});
        const raw = compObj['Address'] ?? compObj['Property Address'] ?? compObj['Street Address'] ?? compObj['PropertyStreetAddress'] ?? compObj['full address'] ?? compObj['Full Address'];
        currentAddressStr = String(typeof raw === 'object' && raw !== null ? (raw.value ?? '') : (raw ?? '')).trim();
    }

    if (!currentAddressStr || currentAddressStr === '-' || currentAddressStr.toLowerCase() === 'n/a') {
        return null;
    }

    const normCurrent = normalizeAddressForDuplicateCheck(currentAddressStr);
    if (!normCurrent) return null;

    const currentNumMatch = String(saleName).match(/\d+/);
    const currentCompNum = currentNumMatch ? parseInt(currentNumMatch[0], 10) : null;

    const allComps = getAllComparableSales(allData);
    const matchingComps = [];

    for (const otherComp of allComps) {
        if (currentCompNum !== null && otherComp.compNum === currentCompNum) continue;
        if (otherComp.label && String(otherComp.label).toLowerCase() === String(saleName).toLowerCase()) continue;

        const otherAddr = otherComp.address;
        if (!otherAddr || otherAddr === '-' || otherAddr.toLowerCase() === 'n/a') continue;

        const normOther = normalizeAddressForDuplicateCheck(otherAddr);
        if (normOther && normOther === normCurrent) {
            matchingComps.push(otherComp);
        }
    }

    if (matchingComps.length > 0) {
        const matchesDesc = matchingComps.map(c => `${c.label} ('${c.address}')`).join(', ');
        return {
            isError: true,
            message: `Comparable address cannot match another comparable. Matches ${matchesDesc}.`
        };
    }

    return {
        isMatch: true,
        message: 'Valid: Comparable address is unique across comparables.'
    };
};

export const checkDesignStyleAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isDesignField = field === 'Design (Style)';
    const isAdjustmentField = field === 'Design (Style) Adjustment';

    if ((!isDesignField && !isAdjustmentField) || !allData || !saleName || saleName === 'Subject') return null;

    // const subjGrid = getSubjectGridData(allData);
    // const subjectDesign = String(subjGrid['Design (Style)'] || allData.Subject?.['Design (Style)'] || '').trim();
    // const compDesign = String(allData[saleName]?.['Design (Style)'] || '').trim();
    // const adjustmentText = String(allData[saleName]?.['Design (Style) Adjustment'] || '').trim();

    // if (subjectDesign && compDesign) {
    //     const designsAreDifferent = normalizeForCompare(subjectDesign) !== normalizeForCompare(compDesign);
    //     const adjustmentIsPresent = adjustmentText !== '';

    //     // if (designsAreDifferent && !adjustmentIsPresent) {
    //     //     return { isError: true, message: `Design/Style mismatch (Subject: '${subjectDesign}', Comp: '${compDesign}'). An adjustment is required, even if $0.` };
    //     // }
    // }
    return { isMatch: true };
};

export const checkLocationConsistency = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let saleName = null;

    if (arg3 && typeof arg3 === 'object' && !arg3.hasOwnProperty('prototype') && !Array.isArray(arg3)) {
        allData = arg3;
        saleName = arg5;
    } else {
        allData = arg2;
        saleName = arg3;
    }

    const isLocationField = field === 'Location';
    const isAdjustmentField = field === 'Location Adjustment';

    if ((!isLocationField && !isAdjustmentField) || !allData || !saleName || saleName === 'Subject') {
        return null;
    }

    const subjGrid = getSubjectGridData(allData);
    const subjectLocation = String(subjGrid['Location'] || allData.Subject?.['Location'] || '').trim();
    const compLocation = String(allData[saleName]?.['Location'] || '').trim();
    const adjustmentText = String(allData[saleName]?.['Location Adjustment'] || '').trim();

    if (!subjectLocation || !compLocation) {
        return null;
    }

    if (normalizeForCompare(subjectLocation) === normalizeForCompare(compLocation)) {
        if (adjustmentText && adjustmentText !== '0' && adjustmentText !== '$0') {
            return { isError: true, message: `Warning: Location is the same (${subjectLocation}), but adjustment is not $0.` };
        }
    } else {
        if (!adjustmentText) {
            return { isError: true, message: `Warning: Location differs (Subject: '${subjectLocation}', Comp: '${compLocation}'), but no adjustment is entered. An adjustment is required (even if $0).` };
        }
    }
    return { isMatch: true };
};

export const checkFunctionalUtilityAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isFunctionalUtilityField = field === 'Functional Utility';
    const isAdjustmentField = field === 'Functional Utility Adjustment';

    if ((!isFunctionalUtilityField && !isAdjustmentField) || !allData || !saleName || saleName === 'Subject') return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectFunctionalUtility = String(subjGrid['Functional Utility'] || allData.Subject?.['Functional Utility'] || '').trim();
    const compFunctionalUtility = String(allData[saleName]?.['Functional Utility'] || '').trim();
    const adjustmentText = String(allData[saleName]?.['Functional Utility Adjustment'] || '').trim();

    if (!subjectFunctionalUtility || !compFunctionalUtility) return null;

    if (normalizeForCompare(subjectFunctionalUtility) === normalizeForCompare(compFunctionalUtility)) {
        if (adjustmentText && adjustmentText !== '0' && adjustmentText !== '$0') {
            return { isError: true, message: `Warning: Functional Utility is the same (${subjectFunctionalUtility}), but adjustment is not $0.` };
        }
    } else {
        if (!adjustmentText) {
            return { isError: true, message: `Warning: Functional Utility differs (Subject: '${subjectFunctionalUtility}', Comp: '${compFunctionalUtility}'), but no adjustment is made.` };
        }
    }
    return { isMatch: true };
};

export const checkEnergyEfficientItemsAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isItemField = field === 'Energy Efficient Items';
    const isAdjustmentField = field === 'Energy Efficient Items Adjustment';

    if ((!isItemField && !isAdjustmentField) || !allData || !saleName || saleName === 'Subject') return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectItems = String(subjGrid['Energy Efficient Items'] || allData.Subject?.['Energy Efficient Items'] || '').trim();
    const compItems = String(allData[saleName]?.['Energy Efficient Items'] || '').trim();
    const adjustmentText = String(allData[saleName]?.['Energy Efficient Items Adjustment'] || '').trim();

    if (!subjectItems && !compItems) return null;

    if (normalizeForCompare(subjectItems) === normalizeForCompare(compItems)) {
        if (adjustmentText && adjustmentText !== '0' && adjustmentText !== '$0') {
            return { isError: true, message: `Warning: Energy Efficient Items are the same, but adjustment is not $0.` };
        }
    } else {
        if (!adjustmentText) {
            return { isError: true, message: `Warning: Energy Efficient Items differ (Subject: '${subjectItems}', Comp: '${compItems}'), but no adjustment is made.` };
        }
    }
    return { isMatch: true };
};

export const checkPorchPatioDeckAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isItemField = field === 'Porch/Patio/Deck';
    const isAdjustmentField = field === 'Porch/Patio/Deck Adjustment';

    if ((!isItemField && !isAdjustmentField) || !allData || !saleName || saleName === 'Subject') return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectItems = String(subjGrid['Porch/Patio/Deck'] || allData.Subject?.['Porch/Patio/Deck'] || '').trim();
    const compItems = String(allData[saleName]?.['Porch/Patio/Deck'] || '').trim();
    const adjustmentText = String(allData[saleName]?.['Porch/Patio/Deck Adjustment'] || '').trim();

    if (!subjectItems && !compItems && !adjustmentText) return null;

    if (normalizeForCompare(subjectItems) === normalizeForCompare(compItems)) {
        if (adjustmentText && adjustmentText !== '0' && adjustmentText !== '$0') {
            return { isError: true, message: `Warning: Porch/Patio/Deck are the same, but adjustment is not $0.` };
        }
    } else {
        if (!adjustmentText) {
            return { isError: true, message: `Warning: Porch/Patio/Deck differ (Subject: '${subjectItems}', Comp: '${compItems}'), but no adjustment is made.` };
        }
    }
    return { isMatch: true };
};

export const checkHeatingCoolingAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isHeatingCoolingField = field === 'Heating/Cooling' || field === 'Heating/Cooling Adjustment';
    if (!isHeatingCoolingField || !allData || !saleName || saleName === 'Subject') return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectHeatingCooling = String(subjGrid['Heating/Cooling'] || allData.Subject?.['Heating/Cooling'] || '').trim();
    const compHeatingCooling = String(allData[saleName]?.['Heating/Cooling'] || '').trim();
    const adjustmentText = String(allData[saleName]?.['Heating/Cooling Adjustment'] || '').trim();

    if (!subjectHeatingCooling || !compHeatingCooling) return null;

    if (normalizeForCompare(subjectHeatingCooling) === normalizeForCompare(compHeatingCooling)) {
        if (adjustmentText && adjustmentText !== '0' && adjustmentText !== '$0') {
            return { isError: true, message: `Heating/Cooling is the same (${compHeatingCooling}), but an adjustment of '${adjustmentText}' is present.` };
        }
    } else {
        if (!adjustmentText) {
            return { isError: true, message: `Heating/Cooling mismatch (Subject: '${subjectHeatingCooling}', Comp: '${compHeatingCooling}'). An adjustment is required.` };
        }
    }
    return { isMatch: true };
};


export const parseBasementGridString = (str) => {
    if (!str || typeof str !== 'string') {
        return {
            raw: str || '',
            totalArea: 0,
            finishedArea: 0,
            exit: '',
            rooms: { rr: 0, br: 0, ba: 0, o: 0, total: 0 },
            hasBasement: false,
            hasFinish: false,
            hasRoomCount: false
        };
    }

    const cleanStr = str.trim().toLowerCase().replace(/,/g, '');

    if (cleanStr === 'none' || cleanStr === '0' || cleanStr === 'n/a' || cleanStr === 'slab' || cleanStr === 'crawl') {
        return {
            raw: str,
            totalArea: 0,
            finishedArea: 0,
            exit: 'none',
            rooms: { rr: 0, br: 0, ba: 0, o: 0, total: 0 },
            hasBasement: false,
            hasFinish: false,
            hasRoomCount: false
        };
    }

    let totalArea = 0;
    let finishedArea = 0;
    let exit = '';
    let hasBasement = false;
    let hasFinish = false;

    // Pattern: {total}sf{finish}sf{exit} e.g. 1349sf1012sfwo or 1,349 sf / 1,012 sf wo
    const sfMatch = cleanStr.match(/(\d+)\s*s[fq]\.?\s*(?:\/\s*)?(\d+)\s*s[fq]\.?\s*([a-z0-9]*)/i);
    if (sfMatch) {
        totalArea = parseInt(sfMatch[1], 10);
        finishedArea = parseInt(sfMatch[2], 10);
        exit = (sfMatch[3] || '').trim();
        hasBasement = totalArea > 0;
        hasFinish = finishedArea > 0;
    } else {
        const singleSf = cleanStr.match(/(\d+)\s*s[fq]\.?/i);
        if (singleSf) {
            totalArea = parseInt(singleSf[1], 10);
            hasBasement = totalArea > 0;
        }
    }

    let rr = 0;
    let br = 0;
    let ba = 0;
    let o = 0;
    let hasRoomCount = false;

    const rrMatch = cleanStr.match(/(\d+)\s*(?:rr|rec\s*rms?)/);
    if (rrMatch) {
        rr = parseInt(rrMatch[1], 10);
        hasRoomCount = true;
    }

    const brMatch = cleanStr.match(/(\d+)\s*(?:br|bdrms?)/);
    if (brMatch) {
        br = parseInt(brMatch[1], 10);
        hasRoomCount = true;
    }

    const baMatch = cleanStr.match(/(\d+(?:\.\d+)?)\s*ba/);
    if (baMatch) {
        ba = parseFloat(baMatch[1]);
        hasRoomCount = true;
    }

    const oMatch = cleanStr.match(/(\d+)\s*(?:o(?![a-z])|other)/);
    if (oMatch) {
        o = parseInt(oMatch[1], 10);
        hasRoomCount = true;
    }

    const totalRooms = rr + br + (ba > 0 ? 1 : 0) + o;

    return {
        raw: str,
        totalArea,
        finishedArea,
        exit,
        rooms: { rr, br, ba, o, total: totalRooms },
        hasBasement,
        hasFinish,
        hasRoomCount
    };
};

export const getSubjectBasementArea = (allData, textVal) => {
    if (textVal !== null && textVal !== undefined && String(textVal).trim() !== '') {
        const parsed = parseBasementGridString(String(textVal));
        if (parsed.hasBasement) return parsed.totalArea;
        const num = parseFloat(String(textVal).replace(/[^0-9.]/g, ''));
        if (!isNaN(num) && num > 0) return num;
    }
    if (!allData || typeof allData !== 'object') return null;

    const subjGrid = (typeof getSubjectGridData === 'function') ? getSubjectGridData(allData) : (allData.Subject || {});
    const candidates = [
        subjGrid['Basement & Finished Rooms Below Grade'],
        subjGrid['Basement & Finished Rooms'],
        subjGrid['Basement Description'],
        allData.Subject?.['Basement & Finished Rooms Below Grade'],
        allData.Subject?.['Basement Area sq.ft.'],
        allData.Subject?.['Basement Area'],
        allData.IMPROVEMENTS?.['Basement Area sq.ft.'],
        allData.IMPROVEMENTS?.['Basement Area'],
        allData.Improvements?.['Basement Area sq.ft.'],
        allData.Improvements?.['Basement Area'],
        allData['Basement Area sq.ft.'],
        allData['Basement Area']
    ];

    for (const c of candidates) {
        if (c !== undefined && c !== null && String(c).trim() !== '') {
            const parsed = parseBasementGridString(String(c));
            if (parsed.hasBasement) return parsed.totalArea;
            const num = parseFloat(String(c).replace(/[^0-9.]/g, ''));
            if (!isNaN(num) && num > 0) return num;
        }
    }
    return 0;
};

export const getComparableBasementData = (allData) => {
    const compBasements = [];
    if (!allData || typeof allData !== 'object') return compBasements;

    const seenComps = new Set();
    const processCompObj = (compObj, compIdentifier) => {
        if (!compObj || typeof compObj !== 'object' || Array.isArray(compObj)) return;
        if (compIdentifier && seenComps.has(compIdentifier)) return;
        if (compIdentifier) seenComps.add(compIdentifier);

        const raw = compObj['Basement & Finished Rooms Below Grade']
            ?? compObj['Basement & Finished Rooms']
            ?? compObj['Basement Description']
            ?? compObj['Basement Finished Rooms']
            ?? compObj['Basement Area']
            ?? '';

        const rawAdj = compObj['Basement & Finished Rooms Below Grade Adjustment']
            ?? compObj['Basement & Finished Rooms Adjustment']
            ?? compObj['Basement Adjustment']
            ?? compObj['Basement Description Adjustment']
            ?? compObj['Basement Finished Rooms Adjustment']
            ?? '';

        if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
            const parsed = parseBasementGridString(String(raw));
            compBasements.push({
                identifier: compIdentifier || 'Comparable',
                raw: String(raw),
                parsed,
                rawAdj: String(rawAdj || ''),
                totalArea: parsed.totalArea,
                finishedArea: parsed.finishedArea
            });
        }
    };

    Object.entries(allData).forEach(([key, val]) => {
        if (key.toLowerCase().trim() === 'subject') return;
        const match = key.match(/^(?:comparable(?:\s*sale)?|comp)[\s#]*(\d+)$/i);
        if (match && typeof val === 'object' && val !== null && !Array.isArray(val)) {
            processCompObj(val, `comp_${match[1]}`);
        }
    });

    for (let i = 1; i <= 9; i++) {
        const compId = `comp_${i}`;
        if (!seenComps.has(compId)) {
            const compObj = allData[`COMPARABLE SALE #${i}`]
                || allData[`COMPARABLE SALE # ${i}`]
                || allData[`Comparable Sale #${i}`]
                || allData[`Comparable Sale ${i}`]
                || allData[`Comp ${i}`]
                || allData[`COMPARABLE #${i}`];
            if (compObj && typeof compObj === 'object') {
                processCompObj(compObj, compId);
            }
        }
    }

    const gridContainers = [
        allData.SALES_GRID,
        allData['Sales Grid'],
        allData.SALES_COMPARISON,
        allData.clean_data?.['Sales Grid'],
        allData.clean_data?.SALES_GRID
    ];
    gridContainers.forEach(container => {
        if (container && typeof container === 'object') {
            Object.entries(container).forEach(([key, val]) => {
                if (key.toLowerCase().trim() === 'subject') return;
                const match = key.match(/^(?:comparable(?:\s*sale)?|comp)[\s#]*(\d+)$/i);
                if (match && typeof val === 'object' && val !== null && !Array.isArray(val)) {
                    processCompObj(val, `comp_${match[1]}`);
                }
            });
        }
    });

    return compBasements;
};

export const getComparableBasementAreas = (allData) => {
    return getComparableBasementData(allData)
        .filter(c => c.parsed.hasBasement || c.totalArea > 0)
        .map(c => c.totalArea);
};

export const checkSubjectBasementAreaBracketing = (allData, textVal) => {
    const subjectArea = getSubjectBasementArea(allData, textVal);
    if (subjectArea === null || subjectArea === undefined || subjectArea <= 0) return null;

    const compAreas = getComparableBasementAreas(allData);
    if (!Array.isArray(compAreas) || compAreas.length === 0) return null;

    const min = Math.min(...compAreas);
    const max = Math.max(...compAreas);
    const isBracketed = (min <= subjectArea && max >= subjectArea);
    const rangeSummary = `Range: ${min.toLocaleString()} to ${max.toLocaleString()} sq ft`;

    if (isBracketed) {
        return {
            isBracketed: true,
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Basement & Finished Rooms Below Grade',
            message: `Subject Basement Area (${subjectArea.toLocaleString()} sq ft) is bracketed by comparables (${rangeSummary}).`
        };
    }

    if (min > subjectArea) {
        return {
            isBracketed: false,
            isError: true,
            section: 'Sales Comparison',
            field: 'Basement & Finished Rooms Below Grade',
            message: `Subject Basement Area (${subjectArea.toLocaleString()} sq ft) is unbracketed (all comparables have larger basements). Lowest is ${min.toLocaleString()} sq ft. ${rangeSummary}.`
        };
    }

    return {
        isBracketed: false,
        isError: true,
        section: 'Sales Comparison',
        field: 'Basement & Finished Rooms Below Grade',
        message: `Subject Basement Area (${subjectArea.toLocaleString()} sq ft) is unbracketed (all comparables have smaller basements). Highest is ${max.toLocaleString()} sq ft. ${rangeSummary}.`
    };
};

export const checkCompBasementAreaBracketing = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!allData || typeof allData !== 'object') return null;
    if (saleName && String(saleName).toLowerCase() === 'subject') return null;

    const subjectArea = getSubjectBasementArea(allData);
    if (subjectArea === null || subjectArea === undefined || subjectArea <= 0) return null;

    const compObj = (typeof getComparableGridData === 'function')
        ? getComparableGridData(allData, saleName)
        : (allData[saleName] || allData.SALES_GRID?.[saleName] || {});

    const raw = (textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
        ? textVal
        : (compObj['Basement & Finished Rooms Below Grade']
            ?? compObj['Basement & Finished Rooms']
            ?? compObj['Basement Description']
            ?? compObj['Basement Area']
            ?? '');

    if (!raw) return null;

    const parsed = parseBasementGridString(String(raw));
    const areaDiff = parsed.totalArea - subjectArea;
    const pct = ((areaDiff) / subjectArea) * 100;
    const sign = pct > 0 ? '+' : '';
    const numMatch = String(saleName || '').match(/\d+/);
    const compLabel = numMatch ? `Comp #${numMatch[0]}` : (saleName || 'Comparable');

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Basement & Finished Rooms Below Grade',
        message: `${compLabel} Basement Area (${parsed.totalArea.toLocaleString()} sq ft, ${sign}${pct.toFixed(1)}%) vs Subject (${subjectArea.toLocaleString()} sq ft).`
    };
};

export const checkBasementAreaBracketing = (field, arg2, arg3, arg4, arg5) => {
    const { saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isSubject = !saleName || String(saleName).toLowerCase() === 'subject' || (Array.isArray(arg4) && arg4.some(p => String(p).toLowerCase() === 'subject'));
    if (isSubject) {
        const { allData, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
        return checkSubjectBasementAreaBracketing(allData, textVal);
    }
    return checkCompBasementAreaBracketing(field, arg2, arg3, arg4, arg5);
};

export const getSubjectBasementFinishedArea = (allData, textVal) => {
    if (textVal !== null && textVal !== undefined && String(textVal).trim() !== '') {
        const parsed = parseBasementGridString(String(textVal));
        if (parsed.hasFinish) return parsed.finishedArea;
    }
    if (!allData || typeof allData !== 'object') return null;

    const subjGrid = (typeof getSubjectGridData === 'function') ? getSubjectGridData(allData) : (allData.Subject || {});
    const candidates = [
        subjGrid['Basement & Finished Rooms Below Grade'],
        subjGrid['Basement & Finished Rooms'],
        subjGrid['Basement Description'],
        allData.Subject?.['Basement & Finished Rooms Below Grade']
    ];

    for (const c of candidates) {
        if (c !== undefined && c !== null && String(c).trim() !== '') {
            const parsed = parseBasementGridString(String(c));
            if (parsed.hasFinish) return parsed.finishedArea;
        }
    }

    const area = getSubjectBasementArea(allData);
    const finishRaw = String(
        allData['Basement Finish %'] ??
        allData['Basement Finish'] ??
        allData?.Subject?.['Basement Finish %'] ??
        allData?.Subject?.['Basement Finish'] ??
        allData?.IMPROVEMENTS?.['Basement Finish %'] ??
        allData?.IMPROVEMENTS?.['Basement Finish'] ??
        ''
    ).replace(/[^0-9.]/g, '');
    const finishPct = finishRaw ? parseFloat(finishRaw) : 0;
    if (area && finishPct > 0) {
        return Math.round(area * (finishPct / 100));
    }
    return 0;
};

export const getComparableBasementFinishedAreas = (allData) => {
    return getComparableBasementData(allData)
        .filter(c => c.parsed.hasFinish || c.finishedArea > 0 || c.totalArea > 0)
        .map(c => c.finishedArea);
};

export const checkSubjectBasementFinishedAreaBracketing = (allData, textVal) => {
    const subjectFinish = getSubjectBasementFinishedArea(allData, textVal);
    if (subjectFinish === null || subjectFinish === undefined || subjectFinish <= 0) return null;

    const compFinishes = getComparableBasementFinishedAreas(allData);
    if (!Array.isArray(compFinishes) || compFinishes.length === 0) return null;

    const min = Math.min(...compFinishes);
    const max = Math.max(...compFinishes);
    const isBracketed = (min <= subjectFinish && max >= subjectFinish);
    const rangeSummary = `Range: ${min.toLocaleString()} to ${max.toLocaleString()} sq ft`;

    if (isBracketed) {
        return {
            isBracketed: true,
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Basement & Finished Rooms Below Grade',
            message: `Subject Finished Basement Area (${subjectFinish.toLocaleString()} sq ft) is bracketed by comparables (${rangeSummary}).`
        };
    }

    if (min > subjectFinish) {
        return {
            isBracketed: false,
            isError: true,
            section: 'Sales Comparison',
            field: 'Basement & Finished Rooms Below Grade',
            message: `Subject Finished Basement Area (${subjectFinish.toLocaleString()} sq ft) is unbracketed (all comparables have more finished area). Lowest is ${min.toLocaleString()} sq ft. ${rangeSummary}.`
        };
    }

    return {
        isBracketed: false,
        isError: true,
        section: 'Sales Comparison',
        field: 'Basement & Finished Rooms Below Grade',
        message: `Subject Finished Basement Area (${subjectFinish.toLocaleString()} sq ft) is unbracketed (all comparables have less finished area). Highest is ${max.toLocaleString()} sq ft. ${rangeSummary}.`
    };
};

export const checkCompBasementFinishedAreaBracketing = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!allData || typeof allData !== 'object') return null;
    if (saleName && String(saleName).toLowerCase() === 'subject') return null;

    const subjectFinish = getSubjectBasementFinishedArea(allData);
    if (subjectFinish === null || subjectFinish === undefined || subjectFinish <= 0) return null;

    const compObj = (typeof getComparableGridData === 'function')
        ? getComparableGridData(allData, saleName)
        : (allData[saleName] || allData.SALES_GRID?.[saleName] || {});

    const raw = (textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
        ? textVal
        : (compObj['Basement & Finished Rooms Below Grade']
            ?? compObj['Basement & Finished Rooms']
            ?? compObj['Basement Description']
            ?? '');

    if (!raw) return null;

    const parsed = parseBasementGridString(String(raw));
    const finishDiff = parsed.finishedArea - subjectFinish;
    const pct = ((finishDiff) / subjectFinish) * 100;
    const sign = pct > 0 ? '+' : '';
    const numMatch = String(saleName || '').match(/\d+/);
    const compLabel = numMatch ? `Comp #${numMatch[0]}` : (saleName || 'Comparable');

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Basement & Finished Rooms Below Grade',
        message: `${compLabel} Finished Basement Area (${parsed.finishedArea.toLocaleString()} sq ft, ${sign}${pct.toFixed(1)}%) vs Subject (${subjectFinish.toLocaleString()} sq ft).`
    };
};

export const checkBasementFinishedAreaBracketing = (field, arg2, arg3, arg4, arg5) => {
    const { saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isSubject = !saleName || String(saleName).toLowerCase() === 'subject' || (Array.isArray(arg4) && arg4.some(p => String(p).toLowerCase() === 'subject'));
    if (isSubject) {
        const { allData, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
        return checkSubjectBasementFinishedAreaBracketing(allData, textVal);
    }
    return checkCompBasementFinishedAreaBracketing(field, arg2, arg3, arg4, arg5);
};

export const checkSubjectBasementGrid = (field, textVal, allData) => {
    if (!allData || typeof allData !== 'object') return null;

    const fieldLower = String(field || '').trim().toLowerCase();
    const subjGrid = (typeof getSubjectGridData === 'function') ? getSubjectGridData(allData) : (allData.Subject || {});
    const pickFirstNonEmpty = (vals) => {
        for (const v of vals) {
            if (v !== undefined && v !== null && String(v).trim() !== '') {
                return String(v).trim();
            }
        }
        return '';
    };
    const descVal = (fieldLower === 'basement description' && textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
        ? String(textVal).trim()
        : pickFirstNonEmpty([
            subjGrid['Basement Description'],
            allData.Subject?.['Basement Description'],
            allData.SUBJECT?.['Basement Description'],
            allData.SALES_GRID?.Subject?.['Basement Description'],
            allData['Sales Grid']?.Subject?.['Basement Description'],
            allData['Basement Description'],
        ]);
    const roomsVal = (fieldLower === 'basement finished rooms' && textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
        ? String(textVal).trim()
        : pickFirstNonEmpty([
            subjGrid['Basement Finished Rooms'],
            allData.Subject?.['Basement Finished Rooms'],
            allData.SUBJECT?.['Basement Finished Rooms'],
            allData.SALES_GRID?.Subject?.['Basement Finished Rooms'],
            allData['Sales Grid']?.Subject?.['Basement Finished Rooms'],
            allData['Basement Finished Rooms'],
        ]);

    let gridStr = String(textVal ?? '').trim();
    if (descVal && roomsVal && (fieldLower.includes('basement') || !parseBasementGridString(gridStr).hasRoomCount)) {
        gridStr = `${descVal} ${roomsVal}`.trim();
    } else if (!gridStr && (descVal || roomsVal)) {
        gridStr = `${descVal} ${roomsVal}`.trim();
    }
    if (!gridStr) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: 'Basement & Finished Rooms Below Grade',
            message: "Subject 'Basement & Finished Rooms Below Grade' cannot be blank."
        };
    }

    const parsed = parseBasementGridString(gridStr);

    const impAreaRaw = String(
        allData['Basement Area sq.ft.'] ??
        allData['Basement Area'] ??
        allData?.Subject?.['Basement Area sq.ft.'] ??
        allData?.Subject?.['Basement Area'] ??
        allData?.IMPROVEMENTS?.['Basement Area sq.ft.'] ??
        allData?.IMPROVEMENTS?.['Basement Area'] ??
        allData?.Improvements?.['Basement Area sq.ft.'] ??
        allData?.Improvements?.['Basement Area'] ??
        ''
    ).replace(/[^0-9.]/g, '');
    const impArea = impAreaRaw ? parseFloat(impAreaRaw) : NaN;

    const impFinishRaw = String(
        allData['Basement Finish %'] ??
        allData['Basement Finish'] ??
        allData?.Subject?.['Basement Finish %'] ??
        allData?.Subject?.['Basement Finish'] ??
        allData?.IMPROVEMENTS?.['Basement Finish %'] ??
        allData?.IMPROVEMENTS?.['Basement Finish'] ??
        allData?.Improvements?.['Basement Finish %'] ??
        allData?.Improvements?.['Basement Finish'] ??
        ''
    ).replace(/[^0-9.]/g, '');
    const impFinishPct = impFinishRaw ? parseFloat(impFinishRaw) : NaN;

    const checkIsYes = (val) => {
        if (!val) return false;
        const s = String(val).trim().toLowerCase();
        return s === 'yes' || s === 'true' || s === '1' || s === 'checked' || s === 'x' || s === '[x]' || s === 'y';
    };

    const hasFull = checkIsYes(allData['Full Basement']) || checkIsYes(allData.Subject?.['Full Basement']) || checkIsYes(allData.IMPROVEMENTS?.['Full Basement']) || checkIsYes(allData.Improvements?.['Full Basement']);
    const hasPartial = checkIsYes(allData['Partial Basement']) || checkIsYes(allData.Subject?.['Partial Basement']) || checkIsYes(allData.IMPROVEMENTS?.['Partial Basement']) || checkIsYes(allData.Improvements?.['Partial Basement']);

    // Flow from Improvements
    if (!hasFull && !hasPartial && (isNaN(impArea) || impArea === 0)) {
        if (parsed.totalArea > 0 || parsed.finishedArea > 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Basement & Finished Rooms Below Grade',
                message: `Foundation has no basement in Improvements, but Sales Grid shows '${gridStr}'. Grid should reflect 0 basement area.`
            };
        }
    } else {
        if (!isNaN(impArea) && impArea > 0 && parsed.totalArea !== impArea) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Basement & Finished Rooms Below Grade',
                message: `Basement total area in Sales Grid (${parsed.totalArea.toLocaleString()} sf) does not match Improvements Basement Area (${impArea.toLocaleString()} sf).`
            };
        }

        if (!isNaN(impArea) && impArea > 0 && !isNaN(impFinishPct)) {
            const expectedFinish = Math.round(impArea * (impFinishPct / 100));
            if (parsed.finishedArea !== expectedFinish) {
                return {
                    isError: true,
                    section: 'Sales Comparison',
                    field: 'Basement & Finished Rooms Below Grade',
                    message: `Basement finished area in Sales Grid (${parsed.finishedArea.toLocaleString()} sf) does not match calculated finished area from Improvements (${expectedFinish.toLocaleString()} sf based on ${impArea.toLocaleString()} sf @ ${impFinishPct}%).`
                };
            }
        }

        if ((!isNaN(impFinishPct) && impFinishPct > 0) || parsed.finishedArea > 0) {
            if (!parsed.hasRoomCount || (parsed.rooms.rr === 0 && parsed.rooms.br === 0 && parsed.rooms.ba === 0 && parsed.rooms.o === 0)) {
                return {
                    isError: true,
                    section: 'Sales Comparison',
                    field: 'Basement & Finished Rooms Below Grade',
                    message: `Basement finish is ${impFinishPct || Math.round((parsed.finishedArea / (parsed.totalArea || 1)) * 100)}% (${parsed.finishedArea.toLocaleString()} sf living space), but below grade room count is missing or 0.`
                };
            }
        }
    }

    const areaBracket = checkSubjectBasementAreaBracketing(allData, gridStr);
    const finishBracket = checkSubjectBasementFinishedAreaBracketing(allData, gridStr);

    let bracketingSummary = '';
    if (areaBracket && finishBracket) {
        bracketingSummary = ` | Actual area: ${areaBracket.isBracketed ? 'Bracketed' : 'Unbracketed'}, Finished area: ${finishBracket.isBracketed ? 'Bracketed' : 'Unbracketed'}.`;
    }

    const roomSummary = parsed.hasRoomCount ? ` (${parsed.rooms.rr}rr${parsed.rooms.br}br${parsed.rooms.ba.toFixed(1)}ba${parsed.rooms.o}o)` : '';

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Basement & Finished Rooms Below Grade',
        message: `Valid: Subject basement (${parsed.totalArea.toLocaleString()} sf total, ${parsed.finishedArea.toLocaleString()} sf finished${roomSummary}) matches Improvements section.${bracketingSummary}`
    };
};

export const checkBasementAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!allData) return null;

    const isSubject = !saleName || String(saleName).toLowerCase() === 'subject' ||
        (Array.isArray(arg4) && arg4.some(p => String(p).toLowerCase() === 'subject'));

    if (isSubject) {
        return checkSubjectBasementGrid(field, textVal, allData);
    }

    const fieldLower = String(field || '').trim().toLowerCase();
    const isFinishedRoomsField = fieldLower.includes('finished rooms');
    const isDescField = fieldLower.includes('basement description');

    const subjGrid = (typeof getSubjectGridData === 'function') ? getSubjectGridData(allData) : (allData.Subject || {});
    const subjectBasement = isFinishedRoomsField
        ? String(subjGrid['Basement Finished Rooms'] || allData.Subject?.['Basement Finished Rooms'] || '').trim()
        : isDescField
            ? String(subjGrid['Basement Description'] || allData.Subject?.['Basement Description'] || '').trim()
            : String(
                subjGrid['Basement & Finished Rooms Below Grade'] ||
                subjGrid['Basement Description'] ||
                subjGrid['Basement & Finished Rooms'] ||
                subjGrid['Basement Finished Rooms'] ||
                allData.Subject?.['Basement & Finished Rooms Below Grade'] ||
                allData.Subject?.['Basement Description'] ||
                allData.SUBJECT?.['Basement & Finished Rooms Below Grade'] ||
                allData['Basement & Finished Rooms Below Grade'] ||
                ''
            ).trim();

    const compObj = (typeof getComparableGridData === 'function')
        ? getComparableGridData(allData, saleName)
        : (allData[saleName] || allData.SALES_GRID?.[saleName] || allData['Sales Grid']?.[saleName] || {});

    const isAdjustmentField = fieldLower.includes('adjustment');

    let compBasement = '';
    let adjustmentText = '';

    if (isAdjustmentField) {
        adjustmentText = String(textVal !== null && textVal !== undefined ? textVal : (
            isFinishedRoomsField
                ? (compObj['Basement Finished Rooms Adjustment'] ?? '')
                : isDescField
                    ? (compObj['Basement Description Adjustment'] ?? '')
                    : (compObj['Basement & Finished Rooms Below Grade Adjustment'] ??
                        compObj['Basement & Finished Rooms Adjustment'] ??
                        compObj['Basement Adjustment'] ??
                        compObj['Basement Description Adjustment'] ??
                        compObj['Basement Finished Rooms Adjustment'] ??
                        '')
        )).trim();
        compBasement = isFinishedRoomsField
            ? String(compObj['Basement Finished Rooms'] ?? '').trim()
            : isDescField
                ? String(compObj['Basement Description'] ?? '').trim()
                : String(
                    compObj['Basement & Finished Rooms Below Grade'] ??
                    compObj['Basement & Finished Rooms'] ??
                    compObj['Basement Description'] ??
                    compObj['Basement Finished Rooms'] ??
                    ''
                ).trim();
    } else {
        compBasement = String(textVal !== null && textVal !== undefined ? textVal : (
            isFinishedRoomsField
                ? (compObj['Basement Finished Rooms'] ?? '')
                : isDescField
                    ? (compObj['Basement Description'] ?? '')
                    : (compObj['Basement & Finished Rooms Below Grade'] ??
                        compObj['Basement & Finished Rooms'] ??
                        compObj['Basement Description'] ??
                        compObj['Basement Finished Rooms'] ??
                        '')
        )).trim();
        adjustmentText = String(
            isFinishedRoomsField
                ? (compObj['Basement Finished Rooms Adjustment'] ?? '')
                : isDescField
                    ? (compObj['Basement Description Adjustment'] ?? '')
                    : (compObj['Basement & Finished Rooms Below Grade Adjustment'] ??
                        compObj['Basement & Finished Rooms Adjustment'] ??
                        compObj['Basement Adjustment'] ??
                        compObj['Basement Description Adjustment'] ??
                        compObj['Basement Finished Rooms Adjustment'] ??
                        '')
        ).trim();
    }

    if (!subjectBasement && !compBasement) return null;

    const parseAdjNum = (adjStr) => {
        if (adjStr === undefined || adjStr === null) return null;
        const str = String(adjStr).trim();
        if (!str || str === '$' || str === '-') return null;
        const lines = str.split(/[\r\n,]+/).map(s => s.trim()).filter(Boolean);
        let total = 0;
        let found = false;
        for (const line of lines) {
            const num = parseFloat(line.replace(/[^0-9.-]/g, ''));
            if (!isNaN(num)) {
                total += num;
                found = true;
            }
        }
        return found ? total : null;
    };

    const targetField = isAdjustmentField ? 'Basement & Finished Rooms Below Grade Adjustment' : 'Basement & Finished Rooms Below Grade';

    const subj = parseBasementGridString(subjectBasement);
    const comp = parseBasementGridString(compBasement);

    const areaDiff = comp.totalArea - subj.totalArea;
    const finishDiff = comp.finishedArea - subj.finishedArea;
    const rrDiff = comp.rooms.rr - subj.rooms.rr;
    const brDiff = comp.rooms.br - subj.rooms.br;
    const baDiff = comp.rooms.ba - subj.rooms.ba;
    const oDiff = comp.rooms.o - subj.rooms.o;

    const normalizeBasement = (str) => String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const isSameText = normalizeBasement(subjectBasement) === normalizeBasement(compBasement);
    const isSameFeatures = (comp.totalArea === subj.totalArea &&
        comp.finishedArea === subj.finishedArea &&
        rrDiff === 0 && brDiff === 0 && baDiff === 0 && oDiff === 0);

    const isSame = isSameText || isSameFeatures;

    if (isSame) {
        const num = parseAdjNum(adjustmentText);
        if (num !== null && num !== 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: targetField,
                message: `Basement & Finished Rooms Below Grade is the same as Subject (${compBasement}), but an adjustment of '${adjustmentText}' is present. Adjustment should be $0 or blank.`
            };
        }
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: targetField,
            message: `Basement & Finished Rooms Below Grade is the same as Subject (${compBasement}). Validated with $0 / no adjustment.`
        };
    } else {
        const isBlank = adjustmentText === undefined || adjustmentText === null || String(adjustmentText).trim() === '' || String(adjustmentText).trim() === '$';
        if (isBlank) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: targetField,
                message: `Basement & Finished Rooms Below Grade differs from Subject (Subject: '${subjectBasement.replace(/[\r\n]+/g, ' ')}', Comp: '${compBasement.replace(/[\r\n]+/g, ' ')}'). An adjustment is required, even if 0.`
            };
        }

        const num = parseAdjNum(adjustmentText);

        const diffDetails = [];
        if (areaDiff !== 0) {
            diffDetails.push(`Actual Area: ${comp.totalArea} vs ${subj.totalArea} sf (${areaDiff > 0 ? '+' : ''}${areaDiff} sf)`);
        }
        if (finishDiff !== 0) {
            diffDetails.push(`Finished Area: ${comp.finishedArea} vs ${subj.finishedArea} sf (${finishDiff > 0 ? '+' : ''}${finishDiff} sf)`);
        }
        if (rrDiff !== 0) {
            diffDetails.push(`Rec Room: ${comp.rooms.rr} vs ${subj.rooms.rr} (${rrDiff > 0 ? '+' : ''}${rrDiff})`);
        }
        if (brDiff !== 0) {
            diffDetails.push(`Bedrooms: ${comp.rooms.br} vs ${subj.rooms.br} (${brDiff > 0 ? '+' : ''}${brDiff})`);
        }
        if (baDiff !== 0) {
            diffDetails.push(`Baths: ${comp.rooms.ba.toFixed(1)} vs ${subj.rooms.ba.toFixed(1)} (${baDiff > 0 ? '+' : ''}${baDiff.toFixed(1)})`);
        }
        if (oDiff !== 0) {
            diffDetails.push(`Other Rooms: ${comp.rooms.o} vs ${subj.rooms.o} (${oDiff > 0 ? '+' : ''}${oDiff})`);
        }

        const isInferior = (finishDiff < 0 || (finishDiff === 0 && areaDiff < 0)) &&
            baDiff <= 0 && brDiff <= 0 && rrDiff <= 0 && oDiff <= 0;
        const isSuperior = (finishDiff > 0 || (finishDiff === 0 && areaDiff > 0)) &&
            baDiff >= 0 && brDiff >= 0 && rrDiff >= 0 && oDiff >= 0;

        if (num !== null && isInferior && num < 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: targetField,
                message: `Comparable is inferior to Subject in basement (${diffDetails.join(', ')}), but adjustment is negative (${adjustmentText}). Inferior features require a positive (+) adjustment.`
            };
        }

        if (num !== null && isSuperior && num > 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: targetField,
                message: `Comparable is superior to Subject in basement (${diffDetails.join(', ')}), but adjustment is positive (${adjustmentText}). Superior features require a negative (-) adjustment.`
            };
        }

        const formattedAdj = adjustmentText.replace(/[\r\n]+/g, ' / ');
        const diffStr = diffDetails.length > 0 ? ` (${diffDetails.join(', ')})` : '';

        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: targetField,
            message: (num === 0 || adjustmentText.trim() === '0' || adjustmentText.trim() === '$0')
                ? `Basement & Finished Rooms Below Grade differs from Subject${diffStr}, validated with $0 adjustment.`
                : `Adjustment of ${formattedAdj} is provided for difference in Basement & Finished Rooms Below Grade${diffStr}.`
        };
    }
};

export const checkDataSourceDOM = (field, text, arg3, arg4, arg5) => {
    let saleName = arg3;
    if (typeof arg3 === 'object') saleName = arg5;

    if (field !== 'Data Source(s)' || !saleName || saleName === 'Subject') return null;

    const textValue = String(text || '').trim();
    if (!textValue) return null;

    const domIndex = textValue.toLowerCase().indexOf('dom');

    if (domIndex !== -1) {
        const restOfString = textValue.substring(domIndex + 3).trim();
        if (restOfString.replace(/[:\s]/g, '') === '') {
            return { isError: true, message: `Value for 'DOM' is missing in Data Source(s).` };
        }
    }
    return { isMatch: true };
};

export const checkActualAgeAdjustment = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let saleName = null;
    let textVal = null;

    if (arg3 && typeof arg3 === 'object' && !arg3.hasOwnProperty('prototype') && !Array.isArray(arg3)) {
        allData = arg3;
        saleName = arg5;
        textVal = arg2;
    } else {
        allData = arg2;
        saleName = arg3;
    }

    const isAgeField = field === 'Actual Age';
    const isAdjustmentField = field === 'Actual Age Adjustment';

    if ((!isAgeField && !isAdjustmentField) || !saleName || saleName === 'Subject' || !allData) return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectAgeStr = String(
        subjGrid['Actual Age'] ||
        allData['Actual Age'] ||
        allData.Subject?.['Actual Age'] ||
        ''
    ).trim();

    const compIndexMatch = String(saleName).match(/\d+/);
    const compIndex = compIndexMatch ? compIndexMatch[0] : '';

    let compAgeStr = '';
    if (isAgeField && textVal !== null && textVal !== undefined) {
        compAgeStr = String(textVal).trim();
    } else {
        compAgeStr = String(
            allData[saleName]?.['Actual Age'] ||
            (compIndex ? allData[`Comp ${compIndex} Actual Age`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} Actual Age`] : '') ||
            ''
        ).trim();
    }

    let adjustmentStr = '';
    if (isAdjustmentField && textVal !== null && textVal !== undefined) {
        adjustmentStr = String(textVal).trim();
    } else {
        adjustmentStr = String(
            allData[saleName]?.['Actual Age Adjustment'] ||
            (compIndex ? allData[`Comp ${compIndex} Actual Age Adjustment`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} Actual Age Adjustment`] : '') ||
            ''
        ).trim();
    }

    if (!subjectAgeStr || !compAgeStr) return null;

    let subjectAge = parseInt(subjectAgeStr.replace(/[^0-9]/g, ''), 10);
    if (isNaN(subjectAge) && subjectAgeStr.toLowerCase().includes('new')) {
        subjectAge = 0;
    }
    let compAge = parseInt(compAgeStr.replace(/[^0-9]/g, ''), 10);
    if (isNaN(compAge) && compAgeStr.toLowerCase().includes('new')) {
        compAge = 0;
    }

    if (isNaN(subjectAge) || isNaN(compAge)) return null;

    const adjustmentValue = parseAdjustmentValue(adjustmentStr);

    if (compAge === subjectAge) {
        if (adjustmentValue !== 0) {
            return { isError: true, message: `Subject and Comp Actual Age are the same (${subjectAge}), so no adjustment is required.` };
        }
    } else if (compAge > subjectAge) {
        if (adjustmentValue < 0) {
            return { isError: true, message: `Comp is older (${compAge} yrs) than Subject (${subjectAge} yrs), so a positive adjustment or $0 is expected.` };
        }
    } else {
        if (adjustmentValue > 0) {
            return { isError: true, message: `Comp is newer (${compAge} yrs) than Subject (${subjectAge} yrs), so a negative adjustment or $0 is expected.` };
        }
    }
    return { isMatch: true };
};


export const checkLeaseholdFeeSimpleConsistency = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let saleName = null;
    let textVal = null;

    if (arg3 && typeof arg3 === 'object' && !arg3.hasOwnProperty('prototype') && !Array.isArray(arg3)) {
        allData = arg3;
        saleName = arg5;
        textVal = arg2;
    } else {
        allData = arg2;
        saleName = arg3;
    }

    const isLeaseholdField = field === 'Leasehold/Fee Simple';
    const isAdjustmentField = field === 'Leasehold/Fee Simple Adjustment';

    if ((!isLeaseholdField && !isAdjustmentField) || !saleName || !allData) return null;

    if (saleName === 'Subject') {
        const subjectSectionPropertyRights = String(allData['Property Rights Appraised'] || allData.Subject?.['Property Rights Appraised'] || '').trim();
        const subjGrid = getSubjectGridData(allData);
        const salesGridPropertyRights = String(
            textVal !== null && textVal !== undefined ? textVal : (subjGrid['Leasehold/Fee Simple'] || allData['Leasehold/Fee Simple'] || '')
        ).trim();

        if (salesGridPropertyRights && subjectSectionPropertyRights && normalizeForCompare(salesGridPropertyRights) !== normalizeForCompare(subjectSectionPropertyRights)) {
            return { isError: true, message: `Property Rights mismatch: Subject section has '${subjectSectionPropertyRights}', but Sales Comparison has '${salesGridPropertyRights}'.` };
        }
        return { isMatch: true };
    }


    const subjGrid = getSubjectGridData(allData);
    const subjectValStr = String(
        subjGrid['Property Rights Appraised'] ||
        subjGrid['Leasehold/Fee Simple'] ||
        allData['Property Rights Appraised'] ||
        allData['Leasehold/Fee Simple'] ||
        ''
    ).trim();

    const compIndexMatch = String(saleName).match(/\d+/);
    const compIndex = compIndexMatch ? compIndexMatch[0] : '';

    let compValStr = '';
    if (isLeaseholdField && textVal !== null && textVal !== undefined) {
        compValStr = String(textVal).trim();
    } else {
        compValStr = String(
            allData[saleName]?.['Leasehold/Fee Simple'] ||
            (compIndex ? allData[`Comp ${compIndex} Leasehold/Fee Simple`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} Leasehold/Fee Simple`] : '') ||
            ''
        ).trim();
    }

    let adjustmentStr = '';
    if (isAdjustmentField && textVal !== null && textVal !== undefined) {
        adjustmentStr = String(textVal).trim();
    } else {
        adjustmentStr = String(
            allData[saleName]?.['Leasehold/Fee Simple Adjustment'] ||
            (compIndex ? allData[`Comp ${compIndex} Leasehold/Fee Simple Adjustment`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} Leasehold/Fee Simple Adjustment`] : '') ||
            ''
        ).trim();
    }

    if (!subjectValStr || !compValStr) return null;

    const adjustmentValue = parseAdjustmentValue(adjustmentStr);

    const normSubject = normalizeForCompare(subjectValStr);
    const normComp = normalizeForCompare(compValStr);

    if (normComp === normSubject) {
        if (adjustmentValue !== 0) {
            return { isError: true, message: `Warning: Leasehold/Fee Simple is the same (${compValStr}), so no adjustment is required.` };
        }
    } else {
        if (!adjustmentStr) {
            return { isError: true, message: `Warning: Property rights mismatch (Subject: '${subjectValStr}', Comp: '${compValStr}'), so an adjustment is required.` };
        }
    }
    return { isMatch: true };
};

export const checkCompDesignStyle = (field, text, allData, saleName) => {
    if (field !== 'Design (Style)' || !saleName || saleName === 'Subject' || !allData || !allData.Subject) return null;
    return null;
};

export const checkDateOfSale = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);

    if (saleName && String(saleName).toLowerCase() === 'subject') return null;

    const rawText = String(
        textVal !== null && textVal !== undefined && String(textVal).trim() !== ''
            ? textVal
            : (allData?.[saleName]?.['Date of Sale/Time'] || allData?.SALES_GRID?.[saleName]?.['Date of Sale/Time'] || '')
    ).trim();

    if (!rawText) return null;

    // 1. If value indicates an active listing, it is considered valid
    const lowerText = rawText.toLowerCase();
    const isActive = lowerText.includes('active') || /^(?:act\b|act\.|act;)/i.test(rawText);
    if (isActive) {
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Date of Sale/Time',
            message: `Active listing is a valid value (${rawText}).`
        };
    }

    // 2. Helper to parse date part with prefix 's' (settlement/sale date) or 'c' (contract date)
    const parseDatePart = (str, prefix) => {
        const regex = new RegExp(`(?:^|[^a-zA-Z0-9])${prefix}\\s*:?\\s*(\\d{1,2})\\s*[/.-]\\s*(\\d{2,4})`, 'i');
        const match = str.match(regex);
        if (!match) return null;
        const month = parseInt(match[1], 10);
        let year = parseInt(match[2], 10);
        if (isNaN(month) || month < 1 || month > 12) return null;
        if (year < 100) {
            year = year >= 70 ? 1900 + year : 2000 + year;
        }
        const formatted = `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`;
        return {
            month,
            year,
            formatted,
            totalMonths: year * 12 + month
        };
    };

    const sPart = parseDatePart(rawText, 's');
    const cPart = parseDatePart(rawText, 'c');

    // 3. When both 's' and 'c' exist, validate that 's' (sale date) is greater than or equal to 'c' (contract date)
    if (sPart && cPart) {
        if (sPart.totalMonths < cPart.totalMonths) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Date of Sale/Time',
                message: `'s' value (s${sPart.formatted}) cannot be earlier than 'c' value (c${cPart.formatted}). Contract date cannot be after sale date.`
            };
        }
        if (sPart.totalMonths === cPart.totalMonths) {
            return {
                isMatch: true,
                section: 'Sales Comparison',
                field: 'Date of Sale/Time',
                message: `'s' value (s${sPart.formatted}) is equal to 'c' value (c${cPart.formatted}) (same month/year).`
            };
        }
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Date of Sale/Time',
            message: `'s' value (s${sPart.formatted}) is greater than 'c' value (c${cPart.formatted}).`
        };
    }

    // 4. If only 's' is present (contract date unknown or not recorded)
    if (sPart && !cPart) {
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Date of Sale/Time',
            message: `Sale date (s${sPart.formatted}) is valid.`
        };
    }

    // 5. Standard date fallback
    const parsedDate = new Date(rawText);
    if (!isNaN(parsedDate.getTime())) {
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Date of Sale/Time',
            message: `Sale date (${rawText}) is valid.`
        };
    }

    return null;
};


const extractConcessionAmount = (str) => {
    if (!str || typeof str !== 'string') return null;
    const trimmed = str.trim();

    // Check for Listing or Active
    if (/^(?:listing|active|act\b|act\.)/i.test(trimmed)) {
        return { isListing: true, amount: 0, raw: trimmed };
    }

    // Check for "None", "No", "N/A"
    if (/^(?:none|no|n\/a|na)$/i.test(trimmed)) {
        return { isNone: true, amount: 0, raw: trimmed };
    }

    // UAD format typically has 3 parts separated by ';' or ':' e.g. "ArmLth; Conv;2800" or "ArmLth; Cash;0"
    if (trimmed.includes(';') || trimmed.includes(':')) {
        const parts = trimmed.split(/[;:]/).map(p => p.trim());
        if (parts.length >= 3) {
            const lastPart = parts[2];
            if (/^(?:none|unk|unknown|no|n\/a)$/i.test(lastPart)) {
                return { amount: 0, raw: lastPart };
            }
            const num = parseFloat(lastPart.replace(/[^0-9.-]/g, ''));
            if (!isNaN(num)) {
                return { amount: Math.abs(num), raw: lastPart };
            }
        } else if (parts.length === 2) {
            const lastPart = parts[1];
            if (/^(?:none|unk|unknown|no|n\/a)$/i.test(lastPart)) {
                return { amount: 0, raw: lastPart };
            }
            const num = parseFloat(lastPart.replace(/[^0-9.-]/g, ''));
            if (!isNaN(num)) {
                return { amount: Math.abs(num), raw: lastPart };
            }
        }
    }

    // Match numbers at the end of the string e.g. "Conv 2800" or "; 2800" or "$2,800"
    const matchEndNum = trimmed.match(/[;:\s]\$?([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?|[0-9]+)\s*$/);
    if (matchEndNum) {
        const num = parseFloat(matchEndNum[1].replace(/,/g, ''));
        if (!isNaN(num)) {
            return { amount: Math.abs(num), raw: matchEndNum[1] };
        }
    }

    return null;
};

const parseConcessionAdjustment = (adjStr) => {
    if (adjStr === undefined || adjStr === null) return 0;
    const str = String(adjStr).trim();
    if (!str || str === '$' || str === '-') return 0;

    const isNegative = str.includes('-') || (str.startsWith('(') && str.endsWith(')'));
    const cleanNum = parseFloat(str.replace(/[^0-9.]/g, ''));
    if (isNaN(cleanNum)) return 0;

    return isNegative ? -Math.abs(cleanNum) : cleanNum;
};

const getCompConcessionsData = (allData, saleName) => {
    if (!allData || !saleName) return { desc: '', adj: '' };
    const compObj = allData[saleName] || allData.SALES_GRID?.[saleName] || allData['Sales Grid']?.[saleName] || {};
    const desc = compObj['Sales or Financing Concessions']
        ?? compObj['Sales Concessions']
        ?? compObj['Sale or Financing']
        ?? compObj['Sales or Financing']
        ?? '';
    const adj = compObj['Sales or Financing Concessions Adjustment']
        ?? compObj['Sales Concessions Adjustment']
        ?? compObj['Sale or Financing Adjustment']
        ?? compObj['Sales Concession Adjustment']
        ?? '';
    return { desc: String(desc || '').trim(), adj: String(adj || '').trim() };
};

export const checkSalesConcessions = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (saleName && String(saleName).toLowerCase() === 'subject') return null;

    const compData = getCompConcessionsData(allData, saleName);
    const descStr = String(textVal !== null && textVal !== undefined && String(textVal).trim() !== '' ? textVal : compData.desc).trim();
    const adjStr = compData.adj;

    if (!descStr) return null;

    const parsed = extractConcessionAmount(descStr);
    if (!parsed) return null;

    const adjNum = parseConcessionAdjustment(adjStr);

    // Case 1: Listing
    if (parsed.isListing) {
        if (adjNum !== 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Sales or Financing Concessions',
                message: `Listing should not have a sales concession adjustment (found: ${adjStr}).`
            };
        }
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Sales or Financing Concessions',
            message: `Listing is a valid value with no sales concession adjustment required.`
        };
    }

    // Case 2: Concession amount is 0 (e.g. ArmLth; Conv;0, ArmLth; Cash;0, None)
    if (parsed.amount === 0) {
        if (adjNum !== 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Sales or Financing Concessions',
                message: `Sales Concessions indicates $0 concession, but adjustment is ${adjStr}. Adjustment should be $0 or blank.`
            };
        }
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Sales or Financing Concessions',
            message: `Sales Concessions (${descStr}) has no concessions; adjustment is correctly $0 or blank.`
        };
    }

    // Case 3: Concession amount > 0 (e.g. ArmLth; Conv;2800)
    // '0' and '-' (negative) adjustments are valid; '+' (positive) adjustments are invalid.
    if (adjNum > 0) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: 'Sales or Financing Concessions',
            message: `Sales Concessions adjustment (${adjStr}) cannot be positive (+). Only $0 or negative (-) adjustments are valid.`
        };
    }

    if (adjNum < 0) {
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Sales or Financing Concessions',
            message: `Sales Concessions of $${parsed.amount.toLocaleString()} has a valid negative adjustment (${adjStr}).`
        };
    }

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Sales or Financing Concessions',
        message: `Sales Concessions of $${parsed.amount.toLocaleString()} with $0/blank adjustment is valid.`
    };
};

export const checkSalesConcessionsAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (saleName && String(saleName).toLowerCase() === 'subject') return null;

    const compData = getCompConcessionsData(allData, saleName);
    const descStr = compData.desc;
    const adjStr = String(textVal !== null && textVal !== undefined && String(textVal).trim() !== '' ? textVal : compData.adj).trim();

    if (!descStr) return null;

    const parsed = extractConcessionAmount(descStr);
    if (!parsed) return null;

    const adjNum = parseConcessionAdjustment(adjStr);

    // Case 1: Listing
    if (parsed.isListing) {
        if (adjNum !== 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Sales or Financing Concessions Adjustment',
                message: `Listing should not have a sales concession adjustment (found: ${adjStr}).`
            };
        }
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Sales or Financing Concessions Adjustment',
            message: `Listing adjustment is valid ($0 or blank).`
        };
    }

    // Case 2: Concession amount is 0
    if (parsed.amount === 0) {
        if (adjNum !== 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Sales or Financing Concessions Adjustment',
                message: `Sales Concessions indicates $0 concession, but adjustment is ${adjStr}. Adjustment should be $0 or blank.`
            };
        }
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Sales or Financing Concessions Adjustment',
            message: `Sales Concessions adjustment is valid ($0 or blank).`
        };
    }

    // Case 3: Concession amount > 0
    // '0' and '-' (negative) adjustments are valid; '+' (positive) adjustments are invalid.
    if (adjNum > 0) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: 'Sales or Financing Concessions Adjustment',
            message: `Sales Concessions adjustment (${adjStr}) cannot be positive (+). Only $0 or negative (-) adjustments are valid.`
        };
    }

    if (adjNum < 0) {
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Sales or Financing Concessions Adjustment',
            message: `Sales Concessions adjustment (${adjStr}) is a valid negative adjustment.`
        };
    }

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Sales or Financing Concessions Adjustment',
        message: `Sales Concessions adjustment ($0 or blank) is valid.`
    };
};

export const getNeighborhoodTwelveMonthSalesRange = (allData) => {
    if (!allData || typeof allData !== 'object') return null;

    const candidateKeys = [
        "There are ___comparable sales in the subject neighborhoodwithin the past twelvemonths ranging in sale price from$___ to $____",
        "THERE ARE ___COMPARABLE SALES IN THE SUBJECT NEIGHBORHOODWITHIN THE PAST TWELVEMONTHS RANGING IN SALE PRICE FROM$___ TO $____",
        "THERE ARE ____ COMPARABLE SALES IN THE SUBJECT NEIGHBORHOOD WITHIN THE PAST TWELVE MONTHS RANGING IN SALE PRICE FROM $ ___ TO $ ___",
        "THERE ARE ____ COMPARABLE SALES IN THE SUBJECT NEIGHBORHOOD WITHIN THE PAST TWELVE MONTHS RANGING IN SALE PRICE FROM$___ TO $____",
        "THERE ARE ___ COMPARABLE SALES IN THE SUBJECT NEIGHBORHOOD WITHIN THE PAST TWELVE MONTHS RANGING IN SALE PRICE FROM $ ___ TO $ ___",
        "There are ___ comparable sales in the subject neighborhood within the past twelve months ranging in sale price from $___ to $___",
        "Comparable Sales in Subject Neighborhood Past 12 Months",
        "Comparable Sales in the Subject Neighborhood within the Past Twelve Months"
    ];

    const sources = [
        allData,
        allData.Subject,
        allData.SUBJECT,
        allData.NEIGHBORHOOD,
        allData.Neighborhood,
        allData.neighborhood,
        allData.SALES_COMPARISON,
        allData['Sales Comparison'],
        allData.SALES_TRANSFER,
        allData.sales_transfer
    ];

    let foundStr = '';

    for (const src of sources) {
        if (!src || typeof src !== 'object') continue;
        for (const key of candidateKeys) {
            if (src[key] !== undefined && src[key] !== null) {
                const val = typeof src[key] === 'object' && src[key] !== null
                    ? (src[key].value ?? src[key].text ?? '')
                    : src[key];
                const str = String(val).trim();
                if (str && str !== '$' && str !== '____' && str !== '___') {
                    foundStr = str;
                    break;
                }
            }
        }
        if (foundStr) break;
    }

    if (!foundStr) {
        for (const src of sources) {
            if (!src || typeof src !== 'object') continue;
            for (const [k, v] of Object.entries(src)) {
                if (typeof k === 'string' &&
                    k.toLowerCase().includes('comparable sales') &&
                    (k.toLowerCase().includes('twelve') || k.toLowerCase().includes('12'))
                ) {
                    const val = typeof v === 'object' && v !== null ? (v.value ?? v.text ?? '') : v;
                    const str = String(val).trim();
                    if (str && str !== '$' && str !== '____' && str !== '___') {
                        foundStr = str;
                        break;
                    }
                }
            }
            if (foundStr) break;
        }
    }

    if (!foundStr) return null;

    const match1 = foundStr.match(/ranging in sale price from\s*\$?\s*([\d,._]+)\s*(?:to|-)\s*\$?\s*([\d,._]+)/i);
    let valLow = null;
    let valHigh = null;

    if (match1) {
        valLow = match1[1];
        valHigh = match1[2];
    } else {
        const match2 = foundStr.match(/^\s*\$?\s*([\d,._]+)\s*[:/,-]?\s*(?:to\s*)?\$?\s*([\d,._]+)\s*(?:to\s*|[,/-\s]\s*)\$?\s*([\d,._]+)\s*$/i);
        if (match2) {
            valLow = match2[2];
            valHigh = match2[3];
        } else {
            const cleaned = foundStr
                .replace(/\b12\s*[-\s]*months?\b/gi, '')
                .replace(/\btwelve\s*[-\s]*months?\b/gi, '');
            const numMatches = cleaned.match(/\d+(?:,\d+)*(?:\.\d+)?/g);
            if (numMatches && numMatches.length >= 3) {
                valLow = numMatches[1];
                valHigh = numMatches[2];
            } else if (numMatches && numMatches.length === 2) {
                valLow = numMatches[0];
                valHigh = numMatches[1];
            }
        }
    }

    if (!valLow || !valHigh) return null;

    const parseNum = (v) => {
        if (!v) return NaN;
        const clean = String(v).replace(/[^0-9.]/g, '');
        const n = parseFloat(clean);
        return isNaN(n) ? NaN : n;
    };

    const numLow = parseNum(valLow);
    const numHigh = parseNum(valHigh);

    if (isNaN(numLow) || isNaN(numHigh) || numLow <= 0 || numHigh <= 0) {
        return null;
    }

    const minPrice = Math.min(numLow, numHigh);
    const maxPrice = Math.max(numLow, numHigh);

    return { minPrice, maxPrice, rawStr: foundStr };
};

export const checkCompSalePriceWithinNeighborhoodRange = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!allData || typeof allData !== 'object') return null;

    let resolvedSaleName = saleName;
    if (!resolvedSaleName && Array.isArray(arg4) && arg4.length > 0) {
        resolvedSaleName = arg4[0];
    }

    if (!resolvedSaleName || String(resolvedSaleName).trim().toLowerCase() === 'subject') {
        return null;
    }

    const compObj = (typeof getComparableGridData === 'function')
        ? getComparableGridData(allData, resolvedSaleName)
        : (allData[resolvedSaleName] || allData.SALES_GRID?.[resolvedSaleName] || {});

    // Check Date of Sale/Time and Concessions for Active/Listing
    const dateFieldVal = compObj['Date of Sale/Time'] ?? compObj['Date of Sale'] ?? '';
    const dateText = String(
        typeof dateFieldVal === 'object' && dateFieldVal !== null
            ? (dateFieldVal.value ?? dateFieldVal.text ?? '')
            : (dateFieldVal || '')
    ).trim();

    const concessionsFieldVal = compObj['Sales or Financing Concessions'] ?? compObj['Sales/Financing Concessions'] ?? compObj['Sales Concessions'] ?? '';
    const concessionsText = String(
        typeof concessionsFieldVal === 'object' && concessionsFieldVal !== null
            ? (concessionsFieldVal.value ?? concessionsFieldVal.text ?? '')
            : (concessionsFieldVal || '')
    ).trim();

    // Check if active or listing - if so, do NOT validate
    const isListingOrActive = (
        /(?:^|[^a-zA-Z0-9])(?:active|act\b|act\.|act;|listing|list\b|pend|pending|contract)/i.test(dateText) ||
        /(?:^|[^a-zA-Z0-9])(?:active|act\b|act\.|act;|listing|list\b)/i.test(concessionsText) ||
        dateText.toLowerCase().includes('active') ||
        dateText.toLowerCase().includes('listing')
    );

    if (isListingOrActive) {
        return null;
    }

    // Check if s;c date is given (settled sale date with 's' prefix e.g. s09/26;c07/26 or s09/26)
    const hasSettledDate = (
        /(?:^|[^a-zA-Z0-9])s\s*:?\s*(\d{1,2})\s*[/.-]\s*(\d{2,4})/i.test(dateText) ||
        (/(?:^|[;\s])s\s*\d{1,2}/i.test(dateText) && /\d{2}/.test(dateText)) ||
        (/(?:^|[;\s])s/i.test(dateText) && /(?:^|[;\s])c/i.test(dateText) && /\d{1,2}[/.-]\d{2,4}/.test(dateText))
    );

    if (!hasSettledDate) {
        return null;
    }

    // Extract comp sale price
    const rawSalePrice = (textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
        ? textVal
        : (compObj['Sale Price'] ?? compObj['Sale Price $'] ?? '');

    if (rawSalePrice === undefined || rawSalePrice === null || String(rawSalePrice).trim() === '') {
        return null;
    }

    const compPrice = parseFloat(String(rawSalePrice).replace(/[^0-9.]/g, ''));
    if (isNaN(compPrice) || compPrice <= 0) {
        return null;
    }

    const range = getNeighborhoodTwelveMonthSalesRange(allData);
    const compLabel = resolvedSaleName || 'Comp';

    if (!range) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: 'Sale Price',
            message: `Neighborhood 12-month comparable sales range ($__ to $__) is missing or invalid. ${compLabel} sale price cannot be verified.`
        };
    }

    const { minPrice, maxPrice } = range;

    if (compPrice < minPrice) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: 'Sale Price',
            message: `${compLabel} sale price ($${compPrice.toLocaleString()}) is below the neighborhood 12-month comparable sales range ($${minPrice.toLocaleString()} - $${maxPrice.toLocaleString()}).`
        };
    }

    if (compPrice > maxPrice) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: 'Sale Price',
            message: `${compLabel} sale price ($${compPrice.toLocaleString()}) exceeds the neighborhood 12-month comparable sales range ($${minPrice.toLocaleString()} - $${maxPrice.toLocaleString()}).`
        };
    }

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Sale Price',
        message: `${compLabel} sale price ($${compPrice.toLocaleString()}) is within the neighborhood 12-month comparable sales range ($${minPrice.toLocaleString()} - $${maxPrice.toLocaleString()}).`
    };
};

export const checkSalePrice = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if ((field !== 'Sale Price' && field !== 'Sale Price $') || !allData || !saleName || saleName === 'Subject') {
        return null;
    }

    const rangeRes = checkCompSalePriceWithinNeighborhoodRange(field, arg2, arg3, arg4, arg5);
    if (rangeRes && rangeRes.isError) {
        return rangeRes;
    }

    const subjGrid = getSubjectGridData(allData);
    const subjectSalePriceText = String(subjGrid['Sale Price'] || allData.Subject?.['Sale Price'] || '').trim();
    const compSalePriceText = String(
        (textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
            ? textVal
            : (allData[saleName]?.['Sale Price'] || allData[saleName]?.['Sale Price $'] || '')
    ).trim();

    if (!subjectSalePriceText || !compSalePriceText) {
        return rangeRes || null;
    }

    const subjectPrice = parseFloat(subjectSalePriceText.replace(/[^0-9.-]+/g, ""));
    const compPrice = parseFloat(compSalePriceText.replace(/[^0-9.-]+/g, ""));

    if (isNaN(subjectPrice) || isNaN(compPrice) || subjectPrice === 0) {
        return rangeRes || null;
    }

    const difference = Math.abs(subjectPrice - compPrice);
    const percentageDifference = (difference / subjectPrice) * 100;

    if (percentageDifference > 25) {
        return { isError: true, message: `Warning: Comp sale price ($${compPrice.toLocaleString()}) differs from Subject sale price ($${subjectPrice.toLocaleString()}) by more than 25%.` };
    }

    return rangeRes || { isMatch: true };
};

export const extractYearFromDateString = (str) => {
    if (!str && str !== 0) return null;
    const val = typeof str === 'object' && str !== null ? (str.value ?? str.text ?? '') : String(str);
    const trimmed = String(val).trim();
    if (!trimmed) return null;

    const fourDigitMatch = trimmed.match(/\b(18\d\d|19\d\d|20\d\d)\b/);
    if (fourDigitMatch) {
        return parseInt(fourDigitMatch[1], 10);
    }

    const twoDigitMatch = trimmed.match(/\b\d{1,2}[/.-]\d{1,2}[/.-](\d{2})\b/);
    if (twoDigitMatch) {
        const yy = parseInt(twoDigitMatch[1], 10);
        return yy >= 70 ? 1900 + yy : 2000 + yy;
    }

    const parsedTime = Date.parse(trimmed);
    if (!isNaN(parsedTime)) {
        const d = new Date(parsedTime);
        const y = d.getFullYear();
        if (y >= 1800 && y <= 2100) return y;
    }

    return null;
};

export const getReconAsOfYear = (allData) => {
    if (!allData || typeof allData !== 'object') return null;

    const reconCandidates = [
        allData.RECONCILIATION?.['as of'],
        allData.Reconciliation?.['as of'],
        allData['as of'],
        allData.RECONCILIATION?.['as of date'],
        allData.Reconciliation?.['as of date'],
        allData['as of date'],
        allData.RECONCILIATION?.['as of Date'],
        allData.Reconciliation?.['as of Date'],
        allData['as of Date'],
        allData.RECONCILIATION?.['Appraisal Effective Date'],
        allData.Reconciliation?.['Appraisal Effective Date'],
        allData['Appraisal Effective Date'],
        allData.RECONCILIATION?.['Effective Date of Appraisal'],
        allData.Reconciliation?.['Effective Date of Appraisal'],
        allData.RECONCILIATION?.['Effective Date'],
        allData.Reconciliation?.['Effective Date']
    ];

    for (const cand of reconCandidates) {
        const y = extractYearFromDateString(cand);
        if (y !== null) return y;
    }

    const reconSections = [allData.RECONCILIATION, allData.Reconciliation, allData.reconciliation];
    for (const sec of reconSections) {
        if (sec && typeof sec === 'object') {
            for (const [k, v] of Object.entries(sec)) {
                if (k.toLowerCase().includes('as of') || k.toLowerCase().includes('effective date')) {
                    const y = extractYearFromDateString(v);
                    if (y !== null) return y;
                }
            }
        }
    }

    const fallbackCandidates = [
        allData.CERTIFICATION?.['Effective Date of Appraisal'],
        allData.Certification?.['Effective Date of Appraisal'],
        allData['Effective Date of Appraisal'],
        allData.CERTIFICATION?.['Effective Date'],
        allData.Certification?.['Effective Date'],
        allData['Effective Date'],
        allData.APPRAISER?.['Effective Date of Appraisal'],
        allData.CERTIFICATION?.['Date of Signature and Report'],
        allData.Certification?.['Date of Signature and Report'],
        allData['Date of Signature and Report']
    ];

    for (const cand of fallbackCandidates) {
        const y = extractYearFromDateString(cand);
        if (y !== null) return y;
    }

    return null;
};

export const getYearBuiltFromImprovements = (allData) => {
    if (!allData || typeof allData !== 'object') return null;

    const candidates = [
        allData.IMPROVEMENTS?.['Year Built'],
        allData.Improvements?.['Year Built'],
        allData.improvements?.['Year Built'],
        allData['Year Built'],
        allData.Subject?.['Year Built'],
        allData.SUBJECT?.['Year Built'],
        allData.SITE?.['Year Built'],
        allData.Site?.['Year Built']
    ];

    for (const cand of candidates) {
        const y = extractYearFromDateString(cand);
        if (y !== null) return y;
    }

    const impSections = [allData.IMPROVEMENTS, allData.Improvements, allData.improvements];
    for (const sec of impSections) {
        if (sec && typeof sec === 'object') {
            for (const [k, v] of Object.entries(sec)) {
                if (k.toLowerCase().includes('year built')) {
                    const y = extractYearFromDateString(v);
                    if (y !== null) return y;
                }
            }
        }
    }

    return null;
};

export const getSubjectExpectedActualAge = (allData) => {
    const asOfYear = getReconAsOfYear(allData);
    const yearBuilt = getYearBuiltFromImprovements(allData);
    if (asOfYear !== null && yearBuilt !== null) {
        return asOfYear - yearBuilt;
    }
    return null;
};

export const getEffectiveAge = (allData) => {
    if (!allData || typeof allData !== 'object') return null;

    const candidates = [
        allData.IMPROVEMENTS?.['Effective Age (Yrs)'],
        allData.Improvements?.['Effective Age (Yrs)'],
        allData.IMPROVEMENTS?.['Effective Age'],
        allData.Improvements?.['Effective Age'],
        allData.IMPROVEMENTS?.['Effective Age (Yrs.)'],
        allData.Improvements?.['Effective Age (Yrs.)'],
        allData.IMPROVEMENTS?.['Effective Age (Years)'],
        allData.Improvements?.['Effective Age (Years)'],
        allData['Effective Age (Yrs)'],
        allData['Effective Age'],
        allData['Effective Age (Yrs.)'],
        allData['Effective Age (Years)']
    ];

    for (const cand of candidates) {
        if (cand !== undefined && cand !== null && String(cand).trim() !== '') {
            const valStr = typeof cand === 'object' ? (cand.value ?? '') : String(cand);
            const trimmed = valStr.trim();
            if (trimmed.toLowerCase().includes('new')) return 0;
            const digits = trimmed.replace(/[^0-9]/g, '');
            if (digits) {
                const parsed = parseInt(digits, 10);
                if (!isNaN(parsed)) return parsed;
            }
        }
    }

    const impSections = [allData.IMPROVEMENTS, allData.Improvements, allData.improvements];
    for (const sec of impSections) {
        if (sec && typeof sec === 'object') {
            for (const [k, v] of Object.entries(sec)) {
                if (k.toLowerCase().includes('effective age')) {
                    const valStr = typeof v === 'object' && v !== null ? (v.value ?? '') : String(v);
                    const trimmed = valStr.trim();
                    if (trimmed.toLowerCase().includes('new')) return 0;
                    const digits = trimmed.replace(/[^0-9]/g, '');
                    if (digits) {
                        const parsed = parseInt(digits, 10);
                        if (!isNaN(parsed)) return parsed;
                    }
                }
            }
        }
    }

    return null;
};

export const getSubjectGridActualAge = (allData) => {
    if (!allData || typeof allData !== 'object') return null;

    const subjGrid = (typeof getSubjectGridData === 'function' ? getSubjectGridData(allData) : {}) || {};
    const candidates = [
        subjGrid['Actual Age'],
        subjGrid['Age'],
        allData.SALES_GRID?.Subject?.['Actual Age'],
        allData.SALES_GRID?.Subject?.['Age'],
        allData['Sales Grid']?.Subject?.['Actual Age'],
        allData['Sales Grid']?.Subject?.['Age'],
        allData.Subject?.['Actual Age'],
        allData.Subject?.['Age'],
        allData.SUBJECT?.['Actual Age'],
        allData.SUBJECT?.['Age'],
        allData['Actual Age']
    ];

    for (const cand of candidates) {
        if (cand !== undefined && cand !== null && String(cand).trim() !== '') {
            const valStr = typeof cand === 'object' ? (cand.value ?? '') : String(cand);
            const trimmed = valStr.trim();
            if (trimmed.toLowerCase().includes('new')) return 0;
            const digits = trimmed.replace(/[^0-9]/g, '');
            if (digits) {
                const parsed = parseInt(digits, 10);
                if (!isNaN(parsed)) return parsed;
            }
        }
    }

    return null;
};

export const checkSubjectAgeConsistency = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let saleName = null;
    let actualAgeVal = null;
    let fieldPath = null;

    if (arg3 && typeof arg3 === 'object' && !arg3.hasOwnProperty('prototype') && !Array.isArray(arg3)) {
        allData = arg3;
        saleName = arg5;
        fieldPath = arg4;
        actualAgeVal = arg2;
    } else {
        allData = arg2;
        saleName = arg3;
        fieldPath = arg4;
    }

    if (!saleName && Array.isArray(fieldPath) && fieldPath.length > 0) {
        saleName = fieldPath[0];
    }

    if ((field !== 'Actual Age' && field !== 'Age') || !allData) return null;
    if (saleName && saleName !== 'Subject' && !String(saleName).toLowerCase().includes('subject')) return null;

    let actualAgeStr = String(actualAgeVal !== undefined && actualAgeVal !== null ? actualAgeVal : '').trim();
    if (!actualAgeStr) {
        const gridAge = getSubjectGridActualAge(allData);
        if (gridAge !== null) {
            actualAgeStr = String(gridAge);
        }
    }

    if (!actualAgeStr) return null;

    let actualAge = parseInt(actualAgeStr.replace(/[^0-9]/g, ''), 10);
    if (isNaN(actualAge) && actualAgeStr.toLowerCase().includes('new')) {
        actualAge = 0;
    }
    if (isNaN(actualAge)) return null;

    const asOfYear = getReconAsOfYear(allData);
    const yearBuilt = getYearBuiltFromImprovements(allData);

    if (asOfYear !== null && yearBuilt !== null) {
        const expectedAge = asOfYear - yearBuilt;
        if (actualAge !== expectedAge) {
            return {
                isError: true,
                message: `Subject Actual Age (${actualAge}) in Sales Grid should be ${expectedAge} (calculated as 'as of DATE' in recon section [${asOfYear}] minus Year Built in improvements section [${yearBuilt}]).`
            };
        }
    }

    // Rule i: Effective age should always be less than actual age
    const effectiveAge = getEffectiveAge(allData);
    if (effectiveAge !== null && !isNaN(effectiveAge)) {
        if (effectiveAge >= actualAge) {
            return {
                isError: true,
                message: `Effective Age (${effectiveAge}) must be less than Actual Age (${actualAge}).`
            };
        }
    }

    if (asOfYear !== null && yearBuilt !== null) {
        return {
            isMatch: true,
            message: `Subject Actual Age (${actualAge}) matches 'as of' date (${asOfYear}) minus Year Built (${yearBuilt}).`
        };
    }

    return { isMatch: true };
};

export const checkViewAdjustment = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let saleName = null;
    let textVal = null;

    if (arg3 && typeof arg3 === 'object' && !arg3.hasOwnProperty('prototype') && !Array.isArray(arg3)) {
        allData = arg3;
        saleName = arg5;
        textVal = arg2;
    } else {
        allData = arg2;
        saleName = arg3;
    }

    const isViewField = field === 'View';
    const isAdjustmentField = field === 'View Adjustment';

    if ((!isViewField && !isAdjustmentField) || !saleName || saleName === 'Subject' || !allData) return null;

    const subjGrid = getSubjectGridData(allData);
    const subjectView = String(
        subjGrid['View'] ||
        allData['View'] ||
        allData.Subject?.['View'] ||
        ''
    ).trim().toUpperCase();

    const compIndexMatch = String(saleName).match(/\d+/);
    const compIndex = compIndexMatch ? compIndexMatch[0] : '';

    let compView = '';
    if (isViewField && textVal !== null && textVal !== undefined) {
        compView = String(textVal).trim().toUpperCase();
    } else {
        compView = String(
            allData[saleName]?.['View'] ||
            (compIndex ? allData[`Comp ${compIndex} View`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} View`] : '') ||
            ''
        ).trim().toUpperCase();
    }

    let adjustmentStr = '';
    if (isAdjustmentField && textVal !== null && textVal !== undefined) {
        adjustmentStr = String(textVal).trim();
    } else {
        adjustmentStr = String(
            allData[saleName]?.['View Adjustment'] ||
            (compIndex ? allData[`Comp ${compIndex} View Adjustment`] : '') ||
            (compIndex ? allData[`Comparable ${compIndex} View Adjustment`] : '') ||
            ''
        ).trim();
    }

    if (!subjectView || !compView) return null;

    const adjustmentValue = parseAdjustmentValue(adjustmentStr);

    const normSubjectView = normalizeForCompare(subjectView);
    const normCompView = normalizeForCompare(compView);

    if (normCompView === normSubjectView) {
        if (adjustmentValue !== 0) {
            return { isError: true, message: `Warning: View is the same (${compView}), so no adjustment is required.` };
        }
    } else {
        if (!adjustmentStr) {
            return { isError: true, message: `Warning: View differs (Subject: '${subjectView}', Comp: '${compView}'), so an adjustment is required.` };
        }
    }
    return { isMatch: true };
};


export const getOpinionOfMarketValue = (allData) => {
    if (!allData || typeof allData !== 'object') return null;

    const possibleKeys = [
        "opinion of the market value, as defined, of the real property that is the subject of this report is $",
        "Final Value $",
        "Indicated Value by Sales Comparison Approach $",
        "Indicated Value by: Sales Comparison Approach $",
        "APPRAISED VALUE OF SUBJECT PROPERTY Appraised Value $",
        "APPRAISED VALUE OF SUBJECT PROPERTY $",
        "Opinion of Market Value",
        "Final Value",
        "Market Value"
    ];

    const sources = [
        allData.RECONCILIATION,
        allData.Reconciliation,
        allData.SALES_TRANSFER,
        allData.SALES_GRID,
        allData['Sales Grid'],
        allData.CERTIFICATION,
        allData.APPRAISER,
        allData.SUMMARY,
        allData.Subject,
        allData.SUBJECT,
        allData.clean_data?.Reconciliation,
        allData.clean_data?.['Sales Grid'],
        allData
    ];

    for (const src of sources) {
        if (!src || typeof src !== 'object') continue;
        for (const k of possibleKeys) {
            const val = src[k];
            if (val !== undefined && val !== null && String(val).trim() !== '') {
                const num = parseFloat(String(val).replace(/[^0-9.]/g, ''));
                if (!isNaN(num) && num > 0) return num;
            }
        }
        for (const [k, val] of Object.entries(src)) {
            if (k.toLowerCase().includes('opinion of the market value')) {
                if (val !== undefined && val !== null && String(val).trim() !== '') {
                    const num = parseFloat(String(val).replace(/[^0-9.]/g, ''));
                    if (!isNaN(num) && num > 0) return num;
                }
            }
        }
    }

    return null;
};

export const getComparableSalesPrices = (allData) => {
    const salePrices = [];
    const adjPrices = [];
    const compSaleDetails = [];
    const compAdjDetails = [];
    if (!allData || typeof allData !== 'object') {
        return { salePrices, adjPrices, compSaleDetails, compAdjDetails };
    }

    const seenComps = new Set();
    const processCompObj = (compObj, compIdentifier) => {
        if (!compObj || typeof compObj !== 'object' || Array.isArray(compObj)) return;
        if (compIdentifier && seenComps.has(compIdentifier)) return;
        if (compIdentifier) seenComps.add(compIdentifier);

        // Extract Sale Price
        const rawSale = compObj['Sale Price']
            ?? compObj['Sale Price $']
            ?? compObj['SalePrice']
            ?? compObj['Sale price']
            ?? compObj['SALE PRICE'];
        if (rawSale !== undefined && rawSale !== null && String(rawSale).trim() !== '') {
            const sNum = parseFloat(String(rawSale).replace(/[^0-9.]/g, ''));
            if (!isNaN(sNum) && sNum > 0) {
                salePrices.push(sNum);
                compSaleDetails.push({ name: compIdentifier || 'Comparable', price: sNum, raw: rawSale });
            }
        }

        // Extract Adjusted Sale Price of Comparable
        const rawAdj = compObj['Adjusted Sale Price of Comparable']
            ?? compObj['Adjusted Sale Price of Comparable $']
            ?? compObj['Adjusted Sale Price']
            ?? compObj['Adjusted Price']
            ?? compObj['Adjusted Price $']
            ?? compObj['AdjustedSalePrice']
            ?? compObj['Adjusted sale price of comparable']
            ?? compObj['ADJUSTED SALE PRICE OF COMPARABLE']
            ?? compObj['Indicated Value by Sales Comparison Approach $']
            ?? compObj['Indicated Value by Sales Comparison Approach']
            ?? compObj['Indicated Value by Sales Comparison']
            ?? compObj['Indicated Value'];
        if (rawAdj !== undefined && rawAdj !== null && String(rawAdj).trim() !== '') {
            const aNum = parseFloat(String(rawAdj).replace(/[^0-9.]/g, ''));
            if (!isNaN(aNum) && aNum > 0) {
                adjPrices.push(aNum);
                compAdjDetails.push({ name: compIdentifier || 'Comparable', price: aNum, raw: rawAdj });
            }
        }
    };

    // 1. Check top-level keys in allData first (user edits in UI are stored at top-level)
    Object.entries(allData).forEach(([key, val]) => {
        if (key.toLowerCase().trim() === 'subject') return;
        const match = key.match(/^(?:comparable(?:\s*sale)?|comp)[\s#]*(\d+)$/i);
        if (match && typeof val === 'object' && val !== null && !Array.isArray(val)) {
            const compId = `comp_${match[1]}`;
            processCompObj(val, compId);
        }
    });

    // 2. Check numbered comps 1 to 9 if not yet captured
    for (let i = 1; i <= 9; i++) {
        const compId = `comp_${i}`;
        if (!seenComps.has(compId)) {
            const compObj = allData[`COMPARABLE SALE #${i}`]
                || allData[`COMPARABLE SALE # ${i}`]
                || allData[`Comparable Sale #${i}`]
                || allData[`Comparable Sale ${i}`]
                || allData[`Comp ${i}`]
                || allData[`COMPARABLE #${i}`];
            if (compObj && typeof compObj === 'object') {
                processCompObj(compObj, compId);
            }
        }
    }

    // 3. Check SALES_GRID / Sales Grid / SALES_COMPARISON containers
    const gridContainers = [
        allData.SALES_GRID,
        allData['Sales Grid'],
        allData.SALES_COMPARISON,
        allData.clean_data?.['Sales Grid'],
        allData.clean_data?.SALES_GRID
    ];

    gridContainers.forEach(container => {
        if (container && typeof container === 'object') {
            Object.entries(container).forEach(([key, val]) => {
                if (key.toLowerCase().trim() === 'subject') return;
                const match = key.match(/(?:comparable(?:\s*sale)?|comp)[\s#]*(\d+)/i);
                const compId = match ? `comp_${match[1]}` : key;
                processCompObj(val, compId);
            });
        }
    });

    return { salePrices, adjPrices, compSaleDetails, compAdjDetails };
};

const _evaluateBracketing = (finalValue, prices, label = 'comparables', compDetails = []) => {
    if (!finalValue || !Array.isArray(prices) || prices.length === 0) {
        return { isBracketed: false, summary: 'No comparable prices available' };
    }

    const min = Math.min(...prices);
    const max = Math.max(...prices);

    const minPct = (((min - finalValue) / finalValue) * 100).toFixed(1);
    const maxPct = (((max - finalValue) / finalValue) * 100).toFixed(1);
    const minSign = Number(minPct) > 0 ? '+' : '';
    const maxSign = Number(maxPct) > 0 ? '+' : '';
    const rangeSummary = `Range: $${min.toLocaleString()} (${minSign}${minPct}%) to $${max.toLocaleString()} (${maxSign}${maxPct}%)`;

    // Simple bracketing check: at least one comp <= finalValue and at least one comp >= finalValue
    const isBracketed = (min <= finalValue && max >= finalValue);

    if (isBracketed) {
        return {
            isBracketed: true,
            isMatch: true,
            summary: rangeSummary
        };
    }

    if (min > finalValue) {
        return {
            isBracketed: false,
            isError: true,
            summary: `All ${label} are above Opinion of Market Value ($${finalValue.toLocaleString()}). Lowest is $${min.toLocaleString()} (${minSign}${minPct}%). ${rangeSummary}`
        };
    }

    return {
        isBracketed: false,
        isError: true,
        summary: `All ${label} are below Opinion of Market Value ($${finalValue.toLocaleString()}). Highest is $${max.toLocaleString()} (${maxSign}${maxPct}%). ${rangeSummary}`
    };
};

export const evaluateBracketing = _evaluateBracketing;
export const evaluateBracketing10to20 = _evaluateBracketing;

export const checkFinalValueBracketing = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let textVal = null;

    if (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) {
        allData = arg3;
        textVal = arg2;
    } else if (arg2 && typeof arg2 === 'object' && !Array.isArray(arg2)) {
        allData = arg2;
        textVal = null;
    } else if (typeof field === 'object' && field !== null && !Array.isArray(field)) {
        allData = field;
        field = 'opinion of the market value, as defined, of the real property that is the subject of this report is $';
    }

    if (!allData || typeof allData !== 'object') return null;

    const fieldLower = String(field || '').trim().toLowerCase();
    const isTargetField = !field ||
        fieldLower.includes('opinion of the market value') ||
        fieldLower === 'final value' ||
        fieldLower === 'final value $' ||
        fieldLower === 'indicated value by sales comparison approach $' ||
        fieldLower === 'indicated value by: sales comparison approach $' ||
        fieldLower === 'appraised value of subject property $';

    if (!isTargetField) return null;

    let finalValue = null;
    if (textVal !== null && textVal !== undefined && String(textVal).trim() !== '') {
        const parsed = parseFloat(String(textVal).replace(/[^0-9.]/g, ''));
        if (!isNaN(parsed) && parsed > 0) {
            finalValue = parsed;
        }
    }

    if (finalValue === null) {
        finalValue = getOpinionOfMarketValue(allData);
    }

    if (finalValue === null || isNaN(finalValue) || finalValue <= 0) {
        return null;
    }

    const { salePrices, adjPrices, compSaleDetails, compAdjDetails } = getComparableSalesPrices(allData);

    if (salePrices.length === 0 && adjPrices.length === 0) {
        return null;
    }

    const hasSale = salePrices.length > 0;
    const hasAdj = adjPrices.length > 0;

    const evalSale = _evaluateBracketing(finalValue, salePrices, 'Sale Price', compSaleDetails);
    const evalAdj = _evaluateBracketing(finalValue, adjPrices, 'Adjusted Sale Price of Comparable', compAdjDetails);

    const targetFieldName = (field && String(field).trim()) || "opinion of the market value, as defined, of the real property that is the subject of this report is $";
    const displayLabel = "Opinion of Market Value (Bracketing)";

    if (hasSale && hasAdj) {
        if (!evalAdj.isBracketed) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: targetFieldName,
                message: `${displayLabel}: $${finalValue.toLocaleString()} is unbracketed by Adjusted Sale Price of Comparable. ${evalAdj.summary}.`
            };
        }
        if (!evalSale.isBracketed) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: targetFieldName,
                message: `${displayLabel}: $${finalValue.toLocaleString()} is unbracketed by comparable Sale Price. ${evalSale.summary}.`
            };
        }
    } else if (hasAdj && !evalAdj.isBracketed) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: targetFieldName,
            message: `${displayLabel}: $${finalValue.toLocaleString()} is unbracketed by Adjusted Sale Price of Comparable. ${evalAdj.summary}.`
        };
    } else if (hasSale && !evalSale.isBracketed) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: targetFieldName,
            message: `${displayLabel}: $${finalValue.toLocaleString()} is unbracketed by comparable Sale Price. ${evalSale.summary}.`
        };
    }

    const details = [];
    if (hasAdj) details.push(`Adjusted: ${evalAdj.summary}`);
    if (hasSale) details.push(`Sale Price: ${evalSale.summary}`);

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: targetFieldName,
        message: `${displayLabel}: $${finalValue.toLocaleString()} is bracketed by comparable sales (${details.join('; ')}).`
    };
};

export const checkCompSalePriceBracketing = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!allData || typeof allData !== 'object') return null;
    if (saleName && String(saleName).toLowerCase() === 'subject') return null;

    const finalValue = getOpinionOfMarketValue(allData);
    if (!finalValue || isNaN(finalValue) || finalValue <= 0) return null;

    const compObj = (typeof getComparableGridData === 'function')
        ? getComparableGridData(allData, saleName)
        : (allData[saleName] || allData.SALES_GRID?.[saleName] || {});

    const rawSale = (textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
        ? textVal
        : (compObj['Sale Price'] ?? compObj['Sale Price $'] ?? '');

    if (rawSale === undefined || rawSale === null || String(rawSale).trim() === '') {
        return null;
    }

    const sNum = parseFloat(String(rawSale).replace(/[^0-9.]/g, ''));
    if (isNaN(sNum) || sNum <= 0) {
        return null;
    }

    const pct = ((sNum - finalValue) / finalValue) * 100;
    const sign = pct > 0 ? '+' : '';
    const compLabel = saleName || 'Comparable';

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Sale Price',
        message: `${compLabel} Sale Price ($${sNum.toLocaleString()}, ${sign}${pct.toFixed(1)}%) vs Opinion of Market Value ($${finalValue.toLocaleString()}).`
    };
};

export const checkCompAdjustedSalePriceBracketing = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!allData || typeof allData !== 'object') return null;
    if (saleName && String(saleName).toLowerCase() === 'subject') return null;

    const finalValue = getOpinionOfMarketValue(allData);
    if (!finalValue || isNaN(finalValue) || finalValue <= 0) return null;

    const compObj = (typeof getComparableGridData === 'function')
        ? getComparableGridData(allData, saleName)
        : (allData[saleName] || allData.SALES_GRID?.[saleName] || {});

    const rawAdj = (textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
        ? textVal
        : (compObj['Adjusted Sale Price of Comparable']
            ?? compObj['Adjusted Sale Price of Comparable $']
            ?? compObj['Adjusted Sale Price']
            ?? compObj['Adjusted Price']
            ?? compObj['Adjusted Price $']
            ?? compObj['AdjustedSalePrice']
            ?? compObj['Indicated Value by Sales Comparison Approach $']
            ?? compObj['Indicated Value by Sales Comparison Approach']
            ?? '');

    if (rawAdj === undefined || rawAdj === null || String(rawAdj).trim() === '') {
        return null;
    }

    const aNum = parseFloat(String(rawAdj).replace(/[^0-9.]/g, ''));
    if (isNaN(aNum) || aNum <= 0) {
        return null;
    }

    const pct = ((aNum - finalValue) / finalValue) * 100;
    const sign = pct > 0 ? '+' : '';
    const compLabel = saleName || 'Comparable';

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Adjusted Sale Price of Comparable',
        message: `${compLabel} Adjusted Sale Price ($${aNum.toLocaleString()}, ${sign}${pct.toFixed(1)}%) vs Opinion of Market Value ($${finalValue.toLocaleString()}).`
    };
};

export const getSubjectGLA = (allData, textVal) => {
    if (textVal !== null && textVal !== undefined && String(textVal).trim() !== '') {
        const val = parseAreaToSqFt(textVal);
        if (!isNaN(val) && val > 0) return val;
    }
    if (!allData || typeof allData !== 'object') return null;
    const subjGrid = (typeof getSubjectGridData === 'function') ? getSubjectGridData(allData) : (allData.Subject || {});
    const candidates = [
        subjGrid['Gross Living Area'],
        subjGrid['Gross Living Area (GLA)'],
        subjGrid['GLA'],
        allData.Subject?.['Gross Living Area'],
        allData.Subject?.['GLA'],
        allData.SUBJECT?.['Gross Living Area'],
        allData.SUBJECT?.['GLA'],
        allData.IMPROVEMENTS?.['Gross Living Area'],
        allData.Improvements?.['Gross Living Area'],
        allData.SKETCH?.['Gross Living Area'],
        allData.Sketch?.['Gross Living Area'],
        allData.clean_data?.['Sales Grid']?.Subject?.['Gross Living Area'],
        allData.clean_data?.SALES_GRID?.Subject?.['Gross Living Area']
    ];
    for (const c of candidates) {
        if (c !== undefined && c !== null && String(c).trim() !== '') {
            const val = parseAreaToSqFt(c);
            if (!isNaN(val) && val > 0) return val;
        }
    }
    return null;
};

export const getComparableGLAs = (allData) => {
    const glas = [];
    const compGlaDetails = [];
    if (!allData || typeof allData !== 'object') {
        return { glas, compGlaDetails };
    }

    const seenComps = new Set();
    const processCompObj = (compObj, compIdentifier) => {
        if (!compObj || typeof compObj !== 'object' || Array.isArray(compObj)) return;
        if (compIdentifier && seenComps.has(compIdentifier)) return;
        if (compIdentifier) seenComps.add(compIdentifier);

        const rawGla = compObj['Gross Living Area']
            ?? compObj['Gross Living Area (GLA)']
            ?? compObj['GLA']
            ?? compObj['GrossLivingArea']
            ?? compObj['GROSS LIVING AREA']
            ?? compObj['Total Gross Living Area'];
        if (rawGla !== undefined && rawGla !== null && String(rawGla).trim() !== '') {
            const gNum = parseAreaToSqFt(rawGla);
            if (!isNaN(gNum) && gNum > 0) {
                glas.push(gNum);
                compGlaDetails.push({ name: compIdentifier || 'Comparable', gla: gNum, raw: rawGla });
            }
        }
    };

    // 1. Check top-level keys in allData first
    Object.entries(allData).forEach(([key, val]) => {
        if (key.toLowerCase().trim() === 'subject') return;
        const match = key.match(/^(?:comparable(?:\s*sale)?|comp)[\s#]*(\d+)$/i);
        if (match && typeof val === 'object' && val !== null && !Array.isArray(val)) {
            const compId = `comp_${match[1]}`;
            processCompObj(val, compId);
        }
    });

    // 2. Check numbered comps 1 to 9 if not yet captured
    for (let i = 1; i <= 9; i++) {
        const compId = `comp_${i}`;
        if (!seenComps.has(compId)) {
            const compObj = allData[`COMPARABLE SALE #${i}`]
                || allData[`COMPARABLE SALE # ${i}`]
                || allData[`Comparable Sale #${i}`]
                || allData[`Comparable Sale ${i}`]
                || allData[`Comp ${i}`]
                || allData[`COMPARABLE #${i}`];
            if (compObj && typeof compObj === 'object') {
                processCompObj(compObj, compId);
            }
        }
    }

    // 3. Check SALES_GRID / Sales Grid / SALES_COMPARISON containers
    const gridContainers = [
        allData.SALES_GRID,
        allData['Sales Grid'],
        allData.SALES_COMPARISON,
        allData.clean_data?.['Sales Grid'],
        allData.clean_data?.SALES_GRID
    ];

    gridContainers.forEach(container => {
        if (container && typeof container === 'object') {
            Object.entries(container).forEach(([key, val]) => {
                if (key.toLowerCase().trim() === 'subject') return;
                const match = key.match(/(?:comparable(?:\s*sale)?|comp)[\s#]*(\d+)/i);
                const compId = match ? `comp_${match[1]}` : key;
                processCompObj(val, compId);
            });
        }
    });

    // 4. Check comparableSales array if present
    if (Array.isArray(allData.comparableSales)) {
        allData.comparableSales.forEach(saleName => {
            if (typeof saleName === 'string') {
                const compObj = (typeof getComparableGridData === 'function')
                    ? getComparableGridData(allData, saleName)
                    : (allData[saleName] || allData.SALES_GRID?.[saleName] || {});
                const match = saleName.match(/\d+/);
                const compId = match ? `comp_${match[0]}` : saleName;
                processCompObj(compObj, compId);
            }
        });
    }

    return { glas, compGlaDetails };
};

export const checkSubjectGLABracketing = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let textVal = null;

    if (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) {
        allData = arg3;
        textVal = arg2;
    } else if (arg2 && typeof arg2 === 'object' && !Array.isArray(arg2)) {
        allData = arg2;
        textVal = null;
    } else if (typeof field === 'object' && field !== null && !Array.isArray(field)) {
        allData = field;
    }

    if (!allData || typeof allData !== 'object') return null;

    const subjectGla = getSubjectGLA(allData, textVal);
    if (!subjectGla || isNaN(subjectGla) || subjectGla <= 0) {
        return null;
    }

    const { glas } = getComparableGLAs(allData);
    if (!Array.isArray(glas) || glas.length === 0) {
        return null;
    }

    const min = Math.min(...glas);
    const max = Math.max(...glas);

    const minPct = (((min - subjectGla) / subjectGla) * 100).toFixed(1);
    const maxPct = (((max - subjectGla) / subjectGla) * 100).toFixed(1);
    const minSign = Number(minPct) > 0 ? '+' : '';
    const maxSign = Number(maxPct) > 0 ? '+' : '';
    const rangeSummary = `Range: ${min.toLocaleString()} sq ft (${minSign}${minPct}%) to ${max.toLocaleString()} sq ft (${maxSign}${maxPct}%)`;

    const isBracketed = (min <= subjectGla && max >= subjectGla);

    if (isBracketed) {
        return {
            isBracketed: true,
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Gross Living Area',
            message: `Subject Gross Living Area (${subjectGla.toLocaleString()} sq ft) is bracketed by comparables (${rangeSummary}).`
        };
    }

    if (min > subjectGla) {
        return {
            isBracketed: false,
            isError: true,
            section: 'Sales Comparison',
            field: 'Gross Living Area',
            message: `Subject Gross Living Area (${subjectGla.toLocaleString()} sq ft) is unbracketed (all comparables are larger). Lowest is ${min.toLocaleString()} sq ft (${minSign}${minPct}%). ${rangeSummary}.`
        };
    }

    return {
        isBracketed: false,
        isError: true,
        section: 'Sales Comparison',
        field: 'Gross Living Area',
        message: `Subject Gross Living Area (${subjectGla.toLocaleString()} sq ft) is unbracketed (all comparables are smaller). Highest is ${max.toLocaleString()} sq ft (${maxSign}${maxPct}%). ${rangeSummary}.`
    };
};

export const checkCompGLABracketing = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!allData || typeof allData !== 'object') return null;
    if (saleName && String(saleName).toLowerCase() === 'subject') return null;

    const subjectGla = getSubjectGLA(allData);
    if (!subjectGla || isNaN(subjectGla) || subjectGla <= 0) return null;

    const compObj = (typeof getComparableGridData === 'function')
        ? getComparableGridData(allData, saleName)
        : (allData[saleName] || allData.SALES_GRID?.[saleName] || {});

    const rawGla = (textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
        ? textVal
        : (compObj['Gross Living Area']
            ?? compObj['Gross Living Area (GLA)']
            ?? compObj['GLA']
            ?? compObj['GrossLivingArea']
            ?? compObj['GROSS LIVING AREA']
            ?? '');

    if (rawGla === undefined || rawGla === null || String(rawGla).trim() === '') {
        return null;
    }

    const gNum = parseAreaToSqFt(rawGla);
    if (isNaN(gNum) || gNum <= 0) {
        return null;
    }

    const pct = ((gNum - subjectGla) / subjectGla) * 100;
    const sign = pct > 0 ? '+' : '';
    const numMatch = String(saleName || '').match(/\d+/);
    const compLabel = numMatch ? `Comp #${numMatch[0]}` : (saleName || 'Comparable');

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Gross Living Area',
        message: `${compLabel} Gross Living Area (${gNum.toLocaleString()} sq ft, ${sign}${pct.toFixed(1)}%) vs Subject Gross Living Area (${subjectGla.toLocaleString()} sq ft).`
    };
};

export const checkGrossLivingAreaBracketing = (field, arg2, arg3, arg4, arg5) => {
    const { saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isSubject = !saleName || String(saleName).toLowerCase() === 'subject' || (Array.isArray(arg4) && arg4.some(p => String(p).toLowerCase() === 'subject'));
    if (isSubject) {
        return checkSubjectGLABracketing(field, arg2, arg3, arg4, arg5);
    }
    return checkCompGLABracketing(field, arg2, arg3, arg4, arg5);
};

export const getSubjectSite = (allData, textVal) => {
    if (textVal !== null && textVal !== undefined && String(textVal).trim() !== '') {
        const val = parseAreaToSqFt(textVal);
        if (!isNaN(val) && val > 0) return val;
    }
    if (!allData || typeof allData !== 'object') return null;
    const subjGrid = (typeof getSubjectGridData === 'function') ? getSubjectGridData(allData) : (allData.Subject || {});
    const candidates = [
        subjGrid['Site'],
        subjGrid['Site Size'],
        subjGrid['Total Site Size'],
        allData.Subject?.['Site'],
        allData.Subject?.['Site Size'],
        allData.SUBJECT?.['Site'],
        allData.SUBJECT?.['Site Size'],
        allData.SITE?.['Total Site Size'],
        allData.SITE?.['Parcel Size'],
        allData.SITE?.['Area'],
        allData.Site?.['Total Site Size'],
        allData.clean_data?.['Sales Grid']?.Subject?.['Site'],
        allData.clean_data?.SALES_GRID?.Subject?.['Site']
    ];
    for (const c of candidates) {
        if (c !== undefined && c !== null && String(c).trim() !== '') {
            const val = parseAreaToSqFt(c);
            if (!isNaN(val) && val > 0) return val;
        }
    }
    return null;
};

export const getComparableSites = (allData) => {
    const sites = [];
    const compSiteDetails = [];
    if (!allData || typeof allData !== 'object') {
        return { sites, compSiteDetails };
    }

    const seenComps = new Set();
    const processCompObj = (compObj, compIdentifier) => {
        if (!compObj || typeof compObj !== 'object' || Array.isArray(compObj)) return;
        if (compIdentifier && seenComps.has(compIdentifier)) return;
        if (compIdentifier) seenComps.add(compIdentifier);

        const rawSite = compObj['Site']
            ?? compObj['Site Size']
            ?? compObj['Total Site Size']
            ?? compObj['SITE'];
        if (rawSite !== undefined && rawSite !== null && String(rawSite).trim() !== '') {
            const sNum = parseAreaToSqFt(rawSite);
            if (!isNaN(sNum) && sNum > 0) {
                sites.push(sNum);
                compSiteDetails.push({ name: compIdentifier || 'Comparable', site: sNum, raw: rawSite });
            }
        }
    };

    // 1. Check top-level keys in allData first
    Object.entries(allData).forEach(([key, val]) => {
        if (key.toLowerCase().trim() === 'subject') return;
        const match = key.match(/^(?:comparable(?:\s*sale)?|comp)[\s#]*(\d+)$/i);
        if (match && typeof val === 'object' && val !== null && !Array.isArray(val)) {
            const compId = `comp_${match[1]}`;
            processCompObj(val, compId);
        }
    });

    // 2. Check numbered comps 1 to 9 if not yet captured
    for (let i = 1; i <= 9; i++) {
        const compId = `comp_${i}`;
        if (!seenComps.has(compId)) {
            const compObj = allData[`COMPARABLE SALE #${i}`]
                || allData[`COMPARABLE SALE # ${i}`]
                || allData[`Comparable Sale #${i}`]
                || allData[`Comparable Sale ${i}`]
                || allData[`Comp ${i}`]
                || allData[`COMPARABLE #${i}`];
            if (compObj && typeof compObj === 'object') {
                processCompObj(compObj, compId);
            }
        }
    }

    // 3. Check SALES_GRID / Sales Grid / SALES_COMPARISON containers
    const gridContainers = [
        allData.SALES_GRID,
        allData['Sales Grid'],
        allData.SALES_COMPARISON,
        allData.clean_data?.['Sales Grid'],
        allData.clean_data?.SALES_GRID
    ];

    gridContainers.forEach(container => {
        if (container && typeof container === 'object') {
            Object.entries(container).forEach(([key, val]) => {
                if (key.toLowerCase().trim() === 'subject') return;
                const match = key.match(/(?:comparable(?:\s*sale)?|comp)[\s#]*(\d+)/i);
                const compId = match ? `comp_${match[1]}` : key;
                processCompObj(val, compId);
            });
        }
    });

    // 4. Check comparableSales array if present
    if (Array.isArray(allData.comparableSales)) {
        allData.comparableSales.forEach(saleName => {
            if (typeof saleName === 'string') {
                const compObj = (typeof getComparableGridData === 'function')
                    ? getComparableGridData(allData, saleName)
                    : (allData[saleName] || allData.SALES_GRID?.[saleName] || {});
                const match = saleName.match(/\d+/);
                const compId = match ? `comp_${match[0]}` : saleName;
                processCompObj(compObj, compId);
            }
        });
    }

    return { sites, compSiteDetails };
};

export const checkSubjectSiteBracketing = (field, arg2, arg3, arg4, arg5) => {
    let allData = null;
    let textVal = null;

    if (arg3 && typeof arg3 === 'object' && !Array.isArray(arg3)) {
        allData = arg3;
        textVal = arg2;
    } else if (arg2 && typeof arg2 === 'object' && !Array.isArray(arg2)) {
        allData = arg2;
        textVal = null;
    } else if (typeof field === 'object' && field !== null && !Array.isArray(field)) {
        allData = field;
    }

    if (!allData || typeof allData !== 'object') return null;

    const subjectSite = getSubjectSite(allData, textVal);
    if (!subjectSite || isNaN(subjectSite) || subjectSite <= 0) {
        return null;
    }

    const { sites } = getComparableSites(allData);
    if (!Array.isArray(sites) || sites.length === 0) {
        return null;
    }

    const min = Math.min(...sites);
    const max = Math.max(...sites);

    const minPct = (((min - subjectSite) / subjectSite) * 100).toFixed(1);
    const maxPct = (((max - subjectSite) / subjectSite) * 100).toFixed(1);
    const minSign = Number(minPct) > 0 ? '+' : '';
    const maxSign = Number(maxPct) > 0 ? '+' : '';
    const rangeSummary = `Range: ${min.toLocaleString()} sq ft (${minSign}${minPct}%) to ${max.toLocaleString()} sq ft (${maxSign}${maxPct}%)`;

    const isBracketed = (min <= subjectSite && max >= subjectSite);

    if (isBracketed) {
        return {
            isBracketed: true,
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Site',
            message: `Subject Site (${subjectSite.toLocaleString()} sq ft) is bracketed by comparables (${rangeSummary}).`
        };
    }

    if (min > subjectSite) {
        return {
            isBracketed: false,
            isError: true,
            section: 'Sales Comparison',
            field: 'Site',
            message: `Subject Site (${subjectSite.toLocaleString()} sq ft) is unbracketed (all comparables are larger). Lowest is ${min.toLocaleString()} sq ft (${minSign}${minPct}%). ${rangeSummary}.`
        };
    }

    return {
        isBracketed: false,
        isError: true,
        section: 'Sales Comparison',
        field: 'Site',
        message: `Subject Site (${subjectSite.toLocaleString()} sq ft) is unbracketed (all comparables are smaller). Highest is ${max.toLocaleString()} sq ft (${maxSign}${maxPct}%). ${rangeSummary}.`
    };
};

export const checkCompSiteBracketing = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!allData || typeof allData !== 'object') return null;
    if (saleName && String(saleName).toLowerCase() === 'subject') return null;

    const subjectSite = getSubjectSite(allData);
    if (!subjectSite || isNaN(subjectSite) || subjectSite <= 0) return null;

    const compObj = (typeof getComparableGridData === 'function')
        ? getComparableGridData(allData, saleName)
        : (allData[saleName] || allData.SALES_GRID?.[saleName] || {});

    const rawSite = (textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
        ? textVal
        : (compObj['Site']
            ?? compObj['Site Size']
            ?? compObj['Total Site Size']
            ?? compObj['SITE']
            ?? '');

    if (rawSite === undefined || rawSite === null || String(rawSite).trim() === '') {
        return null;
    }

    const sNum = parseAreaToSqFt(rawSite);
    if (isNaN(sNum) || sNum <= 0) {
        return null;
    }

    const pct = ((sNum - subjectSite) / subjectSite) * 100;
    const sign = pct > 0 ? '+' : '';
    const numMatch = String(saleName || '').match(/\d+/);
    const compLabel = numMatch ? `Comp #${numMatch[0]}` : (saleName || 'Comparable');

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Site',
        message: `${compLabel} Site (${sNum.toLocaleString()} sq ft, ${sign}${pct.toFixed(1)}%) vs Subject Site (${subjectSite.toLocaleString()} sq ft).`
    };
};

export const checkSiteBracketing = (field, arg2, arg3, arg4, arg5) => {
    const { saleName } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const isSubject = !saleName || String(saleName).toLowerCase() === 'subject' || (Array.isArray(arg4) && arg4.some(p => String(p).toLowerCase() === 'subject'));
    if (isSubject) {
        return checkSubjectSiteBracketing(field, arg2, arg3, arg4, arg5);
    }
    return checkCompSiteBracketing(field, arg2, arg3, arg4, arg5);
};

// ==========================================
// GARAGE / CARPORT VALIDATION & BRACKETING
// ==========================================

export const parseGarageGridString = (str) => {
    const raw = String(str ?? '').trim();
    if (!raw) {
        return {
            raw: '',
            isNone: true,
            isValidFormat: true,
            garage: { count: 0, type: null, exists: false },
            carport: { count: 0, type: null, exists: false },
            driveway: { count: 0, exists: false },
            totalCars: 0,
            totalCoveredCars: 0
        };
    }

    const s = raw.toLowerCase().replace(/,/g, ' ');

    if (/^(none|0|no\s*garage|n\/a|nog|-)\b/i.test(s) && !/\d+\s*(?:g|cp|dw)/i.test(s)) {
        return {
            raw,
            isNone: true,
            isValidFormat: true,
            garage: { count: 0, type: null, exists: false },
            carport: { count: 0, type: null, exists: false },
            driveway: { count: 0, exists: false },
            totalCars: 0,
            totalCoveredCars: 0
        };
    }

    let garageCount = 0;
    let garageType = null;
    let carportCount = 0;
    let carportType = null;
    let drivewayCount = 0;

    // 1. Garage: e.g. 2gd, 2ga, 2gbi, 1gb, 2g, 2 car detached, 2 car attached
    const gShortMatch = s.match(/(\d+)\s*g\s*(a|att|attached|d|det|detached|bi|b|builtin|built-in)?(?!\w*carport|\w*driveway)/i);
    if (gShortMatch) {
        garageCount = parseInt(gShortMatch[1], 10);
        const t = (gShortMatch[2] || '').toLowerCase();
        if (t.startsWith('d')) garageType = 'det';
        else if (t.startsWith('b')) garageType = 'builtin';
        else if (t.startsWith('a')) garageType = 'att';
    } else {
        const gLongMatch = s.match(/(\d+)\s*car\s*(attached|detached|built[\s-]?in)?\s*garage/i) ||
            s.match(/(attached|detached|built[\s-]?in)?\s*garage\s*(\d+)?/i);
        if (gLongMatch && (gLongMatch[1] || gLongMatch[2])) {
            const numPart = gLongMatch[1] && /\d+/.test(gLongMatch[1]) ? gLongMatch[1] : (gLongMatch[2] && /\d+/.test(gLongMatch[2]) ? gLongMatch[2] : '1');
            garageCount = parseInt(numPart.replace(/[^0-9]/g, '') || '1', 10);
            const strPart = (gLongMatch[1] && !/\d+/.test(gLongMatch[1]) ? gLongMatch[1] : (gLongMatch[2] && !/\d+/.test(gLongMatch[2]) ? gLongMatch[2] : '')).toLowerCase();
            if (strPart.includes('det')) garageType = 'det';
            else if (strPart.includes('built')) garageType = 'builtin';
            else if (strPart.includes('att')) garageType = 'att';
        }
    }

    // 2. Carport: e.g. 1cp, 1cpa, 1cpd, 1 car carport
    const cpMatch = s.match(/(\d+)\s*cp\s*(a|att|attached|d|det|detached|bi|b|builtin|built-in)?/i) ||
        s.match(/(\d+)\s*car\s*(attached|detached)?\s*carport/i) ||
        s.match(/carport\s*(\d+)?/i);
    if (cpMatch) {
        const numPart = cpMatch[1] ? cpMatch[1].replace(/[^0-9]/g, '') : '1';
        carportCount = parseInt(numPart || '1', 10);
        const t = (cpMatch[2] || '').toLowerCase();
        if (t.startsWith('d')) carportType = 'det';
        else if (t.startsWith('b')) carportType = 'builtin';
        else if (t.startsWith('a')) carportType = 'att';
    }

    // 3. Driveway: e.g. 1dw, 2dw, 2 car driveway
    const dwMatch = s.match(/(\d+)\s*dw\b/i) || s.match(/(\d+)\s*(?:car\s*)?driveway\b/i);
    if (dwMatch) {
        drivewayCount = parseInt(dwMatch[1].replace(/[^0-9]/g, '') || '0', 10);
    }

    const hasGarage = garageCount > 0;
    const hasCarport = carportCount > 0;
    const hasDriveway = drivewayCount > 0;
    const isValidFormat = hasGarage || hasCarport || hasDriveway;
    const isNone = false;

    return {
        raw,
        isNone,
        isValidFormat,
        garage: { count: garageCount, type: garageType, exists: hasGarage },
        carport: { count: carportCount, type: carportType, exists: hasCarport },
        driveway: { count: drivewayCount, exists: hasDriveway },
        totalCars: garageCount + carportCount + drivewayCount,
        totalCoveredCars: garageCount + carportCount
    };
};

export const getSubjectGarageGridData = (allData, textVal) => {
    if (textVal !== null && textVal !== undefined && String(textVal).trim() !== '') {
        const parsed = parseGarageGridString(String(textVal));
        if (parsed && (parsed.totalCars > 0 || parsed.isNone)) return parsed;
    }
    if (!allData || typeof allData !== 'object') return null;
    const root = allData;
    const sGrid = root.SALES_GRID || root['Sales Grid'] || root.sales_grid || {};
    const subjObj = sGrid.Subject || sGrid.SUBJECT || root.Subject || root.SUBJECT || {};
    const gridStr = subjObj['Garage/Carport'] || subjObj['Garage/Carport '] || subjObj['Garage'] || root['Garage/Carport'] || '';
    if (gridStr) {
        return parseGarageGridString(gridStr);
    }
    return null;
};

export const getComparableGarageGridData = (allData) => {
    if (!allData || typeof allData !== 'object') return [];
    const root = allData;
    const sGrid = root.SALES_GRID || root['Sales Grid'] || root.sales_grid || {};
    const comps = [];

    const compKeys = new Set();
    Object.keys(root).forEach(k => {
        if (/^(?:COMPARABLE(?:\s+SALE)?|COMP)[_\s#]*([0-9]+)/i.test(k)) compKeys.add(k);
    });
    Object.keys(sGrid).forEach(k => {
        if (/^(?:COMPARABLE(?:\s+SALE)?|COMP)[_\s#]*([0-9]+)/i.test(k)) compKeys.add(k);
    });

    const sortedKeys = Array.from(compKeys).sort((a, b) => {
        const numA = parseInt((a.match(/\d+/) || [0])[0], 10);
        const numB = parseInt((b.match(/\d+/) || [0])[0], 10);
        return numA - numB;
    });

    for (const key of sortedKeys) {
        const compObj = sGrid[key] || root[key];
        if (!compObj || typeof compObj !== 'object') continue;
        const gridStr = compObj['Garage/Carport'] || compObj['Garage/Carport '] || compObj['Garage'] || '';
        const adjStr = compObj['Garage/Carport Adjustment'] || compObj['Garage/Carport  Adjustment'] || compObj['Garage Adjustment'] || '';
        const parsed = parseGarageGridString(gridStr);
        comps.push({
            key,
            raw: gridStr,
            adjustmentRaw: adjStr,
            parsed
        });
    }

    return comps;
};

export const checkSubjectGarageGrid = (field, textVal, allData) => {
    if (!allData || typeof allData !== 'object') return null;

    const gridStr = String(textVal ?? '').trim();
    if (!gridStr) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: 'Garage/Carport',
            message: "Subject 'Garage/Carport' cannot be blank."
        };
    }

    const parsedGrid = parseGarageGridString(gridStr);

    if (!parsedGrid.isValidFormat && !parsedGrid.isNone) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: 'Garage/Carport',
            message: `Subject 'Garage/Carport' value '${gridStr}' is not a recognized UAD format (expected e.g. 2ga, 2gd, 1cp, 1dw, or None / 0).`
        };
    }

    const checkIsYes = (val) => {
        if (!val) return false;
        const s = String(val).trim().toLowerCase();
        return s === 'yes' || s === 'true' || s === '1' || s === 'checked' || s === 'x' || s === '[x]' || s === 'y';
    };

    const getImp = (...keys) => {
        for (const k of keys) {
            if (allData[k] !== undefined && allData[k] !== null && String(allData[k]).trim() !== '') return String(allData[k]).trim();
            if (allData.IMPROVEMENTS?.[k] !== undefined && allData.IMPROVEMENTS?.[k] !== null && String(allData.IMPROVEMENTS[k]).trim() !== '') return String(allData.IMPROVEMENTS[k]).trim();
            if (allData.Improvements?.[k] !== undefined && allData.Improvements?.[k] !== null && String(allData.Improvements[k]).trim() !== '') return String(allData.Improvements[k]).trim();
            if (allData.Subject?.[k] !== undefined && allData.Subject?.[k] !== null && String(allData.Subject[k]).trim() !== '') return String(allData.Subject[k]).trim();
        }
        return '';
    };

    const csVal = getImp('Car Storage', 'CAR STORAGE', 'Car Storage None', 'Vehicle Storage');
    const csNoneFlag = getImp('Car Storage None', 'Car Storage - None');
    const isNone = (
        csVal.toLowerCase().includes('none') ||
        checkIsYes(csNoneFlag) ||
        checkIsYes(allData['Car Storage None']) ||
        checkIsYes(allData.IMPROVEMENTS?.['Car Storage None'])
    );

    const isDriveChecked = csVal.toLowerCase().includes('driveway') || checkIsYes(allData['Driveway']) || checkIsYes(allData.IMPROVEMENTS?.['Driveway']);
    const isGarageChecked = csVal.toLowerCase().includes('garage') || checkIsYes(allData['Garage']) || checkIsYes(allData.IMPROVEMENTS?.['Garage']);
    const isCarportChecked = csVal.toLowerCase().includes('carport') || checkIsYes(allData['Carport']) || checkIsYes(allData.IMPROVEMENTS?.['Carport']);

    const driveCarsNum = parseInt(getImp('Driveway # of Cars', 'Driveway Cars', '# of Cars').replace(/[^0-9]/g, '') || '0', 10);
    const garageCarsNum = parseInt(getImp('Garage # of Cars', 'Garage Cars', 'Garage').replace(/[^0-9]/g, '') || '0', 10);
    const carportCarsNum = parseInt(getImp('Carport # of Cars', 'Carport Cars', 'Carport').replace(/[^0-9]/g, '') || '0', 10);

    const attTypeRaw = getImp('Att./Det./Built-in', 'Garage Att./Det./Built-in', 'Car Storage Att/Det', 'Garage Type', 'ATT./DET./BUILT-IN');
    const garDetFlag = getImp('Garage Detached', 'Garage Det');
    const garBuiltFlag = getImp('Garage Built-in', 'Garage Built-In', 'Garage Builtin');
    const garAttFlag = getImp('Garage Att.', 'Garage Att');

    let impAttachment = '';
    const combAtt = `${attTypeRaw} ${garAttFlag} ${garDetFlag} ${garBuiltFlag}`.toLowerCase();
    if (checkIsYes(garDetFlag) || /\b(?:det|detached)\b/i.test(combAtt)) impAttachment = 'det';
    else if (checkIsYes(garBuiltFlag) || /\b(?:built[\s-]?in|builtin)\b/i.test(combAtt)) impAttachment = 'builtin';
    else if (checkIsYes(garAttFlag) || /\b(?:att|attached)\b/i.test(combAtt)) impAttachment = 'att';

    // SCENARIO 1: Improvements is None
    if (isNone) {
        if (!parsedGrid.isNone && parsedGrid.totalCars > 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Garage/Carport',
                message: `Subject 'Garage/Carport' indicates '${gridStr}', but Improvements section marks Car Storage as 'None'. Please reconcile.`
            };
        }
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Garage/Carport',
            message: "Valid: Subject 'Garage/Carport' is 'None', consistent with Improvements section."
        };
    }

    // SCENARIO 2: Improvements has parking
    if (isGarageChecked && garageCarsNum > 0) {
        if (parsedGrid.garage.count !== garageCarsNum) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Garage/Carport',
                message: `Subject 'Garage/Carport' (${gridStr}) specifies ${parsedGrid.garage.count} garage car(s), but Improvements section specifies ${garageCarsNum}. Please reconcile.`
            };
        }
        if (impAttachment && parsedGrid.garage.type) {
            if (impAttachment === 'det' && parsedGrid.garage.type !== 'det') {
                return {
                    isError: true,
                    section: 'Sales Comparison',
                    field: 'Garage/Carport',
                    message: `Subject 'Garage/Carport' specifies attached ('a'), but Improvements indicates detached ('d'). Please reconcile.`
                };
            }
            if (impAttachment === 'att' && parsedGrid.garage.type !== 'att') {
                return {
                    isError: true,
                    section: 'Sales Comparison',
                    field: 'Garage/Carport',
                    message: `Subject 'Garage/Carport' specifies detached ('d'), but Improvements indicates attached ('a'). Please reconcile.`
                };
            }
        }
    }

    if (isCarportChecked && carportCarsNum > 0) {
        if (parsedGrid.carport.count !== carportCarsNum) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Garage/Carport',
                message: `Subject 'Garage/Carport' (${gridStr}) specifies ${parsedGrid.carport.count} carport car(s), but Improvements section specifies ${carportCarsNum}. Please reconcile.`
            };
        }
    }

    if (isDriveChecked && driveCarsNum > 0 && parsedGrid.driveway.exists) {
        if (parsedGrid.driveway.count !== driveCarsNum) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: 'Garage/Carport',
                message: `Subject 'Garage/Carport' (${gridStr}) specifies ${parsedGrid.driveway.count} driveway car(s), but Improvements section specifies ${driveCarsNum}. Please reconcile.`
            };
        }
    }

    const matchedParts = [];
    if (isGarageChecked) matchedParts.push(`${garageCarsNum} Car ${impAttachment === 'det' ? 'Detached' : (impAttachment === 'att' ? 'Attached' : '')} Garage`.trim());
    if (isCarportChecked) matchedParts.push(`${carportCarsNum} Car Carport`);
    if (isDriveChecked) matchedParts.push(`${driveCarsNum} Car Driveway`);

    return {
        isMatch: true,
        section: 'Sales Comparison',
        field: 'Garage/Carport',
        message: `Valid: Subject 'Garage/Carport' (${gridStr}) matches Improvements section (${matchedParts.join(', ')}).`
    };
};

export const checkGarageCarportBracketing = (field, arg2, arg3, arg4, arg5) => {
    if (Array.isArray(arg4) && arg4.some(p => /cost[_\s]*approach/i.test(String(p)))) return null;
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!allData || typeof allData !== 'object') return null;

    const isSubject = !saleName || String(saleName).toLowerCase() === 'subject' ||
        (Array.isArray(arg4) && arg4.some(p => String(p).toLowerCase() === 'subject'));
    if (!isSubject) return null;

    const subjectParsed = getSubjectGarageGridData(allData, textVal);
    if (!subjectParsed) return null;

    const comps = getComparableGarageGridData(allData);
    if (comps.length === 0) return null;

    const subjCovered = subjectParsed.totalCoveredCars;
    const compCovered = comps.map(c => c.parsed.totalCoveredCars).filter(n => !isNaN(n));
    if (compCovered.length === 0) return null;

    const minComp = Math.min(...compCovered);
    const maxComp = Math.max(...compCovered);

    if (subjCovered >= minComp && subjCovered <= maxComp) {
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: 'Garage/Carport',
            message: `Valid: Subject garage/carport (${subjectParsed.raw}) is bracketed by comps (${minComp} to ${maxComp} covered cars).`
        };
    }

    if (subjCovered > maxComp) {
        return {
            isWarning: true,
            section: 'Sales Comparison',
            field: 'Garage/Carport',
            message: `Subject garage/carport (${subjectParsed.raw}, ${subjCovered} cars) is unbracketed high (all comps have ${maxComp} or fewer covered cars).`
        };
    }

    return {
        isWarning: true,
        section: 'Sales Comparison',
        field: 'Garage/Carport',
        message: `Subject garage/carport (${subjectParsed.raw}, ${subjCovered} cars) is unbracketed low (all comps have ${minComp} or more covered cars).`
    };
};

export const checkGarageCarportAdjustment = (field, arg2, arg3, arg4, arg5) => {
    if (Array.isArray(arg4) && arg4.some(p => /cost[_\s]*approach/i.test(String(p)))) return null;
    let allData = null;
    let saleName = null;
    let textVal = null;
    let compData = null;
    let compIndex = null;
    let isSubject = false;

    // Check if called directly like (field, textVal, allData, compData, compIndex)
    if (arg4 && typeof arg4 === 'object' && !Array.isArray(arg4)) {
        allData = arg3;
        textVal = arg2;
        compData = arg4;
        compIndex = arg5 !== undefined ? String(arg5) : '1';
        saleName = `Comparable Sale # ${compIndex}`;
        isSubject = false;
    } else {
        const norm = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
        allData = norm.allData;
        saleName = norm.saleName;
        textVal = norm.textVal;

        isSubject = !saleName || String(saleName).toLowerCase() === 'subject' ||
            (Array.isArray(arg4) && arg4.some(p => String(p).toLowerCase() === 'subject'));

        if (!isSubject) {
            const numMatch = String(saleName).match(/\d+/);
            compIndex = numMatch ? numMatch[0] : '1';
            compData = (typeof getComparableGridData === 'function')
                ? getComparableGridData(allData, saleName)
                : (allData?.[saleName] || allData?.SALES_GRID?.[saleName] || {});
        }
    }

    if (isSubject || !compData) {
        return checkSubjectGarageGrid(field, textVal, allData);
    }

    const subjectParsed = getSubjectGarageGridData(allData);
    if (!subjectParsed) return null;

    const isAdjustmentField = field && field.toLowerCase().includes('adjustment');

    const compGridStr = (!isAdjustmentField && textVal !== null && textVal !== undefined && String(textVal).trim() !== '')
        ? String(textVal).trim()
        : String(compData['Garage/Carport'] || compData['Garage/Carport '] || compData['Garage'] || '').trim();

    const compParsed = parseGarageGridString(compGridStr);

    if (!compParsed.isValidFormat && !compParsed.isNone) {
        return {
            isError: true,
            section: 'Sales Comparison',
            field: isAdjustmentField ? 'Garage/Carport Adjustment' : 'Garage/Carport',
            message: `Comp #${compIndex} 'Garage/Carport' value '${compGridStr}' is not a recognized format (expected e.g. 2ga, 2gd, 1cp, 1dw, or None / 0).`
        };
    }

    const subjCars = subjectParsed.totalCoveredCars;
    const compCars = compParsed.totalCoveredCars;

    const adjRaw = String(
        isAdjustmentField
            ? (textVal !== null && textVal !== undefined && String(textVal).trim() !== '' ? textVal : (compData['Garage/Carport Adjustment'] ?? compData['Garage/Carport  Adjustment'] ?? compData['Garage Adjustment'] ?? ''))
            : (compData['Garage/Carport Adjustment'] ?? compData['Garage/Carport  Adjustment'] ?? compData['Garage Adjustment'] ?? '')
    ).trim();

    const parseAdjNum = (v) => {
        if (!v || v === '0' || v === '$0') return 0;
        const cleaned = String(v).replace(/[$,\s]/g, '');
        const n = parseFloat(cleaned);
        return isNaN(n) ? 0 : n;
    };

    const adjNum = parseAdjNum(adjRaw);
    const isAdjPresent = (
        adjRaw !== '' &&
        adjRaw !== '$' &&
        adjRaw !== '-' &&
        !isNaN(adjNum)
    );

    const isSameCapacity = (compCars === subjCars && compParsed.driveway.count === subjectParsed.driveway.count);
    const isMatchWithSubject = (subjectParsed.isNone && compParsed.isNone) ||
        (isSameCapacity && (subjectParsed.raw.toLowerCase() === compParsed.raw.toLowerCase() || compCars === subjCars));

    const compCap = compParsed.raw || (compParsed.isNone ? 'None' : '');
    const subjCap = subjectParsed.raw || (subjectParsed.isNone ? 'None' : '');

    if (!isMatchWithSubject && !isAdjPresent) {
        const reqSign = (compCars > subjCars || compParsed.driveway.count > subjectParsed.driveway.count)
            ? 'negative (-)'
            : 'positive (+)';
        return {
            isError: true,
            section: 'Sales Comparison',
            field: isAdjustmentField ? 'Garage/Carport Adjustment' : 'Garage/Carport',
            message: `Comp #${compIndex} Garage/Carport ('${compCap}') differs from Subject ('${subjCap}'), but no adjustment is present. A ${reqSign} adjustment is required.`
        };
    }

    if (!isMatchWithSubject && isAdjPresent) {
        const isSuperior = (compCars > subjCars || (compCars === subjCars && compParsed.driveway.count > subjectParsed.driveway.count));
        const isInferior = (compCars < subjCars || (compCars === subjCars && compParsed.driveway.count < subjectParsed.driveway.count));

        if (isSuperior && adjNum > 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: isAdjustmentField ? 'Garage/Carport Adjustment' : 'Garage/Carport',
                message: `Comp #${compIndex} has more garage/parking capacity (${compParsed.raw}) than Subject (${subjectParsed.raw}), but has a positive adjustment (${adjRaw}). Expected negative (-) adjustment.`
            };
        }

        if (isInferior && adjNum < 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: isAdjustmentField ? 'Garage/Carport Adjustment' : 'Garage/Carport',
                message: `Comp #${compIndex} has less garage/parking capacity (${compParsed.raw}) than Subject (${subjectParsed.raw}), but has a negative adjustment (${adjRaw}). Expected positive (+) adjustment.`
            };
        }

        if (adjNum === 0) {
            return {
                isMatch: true,
                section: 'Sales Comparison',
                field: isAdjustmentField ? 'Garage/Carport Adjustment' : 'Garage/Carport',
                message: `Valid: Comp #${compIndex} Garage/Carport differs from Subject (${compParsed.raw} vs Subject ${subjectParsed.raw}), validated with $0 adjustment.`
            };
        }

        const sign = adjNum > 0 ? `+$${adjNum.toLocaleString()}` : `-$${Math.abs(adjNum).toLocaleString()}`;
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: isAdjustmentField ? 'Garage/Carport Adjustment' : 'Garage/Carport',
            message: `Valid: Comp #${compIndex} Garage/Carport adjustment (${sign}) is consistent with capacity difference (${compParsed.raw} vs Subject ${subjectParsed.raw}).`
        };
    }

    if (isMatchWithSubject) {
        if (isAdjPresent && adjNum !== 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: isAdjustmentField ? 'Garage/Carport Adjustment' : 'Garage/Carport',
                message: `Comp #${compIndex} has the same garage capacity as Subject (${subjectParsed.raw}), but has an adjustment of ${adjRaw}. Expected $0 or blank.`
            };
        }
        const adjNote = isAdjustmentField ? '. Validated with $0 adjustment.' : '.';
        return {
            isMatch: true,
            section: 'Sales Comparison',
            field: isAdjustmentField ? 'Garage/Carport Adjustment' : 'Garage/Carport',
            message: `Valid: Comp #${compIndex} Garage/Carport has equal capacity to Subject (${subjCap})${adjNote}`
        };
    }

    return null;
};

export const checkExtraSalesGridFieldAdjustment = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    if (!allData || !field) return null;

    // Do not run on rental comparables / rent schedule
    if (saleName && (String(saleName).toLowerCase().includes('rental') || String(saleName).toLowerCase().includes('rent'))) {
        return null;
    }
    if (Array.isArray(arg4) && arg4.some(p => typeof p === 'string' && (p.toLowerCase().includes('rental') || p.toLowerCase().includes('rent')))) {
        return null;
    }

    // 1. Gather all custom / extra row candidates
    const customRows = [
        ...(Array.isArray(allData?.sales_grid_custom_rows) ? allData.sales_grid_custom_rows : []),
        ...(Array.isArray(allData?.SALES_GRID?.sales_grid_custom_rows) ? allData.SALES_GRID.sales_grid_custom_rows : []),
        ...(Array.isArray(allData?.SALES_GRID?.custom_rows) ? allData.SALES_GRID.custom_rows : []),
        ...(Array.isArray(allData?.['Sales Grid']?.sales_grid_custom_rows) ? allData['Sales Grid'].sales_grid_custom_rows : []),
        ...(Array.isArray(allData?.['Sales Grid']?.custom_rows) ? allData['Sales Grid'].custom_rows : []),
        ...(Array.isArray(allData?.salesGridRows) ? allData.salesGridRows : []),
        ...(Array.isArray(allData?.SALES_GRID?.salesGridRows) ? allData.SALES_GRID.salesGridRows : []),
        { label: "Fireplace (s), etc.", valueKey: "Fireplace (s), etc.", adjustmentKey: "Fireplace (s), etc. Adjustment" },
        { label: "Fence, Pool, etc.", valueKey: "Fence, Pool, etc.", adjustmentKey: "Fence, Pool, etc. Adjustment" },
        { label: "Other", valueKey: "Other", adjustmentKey: "Other Adjustment" },
        { label: "ADU", valueKey: "ADU", adjustmentKey: "ADU Adjustment" },
        { label: "Woodstove", valueKey: "Woodstove", adjustmentKey: "Woodstove Adjustment" },
        { label: "Additional Description", valueKey: "Additional Description", adjustmentKey: "Additional Adjustment" },
    ];

    const fieldStr = String(field).trim();
    const fieldLower = fieldStr.toLowerCase();

    // 2. Determine featureKey, adjKey, and isAdjField
    let featureKey = '';
    let adjKey = '';
    let isAdjField = false;

    // Check against custom rows
    for (const r of customRows) {
        if (!r) continue;
        const rLabel = String(r.label || '').trim();
        const rValKey = String(r.valueKey || rLabel).trim();
        const rAdjKey = String(r.adjustmentKey || `${rValKey} Adjustment`).trim();

        if (
            rAdjKey.toLowerCase() === fieldLower ||
            `${rValKey} adjustment`.toLowerCase() === fieldLower ||
            `${rLabel} adjustment`.toLowerCase() === fieldLower ||
            `${rValKey} adj`.toLowerCase() === fieldLower
        ) {
            featureKey = rValKey;
            adjKey = rAdjKey;
            isAdjField = true;
            break;
        } else if (rValKey.toLowerCase() === fieldLower || rLabel.toLowerCase() === fieldLower) {
            featureKey = rValKey;
            adjKey = rAdjKey;
            isAdjField = false;
            break;
        }
    }

    // If not matched from customRows, derive by convention
    if (!featureKey) {
        if (fieldLower.endsWith(' adjustment') || fieldLower.endsWith(' adj')) {
            isAdjField = true;
            featureKey = fieldStr.replace(/\s*(?:adjustment|adj)\s*$/i, '').trim();
            adjKey = fieldStr;
        } else {
            isAdjField = false;
            featureKey = fieldStr;
            adjKey = `${fieldStr} Adjustment`;
        }
    }

    // Standardize well-known custom names
    const fLower = featureKey.toLowerCase();
    if (fLower === 'additional' || fLower === 'additional description') {
        featureKey = 'Additional Description';
        adjKey = 'Additional Adjustment';
    } else if (fLower === 'other') {
        featureKey = 'Other';
        adjKey = 'Other Adjustment';
    } else if (fLower === 'fireplace' || fLower === 'fireplace(s)') {
        featureKey = 'Fireplace (s), etc.';
        adjKey = 'Fireplace (s), etc. Adjustment';
    } else if (fLower === 'fence/pool' || fLower === 'fence' || fLower === 'pool') {
        featureKey = 'Fence, Pool, etc.';
        adjKey = 'Fence, Pool, etc. Adjustment';
    }

    // 3. Helper to find a value from an object using multiple key variations
    const getValFromObj = (obj, targetKey, targetAdjKey = null) => {
        if (!obj || typeof obj !== 'object') return '';
        if (obj[targetKey] !== undefined && obj[targetKey] !== null) return String(obj[targetKey]).trim();
        const targetLower = targetKey.toLowerCase();
        for (const [k, v] of Object.entries(obj)) {
            if (k.trim().toLowerCase() === targetLower) {
                if (v !== undefined && v !== null) return String(v).trim();
            }
        }
        if (targetAdjKey) {
            const adjLower = targetAdjKey.toLowerCase();
            for (const [k, v] of Object.entries(obj)) {
                if (k.trim().toLowerCase() === adjLower) {
                    if (v !== undefined && v !== null) return String(v).trim();
                }
            }
        }
        return '';
    };

    // 4. Extract Subject value
    const subjGrid = getSubjectGridData(allData);
    let subjectVal = getValFromObj(subjGrid, featureKey);
    if (!subjectVal) subjectVal = getValFromObj(allData?.Subject, featureKey);
    if (!subjectVal) subjectVal = getValFromObj(allData?.SUBJECT, featureKey);
    if (!subjectVal) subjectVal = getValFromObj(allData?.SALES_GRID?.Subject, featureKey);
    if (!subjectVal) subjectVal = getValFromObj(allData?.['Sales Grid']?.Subject, featureKey);
    if (!subjectVal) subjectVal = getValFromObj(allData?.sales_grid?.Subject, featureKey);
    if (!subjectVal) subjectVal = getValFromObj(allData, featureKey);
    if (!subjectVal) subjectVal = getValFromObj(allData, `Subject ${featureKey}`);

    // If validating Subject column directly
    if (saleName === 'Subject') {
        if (isAdjField) return null;
        const currentText = textVal !== null && textVal !== undefined ? String(textVal).trim() : subjectVal;
        if (currentText) {
            return {
                isMatch: true,
                section: 'Sales Comparison',
                field: featureKey,
                message: `Subject ${featureKey} value is '${currentText}'.`
            };
        }
        return null;
    }

    // 5. Extract Comparable value and adjustment
    const compGrid = getComparableGridData(allData, saleName);
    const compRawObj = (allData && saleName && allData[saleName]) || {};

    let compVal = '';
    if (!isAdjField && textVal !== null && textVal !== undefined) {
        compVal = String(textVal).trim();
    } else {
        compVal = getValFromObj(compGrid, featureKey) || getValFromObj(compRawObj, featureKey);
        if (!compVal && featureKey.includes('(')) {
            const shortKey = featureKey.split('(')[0].trim();
            compVal = getValFromObj(compGrid, shortKey) || getValFromObj(compRawObj, shortKey);
        }
    }

    let adjVal = '';
    if (isAdjField && textVal !== null && textVal !== undefined) {
        adjVal = String(textVal).trim();
    } else {
        adjVal = getValFromObj(compGrid, adjKey, `${featureKey} Adjustment`) ||
            getValFromObj(compRawObj, adjKey, `${featureKey} Adjustment`) ||
            getValFromObj(compGrid, `${featureKey} Adj`) ||
            getValFromObj(compRawObj, `${featureKey} Adj`);
    }

    // If completely empty across Subject and Comp, skip
    if (!subjectVal && !compVal && !adjVal) {
        return null;
    }

    // 6. Compare Subject and Comparable values
    const isValMatch = (v1, v2) => {
        const s1 = String(v1 || '').trim();
        const s2 = String(v2 || '').trim();
        if (!s1 && !s2) return true;
        if (!s1 || !s2) return false;
        if (normalizeForCompare(s1) === normalizeForCompare(s2)) return true;
        const isNone1 = /^(none|na|n\/a|no|-|0)$/i.test(s1);
        const isNone2 = /^(none|na|n\/a|no|-|0)$/i.test(s2);
        if (isNone1 && isNone2) return true;
        return false;
    };

    const valuesMatch = isValMatch(subjectVal, compVal);

    const isAdjPresent = (adj) => {
        if (adj === null || adj === undefined) return false;
        const s = String(adj).trim();
        if (!s || s === '-' || s.toLowerCase() === 'n/a') return false;
        return true;
    };

    const adjPresent = isAdjPresent(adjVal);
    const adjNum = parseAdjustmentValue(adjVal);

    const compDisplay = saleName || 'Comparable';

    // 7. Validation Logic
    if (!valuesMatch) {
        // Comparable value does NOT match Subject value -> Adjustment is required!
        if (!adjPresent) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: isAdjField ? adjKey : featureKey,
                message: `${featureKey} differs from Subject (Subject: '${subjectVal || 'None'}', ${compDisplay}: '${compVal || 'None'}'), but no adjustment is present. An adjustment is required.`
            };
        } else {
            return {
                isMatch: true,
                section: 'Sales Comparison',
                field: isAdjField ? adjKey : featureKey,
                message: `Valid: ${featureKey} differs from Subject (Subject: '${subjectVal || 'None'}', ${compDisplay}: '${compVal || 'None'}'), and adjustment of ${adjVal} is present.`
            };
        }
    } else {
        // Comparable value MATCHES Subject value -> No adjustment is needed!
        if (adjPresent && adjNum !== 0) {
            return {
                isError: true,
                section: 'Sales Comparison',
                field: isAdjField ? adjKey : featureKey,
                message: `Warning: ${featureKey} is the same as Subject (${compVal || subjectVal || 'None'}), but an adjustment of '${adjVal}' is present. Expected $0 or blank.`
            };
        } else {
            return {
                isMatch: true,
                section: 'Sales Comparison',
                field: isAdjField ? adjKey : featureKey,
                message: `Valid: ${featureKey} matches Subject (${compVal || subjectVal || 'None'}).`
            };
        }
    }
};

export const checkCustomSalesGridAdjustment = checkExtraSalesGridFieldAdjustment;
export const checkOtherSalesGridAdjustment = checkExtraSalesGridFieldAdjustment;

export const checkVerificationSources = (field, arg2, arg3, arg4, arg5) => {
    const { allData, saleName, textVal } = normalizeCheckArgs(field, arg2, arg3, arg4, arg5);
    const fieldStr = String(field || '').trim();
    if (!/^verification source/i.test(fieldStr)) return null;

    // Do not run on rental comparables / rent schedule
    if (saleName && (String(saleName).toLowerCase().includes('rental') || String(saleName).toLowerCase().includes('rent'))) {
        return null;
    }

    let val = '';
    if (textVal !== null && textVal !== undefined) {
        val = typeof textVal === 'object' ? (textVal.value ?? textVal.text ?? '') : textVal;
    }

    if ((val === '' || val === null || val === undefined) && allData && saleName) {
        if (saleName === 'Subject') {
            const subjGrid = getSubjectGridData(allData);
            val = subjGrid[fieldStr] || subjGrid['Verification Source(s)'] || subjGrid['Verification Source'] || subjGrid['Verification Sources'] ||
                allData.Subject?.[fieldStr] || allData.Subject?.['Verification Source(s)'] || allData.Subject?.['Verification Source'] || allData.Subject?.['Verification Sources'] ||
                allData['Verification Source(s)'] || allData['Verification Source'] || '';
        } else {
            const compGrid = getComparableGridData(allData, saleName);
            val = compGrid[fieldStr] || compGrid['Verification Source(s)'] || compGrid['Verification Source'] || compGrid['Verification Sources'] || '';
        }
    }

    const str = String(val ?? '').trim();
    const isBlank = !str || str === '-' || str === '--' || str.toLowerCase() === 'n/a' || str.toLowerCase() === 'none';

    const prefix = saleName && saleName !== 'Subject' ? `${saleName} ` : (saleName === 'Subject' ? 'Subject ' : '');

    if (isBlank) {
        return {
            isError: true,
            skipBlankFilter: true,
            section: 'Sales Comparison',
            field: fieldStr || 'Verification Source(s)',
            message: `${prefix}'Verification Source(s)' must not be blank.`
        };
    }

    return {
        isMatch: true,
        skipBlankFilter: true,
        section: 'Sales Comparison',
        field: fieldStr || 'Verification Source(s)',
        message: `Valid: ${prefix}'Verification Source(s)' is present ('${str}').`
    };
};

export const checkVerificationSource = checkVerificationSources;



