/**
 * Dedicated validation helpers for Fannie Mae Form 2090
 * (Individual Cooperative Interest Appraisal Report).
 */

export const FORM_2090_REQUIRED_FIELDS = [
  'Unit #',
  'Expiration Date of Proprietary Lease',
  'Monthly Maintenance Fee',
  'Number of shares attributable to the subject unit',
];

const isEmptyVal = (val) => {
  if (val === null || val === undefined) return true;
  const s = String(val).trim();
  return s === '' || s === '--';
};

export const validateForm2090SubjectAndCoop = (data = {}) => {
  const errors = [];
  const subj = data?.Subject || data?.SUBJECT || data || {};
  const projInfo = data?.['Project Information'] || data?.PROJECT_INFO || data || {};
  const nb = data?.Neighborhood || data?.NEIGHBORHOOD || data || {};

  if (isEmptyVal(subj['Unit #'] ?? data['Unit #'])) {
    errors.push({ field: 'Unit #', message: 'Form 2090 requires Subject Unit #.' });
  }
  if (isEmptyVal(subj['Monthly Maintenance Fee'] ?? data['Monthly Maintenance Fee'])) {
    errors.push({ field: 'Monthly Maintenance Fee', message: 'Form 2090 requires Monthly Maintenance Fee.' });
  }
  if (isEmptyVal(projInfo['Number of shares attributable to the subject unit'] ?? data['Number of shares attributable to the subject unit'])) {
    errors.push({
      field: 'Number of shares attributable to the subject unit',
      message: 'Form 2090 requires the number of shares attributable to the subject unit.',
    });
  }

  const coopAccept = String(
    nb['Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood?'] || ''
  ).trim().toLowerCase();
  if (coopAccept === 'no' || coopAccept === 'n') {
    const desc = nb['Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood? If No, describe'];
    if (isEmptyVal(desc)) {
      errors.push({
        field: 'Cooperative Market Acceptance Description',
        message: 'Description is required when cooperative ownership market acceptance is No.',
      });
    }
  }

  return errors;
};
