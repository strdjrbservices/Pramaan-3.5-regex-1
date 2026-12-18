import React, { useState, useMemo } from 'react';
import {
  Paper, Box, Typography, Tooltip, IconButton, LinearProgress,
  Dialog, DialogTitle, DialogContent
} from '@mui/material';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks';
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera';
import CloseIcon from '@mui/icons-material/Close';
import { EditableField } from './EditableField';

const STATE_NAME_TO_CODE = {
  CALIFORNIA: 'CA',
  GEORGIA: 'GA',
  ILLINOIS: 'IL',
  TEXAS: 'TX',
  VIRGINIA: 'VA',
  WISCONSIN: 'WI',
};

const STATES_REQUIRING_SMOKE_CO = new Set(['CA', 'IL', 'VA', 'WI', 'TX']);
const SMOKE_CO_PHOTO_RE = /\b(?:smoke|carbon\s*monoxide|co\s*(?:detector|alarm)s?|smoke\s*[/&]\s*co|co\s*[/&]\s*smoke|sm\s*[/&]\s*co)\b/i;
const SUBJECT_INTERIOR_PHOTO_RE = /\b(?:interior|living(?:\s*room)?|kitchen(?:ette)?|bath(?:room)?|bedroom|bdrm|dining(?:\s*room)?|family\s*room|great\s*room|basement|den|office|study|breakfast(?:\s*(?:room|nook|area))?|laundry|foyer|hall(?:way)?|stair(?:way|s)?|fireplace|pantry|closet|utility|attic|rec(?:reation)?\s*room|mud\s*room|powder\s*room|sunroom|bonus\s*room|smoke\s*detector|co\s*detector)\b/i;
const NON_INTERIOR_CAT_RE = /\b(?:comparable|rental|map|sketch|invoice|insurance|e&o)\b/i;

const getPhotoPreviewSrc = (photo) => {
  if (!photo) return '';
  if (typeof photo === 'string') {
    if (photo.startsWith('data:') || photo.startsWith('http://') || photo.startsWith('https://') || photo.startsWith('blob:')) return photo;
    return photo.length > 50 ? `data:image/jpeg;base64,${photo}` : photo;
  }
  const raw =
    photo.base64_preview ||
    photo.image_preview ||
    photo.base64_image ||
    photo.image_base64 ||
    photo.image_data ||
    photo.data ||
    photo.src ||
    photo.url ||
    '';
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('blob:')) return raw;
  return `data:image/jpeg;base64,${raw}`;
};

const resolveStateCode = (raw) => {
  const clean = String(raw || '').trim().toUpperCase();
  return STATE_NAME_TO_CODE[clean] || clean;
};

export const SubjectInfoCard = ({ id, title, fields, data, extractionAttempted, onDataChange, isEditable = true, editingField, setEditingField, highlightedFields, allData, comparisonData, getComparisonStyle, loading, loadingSection, contractExtracted, setContractExtracted, handleExtract, manualValidations, handleManualValidation, onRevisionButtonClick, revisionHandlers, hideEmptyFields = false }) => {
  const [photoDialogMode, setPhotoDialogMode] = useState(null);

  const rawPhotos = useMemo(() => {
    const photos =
      allData?.extracted_photos ||
      allData?.EXTRACTED_PHOTOS ||
      data?.extracted_photos ||
      data?.EXTRACTED_PHOTOS ||
      allData?.clean_data?.extracted_photos ||
      allData?.clean_data?.EXTRACTED_PHOTOS ||
      [];
    return Array.isArray(photos)
      ? photos.filter((p) => p && p.is_blank !== true && p.is_blank !== 'True')
      : [];
  }, [allData, data]);

  const smokeCoPhotos = useMemo(() => {
    return rawPhotos.filter((p) => {
      const text = [p.caption, p.title, p.normalized_label, p.original_label]
        .filter(Boolean)
        .join(' ');
      return SMOKE_CO_PHOTO_RE.test(text);
    });
  }, [rawPhotos]);

  const subjectInteriorPhotos = useMemo(() => {
    return rawPhotos.filter((p) => {
      const cat = String(p.category || '').trim();
      if (NON_INTERIOR_CAT_RE.test(cat)) return false;
      if (/interior/i.test(cat)) return true;
      const text = [p.caption, p.title, p.normalized_label, p.original_label]
        .filter(Boolean)
        .join(' ');
      if (/\b(?:comparable|comp\s*#?\d+|rental|rent\s*#?\d+|front\s+of\s+subject|rear\s+of\s+subject|street\s+scene|exterior)\b/i.test(text) && !/interior/i.test(text)) {
        return false;
      }
      return SUBJECT_INTERIOR_PHOTO_RE.test(text);
    });
  }, [rawPhotos]);

  const getFieldValue = (field) => {
    const candidateKeys = [field];
    if (field === 'Unit #' || field === 'Unit Number' || field === 'Unit') {
      candidateKeys.push('Unit #', 'Unit Number', 'Unit', 'unit_number', 'unit_id', 'Unit Identifier');
    } else if (field === 'HOA(per month)' || field === 'HOA (per month)') {
      candidateKeys.push('HOA(per month)', 'HOA (per month)', 'PUD Fees (per month)', 'per month');
    } else if (field === 'HOA(per year)' || field === 'HOA (per year)') {
      candidateKeys.push('HOA(per year)', 'HOA (per year)', 'PUD Fees (per year)', 'per year');
    } else if (field === 'PUD') {
      candidateKeys.push('PUD', 'Planned Unit Development (PUD)');
    } else if (typeof field === 'string' && field.includes('Project Type')) {
      candidateKeys.push(
        "Project Type (if applicable):-  PUD  / Condominium / Cooperative / Other (describe)",
        "Project Type (if applicable):- PUD / Condominium / Cooperative / Other (describe)",
        "Project Type (if applicable)",
        "Project Type",
        "ProjectClassificationType",
        "_ClassificationType",
        "PUD"
      );
    } else if (field === 'HOA $') {
      candidateKeys.push('HOA $', 'HOA', 'PUD Fees $', 'Monthly Amount');
    } else if (field === 'as of' || (typeof field === 'string' && field.trim().toLowerCase() === 'as of')) {
      candidateKeys.push('as of', 'as of date', 'Appraisal Effective Date', 'Effective Date of Appraisal', 'Effective Date');
    } else if (field === 'FHA Case #' || field === 'FHA Case No.' || field === 'FHA Case Number') {
      candidateKeys.push('FHA Case #', 'FHA Case No.', 'FHA Case Number');
    } else if (field === "Appraiser's Fee" || field === "Appraiser Fee" || field === "Appraisal Fee") {
      candidateKeys.push("Appraiser's Fee", "Appraiser Fee", "Appraisal Fee", "Total Fee", "Fee");
    } else if (field === '1004MC Addendum' || field === '1004MC Present' || field === '1004MC') {
      candidateKeys.push('1004MC Addendum', '1004MC Present', '1004MC', '1004mc_presence', 'has_1004mc');
    } else if (field === 'ANSI' || field === 'ANSI Comment' || field === 'ANSI Standards') {
      candidateKeys.push('ANSI', 'ANSI Comment', 'ANSI Standards');
    } else if (field === 'Exposure Comment' || field === 'Exposure comment') {
      candidateKeys.push('Exposure Comment', 'Exposure comment', 'Reasonable Exposure Time', 'exposure_comment');
    } else if (field === 'Prior Service Comment' || field === 'Prior service comment' || field === 'Prior Service') {
      candidateKeys.push('Prior Service Comment', 'Prior service comment', 'Prior Service', 'prior_service_comment');
    } else if (
      field === 'Limiting Conditions' ||
      field === 'Statement of Assumptions and Limiting Conditions' ||
      field === 'Limiting Conditions Presence'
    ) {
      candidateKeys.push(
        'Limiting Conditions',
        'Statement of Assumptions and Limiting Conditions',
        'limiting_conditions_presence',
        'limiting_conditions_pages'
      );
    } else if (
      field === "Appraiser's Certification" ||
      field === "Appraiser Certification" ||
      field === "Certification Pages" ||
      field === "Certification Presence"
    ) {
      candidateKeys.push(
        "Appraiser's Certification",
        "Appraiser Certification",
        "certification_presence",
        "certification_pages"
      );
    } else if (
      field === 'UAD Details' ||
      field === 'uad_details'
    ) {
      candidateKeys.push('UAD Details', 'uad_details', 'details_summary');
    } else if (
      field === 'UAD pages present in the report' ||
      field === 'UAD Pages Present in the Report' ||
      field === 'UAD Pages Present' ||
      field === 'UAD Pages' ||
      field === 'UAD Definitions Addendum'
    ) {
      candidateKeys.push(
        'UAD pages present in the report',
        'UAD Pages Present in the Report',
        'UAD Pages Present',
        'UAD Pages',
        'UAD Definitions Addendum',
        'has_uad_pages'
      );
    } else if (
      field === 'USPAP / Appraisal and Report Identification' ||
      field === 'Appraisal and Report Identification' ||
      field === 'USPAP Addendum' ||
      field === 'USPAP'
    ) {
      candidateKeys.push(
        'USPAP / Appraisal and Report Identification',
        'Appraisal and Report Identification',
        'USPAP Addendum',
        'USPAP',
        'has_uspap_identification',
        'uspap_identification_presence'
      );
    } else if (
      field === 'USPAP Reporting Option' ||
      (typeof field === 'string' && field.includes('USPAP reporting option'))
    ) {
      candidateKeys.push(
        'This report was prepared under the following USPAP reporting option:\nAppraisal Report A written report prepared under Standards Rule 2-2(a).\nRestricted Appraisal Report A written report prepared under Standards Rule 2-2(b).',
        'This report was prepared under the following USPAP reporting option:',
        'USPAP Reporting Option',
        'USPAP Reporting Options'
      );
    }

    for (const k of candidateKeys) {
      if (data && data[k] !== undefined && data[k] !== null && data[k] !== '') return data[k];
      if (data && data.Subject && data.Subject[k] !== undefined && data.Subject[k] !== null && data.Subject[k] !== '') return data.Subject[k];
      if (data && data.SUBJECT && data.SUBJECT[k] !== undefined && data.SUBJECT[k] !== null && data.SUBJECT[k] !== '') return data.SUBJECT[k];
      if (data && data.RECONCILIATION && data.RECONCILIATION[k] !== undefined && data.RECONCILIATION[k] !== null && data.RECONCILIATION[k] !== '') return data.RECONCILIATION[k];
      if (data && data.Reconciliation && data.Reconciliation[k] !== undefined && data.Reconciliation[k] !== null && data.Reconciliation[k] !== '') return data.Reconciliation[k];
      if (allData && allData[k] !== undefined && allData[k] !== null && allData[k] !== '') return allData[k];
      if (allData && allData.Subject && allData.Subject[k] !== undefined && allData.Subject[k] !== null && allData.Subject[k] !== '') return allData.Subject[k];
      if (allData && allData.SUBJECT && allData.SUBJECT[k] !== undefined && allData.SUBJECT[k] !== null && allData.SUBJECT[k] !== '') return allData.SUBJECT[k];
      if (allData && allData.PUD_INFO && allData.PUD_INFO[k] !== undefined && allData.PUD_INFO[k] !== null && allData.PUD_INFO[k] !== '') return allData.PUD_INFO[k];
      if (allData && allData.RECONCILIATION && allData.RECONCILIATION[k] !== undefined && allData.RECONCILIATION[k] !== null && allData.RECONCILIATION[k] !== '') return allData.RECONCILIATION[k];
      if (allData && allData.Reconciliation && allData.Reconciliation[k] !== undefined && allData.Reconciliation[k] !== null && allData.Reconciliation[k] !== '') return allData.Reconciliation[k];
      if (allData && allData.CERTIFICATION && allData.CERTIFICATION[k] !== undefined && allData.CERTIFICATION[k] !== null && allData.CERTIFICATION[k] !== '') return allData.CERTIFICATION[k];
      if (allData && allData.Certification && allData.Certification[k] !== undefined && allData.Certification[k] !== null && allData.Certification[k] !== '') return allData.Certification[k];
    }
    return '';
  };

  const renderGridItem = (field) => {
    const isHighlighted = highlightedFields.includes(field);
    const itemStyle = {};
    if (extractionAttempted && (data[field] === undefined || data[field] === null || data[field] === '')) {
      itemStyle.padding = '4px';
      itemStyle.borderRadius = '4px';
    }

    let displayValue = getFieldValue(field);

    let fieldPath = (data && data.Subject && data.Subject[field] !== undefined)
      ? ['Subject', field]
      : (data && data.SUBJECT && data.SUBJECT[field] !== undefined)
        ? ['SUBJECT', field]
        : (data && data[field] !== undefined)
          ? [field]
          : (allData && allData.Subject && allData.Subject[field] !== undefined)
            ? ['Subject', field]
            : (allData && allData.SUBJECT && allData.SUBJECT[field] !== undefined)
              ? ['SUBJECT', field]
              : (allData && allData[field] !== undefined)
                ? [field]
                : (allData && allData.RECONCILIATION && allData.RECONCILIATION[field] !== undefined)
                  ? ['RECONCILIATION', field]
                  : [field];

    const comparisonStyle = getComparisonStyle ? getComparisonStyle(field, displayValue, comparisonData?.[field]) : {};

    const isLongCommentField = ['ANSI', 'Exposure Comment', 'Prior Service Comment'].includes(field) || (typeof field === 'string' && field.includes('Project Type'));
    const displayLabel = (field === 'HOA(per month)' || field === 'HOA (per month)')
      ? 'HOA (per month)'
      : (field === 'HOA(per year)' || field === 'HOA (per year)')
        ? 'HOA (per year)'
        : field;

    const isStateField = field === 'State';
    const isOccupantField = ['occupant', 'occupancy'].includes(String(field || '').trim().toLowerCase());
    const stateCode = isStateField ? resolveStateCode(displayValue) : '';
    const rawYearBuilt = String(
      data?.['Year Built'] || data?.Improvements?.['Year Built'] || allData?.['Year Built'] || ''
    );
    const yrMatch = rawYearBuilt.match(/\b(19\d\d|20\d\d)\b/);
    const gaRequiresCo = stateCode === 'GA' && (yrMatch ? parseInt(yrMatch[1], 10) > 2008 : false);
    const showSmokeCoIndicator =
      isStateField && (STATES_REQUIRING_SMOKE_CO.has(stateCode) || gaRequiresCo || (stateCode === 'GA' && smokeCoPhotos.length > 0));

    const smokeCoCommentText = showSmokeCoIndicator
      ? [
        getFieldValue('Smoke detector comment'),
        getFieldValue('CO detector comment'),
        getFieldValue('CO detector(s) comment'),
        data?.['Smoke detector comment'],
        data?.['CO detector comment'],
        allData?.['Smoke detector comment'],
        allData?.['CO detector comment'],
        allData?.Subject?.['Smoke detector comment'],
        allData?.Subject?.['CO detector comment'],
        allData?.Improvements?.['Additional features'],
        allData?.IMPROVEMENTS?.['Additional features'],
      ]
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
        .map((v) => (typeof v === 'object' && v.value !== undefined ? String(v.value) : String(v)))
        .join(' ')
        .toLowerCase()
      : '';
    const hasSmokeCoComment =
      showSmokeCoIndicator &&
      (smokeCoCommentText.includes('smoke') ||
        smokeCoCommentText.includes('carbon monoxide') ||
        smokeCoCommentText.includes('co detector') ||
        smokeCoCommentText.includes('co alarm') ||
        smokeCoCommentText.includes('smoke/co'));

    const hasSmokeCoPhoto = smokeCoPhotos.length > 0;
    const smokeCoLabel = hasSmokeCoPhoto
      ? (hasSmokeCoComment ? `CO/SM Photo (${smokeCoPhotos.length})` : `CO/SM Photo (${smokeCoPhotos.length}) · No Comment`)
      : 'No CO/SM Photo';
    const smokeCoTooltip = hasSmokeCoPhoto
      ? `Smoke/CO detector photo present (${smokeCoPhotos.length})${hasSmokeCoComment ? ' & comment present' : ' (comment not found)'} — click to view image${smokeCoPhotos.length > 1 ? 's' : ''}`
      : `No Smoke/CO detector photo found${hasSmokeCoComment ? ' (comment present)' : ' (comment & photo missing)'}`;
    const smokeCoBadgeColors = hasSmokeCoPhoto
      ? (hasSmokeCoComment
        ? { bg: '#dcfce7', color: '#166534', border: '#86efac' }
        : { bg: '#fef3c7', color: '#92400e', border: '#fcd34d' })
      : { bg: '#fee2e2', color: '#991b1b', border: '#fca5a5' };

    const hasLabelBadge = showSmokeCoIndicator || isOccupantField;

    return (
      <div
        key={field}
        className={`subject-grid-item ${isHighlighted ? 'highlighted-field' : ''}`}
        style={{
          ...itemStyle,
          ...comparisonStyle,
          color: 'inherit',
          gridColumn: isLongCommentField ? '1 / -1' : 'auto'
        }}
      >
        <div style={hasLabelBadge ? { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '0.25rem' } : undefined}>
          <span
            className="field-label"
            onClick={() => isEditable !== false && setEditingField && setEditingField(fieldPath)}
            style={{ cursor: isEditable !== false ? 'pointer' : 'default', userSelect: 'none', ...(hasLabelBadge ? { marginBottom: 0 } : {}) }}
          >
            {displayLabel}
          </span>
          {showSmokeCoIndicator && (
            <Tooltip title={smokeCoTooltip}>
              <Box
                component={hasSmokeCoPhoto ? 'button' : 'span'}
                type={hasSmokeCoPhoto ? 'button' : undefined}
                onClick={hasSmokeCoPhoto ? (e) => { e.stopPropagation(); setPhotoDialogMode('smokeCo'); } : undefined}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  px: 0.9,
                  py: 0.25,
                  borderRadius: '999px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  lineHeight: 1.2,
                  bgcolor: smokeCoBadgeColors.bg,
                  color: smokeCoBadgeColors.color,
                  border: `1px solid ${smokeCoBadgeColors.border}`,
                  cursor: hasSmokeCoPhoto ? 'pointer' : 'default',
                  whiteSpace: 'nowrap',
                  '&:hover': hasSmokeCoPhoto ? { filter: 'brightness(0.95)' } : undefined,
                }}
              >
                <PhotoCameraIcon sx={{ fontSize: 13 }} />
                <span>{smokeCoLabel}</span>
              </Box>
            </Tooltip>
          )}
          {isOccupantField && (
            <Tooltip
              title={
                subjectInteriorPhotos.length > 0
                  ? `Click to view all Subject Interior photos (${subjectInteriorPhotos.length})`
                  : 'Click to view Subject Interior photos (none extracted yet)'
              }
            >
              <Box
                component="button"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPhotoDialogMode('interior');
                }}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  px: 0.9,
                  py: 0.25,
                  borderRadius: '999px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  lineHeight: 1.2,
                  bgcolor: '#fef3c7',
                  color: '#92400e',
                  border: '1px solid #fcd34d',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  '&:hover': { filter: 'brightness(0.95)' },
                }}
              >
                <PhotoCameraIcon sx={{ fontSize: 13 }} />
                <span>Please check the photo's</span>
              </Box>
            </Tooltip>
          )}
        </div>

        <EditableField
          fieldPath={fieldPath}
          value={displayValue}
          onDataChange={(path, val) => {
            if (onDataChange) {
              onDataChange(path, val);
            }
          }}
          editingField={editingField}
          setEditingField={setEditingField}
          isMissing={false}
          allData={{ ...(allData || data), comparisonData: comparisonData || (allData || data)?.comparisonData }}
          isEditable={isEditable !== false}
          manualValidations={manualValidations}
          handleManualValidation={handleManualValidation}
          revisionHandlers={revisionHandlers}
        />
      </div>
    );
  };

  return (
    <Paper id={id} elevation={1} sx={{ mb: 4, borderRadius: 2, overflow: 'hidden', borderTop: '3px solid', borderTopColor: 'secondary.main' }} className="subject-info-card">
      <Box sx={{ bgcolor: 'grey.50', color: 'text.primary', borderBottom: '1px solid', borderColor: 'grey.200', px: 2, py: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, zIndex: 10 }}>
        <Typography variant="h6" component="div" sx={{ fontSize: '1.1rem', fontWeight: 'bold' }}>{title}</Typography>
        {onRevisionButtonClick && (
          <Tooltip title="Revision Language">
            <IconButton onClick={onRevisionButtonClick} size="small" sx={{ color: 'text.secondary', float: 'right', ml: 'auto' }}><LibraryBooksIcon /></IconButton>
          </Tooltip>
        )}
      </Box>
      {loading && loadingSection === id && (
        <Box sx={{ width: '100%' }}><LinearProgress /></Box>
      )}
      <Box className="card-body subject-grid-container" sx={{ p: 2 }}>
        {fields
          .filter(field =>
            (!hideEmptyFields || (getFieldValue(field) !== undefined && getFieldValue(field) !== null && String(getFieldValue(field)).trim() !== ''))
          )
          .map(field => renderGridItem(field))
        }
      </Box>

      {(() => {
        const activePhotos = photoDialogMode === 'interior' ? subjectInteriorPhotos : smokeCoPhotos;
        const dialogHeading = photoDialogMode === 'interior'
          ? `Subject Interior Photos (${activePhotos.length})`
          : `Smoke / CO Detector Photos (${activePhotos.length})`;
        return (
          <Dialog
            open={Boolean(photoDialogMode)}
            onClose={() => setPhotoDialogMode(null)}
            maxWidth="md"
            fullWidth
          >
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1.5 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <PhotoCameraIcon fontSize="small" color="primary" />
                <Typography variant="subtitle1" fontWeight={700}>
                  {dialogHeading}
                </Typography>
              </Box>
              <IconButton size="small" onClick={() => setPhotoDialogMode(null)} aria-label="Close">
                <CloseIcon fontSize="small" />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers>
              {activePhotos.length === 0 ? (
                <Box sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                  <Typography variant="body2">
                    {photoDialogMode === 'interior'
                      ? 'No Subject Interior photos were found in the extracted report photos.'
                      : 'No Smoke / CO Detector photos were found.'}
                  </Typography>
                </Box>
              ) : (
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 2 }}>
                  {activePhotos.map((photo, idx) => {
                    const src = getPhotoPreviewSrc(photo);
                    const label = photo.caption || photo.title || photo.normalized_label || photo.original_label || `Photo ${idx + 1}`;
                    return (
                      <Paper key={photo.id || idx} variant="outlined" sx={{ p: 1.25, borderRadius: 2 }}>
                        {src ? (
                          <Box
                            component="img"
                            src={src}
                            alt={label}
                            sx={{
                              width: '100%',
                              maxHeight: 280,
                              objectFit: 'contain',
                              borderRadius: 1,
                              bgcolor: '#0f172a',
                              display: 'block',
                              mb: 1,
                            }}
                          />
                        ) : (
                          <Box sx={{ p: 3, textAlign: 'center', color: 'text.secondary', bgcolor: 'grey.100', borderRadius: 1, mb: 1 }}>
                            Image preview unavailable
                          </Box>
                        )}
                        <Typography variant="body2" fontWeight={600}>{label}</Typography>
                        {photo.page && (
                          <Typography variant="caption" color="text.secondary">
                            Page {photo.page}
                          </Typography>
                        )}
                      </Paper>
                    );
                  })}
                </Box>
              )}
            </DialogContent>
          </Dialog>
        );
      })()}
    </Paper>
  );
};
