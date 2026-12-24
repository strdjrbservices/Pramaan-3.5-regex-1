import React, { useMemo, useState } from 'react';
import { EditableField } from './FormComponents';
import { Tooltip, IconButton, Paper, Box, Typography, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Dialog, DialogContent, DialogTitle } from '@mui/material';
import { getOpinionOfMarketValue, getComparableSalesPrices, evaluateBracketing, getSubjectExpectedActualAge } from '../../../validations/salesComparisonValidation';
import { isPositiveAdu, getAduFileCheckValue, isUnitsAccessoryChecked, isAduLabel } from '../../../validations/improvementsValidation';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks';
import CloseIcon from '@mui/icons-material/Close';


const SalesComparisonSection = ({
  id = "sales-comparison",
  data,
  extractionAttempted,
  handleDataChange,
  editingField,
  setEditingField,
  salesGridRows,
  comparableSales,
  salesHistoryFields,
  salesComparisonAdditionalInfoFields,
  formType,
  isEditable = true,
  allData,
  manualValidations,
  handleManualValidation,
  onRevisionButtonClick,
  revisionHandlers
}) => {
  extractionAttempted = false;
  const [previewPhoto, setPreviewPhoto] = useState(null);

  const extractedPhotos = useMemo(() => {
    const raw =
      allData?.EXTRACTED_PHOTOS ||
      data?.EXTRACTED_PHOTOS ||
      allData?.extracted_photos ||
      data?.extracted_photos ||
      [];
    return Array.isArray(raw) ? raw : [];
  }, [allData, data]);

  const getSalesGridPhotoSrc = (role, saleLabel = '') => {
    if (!extractedPhotos.length) return null;
    const pickSrc = (p) => p?.image_base64 || p?.base64_preview || p?.data_url || p?.src || '';
    if (role === 'subject') {
      const match =
        extractedPhotos.find(
          (p) =>
            !p?.is_rental &&
            (p?.category || '').toLowerCase().includes('subject') &&
            (p?.view_type === 'Subject Front View' || /subject\s*front|front\s*view/i.test(p?.label || p?.title || '')) &&
            pickSrc(p)
        ) ||
        extractedPhotos.find(
          (p) => !p?.is_rental && !p?.comp_num && /subject\s*front|front\s*view/i.test(p?.label || p?.title || '') && pickSrc(p)
        );
      return match ? pickSrc(match) : null;
    }
    const cNum = (String(saleLabel || '').match(/(\d+)/) || [])[1];
    if (!cNum) return null;
    const candidates = extractedPhotos.filter(
      (p) =>
        !p?.is_rental &&
        String(p?.comp_num || p?.comp_number || '') === String(cNum) &&
        !(p?.category || '').toLowerCase().includes('rental') &&
        pickSrc(p)
    );
    const preferred =
      candidates.find((p) => /comparable\s*sale/i.test(p?.label || p?.title || '')) ||
      candidates.find((p) => (p?.category || '').toLowerCase().includes('comparable')) ||
      candidates[0];
    return preferred ? pickSrc(preferred) : null;
  };

  const is1073Form = Boolean(
    formType === '1073' ||
    formType === '1073 + 1007' ||
    (typeof formType === 'string' && formType.includes('1073')) ||
    (typeof allData?.formType === 'string' && allData?.formType.includes('1073')) ||
    (typeof data?.['Form Type'] === 'string' && data['Form Type'].includes('1073')) ||
    (typeof allData?.['Form Type'] === 'string' && allData['Form Type'].includes('1073'))
  );

  const getCompData = (sale) => {
    if (!data || typeof data !== 'object') return {};
    if (data[sale] && typeof data[sale] === 'object') return data[sale];
    if (data.SALES_GRID && data.SALES_GRID[sale] && typeof data.SALES_GRID[sale] === 'object') return data.SALES_GRID[sale];
    const noSpace = typeof sale === 'string' ? sale.replace('# ', '#') : sale;
    const withSpace = typeof sale === 'string' ? sale.replace('#', '# ') : sale;
    if (data[noSpace] && typeof data[noSpace] === 'object') return data[noSpace];
    if (data[withSpace] && typeof data[withSpace] === 'object') return data[withSpace];
    if (data.SALES_GRID && data.SALES_GRID[noSpace] && typeof data.SALES_GRID[noSpace] === 'object') return data.SALES_GRID[noSpace];
    if (data.SALES_GRID && data.SALES_GRID[withSpace] && typeof data.SALES_GRID[withSpace] === 'object') return data.SALES_GRID[withSpace];
    return {};
  };

  const getSubjectData = () => {
    if (!data || typeof data !== 'object') return {};
    const s1 = (typeof data.Subject === 'object' && data.Subject) || {};
    const s2 = (typeof data.SUBJECT === 'object' && data.SUBJECT) || {};
    const s3 = (data.SALES_GRID && typeof data.SALES_GRID.Subject === 'object' && data.SALES_GRID.Subject) || {};
    const s4 = (data['Sales Grid'] && typeof data['Sales Grid'].Subject === 'object' && data['Sales Grid'].Subject) || {};
    const s5 = (data.sales_grid && typeof data.sales_grid.Subject === 'object' && data.sales_grid.Subject) || {};
    const merged = {};
    [s2, s3, s4, s5, s1].forEach(source => {
      Object.keys(source).forEach(key => {
        if (source[key] !== undefined && source[key] !== null && source[key] !== '') {
          merged[key] = source[key];
        } else if (!(key in merged)) {
          merged[key] = source[key];
        }
      });
    });
    return merged;
  };

  const subjectObj = getSubjectData();
  const fullData = allData || data;

  const getAdditionalFieldValue = (field) => {
    if (data && data[field] !== undefined && data[field] !== null && data[field] !== '') return data[field];
    if (data?.SALES_TRANSFER && data.SALES_TRANSFER[field] !== undefined && data.SALES_TRANSFER[field] !== '') return data.SALES_TRANSFER[field];
    if (data?.SALES_GRID && data.SALES_GRID[field] !== undefined && data.SALES_GRID[field] !== '') return data.SALES_GRID[field];
    if (data?.RECONCILIATION && data.RECONCILIATION[field] !== undefined && data.RECONCILIATION[field] !== '') return data.RECONCILIATION[field];
    const noDollar = typeof field === 'string' ? field.replace(/\s*\$\s*$/, '') : field;
    const withDollar = typeof field === 'string' && !field.endsWith('$') ? `${field} $` : field;
    if (data?.[noDollar] !== undefined && data[noDollar] !== '') return data[noDollar];
    if (data?.[withDollar] !== undefined && data[withDollar] !== '') return data[withDollar];
    if (allData) {
      if (allData[field] !== undefined && allData[field] !== null && allData[field] !== '') return allData[field];
      if (allData.SALES_TRANSFER && allData.SALES_TRANSFER[field] !== undefined && allData.SALES_TRANSFER[field] !== '') return allData.SALES_TRANSFER[field];
      if (allData.SALES_GRID && allData.SALES_GRID[field] !== undefined && allData.SALES_GRID[field] !== '') return allData.SALES_GRID[field];
      if (allData.RECONCILIATION && allData.RECONCILIATION[field] !== undefined && allData.RECONCILIATION[field] !== '') return allData.RECONCILIATION[field];
      if (allData[noDollar] !== undefined && allData[noDollar] !== '') return allData[noDollar];
      if (allData[withDollar] !== undefined && allData[withDollar] !== '') return allData[withDollar];
    }
    return '';
  };

  const effectiveSalesGridRows = useMemo(() => {
    if (!Array.isArray(salesGridRows) || salesGridRows.length === 0) return salesGridRows || [];

    // 1. Gather custom rows from backend if present
    const backendCustomRows = data?.sales_grid_custom_rows ||
      allData?.sales_grid_custom_rows ||
      data?.SALES_GRID?.custom_rows ||
      allData?.SALES_GRID?.custom_rows ||
      data?.SALES_GRID?.sales_grid_custom_rows ||
      allData?.SALES_GRID?.sales_grid_custom_rows ||
      [];

    // 2. Candidate custom features that may appear on appraisal reports
    const candidateList = [
      ...backendCustomRows,
      { label: "Fireplace (s), etc.", valueKey: "Fireplace (s), etc.", adjustmentKey: "Fireplace (s), etc. Adjustment" },
      { label: "Fence, Pool, etc.", valueKey: "Fence, Pool, etc.", adjustmentKey: "Fence, Pool, etc. Adjustment" },
      { label: "Other", valueKey: "Other", adjustmentKey: "Other Adjustment" },
      { label: "ADU", valueKey: "ADU", adjustmentKey: "ADU Adjustment" },
      { label: "Woodstove", valueKey: "Woodstove", adjustmentKey: "Woodstove Adjustment" },
      { label: "Additional Description", valueKey: "Additional Description", adjustmentKey: "Additional Adjustment" },
    ];

    // Deduplicate candidate rows by normalized label
    const seen = new Set();
    const uniqueCandidates = [];
    candidateList.forEach(cand => {
      if (!cand || !cand.label) return;
      const norm = cand.label.trim().toLowerCase();
      if (!seen.has(norm)) {
        seen.add(norm);
        uniqueCandidates.push({
          label: cand.label,
          valueKey: cand.valueKey || cand.label,
          adjustmentKey: cand.adjustmentKey || `${cand.label} Adjustment`
        });
      }
    });

    const isAduYes = isPositiveAdu(getAduFileCheckValue(fullData)) || isUnitsAccessoryChecked(fullData);

    // Check which candidate rows are already in salesGridRows
    const existingKeys = new Set(salesGridRows.map(r => (r.valueKey || r.label || '').trim().toLowerCase()));

    // Filter to ONLY those candidates that have extracted non-empty data in Subject or any Comparable Sale
    // Exception: if ADU is 'Yes', always keep ADU rows even if all cells are blank so the user sees them and any blank errors.
    const extractedCustomRows = uniqueCandidates.filter(cand => {
      const normVal = (cand.valueKey || cand.label || '').trim().toLowerCase();
      if (existingKeys.has(normVal)) return false;

      if (isAduYes && (isAduLabel(cand.label) || isAduLabel(cand.valueKey))) {
        return true;
      }

      const valKey = cand.valueKey;
      const adjKey = cand.adjustmentKey;

      // Check Subject
      const subjVal = subjectObj[valKey] ?? subjectObj[normVal] ?? '';
      const subjAdj = adjKey ? (subjectObj[adjKey] ?? subjectObj[adjKey.toLowerCase()] ?? '') : '';
      if (String(subjVal).trim() !== '' || String(subjAdj).trim() !== '') {
        return true;
      }

      // Check all Comparable Sales
      return comparableSales.some(sale => {
        const comp = getCompData(sale);
        const compVal = comp[valKey] ?? comp[normVal] ?? '';
        const compAdj = adjKey ? (comp[adjKey] ?? comp[adjKey.toLowerCase()] ?? '') : '';
        return String(compVal).trim() !== '' || String(compAdj).trim() !== '';
      });
    });

    if (isAduYes) {
      const hasAduRowAlready = salesGridRows.some(r => isAduLabel(r?.label) || isAduLabel(r?.valueKey)) ||
        extractedCustomRows.some(r => isAduLabel(r?.label) || isAduLabel(r?.valueKey));
      if (!hasAduRowAlready) {
        extractedCustomRows.push({ label: "ADU", valueKey: "ADU", adjustmentKey: "ADU Adjustment" });
      }
    }

    if (extractedCustomRows.length === 0) {
      return salesGridRows;
    }

    // Insert extracted rows right below Porch/Patio/Deck
    const porchIdx = salesGridRows.findIndex(r =>
      r.label === "Porch/Patio/Deck" ||
      r.valueKey === "Porch/Patio/Deck" ||
      (typeof r.label === 'string' && r.label.toLowerCase().includes("porch"))
    );

    if (porchIdx !== -1) {
      const result = [...salesGridRows];
      result.splice(porchIdx + 1, 0, ...extractedCustomRows);
      return result;
    }

    const netIdx = salesGridRows.findIndex(r =>
      r.label === "Net Adjustment (Total)" ||
      r.valueKey === "Net Adjustment (Total)" ||
      r.valueKey === "Net Adjustment Total"
    );

    if (netIdx !== -1) {
      const result = [...salesGridRows];
      result.splice(netIdx, 0, ...extractedCustomRows);
      return result;
    }

    return [...salesGridRows, ...extractedCustomRows];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salesGridRows, data, allData, comparableSales, subjectObj]);

  return (
    <>
      <Paper id={id} elevation={3} sx={{ mb: 4, mt: 4, borderRadius: 2, overflow: 'hidden' }}>
        <Box sx={{ bgcolor: 'primary.main', color: 'white', px: 2, py: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, zIndex: 10 }}>
          <Typography variant="subtitle1" fontWeight="bold">Sales Comparison Approach</Typography>
          {onRevisionButtonClick && (
            <Tooltip title="Revision Language">
              <IconButton onClick={onRevisionButtonClick} size="small" sx={{ color: 'white', ml: 'auto' }}><LibraryBooksIcon /></IconButton>
            </Tooltip>
          )}
        </Box>
        {/* {bracketingResult && (
          <Box sx={{ p: 1.5, pb: 0 }}>
            <Alert
              severity={bracketingResult.isError ? "error" : "success"}
              sx={{
                fontWeight: 500,
                fontSize: '0.875rem'
              }}
            >
              <strong>{bracketingResult.isError ? "Bracketing Error:" : "Bracketing Status:"}</strong> {bracketingResult.message}
            </Alert>
          </Box>
        )} */}
        <TableContainer>
          <Table size="small" aria-label="sales comparison table" className="sales-comparison-table">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold', minWidth: '200px', backgroundColor: 'action.hover' }}>Feature</TableCell>
                <TableCell sx={{ fontWeight: 'bold', minWidth: '200px', backgroundColor: 'action.hover' }}>Subject</TableCell>
                {comparableSales.map((sale, idx) => (
                  <TableCell key={idx} sx={{ fontWeight: 'bold', minWidth: '200px', backgroundColor: 'action.hover' }}>{sale}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {effectiveSalesGridRows.map((row, idx) => {
                const isHighlighted = row.label === 'Date of Sale/Time';
                const isFirstAdjustment = row.valueKey === "Sales or Financing Concessions" || row.valueKey === "Sales Concessions";
                const isFirstUnitBreakdown = row.isUnitBreakdown && row.unitNumber === 1;

                const renderRow = () => {
                  if (row.isUnitBreakdown) {
                    const u = row.unitNumber;
                    const totKey = `Unit Breakdown Tot Unit # ${u}`;
                    const brKey = `Unit Breakdown Br Unit # ${u}`;
                    const baKey = `Unit Breakdown Ba Unit # ${u}`;
                    const adjKey = `Unit Breakdown Adjustment Unit # ${u}`;

                    return (
                      <TableRow key={idx} hover>
                        <TableCell sx={{ fontWeight: 'medium', borderRight: '1px solid rgba(224, 224, 224, 1)', pl: 3 }}>
                          Unit #{u}
                        </TableCell>

                        <TableCell sx={{ borderRight: '1px solid rgba(224, 224, 224, 1)' }}>
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <EditableField fieldPath={['Subject', totKey]} value={subjectObj[totKey] || ''} onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField} isEditable={true} allData={allData || data} revisionHandlers={revisionHandlers} placeholder="Tot" />
                            <EditableField fieldPath={['Subject', brKey]} value={subjectObj[brKey] || ''} onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField} isEditable={true} allData={allData || data} revisionHandlers={revisionHandlers} placeholder="Br" />
                            <EditableField fieldPath={['Subject', baKey]} value={subjectObj[baKey] || ''} onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField} isEditable={true} allData={allData || data} revisionHandlers={revisionHandlers} placeholder="Ba" />
                          </div>
                        </TableCell>

                        {comparableSales.map((sale, cidx) => {
                          const compVal = getCompData(sale);
                          return (
                            <TableCell key={cidx} sx={{ borderRight: '1px solid rgba(224, 224, 224, 1)' }}>
                              <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                                <EditableField fieldPath={[sale, totKey]} value={compVal[totKey] || ''} onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField} isEditable={true} allData={allData || data} revisionHandlers={revisionHandlers} placeholder="Tot" />
                                <EditableField fieldPath={[sale, brKey]} value={compVal[brKey] || ''} onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField} isEditable={true} allData={allData || data} revisionHandlers={revisionHandlers} placeholder="Br" />
                                <EditableField fieldPath={[sale, baKey]} value={compVal[baKey] || ''} onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField} isEditable={true} allData={allData || data} revisionHandlers={revisionHandlers} placeholder="Ba" />
                                <EditableField fieldPath={[sale, adjKey]} value={compVal[adjKey] || ''} onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField} isEditable={true} isAdjustment={true} allData={allData || data} revisionHandlers={revisionHandlers} placeholder="Adj" />
                              </div>
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    );
                  }

                  let mostCommonLeasehold = null;
                  let leaseholdInconsistent = false;
                  if (row.label === "Leasehold/Fee Simple") {
                    const allValues = [subjectObj[row.valueKey], ...comparableSales.map(sale => getCompData(sale)[row.valueKey])].filter(Boolean);
                    if (allValues.length > 0) {
                      const valueCounts = allValues.reduce((acc, value) => {
                        acc[value] = (acc[value] || 0) + 1;
                        return acc;
                      }, {});
                      mostCommonLeasehold = Object.keys(valueCounts).reduce((a, b) => valueCounts[a] > valueCounts[b] ? a : b);
                      const uniqueValues = new Set(allValues);
                      if (uniqueValues.size > 1) leaseholdInconsistent = true;
                    }
                  }

                  let subjectValue = row.label === "Verification Source(s)"
                    ? (subjectObj[row.valueKey] || comparableSales.map(sale => getCompData(sale)[row.valueKey]).find(Boolean) || '')
                    : (row.subjectValueKey ? (data[row.subjectValueKey] || subjectObj[row.subjectValueKey] || subjectObj[row.valueKey] || '') : (subjectObj[row.valueKey] || data[row.valueKey] || ''));

                  if (!subjectValue && (row.valueKey === 'Unit #' || row.label === 'Unit #')) {
                    subjectValue = data?.['Unit #'] || subjectObj?.['Unit #'] || data?.['Unit Number'] || subjectObj?.['Unit Number'] || data?.['Unit'] || subjectObj?.['Unit'] || '';
                  }
                  if (!subjectValue && (row.valueKey === 'Project Name and Phase' || row.label === 'Project Name and Phase')) {
                    subjectValue = subjectObj?.['Project Name and Phase'] || data?.['Project Name and Phase'] || (subjectObj?.['Project Name'] ? `${subjectObj['Project Name']}${subjectObj['Phase'] ? `\n${subjectObj['Phase']}` : ''}`.trim() : (data?.['Project Name'] ? `${data['Project Name']}${data['Phase'] ? `\n${data['Phase']}` : ''}`.trim() : '')) || '';
                  }
                  if (!subjectValue && (row.valueKey === 'Actual Age' || row.label === 'Actual Age')) {
                    const calcAge = getSubjectExpectedActualAge(allData || data);
                    if (calcAge !== null && !isNaN(calcAge)) {
                      subjectValue = String(calcAge);
                    }
                  }

                  if (row.valueKey === 'Photo' || row.label === 'Photo') {
                    const subjPhoto = getSalesGridPhotoSrc('subject');
                    return (
                      <TableRow key={idx}>
                        <TableCell sx={{ fontWeight: 'medium', borderRight: '1px solid rgba(224, 224, 224, 1)' }}>{row.label}</TableCell>
                        <TableCell sx={{ borderRight: '1px solid rgba(224, 224, 224, 1)', py: 0.75 }}>
                          {subjPhoto ? (
                            <img
                              src={subjPhoto}
                              alt="Subject Front"
                              onClick={() => setPreviewPhoto({ src: subjPhoto, title: 'Subject Front Photo' })}
                              style={{ width: 120, height: 85, objectFit: 'cover', borderRadius: 4, border: '1px solid #cbd5e1', cursor: 'pointer', display: 'block' }}
                            />
                          ) : (
                            <Typography variant="caption" color="text.secondary">Image not present</Typography>
                          )}
                        </TableCell>
                        {comparableSales.map((sale, cidx) => {
                          const compPhoto = getSalesGridPhotoSrc('comp', sale);
                          return (
                            <TableCell key={cidx} sx={{ borderRight: '1px solid rgba(224, 224, 224, 1)', py: 0.75 }}>
                              {compPhoto ? (
                                <img
                                  src={compPhoto}
                                  alt={sale}
                                  onClick={() => setPreviewPhoto({ src: compPhoto, title: sale })}
                                  style={{ width: 120, height: 85, objectFit: 'cover', borderRadius: 4, border: '1px solid #cbd5e1', cursor: 'pointer', display: 'block' }}
                                />
                              ) : (
                                <Typography variant="caption" color="text.secondary">Image not present</Typography>
                              )}
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    );
                  }

                  const subjectStyle = {};
                  if (extractionAttempted && !subjectValue) {
                    subjectStyle.border = '2px solid red';
                  }
                  const subjectLeaseholdValue = subjectObj[row.valueKey] || '';
                  if (leaseholdInconsistent && subjectLeaseholdValue && subjectLeaseholdValue !== mostCommonLeasehold) {
                    subjectStyle.backgroundColor = 'red';
                  }

                  return (
                    <TableRow key={idx} sx={isHighlighted ? { backgroundColor: 'action.selected' } : {}}>
                      <TableCell sx={{ fontWeight: 'medium', borderRight: '1px solid rgba(224, 224, 224, 1)' }}>{row.label}</TableCell>
                      <TableCell sx={{ borderRight: '1px solid rgba(224, 224, 224, 1)', ...subjectStyle }}>
                        {!row.isAdjustmentOnly && (
                          <EditableField
                            fieldPath={row.subjectValueKey ? [row.subjectValueKey] : ['Subject', row.valueKey]}
                            value={subjectValue}
                            usePre={row.usePre || (typeof subjectValue === 'string' && subjectValue.includes('\n'))}
                            onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField}
                            isMissing={extractionAttempted && !subjectValue}
                            isEditable={true}
                            allData={allData || data}
                            saleName={'Subject'}
                            manualValidations={manualValidations}
                            handleManualValidation={handleManualValidation}
                            revisionHandlers={revisionHandlers}
                          />
                        )}
                        {row.adjustmentKey && (
                          <EditableField
                            fieldPath={['Subject', row.adjustmentKey]} value={subjectObj[row.adjustmentKey] || ''}
                            onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField}
                            isMissing={extractionAttempted && (!subjectObj[row.adjustmentKey] || subjectObj[row.adjustmentKey] === '')}
                            isEditable={true} isAdjustment={true}
                            allData={allData || data}
                            saleName={'Subject'}
                            manualValidations={manualValidations}
                            handleManualValidation={handleManualValidation}
                            revisionHandlers={revisionHandlers}
                          />
                        )}
                      </TableCell>
                      {comparableSales.map((sale, cidx) => {
                        const compObj = getCompData(sale);
                        let compValue = compObj[row.valueKey] ?? compObj[row.valueKey?.replace('of Comparable', 'of Comparables')] ?? compObj[row.valueKey?.replace('of Comparables', 'of Comparable')] ?? '';
                        if (!compValue && (row.valueKey === 'Unit #' || row.label === 'Unit #')) {
                          compValue = compObj['Unit #'] || compObj['Unit Number'] || compObj['UnitIdentifier'] || compObj['Unit'] || '';
                        }
                        if (!compValue && (row.valueKey === 'Project Name and Phase' || row.label === 'Project Name and Phase')) {
                          compValue = compObj['Project Name and Phase'] || (compObj['Project Name'] ? `${compObj['Project Name']}${compObj['Phase'] ? `\n${compObj['Phase']}` : ''}`.trim() : (compObj['Phase'] || ''));
                        }
                        const rawAdjValue = compObj[row.adjustmentKey] ?? (row.adjustmentKey === 'Baths Adjustment' ? compObj['Bathrooms Adjustment'] : undefined);
                        let adjValue = (rawAdjValue !== undefined && rawAdjValue !== null) ? String(rawAdjValue) : '';
                        if (!adjValue && compObj['Above Grade Room Count Adjustment']) {
                          const rcAdj = compObj['Above Grade Room Count Adjustment'];
                          const subjBed = String(subjectObj?.['Bedrooms'] || '').trim();
                          const compBed = String(compObj?.['Bedrooms'] || '').trim();
                          const subjBath = String(subjectObj?.['Baths'] || '').trim();
                          const compBath = String(compObj?.['Baths'] || '').trim();
                          if (row.adjustmentKey === 'Bedrooms Adjustment' && compBed && subjBed && compBed !== subjBed && compBath === subjBath) {
                            adjValue = rcAdj;
                          } else if (row.adjustmentKey === 'Baths Adjustment' && compBath && subjBath && compBath !== subjBath && compBed === subjBed) {
                            adjValue = rcAdj;
                          }
                        }
                        const cellStyle = {};
                        if (extractionAttempted && !row.isAdjustmentOnly && (!compObj || (compValue === undefined || compValue === ''))) {
                          cellStyle.border = '2px solid red';
                        }

                        return (
                          <TableCell key={cidx} sx={{ borderRight: '1px solid rgba(224, 224, 224, 1)', ...cellStyle }}>
                            {!row.isAdjustmentOnly && (
                              <EditableField
                                fieldPath={[sale, row.valueKey]}
                                value={compValue}
                                usePre={row.usePre || (typeof compValue === 'string' && compValue.includes('\n'))}
                                onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField}
                                isMissing={extractionAttempted && (!compValue || compValue === '')}
                                isEditable={true}
                                allData={allData || data}
                                saleName={sale}
                                manualValidations={manualValidations}
                                handleManualValidation={handleManualValidation}
                                revisionHandlers={revisionHandlers}
                              />
                            )}
                            {row.adjustmentKey && (
                              <EditableField
                                fieldPath={[sale, row.adjustmentKey]}
                                value={adjValue}
                                onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField}
                                isMissing={extractionAttempted && (!adjValue || adjValue === '')}
                                isEditable={true}
                                isAdjustment={true}
                                allData={allData || data}
                                saleName={sale}
                                manualValidations={manualValidations}
                                handleManualValidation={handleManualValidation}
                                revisionHandlers={revisionHandlers}
                              />
                            )}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                };

                return (
                  <React.Fragment key={idx}>
                    {isFirstAdjustment && (
                      <TableRow key={`adj-header-${idx}`} sx={{ backgroundColor: '#f3f4f6' }}>
                        <TableCell sx={{ fontWeight: 'bold', borderRight: '1px solid rgba(224, 224, 224, 1)' }}>VALUE ADJUSTMENTS</TableCell>
                        <TableCell sx={{ fontWeight: 'bold', borderRight: '1px solid rgba(224, 224, 224, 1)', textAlign: 'center' }}>DESCRIPTION</TableCell>
                        {comparableSales.map((sale, cidx) => (
                          <TableCell key={cidx} sx={{ fontWeight: 'bold', borderRight: '1px solid rgba(224, 224, 224, 1)', textAlign: 'center' }}>DESCRIPTION / ADJ</TableCell>
                        ))}
                      </TableRow>
                    )}
                    {isFirstUnitBreakdown && (
                      <TableRow key={`unit-header-${idx}`} sx={{ backgroundColor: '#f3f4f6' }}>
                        <TableCell sx={{ fontWeight: 'bold', borderRight: '1px solid rgba(224, 224, 224, 1)' }}>Unit Breakdown</TableCell>
                        <TableCell sx={{ fontWeight: 'bold', borderRight: '1px solid rgba(224, 224, 224, 1)', textAlign: 'center' }}>Total / Br / Ba</TableCell>
                        {comparableSales.map((sale, cidx) => (
                          <TableCell key={cidx} sx={{ fontWeight: 'bold', borderRight: '1px solid rgba(224, 224, 224, 1)', textAlign: 'center' }}>Total / Br / Ba / Adj</TableCell>
                        ))}
                      </TableRow>
                    )}
                    {renderRow()}
                  </React.Fragment>
                );
              })}
              {(() => {
                const finalVal = getOpinionOfMarketValue(fullData);
                const { salePrices, adjPrices } = getComparableSalesPrices(fullData);
                if (!finalVal && salePrices.length === 0 && adjPrices.length === 0) return null;

                const evalSale = evaluateBracketing ? evaluateBracketing(finalVal, salePrices, 'Sale Price') : { isBracketed: true, summary: '' };
                const evalAdj = evaluateBracketing ? evaluateBracketing(finalVal, adjPrices, 'Adjusted Sale Price') : { isBracketed: true, summary: '' };
                const isSaleError = !evalSale.isBracketed;
                const isAdjError = !evalAdj.isBracketed;

                const getPctData = (val) => {
                  if (!finalVal || !val) return null;
                  const cleanNum = parseFloat(String(val).replace(/[^0-9.]/g, ''));
                  if (isNaN(cleanNum) || cleanNum <= 0) return null;
                  const pct = ((cleanNum - finalVal) / finalVal) * 100;
                  const sign = pct > 0 ? '+' : '';
                  return {
                    cleanNum,
                    pct,
                    str: sign + pct.toFixed(1) + '%'
                  };
                };

                return (
                  <React.Fragment>
                    {/* Row 1: Sale Price (Bracketing) */}
                    <TableRow
                      key="bracketing-sale-row"
                      sx={{
                        backgroundColor: isSaleError ? '#ffebee' : '#f1f8e9',
                        borderTop: '2px solid rgba(224, 224, 224, 1)'
                      }}
                    >
                      <TableCell sx={{ fontWeight: 'bold', borderRight: '1px solid rgba(224, 224, 224, 1)' }}>
                        <div>Opinion of Market Value</div>
                        <div style={{ fontSize: '0.75rem', fontWeight: 600, color: isSaleError ? '#c62828' : '#2e7d32' }}>
                          Sale Price (Bracketing)
                        </div>
                      </TableCell>
                      <TableCell
                        sx={{
                          fontWeight: 'bold',
                          borderRight: '1px solid rgba(224, 224, 224, 1)',
                          backgroundColor: isSaleError ? '#ffcdd2' : '#c8e6c9',
                          color: isSaleError ? '#b71c1c' : '#1b5e20'
                        }}
                      >
                        <Tooltip title={evalSale?.summary || (isSaleError ? 'Unbracketed by Sale Price' : 'Bracketed by Sale Price')} arrow>
                          <span>
                            {finalVal ? `$${finalVal.toLocaleString()}` : 'N/A'}
                            {isSaleError ? ' ⚠️ (Unbracketed)' : ' ✓ (Bracketed)'}
                          </span>
                        </Tooltip>
                      </TableCell>
                      {comparableSales.map((sale, cidx) => {
                        const compObj = getCompData(sale);
                        const sp = compObj['Sale Price'] || compObj['Sale Price $'] || '';
                        const spData = getPctData(sp);

                        return (
                          <TableCell
                            key={cidx}
                            sx={{
                              borderRight: '1px solid rgba(224, 224, 224, 1)',
                              fontSize: '0.8rem',
                              backgroundColor: isSaleError ? 'rgba(255, 235, 238, 0.4)' : undefined
                            }}
                          >
                            <div><strong>Sale:</strong> {sp || 'N/A'}{spData ? ` (${spData.str})` : ''}</div>
                          </TableCell>
                        );
                      })}
                    </TableRow>

                    {/* Row 2: Adjusted Sale Price (Bracketing) */}
                    <TableRow
                      key="bracketing-adj-row"
                      sx={{
                        backgroundColor: isAdjError ? '#ffebee' : '#f1f8e9',
                        borderTop: '1px solid rgba(224, 224, 224, 0.7)'
                      }}
                    >
                      <TableCell sx={{ fontWeight: 'bold', borderRight: '1px solid rgba(224, 224, 224, 1)' }}>
                        <div>Opinion of Market Value</div>
                        <div style={{ fontSize: '0.75rem', fontWeight: 600, color: isAdjError ? '#c62828' : '#2e7d32' }}>
                          Adjusted Sale Price (Bracketing)
                        </div>
                      </TableCell>
                      <TableCell
                        sx={{
                          fontWeight: 'bold',
                          borderRight: '1px solid rgba(224, 224, 224, 1)',
                          backgroundColor: isAdjError ? '#ffcdd2' : '#c8e6c9',
                          color: isAdjError ? '#b71c1c' : '#1b5e20'
                        }}
                      >
                        <Tooltip title={evalAdj?.summary || (isAdjError ? 'Unbracketed by Adjusted Sale Price' : 'Bracketed by Adjusted Sale Price')} arrow>
                          <span>
                            {finalVal ? `$${finalVal.toLocaleString()}` : 'N/A'}
                            {isAdjError ? ' ⚠️ (Unbracketed)' : ' ✓ (Bracketed)'}
                          </span>
                        </Tooltip>
                      </TableCell>
                      {comparableSales.map((sale, cidx) => {
                        const compObj = getCompData(sale);
                        const asp = compObj['Adjusted Sale Price of Comparable'] || compObj['Adjusted Sale Price of Comparable $'] || compObj['Adjusted Sale Price'] || compObj['Adjusted Price'] || compObj['Adjusted Price $'] || '';
                        const aspData = getPctData(asp);

                        return (
                          <TableCell
                            key={cidx}
                            sx={{
                              borderRight: '1px solid rgba(224, 224, 224, 1)',
                              fontSize: '0.8rem',
                              backgroundColor: isAdjError ? 'rgba(255, 235, 238, 0.4)' : undefined
                            }}
                          >
                            <div><strong>Adj:</strong> {asp || 'N/A'}{aspData ? ` (${aspData.str})` : ''}</div>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  </React.Fragment>
                );
              })()}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {formType !== 'Appraisal Version #1' && !is1073Form && (
        <Paper elevation={3} sx={{ mb: 4, borderRadius: 2, overflow: 'hidden' }}>
          <Box sx={{ bgcolor: 'info.main', color: 'white', px: 2, py: 1.5, position: 'sticky', top: 0, zIndex: 10 }}>
            <Typography variant="subtitle1" fontWeight="bold">Sales or Transfer History</Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableBody>
                {salesComparisonAdditionalInfoFields.map((field, index) => {
                  const commentaryVal = field === 'Summary of Sales Comparison Approach'
                    ? getAdditionalFieldValue('Summary of Sales Comparison Approach Commentary')
                    : '';
                  return (
                    <React.Fragment key={index}>
                      <TableRow hover>
                        <TableCell sx={{ width: '50%' }}>{field}</TableCell>
                        <TableCell>
                          <EditableField
                            fieldPath={[field]}
                            value={getAdditionalFieldValue(field)}
                            onDataChange={(path, val) => handleDataChange(path, val)} editingField={editingField} setEditingField={setEditingField}
                            isMissing={extractionAttempted && (!data[field] || data[field] === '')}
                            allData={allData || data}
                            isEditable={true}
                            manualValidations={manualValidations}
                            handleManualValidation={handleManualValidation}
                            revisionHandlers={revisionHandlers}
                            showBlankValidation={field === 'Indicated Value by Sales Comparison Approach' ? false : undefined}
                          />
                        </TableCell>
                      </TableRow>
                      {field === 'Summary of Sales Comparison Approach' && String(commentaryVal || '').trim() !== '' && (
                        <TableRow hover>
                          <TableCell sx={{ width: '50%' }}>Summary of Sales Comparison Approach Commentary</TableCell>
                          <TableCell>
                            <EditableField
                              fieldPath={['Summary of Sales Comparison Approach Commentary']}
                              value={commentaryVal}
                              onDataChange={(path, val) => handleDataChange(path, val)} editingField={editingField} setEditingField={setEditingField}
                              isMissing={false}
                              allData={allData || data}
                              isEditable={true}
                              manualValidations={manualValidations}
                              handleManualValidation={handleManualValidation}
                              revisionHandlers={revisionHandlers}
                              showBlankValidation={false}
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {formType !== 'Appraisal Version #1' && !is1073Form && (
        <Paper id="prior-sale-history-grid" elevation={3} sx={{ mb: 4, mt: 4, borderRadius: 2, overflow: 'hidden' }}>
          <Box sx={{ bgcolor: 'grey.900', color: 'white', px: 2, py: 1.5, position: 'sticky', top: 0, zIndex: 10 }}>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 'bold', backgroundColor: 'action.hover' }}>Feature</TableCell>
                  <TableCell sx={{ fontWeight: 'bold', backgroundColor: 'action.hover' }}>Subject</TableCell>
                  {comparableSales.map((sale, idx) => (
                    <TableCell key={idx} sx={{ fontWeight: 'bold', backgroundColor: 'action.hover' }}>{sale}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {salesHistoryFields.map((feature, idx) => {
                  const subjectVal =
                    subjectObj[feature] ||
                    (data.Subject && data.Subject[feature]) ||
                    (data.SUBJECT && data.SUBJECT[feature]) ||
                    (data['Sales Grid']?.Subject && data['Sales Grid'].Subject[feature]) ||
                    (data.SALES_GRID?.Subject && data.SALES_GRID.Subject[feature]) ||
                    (data.sales_grid?.Subject && data.sales_grid.Subject[feature]) ||
                    data[feature] ||
                    data[`Prior Sale History: ${feature}`] ||
                    '';

                  return (
                    <TableRow key={idx} hover>
                      <TableCell sx={{ fontWeight: 'medium' }}>{feature}</TableCell>
                      <TableCell>
                        <EditableField
                          fieldPath={['Subject', feature]}
                          value={subjectVal}
                          onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField}
                          isMissing={extractionAttempted && !subjectVal}
                          allData={allData || data}
                          isEditable={true}
                          manualValidations={manualValidations}
                          handleManualValidation={handleManualValidation}
                        />
                      </TableCell>
                      {comparableSales.map((sale, cidx) => {
                        const compData = getCompData(sale);
                        const compVal = compData[feature] || (data[sale] && data[sale][feature]) || data[`${sale} ${feature}`] || '';
                        return (
                          <TableCell key={cidx}>
                            <EditableField
                              fieldPath={[sale, feature]}
                              value={compVal}
                              onDataChange={handleDataChange} editingField={editingField} setEditingField={setEditingField}
                              isMissing={extractionAttempted && !compVal}
                              allData={allData || data}
                              isEditable={true}
                              manualValidations={manualValidations}
                              handleManualValidation={handleManualValidation}
                            />
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      <Dialog open={Boolean(previewPhoto)} onClose={() => setPreviewPhoto(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 1.5 }}>
          <Typography variant="subtitle1" fontWeight="bold">{previewPhoto?.title || 'Photo Preview'}</Typography>
          <IconButton size="small" onClick={() => setPreviewPhoto(null)}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ display: 'flex', justifyContent: 'center', p: 2, bgcolor: '#f8fafc' }}>
          {previewPhoto?.src && (
            <img src={previewPhoto.src} alt={previewPhoto.title} style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', borderRadius: 4 }} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default SalesComparisonSection;
