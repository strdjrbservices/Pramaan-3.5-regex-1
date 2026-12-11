/**
 * XML and form type detection utilities for Subject.
 */

export const detectFormTypeFromXmlString = (xmlString) => {
  if (!xmlString) return null;
  if (xmlString.startsWith('PK')) return null;
  try {
    // 0. Check UAD 3.6 / Appraisal Version #1
    if (
      /MISMOReferenceModelIdentifier\s*=\s*["']3\.6/i.test(xmlString) ||
      /<AboutVersionIdentifier>\s*1\s*<\/AboutVersionIdentifier>/i.test(xmlString) ||
      /URAR\s+Delivery\s+Specification/i.test(xmlString) ||
      /Appraisal\s+Version\s+#?1/i.test(xmlString) ||
      (/<DocumentType>AppraisalReport<\/DocumentType>/i.test(xmlString) && /FNM_FRE/i.test(xmlString))
    ) {
      return 'Appraisal Version #1';
    }

    const reportMatch = xmlString.match(/<REPORT\b([^>]*)/i);
    const reportAttrs = reportMatch ? reportMatch[1] : '';

    const formNameRegex = /<FORM\b[^>]*\bAppraisalReportContentName="([^"]+)"/gi;
    const formMatches = [];
    let match;
    while ((match = formNameRegex.exec(xmlString)) !== null) {
      formMatches.push(match[1]);
    }

    const formIdRegex = /<FORM\b[^>]*\bAppraisalReportContentIdentifier="([^"]+)"/gi;
    const formIdentifiers = [];
    while ((match = formIdRegex.exec(xmlString)) !== null) {
      formIdentifiers.push(match[1]);
    }

    const combined = (reportAttrs + ' ' + formMatches.join(' ') + ' ' + formIdentifiers.join(' ')).toUpperCase();
    const hasRentTag = /<(?:RESIDENTIAL_RENT_SCHEDULE|SINGLE_FAMILY_RENT_SCHEDULE)\b/i.test(xmlString);
    const has1007 = [...formMatches, ...formIdentifiers].some(f =>
      /\b(?:1007|FNM\s*1007|FRE\s*1000|SRX)\b|SINGLE\s*FAMILY\s*(?:COMPARABLE\s*)?RENT/i.test(f)
    ) || (hasRentTag && !combined.includes('1025') && !combined.includes('SMALL RESIDENTIAL'));

    if (combined.includes('1025') || combined.includes('SMALL RESIDENTIAL') || combined.includes('2-4 UNIT') || combined.includes('FRE72')) {
      return has1007 ? '1025 + 1007' : '1025';
    }
    if (combined.includes('1073') || combined.includes('CONDOMINIUM') || combined.includes('FRE465')) {
      return has1007 ? '1073 + 1007' : '1073';
    }
    if (combined.includes('1004C') || combined.includes('MANUFACTURED') || combined.includes('70B') || combined.includes('FRE70B') || combined.includes('FRE 70B')) {
      return has1007 ? '1004C + 1007' : '1004C';
    }
    if (combined.includes('1004D')) {
      return '1004D';
    }
    if (combined.includes('2055')) {
      return '2055';
    }
    if (combined.includes('1075')) {
      return '1075';
    }
    if (combined.includes('2090')) {
      return '2090';
    }
    if (combined.includes('2095')) {
      return '2095';
    }
    if (combined.includes('203K')) {
      return '203k-FHA';
    }
    if (combined.includes('1004') || combined.includes('URAR') || combined.includes('FRE70')) {
      // Strip base64 <DOCUMENT>/<EMBEDDED_FILE> payloads before text keyword matching
      const xmlNoBinary = xmlString.replace(/<(?:DOCUMENT|EMBEDDED_FILE)\b[^>]*>[\s\S]*?<\/(?:DOCUMENT|EMBEDDED_FILE)>/gi, '');

      const isSubjectTo =
        xmlNoBinary.includes('SubjectToCompletion') ||
        xmlNoBinary.includes('SubjectToRepairs') ||
        /subject\s+to\s+completion/i.test(xmlNoBinary) ||
        /subject\s+to\s+the\s+following\s+repairs/i.test(xmlNoBinary);

      const isAsIsOrArv =
        /as[\s_-]*is["'\s]+(?:market\s+)?value/i.test(xmlNoBinary) ||
        /"as[\s_-]*is"\s*(?:market\s+)?value/i.test(xmlNoBinary) ||
        /as[\s_-]*is\s*(?:&|and)\s*as[\s_-]*complete/i.test(xmlNoBinary) ||
        /as[\s_-]*is\s*addendum/i.test(xmlNoBinary) ||
        /\barv\b/i.test(xmlNoBinary) ||
        /after\s*repair\s*value/i.test(xmlNoBinary);

      if (isSubjectTo && isAsIsOrArv) {
        return '1004 Subject-To ARV w/ As-Is';
      }
      return has1007 ? '1004 + 1007' : '1004';
    }
    if (combined.includes('ERC') || combined.includes('ECR')) {
      return 'ERC';
    }
    if (combined.includes('1007') || combined.includes('RENT SCHEDULE')) {
      return '1007';
    }
    if (combined.includes('216')) {
      return '216';
    }
    if (combined.includes('1004MC') || combined.includes('MARKET CONDITIONS ADDENDUM')) {
      return '1004MC';
    }
    return '1004';
  } catch (e) {
    console.error('Error detecting XML form type:', e);
    return null;
  }
};

export const detectFormTypeFromXmlFile = (file, callback) => {
  if (!file || typeof callback !== 'function') return;
  if (file.name && file.name.toLowerCase().endsWith('.zip')) {
    callback('Appraisal Version #1');
    return;
  }
  try {
    if (file.size <= 500000) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const detected = detectFormTypeFromXmlString(e.target?.result);
        if (detected) callback(detected);
      };
      reader.readAsText(file);
    } else {
      const headReader = new FileReader();
      headReader.onload = (eHead) => {
        const headText = eHead.target?.result || '';
        const tailReader = new FileReader();
        tailReader.onload = (eTail) => {
          const tailText = eTail.target?.result || '';
          const detected = detectFormTypeFromXmlString(headText + '\n' + tailText);
          if (detected) callback(detected);
        };
        tailReader.readAsText(file.slice(Math.max(0, file.size - 300000)));
      };
      headReader.readAsText(file.slice(0, 200000));
    }
  } catch (err) {
    console.error('Error reading XML file for detection:', err);
  }
};

export const normalizeExtractedFormType = (raw, currentSelectedType) => {
  if (!raw) return currentSelectedType || null;
  const s = String(raw).trim();
  const has216Suffix = /\+\s*216\b/i.test(s);
  const baseRaw = s.replace(/\s*\+\s*216\b/gi, '').trim() || s;
  const upper = baseRaw.toUpperCase();
  const with216 = (base) => (has216Suffix && base && !String(base).includes('216') ? `${base} + 216` : base);
  if (
    upper.includes('ARV') ||
    (upper.includes('SUBJECT') && upper.includes('AS-IS')) ||
    (upper.includes('SUBJECT') && upper.includes('AS IS')) ||
    (upper.includes('SUBJECT') && upper.includes('TO'))
  ) {
    return with216('1004 Subject-To ARV w/ As-Is');
  }
  if (currentSelectedType === '1004 Subject-To ARV w/ As-Is' && (upper === '1004' || upper === 'URAR' || upper === 'FRE70')) {
    return with216('1004 Subject-To ARV w/ As-Is');
  }
  if ((upper.includes('1004C') && upper.includes('1007')) || upper === '1004C + 1007') return with216('1004C + 1007');
  if ((upper.includes('1004') && upper.includes('1007')) || upper === '1004 + 1007') return with216('1004 + 1007');
  if ((upper.includes('1025') && upper.includes('1007')) || upper === '1025 + 1007') return with216('1025 + 1007');
  if ((upper.includes('1073') && upper.includes('1007')) || upper === '1073 + 1007') return with216('1073 + 1007');
  if (upper.includes('1025') || upper.includes('SMALL RESIDENTIAL')) return with216('1025');
  if (upper.includes('1073') || upper.includes('465') || upper.includes('CONDOMINIUM')) return with216('1073');
  if (upper.includes('1004C') || upper.includes('MANUFACTURED') || upper.includes('70B') || upper.includes('FRE70B') || upper.includes('FRE 70B')) return with216('1004C');
  if (upper.includes('1004D')) return with216('1004D');
  if (upper.includes('2055')) return with216('2055');
  if (upper.includes('1075')) return with216('1075');
  if (upper.includes('2090')) return with216('2090');
  if (upper.includes('2095')) return with216('2095');
  if (upper.includes('203K')) return with216('203k-FHA');
  if (upper.includes('1007')) return with216('1007');
  if (upper.includes('216')) return '216';
  if (upper.includes('1004MC')) return with216('1004MC');
  if (upper.includes('1004') || upper.includes('URAR') || upper.includes('FRE70')) return with216('1004');
  if (upper.includes('ERC') || upper.includes('ECR')) return with216('ERC');
  if (upper.includes('VERSION 1') || upper.includes('VERSION #1') || upper.includes('APPRAISAL VERSION') || upper.includes('UAD 3.6') || upper.includes('3.6')) return 'Appraisal Version #1';
  return s;
};

