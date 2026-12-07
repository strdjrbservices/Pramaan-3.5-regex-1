const normalizeStr = (val) => String(val || '').trim().toLowerCase();

const normalizeAddress = (addr) =>
    String(addr || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

const parseNum = (val) => {
    if (val === undefined || val === null || String(val).trim() === '') return null;
    const cleaned = String(val).replace(/[^0-9.-]+/g, '');
    const n = parseFloat(cleaned);
    return isNaN(n) ? null : n;
};

export const is1025Form = (allData, selectedFormType) => {
    const raw = String(
        selectedFormType ||
        allData?.selectedFormType ||
        allData?.formType ||
        allData?.['Form Type'] ||
        allData?.['From Type'] ||
        allData?.Subject?.['Form Type'] ||
        allData?.clean_data?.formType ||
        allData?.clean_data?.['Form Type'] ||
        ''
    ).toLowerCase();
    return raw.includes('1025') || raw.includes('small residential');
};

const getActiveRentalComps = (allData) => {
    const comps = [];
    for (let i = 1; i <= 9; i++) {
        const key = `COMPARABLE Rental No #${i}`;
        const c =
            allData?.[key] ||
            allData?.[`COMPARABLE Rental No. #${i}`] ||
            allData?.[`Comparable Rental No #${i}`] ||
            allData?.['Comparable Rental Data']?.[key] ||
            allData?.['Comparable Rental Data']?.[`Rental ${i}`] ||
            allData?.clean_data?.['Comparable Rental Data']?.[key] ||
            allData?.[`Rental ${i}`];
        if (c && typeof c === 'object' && (c.Address || c['Current Monthly Rent'] || c['Gross Building Area'])) {
            comps.push({ name: key, index: i, data: c });
        }
    }
    return comps;
};

const getActiveSalesComps = (allData) => {
    const comps = [];
    for (let i = 1; i <= 9; i++) {
        const key = `COMPARABLE SALE #${i}`;
        const c =
            allData?.[key] ||
            allData?.SALES_GRID?.[key] ||
            allData?.['Sales Grid']?.[key];
        if (c && typeof c === 'object' && (c.Address || c['Sale Price'])) {
            comps.push({ name: key, index: i, data: c });
        }
    }
    return comps;
};

// Rule 2: All rental comps must be multi-unit properties (if SFR, verify supporting comment)
export const check1025RentalCompsMultiUnit = (field, text, allData, path, saleName) => {
    if (!is1025Form(allData)) return null;
    const comps = getActiveRentalComps(allData);
    if (comps.length === 0) return null;

    const targetComps = saleName
        ? comps.filter((c) => c.name === saleName)
        : comps;
    if (targetComps.length === 0) return null;

    const rentalComment = String(
        allData?.['Rental Data Analysis Comment'] ||
        allData?.['Comparable Rental Data']?.['Rental Data Analysis Comment'] ||
        ''
    ).trim();

    for (const comp of targetComps) {
        const d = comp.data;
        const unitSizes = [1, 2, 3, 4].filter(
            (u) =>
                d[`Unit Breakdown Rm Count Tot Unit # ${u}`] ||
                d[`Unit Breakdown Size Unit # ${u}`] ||
                d[`Unit Breakdown Monthly Rent Unit # ${u}`]
        );
        const rawUnits = parseNum(d['Number of Units'] || d['Units']);
        const propTypeStr = normalizeStr(d['Property Type'] || d['Design (Style)'] || d['Type'] || '');
        const isExplicitSfr =
            propTypeStr.includes('sfr') ||
            propTypeStr.includes('single family') ||
            propTypeStr.includes('1 unit') ||
            propTypeStr.includes('one unit') ||
            rawUnits === 1 ||
            (unitSizes.length === 1 && !d['Unit Breakdown Rm Count Tot Unit # 2']);

        if (isExplicitSfr) {
            if (rentalComment && /sfr|single[- ]?family|1[- ]?unit|one[- ]?unit|rental comp/i.test(rentalComment)) {
                return {
                    isMatch: true,
                    message: `${comp.name} appears to be SFR/1-unit, and supporting commentary is provided.`
                };
            }
            return {
                isError: true,
                message: `Form 1025: ${comp.name} appears to be a single-family (SFR) property instead of multi-unit. Please check & verify supporting commentary in Rental Data Analysis.`
            };
        }
    }
    return { isMatch: true };
};

// Rule 3: If subject is in rent control, all rental comps must be rent control
export const check1025RentControlConsistency = (field, text, allData) => {
    if (!is1025Form(allData)) return null;
    if (field && field !== 'Rent Control') return null;

    const subjRentControl = normalizeStr(
        allData?.Subject?.['Rent Control'] ||
        allData?.['Subject Rental']?.['Rent Control'] ||
        allData?.['Comparable Rental Data']?.['Subject Rental']?.['Rent Control'] ||
        ''
    );

    const subjectHasRentControl =
        subjRentControl === 'yes' ||
        subjRentControl === 'true' ||
        subjRentControl.includes('rent control');

    if (!subjectHasRentControl) return null;

    const comps = getActiveRentalComps(allData);
    const nonRentControl = [];
    for (const comp of comps) {
        const rc = normalizeStr(comp.data['Rent Control']);
        if (!rc || rc === 'no' || rc === 'none' || rc === 'n/a') {
            nonRentControl.push(comp.name);
        }
    }

    if (nonRentControl.length > 0) {
        return {
            isError: true,
            message: `Subject is under Rent Control, so all rental comps must also be Rent Control. Missing/No on: ${nonRentControl.join(', ')}.`
        };
    }
    return { isMatch: true };
};

// Rule 4: Opinion of market rent of all units must be completed in Subject Rent Schedule
// (Comment on lease data and Actual Rents may be blank or completed)
export const check1025SubjectRentScheduleMarketRent = (field, text, allData) => {
    if (!is1025Form(allData)) return null;

    const subjRent = allData?.SUBJECT_RENT_SCHEDULE || allData?.['Subject Rent Schedule'] || {};
    const rawUnits = parseNum(
        allData?.Subject?.['Number of Units'] ||
        allData?.IMPROVEMENTS?.Units ||
        allData?.Units
    );
    const unitCount = rawUnits && rawUnits >= 2 && rawUnits <= 4 ? Math.min(4, Math.round(rawUnits)) : 2;

    const missingUnits = [];
    for (let u = 1; u <= unitCount; u++) {
        const unfurn = subjRent[`Opinion Of Market Rent Unit # ${u} Per Unit Unfurnished`];
        const furn = subjRent[`Opinion Of Market Rent Unit # ${u} Per Unit Furnished`];
        const total = subjRent[`Opinion Of Market Rent Unit # ${u} Total Rents`];
        if (!String(unfurn || '').trim() && !String(furn || '').trim() && !String(total || '').trim()) {
            missingUnits.push(`Unit #${u}`);
        }
    }

    if (missingUnits.length > 0) {
        return {
            isError: true,
            message: `Form 1025: Opinion of Market Rent must be completed for all subject units in Subject Rent Schedule (missing: ${missingUnits.join(', ')}). Actual Rents and Comment on lease data may be blank or completed.`
        };
    }
    return { isMatch: true };
};

// Rule 5: All photos and sketches must have unit# labels (unit#1, unit#2, unit#3, unit#4)
export const check1025PhotoAndSketchUnitLabels = (field, text, allData) => {
    if (!is1025Form(allData)) return null;
    const photos = allData?.extracted_photos || allData?.EXTRACTED_PHOTOS || [];
    if (!Array.isArray(photos) || photos.length === 0) return null;

    const unitLabelRegex = /unit\s*#?\s*[1-4]/i;
    const unlabeled = photos.filter((p) => {
        const label = String(p?.label || p?.caption || p?.title || '');
        const isUnitPhotoOrSketch = /interior|bedroom|bath|kitchen|living|sketch|floor\s*plan|unit/i.test(label);
        return isUnitPhotoOrSketch && !unitLabelRegex.test(label);
    });

    if (unlabeled.length > 0) {
        return {
            isError: true,
            message: `Form 1025: All unit photos and sketches must include unit# labels (e.g., unit#1, unit#2, unit#3, unit#4).`
        };
    }
    return { isMatch: true };
};

// Rule 6: On 1025 reports, Final Market Value may differ from Sales Comparison Approach if appraiser includes a comment
export const check1025FinalMarketValueVsSalesComparison = (field, text, allData) => {
    if (!is1025Form(allData)) return null;

    const salesVal = parseNum(
        allData?.SALES_TRANSFER?.['Indicated Value by Sales Comparison Approach $'] ||
        allData?.SALES_GRID?.['Indicated Value by Sales Comparison Approach $'] ||
        allData?.['Indicated Value by Sales Comparison Approach $'] ||
        allData?.RECONCILIATION?.['Indicated Value by: Sales Comparison Approach $'] ||
        allData?.['Indicated Value by: Sales Comparison Approach $']
    );
    const finalVal = parseNum(
        allData?.RECONCILIATION?.['opinion of the market value, as defined, of the real property that is the subject of this report is $'] ||
        allData?.['opinion of the market value, as defined, of the real property that is the subject of this report is $'] ||
        allData?.['Opinion of Market Value']
    );

    if (salesVal === null || finalVal === null) return null;
    if (salesVal === finalVal) return { isMatch: true };

    const reconComments = String(
        allData?.RECONCILIATION?.['Reconciliation Comments'] ||
        allData?.RECONCILIATION?.['Comments'] ||
        allData?.INCOME_APPROACH?.['Summary of Income Approach (including support for market rent and GRM) '] ||
        allData?.['Summary of Sales Comparison Approach'] ||
        ''
    ).trim();

    if (reconComments.length > 0) {
        return {
            isMatch: true,
            message: `Form 1025: Final Market Value ($${finalVal.toLocaleString()}) differs from Sales Comparison Approach ($${salesVal.toLocaleString()}), and appraiser commentary is present.`
        };
    }

    return {
        isError: true,
        message: `Form 1025: Final Market Value ($${finalVal.toLocaleString()}) does not match Sales Comparison Approach ($${salesVal.toLocaleString()}). Verify appraiser reconciliation comment is included or escalate if unsure.`
    };
};

// Rule 9: If Form 216 is included, match Expiration date, actual rent, and market rent to Subject Rent Schedule
export const check1025Form216Match = (field, text, allData) => {
    if (!is1025Form(allData)) return null;
    const form216 = allData?.['216'] || allData?.FORM_216 || allData?.['Operating Income Statement'];
    if (!form216 || typeof form216 !== 'object') return null;

    const subjRent = allData?.SUBJECT_RENT_SCHEDULE || allData?.['Subject Rent Schedule'] || {};
    const mismatches = [];

    const actual216 = parseNum(form216['Total Actual Monthly Rent'] || form216['Actual Rent']);
    const actualSched = parseNum(subjRent['Total Actual Monthly Rent']);
    if (actual216 !== null && actualSched !== null && actual216 !== actualSched) {
        mismatches.push(`Actual Rent (216: $${actual216} vs Rent Schedule: $${actualSched})`);
    }

    const market216 = parseNum(form216['Total Estimated Monthly Income'] || form216['Total Gross Monthly Rent'] || form216['Market Rent']);
    const marketSched = parseNum(subjRent['Total Gross Monthly Rent'] || subjRent['Total Estimated Monthly Income']);
    if (market216 !== null && marketSched !== null && market216 !== marketSched) {
        mismatches.push(`Market Rent (216: $${market216} vs Rent Schedule: $${marketSched})`);
    }

    if (mismatches.length > 0) {
        return {
            isError: true,
            message: `Form 216 mismatch with Subject Rent Schedule: ${mismatches.join('; ')}.`
        };
    }
    return { isMatch: true };
};

// Rules 10 & 11: If rental & sale comps use the same property, Location, Actual Age, Condition, GBA must match (and require separate photos & map pins)
export const check1025SameCompDetailsMatch = (field, text, allData) => {
    if (!is1025Form(allData)) return null;
    const rentalComps = getActiveRentalComps(allData);
    const salesComps = getActiveSalesComps(allData);
    if (rentalComps.length === 0 || salesComps.length === 0) return null;

    const fieldsToMatch = ['Location', 'Actual Age', 'Condition', 'Gross Building Area'];
    const mismatches = [];

    for (const rc of rentalComps) {
        const rAddr = normalizeAddress(rc.data.Address);
        if (!rAddr) continue;
        for (const sc of salesComps) {
            const sAddr = normalizeAddress(sc.data.Address);
            if (!sAddr || rAddr !== sAddr) continue;

            for (const f of fieldsToMatch) {
                const rVal = normalizeStr(rc.data[f]);
                const sVal = normalizeStr(sc.data[f]);
                if (rVal && sVal && rVal !== sVal) {
                    mismatches.push(`${rc.name} vs ${sc.name} '${f}' (Rental: '${rc.data[f]}' vs Sale: '${sc.data[f]}')`);
                }
            }
        }
    }

    if (mismatches.length > 0) {
        return {
            isError: true,
            message: `Same comparable used in Sales & Rental grids with mismatched details (include revision): ${mismatches.join('; ')}. Also ensure separate photos and separate location map pins are provided.`
        };
    }
    return { isMatch: true };
};

// Rule 12: Total GBA (entire building) vs unit GLA (specific unit)
export const check1025GbaVsUnitGla = (field, text, allData, path, saleName) => {
    if (!is1025Form(allData)) return null;
    if (field && field !== 'Gross Building Area') return null;

    const comps = getActiveRentalComps(allData);
    const targets = saleName ? comps.filter((c) => c.name === saleName) : comps;

    for (const comp of targets) {
        const totalGba = parseNum(comp.data['Gross Building Area']);
        if (totalGba === null || totalGba <= 0) continue;

        const unitSizes = [1, 2, 3, 4]
            .map((u) => parseNum(comp.data[`Unit Breakdown Size Unit # ${u}`]))
            .filter((v) => v !== null && v > 0);

        if (unitSizes.length > 1) {
            const sumUnits = unitSizes.reduce((a, b) => a + b, 0);
            if (totalGba < sumUnits) {
                return {
                    isError: true,
                    message: `${comp.name}: Total Gross Building Area (${totalGba} sq.ft.) is less than the sum of unit GLA sizes (${sumUnits} sq.ft.). Total GBA must reflect the entire building, while unit size is GLA of the specific unit.`
                };
            }
        }
    }
    return { isMatch: true };
};

// Subject Unit Breakdown (Units #1-#4: Total Rooms, Bedrooms, Baths, GLA) consistency across Improvements, Sales Grid, and Comparable Rental Data
export const check1025SubjectUnitBreakdownConsistency = (field, text, allData) => {
    if (!is1025Form(allData)) return null;
    const hasLiveText = text !== undefined && text !== null && typeof text !== 'object';
    const valStr = hasLiveText ? String(text).trim() : '';
    const fieldStr = String(field || '');
    const mUnit = fieldStr.match(/#\s*([1-4])/);
    const targetUnit = mUnit ? parseInt(mUnit[1], 10) : null;

    const impObj = allData?.IMPROVEMENTS || allData?.Improvements || allData || {};
    const subjObj = allData?.Subject || allData?.SUBJECT || allData || {};
    const salesSubjObj = allData?.SALES_GRID?.Subject || allData?.['Sales Grid']?.Subject || {};
    const rentSubjObj =
        allData?.['Subject Rental'] ||
        allData?.['Comparable Rental Data']?.['Subject Rental'] ||
        allData?.clean_data?.['Comparable Rental Data']?.['Subject Rental'] ||
        {};

    const getVal = (objs, keys) => {
        for (const k of keys) {
            if (hasLiveText && k.toLowerCase() === fieldStr.trim().toLowerCase()) {
                return valStr;
            }
        }
        for (const obj of objs) {
            if (!obj || typeof obj !== 'object') continue;
            for (const k of keys) {
                if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') {
                    return String(obj[k]).trim();
                }
            }
        }
        return '';
    };

    const normNum = (v) => {
        if (!v) return null;
        const n = parseNum(v);
        return n === null ? normalizeStr(v) : n;
    };

    const mismatches = [];
    let comparedCount = 0;

    const checkMetric = (uNum, metricName, entries) => {
        const populated = entries.filter((e) => e.val !== '');
        if (populated.length < 2) return;
        comparedCount++;
        const firstNorm = normNum(populated[0].val);
        const differs = populated.some((e) => normNum(e.val) !== firstNorm);
        if (differs) {
            const detail = populated.map((e) => `${e.sec}: ${e.val}`).join(' vs ');
            mismatches.push(`Unit #${uNum} ${metricName} (${detail})`);
        }
    };

    const unitsToCheck = targetUnit !== null ? [targetUnit] : [1, 2, 3, 4];

    for (const u of unitsToCheck) {
        const impRooms = getVal([impObj, allData], [`Unit # ${u} Rooms`, `Unit #${u} Rooms`]);
        const impBeds = getVal([impObj, allData], [`Unit # ${u} Bedroom(s)`, `Unit #${u} Bedroom(s)`]);
        const impBaths = getVal([impObj, allData], [`Unit # ${u} Bath(s)`, `Unit #${u} Bath(s)`]);
        const impGla = getVal([impObj, allData], [`Unit # ${u} GLA`, `Unit #${u} GLA`]);

        const rentRooms = getVal([subjObj, rentSubjObj, allData], [`Unit Breakdown Rm Count Tot Unit # ${u}`]);
        const rentBeds = getVal([subjObj, rentSubjObj, allData], [`Unit Breakdown Rm Count Br Unit # ${u}`]);
        const rentBaths = getVal([subjObj, rentSubjObj, allData], [`Unit Breakdown Rm Count Ba Unit # ${u}`]);
        const rentGla = getVal([subjObj, rentSubjObj, allData], [`Unit Breakdown Size Unit # ${u}`]);

        const salesRooms = getVal([subjObj, salesSubjObj, allData], [`Unit Breakdown Tot Unit # ${u}`]);
        const salesBeds = getVal([subjObj, salesSubjObj, allData], [`Unit Breakdown Br Unit # ${u}`]);
        const salesBaths = getVal([subjObj, salesSubjObj, allData], [`Unit Breakdown Ba Unit # ${u}`]);

        checkMetric(u, 'Total Rooms', [
            { sec: 'Improvements', val: impRooms },
            { sec: 'Sales Grid', val: salesRooms },
            { sec: 'Rental Data', val: rentRooms },
        ]);
        checkMetric(u, 'Bedrooms', [
            { sec: 'Improvements', val: impBeds },
            { sec: 'Sales Grid', val: salesBeds },
            { sec: 'Rental Data', val: rentBeds },
        ]);
        checkMetric(u, 'Baths', [
            { sec: 'Improvements', val: impBaths },
            { sec: 'Sales Grid', val: salesBaths },
            { sec: 'Rental Data', val: rentBaths },
        ]);
        checkMetric(u, 'GLA / Size', [
            { sec: 'Improvements', val: impGla },
            { sec: 'Rental Data', val: rentGla },
        ]);
    }

    // Check Units count (Two/2, Three/3, Four/4) against populated Unit #1..#4 rows
    const rawUnitsField = getVal([impObj, subjObj, allData], ['Units', '# of Units', 'Number of Units']).toLowerCase();
    const expectedUnitCount = (rawUnitsField === '2' || /\btwo\b/i.test(rawUnitsField)) ? 2
        : (rawUnitsField === '3' || /\bthree\b/i.test(rawUnitsField)) ? 3
        : (rawUnitsField === '4' || /\bfour\b/i.test(rawUnitsField)) ? 4
        : null;
    if (expectedUnitCount !== null) {
        const popImpUnits = [];
        for (let u = 1; u <= 4; u++) {
            const uHas = [
                getVal([impObj, allData], [`Unit # ${u} Rooms`, `Unit #${u} Rooms`]),
                getVal([impObj, allData], [`Unit # ${u} Bedroom(s)`, `Unit #${u} Bedroom(s)`]),
                getVal([impObj, allData], [`Unit # ${u} Bath(s)`, `Unit #${u} Bath(s)`]),
                getVal([impObj, allData], [`Unit # ${u} GLA`, `Unit #${u} GLA`]),
            ].some((v) => v !== '');
            if (uHas) popImpUnits.push(u);
        }
        if (popImpUnits.length > 0) {
            const expectedArr = Array.from({ length: expectedUnitCount }, (_, i) => i + 1);
            const matchesCount = popImpUnits.length === expectedUnitCount && expectedArr.every((u, idx) => popImpUnits[idx] === u);
            if (!matchesCount) {
                mismatches.push(`Units count (${expectedUnitCount}) does not match populated Unit # rows (${popImpUnits.map((u) => `Unit #${u}`).join(', ')})`);
            }
        }
    }

    if (mismatches.length > 0) {
        return {
            isError: true,
            message: `Subject unit breakdown mismatch across sections: ${mismatches.join('; ')}.`
        };
    }

    if (comparedCount > 0) {
        if (targetUnit !== null && !valStr) {
            return null;
        }
        return {
            isMatch: true,
            message: 'Subject unit breakdown (Total Rooms, Bedrooms, Baths, and GLA) matches across Improvements, Sales Grid, and Comparable Rental Data.'
        };
    }
    return null;
};

// Sales Grid Unit Breakdown: Comp Ba vs Subject Ba adjustment validation
export const check1025UnitBreakdownBaAdjustment = (field, text, allData, path, saleName) => {
    if (!is1025Form(allData)) return null;

    let actualSaleName = saleName;
    if (!actualSaleName && Array.isArray(path) && path.length > 0) {
        actualSaleName = path[0];
    }
    if (!actualSaleName || actualSaleName === 'Subject' || !String(actualSaleName).toUpperCase().includes('COMPARABLE')) {
        return null;
    }

    const mUnit = String(field || '').match(/#\s*([1-4])/);
    if (!mUnit) return null;
    const u = parseInt(mUnit[1], 10);

    const baKey = `Unit Breakdown Ba Unit # ${u}`;
    const adjKey = `Unit Breakdown Adjustment Unit # ${u}`;

    const subjObj = allData?.Subject || allData?.SUBJECT || {};
    const salesSubjObj = allData?.SALES_GRID?.Subject || allData?.['Sales Grid']?.Subject || {};
    const compObj =
        allData?.[actualSaleName] ||
        allData?.SALES_GRID?.[actualSaleName] ||
        allData?.['Sales Grid']?.[actualSaleName] ||
        {};

    const isAdjField = String(field || '').toLowerCase().includes('adjustment');
    const hasLiveText = text !== undefined && text !== null && typeof text !== 'object';

    const subjBaRaw = subjObj[baKey] ?? salesSubjObj[baKey] ?? allData?.[baKey];
    const compBaRaw = (!isAdjField && hasLiveText) ? text : compObj[baKey];
    const adjRaw = (isAdjField && hasLiveText) ? text : compObj[adjKey];

    const subjBa = parseNum(subjBaRaw);
    const compBa = parseNum(compBaRaw);
    if (subjBa === null || compBa === null) return null;

    const adjVal = parseNum(adjRaw) ?? 0;

    if (compBa < subjBa) {
        if (adjVal > 0) {
            return {
                isMatch: true,
                message: `Valid: ${actualSaleName} Unit #${u} Ba (${compBa}) < Subject Ba (${subjBa}) with positive adjustment (+$${adjVal.toLocaleString()}).`
            };
        }
        return {
            isError: true,
            message: `${actualSaleName} Unit #${u} Ba (${compBa}) is less than Subject Ba (${subjBa}), so a positive adjustment (> $0) is required.`
        };
    }

    if (compBa > subjBa) {
        if (adjVal < 0) {
            return {
                isMatch: true,
                message: `Valid: ${actualSaleName} Unit #${u} Ba (${compBa}) > Subject Ba (${subjBa}) with negative adjustment (-$${Math.abs(adjVal).toLocaleString()}).`
            };
        }
        return {
            isError: true,
            message: `${actualSaleName} Unit #${u} Ba (${compBa}) is greater than Subject Ba (${subjBa}), so a negative adjustment (< $0) is required.`
        };
    }

    // compBa === subjBa
    if (adjVal === 0) {
        return {
            isMatch: true,
            message: `Valid: ${actualSaleName} Unit #${u} Ba (${compBa}) matches Subject Ba (${subjBa}).`
        };
    }

    const subjTot = parseNum(subjObj[`Unit Breakdown Tot Unit # ${u}`] ?? salesSubjObj[`Unit Breakdown Tot Unit # ${u}`]);
    const compTot = parseNum(compObj[`Unit Breakdown Tot Unit # ${u}`]);
    const subjBr = parseNum(subjObj[`Unit Breakdown Br Unit # ${u}`] ?? salesSubjObj[`Unit Breakdown Br Unit # ${u}`]);
    const compBr = parseNum(compObj[`Unit Breakdown Br Unit # ${u}`]);
    if (subjTot === compTot && subjBr === compBr) {
        return {
            isError: true,
            message: `${actualSaleName} Unit #${u} Ba (${compBa}) equals Subject Ba (${subjBa}), so no adjustment is required.`
        };
    }

    return {
        isMatch: true,
        message: `Valid: ${actualSaleName} Unit #${u} Ba (${compBa}) matches Subject Ba (${subjBa}).`
    };
};
