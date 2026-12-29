import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Paper,
  Box,
  Typography,
  Chip,
  Grid,
  Card,
  CardMedia,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  IconButton,
  Tooltip,
  Alert,
  Stack,
  Tabs,
  Tab,
  Dialog,
  DialogTitle,
  DialogContent,
  CircularProgress,
  LinearProgress
} from '@mui/material';
import {
  Map as MapIcon,
  Satellite as SatelliteIcon,
  Architecture as ArchitectureIcon,
  Home as HomeIcon,
  RotateRight as RotateRightIcon,
  ContentCopy as ContentCopyIcon,
  Download as DownloadIcon,
  Refresh as RefreshIcon,
  CheckCircle as CheckCircleIcon,
  WarningAmber as WarningAmberIcon,
  Close as CloseIcon,
  Check as CheckIcon,
  Layers as LayersIcon,
  KingBed as BedIcon,
  Bathtub as BathIcon,
  Weekend as LivingIcon,
  Kitchen as KitchenIcon,
  LocalLaundryService as LaundryIcon,
  DirectionsCar as GarageIcon,
  MeetingRoom as RoomIcon,
  Fullscreen as FullscreenIcon,
  PhotoLibrary as PhotoLibraryIcon,
  OpenInNew as OpenInNewIcon,
  OpenWith as OpenWithIcon,
  RestartAlt as RestartAltIcon
} from '@mui/icons-material';
import { VERIFY_IMAGES_URL } from './ImageVerificationBanner';
import { API_BASE_URL } from '../utils/utils.js';
import { InteractiveZoomImageViewer, DraggableDialogPaper } from './InteractiveZoomImageViewer.js';
import {
  getBlankRentalComparableSlots,
  getBlankRentalPhotoSlots
} from '../../../validations/rentScheduleValidation';
import {
  ROOM_THEMES,
  DEFAULT_ROOM_THEME,
  classifyRoomLabel,
  getRoomTheme,
  getSketchGLA,
  getSketchAreasBreakdown,
  parseSketchRooms,
  extractSketchFromBase64
} from '../utils/sketchPdfExtractor';

const getRoomIconComponent = (category) => {
  switch (category) {
    case 'bedrooms':
      return <BedIcon sx={{ fontSize: '14px !important' }} />;
    case 'bathrooms':
      return <BathIcon sx={{ fontSize: '14px !important' }} />;
    case 'living':
      return <LivingIcon sx={{ fontSize: '14px !important' }} />;
    case 'kitchen_dining':
      return <KitchenIcon sx={{ fontSize: '14px !important' }} />;
    case 'garage_parking':
      return <GarageIcon sx={{ fontSize: '14px !important' }} />;
    case 'utility_laundry':
      return <LaundryIcon sx={{ fontSize: '14px !important' }} />;
    case 'openings_outdoor':
      return <ArchitectureIcon sx={{ fontSize: '14px !important' }} />;
    case 'basement':
      return <HomeIcon sx={{ fontSize: '14px !important' }} />;
    default:
      return <RoomIcon sx={{ fontSize: '14px !important' }} />;
  }
};

const cleanAddressArtifacts = (str) => {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/^\s*(?:1[0-9]|[1-9])\s+(?=\d{2,6}(?:-\d{1,6})?\s+[A-Za-z])/, '')
    .replace(/,\s*-\s*,/g, ', ')
    .replace(/,\s*-\s*$/g, '')
    .replace(/^\s*-\s*,\s*/g, '')
    .replace(/\bUnit\s+-\s*,?/gi, '')
    .replace(/\bUnit\s*#?\s*-\b/gi, '')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
};

const getPhotoSrc = (p) => {
  if (!p) return '';
  if (typeof p === 'string') {
    if (p.startsWith('data:') || p.startsWith('http://') || p.startsWith('https://') || p.startsWith('blob:')) return p;
    if (p.length > 50) return `data:image/jpeg;base64,${p}`;
    return p;
  }
  const raw = p.base64_preview || p.image_preview || p.base64_image || p.image_base64 || p.data || p.src || p.image_data || p.url || '';
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('blob:')) return raw;
  return `data:image/jpeg;base64,${raw}`;
};

const generateVectorSketchPreview = (title = 'Building Sketch & Floor Plan', gla = '', areas = [], roomSummary = {}) => {
  const safeTitle = (title || 'Building Sketch & Floor Plan').slice(0, 45);
  const safeGla = gla ? `${Number(String(gla).replace(/,/g, '')).toLocaleString()} Sq Ft GLA` : 'Floor Plan Layout';
  const beds = roomSummary?.bedroom_count ? `${roomSummary.bedroom_count} Bed${roomSummary.bedroom_count > 1 ? 's' : ''}` : '';
  const baths = (roomSummary?.bathroom_display && roomSummary.bathroom_display !== '0' && roomSummary.bathroom_display !== '—')
    ? roomSummary.bathroom_display
    : (roomSummary?.bathroom_count && roomSummary.bathroom_count !== '0' && roomSummary.bathroom_count > 0 ? `${roomSummary.bathroom_count} Bath` : '');
  const areaBoxes = (areas || []).slice(0, 4).map((a, idx) => {
    const col = ['#38bdf8', '#818cf8', '#34d399', '#fbbf24'][idx % 4];
    const lbl = (a.name || a.label || `Level ${idx + 1}`).slice(0, 22);
    const sqftStr = a.sqft ? `${Number(a.sqft).toLocaleString()} Sq Ft` : (a.area || '');
    const x = 50 + (idx % 2) * 280;
    const y = 110 + Math.floor(idx / 2) * 140;
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="250" height="120" rx="8" fill="rgba(15, 23, 42, 0.75)" stroke="${col}" stroke-width="2" stroke-dasharray="6 3"/>
        <rect x="0" y="0" width="250" height="28" rx="8" fill="${col}" fill-opacity="0.18"/>
        <text x="12" y="19" font-family="-apple-system,sans-serif" font-size="12" font-weight="700" fill="${col}">${lbl}</text>
        <text x="12" y="55" font-family="-apple-system,sans-serif" font-size="18" font-weight="800" fill="#ffffff">${sqftStr}</text>
        <text x="12" y="85" font-family="-apple-system,sans-serif" font-size="11" fill="#94a3b8">${a.finish || 'Finished Area Above Grade'}</text>
      </g>
    `;
  }).join('');

  const roomTags = [beds, baths].filter(Boolean).join(' • ');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="skBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e3a8a"/>
    </linearGradient>
    <pattern id="skGrid" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="0.8"/>
    </pattern>
  </defs>
  <rect width="640" height="480" fill="url(#skBg)"/>
  <rect width="640" height="480" fill="url(#skGrid)"/>
  <rect x="12" y="12" width="616" height="456" rx="12" fill="none" stroke="#60a5fa" stroke-width="1.5" stroke-opacity="0.4"/>
  <rect x="12" y="12" width="616" height="52" rx="12" fill="rgba(15, 23, 42, 0.9)"/>
  <text x="28" y="42" font-family="-apple-system,sans-serif" font-size="16" font-weight="700" fill="#f8fafc">${safeTitle}</text>
  <text x="616" y="42" text-anchor="end" font-family="-apple-system,sans-serif" font-size="14" font-weight="700" fill="#38bdf8">${safeGla}</text>
  ${areaBoxes || `
    <rect x="60" y="90" width="520" height="300" rx="10" fill="rgba(30, 41, 59, 0.6)" stroke="#38bdf8" stroke-width="2" stroke-dasharray="6 3"/>
    <text x="320" y="220" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="18" font-weight="700" fill="#ffffff">Architectural Floor Plan Exhibit</text>
    <text x="320" y="255" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="14" font-weight="600" fill="#38bdf8">${safeGla}</text>
    <text x="320" y="285" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="12" fill="#94a3b8">${roomTags ? `${roomTags} • ` : ''}Gross Living Area Breakdown</text>
  `}
  <rect x="12" y="420" width="616" height="48" rx="6" fill="rgba(15, 23, 42, 0.92)"/>
  <text x="28" y="448" font-family="-apple-system,sans-serif" font-size="11" font-weight="600" fill="#94a3b8">ARCHITECTURAL MEASUREMENT &amp; ROOM BREAKDOWN</text>
  <text x="616" y="448" text-anchor="end" font-family="-apple-system,sans-serif" font-size="11" font-weight="600" fill="#60a5fa">${roomTags || 'Spatial Analysis Ready'}</text>
</svg>`;

  try {
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
  } catch (e) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }
};

const generateVectorMapPreview = (title = 'Location Map & Comparables', subjectAddr = '', comps = []) => {
  const safeTitle = (title || 'Location Map & Comparables').slice(0, 45);
  const safeSubj = (subjectAddr || 'Subject Property').slice(0, 50);
  const offsets = [
    [-140, -100], [140, -90], [-160, 90],
    [150, 100], [0, -150], [0, 140]
  ];
  const pinsSvg = (comps || []).slice(0, 6).map((c, idx) => {
    const [ox, oy] = offsets[idx % offsets.length];
    const px = 320 + ox;
    const py = 240 + oy;
    const cnum = c.comp_num || idx + 1;
    const prox = (c.proximity || '').slice(0, 15);
    const price = c.price ? ` • $${c.price}` : '';
    return `
      <line x1="320" y1="240" x2="${px}" y2="${py}" stroke="rgba(59, 130, 246, 0.35)" stroke-width="1.5" stroke-dasharray="4 4"/>
      <g transform="translate(${px}, ${py})">
        <circle r="16" fill="rgba(59, 130, 246, 0.25)" stroke="#3b82f6" stroke-width="2"/>
        <circle r="7" fill="#3b82f6"/>
        <rect x="-65" y="-42" width="130" height="22" rx="4" fill="#0f172a" stroke="#3b82f6" stroke-width="1.2"/>
        <text x="0" y="-27" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="10" font-weight="700" fill="#93c5fd">COMP #${cnum}${price}</text>
        <text x="0" y="26" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="9" font-weight="600" fill="#cbd5e1">${prox}</text>
      </g>
    `;
  }).join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
  <defs>
    <linearGradient id="mapBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e3a8a"/>
    </linearGradient>
    <pattern id="roads" width="80" height="80" patternUnits="userSpaceOnUse">
      <path d="M 0 40 L 80 40 M 40 0 L 40 80" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="2"/>
      <path d="M 0 0 L 80 80 M 80 0 L 0 80" fill="none" stroke="rgba(255,255,255,0.02)" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="640" height="480" fill="url(#mapBg)"/>
  <rect width="640" height="480" fill="url(#roads)"/>
  <rect x="12" y="12" width="616" height="456" rx="12" fill="none" stroke="#0ea5e9" stroke-width="1.5" stroke-opacity="0.3"/>
  <rect x="12" y="12" width="616" height="48" rx="12" fill="rgba(15, 23, 42, 0.85)"/>
  <text x="28" y="42" font-family="-apple-system,sans-serif" font-size="16" font-weight="700" fill="#f8fafc">${safeTitle}</text>
  <text x="616" y="42" text-anchor="end" font-family="-apple-system,sans-serif" font-size="11" font-weight="600" fill="#38bdf8">${comps?.length || 0} COMPS MAPPED</text>
  <g transform="translate(320, 240)">
    <circle r="18" fill="rgba(239, 68, 68, 0.25)" stroke="#ef4444" stroke-width="2"/>
    <circle r="8" fill="#ef4444"/>
    <rect x="-60" y="-45" width="120" height="24" rx="4" fill="#1e293b" stroke="#ef4444" stroke-width="1.5"/>
    <text x="0" y="-29" text-anchor="middle" font-family="-apple-system,sans-serif" font-size="11" font-weight="700" fill="#ffffff">SUBJECT</text>
  </g>
  ${pinsSvg}
  <rect x="12" y="428" width="616" height="40" rx="6" fill="rgba(15, 23, 42, 0.9)"/>
  <text x="28" y="452" font-family="-apple-system,sans-serif" font-size="11" font-weight="500" fill="#94a3b8">Subject: <tspan fill="#f1f5f9" font-weight="600">${safeSubj}</tspan></text>
</svg>`;

  try {
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
  } catch (e) {
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }
};

const extractCompNumberFromLabel = (label) => {
  if (!label) return null;
  const m = label.match(/(?:comp(?:arable)?|rental|listing|sale|no\.?|#)\s*#?\s*([0-9]+)\b/i) || label.match(/^#\s*([0-9]+)\b/);
  if (m) {
    const val = parseInt(m[1], 10);
    if (val >= 1 && val <= 30) return val;
  }
  return null;
};

const isGarbledOrInvalidStreet = (st) => {
  if (!st || typeof st !== 'string') return true;
  const s = st.trim();
  if (!s || s === '(Address pin)' || s === '—') return true;
  if (!/^\d{1,6}(?:-\d{1,6})?\s+[A-Za-z0-9]/.test(s)) return true;
  if (/(?:miles?|m[li]{2,}es?)\b|\d+\.\d+\s*mi/i.test(s)) return true;
  if (/^\d{5}(?:-\d{4})?\s+\d+\.\d+/.test(s)) return true;
  const tokens = s.match(/[A-Za-z0-9]+/g) || [];
  if (tokens.length < 2) return true;
  const allowedTiny = new Set(['N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW', 'ST', 'RD', 'DR', 'LN', 'CT', 'PL', 'AV']);
  const tinyAlpha = tokens.slice(1).filter(t => /^[A-Za-z]+$/.test(t) && t.length <= 2 && !allowedTiny.has(t.toUpperCase()));
  if (tinyAlpha.length >= 3) return true;
  const hasSuffix = /\b(?:Dr|Drive|St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Way|Ct|Court|Lane|Ln|Place|Pl|Tr|Trail|Circle|Cir|Terrace|Ter|Terr|Parkway|Pkwy|Alley|Aly|Loop|Hwy|Highway|Park|Pk|Pike|Cove|Cv|Square|Sq|Ridge|Rdg|Run|Trace|Trce|Point|Pt|Crossing|Xing|Plaza|Plz|Row|Pass|Path|Walk|Bend|Hollow|Holw|Landing|Lndg|Bay|View|Vw|Branch|Br|Creek|Crk|Turnpike|Tpke|Freeway|Fwy|Heights|Hts|Estates|Est|Station|Stn|Glen|Harbor|Hbr|Isle|Island|Knoll|Meadow|Overlook|Pond|Reach|Spring|Spur)\b/i.test(s);
  const alphaTokens = tokens.slice(1).filter(t => /^[A-Za-z]{4,}$/.test(t));
  if (!hasSuffix && tokens[0].length === 5 && alphaTokens.length > 0 && alphaTokens.every(t => t === t.toUpperCase())) {
    return true;
  }
  return false;
};

const splitFullAddress = (addr) => {
  if (!addr || typeof addr !== 'string') return { street: '', city: '', state: '', zipcode: '' };
  const s = cleanAddressArtifacts(addr.trim());
  const m = s.match(/^([^,]+),\s*([A-Za-z\s.'-]+?)[,\s]+([A-Z]{2})\s+(\d{5}(?:-\d{4})?)\s*$/i);
  if (m) {
    return { street: m[1].trim(), city: m[2].trim(), state: m[3].toUpperCase(), zipcode: m[4].trim() };
  }
  const m2 = s.match(/^([^,]+),\s*(.+)$/);
  if (m2) {
    return { street: m2[1].trim(), city: '', state: '', zipcode: '' };
  }
  return { street: s, city: '', state: '', zipcode: '' };
};

const cleanPinAddress = (pin, subjectPin = null, compIndex = null) => {
  if (!pin) return { street: '', city: '', state: '', zipcode: '', fullAddress: '', miles: '', proximity: '', label: '', photo_data: null, raw_pin: null, item_type: 'Comparable' };

  const raw = [pin.label, pin.address, pin.street, pin.raw_text].filter(Boolean).join(' ').trim();
  const isSub = pin.item_type === 'Subject' || /subject/i.test(pin.label || '');
  const isRental = pin.item_type === 'Rental' || /rental/i.test(pin.label || '') || /rental/i.test(pin.raw_text || '');

  // 1. Street Address Normalization
  let street = (pin.street && pin.street !== '(Address pin)') ? pin.street.trim() : '';
  street = cleanAddressArtifacts(street);
  if (street && isGarbledOrInvalidStreet(street)) {
    street = '';
  }
  if (!street) {
    const STREET_SUFFIX_REGEX = '(?:Dr|Drive|St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Way|Ct|Court|Lane|Ln|Place|Pl|Tr|Trail|Circle|Cir|Terrace|Ter|Terr|Parkway|Pkwy|Alley|Aly|Loop|Hwy|Highway|Park|Pk|Pike|Cove|Cv|Square|Sq|Ridge|Rdg|Run|Trace|Trce|Point|Pt|Crossing|Xing|Plaza|Plz|Row|Pass|Path|Walk|Bend|Hollow|Holw|Landing|Lndg|Bay|View|Vw|Branch|Br|Creek|Crk|Turnpike|Tpke|Freeway|Fwy|Heights|Hts|Estates|Est|Station|Stn|Glen|Harbor|Hbr|Isle|Island|Knoll|Meadow|Overlook|Pond|Reach|Spring|Spur)';
    const mSt = raw.match(new RegExp('\\b([0-9]{1,6}(?:-[0-9]{1,6})?\\s+[A-Za-z0-9#\\s.,\'-]+?' + STREET_SUFFIX_REGEX + ')\\b', 'i'));
    if (mSt && !isGarbledOrInvalidStreet(mSt[1].trim())) {
      street = mSt[1].trim();
    } else if (pin.raw_text) {
      // Clean off headers and distance to find street
      let tClean = pin.raw_text
        .replace(/\b(?:SUBJECT|COM[P|R|B|I]+AR?AB[L|I]+E(?:\s*(?:NO\.?|#|:)\s*)*[0-9A-Za-z]*|RENTAL(?:\s*(?:NO\.?|#|:)\s*)*[0-9A-Za-z]*)\b/gi, '')
        .replace(/[0-9]+(?:\.[0-9]+)?\s*(?:miles?|mi|mlles?)(?:\s*(?:[NSEWnsew]{1,2}|North|South|East|West)\b|\b)/gi, '')
        .replace(/[;,.\s]+\b(?:[NSEW]{1,2}|North|South|East|West)\b\s*$/i, '')
        .trim();
      const mNum = tClean.match(/\b([0-9]{1,6}(?:-[0-9]{1,6})?\s+[A-Za-z0-9#\s.,'-]+)/);
      if (mNum) {
        let cand = mNum[1].trim().replace(/[;,.\s]+\b(?:[NSEW]{1,2}|North|South|East|West)\b\s*$/i, '').trim();
        cand = cand.replace(/\s+[~_].*$/, '').trim();
        if (cand.split(/\s+/).length >= 2 && !isGarbledOrInvalidStreet(cand)) street = cand;
      }
    }
    if (!street && pin.grid_data?.street && !isGarbledOrInvalidStreet(String(pin.grid_data.street))) {
      street = String(pin.grid_data.street).trim();
    }
    if (!street && pin.grid_data?.address) {
      const parsed = splitFullAddress(String(pin.grid_data.address));
      if (!isGarbledOrInvalidStreet(parsed.street)) street = parsed.street;
    }
    if (!street && pin.photo_data?.address) {
      const parsed = splitFullAddress(String(pin.photo_data.address));
      if (!isGarbledOrInvalidStreet(parsed.street)) street = parsed.street;
    }
    if (!street && pin.address && pin.address !== '(Address pin)') {
      const parsed = splitFullAddress(String(pin.address));
      if (!isGarbledOrInvalidStreet(parsed.street)) street = parsed.street;
    }
  }
  if (street && street.includes(',')) {
    const parsed = splitFullAddress(street);
    if (parsed.street && !isGarbledOrInvalidStreet(parsed.street)) {
      street = parsed.street;
    }
  }

  // 2. City, State, Zip Normalization
  let city = (pin.city && pin.city !== '—') ? pin.city.trim() : '';
  let state = (pin.state && pin.state !== '—') ? pin.state.trim() : '';
  let zipcode = (pin.zipcode && pin.zipcode !== '—') ? pin.zipcode.trim() : '';

  if (!city || city === '—') {
    const mCsz = raw.match(/([A-Za-z\s]+?)[,\s]+(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\s+([0-9]{5}(?:-[0-9]{4})?)/i);
    if (mCsz && !/Main|Street|Road|Ave|Blvd/i.test(mCsz[1])) {
      if (!city) city = mCsz[1].replace(/,/g, '').trim();
      if (!state) state = mCsz[2].toUpperCase();
      if (!zipcode) zipcode = mCsz[3];
    } else if (pin.photo_data?.city) {
      city = pin.photo_data.city;
      if (!state) state = pin.photo_data.state || '';
      if (!zipcode) zipcode = pin.photo_data.zipcode || '';
    } else if (pin.grid_data?.city) {
      city = pin.grid_data.city;
      if (!state) state = pin.grid_data.state || '';
      if (!zipcode) zipcode = pin.grid_data.zipcode || '';
    } else if (subjectPin?.city) {
      city = subjectPin.city;
      if (!state) state = subjectPin.state || '';
      if (!zipcode) zipcode = subjectPin.zipcode || '';
    }
    if (!state && subjectPin?.state) {
      state = subjectPin.state;
    }
  }

  if (city && /,\s*[A-Z]{2}\s+[0-9]{5}/.test(city)) {
    const mCszParts = city.match(/([A-Za-z\s]+?)[,\s]+([A-Z]{2})\s+([0-9]{5})/);
    if (mCszParts) {
      city = mCszParts[1].trim();
      state = mCszParts[2].toUpperCase();
      zipcode = mCszParts[3];
    }
  }

  // 3. Miles & Proximity Normalization
  let miles = pin.miles ? String(pin.miles) : '';
  let proximity = pin.proximity ? String(pin.proximity) : '';

  if (isSub) {
    miles = '0.00';
    proximity = '0.00 mi (Base)';
  } else {
    if (!miles && pin.distance) {
      const mMiles = pin.distance.match(/([0-9]+(?:\.[0-9]+)?)/);
      if (mMiles) miles = mMiles[1];
    }
    if (!proximity && pin.distance) {
      proximity = `${pin.distance} ${pin.direction || ''}`.trim();
    }
  }

  // 4. Label & Comp / Rental Number Normalization (strictly preserve true labels, never overwrite with fake compIndex)
  let label = pin.label || (isSub ? 'Subject' : (isRental ? 'Rental' : 'Comparable'));
  if (!isSub) {
    const explicitLabelNum = extractCompNumberFromLabel(label);
    if (explicitLabelNum) {
      label = isRental ? `Rental #${explicitLabelNum}` : `Comparable #${explicitLabelNum}`;
    } else {
      label = isRental ? 'Rental' : 'Comparable';
    }
  }

  const fullAddress = cleanAddressArtifacts(`${street}${city ? `, ${city}` : ''}${state ? `, ${state}` : ''}${zipcode ? ` ${zipcode}` : ''}`);

  const isSynthesized = Boolean(
    pin.is_synthesized ||
    pin.isSynthesized ||
    pin.status === 'Verified from Grid & Photo Addenda' ||
    pin.status === 'Verified from Photo Addenda' ||
    pin.status === 'Verified from Rental Schedule'
  );

  return {
    item_type: isSub ? 'Subject' : (isRental ? 'Rental' : 'Comparable'),
    label,
    street: isSynthesized ? '' : street,
    city: isSynthesized ? '' : city,
    state: isSynthesized ? '' : state,
    zipcode: isSynthesized ? '' : zipcode,
    fullAddress: isSynthesized ? '' : fullAddress,
    miles,
    proximity: isSynthesized ? '' : proximity,
    isSynthesized,
    photo_data: pin.photo_data || null,
    raw_pin: pin
  };
};

const getComparablePhotoData = (compInfo, compIndex, scanResult, allData, data) => {
  const isRental = compInfo?.item_type === 'Rental' || 
                   /rental/i.test(compInfo?.label || '') ||
                   compInfo?.isRental;
  const prelinkedPhoto = compInfo?.photo_data || compInfo?.raw_pin?.photo_data;
  if (prelinkedPhoto) {
    const pSt = (compInfo?.street || compInfo?.address || '').trim();
    const phAddr = (prelinkedPhoto.address || '').trim();
    const mPinH = pSt.match(/^([0-9]{1,6}(?:-[0-9]{1,6})?)/);
    const mPhH = phAddr.match(/^([0-9]{1,6}(?:-[0-9]{1,6})?)/);
    const isSalePhotoForRental = Boolean(
      isRental &&
      prelinkedPhoto.sale_price &&
      !prelinkedPhoto.rent_amount &&
      !prelinkedPhoto.monthly_rent &&
      !prelinkedPhoto.is_rental &&
      prelinkedPhoto.category !== 'Rental'
    );
    if (!isSalePhotoForRental && (!mPinH || !mPhH || mPinH[1] === mPhH[1])) {
      return prelinkedPhoto;
    }
  }
  const compPhotosList = scanResult?.comparable_photos || [];
  const allPhotos = allData?.EXTRACTED_PHOTOS || data?.EXTRACTED_PHOTOS || allData?.extracted_photos || data?.extracted_photos ||
                    allData?.clean_data?.EXTRACTED_PHOTOS || data?.clean_data?.EXTRACTED_PHOTOS || [];
  
  const getPhotoAddrStr = (p) => {
    if (!p) return '';
    if (p.address && /\d/.test(p.address)) return p.address;
    if (p.street && /\d/.test(p.street)) return p.street;
    if (p.caption && /^\s*\d{1,6}\s+[A-Za-z0-9]/.test(p.caption)) return p.caption;
    if (p.title && /^\s*\d{1,6}\s+[A-Za-z0-9]/.test(p.title)) return p.title;
    return p.address || p.street || '';
  };

  const withNormalizedPhotoAddr = (p) => {
    if (!p) return null;
    const addr = getPhotoAddrStr(p);
    return p.address ? p : (addr ? { ...p, address: addr } : p);
  };

  const allCandidatePhotos = [
    ...(compPhotosList || []).filter(Boolean),
    ...allPhotos.filter(p => p && (
      p.category === 'Comparable' ||
      p.category === 'Comparable property' ||
      p.category === 'Rental' ||
      p.category === 'Rental property' ||
      /rental/i.test(p.category || '') ||
      /rental/i.test(p.title || '') ||
      /rental/i.test(p.caption || '') ||
      /rental/i.test(p.label || '') ||
      p.is_rental ||
      ((p.comp_number || p.comp_num) && getPhotoAddrStr(p)) ||
      (getPhotoAddrStr(p) && !/subject|map|sketch|floor/i.test(`${p.category || ''} ${p.title || ''} ${p.caption || ''}`)) ||
      p.sale_price ||
      p.rent_amount ||
      p.monthly_rent
    ))
  ];

  const compPhotos = allCandidatePhotos.filter(p => {
    if (!p) return false;
    const pIsRental = p.category === 'Rental' ||
      p.category === 'Rental property' ||
      p.item_type === 'Rental' ||
      p.is_rental ||
      Boolean(p.rent_amount || p.monthly_rent) ||
      /rental/i.test(p.category || '') ||
      /rental/i.test(p.title || '') ||
      /rental/i.test(p.caption || '') ||
      /rental/i.test(p.label || '') ||
      /rental/i.test(p.original_label || '') ||
      /rental/i.test(p.page_title || '');
    return isRental ? pIsRental : !pIsRental;
  });

  if (!compPhotos.length && !allCandidatePhotos.length) return null;

  const norm = (s) => (s || '').toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\bstreet\b/g, 'st')
    .replace(/\bavenue\b/g, 'ave')
    .replace(/\bcourt\b/g, 'ct')
    .replace(/\broad\b/g, 'rd')
    .replace(/\bboulevard\b/g, 'blvd')
    .replace(/\blane\b/g, 'ln')
    .replace(/\s+/g, ' ')
    .trim();

  const isOneCharWordTypo = (a, b) => {
    if (!a || !b || Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
    if (a.length === b.length) {
      let d = 0;
      for (let i = 0; i < a.length; i += 1) {
        if (a[i] !== b[i]) d += 1;
        if (d > 1) return false;
      }
      return d <= 1;
    }
    const [sh, lg] = a.length < b.length ? [a, b] : [b, a];
    let i = 0, j = 0, skipped = false;
    while (i < sh.length && j < lg.length) {
      if (sh[i] === lg[j]) { i += 1; j += 1; }
      else if (!skipped) { skipped = true; j += 1; }
      else return false;
    }
    return true;
  };

  const pinStreet = norm(compInfo?.street || compInfo?.address || '');
  const pinNumMatch = pinStreet.match(/^([0-9]{1,6}(?:-[0-9]{1,6})?)/);
  const pinNum = pinNumMatch ? pinNumMatch[1] : '';

  // 1. Match by address street number & keywords from pin street
  if (pinNum) {
    for (const cp of compPhotos) {
      if (!cp) continue;
      const cpAddrNorm = norm(getPhotoAddrStr(cp));
      const cpNumMatch = cpAddrNorm.match(/^([0-9]{1,6}(?:-[0-9]{1,6})?)/);
      if (cpNumMatch && cpNumMatch[1] === pinNum) {
        const pinWords = pinStreet.split(' ').slice(1).filter(w => w.length >= 4 && !['street', 'road', 'avenue', 'lane', 'drive', 'court'].includes(w));
        const cpWords = cpAddrNorm.split(' ').slice(1).filter(w => w.length >= 4);
        if (!pinWords.length || pinWords.some(w => cpWords.some(cw => cw.includes(w) || w.includes(cw) || isOneCharWordTypo(w, cw)))) {
          return withNormalizedPhotoAddr(cp);
        }
      }
    }
  }

  // 2. Match by verified gridComp address if linked
  if (compInfo?.gridComp?.address && compInfo.gridComp.address !== '—') {
    const gridAddrNorm = norm(compInfo.gridComp.address);
    const mGNum = gridAddrNorm.match(/^([0-9]{1,6})/);
    if (mGNum) {
      const gNum = mGNum[1];
      const gWords = gridAddrNorm.split(' ').slice(1).filter(w => w.length >= 3 && !['st', 'rd', 'ave', 'ln', 'dr', 'ct', 'blvd', 'way', 'pl'].includes(w));
      const searchPool = compPhotos.concat(
        allCandidatePhotos.filter(p => p && !compPhotos.includes(p) && !p.sale_price)
      );
      for (const cp of searchPool) {
        if (!cp) continue;
        const cpAddrNorm = norm(getPhotoAddrStr(cp));
        const cpNumMatch = cpAddrNorm.match(/^([0-9]{1,6})/);
        if (cpNumMatch && cpNumMatch[1] === gNum) {
          const cpWords = cpAddrNorm.split(' ').slice(1).filter(w => w.length >= 3);
          if (!gWords.length || gWords.some(w => cpWords.some(cw => cw.includes(w) || w.includes(cw) || isOneCharWordTypo(w, cw)))) {
            return withNormalizedPhotoAddr(cp);
          }
        }
      }
    }
  }

  // 3. Match by explicit comp / rental number (ONLY if explicitly labeled or verified gridCompNum)
  const targetCompNum = extractCompNumberFromLabel(compInfo?.label) || (compInfo?.gridComp?.matchStatus !== 'mismatch' ? compInfo?.gridComp?.gridCompNum : null);
  if (targetCompNum) {
    const byNum = compPhotos.find(cp => cp && (cp.comp_number === targetCompNum || cp.comp_num === targetCompNum));
    if (byNum) {
      // Validate photo address does not conflict with pinStreet house number
      if (pinNum) {
        const cpAddrNorm = norm(getPhotoAddrStr(byNum));
        const cpNumMatch = cpAddrNorm.match(/^([0-9]{1,6})/);
        if (!cpNumMatch || cpNumMatch[1] === pinNum) {
          return withNormalizedPhotoAddr(byNum);
        }
      } else {
        return withNormalizedPhotoAddr(byNum);
      }
    }
  }

  // 4. Match by Proximity / Distance (e.g. 2.79 miles or 0.29 miles)
  const distMatch = (compInfo?.proximity || compInfo?.miles || '').match(/([0-9]+\.[0-9]+)/);
  if (distMatch) {
    const dVal = distMatch[1];
    const byDist = compPhotos.find(cp => cp && (cp.proximity || '').includes(dVal));
    if (byDist) return withNormalizedPhotoAddr(byDist);
  }

  // 5. Exact address fallback for Rentals (handles General EXTRACTED_PHOTOS or Rentals sharing a Sales Comp property)
  if (isRental) {
    const candidateTargetAddrs = [compInfo?.gridComp?.address, compInfo?.street, compInfo?.address]
      .filter(a => a && a !== '—')
      .map(a => norm(a));
    for (const targetAddr of candidateTargetAddrs) {
      const tNumMatch = targetAddr.match(/^([0-9]{1,6}(?:-[0-9]{1,6})?)/);
      if (!tNumMatch) continue;
      const tNum = tNumMatch[1];
      const tWords = targetAddr.split(' ').slice(1).filter(w => w.length >= 3 && !['st', 'rd', 'ave', 'ln', 'dr', 'ct', 'blvd', 'way', 'pl'].includes(w));
      const matches = [];
      for (const cp of allCandidatePhotos) {
        const rawCpAddr = getPhotoAddrStr(cp);
        if (!cp || !rawCpAddr) continue;
        const cpAddrNorm = norm(rawCpAddr);
        const cpNumMatch = cpAddrNorm.match(/^([0-9]{1,6}(?:-[0-9]{1,6})?)/);
        if (cpNumMatch && cpNumMatch[1] === tNum) {
          const cpWords = cpAddrNorm.split(' ').slice(1).filter(w => w.length >= 3);
          if (!tWords.length || tWords.some(w => cpWords.some(cw => cw.includes(w) || w.includes(cw) || isOneCharWordTypo(w, cw)))) {
            matches.push(cp);
          }
        }
      }
      if (matches.length > 0) {
        // Strictly prefer Rental / non-sale photos (e.g. Page 22 Rental) over Sales Comp photos with sale_price (e.g. Page 21)
        const bestRental = matches.find(cp => compPhotos.includes(cp) || !cp.sale_price);
        return withNormalizedPhotoAddr(bestRental || matches[0]);
      }
    }
  }

  return null;
};

const getSubjectPhotoData = (allData, data) => {
  const allPhotos = allData?.EXTRACTED_PHOTOS || data?.EXTRACTED_PHOTOS || allData?.extracted_photos || data?.extracted_photos || [];
  return allPhotos.find(p => p && (p.category === 'Subject' || /front/i.test(p.caption || '') || /front/i.test(p.title || ''))) || null;
};

const normalizeAddressForCompare = (str) => {
  if (!str) return '';
  return str.toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\bstreet\b/g, 'st')
    .replace(/\bavenue\b/g, 'ave')
    .replace(/\bcourt\b/g, 'ct')
    .replace(/\broad\b/g, 'rd')
    .replace(/\bboulevard\b/g, 'blvd')
    .replace(/\blane\b/g, 'ln')
    .replace(/\bplace\b/g, 'pl')
    .replace(/\bdrive\b/g, 'dr')
    .replace(/\bway\b/g, 'wy')
    .replace(/\bnorth\b/g, 'n')
    .replace(/\bsouth\b/g, 's')
    .replace(/\beast\b/g, 'e')
    .replace(/\bwest\b/g, 'w')
    .replace(/\s+/g, ' ')
    .trim();
};

const compareAddresses = (mapAddr, gridAddr) => {
  const normMap = normalizeAddressForCompare(mapAddr);
  const normGrid = normalizeAddressForCompare(gridAddr);
  if (!normMap || !normGrid || normGrid === '—') return { status: 'missing', label: 'No Data' };

  if (normMap === normGrid) return { status: 'match', label: 'Match' };

  const mMapNum = normMap.match(/^(\d+)/);
  const mGridNum = normGrid.match(/^(\d+)/);

  // If both addresses have a house number, they MUST match to be considered a match or near match
  if (mMapNum && mGridNum) {
    if (mMapNum[1] === mGridNum[1]) {
      const STOP_ADDR = new Set([
        'st', 'ave', 'rd', 'dr', 'ln', 'ct', 'pl', 'blvd', 'wy', 'way', 'cir', 'pkwy', 'tr', 'ter', 'hwy',
        'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'
      ]);
      const mapStreetPart = normMap.split(' ').slice(1).filter(w => w && !STOP_ADDR.has(w) && !/^\d{5}$/.test(w));
      const gridStreetPart = normGrid.split(' ').slice(1).filter(w => w && !STOP_ADDR.has(w) && !/^\d{5}$/.test(w));
      if (mapStreetPart.length > 0 && gridStreetPart.length > 0) {
        const isOneCharTypo = (a, b) => {
          if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
          if (a.length === b.length) {
            let diffs = 0;
            for (let i = 0; i < a.length; i += 1) {
              if (a[i] !== b[i]) diffs += 1;
              if (diffs > 1) return false;
            }
            return diffs <= 1;
          }
          const [sh, lg] = a.length < b.length ? [a, b] : [b, a];
          let i = 0, j = 0, skipped = false;
          while (i < sh.length && j < lg.length) {
            if (sh[i] === lg[j]) { i += 1; j += 1; }
            else if (!skipped) { skipped = true; j += 1; }
            else return false;
          }
          return true;
        };
        const common = mapStreetPart.filter(w =>
          gridStreetPart.some(gw => gw === w || (w.length >= 3 && gw.length >= 3 && (gw.includes(w) || w.includes(gw) || isOneCharTypo(w, gw))))
        );
        if (common.length >= 1) {
          return { status: 'match', label: 'Match' };
        }
        return { status: 'mismatch', label: 'Mismatch' };
      }
      return { status: 'partial', label: 'Near Match' };
    }
    // Different house numbers: DEFINITIVELY a mismatch (different properties on the same street)
    return { status: 'mismatch', label: 'Mismatch' };
  }

  // Only check street words overlap if at least one address lacked a house number (e.g. street-only pin)
  const mapWords = normMap.split(' ');
  const gridWords = normGrid.split(' ');
  const common = mapWords.filter(w => w.length > 2 && gridWords.some(gw => gw === w));
  if (common.length >= 2) {
    return { status: 'partial', label: 'Near Match' };
  }

  return { status: 'mismatch', label: 'Mismatch' };
};

const getSubjectGridData = (data, allData) => {
  const root = { ...(allData || {}), ...(data || {}) };
  const subj = root.Subject || root.SUBJECT || {};
  const sGrid = root.SALES_GRID || root['Sales Grid'] || root.sales_grid ||
                root.clean_data?.['Sales Grid'] || root.fields?.['Sales Grid'] ||
                root.clean_data?.SALES_GRID || root.fields?.SALES_GRID || {};

  const street = subj['Property Address'] || subj['Address'] || subj['Physical Address'] || root['Property Address'] || root['Physical Address'] || root['Full Address'] || sGrid['Subject Address'] || sGrid.Subject?.Address || '';
  const city = subj['City'] || root['City'] || '';
  const state = subj['State'] || root['State'] || '';
  const zip = subj['Zip Code'] || subj['Zip'] || root['Zip Code'] || root['Zip'] || '';

  let full = '';
  if (street && city && state) {
    full = `${street}, ${city}, ${state} ${zip}`.trim();
  } else {
    full = street || (city && state ? `${city}, ${state} ${zip}`.trim() : '');
  }

  return {
    street: street || full,
    city,
    state,
    zipcode: zip,
    fullAddress: full || '—',
    proximity: 'Subject Base'
  };
};

const parseNumericValue = (val) => {
  if (val === null || val === undefined || val === '') return null;
  const m = String(val).replace(/,/g, '').match(/([0-9]+(?:\.[0-9]+)?)/);
  return m ? parseFloat(m[1]) : null;
};

const isAppraisalVersion1Report = (data, allData, propFlag = false) => {
  if (propFlag) return true;
  const root = { ...(allData || {}), ...(data || {}) };
  const summary = root.SUMMARY || root.Summary || {};
  const fields = root.fields || {};
  const ver =
    root['Appraisal Version'] ||
    summary['Appraisal Version'] ||
    fields['Appraisal Version'] ||
    root.formType ||
    root.form_type ||
    '';
  const verStr = String(ver).trim();
  return /^(?:#?1|version\s*1|appraisal\s*version\s*#?1)$/i.test(verStr) || /appraisal\s*version\s*#?1/i.test(verStr);
};

const normalizeLevelKey = (lvl) => {
  const s = String(lvl || '').trim().toLowerCase();
  if (!s) return '';
  if (/\b(?:level\s*1|1st\s*floor|first\s*floor|main\s*level|main\s*floor)\b/i.test(s)) return 'level_1';
  if (/\b(?:level\s*2|2nd\s*floor|second\s*floor|upper\s*level)\b/i.test(s)) return 'level_2';
  if (/\b(?:level\s*3|3rd\s*floor|third\s*floor)\b/i.test(s)) return 'level_3';
  if (/\b(?:level\s*4|4th\s*floor|fourth\s*floor)\b/i.test(s)) return 'level_4';
  if (/\b(?:basement|bsmt|below\s*grade|lower\s*level|cellar)\b/i.test(s)) return 'basement';
  if (/\battic\b/i.test(s)) return 'attic';
  if (/\bgarage\b/i.test(s)) return 'garage';
  if (/\badu\b/i.test(s)) return 'adu';
  return s.replace(/[^a-z0-9]+/g, '_');
};

const extractUnitInteriorLevels = (data, allData) => {
  const root = { ...(allData || {}), ...(data || {}) };
  const imp = root.IMPROVEMENTS || root.Improvements || root.improvements || {};
  const fields = root.fields?.IMPROVEMENTS || root.fields?.Improvements || {};
  const clean = root.clean_data?.Improvements || {};

  const getVal = (k) => {
    if (imp[k] !== undefined && imp[k] !== null && String(imp[k]).trim() !== '') return String(imp[k]).trim();
    if (fields[k] !== undefined && fields[k] !== null && String(fields[k]).trim() !== '') return String(fields[k]).trim();
    if (clean[k] !== undefined && clean[k] !== null && String(clean[k]).trim() !== '') return String(clean[k]).trim();
    if (root[k] !== undefined && root[k] !== null && String(root[k]).trim() !== '') return String(root[k]).trim();
    return '';
  };

  const levels = [];
  for (let rowIdx = 1; rowIdx <= 10; rowIdx++) {
    const level = getVal(`Level in Unit Row ${rowIdx}`);
    const grade = getVal(`Grade Level Detail Row ${rowIdx}`);
    const finish = getVal(`Finish Row ${rowIdx}`);
    const areaRaw = getVal(`Area Row ${rowIdx}`);
    const roomSummaryRaw = getVal(`Room Summary Row ${rowIdx}`);

    if (!level && !grade && !finish && !areaRaw && !roomSummaryRaw) continue;

    const areaSqft = parseNumericValue(areaRaw);
    const items = [];
    let bedrooms = 0;
    let fullBaths = 0;
    let halfBaths = 0;
    let livingCount = 0;
    let kitchenCount = 0;
    let diningCount = 0;

    if (roomSummaryRaw) {
      roomSummaryRaw.split(',').forEach((token) => {
        const t = token.trim();
        if (!t) return;
        const m = t.match(/^(\d+)\s*-\s*(.+)$/);
        const count = m ? parseInt(m[1], 10) : 1;
        const name = (m ? m[2] : t).trim();
        const classified = classifyRoomLabel(name);
        items.push({
          raw: t,
          label: name,
          count,
          category: classified.category,
          standardName: classified.standardName
        });

        if (classified.category === 'bedrooms') {
          bedrooms += count;
        } else if (classified.category === 'bathrooms') {
          if (classified.standardName === 'Half Bath' || /half|1\/2|0\.5/i.test(name)) {
            halfBaths += count;
          } else {
            fullBaths += count;
          }
        } else if (classified.category === 'living') {
          livingCount += count;
        } else if (classified.category === 'kitchen_dining') {
          if (/kitchen/i.test(name)) kitchenCount += count;
          else diningCount += count;
        }
      });
    }

    const totalBaths = fullBaths + (0.5 * halfBaths);
    const habitableRooms = bedrooms + livingCount + kitchenCount + diningCount;
    const isAboveGrade = !grade || /above\s*grade/i.test(grade);
    const isFinished = !finish || (/finished/i.test(finish) && !/unfinished/i.test(finish));

    levels.push({
      rowIdx,
      level: level || `Level ${rowIdx}`,
      canonicalKey: normalizeLevelKey(level || `Level ${rowIdx}`),
      grade,
      finish,
      isAboveGrade,
      isFinished,
      areaRaw,
      areaSqft,
      roomSummaryRaw,
      items,
      bedrooms,
      fullBaths,
      halfBaths,
      totalBaths,
      livingCount,
      kitchenCount,
      diningCount,
      habitableRooms
    });
  }

  return levels;
};

const getImprovementsRoomCounts = (data, allData, isV1 = false) => {
  const root = { ...(allData || {}), ...(data || {}) };
  const imp = root.IMPROVEMENTS || root.Improvements || root.improvements || {};
  const fields = root.fields?.IMPROVEMENTS || root.fields?.Improvements || {};
  const clean = root.clean_data?.Improvements || {};

  const getVal = (keys) => {
    for (const k of keys) {
      if (imp[k] !== undefined && imp[k] !== null && String(imp[k]).trim() !== '') return String(imp[k]).trim();
      if (fields[k] !== undefined && fields[k] !== null && String(fields[k]).trim() !== '') return String(fields[k]).trim();
      if (clean[k] !== undefined && clean[k] !== null && String(clean[k]).trim() !== '') return String(clean[k]).trim();
      if (root[k] !== undefined && root[k] !== null && String(root[k]).trim() !== '') return String(root[k]).trim();
    }
    return '';
  };

  let rawRooms = getVal([
    'Finished area above grade Rooms',
    'Rooms',
    'Total Rooms',
    'Improvements Rooms',
    'Finished Area Above Grade Rooms'
  ]);

  let rawBeds = getVal([
    'Finished area above grade Bedrooms',
    'Bedrooms',
    'Total Bedrooms',
    'Improvements Bedrooms',
    'Finished Area Above Grade Bedrooms'
  ]);

  let rawBaths = getVal([
    'Finished area above grade Bath(s)',
    'Finished area above grade Baths',
    'Bath(s)',
    'Baths',
    'Total Bathrooms',
    'Bathrooms',
    'Improvements Bathrooms',
    'Finished Area Above Grade Bath(s)',
    'Finished Area Above Grade Bathroom(s)'
  ]);
  let bathsDetail = '';

  let rawGLA = getVal([
    'Square Feet of Gross Living Area Above Grade',
    'Gross Living Area',
    'Gross Living Area: square feet',
    'Square Feet of Gross Living Area',
    'GLA',
    'Finished area above grade GLA',
    'Above Grade Finished Area',
    ...(isV1 ? ['Finished Above Grade'] : [])
  ]);

  if (isV1) {
    const rawFullBath = getVal(['Total Bathrooms - Full', 'Bathrooms - Full']);
    const rawHalfBath = getVal(['Total Bathrooms - Half', 'Bathrooms - Half']);
    const fullNum = parseNumericValue(rawFullBath);
    const halfNum = parseNumericValue(rawHalfBath);
    if (fullNum !== null || halfNum !== null) {
      const f = fullNum || 0;
      const h = halfNum || 0;
      const combined = f + (0.5 * h);
      rawBaths = Number.isInteger(combined) ? `${combined}.0` : String(combined);
      bathsDetail = `${f} Full, ${h} Half`;
    }

    const unitLevels = extractUnitInteriorLevels(data, allData);
    const aboveFinLevels = unitLevels.filter(l => l.isAboveGrade && l.isFinished);
    if (!rawGLA && aboveFinLevels.length > 0) {
      const sumArea = aboveFinLevels.reduce((acc, l) => acc + (l.areaSqft || 0), 0);
      if (sumArea > 0) rawGLA = String(sumArea);
    }
    if (!rawBeds && aboveFinLevels.length > 0) {
      const sumBeds = aboveFinLevels.reduce((acc, l) => acc + l.bedrooms, 0);
      if (sumBeds > 0) rawBeds = String(sumBeds);
    }
    if (!rawRooms && aboveFinLevels.length > 0) {
      const sumRooms = aboveFinLevels.reduce((acc, l) => acc + l.habitableRooms, 0);
      if (sumRooms > 0) rawRooms = String(sumRooms);
    }
  }

  const rawBasementArea = getVal([
    'Basement Area sq.ft.',
    'Basement Area',
    'Improvements Basement Area',
    ...(isV1 ? ['Finished Below Grade'] : [])
  ]);

  const rawBasementFinish = getVal([
    'Basement Finish %',
    'Basement Finish',
    'Improvements Basement Finish'
  ]);

  const rawBasementDetails = getVal([
    'Basement Details',
    'Basement Description'
  ]);

  const rawFullBasement = getVal(['Full Basement']);
  const rawPartialBasement = getVal(['Partial Basement']);
  const rawFoundation = getVal(['Foundation Type', 'Foundation']);

  let rawCarStorage = getVal(['Car Storage', 'Vehicle Storage']);
  let rawDrivewayCars = getVal(['Driveway # of Cars', 'Driveway Cars']);
  let rawDrivewaySurface = getVal(['Driveway Surface']);
  let rawGarageCars = getVal(['Garage # of Cars', 'Garage Cars']);
  let rawCarportCars = getVal(['Carport # of Cars', 'Carport Cars']);
  let rawGarageAttDet = getVal(['Att./Det./Built-in', 'Garage Att./Det./Built-in', 'Car Storage Att/Det', 'Garage Type']);

  // UAD 3.6 Vehicle Storage List support (e.g. [{ Storage: 'Garage', Spaces: '1', Detail: 'Attached' }, ...])
  const vehList =
    imp?.['Vehicle Storage List'] ||
    fields?.['Vehicle Storage List'] ||
    clean?.['Vehicle Storage List'] ||
    root?.['Vehicle Storage List'];
  if (Array.isArray(vehList) && vehList.length > 0) {
    const storageTypes = [];
    let gSum = 0;
    let cpSum = 0;
    let dwSum = 0;
    const gDetails = [];
    const dwDetails = [];
    vehList.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const st = String(item.Storage || item.Type || '').trim();
      const sp = parseNumericValue(item.Spaces ?? item['Number of Parking Spaces']);
      const det = String(item.Detail || '').trim();
      if (st) storageTypes.push(st);
      if (/garage/i.test(st)) {
        gSum += (sp !== null ? sp : 1);
        if (det) gDetails.push(det);
      } else if (/carport/i.test(st)) {
        cpSum += (sp !== null ? sp : 1);
        if (det) gDetails.push(det);
      } else if (/driveway/i.test(st)) {
        dwSum += (sp !== null ? sp : 1);
        if (det) dwDetails.push(det);
      }
    });
    if (!rawCarStorage && storageTypes.length > 0) rawCarStorage = storageTypes.join(', ');
    if (!rawGarageCars && gSum > 0) rawGarageCars = String(gSum);
    if (!rawCarportCars && cpSum > 0) rawCarportCars = String(cpSum);
    if (!rawDrivewayCars && dwSum > 0) rawDrivewayCars = String(dwSum);
    if (!rawGarageAttDet && gDetails.length > 0) rawGarageAttDet = gDetails.join(', ');
    if (!rawDrivewaySurface && dwDetails.length > 0) rawDrivewaySurface = dwDetails.join(', ');
  }

  return {
    totalRooms: rawRooms,
    bedrooms: rawBeds,
    bathrooms: rawBaths,
    bathroomsDetail: bathsDetail,
    gla: rawGLA,
    basementArea: rawBasementArea,
    basementFinish: rawBasementFinish,
    basementDetails: rawBasementDetails,
    fullBasement: rawFullBasement,
    partialBasement: rawPartialBasement,
    foundationType: rawFoundation,
    carStorage: rawCarStorage,
    drivewayCars: rawDrivewayCars,
    drivewaySurface: rawDrivewaySurface,
    garageCars: rawGarageCars,
    carportCars: rawCarportCars,
    garageAttDet: rawGarageAttDet
  };
};

const getSalesGridSubjectRoomCounts = (data, allData, isV1 = false) => {
  const root = { ...(allData || {}), ...(data || {}) };
  const sGrid = root.SALES_GRID || root['Sales Grid'] || root.sales_grid || root.SALES_COMPARISON || {};
  const sSubj = sGrid.Subject || sGrid.SUBJECT || {};
  const rootSubj = root.Subject || root.SUBJECT || {};
  const fieldsSGrid = root.fields?.SALES_GRID || root.fields?.['Sales Grid'] || root.fields?.SALES_COMPARISON || {};
  const fieldsSubj = fieldsSGrid.Subject || fieldsSGrid.SUBJECT || root.fields?.Subject || {};
  const cleanGrid = root.clean_data?.['Sales Grid']?.Subject || root.clean_data?.SALES_GRID?.Subject || root.clean_data?.Subject || {};

  const getVal = (keys, allowRootFallback = false) => {
    for (const k of keys) {
      if (sSubj[k] !== undefined && sSubj[k] !== null && String(sSubj[k]).trim() !== '') return String(sSubj[k]).trim();
      if (fieldsSubj[k] !== undefined && fieldsSubj[k] !== null && String(fieldsSubj[k]).trim() !== '') return String(fieldsSubj[k]).trim();
      if (cleanGrid[k] !== undefined && cleanGrid[k] !== null && String(cleanGrid[k]).trim() !== '') return String(cleanGrid[k]).trim();
      if (rootSubj[k] !== undefined && rootSubj[k] !== null && String(rootSubj[k]).trim() !== '') return String(rootSubj[k]).trim();
      if (/^subject\b/i.test(k) || allowRootFallback) {
        if (sGrid[k] !== undefined && sGrid[k] !== null && String(sGrid[k]).trim() !== '') return String(sGrid[k]).trim();
        if (root[k] !== undefined && root[k] !== null && String(root[k]).trim() !== '') return String(root[k]).trim();
      }
    }
    return '';
  };

  let rawRooms = getVal([
    'Total Rooms',
    'Subject Total Rooms',
    'Total',
    'Subject Above Grade Total Rooms'
  ]);

  let rawBeds = getVal([
    'Bedrooms',
    'Subject Bedrooms',
    'Total Bedrooms',
    'Subject Above Grade Bedrooms'
  ], isV1);

  let rawBaths = getVal([
    'Baths',
    'Subject Bathrooms',
    'Subject Baths',
    'Bathrooms',
    'Total Bathrooms',
    'Subject Above Grade Bathrooms'
  ]);
  let bathsDetail = '';

  if (isV1) {
    const rawFullBath = getVal(['Bathrooms - Full', 'Subject Bathrooms - Full'], true);
    const rawHalfBath = getVal(['Bathrooms - Half', 'Subject Bathrooms - Half'], true);
    const fullNum = parseNumericValue(rawFullBath);
    const halfNum = parseNumericValue(rawHalfBath);
    if (fullNum !== null || halfNum !== null) {
      const f = fullNum || 0;
      const h = halfNum || 0;
      const combined = f + (0.5 * h);
      rawBaths = Number.isInteger(combined) ? `${combined}.0` : String(combined);
      bathsDetail = `${f} Full, ${h} Half`;
    }
  }

  const rawAboveGrade = getVal([
    'Above Grade Room Count',
    'Subject Above Grade Room Count'
  ]);

  if (rawAboveGrade && (!rawRooms || !rawBeds || !rawBaths)) {
    const m = rawAboveGrade.match(/^([0-9]+)[\s/]+([0-9]+)[\s/]+([0-9]+(?:\.[0-9]+)?)/);
    if (m) {
      if (!rawRooms) rawRooms = m[1];
      if (!rawBeds) rawBeds = m[2];
      if (!rawBaths) rawBaths = m[3];
    }
  }

  // Also check Form 1025 multi-family unit breakdowns (Unit Breakdown Tot Unit # 1)
  if (!rawRooms) {
    let sumTot = 0;
    let sumBr = 0;
    let sumBa = 0;
    let hasUnits = false;
    for (let u = 1; u <= 4; u++) {
      const uTot = getVal([`Unit Breakdown Tot Unit # ${u}`, `Unit ${u} Total Rooms`]);
      const uBr = getVal([`Unit Breakdown Br Unit # ${u}`, `Unit ${u} Bedrooms`]);
      const uBa = getVal([`Unit Breakdown Ba Unit # ${u}`, `Unit ${u} Baths`]);
      if (uTot || uBr || uBa) {
        hasUnits = true;
        if (uTot && !isNaN(parseFloat(uTot))) sumTot += parseFloat(uTot);
        if (uBr && !isNaN(parseFloat(uBr))) sumBr += parseFloat(uBr);
        if (uBa && !isNaN(parseFloat(uBa))) sumBa += parseFloat(uBa);
      }
    }
    if (hasUnits) {
      if (sumTot > 0 && !rawRooms) rawRooms = String(sumTot);
      if (sumBr > 0 && !rawBeds) rawBeds = String(sumBr);
      if (sumBa > 0 && !rawBaths) rawBaths = String(sumBa);
    }
  }

  let rawGLA = getVal([
    'Gross Living Area',
    'Subject Gross Living Area',
    'GLA',
    'Subject GLA',
    'Finished Area Above Grade'
  ], isV1);

  let rawBasement = getVal([
    'Basement & Finished Rooms Below Grade',
    'Subject Basement & Finished Rooms Below Grade',
    'Basement Description',
    'Basement',
    'Subject Basement',
    'Other (e.g., basement, etc.)'
  ]);

  if (isV1 && !rawBasement) {
    const rawFinBg = getVal(['Finished Area Below Grade'], true);
    const rawUnfinBg = getVal(['Unfinished Area Below Grade'], true);
    const finNum = parseNumericValue(rawFinBg);
    const unfinNum = parseNumericValue(rawUnfinBg);
    if (finNum !== null || unfinNum !== null) {
      const totalBg = (finNum || 0) + (unfinNum || 0);
      rawBasement = `${totalBg} Sq Ft`;
    }
  }

  const rawBasementFinished = getVal([
    'Rooms Below Grade',
    'Subject Rooms Below Grade',
    'Basement Finished Rooms',
    'Subject Basement Finished Rooms'
  ]);

  let rawGarageCarport = getVal([
    'Garage/Carport',
    'Garage/Carport ',
    'Subject Garage/Carport',
    'Garage',
    'Car Storage',
    'Parking'
  ]);
  if (!rawGarageCarport) {
    const vType = getVal(['Vehicle Storage Type', 'Subject Vehicle Storage Type'], true);
    const vSpaces = getVal(['Vehicle Storage Spaces', 'Subject Vehicle Storage Spaces'], true);
    const vDetail = getVal(['Vehicle Storage Detail', 'Subject Vehicle Storage Detail'], true);
    if (vType || vSpaces || vDetail) {
      rawGarageCarport = [vSpaces, vType, vDetail ? `(${vDetail})` : ''].filter(Boolean).join(' ').trim();
    }
  }

  return {
    totalRooms: rawRooms,
    bedrooms: rawBeds,
    bathrooms: rawBaths,
    bathroomsDetail: bathsDetail,
    aboveGradeRoomCount: rawAboveGrade,
    gla: rawGLA,
    basement: rawBasement,
    basementFinished: rawBasementFinished,
    garageCarport: rawGarageCarport
  };
};

const getPhotoRoomCounts = (data, allData, scanResult = null) => {
  const pc =
    allData?.photo_room_counts ||
    data?.photo_room_counts ||
    allData?.clean_data?.photo_room_counts ||
    data?.clean_data?.photo_room_counts ||
    allData?.Subject?.photo_room_counts ||
    data?.Subject?.photo_room_counts ||
    allData?.PHOTO_ROOM_COUNTS ||
    data?.PHOTO_ROOM_COUNTS ||
    null;

  let beds = pc?.bedroom_count ?? null;
  let baths = pc?.full_bath_count !== undefined ? (pc.half_bath_count > 0 ? (pc.full_bath_count + 0.5) : pc.full_bath_count) : null;
  let rooms = pc?.total_room_count ?? null;
  let basementCount = pc?.basement_count ?? null;
  let bedDisp = pc?.bedroom_display || '';
  let bathDisp = pc?.bathroom_display || '';
  let bathDet = pc?.bathroom_detail || '';
  let roomDisp = pc?.total_room_display || '';
  let basementDisp = pc?.basement_display || '';

  // Fallback to individual keys
  if (beds === null) {
    const b = allData?.['Bedroom Photo Count'] || data?.['Bedroom Photo Count'] || allData?.Subject?.['Bedroom Photo Count'] || data?.Subject?.['Bedroom Photo Count'];
    if (b) {
      beds = parseFloat(b);
      bedDisp = `${beds} Bed${beds !== 1 ? 's' : ''}`;
    }
  }
  if (baths === null) {
    const ba = allData?.['Bathroom Photo Count'] || data?.['Bathroom Photo Count'] || allData?.Subject?.['Bathroom Photo Count'] || data?.Subject?.['Bathroom Photo Count'];
    if (ba) {
      const m = String(ba).match(/([0-9]+(?:\.[0-9]+)?)/);
      if (m) baths = parseFloat(m[1]);
      bathDisp = String(ba);
    }
  }
  if (rooms === null) {
    const r = allData?.['Total Rooms Photo Count'] || data?.['Total Rooms Photo Count'] || allData?.Subject?.['Total Rooms Photo Count'] || data?.Subject?.['Total Rooms Photo Count'];
    if (r) {
      rooms = parseFloat(r);
      roomDisp = `${rooms} Rooms`;
    }
  }

  // Analyze extracted_photos directly so basement-labeled photos are always separated into Basement / Below Grade
  // Use first non-empty array so an empty [] on one key doesn't shadow populated photos on another key
  const photoCandidates = [
    allData?.extracted_photos,
    data?.extracted_photos,
    allData?.EXTRACTED_PHOTOS,
    data?.EXTRACTED_PHOTOS,
    allData?.clean_data?.extracted_photos,
    data?.clean_data?.extracted_photos,
    allData?.clean_data?.EXTRACTED_PHOTOS,
    data?.clean_data?.EXTRACTED_PHOTOS,
    allData?.Subject?.extracted_photos,
    data?.Subject?.extracted_photos,
    allData?.Subject?.EXTRACTED_PHOTOS,
    data?.Subject?.EXTRACTED_PHOTOS,
    allData?.all_extracted_photos,
    data?.all_extracted_photos,
    scanResult?.extracted_photos,
    scanResult?.subject_photos,
    scanResult?.all_extracted_photos
  ];
  const photos = photoCandidates.find(arr => Array.isArray(arr) && arr.length > 0) || [];
  let photoBasementRooms = pc?.basement_rooms || null;
  const bedroomPhotos = [];
  const bathroomPhotos = [];
  const livingPhotos = [];
  const kitchenPhotos = [];
  const diningPhotos = [];
  const basementPhotos = [];
  const belowGradePhotos = [];
  const carStoragePhotos = [];

  if (photos.length > 0) {
    const viewQualRe = /\(\s*(?:\d+|alt(?:ernate)?\.?|cont\.?|continued)\s*\)|\b(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+(?:view|angle|photo|shot)\b|\b\d+(?:st|nd|rd|th)\s+(?:view|angle|photo|shot)\b|\b(?:view|angle)\s*#?\s*(?:\d+|[a-z])\b|\b(?:additional|another|secondary|extra|other|reverse|opposite)\s+(?:view|angle|photo|shot)\b|\balt(?:ernate)?\.?(?:\s+(?:view|angle|photo|shot))?\b/gi;
    const stripViewQualifier = (text) => {
      viewQualRe.lastIndex = 0;
      const hasQ = viewQualRe.test(text);
      if (!hasQ) return { baseKey: text, hasViewQual: false };
      viewQualRe.lastIndex = 0;
      const cleaned = text
        .replace(viewQualRe, ' ')
        .replace(/\(\s*\)/g, ' ')
        .replace(/\s*[-–—:,]+\s*(?=[-–—:,]|$)/g, ' ')
        .replace(/^\s*[-–—:,]+\s*/, '')
        .replace(/\s+/g, ' ')
        .trim();
      return { baseKey: cleaned || text, hasViewQual: true };
    };

    const classifiedPhotos = [];
    photos.forEach(p => {
      const cat = (p?.category || '').toLowerCase();
      if (cat.includes('comparable') || cat.includes('rental') || cat.includes('map') || cat.includes('sketch')) return;
      const cap = (p?.caption || p?.title || p?.original_label || '').trim();
      if (!cap) return;
      const norm = cap.replace(/\s*\([a-zA-Z0-9]+\)$/, '').trim().toLowerCase();
      const { baseKey, hasViewQual } = stripViewQualifier(norm);
      if (/\b(?:garage|gar\b|carport|car\s*storage)\b/.test(norm)) {
        carStoragePhotos.push(p);
      }
      classifiedPhotos.push({ p, norm, baseKey, hasViewQual });
    });

    let bedPhotoCount = 0;
    let fullBathPhotoCount = 0;
    let halfBathPhotoCount = 0;
    let livingPhotoCount = 0;
    let kitchenPhotoCount = 0;
    let diningPhotoCount = 0;
    const seenBedKeys = new Set();
    const seenHalfBathKeys = new Set();
    const seenFullBathKeys = new Set();
    const seenLivingKeys = new Set();
    const seenKitchenKeys = new Set();
    const seenDiningKeys = new Set();
    const seenBsmtKeys = new Set();
    let basementPhotoCount = 0;
    let bsmtRrCount = 0;
    let bsmtBrCount = 0;
    let bsmtFullBaCount = 0;
    let bsmtHalfBaCount = 0;
    let bsmtOCount = 0;

    const isBedLabel = (t) => /\b(?:bedroom|bdrm|bdr\b|bed\b|mbr\b|br\b|br\s*#?\s*\d+|master\s*bed|primary\s*bed|guest\s*bed)\b/i.test(t);
    const isHalfBathLabel = (t) => /(?:^|[\s\b])(?:half[\s-]*(?:bath(?:room)?|bth|ba)|1\/2[\s-]*(?:bath(?:room)?|bth|ba)|0?\.5[\s-]*(?:bath(?:room)?|bth|ba)|(?:bath(?:room)?|bth|ba)\s*(?:\(\s*)?(?:half|1\/2|0?\.5)(?:\s*\))?|powder(?:\s*room)?|lav(?:atory)?|wc|hb\b)\b/i.test(t);
    const isFullBathLabel = (t) => /\b(?:full\s*bath|full\s*ba|master\s*bath|primary\s*bath|guest\s*bath|hall\s*bath|bath\s*#?\s*\d|bathroom|bath\b|bth\b|ba\b|ba\s*#?\s*\d+|3\/4\s*(?:bath|ba))\b/i.test(t);
    const isLivingLabel = (t) => /\b(?:living|lr\b|lr\s*#?\s*\d+|liv(?:\s*rm)?|fam(?:\s*rm)?|family\s*room|fr\b|great\s*room|gr\b|sitting\s*room)\b/i.test(t);
    const isKitchenLabel = (t) => /\b(?:kitchen|kitchenette|kitch|kit\b|kit\s*#?\s*\d+|kt\b)\b/i.test(t);
    const isExteriorSubjectPhoto = (t) => /\b(?:front\s+view|rear\s+view|side\s+view|street\s+scene|street\s+view|subject\s+front|subject\s+rear|subject\s+side|exterior\s+view)\b/i.test(t);
    const isDiningLabel = (t) => {
      if (isExteriorSubjectPhoto(t)) return false;
      return (
        /\b(?:dining|dinette|breakfast(?:\s*(?:room|rm|nook|area))?|brkfst|brkfast|din\b)\b/i.test(t) ||
        (!/\d{1,6}\s+.*\bdr\b/i.test(t) && /\bdr(?:\s*#?\s*\d+)?\b/i.test(t))
      );
    };

    // Collect ALL matching photos in original addendum order for the gallery modal
    classifiedPhotos.forEach(({ p, norm }) => {
      if (/\b(?:basement|bsmt|below\s*grade|lower\s*level|cellar)\b/.test(norm)) {
        basementPhotos.push(p);
        if (/\b(?:bedroom|bdrm|bdr\b|bed\b|mbr\b|master\s*bed|primary\s*bed|guest\s*bed|br\s*\d*|half[\s-]*(?:bath(?:room)?|bth|ba)|1\/2[\s-]*(?:bath(?:room)?|bth|ba)|0?\.5[\s-]*(?:bath(?:room)?|bth|ba)|powder(?:\s*room)?|lav(?:atory)?|wc|full\s*bath|master\s*bath|primary\s*bath|bath\s*#?\s*\d|bathroom|bath\b|bth\b|ba\b|rec(?:reation)?|family\s*room|game\s*room|media\s*room|play\s*room|kitchen|kitchenette|kitch|kit\b|dining|dr\b|den\b|office\b|study\b|bar\b|wet\s*bar|wetbar|bonus)\b/i.test(norm)) {
          belowGradePhotos.push(p);
        }
        return;
      }
      if (isBedLabel(norm)) {
        bedroomPhotos.push(p);
      }
      else if (isHalfBathLabel(norm)) {
        bathroomPhotos.push(p);
      }
      else if (isFullBathLabel(norm)) {
        bathroomPhotos.push(p);
      }
      else if (isLivingLabel(norm)) {
        livingPhotos.push(p);
      }
      else if (isKitchenLabel(norm)) {
        kitchenPhotos.push(p);
      }
      else if (isDiningLabel(norm)) {
        diningPhotos.push(p);
      }
    });

    // Two-pass count: Pass 1 counts photos without view/angle qualifiers (preserving distinct generic rooms);
    // Pass 2 counts view-qualified photos only when their base room key has not been seen yet.
    [false, true].forEach(passWithQual => {
      classifiedPhotos.forEach(({ norm, baseKey, hasViewQual }) => {
        if (hasViewQual !== passWithQual) return;

        if (/\b(?:basement|bsmt|below\s*grade|lower\s*level|cellar)\b/.test(norm)) {
          basementPhotoCount += 1;
          if (passWithQual && seenBsmtKeys.has(baseKey)) return;
          seenBsmtKeys.add(baseKey);
          if (isBedLabel(norm)) {
            bsmtBrCount += 1;
          }
          else if (isHalfBathLabel(norm)) {
            bsmtHalfBaCount += 1;
          }
          else if (isFullBathLabel(norm)) {
            bsmtFullBaCount += 1;
          }
          else if (/\b(?:rec(?:reation)?|family\s*room|game\s*room|media\s*room|play\s*room)\b/.test(norm)) {
            bsmtRrCount += 1;
          }
          else if (isKitchenLabel(norm) || isDiningLabel(norm) || /\b(?:den\b|office\b|ofc\b|study\b|bar\b|wet\s*bar|wetbar|bonus)\b/.test(norm)) {
            bsmtOCount += 1;
          }
          return;
        }
        if (isBedLabel(norm)) {
          if (passWithQual && seenBedKeys.has(baseKey)) return;
          seenBedKeys.add(baseKey);
          bedPhotoCount += 1;
        }
        else if (isHalfBathLabel(norm)) {
          if (passWithQual && seenHalfBathKeys.has(baseKey)) return;
          seenHalfBathKeys.add(baseKey);
          halfBathPhotoCount += 1;
        }
        else if (isFullBathLabel(norm)) {
          if (passWithQual && seenFullBathKeys.has(baseKey)) return;
          seenFullBathKeys.add(baseKey);
          fullBathPhotoCount += 1;
        }
        else if (isLivingLabel(norm)) {
          if (passWithQual && seenLivingKeys.has(baseKey)) return;
          seenLivingKeys.add(baseKey);
          livingPhotoCount += 1;
        }
        else if (isKitchenLabel(norm)) {
          if (passWithQual && seenKitchenKeys.has(baseKey)) return;
          seenKitchenKeys.add(baseKey);
          kitchenPhotoCount += 1;
        }
        else if (isDiningLabel(norm)) {
          if (passWithQual && seenDiningKeys.has(baseKey)) return;
          seenDiningKeys.add(baseKey);
          diningPhotoCount += 1;
        }
      });
    });

    if (bedPhotoCount > 0 || basementPhotoCount > 0) {
      beds = bedPhotoCount;
      bedDisp = beds > 0 ? `${beds} Bed${beds !== 1 ? 's' : ''}` : '—';
    }
    if (fullBathPhotoCount > 0 || halfBathPhotoCount > 0 || basementPhotoCount > 0) {
      const f = fullBathPhotoCount;
      const h = halfBathPhotoCount;
      baths = (f > 0 || h > 0) ? (h > 0 ? (f + 0.5) : f) : null;
      bathDisp = (f > 0 || h > 0) ? (h > 0 ? `${f}.${h} Baths` : `${f}.0 Baths`) : '—';
      bathDet = (f > 0 || h > 0) ? (h > 0 ? `${f} Full, ${h} Half` : `${f} Full Bath${f !== 1 ? 's' : ''}`) : '';
    }
    if (bedPhotoCount > 0 || livingPhotoCount > 0 || kitchenPhotoCount > 0 || diningPhotoCount > 0 || basementPhotoCount > 0) {
      rooms = bedPhotoCount + livingPhotoCount + kitchenPhotoCount + diningPhotoCount;
      roomDisp = rooms > 0 ? `${rooms} Rooms` : '—';
    }
    if (basementPhotoCount > 0) {
      basementCount = basementPhotoCount;
      basementDisp = `${basementCount} Photo${basementCount !== 1 ? 's' : ''}`;
      const bBa = bsmtFullBaCount + (0.5 * bsmtHalfBaCount);
      photoBasementRooms = {
        rr: bsmtRrCount,
        br: bsmtBrCount,
        ba: bBa,
        o: bsmtOCount,
        hasAny: (bsmtRrCount + bsmtBrCount + bBa + bsmtOCount) > 0
      };
    }
  }

  const totalRoomPhotos = [
    ...bedroomPhotos,
    ...livingPhotos,
    ...kitchenPhotos,
    ...diningPhotos
  ];

  return {
    bedroom_count: beds,
    bathroom_count: baths,
    total_room_count: rooms,
    basement_count: basementCount,
    basement_rooms: photoBasementRooms,
    bedroom_display: bedDisp || (beds !== null ? `${beds} Bed${beds !== 1 ? 's' : ''}` : '—'),
    bathroom_display: bathDisp || (baths !== null ? `${baths} Bath(s)` : '—'),
    bathroom_detail: bathDet || '',
    total_room_display: roomDisp || (rooms !== null ? `${rooms} Rooms` : '—'),
    basement_display: basementDisp || (basementCount !== null && basementCount > 0 ? `${basementCount} Photo${basementCount !== 1 ? 's' : ''}` : '—'),
    car_storage_count: carStoragePhotos.length,
    car_storage_display: carStoragePhotos.length > 0 ? `${carStoragePhotos.length} Photo${carStoragePhotos.length !== 1 ? 's' : ''}` : '—',
    gla_display: '—',
    photos_by_category: {
      bedrooms: bedroomPhotos,
      bathrooms: bathroomPhotos,
      total_rooms: totalRoomPhotos,
      basement: basementPhotos,
      below_grade: belowGradePhotos.length > 0 ? belowGradePhotos : basementPhotos,
      car_storage: carStoragePhotos
    }
  };
};

const evaluateRoomMatch = (sketchVal, impVal, gridVal, isBath = false, isGLA = false, photoVal = null) => {
  const parseNum = (v) => {
    if (v === null || v === undefined) return null;
    const m = String(v).replace(/,/g, '').match(/([0-9]+(?:\.[0-9]+)?)/);
    return m ? parseFloat(m[1]) : null;
  };

  const s = parseNum(sketchVal);
  const i = parseNum(impVal);
  const g = parseNum(gridVal);
  const p = parseNum(photoVal);

  if (s === null && i === null && g === null && p === null) {
    return { status: 'unknown', label: 'No Data', color: '#64748b', bg: '#f1f5f9', border: '#e2e8f0', isMatch: false };
  }

  const fmt = (num) => {
    if (num === null) return '—';
    if (isBath) {
      return Number.isInteger(num) ? `${num}.0` : `${num}`;
    }
    if (isGLA) {
      return `${Math.round(num).toLocaleString()} Sq Ft`;
    }
    return `${num}`;
  };

  // 4-Way Match (All 4 sources match)
  if (s !== null && i !== null && g !== null && p !== null && s === i && s === g && s === p) {
    return {
      status: 'match_4way',
      label: '4-Way Match',
      detail: `All 4 sources match: Sketch, Improvements, Sales Grid, and Photos (${fmt(s)})`,
      color: '#15803d',
      bg: '#dcfce7',
      border: '#bbf7d0',
      isMatch: true
    };
  }

  // 3-Way Match across Sketch, Imp, Grid (with photo check)
  if (s !== null && i !== null && g !== null && s === i && s === g) {
    if (p !== null && p === s) {
      return {
        status: 'match_4way',
        label: '4-Way Match',
        detail: `All 4 sources match (${fmt(s)})`,
        color: '#15803d',
        bg: '#dcfce7',
        border: '#bbf7d0',
        isMatch: true
      };
    }
    return {
      status: 'match_3way',
      label: p !== null ? '3-Way Match' : '3-Way Match',
      detail: `Sketch, Imp, and Grid match (${fmt(s)})${p !== null ? ` | Photos: ${fmt(p)}` : ''}`,
      color: '#15803d',
      bg: '#dcfce7',
      border: '#bbf7d0',
      isMatch: true
    };
  }

  // If sketch is missing but Imp = Grid = Photo
  if (s === null && i !== null && g !== null && p !== null && i === g && i === p) {
    return {
      status: 'match_3way',
      label: '3-Way Match',
      detail: `Improvements, Sales Grid, and Photos match (${fmt(i)})`,
      color: '#15803d',
      bg: '#dcfce7',
      border: '#bbf7d0',
      isMatch: true
    };
  }

  // 2 Sources present and match
  if (s !== null && i !== null && s === i && g === null) {
    return {
      status: 'match_sketch_imp',
      label: 'Sketch ↔ Imp Match',
      detail: `Matches Improvements (${fmt(s)})`,
      color: '#0369a1',
      bg: '#e0f2fe',
      border: '#bae6fd',
      isMatch: true
    };
  }
  if (s !== null && g !== null && s === g && i === null) {
    return {
      status: 'match_sketch_grid',
      label: 'Sketch ↔ Grid Match',
      detail: `Matches Sales Grid (${fmt(s)})`,
      color: '#0369a1',
      bg: '#e0f2fe',
      border: '#bae6fd',
      isMatch: true
    };
  }

  // Partial matches with 3 sources present
  if (s !== null && i !== null && s === i) {
    return {
      status: 'match_sketch_imp',
      label: 'Sketch ↔ Imp Match',
      detail: `Sketch matches Imp (${fmt(s)}) vs Grid (${fmt(g)})`,
      color: '#0369a1',
      bg: '#e0f2fe',
      border: '#bae6fd',
      isMatch: true
    };
  }
  if (s !== null && g !== null && s === g) {
    return {
      status: 'match_sketch_grid',
      label: 'Sketch ↔ Grid Match',
      detail: `Sketch matches Grid (${fmt(s)}) vs Imp (${fmt(i)})`,
      color: '#0369a1',
      bg: '#e0f2fe',
      border: '#bae6fd',
      isMatch: true
    };
  }
  if (i !== null && g !== null && i === g) {
    return {
      status: 'match_imp_grid',
      label: 'Imp ↔ Grid Match',
      detail: `Imp matches Grid (${fmt(i)})${s !== null ? ` vs Sketch (${fmt(s)})` : ''}`,
      color: '#166534',
      bg: '#f0fdf4',
      border: '#bbf7d0',
      isMatch: true
    };
  }

  // Discrepancy
  return {
    status: 'variance',
    label: 'Variance Detected',
    detail: `Sketch: ${fmt(s)}, Imp: ${fmt(i)}, Grid: ${fmt(g)}`,
    color: '#b45309',
    bg: '#fef3c7',
    border: '#fde68a',
    isMatch: false
  };
};

const extractCompFieldsFromObj = (obj, isRental = false) => {
  if (!obj) return { address: '', proximity: '', sale_price: '', gla: '', bed_bath: '', site: '', quality_age: '' };
  if (typeof obj === 'string') return { address: cleanAddressArtifacts(obj), proximity: '', sale_price: '', gla: '', bed_bath: '', site: '', quality_age: '' };
  const rawAddr = obj['Address'] || obj['Comparable Property Address'] || obj['Property Address'] || obj['Physical Address'] || obj['address'] || '';
  const addr = cleanAddressArtifacts(rawAddr);
  const prox = obj['Proximity to Subject'] || obj['Proximity'] || obj['proximity'] || '';
  const sale_price = isRental
    ? (obj['Monthly Rental'] || obj['Gross Monthly Rent'] || obj['Rental Price'] || obj['Adjusted Monthly Rent'] || obj['Current Monthly Rent'] || obj['Actual Rent'] || obj['Rent'] || obj['Sale Price'] || obj['monthly_rent'] || '')
    : (obj['Sale Price'] || obj['Sales Price'] || obj['Settlement Price'] || obj['sale_price'] || '');
  const gla = obj['Gross Living Area'] || obj['GLA'] || '';
  const beds = obj['Total Bedrooms'] || obj['Bedrooms'] || '';
  const baths = obj['Total Bathrooms'] || obj['Bathrooms'] || '';
  const rooms = obj['Total Rooms'] || '';
  const bed_bath = (beds || baths) ? `${rooms ? `${rooms} / ` : ''}${beds} Bed / ${baths} Bath` : '';
  const site = obj['Site'] || obj['Site Area'] || '';
  const quality = obj['Quality of Construction'] || obj['Quality'] || '';
  const age = obj['Actual Age'] || obj['Age'] || '';
  const quality_age = (quality || age) ? `${quality}${age ? ` / ${age} yrs` : ''}`.trim() : '';
  return { address: addr, proximity: prox, sale_price, gla, bed_bath, site, quality_age };
};

const collectAllGridComparables = (data, allData, scanResult, isRental = false) => {
  const root = { ...(allData || {}), ...(data || {}) };
  const sGrid = root.SALES_GRID || root['Sales Grid'] || root.sales_grid ||
                root.clean_data?.['Sales Grid'] || root.fields?.['Sales Grid'] ||
                root.clean_data?.SALES_GRID || root.fields?.SALES_GRID || {};
  const rGrid = root.RENTAL_GRID || root['Rental Grid'] || root.RENTALS || root['Rentals'] ||
                root['Rental Schedule'] || root.RENTAL_SCHEDULE || root.rental_schedule ||
                root['Comparable Rent Schedule'] || root['RENT_SCHEDULE_GRID'] ||
                root['Comparable Rental Data'] || root['Single Family Rent Schedule'] ||
                root.clean_data?.['Rental Schedule'] || root.clean_data?.['Comparable Rent Schedule'] ||
                root.clean_data?.['RENT_SCHEDULE_GRID'] || root.clean_data?.['Comparable Rental Data'] ||
                root.clean_data?.['Single Family Rent Schedule'] ||
                root.fields?.['Rental Schedule'] || root.fields?.['Comparable Rent Schedule'] ||
                root.fields?.['RENT_SCHEDULE_GRID'] || root.fields?.['Comparable Rental Data'] ||
                root.fields?.['Single Family Rent Schedule'] || {};

  const addrMap = isRental
    ? (root.rental_grid_addresses || root.RENTAL_GRID_ADDRESSES || root.clean_data?.rental_grid_addresses || root.fields?.rental_grid_addresses || {})
    : (root.sales_grid_addresses || root.SALES_GRID_ADDRESSES || root.clean_data?.sales_grid_addresses || root.fields?.sales_grid_addresses || {});

  const targetGrid = isRental ? rGrid : sGrid;
  const refList = isRental ? (scanResult?.reference_records?.rental_comps || []) : (scanResult?.reference_records?.sales_comps || []);
  const keyRegex = isRental
    ? /(?:RENTAL(?:_COMPARABLE)?|COMPARABLE\s+NO\.|COMPARABLE\s+RENTAL|COMPARABLE\s+RENT)[_\s]+(?:NO\.?\s*)?#?([0-9]+)/i
    : /(?:COMPARABLE(?:\s+SALE)?|COMP(?:_SALE)?)[_\s]+#?([0-9]+)/i;

  const numsSet = new Set();
  [...Object.keys(root || {}), ...Object.keys(targetGrid || {}), ...Object.keys(addrMap || {})].forEach(k => {
    const m = k.match(keyRegex);
    if (m) numsSet.add(parseInt(m[1], 10));
    if (targetGrid[k] && /^\d+$/.test(k.trim())) numsSet.add(parseInt(k.trim(), 10));
  });
  if (Array.isArray(addrMap?.details)) {
    addrMap.details.forEach(d => {
      if (d?.comp_num) numsSet.add(parseInt(d.comp_num, 10));
    });
  }
  refList.forEach(rc => {
    if (rc?.comp_num) numsSet.add(parseInt(rc.comp_num, 10));
  });

  const sortedNums = Array.from(numsSet).filter(n => !Number.isNaN(n) && n > 0).sort((a, b) => a - b);
  const numsToCheck = sortedNums.length > 0 ? sortedNums : [1, 2, 3, 4, 5, 6, 7, 8, 9];

  const results = [];
  for (const i of numsToCheck) {
    const candidateKeys = isRental ? [
      `Rental ${i}`,
      `Rental #${i}`,
      `RENTAL #${i}`,
      `RENTAL_${i}`,
      `Rental No. ${i}`,
      `Comparable Rent #${i}`,
      `Comparable Rent Schedule Comp #${i}`,
      `COMPARABLE NO. ${i}`,
      `Comparable No. ${i}`,
      `Comparable No ${i}`,
      `Comparable Rental #${i}`,
      `Comparable Rental ${i}`,
      `COMPARABLE RENTAL #${i}`,
      `COMPARABLE RENTAL ${i}`,
      `Comparable Rental No #${i}`,
      `COMPARABLE Rental No #${i}`,
      `COMPARABLE Rental No ${i}`,
      `Comparable Rental No ${i}`,
      `RENTAL_COMPARABLE_${i}`
    ] : [
      `COMPARABLE SALE #${i}`,
      `Comparable #${i}`,
      `Comparable Sale ${i}`,
      `COMP_${i}`,
      `Comparable #${i} Address`,
      `COMP_SALE_${i}`,
      `Comparable Sale #${i}`,
      `COMPARABLE SALE ${i}`,
      `Comp #${i}`,
      `Comp ${i}`
    ];

    let foundData = null;
    for (const k of candidateKeys) {
      const item = root[k] || targetGrid[k] || addrMap[k];
      if (item) {
        const compData = extractCompFieldsFromObj(item, isRental);
        if (compData.address) {
          foundData = compData;
          break;
        }
      }
    }

    if (!foundData) {
      const kPattern = isRental
        ? new RegExp(`^(?:(?:RENTAL(?:_COMPARABLE)?|COMPARABLE\\s+NO\\.?|COMPARABLE\\s+RENT(?:AL)?)[_\\s]+(?:NO\\.?\\s*)?#?\\s*${i}|${i})$`, 'i')
        : new RegExp(`^(?:(?:COMPARABLE(?:\\s+SALE)?|COMP(?:_SALE)?)[_\\s]+#?\\s*${i}|${i})$`, 'i');
      for (const [k, val] of Object.entries(targetGrid)) {
        if (kPattern.test(k.trim())) {
          const compData = extractCompFieldsFromObj(val, isRental);
          if (compData.address) {
            foundData = compData;
            break;
          }
        }
      }
    }

    if (!foundData && Array.isArray(addrMap?.details)) {
      const detailObj = addrMap.details.find(d => parseInt(d?.comp_num, 10) === i && d?.address);
      if (detailObj) {
        foundData = extractCompFieldsFromObj(detailObj, isRental);
      }
    }

    if (!foundData && refList.length > 0) {
      const refObj = refList.find(r => parseInt(r?.comp_num, 10) === i && r?.address);
      if (refObj) {
        foundData = extractCompFieldsFromObj(refObj, isRental);
      }
    }

    if (foundData && foundData.address) {
      results.push({
        num: i,
        label: isRental ? `Rental #${i}` : `Comp #${i}`,
        ...foundData
      });
    }
  }

  return results;
};

export const getTotalSalesGridComps = (data, allData, scanResult) => {
  const collectedComps = collectAllGridComparables(data, allData, scanResult, false);
  if (collectedComps.length > 0) {
    return {
      count: collectedComps.length,
      compNums: collectedComps.map(c => c.num).sort((a, b) => a - b)
    };
  }
  const root = { ...(allData || {}), ...(data || {}) };
  const sGrid = root.SALES_GRID || root['Sales Grid'] || root.sales_grid ||
                root.clean_data?.['Sales Grid'] || root.fields?.['Sales Grid'] ||
                root.clean_data?.SALES_GRID || root.fields?.SALES_GRID || {};

  const activeCompNums = new Set();
  const allSalesKeys = new Set([...Object.keys(root || {}), ...Object.keys(sGrid || {})]);

  allSalesKeys.forEach(k => {
    const m = k.match(/(?:COMPARABLE(?:\s+SALE)?|COMP)[_\s]+#?([0-9]+)/i);
    if (m) {
      const num = parseInt(m[1], 10);
      const compData = sGrid[k] || root[k];
      if (compData && typeof compData === 'object') {
        if (compData.item_type === 'Subject') return;
        const hasValues = Object.entries(compData).some(([prop, val]) => {
          if (val === null || val === undefined) return false;
          const sVal = String(val).trim();
          return sVal !== '' && sVal !== '—' && sVal !== 'N/A';
        });
        if (hasValues) {
          activeCompNums.add(num);
        }
      } else if (compData && typeof compData === 'string' && compData.trim() !== '') {
        activeCompNums.add(num);
      }
    }
  });

  if (scanResult?.reference_records?.sales_comps) {
    scanResult.reference_records.sales_comps.forEach(sc => {
      if (sc.comp_num) {
        if (sc.address || sc.sale_price || sc.proximity) {
          activeCompNums.add(sc.comp_num);
        }
      }
    });
  }

  for (let i = 1; i <= 20; i++) {
    const candidateKeys = [
      `COMPARABLE SALE #${i}`,
      `COMPARABLE SALE ${i}`,
      `Comparable #${i}`,
      `Comparable Sale #${i}`,
      `Comparable Sale ${i}`,
      `COMP_${i}`,
      `COMP #${i}`,
      `Comp #${i}`,
      `Comp ${i}`
    ];
    for (const key of candidateKeys) {
      const item = root[key] || sGrid[key];
      if (item && typeof item === 'object') {
        const hasValues = Object.entries(item).some(([k, v]) => {
          if (v === null || v === undefined) return false;
          const s = String(v).trim();
          return s !== '' && s !== '—' && s !== 'N/A';
        });
        if (hasValues) {
          activeCompNums.add(i);
          break;
        }
      }
    }
  }

  // Fallback: If no comp had individual non-empty check but keys exist
  if (activeCompNums.size === 0) {
    allSalesKeys.forEach(k => {
      const m = k.match(/(?:COMPARABLE(?:\s+SALE)?|COMP)[_\s]+#?([0-9]+)/i);
      if (m) activeCompNums.add(parseInt(m[1], 10));
    });
    if (scanResult?.reference_records?.sales_comps) {
      scanResult.reference_records.sales_comps.forEach(sc => {
        if (sc.comp_num) activeCompNums.add(sc.comp_num);
      });
    }
  }

  return {
    count: activeCompNums.size,
    compNums: Array.from(activeCompNums).sort((a, b) => a - b)
  };
};

const getGridComparableData = (compIndex, compLabel, compStreet, data, allData, scanResult) => {
  const explicitNum = extractCompNumberFromLabel(compLabel);
  const isRentalLabel = /rental/i.test(compLabel || '');

  const normMap = normalizeAddressForCompare(compStreet);
  const mMapNum = normMap.match(/^(\d+)/);
  const mapNum = mMapNum ? mMapNum[1] : '';

  const salesComps = collectAllGridComparables(data, allData, scanResult, false);
  const rentalComps = collectAllGridComparables(data, allData, scanResult, true);

  // 1. High-confidence address match:
  if (compStreet && compStreet !== '—' && compStreet !== '(Address pin)') {
    if (isRentalLabel) {
      // Strictly match only against Rental Comps
      // Pass 1: exact match
      for (const rc of rentalComps) {
        const cmpRes = compareAddresses(compStreet, rc.address);
        if (cmpRes.status === 'match') {
          return {
            gridCompNum: rc.num,
            gridCompLabel: rc.label,
            ...rc,
            isRental: true,
            matchStatus: cmpRes.status,
            matchLabel: cmpRes.label
          };
        }
      }
      // Pass 2: partial match (only if no exact match found)
      for (const rc of rentalComps) {
        const cmpRes = compareAddresses(compStreet, rc.address);
        if (cmpRes.status === 'partial') {
          return {
            gridCompNum: rc.num,
            gridCompLabel: rc.label,
            ...rc,
            isRental: true,
            matchStatus: cmpRes.status,
            matchLabel: cmpRes.label
          };
        }
      }
    } else {
      // Strictly match only against Sales Comps
      // Pass 1: exact match
      for (const sc of salesComps) {
        const cmpRes = compareAddresses(compStreet, sc.address);
        if (cmpRes.status === 'match') {
          return {
            gridCompNum: sc.num,
            gridCompLabel: sc.label,
            ...sc,
            isRental: false,
            matchStatus: cmpRes.status,
            matchLabel: cmpRes.label
          };
        }
      }
      // Pass 2: partial match (only if no exact match found)
      for (const sc of salesComps) {
        const cmpRes = compareAddresses(compStreet, sc.address);
        if (cmpRes.status === 'partial') {
          return {
            gridCompNum: sc.num,
            gridCompLabel: sc.label,
            ...sc,
            isRental: false,
            matchStatus: cmpRes.status,
            matchLabel: cmpRes.label
          };
        }
      }
    }
  }

  // 2. Explicit comp or rental number from label
  if (explicitNum) {
    if (isRentalLabel) {
      const matchedRental = rentalComps.find(r => r.num === explicitNum);
      if (matchedRental) {
        const cmpRes = compareAddresses(compStreet, matchedRental.address);
        if (cmpRes.status !== 'mismatch' || !compStreet || compStreet === '—') {
          return {
            gridCompNum: explicitNum,
            gridCompLabel: `Rental #${explicitNum}`,
            ...matchedRental,
            isRental: true,
            matchStatus: cmpRes.status,
            matchLabel: cmpRes.label
          };
        }
      }
    } else {
      const matchedComp = salesComps.find(s => s.num === explicitNum);
      if (matchedComp) {
        const cmpRes = compareAddresses(compStreet, matchedComp.address);
        if (cmpRes.status !== 'mismatch' || !compStreet || compStreet === '—') {
          return {
            gridCompNum: explicitNum,
            gridCompLabel: `Comp #${explicitNum}`,
            ...matchedComp,
            isRental: false,
            matchStatus: cmpRes.status,
            matchLabel: cmpRes.label
          };
        }
      }
    }
  }

  // 3. Fallback: match by house number if available
  if (mapNum) {
    if (isRentalLabel) {
      for (const rc of rentalComps) {
        const gridNorm = normalizeAddressForCompare(rc.address);
        const mGridNum = gridNorm.match(/^(\d+)/);
        if (mGridNum && mGridNum[1] === mapNum) {
          const cmpRes = compareAddresses(compStreet, rc.address);
          if (cmpRes.status !== 'mismatch') {
            return {
              gridCompNum: rc.num,
              gridCompLabel: rc.label,
              ...rc,
              isRental: true,
              matchStatus: cmpRes.status,
              matchLabel: cmpRes.label
            };
          }
        }
      }
    } else {
      for (const sc of salesComps) {
        const gridNorm = normalizeAddressForCompare(sc.address);
        const mGridNum = gridNorm.match(/^(\d+)/);
        if (mGridNum && mGridNum[1] === mapNum) {
          const cmpRes = compareAddresses(compStreet, sc.address);
          if (cmpRes.status !== 'mismatch') {
            return {
              gridCompNum: sc.num,
              gridCompLabel: sc.label,
              ...sc,
              isRental: false,
              matchStatus: cmpRes.status,
              matchLabel: cmpRes.label
            };
          }
        }
      }
    }

    // 4. Fallback: 1-digit OCR digit-pair typo (e.g. "805 White St" -> "605 White St") only when street name matches cleanly
    const targetList = isRentalLabel ? rentalComps : salesComps;
    const exactExists = targetList.some(gc => (normalizeAddressForCompare(gc.address).match(/^(\d+)/) || [])[1] === mapNum);
    if (!exactExists && mapNum.length >= 3) {
      const STOP_TYPO = new Set(['st', 'ave', 'rd', 'dr', 'ln', 'ct', 'pl', 'blvd', 'wy', 'way', 'cir', 'pkwy', 'tr', 'ter', 'hwy', 'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']);
      const OCR_PAIRS = new Set(['68', '86', '38', '83', '08', '80', '56', '65', '17', '71', '27', '72', '06', '60', '98', '89', '35', '53']);
      const pinStToks = normMap.split(' ').slice(1).filter(w => w && !STOP_TYPO.has(w) && !/^\d{5}$/.test(w));
      if (pinStToks.length > 0) {
        for (const gc of targetList) {
          const gNorm = normalizeAddressForCompare(gc.address);
          const gNum = (gNorm.match(/^(\d+)/) || [])[1] || '';
          if (gNum.length !== mapNum.length) continue;
          let diffCount = 0;
          let diffPair = '';
          for (let i = 0; i < mapNum.length; i += 1) {
            if (mapNum[i] !== gNum[i]) {
              diffCount += 1;
              diffPair = mapNum[i] + gNum[i];
            }
          }
          if (diffCount === 1 && (mapNum.length >= 4 || OCR_PAIRS.has(diffPair))) {
            const gStToks = gNorm.split(' ').slice(1).filter(w => w && !STOP_TYPO.has(w) && !/^\d{5}$/.test(w));
            if (pinStToks.some(pt => gStToks.some(gt => gt === pt || (pt.length >= 3 && gt.length >= 3 && (gt.includes(pt) || pt.includes(gt)))))) {
              return {
                gridCompNum: gc.num,
                gridCompLabel: gc.label,
                ...gc,
                isRental: isRentalLabel,
                matchStatus: 'partial',
                matchLabel: 'Near Match'
              };
            }
          }
        }
      }
    }
  }

  return {
    gridCompNum: null,
    gridCompLabel: '—',
    address: '—',
    proximity: '—',
    sale_price: '—',
    gla: '—',
    bed_bath: '—',
    site: '—',
    quality_age: '—',
    isRental: isRentalLabel,
    matchStatus: 'missing',
    matchLabel: 'Not in Grid'
  };
};

const buildProcessedExhibitsRows = (rawSourceList, mapItem, scanResult, data, allData, forceRental = false) => {
  const allGridSalesComps = collectAllGridComparables(data, allData, scanResult, false);
  const allGridRentalComps = collectAllGridComparables(data, allData, scanResult, true);

  // 1. Resolve all pin metadata, photo match, and grid match
  const allItems = (rawSourceList || []).map((comp, idx) => {
    const pinInfo = cleanPinAddress(comp, mapItem?.subject, idx);
    let isRental = forceRental || 
                     pinInfo.item_type === 'Rental' || 
                     /rental/i.test(pinInfo.label || '') || 
                     /rental/i.test(mapItem?.map_type || '');

    let compLabel = isRental
      ? (pinInfo.label?.toLowerCase()?.includes('rental') ? pinInfo.label : `Rental ${pinInfo.label || `#${idx + 1}`}`)
      : pinInfo.label;

    let gridComp = getGridComparableData(idx, compLabel, pinInfo.street, data, allData, scanResult);
    let photoComp = getComparablePhotoData({ ...pinInfo, gridComp, isRental }, idx, scanResult, allData, data);
    if ((!gridComp || !gridComp.address || gridComp.address === '—') && photoComp?.address) {
      const canUsePhotoForGrid = !pinInfo.street || pinInfo.street === '—' || compareAddresses(pinInfo.street, photoComp.address).status !== 'mismatch';
      if (canUsePhotoForGrid) {
        const photoGridComp = getGridComparableData(idx, compLabel, photoComp.address, data, allData, scanResult);
        if (photoGridComp && photoGridComp.address && photoGridComp.address !== '—') {
          gridComp = photoGridComp;
        }
      }
    }

    // Auto-detect Rental if not matched to Sales Grid, but matches a Rental Grid comp or Rental Photo
    if (!isRental && (!gridComp || !gridComp.address || gridComp.address === '—')) {
      const rentalGridComp = getGridComparableData(idx, 'Rental', pinInfo.street || (!pinInfo.street ? photoComp?.address : ''), data, allData, scanResult);
      const isRentalGridMatch = Boolean(rentalGridComp && rentalGridComp.address && rentalGridComp.address !== '—');

      const photoIsRental = Boolean(
        photoComp?.category === 'Rental' || 
        photoComp?.is_rental || 
        photoComp?.rent_amount || 
        photoComp?.monthly_rent ||
        /rental/i.test(photoComp?.caption || '') ||
        /rental/i.test(photoComp?.title || '')
      );

      if (isRentalGridMatch || photoIsRental) {
        isRental = true;
        pinInfo.item_type = 'Rental';
        if (isRentalGridMatch) {
          gridComp = rentalGridComp;
          photoComp = getComparablePhotoData({ ...pinInfo, gridComp: rentalGridComp, isRental: true }, idx, scanResult, allData, data);
        } else if (!photoComp) {
          photoComp = getComparablePhotoData({ ...pinInfo, gridComp: rentalGridComp, isRental: true }, idx, scanResult, allData, data);
        }
      }
    }

    // Conversely, if a pin was tagged Rental (e.g. green map border around a Sales Comp card)
    // but does NOT match any Rental Grid comp while directly matching a Sales Grid comp, reclassify as Comparable.
    if (isRental && (!gridComp || !gridComp.address || gridComp.address === '—') && pinInfo.street && pinInfo.street !== '—') {
      const matchesRentalGrid = allGridRentalComps.some(rc => compareAddresses(pinInfo.street, rc.address).status === 'match');
      if (!matchesRentalGrid) {
        const matchedSalesComp = allGridSalesComps.find(sc => compareAddresses(pinInfo.street, sc.address).status === 'match');
        if (matchedSalesComp) {
          isRental = false;
          pinInfo.item_type = 'Comparable';
          gridComp = {
            gridCompNum: matchedSalesComp.num,
            gridCompLabel: matchedSalesComp.label,
            ...matchedSalesComp,
            isRental: false,
            matchStatus: 'match',
            matchLabel: 'Exact Match'
          };
          photoComp = getComparablePhotoData({ ...pinInfo, gridComp, isRental: false }, idx, scanResult, allData, data);
        }
      }
    }

    let num = null;
    if (gridComp?.gridCompNum) {
      num = gridComp.gridCompNum;
    } else if (photoComp?.comp_num) {
      num = photoComp.comp_num;
    } else {
      num = extractCompNumberFromLabel(pinInfo.label);
    }

    const mMiles = (pinInfo.miles || pinInfo.proximity || '').match(/([0-9]+(?:\.[0-9]+)?)/);
    const milesVal = mMiles ? parseFloat(mMiles[1]) : 999.0;

    const displayStreet = pinInfo.isSynthesized
      ? '—'
      : ((pinInfo.street && pinInfo.street !== '(Address pin)')
        ? pinInfo.street
        : (photoComp?.address || gridComp?.address || (pinInfo.address !== '(Address pin)' ? pinInfo.address : '') || '—'));

    return {
      pinInfo,
      photoComp,
      gridComp,
      isRental,
      num,
      milesVal,
      displayStreet
    };
  });

  // Separate into groups
  const listingsGroup = allItems.filter(it => it.pinInfo.item_type === 'Listing' || /listing/i.test(it.pinInfo.label || ''));
  const rentalsGroup = allItems.filter(it => (it.isRental || it.pinInfo.item_type === 'Rental') && !listingsGroup.includes(it));
  const compsGroup = allItems.filter(it => !it.isRental && it.pinInfo.item_type !== 'Rental' && !listingsGroup.includes(it));

  // Process each group: deduplicate identical addresses, keep grid slots strictly for grid-matched items,
  // and ensure EVERY comparable in the Sales Grid / Rental Grid always appears in the comparison table.
  const processGroup = (group, prefix, gridCompsList = []) => {
    const deduped = [];
    const seenGridNums = new Set();
    const seenStreets = new Set();

    // Prioritize high-quality real map matches first (and keep synthesized fallbacks last so they never displace real pins)
    const sortedCandidates = [...group].sort((a, b) => {
      const aScore = (!a.pinInfo.isSynthesized ? 10 : 0) +
                     (a.gridComp?.matchStatus === 'match' ? 3 : (a.gridComp?.matchStatus === 'partial' ? 2 : 0)) +
                     (a.photoComp ? 1 : 0);
      const bScore = (!b.pinInfo.isSynthesized ? 10 : 0) +
                     (b.gridComp?.matchStatus === 'match' ? 3 : (b.gridComp?.matchStatus === 'partial' ? 2 : 0)) +
                     (b.photoComp ? 1 : 0);
      return bScore - aScore;
    });

    for (const it of sortedCandidates) {
      // Backend-synthesized placeholders must never turn into extra "Pin / Not in Grid" rows
      if (it.pinInfo.isSynthesized && (!it.gridComp?.gridCompNum || seenGridNums.has(it.gridComp.gridCompNum))) {
        continue;
      }
      const sKey = (it.displayStreet || '').toLowerCase().replace(/[^\w]/g, '');
      const rawSt = (it.displayStreet || '').trim();
      const letterCount = (rawSt.match(/[a-zA-Z]/g) || []).length;
      const isStandaloneHwy = !/\d/.test(rawSt) && /^(?:interstate|highway|hwy|fwy|freeway|expressway|turnpike|parkway|pkwy|beltway)\b/i.test(rawSt);
      const hasValidStreetSuffix = /\b(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|ct|court|blvd|boulevard|way|pl|place|cir|circle|ter|terrace|pkwy|parkway|hwy|highway|loop|run|trail|tr|row|walk)\b/i.test(rawSt);
      const isNoise = (!it.gridComp?.address || it.gridComp.address === '—') && (letterCount < 3 || isStandaloneHwy || !hasValidStreetSuffix || !/\d/.test(rawSt));
      if (isNoise) continue;

      // Check if this exact street has been processed
      if (sKey && sKey !== '—' && seenStreets.has(sKey)) {
        continue;
      }

      // Check street tokens base: e.g. "6 Newport Ave" vs "8996 Newport Ave", or garbled "2571 Nth St" vs "2571 N 8th St"
      if (!it.gridComp?.address || it.gridComp.address === '—') {
        const stNorm = normalizeAddressForCompare(it.displayStreet);
        const mNum = stNorm.match(/^(\d+)\s+(.*)/);
        if (mNum) {
          const houseNum = mNum[1];
          const streetBase = mNum[2].replace(/\b(?:st|ave|dr|ln|rd|ct|blvd|cir|pl|way)\b/g, '').trim();
          if (houseNum.length <= 2 && streetBase.length >= 4) {
            const alreadyHasFull = deduped.some(d => {
              const dNorm = normalizeAddressForCompare(d.displayStreet);
              const dM = dNorm.match(/^(\d+)\s+(.*)/);
              if (dM && dM[1].length > houseNum.length && dM[1].endsWith(houseNum) && dM[2].includes(streetBase)) {
                return true;
              }
              return false;
            });
            if (alreadyHasFull) continue;
          }
          // Drop duplicate OCR fragment (e.g. "2571 Nth St" right next to "2571 N 8th St", or "26505 Oakenshield" beside "2650 S Oakenshield")
          const dupSameHouse = deduped.some(d => {
            const dNorm = normalizeAddressForCompare(d.displayStreet);
            const dM = dNorm.match(/^(\d+)\s+(.*)/);
            if (!dM) return false;
            if (dM[1] !== houseNum) {
              const isOcrDirDigit = houseNum.endsWith('5') && houseNum.slice(0, -1) === dM[1] && /^s\b/i.test(dM[2]);
              if (!isOcrDirDigit) return false;
              const dWords = dM[2].split(/\s+/).filter(w => w.length >= 4);
              return dWords.some(w => streetBase.includes(w));
            }
            const sameMiles = Boolean(
              it.milesVal < 900 && d.milesVal < 900 && Math.abs(it.milesVal - d.milesVal) < 0.005
            );
            const samePhoto = Boolean(
              it.photoComp?.page && d.photoComp?.page && it.photoComp.page === d.photoComp.page
            );
            return sameMiles || samePhoto;
          });
          if (dupSameHouse) continue;
        }
      }

      // Check if grid comp number is already claimed by a verified comp
      if (it.gridComp?.gridCompNum) {
        if (seenGridNums.has(it.gridComp.gridCompNum)) {
          it.gridComp = {
            gridCompNum: null,
            gridCompLabel: '—',
            address: '—',
            proximity: '—',
            sale_price: '—',
            gla: '—',
            bed_bath: '—',
            site: '—',
            quality_age: '—',
            isRental: Boolean(it.isRental),
            matchStatus: 'missing',
            matchLabel: 'Not in Grid'
          };
          it.num = null;
          if (it.photoComp?.address && it.displayStreet && it.displayStreet !== '—' && compareAddresses(it.displayStreet, it.photoComp.address).status === 'mismatch') {
            it.photoComp = null;
          }
        } else if (it.gridComp.matchStatus === 'match' || it.gridComp.matchStatus === 'partial') {
          seenGridNums.add(it.gridComp.gridCompNum);
        }
      }

      if (sKey && sKey !== '—') seenStreets.add(sKey);
      deduped.push(it);
    }

    // Reserve grid numbers strictly for items that actually matched a Grid comp
    const usedNums = new Set();
    const isListingGroup = prefix === 'Listing';
    deduped.forEach(it => {
      const hasGridMatch = Boolean(it.gridComp?.address && it.gridComp.address !== '—' && it.gridComp?.gridCompNum);
      if (hasGridMatch && !usedNums.has(it.gridComp.gridCompNum)) {
        it.num = it.gridComp.gridCompNum;
        usedNums.add(it.num);
        it.badgeLabel = `${prefix} #${it.num}`;
      } else if (isListingGroup) {
        if (it.num !== null && !usedNums.has(it.num)) {
          usedNums.add(it.num);
          it.badgeLabel = `${prefix} #${it.num}`;
        } else {
          it.badgeLabel = `${prefix} Pin`;
        }
      } else {
        // Unmatched map pins MUST NOT steal Comp #N / Rental #N slots from real Grid comparables
        it.num = null;
        it.badgeLabel = `${prefix} Pin`;
      }
    });

    // Guarantee ALL Sales Grid / Rental Grid comparables appear in the table even if missing from the map
    if (prefix === 'Comp' || prefix === 'Rental') {
      const isRentalGroup = prefix === 'Rental';
      for (const gc of gridCompsList) {
        const cNum = gc.num;
        if (!usedNums.has(cNum)) {
          const parsedAddr = splitFullAddress(gc.address);
          const gridComp = {
            gridCompNum: cNum,
            gridCompLabel: gc.label,
            ...gc,
            isRental: isRentalGroup,
            matchStatus: 'missing_on_map',
            matchLabel: 'Grid Only'
          };
          const photoComp = getComparablePhotoData(
            {
              gridComp,
              street: parsedAddr.street || gc.address,
              address: gc.address,
              label: gc.label,
              proximity: gc.proximity,
              isRental: isRentalGroup
            },
            cNum - 1,
            scanResult,
            allData,
            data
          );
          deduped.push({
            pinInfo: {
              street: '',
              city: '',
              state: '',
              zipcode: '',
              address: '',
              proximity: '',
              price: gc.sale_price,
              label: gc.label,
              item_type: isRentalGroup ? 'Rental' : 'Comparable',
              isSynthesized: true
            },
            photoComp,
            gridComp,
            isRental: isRentalGroup,
            num: cNum,
            milesVal: 999.0,
            displayStreet: '—',
            badgeLabel: `${prefix} #${cNum}`
          });
          usedNums.add(cNum);
        }
      }
    }

    deduped.sort((a, b) => {
      const aN = a.num !== null ? a.num : 999;
      const bN = b.num !== null ? b.num : 999;
      if (aN !== bN) return aN - bN;
      return a.milesVal - b.milesVal;
    });

    return deduped;
  };

  const finalComps = processGroup(compsGroup, 'Comp', allGridSalesComps);
  const finalRentals = processGroup(rentalsGroup, 'Rental', allGridRentalComps);
  const finalListings = processGroup(listingsGroup, 'Listing', []);

  // Strictly isolate: Rentals tab gets only rentals, Sales tab gets only sales comps & listings
  const sortedRows = forceRental ? finalRentals : [...finalComps, ...finalListings];

  return {
    allItems,
    finalComps,
    finalRentals,
    finalListings,
    sortedRows,
    compsCount: finalComps.length,
    mapDetectedCompsCount: finalComps.filter(c => !c.pinInfo?.isSynthesized).length,
    rentalsCount: finalRentals.length,
    mapDetectedRentalsCount: finalRentals.filter(r => !r.pinInfo?.isSynthesized).length,
    listingsCount: finalListings.length
  };
};

const renderMapPinCell = (compInfo, displayStreet, gridComp) => {
  if (compInfo?.isSynthesized) {
    return (
      <TableCell>
        <Typography variant="body2" sx={{ fontWeight: 700, color: '#94a3b8' }}>
          —
        </Typography>
        <Typography variant="caption" sx={{ color: '#b45309', display: 'block', fontStyle: 'italic' }}>
          Not detected on map
        </Typography>
      </TableCell>
    );
  }
  return (
    <TableCell>
      <Typography variant="body2" sx={{ fontWeight: 700, color: '#0f172a' }}>
        {displayStreet}
      </Typography>
      <Stack direction="row" spacing={0.5} sx={{ my: 0.25 }} flexWrap="wrap">
        {compInfo.price && (
          <Chip
            label={compInfo.price}
            size="small"
            sx={{ height: 18, fontSize: '0.68rem', fontWeight: 700, bgcolor: '#dcfce7', color: '#166534', border: '1px solid #bbf7d0' }}
          />
        )}
        {compInfo.apn && (
          <Chip
            label={`APN: ${compInfo.apn}`}
            size="small"
            sx={{ height: 18, fontSize: '0.68rem', fontWeight: 600, bgcolor: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0' }}
          />
        )}
      </Stack>
      <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
        {compInfo.city ? `${compInfo.city}, ${compInfo.state} ${compInfo.zipcode}` : (gridComp?.city ? `${gridComp.city}, ${gridComp.state} ${gridComp.zipcode}` : '—')}
      </Typography>
      {(() => {
        const mapPinNum = extractCompNumberFromLabel(compInfo?.label);
        const gridNum = gridComp?.gridCompNum;
        if (!compInfo?.isSynthesized && mapPinNum && gridNum && mapPinNum !== gridNum) {
          return (
            <Typography variant="caption" sx={{ color: '#b91c1c', fontWeight: 700, display: 'block', mt: 0.25 }}>
              Map Pin labeled #{mapPinNum} (Grid is #{gridNum})
            </Typography>
          );
        }
        return null;
      })()}
    </TableCell>
  );
};

const renderCompMatchChip = (compInfo, safeGridComp, mapMatchesGrid, photoMatchesGrid, mapMatchesPhoto) => {
  const mapPinNum = extractCompNumberFromLabel(compInfo?.label);
  const gridNum = safeGridComp?.gridCompNum;
  if (!compInfo?.isSynthesized && mapPinNum && gridNum && mapPinNum !== gridNum && mapMatchesGrid) {
    return (
      <Tooltip title={`Address matches Grid Comp #${gridNum}, but the map pin is labeled Comparable #${mapPinNum}. Please correct the map pin label/address.`} arrow>
        <Chip
          label={`Map #${mapPinNum} ≠ Grid #${gridNum}`}
          size="small"
          sx={{ bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700, border: '1px solid #fecaca', fontSize: '0.72rem' }}
        />
      </Tooltip>
    );
  }
  if (compInfo?.isSynthesized && safeGridComp.address !== '—') {
    if (photoMatchesGrid) {
      return (
        <Chip
          label="Grid ↔ Photo"
          size="small"
          icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#4338ca !important' }} />}
          sx={{ bgcolor: '#e0e7ff', color: '#3730a3', fontWeight: 700, border: '1px solid #c7d2fe', fontSize: '0.72rem' }}
        />
      );
    }
    return (
      <Chip
        label="Grid Only"
        size="small"
        sx={{ bgcolor: '#fef3c7', color: '#92400e', fontWeight: 700, border: '1px solid #fde68a', fontSize: '0.72rem' }}
      />
    );
  }
  if ((mapMatchesPhoto && (mapMatchesGrid || photoMatchesGrid)) || (mapMatchesGrid && photoMatchesGrid)) {
    return (
      <Chip
        label="3-Way Match"
        size="small"
        icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#16a34a !important' }} />}
        sx={{ bgcolor: '#dcfce7', color: '#15803d', fontWeight: 700, border: '1px solid #bbf7d0', fontSize: '0.72rem' }}
      />
    );
  }
  if (mapMatchesGrid) {
    return (
      <Chip
        label="Grid ↔ Map"
        size="small"
        icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#16a34a !important' }} />}
        sx={{ bgcolor: '#dcfce7', color: '#15803d', fontWeight: 700, border: '1px solid #bbf7d0', fontSize: '0.72rem' }}
      />
    );
  }
  if (photoMatchesGrid) {
    return (
      <Chip
        label="Grid ↔ Photo"
        size="small"
        icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#4338ca !important' }} />}
        sx={{ bgcolor: '#e0e7ff', color: '#3730a3', fontWeight: 700, border: '1px solid #c7d2fe', fontSize: '0.72rem' }}
      />
    );
  }
  if (mapMatchesPhoto) {
    return (
      <Chip
        label="Map ↔ Photo"
        size="small"
        icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#0284c7 !important' }} />}
        sx={{ bgcolor: '#e0f2fe', color: '#0369a1', fontWeight: 700, border: '1px solid #bae6fd', fontSize: '0.72rem' }}
      />
    );
  }
  if (safeGridComp.matchStatus === 'partial') {
    return (
      <Chip
        label="Near Match"
        size="small"
        sx={{ bgcolor: '#fef9c3', color: '#a16207', fontWeight: 700, border: '1px solid #fde047', fontSize: '0.72rem' }}
      />
    );
  }
  if (safeGridComp.matchStatus === 'mismatch') {
    return (
      <Chip
        label="Mismatch"
        size="small"
        sx={{ bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700, border: '1px solid #fecaca', fontSize: '0.72rem' }}
      />
    );
  }
  return (
    <Chip
      label="Not in Grid"
      size="small"
      sx={{ bgcolor: '#f1f5f9', color: '#64748b', fontWeight: 600, border: '1px solid #e2e8f0', fontSize: '0.72rem' }}
    />
  );
};

const synthesizeUad36Exhibits = (data, allData) => {
  const root = { ...(allData || {}), ...(data || {}) };
  const photos = root.EXTRACTED_PHOTOS || root.extracted_photos || [];

  const subjData = root.Subject || root.SUBJECT || root.clean_data?.Subject || {};
  const subjStreet = cleanAddressArtifacts(subjData['Street Address'] || subjData['Physical Address'] || subjData['Property Address'] || subjData['Address'] || '');
  const subjCity = subjData['City'] || '';
  const subjState = subjData['State'] || '';
  const subjZip = subjData['Zip Code'] || subjData['Zip'] || '';
  const subjFull = cleanAddressArtifacts(subjData['Physical Address'] || subjData['Property Address'] || subjData['Full Address'] || `${subjStreet}, ${subjCity}, ${subjState} ${subjZip}`.trim().replace(/^,\s*|,\s*$/g, ''));

  const sGrid = root.SALES_GRID || root['Sales Grid'] || root.sales_grid || root.clean_data?.['Sales Grid'] || {};
  const compsList = [];
  const compKeys = Object.keys(sGrid).filter(k => k !== 'Subject' && typeof sGrid[k] === 'object' && /comp|comparable/i.test(k));
  const seenCompNums = new Set();
  compKeys.forEach(ck => {
    const m = ck.match(/(\d+)/);
    const cnum = m ? parseInt(m[1], 10) : compsList.length + 1;
    if (seenCompNums.has(cnum)) return;
    seenCompNums.add(cnum);
    const cd = sGrid[ck] || {};
    const rawCAddr = cd['Property Address'] || cd['Address'] || cd['Comparable Property Address'] || '';
    const cAddr = cleanAddressArtifacts(rawCAddr);
    const mSt = cAddr.match(/^([^,]+)/);
    const cSt = mSt ? mSt[1].trim() : cAddr;
    compsList.push({
      comp_num: cnum,
      street: cSt,
      city: cd['City'] || subjCity,
      state: cd['State'] || subjState,
      zipcode: cd['Zip Code'] || cd['PostalCode'] || subjZip,
      address: cAddr || `${cSt}, ${subjCity}, ${subjState} ${subjZip}`.trim(),
      proximity: cd['Proximity to Subject'] || cd['Proximity'] || '',
      price: cd['Sale Price'] || '',
      grid_data: cd
    });
  });
  compsList.sort((a, b) => a.comp_num - b.comp_num);

  // Rental comps from Rental Schedule / Rental Grid
  const rSched = root.RENTAL_SCHEDULE || root['Rental Schedule'] || root.rental_schedule || root.Rentals || root['Rentals'] || root.RENTAL_GRID || root.clean_data?.['Rental Schedule'] || root.fields?.['Rental Schedule'] || {};
  const rentalsList = [];
  const rentKeys = Object.keys(rSched).filter(k => k !== 'Subject' && typeof rSched[k] === 'object' && /rental|comp|comparable/i.test(k));
  const seenRentNums = new Set();
  rentKeys.forEach(rk => {
    const m = rk.match(/(\d+)/);
    const rnum = m ? parseInt(m[1], 10) : rentalsList.length + 1;
    if (seenRentNums.has(rnum)) return;
    seenRentNums.add(rnum);
    const rd = rSched[rk] || {};
    const rawRAddr = rd['Property Address'] || rd['Address'] || rd['Comparable Property Address'] || '';
    const rAddr = cleanAddressArtifacts(rawRAddr);
    const mSt = rAddr.match(/^([^,]+)/);
    const rSt = mSt ? mSt[1].trim() : rAddr;
    rentalsList.push({
      comp_num: rnum,
      street: rSt,
      city: rd['City'] || subjCity,
      state: rd['State'] || subjState,
      zipcode: rd['Zip Code'] || rd['PostalCode'] || subjZip,
      address: rAddr || `${rSt}, ${subjCity}, ${subjState} ${subjZip}`.trim(),
      proximity: rd['Proximity to Subject'] || rd['Proximity'] || '',
      price: rd['Gross Monthly Rent'] || rd['Monthly Rent'] || rd['Rent'] || '',
      grid_data: rd
    });
  });
  rentalsList.sort((a, b) => a.comp_num - b.comp_num);

  // Maps
  const isMapPhoto = (p) => {
    if (!p) return false;
    const cat = (p.category || '').toLowerCase();
    const cap = ((p.caption || '') + ' ' + (p.label || '')).toLowerCase();
    return cat === 'maps & aerials' || cat === 'map' || cat === 'maps' ||
           /map|aerial|satellite|plat|flood|parcel|vicinity|location|exhibit/.test(cap) ||
           p.cat_type === 'SalesComparableMap' || p.cat_type === 'AerialMap';
  };

  const locPhoto = photos.find(p => isMapPhoto(p) && (/sales|location|vicinity/i.test(p.label || '') || /sales|location|vicinity/i.test(p.caption || '') || p.cat_type === 'SalesComparableMap')) ||
                   photos.find(p => isMapPhoto(p) && !/aerial|ariel|satellite|flood|plat|parcel|rental/i.test((p.label || '') + ' ' + (p.caption || '')));
  const aerialPhoto = photos.find(p => isMapPhoto(p) && (/aerial|ariel|satellite/i.test((p.label || '') + ' ' + (p.caption || '')) || p.cat_type === 'AerialMap' || /aerial/i.test(p.category || '')));
  const rentalPhoto = photos.find(p => isMapPhoto(p) && /rental/i.test((p.label || '') + ' ' + (p.caption || '')));
  const sketchPhoto = photos.find(p => p.category === 'Building Sketch' || p.category === 'Sketch' || p.category === 'Floor Plan' || /building\s*sketch|floor\s*plan|blueprint/i.test((p.label || '') + ' ' + (p.caption || '')) || p.cat_type === 'SubjectPropertyImprovementSketch');
  const otherMapPhotos = photos.filter(p => isMapPhoto(p) && p !== locPhoto && p !== aerialPhoto && p !== rentalPhoto);

  const locPage = locPhoto?.page || 1;
  const subPin = {
    item_type: 'Subject',
    label: 'Subject',
    street: subjStreet,
    city: subjCity,
    state: subjState,
    zipcode: subjZip,
    address: subjFull,
    proximity: 'Subject',
    map_type: 'Location Map',
    page_number: locPage,
    status: 'Verified Subject Property'
  };

  const compPins = compsList.map(sc => ({
    item_type: 'Comparable',
    label: `Comparable #${sc.comp_num}`,
    street: sc.street,
    city: sc.city,
    state: sc.state,
    zipcode: sc.zipcode,
    address: sc.address,
    proximity: sc.proximity,
    price: sc.price,
    map_type: 'Location Map',
    page_number: locPage,
    grid_data: sc.grid_data,
    is_synthesized: true,
    isSynthesized: true,
    status: 'Grid Reference Only (Pending Map OCR)'
  }));

  const mapsData = [];
  let isVectorLoc = false;
  if (locPhoto) {
    let locPreview = getPhotoSrc(locPhoto);
    if (!locPreview) {
      locPreview = generateVectorMapPreview('Location Map & Comparables', subjFull, compPins);
      isVectorLoc = true;
    }

    mapsData.push({
      page_number: locPage,
      map_type: 'Location Map',
      subject: { ...subPin, is_synthesized: true, isSynthesized: true },
      comparables: compPins,
      rentals: [],
      comparables_only: compPins,
      listings: [],
      pins: [{ ...subPin, is_synthesized: true, isSynthesized: true }, ...compPins],
      has_rentals: false,
      has_comparables: compPins.length > 0,
      image_preview: locPreview,
      is_vector_exhibit: isVectorLoc
    });
  }

  if (aerialPhoto) {
    const aerPreview = getPhotoSrc(aerialPhoto) || generateVectorMapPreview('Aerial Map Exhibit', subjFull, []);
    mapsData.push({
      page_number: aerialPhoto?.page || 2,
      map_type: 'Aerial Map',
      subject: { ...subPin, map_type: 'Aerial Map', page_number: aerialPhoto?.page || 2 },
      comparables: [],
      rentals: [],
      comparables_only: [],
      listings: [],
      pins: [{ ...subPin, map_type: 'Aerial Map', page_number: aerialPhoto?.page || 2 }],
      has_rentals: false,
      has_comparables: false,
      image_preview: aerPreview,
      is_vector_exhibit: !getPhotoSrc(aerialPhoto)
    });
  }

  const rentPins = rentalsList.map(rc => ({
    item_type: 'Rental',
    label: `Rental #${rc.comp_num}`,
    street: rc.street,
    city: rc.city,
    state: rc.state,
    zipcode: rc.zipcode,
    address: rc.address,
    proximity: rc.proximity,
    price: rc.price,
    map_type: 'Rentals Map',
    page_number: rentalPhoto?.page || (otherMapPhotos[0]?.page || 3),
    grid_data: rc.grid_data,
    is_synthesized: true,
    isSynthesized: true,
    status: 'Grid Reference Only (Pending Map OCR)'
  }));

  if (rentalPhoto) {
    const rentPage = rentalPhoto?.page || (otherMapPhotos[0]?.page || 3);
    const rentPreview = getPhotoSrc(rentalPhoto) || generateVectorMapPreview('Rentals Map & Comparables', subjFull, rentPins);
    mapsData.push({
      page_number: rentPage,
      map_type: 'Rentals Map',
      subject: { ...subPin, map_type: 'Rentals Map', page_number: rentPage, is_synthesized: true, isSynthesized: true },
      comparables: rentPins,
      rentals: rentPins,
      comparables_only: [],
      listings: [],
      pins: [{ ...subPin, map_type: 'Rentals Map', page_number: rentPage, is_synthesized: true, isSynthesized: true }, ...rentPins],
      has_rentals: rentPins.length > 0,
      has_comparables: false,
      image_preview: rentPreview,
      is_vector_exhibit: !getPhotoSrc(rentalPhoto)
    });
  }

  otherMapPhotos.forEach((omp, omIdx) => {
    const omLbl = omp.caption || omp.label || 'Other Map';
    const omPage = omp.page || (3 + omIdx);
    mapsData.push({
      page_number: omPage,
      map_type: omLbl,
      subject: { ...subPin, map_type: omLbl, page_number: omPage },
      comparables: [],
      rentals: [],
      comparables_only: [],
      listings: [],
      pins: [{ ...subPin, map_type: omLbl, page_number: omPage }],
      has_rentals: false,
      has_comparables: false,
      image_preview: getPhotoSrc(omp) || generateVectorMapPreview(omLbl, subjFull, [])
    });
  });

  const sketchesData = [];
  const imp = root.Improvements || root.IMPROVEMENTS || root.clean_data?.Improvements || {};
  const impCounts = getImprovementsRoomCounts(data, allData);
  const gridCounts = getSalesGridSubjectRoomCounts(data, allData);

  const glaVal = imp['Above Grade Finished Area'] || imp['GLA / GBA'] || imp['Square Feet of Gross Living Area Above Grade'] || impCounts.gla || gridCounts.gla || '';

  // Dynamic architectural sketch area breakdown directly from sketchPhoto or report
  const sketchSourceItem = sketchPhoto || { gla: glaVal };
  const dynamicGla = sketchPhoto?.gla || glaVal;
  const areasBreakdown = getSketchAreasBreakdown(sketchSourceItem, data, allData);
  const areas = areasBreakdown.areas && areasBreakdown.areas.length > 0 ? areasBreakdown.areas : (sketchPhoto?.areas || []);

  // Dynamic room and floor breakdown directly from sketchPhoto or report
  const parsedRooms = parseSketchRooms(sketchSourceItem, data, allData);
  const allRoomLabels = parsedRooms.labels && parsedRooms.labels.length > 0 ? parsedRooms.labels : (sketchPhoto?.room_labels || []);
  const roomsByCat = parsedRooms.byCategory || sketchPhoto?.rooms_by_category || { bedrooms: [], bathrooms: [], living: [], kitchen_dining: [], garage_parking: [], openings_outdoor: [], utility_laundry: [], basement: [] };
  const roomsByLvl = parsedRooms.byLevel || sketchPhoto?.rooms_by_level || {};

  const bedCount = parsedRooms.summary.bedroom_count;
  const bathCount = parsedRooms.summary.bathroom_count;
  const bathDisplay = parsedRooms.summary.bathroom_display;
  const livingCount = parsedRooms.summary.living_rooms_count;
  const hasKitchen = parsedRooms.summary.has_kitchen;
  const hasDining = parsedRooms.summary.has_dining;
  const totRooms = parsedRooms.summary.total_rooms;

  let isVectorSketch = false;
  let sketchImg = getPhotoSrc(sketchPhoto);
  if (!sketchImg) {
    sketchImg = generateVectorSketchPreview(sketchPhoto?.label || 'Building Sketch', dynamicGla, areas, { bedroom_count: bedCount, bathroom_count: bathCount, bathroom_display: bathDisplay, total_rooms: totRooms });
    isVectorSketch = true;
  }

  sketchesData.push({
    sketch_type: sketchPhoto?.label || 'Building Sketch',
    page_number: sketchPhoto?.page || 1,
    gla: dynamicGla,
    areas: areas,
    room_labels: allRoomLabels,
    room_summary: {
      bedroom_count: bedCount,
      bathroom_count: bathCount,
      bathroom_display: bathDisplay,
      living_rooms_count: livingCount,
      has_kitchen: hasKitchen,
      has_dining: hasDining,
      total_rooms: totRooms
    },
    rooms_by_category: roomsByCat,
    rooms_by_level: roomsByLvl,
    dimensions: sketchPhoto?.dimensions || [],
    image_preview: sketchImg,
    is_vector_exhibit: isVectorSketch
  });

  // Comparable & Rental photos
  const compPhotos = [];
  const rentalCompsList = root?.RENTAL_INFORMATION?.comparables || root?.RENTAL_COMPARABLES || root?.rental_comps || [];
  const cPhotosRaw = photos.filter(p =>
    p && (
      p.category === 'Comparable property' ||
      p.category === 'Comparable' ||
      p.category === 'Rental property' ||
      p.category === 'Rental' ||
      p.is_rental ||
      p.comp_num ||
      p.comp_number
    )
  );
  cPhotosRaw.forEach(cp => {
    const cLbl = cp.label || cp.caption || '';
    const isRental = Boolean(
      cp.is_rental ||
      cp.category === 'Rental property' ||
      cp.category === 'Rental' ||
      /rental/i.test(cLbl)
    );
    const mC = cLbl.match(/(?:comp(?:arable)?|sale|rental|rent)[^0-9]*#?\s*(\d+)/i) || cLbl.match(/#\s*(\d+)/);
    const rawNum = cp.comp_num || cp.comp_number;
    const cNum = rawNum ? parseInt(rawNum, 10) : (mC ? parseInt(mC[1], 10) : compPhotos.length + 1);
    const matchedG = isRental
      ? rentalCompsList.find(rc => parseInt(rc.comp_num, 10) === cNum)
      : compsList.find(sc => sc.comp_num === cNum);
    compPhotos.push({
      comp_num: cNum,
      comp_number: cNum,
      category: isRental ? 'Rental' : 'Comparable',
      item_type: isRental ? 'Rental' : 'Comparable',
      is_rental: isRental,
      label: isRental ? `Rental Comp #${cNum}` : `Comparable Sale #${cNum}`,
      title: cp.title || (isRental ? `Rental Comp #${cNum}` : `Comparable Sale #${cNum}`),
      caption: cp.caption || (isRental ? `Rental Comp #${cNum}` : `Comparable Sale #${cNum}`),
      street: cleanAddressArtifacts(cp.address || matchedG?.street || ''),
      address: cleanAddressArtifacts(cp.address || matchedG?.address || ''),
      proximity: matchedG?.proximity || cp.proximity || '',
      sale_price: isRental ? '' : (matchedG?.price || cp.sale_price || ''),
      monthly_rent: isRental ? (matchedG?.monthly_rent || matchedG?.price || cp.monthly_rent || '') : '',
      thumbnail: getPhotoSrc(cp),
      base64_preview: getPhotoSrc(cp),
      page: cp.page || 1
    });
  });

  const allPins = [];
  mapsData.forEach(m => {
    (m.pins || []).forEach(p => allPins.push(p));
  });

  return {
    status: 'success',
    file_name: root.FILE_NAME || root.FILE_PATH || 'appraisal_report.xml',
    maps: mapsData,
    sketches: sketchesData,
    comparable_photos: compPhotos,
    all_pins: allPins,
    isSynthesizedPlaceholder: isVectorLoc || isVectorSketch
  };
};

const EXHIBIT_STAGES = [
  { key: 'location_map', label: 'Location Map & Comps', shortLabel: 'Location Map', tabIndex: 0 },
  { key: 'aerial_map', label: 'Aerial Map', shortLabel: 'Aerial Map', tabIndex: 1 },
  { key: 'building_sketch', label: 'Building Sketch & Floor Plan', shortLabel: 'Building Sketch', tabIndex: 2 },
  { key: 'rental_map', label: 'Rentals & Other Maps', shortLabel: 'Rentals / Other', tabIndex: 3 }
];

// Helper to detect invalid or placeholder file paths
const isInvalidPath = (p) => !p || /^(?:n\/?a|none|null|undefined|false|\[object object\])$/i.test(String(p).trim());

// Helper to extract embedded document base64 from report data structures
const extractDocumentBase64 = (d, a) => {
  const sources = [
    d?.DOCUMENT, a?.DOCUMENT,
    d?.EMBEDDED_FILE, a?.EMBEDDED_FILE,
    d?.report_data?.DOCUMENT, a?.report_data?.DOCUMENT,
    d?.data?.DOCUMENT, a?.data?.DOCUMENT
  ];
  for (const s of sources) {
    if (!s) continue;
    let b = s;
    if (typeof b === 'object') {
      b = b._Base64 || b.base64 || b.data || '';
    }
    if (typeof b === 'string' && b.length > 50 && !b.startsWith('data:image/svg+xml')) {
      return b;
    }
  }
  return '';
};

export const MapAndSketchExhibitsSection = ({
  id = 'map-sketch-exhibits-section',
  data = {},
  allData = {},
  selectedFile = null,
  verifyImagesUrl,
  onVerifyImagesClick,
  isAppraisalVersion1 = false,
}) => {
  const isV1 = useMemo(() => isAppraisalVersion1Report(data, allData, isAppraisalVersion1), [data, allData, isAppraisalVersion1]);
  const handleVerifyImages = () => {
    if (typeof onVerifyImagesClick === 'function') {
      onVerifyImagesClick();
      return;
    }
    const targetUrl = verifyImagesUrl || window.VERIFY_IMAGES_URL || VERIFY_IMAGES_URL;
    if (targetUrl && targetUrl !== '#') {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } else {
      alert('Redirect URL for image verification will be configured shortly.');
    }
  };
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(false);
  const [extractingStage, setExtractingStage] = useState(null); // 'location_map' | 'aerial_map' | 'building_sketch' | 'rental_map'
  const [extractProgressText, setExtractProgressText] = useState('');
  const [completedStages, setCompletedStages] = useState(new Set());
  const [scanResult, setScanResult] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [rotation, setRotation] = useState(0);
  const [copiedKey, setCopiedKey] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedCompPhotoModal, setSelectedCompPhotoModal] = useState(null);
  const [selectedRoomPhotosModal, setSelectedRoomPhotosModal] = useState(null);
  const [selectedLocMapIdx, setSelectedLocMapIdx] = useState(null);
  const scannedFileRef = useRef('');
  const initializedReportRef = useRef('');
  const sketchBase64AttemptedRef = useRef(false);

  // Initial load or check from data / allData (runs once per loaded report)
  useEffect(() => {
    const reportKey = data?.id || allData?.id || data?.FILE_NAME || allData?.FILE_NAME || data?.FILE_PATH || allData?.FILE_PATH || '';
    if (initializedReportRef.current && initializedReportRef.current === reportKey && scanResult && (scanResult.maps?.length > 0 || scanResult.sketches?.length > 0)) {
      return;
    }
    if (reportKey) {
      initializedReportRef.current = reportKey;
    }

    const rawMex = data?.MAP_EXHIBITS_ANALYSIS 
      || allData?.MAP_EXHIBITS_ANALYSIS 
      || data?.map_exhibits_analysis 
      || allData?.map_exhibits_analysis 
      || allData?.fields?.MAP_EXHIBITS_ANALYSIS 
      || allData?.clean_data?.MAP_EXHIBITS_ANALYSIS;

    const syn = synthesizeUad36Exhibits(data, allData);

    if (rawMex && Array.isArray(rawMex.maps) && rawMex.maps.length > 0) {
      const hasBackendScan = Boolean(rawMex.status === 'success' || rawMex.total_maps !== undefined || rawMex.file_name);
      // Drop any legacy empty/synthesized map entries that have no real exhibit image
      const mergedMaps = rawMex.maps.filter(m => !(m.is_vector_exhibit && !m.image_preview));
      if (!hasBackendScan && syn?.maps) {
        syn.maps.forEach(sm => {
          const hasType = mergedMaps.some(m => {
            if (/aerial/i.test(sm.map_type)) return /aerial/i.test(m.map_type || '');
            if (/location|comparable/i.test(sm.map_type)) return /location|comparable/i.test(m.map_type || '');
            if (/rental/i.test(sm.map_type)) return /rental/i.test(m.map_type || '');
            return m.map_type === sm.map_type;
          });
          if (!hasType) {
            mergedMaps.push(sm);
          }
        });
      }
      const rawSketches = rawMex.sketches || [];
      const hasRealRaw = rawSketches.some(s => s.page_number > 1 || !s.is_vector_exhibit);
      const cleanSketches = hasRealRaw
        ? rawSketches.filter(s => s.page_number !== 1 || !s.is_vector_exhibit)
        : (syn?.sketches || []);

      setScanResult({
        ...rawMex,
        maps: mergedMaps,
        sketches: cleanSketches
      });
    } else if (syn && (syn.maps.length > 0 || syn.sketches.length > 0)) {
      setScanResult(syn);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, allData]);

  // Direct dynamic extraction from base64 if sketch areas or room labels are not yet loaded (runs ONCE per session)
  useEffect(() => {
    if (sketchBase64AttemptedRef.current) return;
    if (!scanResult?.sketches || scanResult.sketches.length === 0) return;
    const sketch = scanResult.sketches[0];
    const b64 = sketch?.image_preview || sketch?.base64_preview || '';
    const hasAreas = Array.isArray(sketch?.areas) && sketch.areas.length > 1;
    const hasRooms = Array.isArray(sketch?.room_labels) && sketch.room_labels.length > 0;

    if (b64 && (!hasAreas || !hasRooms)) {
      let docB64 = data?.DOCUMENT || allData?.DOCUMENT || data?.EMBEDDED_FILE || allData?.EMBEDDED_FILE || b64;
      if (docB64 && typeof docB64 === 'object') {
        docB64 = docB64._Base64 || docB64.base64 || docB64.data || '';
      }
      if (docB64 && typeof docB64 === 'string' && !docB64.startsWith('data:image/svg+xml')) {
        sketchBase64AttemptedRef.current = true;
        extractSketchFromBase64(docB64).then(res => {
          if (res && res.status === 'success' && (res.areas?.length > 0 || res.room_labels?.length > 0)) {
            setScanResult(prev => {
              if (!prev) return prev;
              const updatedSketches = (prev.sketches || []).map((sk, idx) => {
                if (idx === 0) {
                  return {
                    ...sk,
                    gla: res.gla || sk.gla,
                    areas: res.areas?.length > 0 ? res.areas : sk.areas,
                    room_labels: res.room_labels?.length > 0 ? res.room_labels : sk.room_labels,
                    rooms_by_category: res.rooms_by_category || sk.rooms_by_category,
                    rooms_by_level: res.rooms_by_level || sk.rooms_by_level,
                    room_summary: res.room_summary || sk.room_summary,
                    raw_text_sample: res.raw_text_sample || sk.raw_text_sample
                  };
                }
                return sk;
              });
              return {
                ...prev,
                sketches: updatedSketches
              };
            });
          }
        }).catch(() => {});
      }
    }
  }, [scanResult, data, allData]);

  // Resolve the active file object or file name from direct props or parent data
  const effectiveFile = selectedFile || allData?.selectedFile || allData?.xmlFile || allData?.reportFile || null;
  const rawPath = (effectiveFile && typeof effectiveFile === 'object' && effectiveFile.name)
    ? effectiveFile.name
    : (typeof effectiveFile === 'string' ? effectiveFile : '')
      || data?.FILE_PATH
      || allData?.FILE_PATH
      || data?.['File Name']
      || allData?.['File Name']
      || data?.FILE_NAME
      || allData?.FILE_NAME
      || '';
  const effectiveFilePath = isInvalidPath(rawPath) ? '' : rawPath;

  // Trigger automated one-by-one sequential scan of map and sketch exhibits
  const handleScanExhibits = useCallback(async () => {
    const fileObj = selectedFile || allData?.selectedFile || allData?.xmlFile || allData?.reportFile || null;
    let filePath = (fileObj && typeof fileObj === 'object' && fileObj.name)
      ? fileObj.name
      : (typeof fileObj === 'string' ? fileObj : '')
        || data?.FILE_PATH
        || allData?.FILE_PATH
        || data?.['File Name']
        || allData?.['File Name']
        || data?.FILE_NAME
        || allData?.FILE_NAME
        || '';

    if (isInvalidPath(filePath)) {
      filePath = '';
    }

    const docB64 = extractDocumentBase64(data, allData);

    if (!(fileObj instanceof File) && !filePath && !docB64) {
      setErrorMessage('Please upload or select an appraisal XML or PDF file first to extract visual exhibits.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setCompletedStages(new Set());

    // Keep existing synthesized exhibits so tabs never flash 0 or empty during extraction
    setScanResult(prev => {
      if (prev && (prev.maps?.length > 0 || prev.sketches?.length > 0)) {
        return prev;
      }
      const syn = synthesizeUad36Exhibits(data, allData);
      return syn || { status: 'success', maps: [], sketches: [], comparable_photos: [], all_pins: [] };
    });

    try {
      // Single unified extraction request for all 4 exhibit stages (avoids 4x HTTP/PDF overhead)
      setExtractingStage(EXHIBIT_STAGES[0].key);
      setExtractProgressText('Extracting Maps, Sketches & Comparables...');

      let bodyData = null;
      let headers = {};

      if (fileObj instanceof File) {
        const formData = new FormData();
        formData.append('file', fileObj);
        formData.append('exhibit_type', 'all');
        formData.append('keep_file', 'false');
        formData.append('cleanup', 'true');
        formData.append('save_images', 'false');
        bodyData = formData;
      } else if (filePath) {
        headers['Content-Type'] = 'application/json';
        bodyData = JSON.stringify({
          file_path: filePath,
          exhibit_type: 'all',
          keep_file: false,
          cleanup: true,
          save_images: false
        });
      } else if (docB64) {
        headers['Content-Type'] = 'application/json';
        bodyData = JSON.stringify({
          base64: docB64,
          exhibit_type: 'all',
          keep_file: false,
          cleanup: true,
          save_images: false
        });
      }

      if (bodyData) {
        const response = await fetch(`${API_BASE_URL}/api/extract-maps/`, {
          method: 'POST',
          headers: headers,
          body: bodyData
        });

        if (!response.ok) {
          const errJson = await response.json().catch(() => ({}));
          if (errJson?.message && errJson.message.toLowerCase().includes('file not found')) {
            setErrorMessage('The appraisal file could not be found on the server. Please select or re-upload your XML or PDF report file using the file selector above.');
          } else if (errJson?.message) {
            console.warn('Exhibit extraction notice:', errJson.message);
          }
        } else {
          const result = await response.json();
          setScanResult(prev => {
            const newMaps = result.maps || [];
            // Replace with the authoritative backend-detected maps so removed/absent maps never linger from pre-scan synthesis
            const mergedMaps = [...newMaps];

            const newSketches = result.sketches || [];
            const hasRealNew = newSketches.some(ns => ns.page_number > 1 || !ns.is_vector_exhibit);
            const existingSketches = (prev?.sketches || []).filter(s => {
              if (hasRealNew && (s.is_vector_exhibit || s.page_number === 1)) return false;
              return true;
            });
            const mergedSketches = [...existingSketches];
            newSketches.forEach(ns => {
              const idx = mergedSketches.findIndex(s => s.page_number === ns.page_number);
              if (idx >= 0) {
                const existing = mergedSketches[idx];
                const newScore = (ns.room_labels?.length || 0) + (ns.areas?.length || 0) * 2;
                const oldScore = (existing.room_labels?.length || 0) + (existing.areas?.length || 0) * 2;
                if (newScore >= oldScore || !existing.image_preview) {
                  mergedSketches[idx] = ns;
                }
              } else {
                mergedSketches.push(ns);
              }
            });

            const existingPins = prev?.all_pins || [];
            const newPins = result.all_pins || [];
            const mergedPins = [...existingPins];
            newPins.forEach(np => {
              if (!mergedPins.some(p => p.page_number === np.page_number && p.label === np.label)) {
                mergedPins.push(np);
              }
            });

            const existingPhotos = prev?.comparable_photos || [];
            const newPhotos = result.comparable_photos || [];
            const mergedPhotos = [...existingPhotos];
            newPhotos.forEach(np => {
              const npIsRental = Boolean(np.is_rental || np.category === 'Rental' || np.category === 'Rental property' || np.item_type === 'Rental');
              const npPage = np.page || np.page_number || 1;
              const npKey = (np.address || np.street || np.caption || '').toLowerCase().trim();
              if (!mergedPhotos.some(p => {
                const pIsRental = Boolean(p.is_rental || p.category === 'Rental' || p.category === 'Rental property' || p.item_type === 'Rental');
                const pPage = p.page || p.page_number || 1;
                const pKey = (p.address || p.street || p.caption || '').toLowerCase().trim();
                return pPage === npPage && pIsRental === npIsRental && (
                  (p.comp_num != null && np.comp_num != null && p.comp_num === np.comp_num) ||
                  (npKey && pKey === npKey)
                );
              })) {
                mergedPhotos.push(np);
              }
            });

            return {
              status: 'success',
              file_name: result.file_name || prev?.file_name || filePath,
              maps: mergedMaps,
              sketches: mergedSketches,
              comparable_photos: mergedPhotos,
              all_pins: mergedPins
            };
          });

          setCompletedStages(new Set(EXHIBIT_STAGES.map(s => s.key)));
        }
      }
    } catch (err) {
      console.warn('Map & Sketch scan notice:', err);
      const isNetworkError = !err.response && (err.message === 'Failed to fetch' || err.name === 'TypeError');
      const friendlyMsg = isNetworkError
        ? `Could not connect to backend server at ${API_BASE_URL}. Please ensure Django backend server is running on port 8000 (execute "python manage.py runserver" in appraisal_review or launch "run_all.bat").`
        : (err.message || 'Could not scan exhibits via backend server.');
      setErrorMessage(friendlyMsg);
    } finally {
      setLoading(false);
      setExtractingStage(null);
      setExtractProgressText('');
      setScanResult(prev => {
        if (!prev || ((prev.maps || []).length === 0 && (prev.sketches || []).length === 0)) {
          const fallbackSyn = synthesizeUad36Exhibits(data, allData);
          if (fallbackSyn && (fallbackSyn.maps.length > 0 || fallbackSyn.sketches.length > 0)) {
            return fallbackSyn;
          }
        }
        return prev;
      });
    }
  }, [selectedFile, allData, data]);

  // Automatically trigger scan once if not already scanned and a real file / server path / base64 is present
  useEffect(() => {
    const hasRealFile = effectiveFile instanceof File;
    const hasServerPath = Boolean(effectiveFilePath && (effectiveFilePath.includes('/') || effectiveFilePath.includes('\\')));
    const docB64 = extractDocumentBase64(data, allData);

    const identifier = hasRealFile
      ? `file:${effectiveFile.name}:${effectiveFile.size || 0}`
      : (hasServerPath ? `path:${effectiveFilePath}` : (docB64 ? 'embedded_doc_b64' : ''));
    const needsScan = !scanResult || scanResult.isSynthesizedPlaceholder || (scanResult.maps && scanResult.maps.length === 0);

    if (identifier && scannedFileRef.current !== identifier && needsScan && !loading) {
      scannedFileRef.current = identifier;
      handleScanExhibits();
    }
  }, [effectiveFile, effectiveFilePath, scanResult, loading, handleScanExhibits, data, allData]);

  // Extracted Location / Comp Maps (maps that show location / comps; falls back to Aerial Map if Location Map has no comps)
  const locationMaps = useMemo(() => {
    if (!scanResult?.maps) return [];
    const countRealSalesComps = (m) => {
      const subSt = String(m?.subject?.street || m?.subject?.address || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const subHn = (subSt.match(/^(\d+)\b/) || [])[1] || '';
      return (m?.comparables_only || m?.comparables || []).filter(c => {
        if (!c || c.item_type === 'Subject' || c.item_type === 'Rental' || c.is_synthesized || c.isSynthesized) return false;
        const cLbl = String(c.label || '');
        const cSt = String(c.street || c.address || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        const cHn = (cSt.match(/^(\d+)\b/) || [])[1] || '';
        if (!/\d+/.test(cLbl) && subHn && cHn === subHn && subSt && cSt.includes(subSt.split(' ').slice(0, 2).join(' '))) return false;
        return true;
      }).length;
    };

    const directLocs = scanResult.maps.filter(m => {
      const mt = (m.map_type || '').toLowerCase();
      const isAer = /aerial|satellite/.test(mt);
      const isRent = /rental/.test(mt);
      if (isAer || isRent) return false;
      const isExplicitLoc = /location|comparable|sales\s*map|subject.*comp|map\s*exhibit|map\s*addendum/.test(mt);
      const hasComps = ((m.comparables_only?.length || 0) > 0 || (m.comparables?.length || 0) > 0);
      return isExplicitLoc || hasComps;
    });

    const locRealCount = directLocs.reduce((acc, m) => acc + countRealSalesComps(m), 0);
    const aerWithComps = scanResult.maps.filter(m => /aerial|satellite/i.test(m.map_type || '') && countRealSalesComps(m) > 0);

    if (directLocs.length > 0) {
      if (locRealCount === 0 && aerWithComps.length > 0) {
        return [...aerWithComps, ...directLocs];
      }
      return directLocs;
    }

    if (aerWithComps.length > 0) return aerWithComps;

    // Fallback: if no direct match, take any map that isn't aerial, rental, plat, flood
    const fallbackLocs = scanResult.maps.filter(m => {
      const mt = (m.map_type || '').toLowerCase();
      return !/aerial|satellite|rental|plat|flood|parcel|hazard/.test(mt);
    });
    return fallbackLocs;
  }, [scanResult]);

  // Among location maps, identify the primary map (the one with the most comparables)
  const primaryLocationMapIndex = useMemo(() => {
    if (!locationMaps || locationMaps.length <= 1) return 0;
    let bestIdx = 0;
    let maxComps = -1;
    locationMaps.forEach((m, idx) => {
      const cCount = (m.comparables_only || m.comparables || []).filter(c => c.item_type !== 'Subject').length;
      if (cCount > maxComps) {
        maxComps = cCount;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }, [locationMaps]);

  const activeLocMapIdx = (selectedLocMapIdx !== null && selectedLocMapIdx < locationMaps.length)
    ? selectedLocMapIdx
    : primaryLocationMapIndex;

  // Extracted Aerial Maps
  const aerialMaps = useMemo(() => {
    if (!scanResult?.maps) return [];
    return scanResult.maps.filter(m => /aerial|satellite/i.test(m.map_type || ''));
  }, [scanResult]);

  // Extracted Rentals & Other Maps (dedicated rental maps OR location maps with rental pins)
  const rentalMaps = useMemo(() => {
    if (!scanResult?.maps) return [];
    return scanResult.maps.filter(m => {
      const mt = (m.map_type || '').toLowerCase();
      const isAer = /aerial|satellite/.test(mt);
      if (isAer) return false;
      const isDedicatedRent = /rental/.test(mt);
      const hasRentals = (m.rentals && m.rentals.length > 0);
      const isPlatFlood = /plat|flood|parcel|hazard|tax/.test(mt);
      if (isDedicatedRent || hasRentals || isPlatFlood) return true;
      const isLoc = /location|comparable|sales\s*map|subject.*comp|map\s*exhibit|map\s*addendum/.test(mt) ||
                    ((m.comparables_only?.length || 0) > 0 || (m.comparables?.length || 0) > 0);
      return !isLoc;
    });
  }, [scanResult]);

  // Total Verified Location Comps count across detected Location Map exhibits (never claim Grid comps as Map pins when no Location Map exists)
  const totalLocationCompsCount = useMemo(() => {
    if (!locationMaps || locationMaps.length === 0) return 0;
    return locationMaps.reduce(
      (acc, m) => acc + ((m.comparables_only || m.comparables || []).filter(c => c.item_type !== 'Subject' && c.item_type !== 'Rental' && !c.is_synthesized && !c.isSynthesized).length || 0),
      0
    );
  }, [locationMaps]);

  // Extracted Building Sketches (prioritizes real scanned architectural exhibits over synthetic Page 1 placeholders)
  const sketches = useMemo(() => {
    const raw = scanResult?.sketches || [];
    const hasRealSketch = raw.some(s =>
      s.page_number > 1 || !s.is_vector_exhibit || (s.room_labels && s.room_labels.length > 0)
    );

    const candidateList = hasRealSketch
      ? raw.filter(s => {
          const isPage1Placeholder = (s.page_number === 1 || s.is_vector_exhibit) &&
            (!s.room_labels || s.room_labels.length === 0 || !s.image_preview || s.image_preview.startsWith('data:image/svg+xml') || raw.some(other => other.page_number > 1));
          return !isPage1Placeholder;
        })
      : raw;

    const seen = new Set();
    return candidateList.filter(s => {
      const pKey = s.page_number || s.sketch_type || 'default';
      if (seen.has(pKey)) return false;
      seen.add(pKey);
      return true;
    });
  }, [scanResult]);

  // Copy helper
  const handleCopy = (text, key) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Download CSV helper
  const handleDownloadCSV = () => {
    const pins = scanResult?.all_pins || [];
    if (!pins.length) return;

    const headers = ['Map Type', 'Page', 'Item Type', 'Label', 'Street Address', 'City', 'State', 'Zipcode', 'Full Address', 'Miles', 'Direction', 'Proximity'];
    const rows = pins.map(p => {
      const clean = cleanPinAddress(p);
      return [
        `"${p.map_type || ''}"`,
        p.page_number || '',
        `"${p.item_type || ''}"`,
        `"${p.label || ''}"`,
        `"${clean.street || p.street || ''}"`,
        `"${clean.city || p.city || ''}"`,
        `"${clean.state || p.state || ''}"`,
        `"${clean.zipcode || p.zipcode || ''}"`,
        `"${clean.fullAddress || p.address || ''}"`,
        `"${clean.miles || p.miles || ''}"`,
        `"${p.direction || ''}"`,
        `"${clean.proximity || p.proximity || ''}"`
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'map_exhibits_comparables_summary.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Comparison: Check if Sketch areas relate to Sales Grid Gross Living Area
  const salesGridGLA = data?.SALES_GRID?.['Gross Living Area'] || allData?.SALES_GRID?.['Gross Living Area'] || '';

  return (
    <Paper
      id={id}
      elevation={2}
      sx={{
        p: 2.5,
        my: 3,
        borderRadius: 2.5,
        border: '1px solid',
        borderColor: 'divider',
        backgroundColor: 'background.paper'
      }}
    >
      {/* Section Header */}
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1.5} sx={{ mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 44,
              height: 44,
              borderRadius: 2,
              backgroundColor: '#0284c7',
              color: '#ffffff',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)'
            }}
          >
            <LayersIcon />
          </Box>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2, color: '#0f172a' }}>
              Map & Building Sketch Exhibit Analysis
            </Typography>
            <Typography variant="caption" sx={{ color: '#64748b' }}>
              Computer Vision Pin Extraction & Sketch Dimension Engine
            </Typography>
          </Box>
        </Box>

        {/* Verification banner in highlighted header area */}
        <Box
          sx={{
            flex: '1 1 auto',
            mx: { xs: 0, md: 1.5 },
            px: 2,
            py: 0.85,
            borderRadius: 2,
            border: '1px solid #bfdbfe',
            background: 'linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            flexWrap: { xs: 'wrap', sm: 'nowrap' },
            boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            maxWidth: { xl: '680px' },
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
            <Box
              sx={{
                p: 0.6,
                borderRadius: 1.5,
                bgcolor: '#dbeafe',
                color: '#1d4ed8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <PhotoLibraryIcon sx={{ fontSize: '1.25rem' }} />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                variant="subtitle2"
                sx={{
                  fontWeight: 700,
                  color: '#1e3a8a',
                  fontSize: '0.82rem',
                  lineHeight: 1.25
                }}
              >
                To verify images/ photo, blank pages, duplicate photo, etc click below button
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: '#64748b', fontSize: '0.71rem', display: 'block', lineHeight: 1.15, mt: 0.25 }}
              >
                Launch image &amp; photo audit review tools to inspect exhibits, duplicate images, and blank pages.
              </Typography>
            </Box>
          </Box>

          <Button
            size="small"
            variant="contained"
            color="primary"
            onClick={handleVerifyImages}
            startIcon={<PhotoLibraryIcon sx={{ fontSize: '1rem' }} />}
            endIcon={<OpenInNewIcon sx={{ fontSize: '0.95rem' }} />}
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.78rem',
              py: 0.6,
              px: 1.75,
              borderRadius: 1.5,
              whiteSpace: 'nowrap',
              flexShrink: 0,
              bgcolor: '#2563eb',
              boxShadow: '0 2px 4px rgba(37, 99, 235, 0.2)',
              '&:hover': { bgcolor: '#1d4ed8' }
            }}
          >
            Verify the images/ photos
          </Button>
        </Box>

        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
          <Button
            size="small"
            variant="contained"
            color="primary"
            startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon />}
            onClick={handleScanExhibits}
            disabled={loading}
            sx={{ fontWeight: 600, textTransform: 'none' }}
          >
            {loading ? 'Scanning Exhibits...' : 'Scan / Refresh Exhibits'}
          </Button>

          {scanResult?.all_pins?.length > 0 && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<DownloadIcon />}
              onClick={handleDownloadCSV}
              sx={{ fontWeight: 600, textTransform: 'none' }}
            >
              Export CSV
            </Button>
          )}
        </Stack>
      </Stack>

      {errorMessage && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {errorMessage}
        </Alert>
      )}

      {/* Progressive Extraction Stepper Banner */}
      {loading && (
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            mb: 2.5,
            borderRadius: 2,
            bgcolor: '#f0f9ff',
            borderColor: '#bae6fd'
          }}
        >
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <CircularProgress size={16} sx={{ color: '#0284c7' }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0369a1' }}>
                {extractProgressText || 'Extracting Exhibits Progressively...'}
              </Typography>
            </Box>
            <Typography variant="caption" sx={{ fontWeight: 600, color: '#0284c7' }}>
              Step {completedStages.size + (extractingStage ? 1 : 0)} of 4
            </Typography>
          </Stack>

          <LinearProgress
            variant="determinate"
            value={(completedStages.size / 4) * 100}
            sx={{
              height: 6,
              borderRadius: 3,
              mb: 1.5,
              bgcolor: '#e0f2fe',
              '& .MuiLinearProgress-bar': { bgcolor: '#0284c7', borderRadius: 3 }
            }}
          />

          <Grid container spacing={1}>
            {EXHIBIT_STAGES.map((stg, sIdx) => {
              const isDone = completedStages.has(stg.key);
              const isCurrent = extractingStage === stg.key;
              return (
                <Grid size={{ xs: 6, sm: 3 }} key={stg.key}>
                  <Box
                    onClick={() => setActiveTab(stg.tabIndex)}
                    sx={{
                      p: 1,
                      borderRadius: 1.5,
                      border: '1px solid',
                      borderColor: isCurrent ? '#0284c7' : (isDone ? '#86efac' : '#e2e8f0'),
                      bgcolor: isCurrent ? '#e0f2fe' : (isDone ? '#f0fdf4' : '#ffffff'),
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1,
                      transition: 'all 0.2s ease-in-out',
                      '&:hover': {
                        boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
                      }
                    }}
                  >
                    {isCurrent ? (
                      <CircularProgress size={16} sx={{ color: '#0284c7', flexShrink: 0 }} />
                    ) : isDone ? (
                      <CheckCircleIcon sx={{ fontSize: 18, color: '#16a34a', flexShrink: 0 }} />
                    ) : (
                      <Box
                        sx={{
                          width: 18,
                          height: 18,
                          borderRadius: '50%',
                          border: '2px solid #cbd5e1',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          color: '#94a3b8',
                          flexShrink: 0
                        }}
                      >
                        {sIdx + 1}
                      </Box>
                    )}
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        variant="caption"
                        noWrap
                        sx={{
                          display: 'block',
                          fontWeight: isCurrent || isDone ? 700 : 500,
                          color: isCurrent ? '#0369a1' : (isDone ? '#166534' : '#64748b'),
                          fontSize: '0.73rem',
                          lineHeight: 1.2
                        }}
                      >
                        {stg.shortLabel}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{
                          fontSize: '0.65rem',
                          color: isCurrent ? '#0284c7' : (isDone ? '#15803d' : '#94a3b8')
                        }}
                      >
                        {isCurrent ? 'Extracting...' : (isDone ? 'Extracted ✓' : 'Queued')}
                      </Typography>
                    </Box>
                  </Box>
                </Grid>
              );
            })}
          </Grid>
        </Paper>
      )}

      {/* Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2.5 }}>
        <Tabs
          value={activeTab}
          onChange={(e, val) => setActiveTab(val)}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab
            icon={<MapIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label={
              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                <span>Location Map & Comps ({totalLocationCompsCount} Comps)</span>
                {extractingStage === 'location_map' && <CircularProgress size={12} sx={{ color: '#0284c7' }} />}
              </Box>
            }
            sx={{ fontWeight: 600, textTransform: 'none' }}
          />
          <Tab
            icon={<SatelliteIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label={
              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                <span>Aerial Map ({aerialMaps.length})</span>
                {extractingStage === 'aerial_map' && <CircularProgress size={12} sx={{ color: '#0284c7' }} />}
              </Box>
            }
            sx={{ fontWeight: 600, textTransform: 'none' }}
          />
          <Tab
            icon={<ArchitectureIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label={
              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                <span>Building Sketch & Floor Plan ({sketches.length})</span>
                {extractingStage === 'building_sketch' && <CircularProgress size={12} sx={{ color: '#0284c7' }} />}
              </Box>
            }
            sx={{ fontWeight: 600, textTransform: 'none' }}
          />
          <Tab
            icon={<HomeIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label={
              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                <span>Rentals & Other Maps ({rentalMaps.length})</span>
                {extractingStage === 'rental_map' && <CircularProgress size={12} sx={{ color: '#0284c7' }} />}
              </Box>
            }
            sx={{ fontWeight: 600, textTransform: 'none' }}
          />
        </Tabs>
      </Box>

      {/* TAB 0: LOCATION MAP & SALES COMPARABLES */}
      {activeTab === 0 && (
        <Stack spacing={2.5}>
          {locationMaps.length > 0 ? (() => {
            const mapItem = locationMaps[activeLocMapIdx] || locationMaps[0];
            let rawSourceList = (mapItem.comparables_only && mapItem.comparables_only.length > 0)
              ? mapItem.comparables_only
              : (mapItem.comparables || []).filter(c => c.item_type !== 'Rental');

            if (!rawSourceList || rawSourceList.length === 0) {
              const sGrid = data?.SALES_GRID || allData?.SALES_GRID || data?.['Sales Grid'] || allData?.['Sales Grid'] || data?.clean_data?.['Sales Grid'] || allData?.clean_data?.['Sales Grid'] || {};
              const compKeys = Object.keys(sGrid).filter(k => k !== 'Subject' && typeof sGrid[k] === 'object' && /comp|comparable/i.test(k));
              rawSourceList = compKeys.map(ck => {
                const mNum = ck.match(/(\d+)/);
                const cnum = mNum ? parseInt(mNum[1], 10) : 1;
                const cd = sGrid[ck] || {};
                const cAddr = cleanAddressArtifacts(cd['Property Address'] || cd['Address'] || cd['Comparable Property Address'] || '');
                return {
                  item_type: 'Comparable',
                  label: `Comparable #${cnum}`,
                  comp_num: cnum,
                  address: cAddr,
                  street: cd['Street Address'] || cAddr.split(',')[0],
                  city: cd['City'] || '',
                  state: cd['State'] || '',
                  zipcode: cd['Zip Code'] || '',
                  proximity: cd['Proximity to Subject'] || cd['Proximity'] || '',
                  price: cd['Sale Price'] || '',
                  map_type: mapItem.map_type || 'Location Map',
                  page_number: mapItem.page_number || 1,
                  grid_data: cd,
                  is_synthesized: true,
                  isSynthesized: true,
                  status: 'Grid Reference Only (Not detected on map)'
                };
              });
            }

            const {
              sortedRows,
              compsCount,
              mapDetectedCompsCount,
              listingsCount,
              finalRentals
            } = buildProcessedExhibitsRows(rawSourceList, mapItem, scanResult, data, allData, false);

            const parts = [];
            if (compsCount > 0) parts.push(`${compsCount} Sales Comparables`);
            if (listingsCount > 0) parts.push(`${listingsCount} Listings`);
            const chipText = parts.length > 0 ? `${parts.join(', ')} Detected` : 'No Sales Callouts Detected';

            const salesGridSummary = getTotalSalesGridComps(data, allData, scanResult);
            const totalSalesGridComps = salesGridSummary.count;
            const mapPinCountForCompare = mapDetectedCompsCount;
            const isCountMatch = totalSalesGridComps > 0 && mapPinCountForCompare > 0 && totalSalesGridComps === mapPinCountForCompare;

            return (
              <Box key={mapItem.page_number || activeLocMapIdx}>
                {locationMaps.length > 1 && (
                  <Paper variant="outlined" sx={{ p: 1.25, mb: 2, bgcolor: '#f8fafc', borderRadius: 2 }}>
                    <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap">
                      <Typography variant="body2" sx={{ fontWeight: 700, color: '#334155' }}>
                        Location Map Exhibit:
                      </Typography>
                      {locationMaps.map((m, idx) => {
                        const isPrimary = idx === primaryLocationMapIndex;
                        const isSelected = idx === activeLocMapIdx;
                        const cCount = (m.comparables_only || m.comparables || []).filter(c => c.item_type !== 'Subject').length;
                        return (
                          <Chip
                            key={idx}
                            label={`Page ${m.page_number} (${cCount} Comps)${isPrimary ? ' • Primary Map' : ''}`}
                            onClick={() => setSelectedLocMapIdx(idx)}
                            color={isSelected ? "primary" : "default"}
                            variant={isSelected ? "filled" : "outlined"}
                            sx={{ fontWeight: isSelected ? 700 : 500, cursor: 'pointer' }}
                          />
                        );
                      })}
                    </Stack>
                  </Paper>
                )}

                <Grid container spacing={2.5}>
                  {/* Left: Comparables & Subject Data Table */}
                  <Grid size={{ xs: 12, lg: 8 }}>
                    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5, flexWrap: 'wrap', gap: 1 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#1e293b' }}>
                          {mapItem.map_type} (Page {mapItem.page_number})
                        </Typography>

                        {/* UI Validation: Total Number of Sales Grid Comparables */}
                        <Tooltip
                          title={
                            totalSalesGridComps === 0
                              ? 'UI Validation: No Sales Grid Comparables found in appraisal report data.'
                              : isCountMatch
                              ? `UI Validation Verified: Total ${totalSalesGridComps} Sales Grid Comparables match the ${mapPinCountForCompare} comparables detected on this Location Map.`
                              : `UI Validation Discrepancy: ${totalSalesGridComps} comparables in Sales Comparison Grid vs ${mapPinCountForCompare} detected on this Location Map.`
                          }
                          arrow
                        >
                          <Chip
                            icon={
                              isCountMatch ? (
                                <CheckCircleIcon sx={{ fontSize: '15px !important', color: '#16a34a !important' }} />
                              ) : (
                                <WarningAmberIcon sx={{ fontSize: '15px !important', color: '#d97706 !important' }} />
                              )
                            }
                            label={
                              totalSalesGridComps === 0
                                ? '0 Sales Grid Comparables'
                                : isCountMatch
                                ? `${totalSalesGridComps} Sales Grid Comparables`
                                : `${totalSalesGridComps} Sales Grid Comparables (${totalSalesGridComps} Grid vs ${mapPinCountForCompare} Map)`
                            }
                            size="small"
                            variant="outlined"
                            sx={{
                              fontWeight: 700,
                              fontSize: '0.78rem',
                              bgcolor: isCountMatch ? '#f0fdf4' : '#fffbeb',
                              color: isCountMatch ? '#166534' : '#92400e',
                              borderColor: isCountMatch ? '#bbf7d0' : '#fde68a',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                              '& .MuiChip-icon': {
                                ml: 0.75
                              }
                            }}
                          />
                        </Tooltip>

                        <Chip
                          label={chipText}
                          size="small"
                          color="primary"
                          variant="outlined"
                          sx={{ fontWeight: 600 }}
                        />
                      </Stack>

                    <TableContainer>
                      <Table size="small">
                        <TableHead sx={{ bgcolor: '#f8fafc' }}>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 700, width: '10%' }}>Item</TableCell>
                            <TableCell sx={{ fontWeight: 700, width: '22%', color: '#047857' }}>Sales Grid Address</TableCell>
                            <TableCell sx={{ fontWeight: 700, width: '22%', color: '#0369a1' }}>Location Map Pin</TableCell>
                            <TableCell sx={{ fontWeight: 700, width: '24%', color: '#4338ca' }}>Photo Addendum Data</TableCell>
                            <TableCell sx={{ fontWeight: 700, width: '11%' }}>Miles / Prox</TableCell>
                            <TableCell sx={{ fontWeight: 700, width: '11%' }}>Match Status</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {/* Subject Property Row */}
                          {mapItem.subject && (() => {
                            const subInfo = cleanPinAddress(mapItem.subject);
                            const subGrid = getSubjectGridData(data, allData);
                            const subPhoto = getSubjectPhotoData(allData, data);
                            const subGridStreet = subGrid.fullAddress || subGrid.street || '';
                            const subMapStreet = (subInfo.street && subInfo.street !== '(Address pin)') ? subInfo.street : (subInfo.fullAddress || '');
                            const subPhotoStreet = subPhoto?.address || '';

                            const gridMatchesMap = subGridStreet && subMapStreet ? compareAddresses(subGridStreet, subMapStreet).status === 'match' : false;
                            const gridMatchesPhoto = subGridStreet && subPhotoStreet ? compareAddresses(subGridStreet, subPhotoStreet).status === 'match' : false;
                            const mapMatchesPhoto = subMapStreet && subPhotoStreet ? compareAddresses(subMapStreet, subPhotoStreet).status === 'match' : false;
                            const isThreeWayMatch = gridMatchesMap && (subPhotoStreet ? (gridMatchesPhoto || mapMatchesPhoto) : true);
                            const subSubjectAddress = subPhoto?.address || subGrid.street || subGrid.fullAddress || subInfo.street || subInfo.fullAddress || 'Subject Property';

                            return (
                              <TableRow sx={{ bgcolor: '#fef2f2' }}>
                                <TableCell sx={{ verticalAlign: 'middle' }}>
                                  <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.25, borderRadius: 1, bgcolor: '#fee2e2', color: '#991b1b', fontWeight: 700, fontSize: '0.75rem' }}>
                                    🔴 Subject
                                  </Box>
                                </TableCell>
                                <TableCell>
                                  <Typography variant="body2" sx={{ fontWeight: 700, color: '#0f172a' }}>
                                    {subGrid.fullAddress || subGrid.street || '—'}
                                  </Typography>
                                  <Typography variant="caption" sx={{ color: '#047857', fontWeight: 600 }}>
                                    Form Subject / Sales Grid
                                  </Typography>
                                </TableCell>
                                <TableCell>
                                  {subInfo.isSynthesized || !subMapStreet ? (
                                    <Typography variant="body2" sx={{ color: '#94a3b8', fontStyle: 'italic' }}>
                                      Not detected on map
                                    </Typography>
                                  ) : (
                                    <>
                                      <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b' }}>
                                        {subInfo.street}
                                      </Typography>
                                      <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                                        {subInfo.city ? `${subInfo.city}, ${subInfo.state} ${subInfo.zipcode}` : '—'}
                                      </Typography>
                                    </>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {subPhoto ? (
                                    <Stack direction="row" spacing={1} alignItems="center">
                                      <Box
                                        onClick={() => {
                                          setPreviewImage(subPhoto.base64_preview);
                                          setRotation(0);
                                        }}
                                        sx={{
                                          width: 44,
                                          height: 34,
                                          borderRadius: 1,
                                          overflow: 'hidden',
                                          bgcolor: '#0f172a',
                                          cursor: 'pointer',
                                          flexShrink: 0,
                                          boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                                          transition: 'transform 0.15s',
                                          '&:hover': { transform: 'scale(1.08)' }
                                        }}
                                      >
                                        <img
                                          src={subPhoto.base64_preview}
                                          alt={subSubjectAddress}
                                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                        />
                                      </Box>
                                      <Box>
                                        <Typography
                                          variant="body2"
                                          onClick={() => {
                                            setPreviewImage(subPhoto.base64_preview);
                                            setRotation(0);
                                          }}
                                          sx={{ fontWeight: 700, color: '#0f172a', cursor: 'pointer', '&:hover': { color: '#0284c7' } }}
                                        >
                                          {subSubjectAddress}
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: '#0369a1', fontWeight: 600, display: 'block' }}>
                                          {subPhoto.caption ? `${subPhoto.caption} • ` : 'Subject Front • '}Page {subPhoto.page} Exhibit Photo
                                        </Typography>
                                        {subGrid.city && !subSubjectAddress.toLowerCase().includes(subGrid.city.toLowerCase()) && (
                                          <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                                            {subGrid.city}, {subGrid.state} {subGrid.zipcode}
                                          </Typography>
                                        )}
                                      </Box>
                                    </Stack>
                                  ) : (
                                    <Box>
                                      <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b' }}>
                                        {subSubjectAddress}
                                      </Typography>
                                      <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block' }}>
                                        Form Subject (No Photo Attached)
                                      </Typography>
                                    </Box>
                                  )}
                                </TableCell>
                                <TableCell>
                                  <Chip
                                    label={`${subInfo.miles} mi (Base)`}
                                    size="small"
                                    sx={{ bgcolor: '#fee2e2', color: '#991b1b', fontWeight: 700, border: '1px solid #fecaca' }}
                                  />
                                </TableCell>
                                <TableCell>
                                  {isThreeWayMatch ? (
                                    <Chip
                                      label="3-Way Match"
                                      size="small"
                                      icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#16a34a !important' }} />}
                                      sx={{ bgcolor: '#dcfce7', color: '#15803d', fontWeight: 700, border: '1px solid #bbf7d0', fontSize: '0.72rem' }}
                                    />
                                  ) : gridMatchesMap ? (
                                    <Chip
                                      label="Grid ↔ Map"
                                      size="small"
                                      icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#16a34a !important' }} />}
                                      sx={{ bgcolor: '#dcfce7', color: '#15803d', fontWeight: 700, border: '1px solid #bbf7d0', fontSize: '0.72rem' }}
                                    />
                                  ) : gridMatchesPhoto ? (
                                    <Chip
                                      label="Grid ↔ Photo"
                                      size="small"
                                      icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#4338ca !important' }} />}
                                      sx={{ bgcolor: '#e0e7ff', color: '#3730a3', fontWeight: 700, border: '1px solid #c7d2fe', fontSize: '0.72rem' }}
                                    />
                                  ) : mapMatchesPhoto ? (
                                    <Chip
                                      label="Map ↔ Photo"
                                      size="small"
                                      icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#0284c7 !important' }} />}
                                      sx={{ bgcolor: '#e0f2fe', color: '#0369a1', fontWeight: 700, border: '1px solid #bae6fd', fontSize: '0.72rem' }}
                                    />
                                  ) : (
                                    <Chip
                                      label={subGridStreet && subMapStreet ? compareAddresses(subGridStreet, subMapStreet).label : 'Mismatch'}
                                      size="small"
                                      sx={{ bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700, border: '1px solid #fecaca', fontSize: '0.72rem' }}
                                    />
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })()}

                          {/* Comparables & Rentals Rows Sorted in Strict Ascending Order (1..N) */}
                          {sortedRows.map((rowItem, rIdx) => {
                            const { pinInfo, photoComp, gridComp, isRental, displayStreet, badgeLabel } = rowItem;
                              const isListing = pinInfo?.item_type === 'Listing' || /listing/i.test(pinInfo?.label || '');
                              const compInfo = pinInfo || {};
                              const safeGridComp = gridComp || {
                                gridCompNum: null,
                                gridCompLabel: '—',
                                address: '—',
                                proximity: '—',
                                sale_price: '—',
                                gla: '—',
                                bed_bath: '—',
                                site: '—',
                                quality_age: '—',
                                isRental: Boolean(isRental),
                                matchStatus: 'missing',
                                matchLabel: 'Not in Grid'
                              };

                              const mapStreet = (compInfo.street && compInfo.street !== '(Address pin)') ? compInfo.street : (compInfo.address !== '(Address pin)' ? compInfo.address : '');
                              const photoStreet = photoComp?.address || '';
                              const gridStreet = safeGridComp.address || '';

                              const mapMatchesPhoto = photoStreet ? compareAddresses(mapStreet, photoStreet).status === 'match' : false;
                              const mapMatchesGrid = safeGridComp.matchStatus === 'match';
                              const photoMatchesGrid = (photoStreet && gridStreet && gridStreet !== '—') ? compareAddresses(photoStreet, gridStreet).status === 'match' : false;

                              return (
                                <TableRow key={rIdx} hover>
                                  <TableCell sx={{ verticalAlign: 'middle' }}>
                                    <Box sx={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 0.5,
                                      px: 1,
                                      py: 0.25,
                                      borderRadius: 1,
                                      bgcolor: isListing ? '#ccfbf1' : (isRental ? '#f0fdf4' : '#e0f2fe'),
                                      color: isListing ? '#0f766e' : (isRental ? '#166534' : '#0369a1'),
                                      border: isListing ? '1px solid #99f6e4' : (isRental ? '1px solid #bbf7d0' : '1px solid #bae6fd'),
                                      fontWeight: 700,
                                      fontSize: '0.75rem'
                                    }}>
                                      {isListing ? '📋' : (isRental ? '🟢' : '🔵')} {badgeLabel}
                                    </Box>
                                  </TableCell>
                                  <TableCell>
                                    <Typography variant="body2" sx={{ fontWeight: 700, color: safeGridComp.address !== '—' ? '#0f172a' : '#94a3b8' }}>
                                      {safeGridComp.address}
                                    </Typography>
                                    {safeGridComp.gridCompLabel !== '—' && (
                                      <Typography variant="caption" sx={{ color: isRental ? '#166534' : '#047857', fontWeight: 600 }}>
                                        {isRental ? `Rental Schedule ${safeGridComp.gridCompLabel}` : `Sales Grid ${safeGridComp.gridCompLabel}`} {safeGridComp.sale_price && safeGridComp.sale_price !== '—' ? `• ${String(safeGridComp.sale_price).trim().startsWith('$') ? safeGridComp.sale_price : `$${safeGridComp.sale_price}`}` : ''}
                                      </Typography>
                                    )}
                                  </TableCell>
                                  {renderMapPinCell(compInfo, displayStreet, gridComp)}
                                  <TableCell>
                                    {photoComp ? (
                                      <Stack direction="row" spacing={1} alignItems="center">
                                        {(photoComp.thumbnail || photoComp.base64_preview) && (
                                          <Tooltip title="Click to view photo & detailed cross-reference" arrow>
                                            <Box
                                              onClick={() => setSelectedCompPhotoModal({ compInfo, photoComp, gridComp })}
                                              sx={{
                                                width: 44,
                                                height: 34,
                                                borderRadius: 1,
                                                overflow: 'hidden',
                                                bgcolor: '#0f172a',
                                                cursor: 'pointer',
                                                flexShrink: 0,
                                                boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                                                transition: 'transform 0.15s',
                                                '&:hover': { transform: 'scale(1.08)' }
                                              }}
                                            >
                                              <img
                                                src={photoComp.thumbnail || photoComp.base64_preview}
                                                alt={photoComp.title || 'Comp Photo'}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                              />
                                            </Box>
                                          </Tooltip>
                                        )}
                                        <Box>
                                          <Typography
                                            variant="body2"
                                            onClick={() => setSelectedCompPhotoModal({ compInfo, photoComp, gridComp })}
                                            sx={{ fontWeight: 700, color: '#0f172a', cursor: 'pointer', '&:hover': { color: '#0284c7' } }}
                                          >
                                            {photoComp.address || photoComp.title}
                                          </Typography>
                                          <Typography variant="caption" sx={{ color: '#4338ca', fontWeight: 600, display: 'block' }}>
                                            Page {photoComp.page} {photoComp.sale_price ? `• ${String(photoComp.sale_price).trim().startsWith('$') ? photoComp.sale_price : `$${photoComp.sale_price}`}` : ''} {photoComp.gla ? `• ${photoComp.gla} sf` : ''} {photoComp.bedrooms ? `• ${photoComp.bedrooms}B/${photoComp.bathrooms || '1'}Ba` : ''}
                                          </Typography>
                                          {photoComp.proximity && (
                                            <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                                              Prox: <strong>{photoComp.proximity}</strong>
                                            </Typography>
                                          )}
                                        </Box>
                                      </Stack>
                                    ) : (
                                      <span style={{ color: '#94a3b8' }}>—</span>
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    {safeGridComp.proximity && safeGridComp.proximity !== '—' && (
                                      <Typography variant="caption" sx={{ color: '#047857', display: 'block', mb: 0.25, fontWeight: 600 }}>
                                        Grid: {safeGridComp.proximity}
                                      </Typography>
                                    )}
                                    {compInfo.proximity ? (
                                      <Chip
                                        label={`Map: ${compInfo.proximity}`}
                                        size="small"
                                        sx={{ fontWeight: 700, bgcolor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '0.72rem' }}
                                      />
                                    ) : (
                                      <span style={{ color: '#94a3b8' }}>—</span>
                                    )}
                                    {photoComp?.proximity && (
                                      <Typography variant="caption" sx={{ color: '#4338ca', display: 'block', mt: 0.25, fontWeight: 600 }}>
                                        Photo: {photoComp.proximity}
                                      </Typography>
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    {renderCompMatchChip(compInfo, safeGridComp, mapMatchesGrid, photoMatchesGrid, mapMatchesPhoto)}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                        </TableBody>
                      </Table>
                    </TableContainer>

                    {/* Rental Comparables detected on this Map or present in Rental Grid */}
                    {(() => {
                      const rentalGridCompsList = collectAllGridComparables(data, allData, scanResult, true);
                      const mapRealRentals = (mapItem.rentals || []).filter(r => !r?.is_synthesized && !r?.isSynthesized);
                      const reclassifiedRentals = (finalRentals || [])
                        .filter(r => !r?.pinInfo?.isSynthesized)
                        .map(r => r.raw_pin || r.pinInfo || r);
                      const hasAnyRentalPins = mapRealRentals.length > 0 || reclassifiedRentals.length > 0 || (mapItem.rentals && mapItem.rentals.length > 0);
                      const shouldShowRentals = Boolean(
                        hasAnyRentalPins ||
                        (finalRentals && finalRentals.length > 0) ||
                        (rentalMaps.length === 0 && rentalGridCompsList.length > 0)
                      );
                      if (!shouldShowRentals) return null;

                      const rentalSourceList = (mapItem.rentals && mapItem.rentals.length > 0)
                        ? [...mapItem.rentals, ...reclassifiedRentals]
                        : (reclassifiedRentals.length > 0
                          ? reclassifiedRentals
                          : (finalRentals || []).map(r => r.raw_pin || r.pinInfo || r));

                      const { sortedRows: rentalRows, rentalsCount } = buildProcessedExhibitsRows(
                        rentalSourceList,
                        mapItem,
                        scanResult,
                        data,
                        allData,
                        true
                      );
                      if (rentalRows.length === 0) return null;

                      const rentalMergedData = { ...allData, ...data, MAP_EXHIBITS_ANALYSIS: scanResult };
                      const rawBlankGridSlots = getBlankRentalComparableSlots(rentalMergedData);
                      const blankRentalPhotoSlots = getBlankRentalPhotoSlots(rentalMergedData);
                      const blankPhotoCompSet = new Set(
                        blankRentalPhotoSlots.map((bp) => bp.compNum).filter((n) => n !== null && n !== undefined)
                      );
                      const rowRentalNums = new Set(
                        rentalRows.map((r) => r.num).filter((n) => n !== null && n !== undefined)
                      );
                      const maxRowNum = rowRentalNums.size > 0 ? Math.max(...rowRentalNums) : 0;
                      // Only display/flag a blank Rental slot if it is between real populated Rental rows (< maxRowNum)
                      // OR has an explicit No Photo / Blank Slot entry in Photo Addendum (e.g. Rental 6).
                      const blankRentalGridSlots = rawBlankGridSlots.filter(
                        (n) => !rowRentalNums.has(n) && (n < maxRowNum || blankPhotoCompSet.has(n))
                      );
                      const gapNumSet = new Set(blankRentalGridSlots);
                      blankRentalPhotoSlots.forEach((bp) => {
                        if (bp.compNum) gapNumSet.add(bp.compNum);
                      });
                      for (let i = 1; i < maxRowNum; i++) {
                        if (!rowRentalNums.has(i)) gapNumSet.add(i);
                      }
                      const extraBlankNums = Array.from(gapNumSet)
                        .filter((n) => !rowRentalNums.has(n) && !(rentalsCount < 3 && n <= 3) && (n < maxRowNum || blankPhotoCompSet.has(n)))
                        .sort((a, b) => a - b);
                      const hasBlankRentalIssue = blankRentalGridSlots.length > 0 || blankRentalPhotoSlots.length > 0 || extraBlankNums.length > 0;

                      return (
                        <Box sx={{ mt: 3, pt: 2, borderTop: '2px dashed #cbd5e1' }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: rentalsCount < 3 ? '#b91c1c' : '#166534', display: 'flex', alignItems: 'center', gap: 1 }}>
                              <span>{rentalsCount < 3 ? '🔴' : '🟢'}</span> Rental Comparables on this Map ({rentalsCount})
                            </Typography>
                            <Chip
                              label={rentalsCount < 3 ? `${rentalsCount} Rentals Cross-Referenced (Minimum 3 Required)` : `${rentalsCount} Rentals Cross-Referenced`}
                              size="small"
                              color={rentalsCount < 3 ? "error" : "success"}
                              variant="outlined"
                              sx={{
                                fontWeight: 600,
                                color: rentalsCount < 3 ? '#dc2626' : '#16a34a',
                                borderColor: rentalsCount < 3 ? '#fca5a5' : '#bbf7d0',
                                bgcolor: rentalsCount < 3 ? '#fef2f2' : '#f0fdf4'
                              }}
                            />
                          </Stack>

                          {rentalsCount < 3 && (
                            <Alert
                              severity="error"
                              sx={{
                                mb: 1.5,
                                py: 0.5,
                                fontSize: '0.82rem',
                                fontWeight: 600,
                                border: '1px solid #fecaca',
                                backgroundColor: '#fef2f2',
                                color: '#991b1b',
                                '& .MuiAlert-icon': { color: '#dc2626' }
                              }}
                            >
                              Minimum 3 rental comparables are required in the report. Found only {rentalsCount}. Please verify in report.
                            </Alert>
                          )}

                          {hasBlankRentalIssue && (
                            <Alert
                              severity="error"
                              sx={{
                                mb: 1.5,
                                py: 0.5,
                                fontSize: '0.82rem',
                                fontWeight: 600,
                                border: '1px solid #fecaca',
                                backgroundColor: '#fef2f2',
                                color: '#991b1b',
                                '& .MuiAlert-icon': { color: '#dc2626' }
                              }}
                            >
                              {blankRentalGridSlots.length > 0 && (
                                <span>
                                  Blank / missing column(s) in Comparable Rent Schedule: {blankRentalGridSlots.map((n) => `Rental #${n}`).join(', ')}.{' '}
                                </span>
                              )}
                              {blankRentalPhotoSlots.length > 0 && (
                                <span>
                                  Blank / missing photo slot(s) in Photo Addendum: {blankRentalPhotoSlots.map((bp) => `${bp.title}${bp.page ? ` (Page ${bp.page})` : ''}`).join(', ')}.
                                </span>
                              )}
                              {blankRentalGridSlots.length === 0 && blankRentalPhotoSlots.length === 0 && extraBlankNums.length > 0 && (
                                <span>
                                  Skipped / missing Rental slot(s): {extraBlankNums.map((n) => `Rental #${n}`).join(', ')}.
                                </span>
                              )}
                            </Alert>
                          )}

                          <TableContainer>
                            <Table size="small">
                              <TableHead sx={{ bgcolor: '#f0fdf4' }}>
                                <TableRow>
                                  <TableCell sx={{ fontWeight: 700, width: '10%' }}>Item</TableCell>
                                  <TableCell sx={{ fontWeight: 700, width: '22%', color: '#047857' }}>Rental Schedule / Grid</TableCell>
                                  <TableCell sx={{ fontWeight: 700, width: '22%', color: '#0369a1' }}>Map Pin Address</TableCell>
                                  <TableCell sx={{ fontWeight: 700, width: '24%', color: '#4338ca' }}>Photo Addendum Data</TableCell>
                                  <TableCell sx={{ fontWeight: 700, width: '11%' }}>Miles / Prox</TableCell>
                                  <TableCell sx={{ fontWeight: 700, width: '11%' }}>Match Status</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {rentalRows.map((rowItem, rIdx) => {
                                  const { pinInfo, photoComp, gridComp, displayStreet, badgeLabel } = rowItem;
                                  const compInfo = pinInfo || {};
                                  const safeGridComp = gridComp || {
                                    gridCompNum: null,
                                    gridCompLabel: '—',
                                    address: '—',
                                    proximity: '—',
                                    sale_price: '—',
                                    gla: '—',
                                    bed_bath: '—',
                                    site: '—',
                                    quality_age: '—',
                                    isRental: true,
                                    matchStatus: 'missing',
                                    matchLabel: 'Not in Grid'
                                  };

                                  const mapStreet = (compInfo.street && compInfo.street !== '(Address pin)') ? compInfo.street : (compInfo.address !== '(Address pin)' ? compInfo.address : '');
                                  const photoStreet = photoComp?.address || '';
                                  const gridStreet = safeGridComp.address || '';

                                  const mapMatchesPhoto = photoStreet ? compareAddresses(mapStreet, photoStreet).status === 'match' : false;
                                  const mapMatchesGrid = safeGridComp.matchStatus === 'match';
                                  const photoMatchesGrid = (photoStreet && gridStreet && gridStreet !== '—') ? compareAddresses(photoStreet, gridStreet).status === 'match' : false;

                                  return (
                                    <TableRow key={rIdx} hover>
                                      <TableCell sx={{ verticalAlign: 'middle' }}>
                                        <Box sx={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 0.5,
                                          px: 1,
                                          py: 0.25,
                                          borderRadius: 1,
                                          bgcolor: '#f0fdf4',
                                          color: '#166534',
                                          border: '1px solid #bbf7d0',
                                          fontWeight: 700,
                                          fontSize: '0.75rem'
                                        }}>
                                          🟢 {badgeLabel}
                                        </Box>
                                      </TableCell>
                                      <TableCell>
                                        <Typography variant="body2" sx={{ fontWeight: 700, color: safeGridComp.address !== '—' ? '#0f172a' : '#94a3b8' }}>
                                          {safeGridComp.address}
                                        </Typography>
                                        {safeGridComp.gridCompLabel !== '—' && (
                                          <Typography variant="caption" sx={{ color: '#047857', fontWeight: 600 }}>
                                            Rental Grid {safeGridComp.gridCompLabel} {safeGridComp.sale_price && safeGridComp.sale_price !== '—' ? `• ${String(safeGridComp.sale_price).trim().startsWith('$') ? safeGridComp.sale_price : `$${safeGridComp.sale_price}`}` : ''}
                                          </Typography>
                                        )}
                                      </TableCell>
                                      {renderMapPinCell(compInfo, displayStreet, gridComp)}
                                      <TableCell>
                                        {photoComp ? (
                                          <Stack direction="row" spacing={1} alignItems="center">
                                            {(photoComp.thumbnail || photoComp.base64_preview) && (
                                              <Tooltip title="Click to view photo & detailed cross-reference" arrow>
                                                <Box
                                                  onClick={() => setSelectedCompPhotoModal({ compInfo, photoComp, gridComp })}
                                                  sx={{
                                                    width: 44,
                                                    height: 34,
                                                    borderRadius: 1,
                                                    overflow: 'hidden',
                                                    bgcolor: '#0f172a',
                                                    cursor: 'pointer',
                                                    flexShrink: 0,
                                                    boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                                                    transition: 'transform 0.15s',
                                                    '&:hover': { transform: 'scale(1.08)' }
                                                  }}
                                                >
                                                  <img
                                                    src={photoComp.thumbnail || photoComp.base64_preview}
                                                    alt={photoComp.title || 'Rental Photo'}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                  />
                                                </Box>
                                              </Tooltip>
                                            )}
                                            <Box>
                                              <Typography
                                                variant="body2"
                                                onClick={() => setSelectedCompPhotoModal({ compInfo, photoComp, gridComp })}
                                                sx={{ fontWeight: 700, color: '#0f172a', cursor: 'pointer', '&:hover': { color: '#0284c7' } }}
                                              >
                                                {photoComp.address || photoComp.title}
                                              </Typography>
                                              <Typography variant="caption" sx={{ color: '#0369a1', fontWeight: 600, display: 'block' }}>
                                                Page {photoComp.page} {photoComp.rent_amount || photoComp.sale_price ? `• $${photoComp.rent_amount || photoComp.sale_price}/mo` : ''} {photoComp.gla ? `• ${photoComp.gla} sf` : ''}
                                              </Typography>
                                              {photoComp.proximity && (
                                                <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                                                  Prox: <strong>{photoComp.proximity}</strong>
                                                </Typography>
                                              )}
                                            </Box>
                                          </Stack>
                                        ) : (
                                          <span style={{ color: '#94a3b8' }}>—</span>
                                        )}
                                      </TableCell>
                                      <TableCell>
                                        {safeGridComp.proximity && safeGridComp.proximity !== '—' && (
                                          <Typography variant="caption" sx={{ color: '#047857', display: 'block', mb: 0.25, fontWeight: 600 }}>
                                            Grid: {safeGridComp.proximity}
                                          </Typography>
                                        )}
                                        {compInfo.proximity ? (
                                          <Chip
                                            label={`Map: ${compInfo.proximity}`}
                                            size="small"
                                            sx={{ fontWeight: 700, bgcolor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '0.72rem' }}
                                          />
                                        ) : (
                                          <span style={{ color: '#94a3b8' }}>—</span>
                                        )}
                                        {photoComp?.proximity && (
                                          <Typography variant="caption" sx={{ color: '#4338ca', display: 'block', mt: 0.25, fontWeight: 600 }}>
                                            Photo: {photoComp.proximity}
                                          </Typography>
                                        )}
                                      </TableCell>
                                      <TableCell>
                                        {renderCompMatchChip(compInfo, safeGridComp, mapMatchesGrid, photoMatchesGrid, mapMatchesPhoto)}
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}

                                {extraBlankNums.map((blankNum) => {
                                  const bp = blankRentalPhotoSlots.find((item) => item.compNum === blankNum);
                                  const isGridBlank = blankRentalGridSlots.includes(blankNum) || !rowRentalNums.has(blankNum);
                                  return (
                                    <TableRow key={`blank-rental-${blankNum}`} sx={{ bgcolor: '#fef2f2' }}>
                                      <TableCell sx={{ verticalAlign: 'middle' }}>
                                        <Box sx={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 0.5,
                                          px: 1,
                                          py: 0.25,
                                          borderRadius: 1,
                                          bgcolor: '#fee2e2',
                                          color: '#b91c1c',
                                          border: '1px solid #fecaca',
                                          fontWeight: 700,
                                          fontSize: '0.75rem'
                                        }}>
                                          🔴 Rental #{blankNum}
                                        </Box>
                                      </TableCell>
                                      <TableCell>
                                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#dc2626', fontStyle: 'italic' }}>
                                          {isGridBlank ? '— Blank / Missing in Rent Schedule —' : '—'}
                                        </Typography>
                                      </TableCell>
                                      <TableCell>
                                        <Typography variant="body2" sx={{ color: '#94a3b8', fontStyle: 'italic' }}>
                                          Not detected on map
                                        </Typography>
                                      </TableCell>
                                      <TableCell>
                                        {bp ? (
                                          <Typography variant="body2" sx={{ fontWeight: 600, color: '#dc2626', fontStyle: 'italic' }}>
                                            {bp.title}: No Photo / Blank Slot{bp.page ? ` (Page ${bp.page})` : ''}
                                          </Typography>
                                        ) : (
                                          <span style={{ color: '#94a3b8' }}>—</span>
                                        )}
                                      </TableCell>
                                      <TableCell>
                                        <span style={{ color: '#94a3b8' }}>—</span>
                                      </TableCell>
                                      <TableCell>
                                        <Chip
                                          label="Blank / Missing"
                                          size="small"
                                          sx={{ bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700, border: '1px solid #fecaca', fontSize: '0.72rem' }}
                                        />
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}

                                {rentalsCount < 3 && Array.from({ length: 3 - rentalsCount }).map((_, idx) => {
                                  const missingNum = rentalsCount + idx + 1;
                                  return (
                                    <TableRow key={`missing-rental-${missingNum}`} sx={{ bgcolor: '#fef2f2' }}>
                                      <TableCell sx={{ verticalAlign: 'middle' }}>
                                        <Box sx={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 0.5,
                                          px: 1,
                                          py: 0.25,
                                          borderRadius: 1,
                                          bgcolor: '#fee2e2',
                                          color: '#b91c1c',
                                          border: '1px solid #fecaca',
                                          fontWeight: 700,
                                          fontSize: '0.75rem'
                                        }}>
                                          🔴 Rental #{missingNum}
                                        </Box>
                                      </TableCell>
                                      <TableCell>
                                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#dc2626', fontStyle: 'italic' }}>
                                          — Missing in Rental Grid —
                                        </Typography>
                                      </TableCell>
                                      <TableCell>
                                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#dc2626', fontStyle: 'italic' }}>
                                          — Missing on Map (Min 3 Required) —
                                        </Typography>
                                      </TableCell>
                                      <TableCell>
                                        <span style={{ color: '#94a3b8' }}>—</span>
                                      </TableCell>
                                      <TableCell>
                                        <span style={{ color: '#94a3b8' }}>—</span>
                                      </TableCell>
                                      <TableCell>
                                        <Chip
                                          label="Comp Missing"
                                          size="small"
                                          sx={{ bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700, border: '1px solid #fecaca', fontSize: '0.72rem' }}
                                        />
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </TableContainer>
                        </Box>
                      );
                    })()}
                  </Paper>
                </Grid>

                {/* Right: Map Preview Image */}
                <Grid size={{ xs: 12, lg: 4 }}>
                  <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
                    <Box sx={{ position: 'relative' }}>
                      {(() => {
                        const rawSrc = mapItem.image_preview || '';
                        const hasRealImg = Boolean(rawSrc && !String(rawSrc).startsWith('data:image/svg+xml'));
                        if (!hasRealImg) {
                          return (
                            <Box sx={{ height: 320, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', bgcolor: '#f8fafc', color: '#64748b', gap: 1 }}>
                              <MapIcon sx={{ fontSize: 40, color: '#94a3b8' }} />
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>Image not present</Typography>
                            </Box>
                          );
                        }
                        return (
                          <>
                            <CardMedia
                              component="img"
                              height="320"
                              image={rawSrc}
                              alt="Location Map Preview"
                              sx={{ objectFit: 'contain', bgcolor: '#0f172a', cursor: 'pointer' }}
                              onClick={() => {
                                setPreviewImage(rawSrc);
                                setRotation(0);
                              }}
                            />
                            <Box sx={{ position: 'absolute', top: 8, right: 8, bgcolor: 'rgba(0,0,0,0.6)', borderRadius: 1, px: 1, py: 0.5, color: '#fff', fontSize: '0.75rem' }}>
                              Click to Zoom
                            </Box>
                          </>
                        );
                      })()}
                    </Box>
                    <CardContent sx={{ py: 1.5 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                        Page {mapItem.page_number} Exhibit Overlay
                      </Typography>
                      <Typography variant="caption" sx={{ color: '#64748b' }}>
                        Segmented 🔴 Red Subject callout and 🔵 Blue Comparable pins
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>
            </Box>
          );
        })() : (
            (loading && extractingStage) ? (
              <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', bgcolor: '#f8fafc', borderRadius: 2 }}>
                <CircularProgress size={32} sx={{ color: '#0284c7', mb: 1.5 }} />
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#0f172a' }}>
                  {extractingStage === 'location_map' ? 'Extracting Location Map & Sales Comparables...' : 'Location Map & Sales Comparables Queued...'}
                </Typography>
                <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>
                  Detecting subject pin, comparable pins, and cross-referencing addresses with the Sales Grid.
                </Typography>
              </Paper>
            ) : (
              <Stack spacing={2}>
                <Alert severity={scanResult?.status === 'success' || scanResult?.maps?.length > 0 ? 'warning' : 'info'}>
                  {scanResult?.status === 'success' || scanResult?.maps?.length > 0 ? (
                    <>
                      <strong>No Location Map Exhibit found in this report</strong>
                      {scanResult?.maps?.length > 0 && (
                        <> (detected exhibits: {scanResult.maps.map(m => `${m.map_type} Page ${m.page_number}`).join(', ')})</>
                      )}
                      . Sales Grid & Rental Grid comparables are not plotted on a Location Map.
                    </>
                  ) : (
                    <>No Location Map pages extracted yet. Click <strong>"Scan / Refresh Exhibits"</strong> above to extract pins.</>
                  )}
                </Alert>
              </Stack>
            )
          )}
        </Stack>
      )}

      {/* TAB 1: AERIAL MAP */}
      {activeTab === 1 && (
        <Stack spacing={2.5}>
          {aerialMaps.length > 0 ? (
            aerialMaps.map((mapItem, aIdx) => (
              <Grid container spacing={2.5} key={aIdx}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1, color: '#1e293b' }}>
                      Aerial / Satellite Map (Page {mapItem.page_number})
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#475569', mb: 2 }}>
                      Verified high-resolution satellite imagery showing property boundaries, roof footprint, and adjacent road network.
                    </Typography>

                    {mapItem.subject && (() => {
                      const subGrid = getSubjectGridData(data, allData);
                      const subMatch = compareAddresses(mapItem.subject.address || mapItem.subject.street, subGrid.fullAddress || subGrid.street);
                      return (
                        <Box sx={{ p: 2, borderRadius: 2, bgcolor: '#f8fafc', border: '1px solid #e2e8f0', mb: 2 }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                            <Typography variant="caption" sx={{ color: '#0369a1', fontWeight: 700, textTransform: 'uppercase' }}>
                              Aerial Map Subject Property
                            </Typography>
                            {subMatch.status === 'match' ? (
                              <Chip
                                label="Matches Form Subject"
                                size="small"
                                icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#16a34a !important' }} />}
                                sx={{ bgcolor: '#dcfce7', color: '#15803d', fontWeight: 700, border: '1px solid #bbf7d0', fontSize: '0.72rem' }}
                              />
                            ) : (
                              <Chip
                                label={subMatch.label}
                                size="small"
                                sx={{ bgcolor: '#fef9c3', color: '#a16207', fontWeight: 700, border: '1px solid #fde047', fontSize: '0.72rem' }}
                              />
                            )}
                          </Stack>
                          <Typography variant="body1" sx={{ fontWeight: 700, color: '#0f172a', mb: 1 }}>
                            {mapItem.subject.address || 'Subject marked on aerial map'}
                          </Typography>
                          {subGrid.fullAddress && subGrid.fullAddress !== '—' && (
                            <Box sx={{ pt: 1, borderTop: '1px dashed #cbd5e1' }}>
                              <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                                Sales Grid / Form Subject Address:
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                                {subGrid.fullAddress}
                              </Typography>
                            </Box>
                          )}
                        </Box>
                      );
                    })()}

                    {(() => {
                      const subGrid = getSubjectGridData(data, allData);
                      const rawAerComps = (mapItem.comparables_only && mapItem.comparables_only.length > 0)
                        ? mapItem.comparables_only
                        : (mapItem.comparables || []);
                      const aerialComps = rawAerComps.filter(
                        c => c && c.item_type !== 'Subject' && !c.is_synthesized && !c.isSynthesized
                      );
                      if (aerialComps.length === 0) return null;

                      const sGrid = data?.SALES_GRID || allData?.SALES_GRID || data?.['Sales Grid'] || allData?.['Sales Grid'] || data?.clean_data?.['Sales Grid'] || allData?.clean_data?.['Sales Grid'] || {};
                      return (
                        <Box sx={{ mt: 1.5 }}>
                          <Typography variant="caption" sx={{ color: '#0369a1', fontWeight: 700, textTransform: 'uppercase', display: 'block', mb: 1 }}>
                            Aerial Map Comparables ({aerialComps.length})
                          </Typography>
                          <Stack spacing={1}>
                            {aerialComps.map((comp, cIdx) => {
                              const cleaned = cleanPinAddress(comp, subGrid, cIdx);
                              const compAddr = cleaned.fullAddress || comp.address || comp.street || '—';
                              const gridAddr = comp.grid_data?.address || comp.grid_data?.['Property Address'] || (() => {
                                const mNum = String(cleaned.label || comp.label || '').match(/(\d+)/);
                                if (!mNum) return '';
                                const gKey = Object.keys(sGrid).find(k => new RegExp(`(?:comp|comparable)\\s*#?\\s*${mNum[1]}\\b`, 'i').test(k));
                                return gKey ? cleanAddressArtifacts(sGrid[gKey]?.['Property Address'] || sGrid[gKey]?.['Address'] || '') : '';
                              })();
                              const cMatch = gridAddr ? compareAddresses(compAddr, gridAddr) : null;
                              return (
                                <Box key={cIdx} sx={{ p: 1.5, borderRadius: 1.5, bgcolor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                                  <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                      <Chip
                                        label={cleaned.label || comp.label || `Comparable #${cIdx + 1}`}
                                        size="small"
                                        sx={{ bgcolor: '#e0f2fe', color: '#0369a1', fontWeight: 700, fontSize: '0.72rem' }}
                                      />
                                      {cleaned.proximity && (
                                        <Chip
                                          label={cleaned.proximity}
                                          size="small"
                                          variant="outlined"
                                          sx={{ fontSize: '0.7rem', color: '#475569' }}
                                        />
                                      )}
                                      {comp.price && (
                                        <Chip
                                          label={comp.price}
                                          size="small"
                                          variant="outlined"
                                          sx={{ fontSize: '0.7rem', color: '#0f766e', borderColor: '#99f6e4' }}
                                        />
                                      )}
                                    </Stack>
                                    {cMatch && (
                                      <Chip
                                        label={cMatch.status === 'match' ? 'Matches Sales Grid' : cMatch.label}
                                        size="small"
                                        sx={{
                                          bgcolor: cMatch.status === 'match' ? '#dcfce7' : '#fef9c3',
                                          color: cMatch.status === 'match' ? '#15803d' : '#a16207',
                                          fontWeight: 700,
                                          fontSize: '0.7rem'
                                        }}
                                      />
                                    )}
                                  </Stack>
                                  <Typography variant="body2" sx={{ fontWeight: 600, color: '#0f172a' }}>
                                    {compAddr}
                                  </Typography>
                                  {gridAddr && cMatch && cMatch.status !== 'match' && (
                                    <Typography variant="caption" sx={{ color: '#64748b', display: 'block', mt: 0.25 }}>
                                      Sales Grid: {gridAddr}
                                    </Typography>
                                  )}
                                </Box>
                              );
                            })}
                          </Stack>
                        </Box>
                      );
                    })()}
                  </Paper>
                </Grid>

                <Grid size={{ xs: 12, md: 6 }}>
                  <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
                    {(() => {
                      const rawAer = mapItem.image_preview || '';
                      const hasRealAer = Boolean(rawAer && !String(rawAer).startsWith('data:image/svg+xml'));
                      if (!hasRealAer) {
                        return (
                          <Box sx={{ height: 300, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', bgcolor: '#f8fafc', color: '#64748b', gap: 1 }}>
                            <MapIcon sx={{ fontSize: 40, color: '#94a3b8' }} />
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>Image not present</Typography>
                          </Box>
                        );
                      }
                      return (
                        <CardMedia
                          component="img"
                          height="300"
                          image={rawAer}
                          alt="Aerial Map Preview"
                          sx={{ objectFit: 'contain', bgcolor: '#0f172a', cursor: 'pointer' }}
                          onClick={() => {
                            setPreviewImage(rawAer);
                            setRotation(0);
                          }}
                        />
                      );
                    })()}
                  </Card>
                </Grid>
              </Grid>
            ))
          ) : (
            extractingStage === 'aerial_map' ? (
              <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', bgcolor: '#f8fafc', borderRadius: 2 }}>
                <CircularProgress size={32} sx={{ color: '#0284c7', mb: 1.5 }} />
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#0f172a' }}>
                  Extracting Aerial / Satellite Map Exhibit...
                </Typography>
                <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>
                  Locating satellite imagery and subject property boundary callouts.
                </Typography>
              </Paper>
            ) : loading && !completedStages.has('aerial_map') ? (
              <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', bgcolor: '#f8fafc', borderRadius: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#475569' }}>
                  Aerial Map Extraction Queued (Stage 2/4)
                </Typography>
                <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>
                  Will extract automatically once Location Map completes.
                </Typography>
              </Paper>
            ) : (
              <Alert severity="info">
                No Aerial Map exhibit detected in this document.
              </Alert>
            )
          )}
        </Stack>
      )}

      {/* TAB 2: BUILDING SKETCH & FLOOR PLAN */}
      {activeTab === 2 && (
        <Stack spacing={2.5}>
          {sketches.length > 0 ? (
            sketches.map((sketchItem, sIdx) => {
              const roomDetails = parseSketchRooms(sketchItem, data, allData);
              const { labels: roomLabels, byCategory: roomCats, byLevel: roomLevels, summary: roomSum } = roomDetails;
              const areasBreakdown = getSketchAreasBreakdown(sketchItem, data, allData);
              const effectiveAreaList = areasBreakdown.areas && areasBreakdown.areas.length > 0
                ? areasBreakdown.areas
                : (sketchItem.areas && sketchItem.areas.length > 0 ? sketchItem.areas : []);
              const effectiveGLA = getSketchGLA(sketchItem, data, allData);

              return (
                <Grid container spacing={2.5} key={sIdx}>
                  {/* Left: Extracted Room Labels, Floor Plan Layout, Area Calculations & Dimensions */}
                  <Grid size={{ xs: 12, lg: 7 }}>
                    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                        <Box>
                          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#1e293b' }}>
                            {sketchItem.sketch_type} (Page {sketchItem.page_number})
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#64748b' }}>
                            Architectural Floor Plan Exhibit & Spatial Room Analysis
                          </Typography>
                        </Box>
                        <Stack direction="row" spacing={1}>
                          {roomLabels.length > 0 && (
                            <Chip
                              label={`${roomLabels.length} Room Labels`}
                              size="small"
                              color="primary"
                              variant="filled"
                              sx={{ fontWeight: 700, bgcolor: '#4f46e5' }}
                            />
                          )}
                          <Chip
                            label="Floor Plan Layout"
                            size="small"
                            color="secondary"
                            variant="outlined"
                            sx={{ fontWeight: 600 }}
                          />
                        </Stack>
                      </Stack>

                      {/* Extracted Room Labels & Breakdown */}
                      {(roomLabels.length > 0 || Object.keys(roomCats).length > 0 || sketchItem.gla || (sketchItem.areas && sketchItem.areas.length > 0) || sketchItem.raw_text_sample) && (
                        <Box sx={{ mb: 2.5, p: 2, borderRadius: 2, bgcolor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 0.75 }}>
                              <RoomIcon fontSize="small" sx={{ color: '#4f46e5' }} /> Extracted Interior Room Labels:
                            </Typography>
                            <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748b' }}>
                              Auto-extracted from Sketch Canvas
                            </Typography>
                          </Stack>

                          {/* Quick Summary Badges */}
                          <Stack direction="row" spacing={1} flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
                            {(() => {
                              const sGLA = getSketchGLA(sketchItem);
                              const impC = getImprovementsRoomCounts(data, allData);
                              const gridC = getSalesGridSubjectRoomCounts(data, allData);
                              const activeGLA = sGLA || impC.gla || gridC.gla;
                              if (!activeGLA) return null;
                              const numGla = Number(String(activeGLA).replace(/,/g, ''));
                              if (isNaN(numGla) || numGla <= 0) return null;
                              return (
                                <Chip
                                  icon={<ArchitectureIcon fontSize="small" />}
                                  label={`${numGla.toLocaleString()} Sq Ft GLA`}
                                  size="small"
                                  sx={{ bgcolor: '#ecfdf5', color: '#047857', fontWeight: 700, border: '1px solid #a7f3d0' }}
                                />
                              );
                            })()}
                            {roomSum.total_rooms > 0 && (
                              <Chip
                                icon={<HomeIcon fontSize="small" />}
                                label={`${roomSum.total_rooms} Total Rooms`}
                                size="small"
                                sx={{ bgcolor: '#ede9fe', color: '#5b21b6', fontWeight: 700, border: '1px solid #ddd6fe' }}
                              />
                            )}
                            {roomSum.bedroom_count > 0 && (
                              <Chip
                                icon={<BedIcon fontSize="small" />}
                                label={`${roomSum.bedroom_count} Bed${roomSum.bedroom_count > 1 ? 's' : ''}`}
                                size="small"
                                sx={{ bgcolor: '#eef2ff', color: '#4338ca', fontWeight: 700, border: '1px solid #c7d2fe' }}
                              />
                            )}
                            {roomSum.bathroom_count > 0 && (
                              <Chip
                                icon={<BathIcon fontSize="small" />}
                                label={`${roomSum.bathroom_display || roomSum.bathroom_count + ' Bath'}`}
                                size="small"
                                sx={{ bgcolor: '#ecfeff', color: '#0e7490', fontWeight: 700, border: '1px solid #a5f3fc' }}
                              />
                            )}
                            {roomSum.living_rooms_count > 0 && (
                              <Chip
                                icon={<LivingIcon fontSize="small" />}
                                label="Living Area"
                                size="small"
                                sx={{ bgcolor: '#fffbeb', color: '#b45309', fontWeight: 700, border: '1px solid #fde68a' }}
                              />
                            )}
                            {roomSum.has_kitchen && (
                              <Chip
                                icon={<KitchenIcon fontSize="small" />}
                                label="Kitchen"
                                size="small"
                                sx={{ bgcolor: '#ecfdf5', color: '#047857', fontWeight: 700, border: '1px solid #a7f3d0' }}
                              />
                            )}
                            {roomSum.has_dining && (
                              <Chip
                                label="Dining"
                                size="small"
                                sx={{ bgcolor: '#ecfdf5', color: '#047857', fontWeight: 700, border: '1px solid #a7f3d0' }}
                              />
                            )}
                            {roomSum.has_laundry && (
                              <Chip
                                icon={<LaundryIcon fontSize="small" />}
                                label="Laundry"
                                size="small"
                                sx={{ bgcolor: '#f1f5f9', color: '#334155', fontWeight: 700, border: '1px solid #cbd5e1' }}
                              />
                            )}
                            {roomSum.garage && (
                              <Chip
                                icon={<GarageIcon fontSize="small" />}
                                label={roomSum.garage}
                                size="small"
                                sx={{ bgcolor: '#f5f3ff', color: '#6d28d9', fontWeight: 700, border: '1px solid #ddd6fe' }}
                              />
                            )}
                          </Stack>

                          {/* Room Count & GLA Reconciliation: Building Sketch vs Improvements vs Sales Grid vs Photos */}
                          {(() => {
                            const impCounts = getImprovementsRoomCounts(data, allData, isV1);
                            const gridCounts = getSalesGridSubjectRoomCounts(data, allData, isV1);
                            const photoCounts = getPhotoRoomCounts(data, allData, scanResult);
                            const sketchGLA = getSketchGLA(sketchItem);

                            const parseRoomNum = (val) => {
                              if (val === null || val === undefined) return null;
                              const m = String(val).replace(/,/g, '').match(/([0-9]+(?:\.[0-9]+)?)/);
                              if (!m) return null;
                              const num = parseFloat(m[1]);
                              return num > 0 ? num : null;
                            };

                            const activeBedCount = parseRoomNum(roomSum.bedroom_count);
                            const activeBathCount = parseRoomNum(roomSum.bathroom_count);
                            const baseTotRooms = parseRoomNum(roomSum.total_rooms);
                            const extraDenFamilyBonus = Number(roomSum.extra_den_family_bonus_count || 0);
                            const extraDenFamilyBonusLabels = Array.isArray(roomSum.extra_den_family_bonus_labels)
                              ? roomSum.extra_den_family_bonus_labels
                              : [];
                            const addedExtraRooms = Boolean(
                              baseTotRooms !== null &&
                              impCounts.totalRooms !== null &&
                              baseTotRooms !== impCounts.totalRooms &&
                              extraDenFamilyBonus > 0
                            );
                            const activeTotRooms = addedExtraRooms
                              ? baseTotRooms + extraDenFamilyBonus
                              : baseTotRooms;

                            const glaEval = evaluateRoomMatch(sketchGLA, impCounts.gla, gridCounts.gla, false, true, null);
                            const bedEval = evaluateRoomMatch(activeBedCount, impCounts.bedrooms, gridCounts.bedrooms, false, false, photoCounts.bedroom_count);
                            const bathEval = evaluateRoomMatch(activeBathCount, impCounts.bathrooms, gridCounts.bathrooms, true, false, photoCounts.bathroom_count);
                            const totEval = evaluateRoomMatch(activeTotRooms, impCounts.totalRooms, gridCounts.totalRooms, false, false, photoCounts.total_room_count);

                            // Basement reconciliation across Sketch, Improvements, Sales Grid, and Photos
                            const sketchBsmtAreas = effectiveAreaList.filter(ar => /basement|bsmt/i.test(ar.name || ''));
                            const sketchBsmtSqft = sketchBsmtAreas.reduce((sum, ar) => sum + (Number(ar.sqft) || 0), 0);
                            const sketchBsmtLabels = roomCats?.basement || [];
                            const sketchBsmtVal = sketchBsmtSqft > 0 ? sketchBsmtSqft : null;
                            const sketchBsmtDisplay = sketchBsmtSqft > 0
                              ? `${Math.round(sketchBsmtSqft).toLocaleString()} Sq Ft`
                              : (sketchBsmtLabels.length > 0 ? sketchBsmtLabels.join(', ') : '—');
                            const sketchBsmtDetail = sketchBsmtSqft > 0
                              ? 'Calculated Floor Plan Area'
                              : (sketchBsmtLabels.length > 0 ? 'Identified on Floor Plan' : 'Not labeled on sketch');

                            let impBsmtVal = null;
                            let impBsmtDisplay = '—';
                            let impBsmtDetail = 'Form Basement Area';
                            const impBsmtAreaMatch = String(impCounts.basementArea || '').replace(/,/g, '').match(/([0-9]+(?:\.[0-9]+)?)/);
                            if (impBsmtAreaMatch) {
                              const num = parseFloat(impBsmtAreaMatch[1]);
                              impBsmtVal = num;
                              impBsmtDisplay = num > 0 ? `${Math.round(num).toLocaleString()} Sq Ft` : '0 Sq Ft';
                              if (num > 0 && impCounts.basementFinish && !/^0+%?$/.test(impCounts.basementFinish.trim())) {
                                impBsmtDetail = `Form Area (${impCounts.basementFinish} Fin.)`;
                              } else if (num === 0) {
                                impBsmtDetail = 'No Basement';
                              }
                            } else if (/none|no\s*basement/i.test(impCounts.basementArea || '') || (impCounts.fullBasement === 'No' && impCounts.partialBasement === 'No' && /slab|crawl/i.test(impCounts.foundationType || ''))) {
                              impBsmtVal = 0;
                              impBsmtDisplay = 'None';
                              impBsmtDetail = impCounts.foundationType || 'No Basement';
                            } else if (impCounts.fullBasement === 'Yes' || impCounts.partialBasement === 'Yes' || /basement/i.test(impCounts.foundationType || '')) {
                              impBsmtDisplay = impCounts.fullBasement === 'Yes' ? 'Full Basement' : (impCounts.partialBasement === 'Yes' ? 'Partial Basement' : impCounts.foundationType);
                              impBsmtDetail = impCounts.basementFinish && !/^0+%?$/.test(impCounts.basementFinish.trim())
                                ? `Form Foundation (${impCounts.basementFinish} Fin.)`
                                : 'Form Foundation';
                            }

                            let gridBsmtVal = null;
                            let gridBsmtDisplay = '—';
                            let gridBsmtDetail = 'Grid Below Grade';
                            const rawGridBsmt = String(gridCounts.basement || '').trim();
                            if (rawGridBsmt) {
                              if (/^(?:0\s*(?:sf|sq\.?\s*ft)?|none|no\s*basement|n\/a)$/i.test(rawGridBsmt)) {
                                gridBsmtVal = 0;
                                gridBsmtDisplay = /^0/.test(rawGridBsmt) ? '0 Sq Ft' : rawGridBsmt;
                              } else {
                                const gridBsmtMatch = rawGridBsmt.replace(/,/g, '').match(/([0-9]+(?:\.[0-9]+)?)/);
                                if (gridBsmtMatch) {
                                  const num = parseFloat(gridBsmtMatch[1]);
                                  gridBsmtVal = num;
                                  gridBsmtDisplay = num > 0 ? `${Math.round(num).toLocaleString()} Sq Ft` : '0 Sq Ft';
                                  if (rawGridBsmt.toLowerCase() !== gridBsmtDisplay.toLowerCase()) {
                                    gridBsmtDetail = rawGridBsmt;
                                  }
                                } else {
                                  gridBsmtDisplay = rawGridBsmt;
                                }
                              }
                            }

                            const bsmtEval = evaluateRoomMatch(sketchBsmtVal, impBsmtVal, gridBsmtVal, false, true, null);

                            // Rooms Below Grade (Basement) UAD parser & reconciliation: rr (rec), br (bed), ba (bath), o (other)
                            const parseBelowGradeUAD = (str) => {
                              if (!str || typeof str !== 'string') return null;
                              const s = str.trim();
                              const mRr = s.match(/(\d+)\s*rr(?![a-zA-Z])/i);
                              const mBr = s.match(/(\d+)\s*br(?![a-zA-Z])/i);
                              const mBa = s.match(/(\d+(?:\.\d+)?)\s*ba(?![a-zA-Z])/i);
                              const mO = s.match(/(\d+)\s*o(?![a-zA-Z])/i);
                              if (!mRr && !mBr && !mBa && !mO) return null;
                              return {
                                rr: mRr ? parseInt(mRr[1], 10) : 0,
                                br: mBr ? parseInt(mBr[1], 10) : 0,
                                ba: mBa ? parseFloat(mBa[1]) : 0,
                                o: mO ? parseInt(mO[1], 10) : 0
                              };
                            };

                            const fmtBelowGrade = (obj) => {
                              if (!obj) return { main: '—', detail: '' };
                              const baStr = Number.isInteger(obj.ba) ? `${obj.ba}.0` : `${obj.ba}`;
                              return {
                                main: `${obj.rr}rr · ${obj.br}br · ${baStr}ba · ${obj.o}o`,
                                detail: `${obj.rr} Rec, ${obj.br} Bed, ${baStr} Bath, ${obj.o} Other`
                              };
                            };

                            const gridBelowGrade = parseBelowGradeUAD(gridCounts.basementFinished) || parseBelowGradeUAD(gridCounts.basement);
                            const sketchBelowGradeRaw = roomSum.basement_rooms;
                            const sketchBelowGrade = sketchBelowGradeRaw?.hasAny ? sketchBelowGradeRaw : null;
                            const hasBasementInReport = Boolean(
                              (sketchBsmtVal && sketchBsmtVal > 0) ||
                              (impBsmtVal && impBsmtVal > 0) ||
                              (gridBsmtVal && gridBsmtVal > 0) ||
                              sketchBelowGrade ||
                              gridBelowGrade
                            );

                            let belowGradeEval = { status: 'unknown', label: 'No Data', color: '#64748b', bg: '#f1f5f9', border: '#e2e8f0', isMatch: true };
                            if (sketchBelowGrade && gridBelowGrade) {
                              const sFmt = fmtBelowGrade(sketchBelowGrade).main;
                              const gFmt = fmtBelowGrade(gridBelowGrade).main;
                              if (
                                sketchBelowGrade.rr === gridBelowGrade.rr &&
                                sketchBelowGrade.br === gridBelowGrade.br &&
                                sketchBelowGrade.ba === gridBelowGrade.ba &&
                                sketchBelowGrade.o === gridBelowGrade.o
                              ) {
                                belowGradeEval = {
                                  status: 'match_sketch_grid',
                                  label: 'Sketch ↔ Grid Match',
                                  detail: `Below-grade rooms match (${sFmt})`,
                                  color: '#0369a1',
                                  bg: '#e0f2fe',
                                  border: '#bae6fd',
                                  isMatch: true
                                };
                              } else {
                                belowGradeEval = {
                                  status: 'variance',
                                  label: 'Variance Detected',
                                  detail: `Sketch: ${sFmt} | Grid: ${gFmt}`,
                                  color: '#b45309',
                                  bg: '#fef3c7',
                                  border: '#fde68a',
                                  isMatch: false
                                };
                              }
                            } else if (gridBelowGrade && !sketchBelowGrade) {
                              belowGradeEval = {
                                status: 'grid_only',
                                label: 'Grid Reported',
                                detail: `Sales Grid: ${fmtBelowGrade(gridBelowGrade).main} (not labeled on sketch)`,
                                color: '#475569',
                                bg: '#f1f5f9',
                                border: '#cbd5e1',
                                isMatch: true
                              };
                            } else if (sketchBelowGrade && !gridBelowGrade) {
                              belowGradeEval = {
                                status: 'sketch_only',
                                label: 'Sketch Only',
                                detail: `Sketch: ${fmtBelowGrade(sketchBelowGrade).main}`,
                                color: '#475569',
                                bg: '#f1f5f9',
                                border: '#cbd5e1',
                                isMatch: true
                              };
                            }

                            const sketchBgDisp = fmtBelowGrade(sketchBelowGrade);
                            const gridBgDisp = fmtBelowGrade(gridBelowGrade);
                            const photoBgDisp = photoCounts.basement_rooms?.hasAny ? fmtBelowGrade(photoCounts.basement_rooms) : null;

                            const rawBathDisp = roomSum.bathroom_display;
                            const validBathDisp = (rawBathDisp && rawBathDisp !== '0' && rawBathDisp !== '—' && rawBathDisp !== '0 Bath(s)' && !/^0(\.0)?$/.test(String(rawBathDisp).trim()))
                              ? rawBathDisp
                              : (activeBathCount ? `${activeBathCount} Bath(s)` : null);

                            const impGlaNum = parseNumericValue(impCounts.gla);
                            const gridGlaNum = parseNumericValue(gridCounts.gla);
                            const sketchGlaNum = parseNumericValue(sketchGLA);

                            const rows = [
                              {
                                metric: 'Gross Living Area (GLA)',
                                icon: <ArchitectureIcon fontSize="small" sx={{ color: '#059669' }} />,
                                sketchDisplay: sketchGlaNum !== null ? `${sketchGlaNum.toLocaleString()} Sq Ft` : (sketchItem.areas?.length > 0 ? `${sketchItem.areas[0].area}` : (impGlaNum !== null ? `${impGlaNum.toLocaleString()} Sq Ft` : '—')),
                                sketchDetail: sketchGlaNum !== null ? 'Calculated Floor Plan Area' : (sketchItem.areas?.length > 0 ? 'Canvas Area Extract' : 'Reconciled from Appraisal Report'),
                                impDisplay: impGlaNum !== null ? `${impGlaNum.toLocaleString()} Sq Ft` : '—',
                                gridDisplay: gridGlaNum !== null ? `${gridGlaNum.toLocaleString()} Sq Ft` : '—',
                                photoDisplay: '—',
                                photoDetail: 'Visual Only (Non-GLA)',
                                eval: glaEval
                              },
                              {
                                metric: 'Bedrooms',
                                icon: <BedIcon fontSize="small" sx={{ color: '#4338ca' }} />,
                                sketchDisplay: activeBedCount
                                  ? `${activeBedCount} Bed${activeBedCount !== 1 ? 's' : ''}`
                                  : '—',
                                sketchDetail: activeBedCount ? 'Identified on Floor Plan' : 'Not labeled on sketch',
                                impDisplay: impCounts.bedrooms ? `${impCounts.bedrooms} Bedrooms` : '—',
                                gridDisplay: gridCounts.bedrooms ? `${gridCounts.bedrooms} Bedrooms` : '—',
                                photoDisplay: photoCounts.bedroom_display || (photoCounts.bedroom_count ? `${photoCounts.bedroom_count} Bed${photoCounts.bedroom_count !== 1 ? 's' : ''}` : '—'),
                                photoDetail: 'Photo Addendum Labels',
                                photos: photoCounts.photos_by_category?.bedrooms || [],
                                eval: bedEval
                              },
                              {
                                metric: 'Bathrooms',
                                icon: <BathIcon fontSize="small" sx={{ color: '#0e7490' }} />,
                                sketchDisplay: validBathDisp || '—',
                                sketchDetail: validBathDisp ? 'Identified on Floor Plan' : 'Not labeled on sketch',
                                impDisplay: impCounts.bathrooms ? `${impCounts.bathrooms} Bath(s)` : '—',
                                impDetail: impCounts.bathroomsDetail || undefined,
                                gridDisplay: gridCounts.bathrooms ? `${gridCounts.bathrooms} Bath(s)` : '—',
                                gridDetail: gridCounts.bathroomsDetail || undefined,
                                photoDisplay: photoCounts.bathroom_display || (photoCounts.bathroom_count ? `${photoCounts.bathroom_count} Bath(s)` : '—'),
                                photoDetail: photoCounts.bathroom_detail || 'Full/Half Bath Count',
                                photos: photoCounts.photos_by_category?.bathrooms || [],
                                eval: bathEval
                              },
                              {
                                metric: 'Total Rooms',
                                icon: <HomeIcon fontSize="small" sx={{ color: '#5b21b6' }} />,
                                sketchDisplay: activeTotRooms ? `${activeTotRooms} Rooms` : '—',
                                sketchDetail: activeTotRooms
                                  ? (addedExtraRooms
                                    ? `(Bedrooms + Living + Dining + Kitchen + ${extraDenFamilyBonusLabels.length > 0 ? extraDenFamilyBonusLabels.join(', ') : 'Den/Family/Bonus'})`
                                    : '(Bedrooms + Living + Dining + Kitchen)')
                                  : 'Not labeled on sketch',
                                impDisplay: impCounts.totalRooms ? `${impCounts.totalRooms} Rooms` : '—',
                                gridDisplay: gridCounts.totalRooms ? `${gridCounts.totalRooms} Rooms` : '—',
                                photoDisplay: photoCounts.total_room_display || (photoCounts.total_room_count ? `${photoCounts.total_room_count} Rooms` : '—'),
                                photoDetail: '(Bedrooms + Living + Dining + Kitchen)',
                                photos: photoCounts.photos_by_category?.total_rooms || [],
                                eval: totEval
                              },
                              {
                                metric: 'Basement',
                                icon: <LayersIcon fontSize="small" sx={{ color: '#475569' }} />,
                                sketchDisplay: sketchBsmtDisplay,
                                sketchDetail: sketchBsmtDetail,
                                impDisplay: impBsmtDisplay,
                                impDetail: impBsmtDetail,
                                gridDisplay: gridBsmtDisplay,
                                gridDetail: gridBsmtDetail,
                                photoDisplay: photoCounts.basement_display || '—',
                                photoDetail: 'Photo Addendum Labels',
                                photos: photoCounts.photos_by_category?.basement || [],
                                eval: bsmtEval
                              },
                              ...(hasBasementInReport ? [{
                                metric: 'Rooms Below Grade',
                                icon: <RoomIcon fontSize="small" sx={{ color: '#475569' }} />,
                                sketchDisplay: sketchBgDisp.main,
                                sketchDetail: sketchBgDisp.detail || 'Basement (rr / br / ba / o)',
                                impDisplay: impCounts.basementFinish || '—',
                                impDetail: 'Form Basement Finish',
                                gridDisplay: gridBgDisp.main,
                                gridDetail: gridBgDisp.detail || 'Grid Rooms Below Grade',
                                photoDisplay: photoBgDisp ? photoBgDisp.main : (photoCounts.basement_display || '—'),
                                photoDetail: photoBgDisp ? `${photoBgDisp.detail}${photoCounts.basement_display && photoCounts.basement_display !== '—' ? ` (${photoCounts.basement_display})` : ''}` : 'Photo Addendum Labels',
                                photos: photoCounts.photos_by_category?.below_grade || [],
                                eval: belowGradeEval
                              }] : []),
                              ...(() => {
                                // Car Storage (Driveway, Garage, Carport) reconciliation
                                const sketchGarAreas = effectiveAreaList.filter(ar => /garage|carport|car\s*storage/i.test(ar.name || ''));
                                const sketchGarSqft = sketchGarAreas.reduce((sum, ar) => sum + (Number(ar.sqft) || 0), 0);
                                const sketchGarLabels = (roomCats?.garage_parking || roomCats?.garage || [])
                                  .map(x => (typeof x === 'string' ? x : x?.label || x?.standard_name || ''))
                                  .filter(Boolean);
                                const sketchGarText = roomSum.garage || (sketchGarLabels.length > 0 ? sketchGarLabels.join(', ') : '');
                                const sketchGarMatch = String(sketchGarText).match(/(\d+)/);
                                const sketchGarVal = sketchGarMatch
                                  ? parseInt(sketchGarMatch[1], 10)
                                  : (sketchGarText || sketchGarSqft > 0 ? 1 : null);
                                const sketchCarDisplay = sketchGarText || (sketchGarSqft > 0 ? `${Math.round(sketchGarSqft).toLocaleString()} Sq Ft` : '—');
                                const sketchCarDetail = sketchGarSqft > 0
                                  ? `${Math.round(sketchGarSqft).toLocaleString()} Sq Ft (Floor Plan)`
                                  : (sketchCarDisplay !== '—' ? 'Identified on Floor Plan' : 'Not labeled on sketch');

                                const parseCarInt = (v) => {
                                  if (v === null || v === undefined || String(v).trim() === '') return null;
                                  if (/^none$/i.test(String(v).trim())) return 0;
                                  const m = String(v).match(/(\d+)/);
                                  return m ? parseInt(m[1], 10) : null;
                                };

                                const impGarNum = parseCarInt(impCounts.garageCars);
                                const impCpNum = parseCarInt(impCounts.carportCars);
                                const impHasCar = Boolean(
                                  impCounts.carStorage || impGarNum !== null || impCpNum !== null
                                );
                                const impParts = [];
                                if (impGarNum > 0) impParts.push(`${impGarNum} Garage`);
                                if (impCpNum > 0) impParts.push(`${impCpNum} Carport`);
                                const isImpNone = /^none$/i.test(String(impCounts.carStorage || '').trim()) && !impParts.length;
                                const impCoveredVal = impHasCar
                                  ? ((impGarNum || 0) + (impCpNum || 0))
                                  : null;
                                const impCarDisplay = impParts.length > 0
                                  ? impParts.join(' · ')
                                  : (isImpNone ? 'None' : (impCounts.carStorage || '—'));
                                const impCarDetail = impCounts.garageAttDet || 'Form Garage / Carport';

                                const rawGridCar = String(gridCounts.garageCarport || '').trim();
                                let gridCoveredVal = null;
                                let gridCarDisplay = '—';
                                if (rawGridCar) {
                                  if (/^(?:none|0|n\/a)$/i.test(rawGridCar)) {
                                    gridCoveredVal = 0;
                                    gridCarDisplay = rawGridCar;
                                  } else {
                                    const gMatches = [...rawGridCar.matchAll(/(\d+)\s*(?:ga|gd|gb|g(?!a|d|b)|\s*car\s*garage|garage)/gi)];
                                    const cMatches = [...rawGridCar.matchAll(/(\d+)\s*(?:cp|ca|cd|carport)/gi)];
                                    const gTot = gMatches.reduce((s, m) => s + parseInt(m[1], 10), 0);
                                    const cTot = cMatches.reduce((s, m) => s + parseInt(m[1], 10), 0);
                                    if (gTot > 0 || cTot > 0) {
                                      gridCoveredVal = gTot + cTot;
                                      const gParts = [];
                                      if (gTot > 0) gParts.push(`${gTot} Garage`);
                                      if (cTot > 0) gParts.push(`${cTot} Carport`);
                                      gridCarDisplay = gParts.join(' · ');
                                    } else {
                                      const numM = rawGridCar.match(/(\d+)/);
                                      if (numM) {
                                        gridCoveredVal = parseInt(numM[1], 10);
                                      } else if (/\b(?:garage|carport)\b/i.test(rawGridCar)) {
                                        gridCoveredVal = 1;
                                      }
                                      gridCarDisplay = rawGridCar;
                                    }
                                  }
                                }

                                const carEval = evaluateRoomMatch(
                                  sketchGarVal,
                                  impCoveredVal,
                                  gridCoveredVal,
                                  false,
                                  false,
                                  photoCounts.car_storage_count > 0 ? photoCounts.car_storage_count : null
                                );

                                return [{
                                  metric: 'Car Storage (Garage + Carport)',
                                  icon: <GarageIcon fontSize="small" sx={{ color: '#6d28d9' }} />,
                                  sketchDisplay: sketchCarDisplay,
                                  sketchDetail: sketchCarDetail,
                                  impDisplay: impCarDisplay,
                                  impDetail: impCarDetail,
                                  gridDisplay: gridCarDisplay,
                                  gridDetail: rawGridCar || 'Grid Car Storage',
                                  photoDisplay: photoCounts.car_storage_display || '—',
                                  photoDetail: 'Photo Addendum Labels',
                                  photos: photoCounts.photos_by_category?.car_storage || [],
                                  eval: carEval
                                }];
                              })()
                            ];

                            const allMatched = glaEval.isMatch && bedEval.isMatch && bathEval.isMatch && totEval.isMatch && (bsmtEval.status === 'unknown' || bsmtEval.isMatch) && (!hasBasementInReport || belowGradeEval.isMatch) && rows.every(r => r.eval?.status === 'unknown' || r.eval?.isMatch);

                            return (
                              <Paper
                                variant="outlined"
                                sx={{
                                  p: 2,
                                  mb: 2.5,
                                  borderRadius: 2,
                                  bgcolor: '#ffffff',
                                  borderColor: '#e2e8f0',
                                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                                }}
                              >
                                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }} flexWrap="wrap" gap={1}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <LayersIcon fontSize="small" sx={{ color: '#4f46e5' }} />
                                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0f172a' }}>
                                      Room Count & GLA Reconciliation: Building Sketch vs Improvements vs Sales Grid vs Photos
                                    </Typography>
                                  </Box>
                                  <Chip
                                    label={allMatched ? "All Categories Consistent" : "Section Cross-Reference"}
                                    size="small"
                                    icon={allMatched ? <CheckCircleIcon sx={{ fontSize: '13px !important', color: '#16a34a !important' }} /> : undefined}
                                    sx={{
                                      fontWeight: 700,
                                      fontSize: '0.72rem',
                                      bgcolor: allMatched ? '#dcfce7' : '#f1f5f9',
                                      color: allMatched ? '#15803d' : '#475569',
                                      border: allMatched ? '1px solid #bbf7d0' : '1px solid #e2e8f0'
                                    }}
                                  />
                                </Stack>

                                <TableContainer>
                                  <Table size="small">
                                    <TableHead sx={{ bgcolor: '#f8fafc' }}>
                                      <TableRow>
                                        <TableCell sx={{ fontWeight: 700, width: '18%' }}>Appraisal Metric</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '20%' }}>Building Sketch Canvas</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '18%' }}>Improvements Section</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '16%' }}>Sales Grid (Subject)</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '16%' }}>Photo Addendum (Labels)</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '12%' }}>Audit Status</TableCell>
                                      </TableRow>
                                    </TableHead>
                                    <TableBody>
                                      {rows.map((r, rIdx) => (
                                        <TableRow key={rIdx} hover>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                              {r.icon}
                                              <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b' }}>
                                                {r.metric}
                                              </Typography>
                                            </Box>
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#0f172a' }}>
                                              {r.sketchDisplay}
                                            </Typography>
                                            {r.sketchDetail && (
                                              <Typography variant="caption" sx={{ color: '#64748b', fontSize: '0.68rem', display: 'block' }}>
                                                {r.sketchDetail}
                                              </Typography>
                                            )}
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                                              {r.impDisplay}
                                            </Typography>
                                            <Typography variant="caption" sx={{ color: '#94a3b8', fontSize: '0.68rem', display: 'block' }}>
                                              {r.impDetail || 'Form Finished Area'}
                                            </Typography>
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                                              {r.gridDisplay}
                                            </Typography>
                                            <Typography variant="caption" sx={{ color: '#94a3b8', fontSize: '0.68rem', display: 'block' }}>
                                              {r.gridDetail || 'Grid Subject Unit'}
                                            </Typography>
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            {r.metric !== 'Gross Living Area (GLA)' && r.photoDisplay && r.photoDisplay !== '—' ? (
                                              <Tooltip title={r.photos?.length > 0 ? `Click to view ${r.photos.length} ${r.metric} photo${r.photos.length !== 1 ? 's' : ''}` : `Click to view ${r.metric} photos`} arrow>
                                                <Box
                                                  role="button"
                                                  tabIndex={0}
                                                  onClick={() => setSelectedRoomPhotosModal({
                                                    title: r.metric,
                                                    subtitle: r.photoDisplay,
                                                    photos: r.photos || []
                                                  })}
                                                  onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                      e.preventDefault();
                                                      setSelectedRoomPhotosModal({
                                                        title: r.metric,
                                                        subtitle: r.photoDisplay,
                                                        photos: r.photos || []
                                                      });
                                                    }
                                                  }}
                                                  sx={{
                                                    display: 'inline-flex',
                                                    flexDirection: 'column',
                                                    cursor: 'pointer',
                                                    px: 1,
                                                    py: 0.5,
                                                    ml: -1,
                                                    borderRadius: 1.5,
                                                    transition: 'all 0.15s ease',
                                                    '&:hover': {
                                                      bgcolor: '#eef2ff',
                                                      boxShadow: 'inset 0 0 0 1px #c7d2fe'
                                                    }
                                                  }}
                                                >
                                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                                                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#4338ca', textDecoration: 'underline', textDecorationStyle: 'dotted', textUnderlineOffset: '3px' }}>
                                                      {r.photoDisplay}
                                                    </Typography>
                                                    <PhotoLibraryIcon sx={{ fontSize: 14, color: '#6366f1' }} />
                                                  </Box>
                                                  {r.photoDetail && (
                                                    <Typography variant="caption" sx={{ color: '#64748b', fontSize: '0.68rem', display: 'block' }}>
                                                      {r.photoDetail}
                                                    </Typography>
                                                  )}
                                                </Box>
                                              </Tooltip>
                                            ) : (
                                              <>
                                                <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                                                  {r.photoDisplay}
                                                </Typography>
                                                {r.photoDetail && (
                                                  <Typography variant="caption" sx={{ color: '#94a3b8', fontSize: '0.68rem', display: 'block' }}>
                                                    {r.photoDetail}
                                                  </Typography>
                                                )}
                                              </>
                                            )}
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Tooltip title={r.eval.detail || r.eval.label} arrow>
                                              <Chip
                                                size="small"
                                                icon={r.eval.isMatch ? <CheckCircleIcon sx={{ fontSize: '13px !important', color: `${r.eval.color} !important` }} /> : undefined}
                                                label={r.eval.label}
                                                sx={{
                                                  fontWeight: 700,
                                                  fontSize: '0.72rem',
                                                  bgcolor: r.eval.bg,
                                                  color: r.eval.color,
                                                  border: `1px solid ${r.eval.border}`
                                                }}
                                              />
                                            </Tooltip>
                                          </TableCell>
                                        </TableRow>
                                      ))}
                                    </TableBody>
                                  </Table>
                                </TableContainer>

                                <Typography variant="caption" sx={{ color: '#64748b', mt: 1.25, display: 'block', fontSize: '0.72rem', fontStyle: 'italic' }}>
                                  * Note: As per ANSI Z765 & Fannie Mae guidelines, Gross Living Area (GLA) measures finished above-grade exterior dimensions. Total Rooms includes finished above-grade living rooms, bedrooms, kitchens, and dining rooms; bathrooms, hallways, basements, and utility rooms are excluded. Photo Addendum counts reflect distinctly labeled interior photos. In multi-unit (Form 1025) appraisals, Improvements shows total property count while Sales Grid reflects the subject evaluation unit.
                                </Typography>
                              </Paper>
                            );
                          })()}

                          {/* Appraisal Version #1: Level and Room Detail (Unit Interior) vs Building Sketch Comparison */}
                          {isV1 && (() => {
                            const unitLevels = extractUnitInteriorLevels(data, allData);
                            const sketchLevelKeys = Object.keys(roomLevels || {});
                            if (unitLevels.length === 0 && sketchLevelKeys.length === 0) return null;

                            const matchedSketchKeys = new Set();
                            const levelRows = unitLevels.map((uLvl) => {
                              // 1. Exact case-insensitive match first, then canonical level match
                              let matchedKey = sketchLevelKeys.find(
                                k => k.toLowerCase() === uLvl.level.toLowerCase()
                              );
                              if (!matchedKey) {
                                matchedKey = sketchLevelKeys.find(
                                  k => !matchedSketchKeys.has(k) && normalizeLevelKey(k) === uLvl.canonicalKey
                                );
                              }
                              if (matchedKey) matchedSketchKeys.add(matchedKey);

                              const sketchItems = matchedKey ? (roomLevels[matchedKey] || []) : [];
                              const sBeds = sketchItems.filter(it => it.category === 'bedrooms').length;
                              const sBathItems = sketchItems.filter(it => it.category === 'bathrooms');
                              const sFullBaths = sBathItems.filter(it => it.standard_name !== 'Half Bath' && !/half|1\/2|0\.5/i.test(it.label || '')).length;
                              const sHalfBaths = sBathItems.filter(it => it.standard_name === 'Half Bath' || /half|1\/2|0\.5/i.test(it.label || '')).length;
                              const sTotalBaths = sFullBaths + (0.5 * sHalfBaths);

                              // Match level area in effectiveAreaList (ignoring Total GLA summary rows)
                              const nonTotalAreas = (effectiveAreaList || []).filter(ar => !ar.isTotalGLA && !/^total\b/i.test((ar.name || '').trim()));
                              let matchedAreaObj = nonTotalAreas.find(
                                ar => (ar.name || '').trim().toLowerCase() === uLvl.level.toLowerCase()
                              );
                              if (!matchedAreaObj) {
                                matchedAreaObj = nonTotalAreas.find(
                                  ar => normalizeLevelKey(ar.name) === uLvl.canonicalKey
                                );
                              }
                              const sketchAreaNum = matchedAreaObj
                                ? (parseNumericValue(matchedAreaObj.sqft) ?? parseNumericValue(matchedAreaObj.area))
                                : null;

                              // Evaluate match between Unit Interior Level and Building Sketch Level
                              const diffs = [];
                              if (!matchedKey && sketchItems.length === 0) {
                                return {
                                  ...uLvl,
                                  matchedKey: null,
                                  sketchItems: [],
                                  sBeds: 0,
                                  sFullBaths: 0,
                                  sHalfBaths: 0,
                                  sTotalBaths: 0,
                                  sketchAreaNum,
                                  status: {
                                    label: 'Not in Sketch',
                                    detail: `${uLvl.level} not labeled on Building Sketch`,
                                    color: '#b45309',
                                    bg: '#fef3c7',
                                    border: '#fde68a',
                                    isMatch: false
                                  }
                                };
                              }

                              if (uLvl.bedrooms !== sBeds) {
                                diffs.push(`Beds: ${uLvl.bedrooms} vs ${sBeds}`);
                              }
                              if (uLvl.totalBaths !== sTotalBaths) {
                                diffs.push(`Baths: ${uLvl.totalBaths} vs ${sTotalBaths}`);
                              }
                              if (uLvl.areaSqft !== null && sketchAreaNum !== null && Math.abs(uLvl.areaSqft - sketchAreaNum) > 1) {
                                diffs.push(`Area: ${uLvl.areaSqft.toLocaleString()} vs ${sketchAreaNum.toLocaleString()} Sq Ft`);
                              }

                              const status = diffs.length === 0
                                ? {
                                    label: 'Level Match',
                                    detail: `${uLvl.bedrooms} Bed, ${uLvl.totalBaths} Bath${sketchAreaNum !== null ? `, ${sketchAreaNum.toLocaleString()} Sq Ft` : ''} match`,
                                    color: '#15803d',
                                    bg: '#dcfce7',
                                    border: '#bbf7d0',
                                    isMatch: true
                                  }
                                : {
                                    label: 'Variance Detected',
                                    detail: diffs.join(' | '),
                                    color: '#b45309',
                                    bg: '#fef3c7',
                                    border: '#fde68a',
                                    isMatch: false
                                  };

                              return {
                                ...uLvl,
                                matchedKey,
                                sketchItems,
                                sBeds,
                                sFullBaths,
                                sHalfBaths,
                                sTotalBaths,
                                sketchAreaNum,
                                status
                              };
                            });

                            // Include any extra sketch levels that weren't matched (skip generic 1st Floor if Level 1 was already matched)
                            const hasLevel1Matched = levelRows.some(r => r.canonicalKey === 'level_1' && r.matchedKey);
                            sketchLevelKeys.forEach((sKey) => {
                              if (matchedSketchKeys.has(sKey)) return;
                              if (hasLevel1Matched && normalizeLevelKey(sKey) === 'level_1') return;
                              const sketchItems = roomLevels[sKey] || [];
                              const sBeds = sketchItems.filter(it => it.category === 'bedrooms').length;
                              const sBathItems = sketchItems.filter(it => it.category === 'bathrooms');
                              const sFullBaths = sBathItems.filter(it => it.standard_name !== 'Half Bath' && !/half|1\/2|0\.5/i.test(it.label || '')).length;
                              const sHalfBaths = sBathItems.filter(it => it.standard_name === 'Half Bath' || /half|1\/2|0\.5/i.test(it.label || '')).length;
                              const sTotalBaths = sFullBaths + (0.5 * sHalfBaths);

                              levelRows.push({
                                level: sKey,
                                grade: '—',
                                finish: '—',
                                areaSqft: null,
                                areaRaw: '—',
                                roomSummaryRaw: '',
                                items: [],
                                bedrooms: 0,
                                fullBaths: 0,
                                halfBaths: 0,
                                totalBaths: 0,
                                matchedKey: sKey,
                                sketchItems,
                                sBeds,
                                sFullBaths,
                                sHalfBaths,
                                sTotalBaths,
                                sketchAreaNum: null,
                                status: {
                                  label: 'Sketch Only',
                                  detail: `${sKey} present in Sketch but not in Unit Interior`,
                                  color: '#475569',
                                  bg: '#f1f5f9',
                                  border: '#cbd5e1',
                                  isMatch: false
                                }
                              });
                            });

                            const allLevelsMatched = levelRows.length > 0 && levelRows.every(r => r.status.isMatch);

                            return (
                              <Paper
                                variant="outlined"
                                sx={{
                                  p: 2,
                                  mb: 2.5,
                                  borderRadius: 2,
                                  bgcolor: '#ffffff',
                                  borderColor: '#e2e8f0',
                                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                                }}
                              >
                                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }} flexWrap="wrap" gap={1}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <LayersIcon fontSize="small" sx={{ color: '#0284c7' }} />
                                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0f172a' }}>
                                      Level & Room Detail Comparison: Unit Interior vs Building Sketch
                                    </Typography>
                                  </Box>
                                  <Chip
                                    label={allLevelsMatched ? 'All Levels Match' : 'Level Cross-Reference'}
                                    size="small"
                                    icon={allLevelsMatched ? <CheckCircleIcon sx={{ fontSize: '13px !important', color: '#16a34a !important' }} /> : undefined}
                                    sx={{
                                      fontWeight: 700,
                                      fontSize: '0.72rem',
                                      bgcolor: allLevelsMatched ? '#dcfce7' : '#f1f5f9',
                                      color: allLevelsMatched ? '#15803d' : '#475569',
                                      border: allLevelsMatched ? '1px solid #bbf7d0' : '1px solid #e2e8f0'
                                    }}
                                  />
                                </Stack>

                                <TableContainer>
                                  <Table size="small">
                                    <TableHead sx={{ bgcolor: '#f8fafc' }}>
                                      <TableRow>
                                        <TableCell sx={{ fontWeight: 700, width: '14%' }}>Level in Unit</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '13%' }}>Unit Interior Area</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '13%' }}>Sketch Area</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '24%' }}>Unit Interior Room Summary</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '24%' }}>Building Sketch Rooms</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '12%' }}>Status</TableCell>
                                      </TableRow>
                                    </TableHead>
                                    <TableBody>
                                      {levelRows.map((lr, lrIdx) => (
                                        <TableRow key={lrIdx} hover>
                                          <TableCell sx={{ verticalAlign: 'top' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#0f172a' }}>
                                              {lr.level}
                                            </Typography>
                                            {(lr.grade !== '—' || lr.finish !== '—') && (
                                              <Typography variant="caption" sx={{ color: '#64748b', fontSize: '0.68rem', display: 'block' }}>
                                                {[lr.grade, lr.finish].filter(Boolean).join(' · ')}
                                              </Typography>
                                            )}
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'top' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                                              {lr.areaSqft !== null ? `${lr.areaSqft.toLocaleString()} Sq Ft` : (lr.areaRaw || '—')}
                                            </Typography>
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'top' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                                              {lr.sketchAreaNum !== null ? `${lr.sketchAreaNum.toLocaleString()} Sq Ft` : '—'}
                                            </Typography>
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'top' }}>
                                            {lr.roomSummaryRaw ? (
                                              <>
                                                <Typography variant="caption" sx={{ fontWeight: 700, color: '#1e293b', display: 'block', mb: 0.5 }}>
                                                  {lr.bedrooms} Bed · {lr.fullBaths} Full{lr.halfBaths > 0 ? `, ${lr.halfBaths} Half` : ''} Bath
                                                </Typography>
                                                <Typography variant="caption" sx={{ color: '#475569', fontSize: '0.7rem', display: 'block' }}>
                                                  {lr.roomSummaryRaw}
                                                </Typography>
                                              </>
                                            ) : (
                                              <Typography variant="caption" sx={{ color: '#94a3b8' }}>—</Typography>
                                            )}
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'top' }}>
                                            {lr.sketchItems.length > 0 ? (
                                              <>
                                                <Typography variant="caption" sx={{ fontWeight: 700, color: '#1e293b', display: 'block', mb: 0.5 }}>
                                                  {lr.sBeds} Bed · {lr.sFullBaths} Full{lr.sHalfBaths > 0 ? `, ${lr.sHalfBaths} Half` : ''} Bath ({lr.matchedKey})
                                                </Typography>
                                                <Stack direction="row" flexWrap="wrap" gap={0.4}>
                                                  {lr.sketchItems.map((si, sItmIdx) => (
                                                    <Chip
                                                      key={sItmIdx}
                                                      label={si.label}
                                                      size="small"
                                                      sx={{ fontSize: '0.66rem', height: 20, bgcolor: '#f8fafc', border: '1px solid #e2e8f0' }}
                                                    />
                                                  ))}
                                                </Stack>
                                              </>
                                            ) : (
                                              <Typography variant="caption" sx={{ color: '#94a3b8' }}>Not labeled on sketch</Typography>
                                            )}
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'top' }}>
                                            <Tooltip title={lr.status.detail || ''} arrow>
                                              <Chip
                                                label={lr.status.label}
                                                size="small"
                                                sx={{
                                                  fontWeight: 700,
                                                  fontSize: '0.7rem',
                                                  bgcolor: lr.status.bg,
                                                  color: lr.status.color,
                                                  border: `1px solid ${lr.status.border}`
                                                }}
                                              />
                                            </Tooltip>
                                          </TableCell>
                                        </TableRow>
                                      ))}
                                    </TableBody>
                                  </Table>
                                </TableContainer>
                              </Paper>
                            );
                          })()}

                          {/* Form 1025 Multi-Unit Breakdown (Unit #1 .. Unit #4) */}
                          {(() => {
                            const impSec = data?.IMPROVEMENTS || allData?.IMPROVEMENTS || data?.Improvements || allData?.Improvements || {};
                            const sgSubj = data?.SALES_GRID?.Subject || data?.SALES_GRID?.SUBJECT || allData?.SALES_GRID?.Subject || allData?.SALES_GRID?.SUBJECT || {};
                            const rentSec = data?.SUBJECT_RENT_SCHEDULE || data?.['Single Family Rent Schedule'] || data?.SINGLE_FAMILY_RENT_SCHEDULE || data?.RENT_SCHEDULE_GRID?.Subject || data?.['Comparable Rental Data']?.Subject || allData?.SUBJECT_RENT_SCHEDULE || allData?.['Single Family Rent Schedule'] || {};

                            const getUVal = (obj, keys) => {
                              if (!obj || typeof obj !== 'object') return '';
                              for (const k of keys) {
                                const v = obj[k];
                                if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
                              }
                              return '';
                            };

                            const units = [];
                            for (let u = 1; u <= 4; u++) {
                              const impRooms = getUVal(impSec, [`Unit # ${u} Rooms`, `Unit #${u} Rooms`, `Unit ${u} Rooms`, `Unit ${u} Total Rooms`]) || getUVal(data, [`Unit # ${u} Rooms`, `Unit #${u} Rooms`]);
                              const impBeds = getUVal(impSec, [`Unit # ${u} Bedroom(s)`, `Unit #${u} Bedroom(s)`, `Unit # ${u} Bedrooms`, `Unit ${u} Bedrooms`]) || getUVal(data, [`Unit # ${u} Bedroom(s)`, `Unit #${u} Bedroom(s)`]);
                              const impBaths = getUVal(impSec, [`Unit # ${u} Bath(s)`, `Unit #${u} Bath(s)`, `Unit # ${u} Baths`, `Unit ${u} Baths`]) || getUVal(data, [`Unit # ${u} Bath(s)`, `Unit #${u} Bath(s)`]);
                              const impGla = getUVal(impSec, [`Unit # ${u} GLA`, `Unit #${u} GLA`, `Unit ${u} GLA`]) || getUVal(data, [`Unit # ${u} GLA`, `Unit #${u} GLA`]);

                              const sgRooms = getUVal(sgSubj, [`Unit Breakdown Tot Unit # ${u}`, `Unit Breakdown Tot Unit #${u}`, `Unit ${u} Total Rooms`]);
                              const sgBeds = getUVal(sgSubj, [`Unit Breakdown Br Unit # ${u}`, `Unit Breakdown Br Unit #${u}`, `Unit ${u} Bedrooms`]);
                              const sgBaths = getUVal(sgSubj, [`Unit Breakdown Ba Unit # ${u}`, `Unit Breakdown Ba Unit #${u}`, `Unit ${u} Baths`]);

                              const rentRooms = getUVal(rentSec, [`Unit Breakdown Rm Count Tot Unit # ${u}`, `Unit Breakdown Tot Unit # ${u}`]) || getUVal(data, [`Unit Breakdown Rm Count Tot Unit # ${u}`]);
                              const rentBeds = getUVal(rentSec, [`Unit Breakdown Rm Count Br Unit # ${u}`, `Unit Breakdown Br Unit # ${u}`]) || getUVal(data, [`Unit Breakdown Rm Count Br Unit # ${u}`]);
                              const rentBaths = getUVal(rentSec, [`Unit Breakdown Rm Count Ba Unit # ${u}`, `Unit Breakdown Ba Unit # ${u}`]) || getUVal(data, [`Unit Breakdown Rm Count Ba Unit # ${u}`]);
                              const rentGla = getUVal(rentSec, [`Unit Breakdown Size Unit # ${u}`]) || getUVal(data, [`Unit Breakdown Size Unit # ${u}`]);
                              const rentAmt = getUVal(rentSec, [`Unit Breakdown Monthly Rent Unit # ${u}`]) || getUVal(data, [`Unit Breakdown Monthly Rent Unit # ${u}`]);

                              const hasAny = impRooms || impBeds || impBaths || impGla || sgRooms || sgBeds || sgBaths || rentRooms || rentBeds || rentBaths || rentGla || rentAmt;
                              if (!hasAny) continue;

                              // Match any sketch level labeled with "Unit #u" or "Unit u"
                              const unitTagRegex = new RegExp(`\\bunit\\s*#?\\s*${u}\\b`, 'i');
                              const matchedLevels = Object.entries(roomLevels || {})
                                .filter(([, items]) => Array.isArray(items) && items.some(it => unitTagRegex.test(String(it?.label || ''))))
                                .map(([lvl]) => lvl);

                              // Compute Building Sketch metrics for this unit from matchedLevels & effectiveAreaList
                              const computeUnitSketchMetrics = (lvls) => {
                                const unitSketchItems = lvls.flatMap(lvl => Array.isArray(roomLevels?.[lvl]) ? roomLevels[lvl] : []);
                                const sBeds = unitSketchItems.filter(it => it?.category === 'bedrooms').length;
                                const sBathItems = unitSketchItems.filter(it => it?.category === 'bathrooms');
                                const sFullBaths = sBathItems.filter(it => it?.standard_name !== 'Half Bath' && !/half|1\/2|0\.5/i.test(it?.label || '')).length;
                                const sHalfBaths = sBathItems.filter(it => it?.standard_name === 'Half Bath' || /half|1\/2|0\.5/i.test(it?.label || '')).length;
                                const sBaths = sHalfBaths > 0 ? `${sFullBaths}.${sHalfBaths}` : (sFullBaths > 0 ? `${sFullBaths}` : '');

                                const nonTotalAreas = (effectiveAreaList || []).filter(ar => !ar?.isTotalGLA && !/^total\b/i.test((ar?.name || '').trim()));
                                let sketchAreaSum = 0;
                                let hasSketchArea = false;
                                lvls.forEach((lvl) => {
                                  const lvlLower = String(lvl || '').trim().toLowerCase();
                                  const matchedAreaObj =
                                    nonTotalAreas.find(ar => (ar?.name || '').trim().toLowerCase() === lvlLower) ||
                                    nonTotalAreas.find(ar => normalizeLevelKey(ar?.name) === normalizeLevelKey(lvl));
                                  const areaVal = matchedAreaObj ? (parseNumericValue(matchedAreaObj.sqft) ?? parseNumericValue(matchedAreaObj.area)) : null;
                                  if (areaVal !== null && !isNaN(areaVal)) {
                                    sketchAreaSum += areaVal;
                                    hasSketchArea = true;
                                  }
                                });
                                return {
                                  sketchBeds: sBeds > 0 ? String(sBeds) : '',
                                  sketchBaths: sBaths,
                                  sketchGla: hasSketchArea ? String(Math.round(sketchAreaSum)) : ''
                                };
                              };
                              const { sketchBeds, sketchBaths, sketchGla } = computeUnitSketchMetrics(matchedLevels);

                              // Match extracted subject photos labeled for this unit (e.g., "Unit #1", "Unit 1", "U1")
                              const allUnitSourcePhotos =
                                allData?.EXTRACTED_PHOTOS || data?.EXTRACTED_PHOTOS ||
                                allData?.extracted_photos || data?.extracted_photos ||
                                allData?.clean_data?.EXTRACTED_PHOTOS || data?.clean_data?.EXTRACTED_PHOTOS || [];
                              const unitPhotoRegex = new RegExp(`(?:\\bunit\\s*#?\\s*${u}\\b|\\bU${u}\\b)`, 'i');
                              const unitPhotos = Array.isArray(allUnitSourcePhotos)
                                ? allUnitSourcePhotos.filter((p) => {
                                    if (!p || typeof p !== 'object') return false;
                                    const cat = String(p.category || '').toLowerCase();
                                    if (cat.includes('comparable') || cat.includes('rental') || cat.includes('map') || cat.includes('sketch')) {
                                      return false;
                                    }
                                    const txt = [p.caption, p.label, p.room_type, p.title].filter(Boolean).join(' ');
                                    return unitPhotoRegex.test(txt);
                                  })
                                : [];

                              const checkMatch = (a, b) => !a || !b || parseFloat(String(a).replace(/,/g, '')) === parseFloat(String(b).replace(/,/g, ''));
                              const isConsistent =
                                checkMatch(impRooms, sgRooms) &&
                                checkMatch(impRooms, rentRooms) &&
                                checkMatch(impBeds, sgBeds) &&
                                checkMatch(impBeds, rentBeds) &&
                                checkMatch(impBaths, sgBaths) &&
                                checkMatch(impBaths, rentBaths) &&
                                checkMatch(impGla, rentGla);

                              units.push({
                                u,
                                impRooms, impBeds, impBaths, impGla,
                                sgRooms, sgBeds, sgBaths,
                                rentRooms, rentBeds, rentBaths, rentGla, rentAmt,
                                matchedLevels,
                                sketchBeds,
                                sketchBaths,
                                sketchGla,
                                unitPhotos,
                                isConsistent,
                                _recomputeSketch: computeUnitSketchMetrics
                              });
                            }

                            if (units.length === 0) return null;

                            // Assign unclaimed above-grade sketch levels (e.g. Level 2 in a 2nd+3rd Floor Duplex unit)
                            const claimedLevels = new Set(units.flatMap(un => un.matchedLevels));
                            const unclaimedAboveGradeLevels = Object.keys(roomLevels || {}).filter(lvl => {
                              if (claimedLevels.has(lvl)) return false;
                              return !/(basement|lower\s*level|below\s*grade|garage|exterior|outdoor|porch|deck|patio|attic)/i.test(lvl);
                            });
                            if (unclaimedAboveGradeLevels.length > 0) {
                              const nonTotalAreas = (effectiveAreaList || []).filter(ar => !ar?.isTotalGLA && !/^total\b/i.test((ar?.name || '').trim()));
                              const getLvlArea = (lvl) => {
                                const lvlLower = String(lvl || '').trim().toLowerCase();
                                const m =
                                  nonTotalAreas.find(ar => (ar?.name || '').trim().toLowerCase() === lvlLower) ||
                                  nonTotalAreas.find(ar => normalizeLevelKey(ar?.name) === normalizeLevelKey(lvl));
                                return m ? (parseNumericValue(m.sqft) ?? parseNumericValue(m.area) ?? 0) : 0;
                              };
                              units.forEach(un => {
                                const targetGla = parseNumericValue(un.impGla) ?? parseNumericValue(un.rentGla) ?? 0;
                                let curSketchGla = parseNumericValue(un.sketchGla) ?? 0;
                                if (targetGla > curSketchGla + 10) {
                                  const toAdd = [];
                                  for (let i = 0; i < unclaimedAboveGradeLevels.length; i++) {
                                    const cand = unclaimedAboveGradeLevels[i];
                                    const candArea = getLvlArea(cand);
                                    if (candArea > 0 && curSketchGla + candArea <= targetGla + 25) {
                                      toAdd.push(cand);
                                      curSketchGla += candArea;
                                    }
                                  }
                                  if (toAdd.length > 0) {
                                    un.matchedLevels = [...un.matchedLevels, ...toAdd];
                                    toAdd.forEach(c => {
                                      const idx = unclaimedAboveGradeLevels.indexOf(c);
                                      if (idx !== -1) unclaimedAboveGradeLevels.splice(idx, 1);
                                    });
                                    const updated = un._recomputeSketch(un.matchedLevels);
                                    un.sketchBeds = updated.sketchBeds;
                                    un.sketchBaths = updated.sketchBaths;
                                    un.sketchGla = updated.sketchGla;
                                  }
                                }
                              });
                            }

                            const sumMetric = (key) => units.reduce((acc, it) => {
                              const n = parseFloat(String(it[key] || '').replace(/,/g, ''));
                              return acc + (isNaN(n) ? 0 : n);
                            }, 0);

                            const totalImpRooms = sumMetric('impRooms');
                            const totalImpBeds = sumMetric('impBeds');
                            const totalImpBaths = sumMetric('impBaths');
                            const totalImpGla = sumMetric('impGla');
                            const totalSketchBeds = sumMetric('sketchBeds');
                            const totalSketchBaths = sumMetric('sketchBaths');
                            const totalSketchGla = sumMetric('sketchGla');

                            const fmtUnitSummary = (r, br, ba, gla, rent) => {
                              const parts = [];
                              if (r) parts.push(`${r} Rooms`);
                              if (br) parts.push(`${br} Bed`);
                              if (ba) parts.push(`${ba} Bath`);
                              if (gla) parts.push(`${Number(String(gla).replace(/,/g, '')).toLocaleString()} Sq Ft`);
                              if (rent) parts.push(`$${String(rent).replace(/^\$/, '')}/mo`);
                              return parts.length > 0 ? parts.join(' · ') : '—';
                            };

                            return (
                              <Paper
                                variant="outlined"
                                sx={{
                                  p: 2,
                                  mb: 2.5,
                                  borderRadius: 2,
                                  bgcolor: '#ffffff',
                                  borderColor: '#e2e8f0',
                                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                                }}
                              >
                                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }} flexWrap="wrap" gap={1}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <LayersIcon fontSize="small" sx={{ color: '#0284c7' }} />
                                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0f172a' }}>
                                      Form 1025 Unit-by-Unit Breakdown ({units.length} Unit{units.length > 1 ? 's' : ''})
                                    </Typography>
                                  </Box>
                                  <Chip
                                    label={units.every(x => x.isConsistent) ? 'All Units Consistent' : 'Unit Mismatch Detected'}
                                    size="small"
                                    sx={{
                                      fontWeight: 700,
                                      fontSize: '0.72rem',
                                      bgcolor: units.every(x => x.isConsistent) ? '#dcfce7' : '#fef3c7',
                                      color: units.every(x => x.isConsistent) ? '#15803d' : '#b45309',
                                      border: units.every(x => x.isConsistent) ? '1px solid #bbf7d0' : '1px solid #fde68a'
                                    }}
                                  />
                                </Stack>

                                <TableContainer>
                                  <Table size="small">
                                    <TableHead sx={{ bgcolor: '#f8fafc' }}>
                                      <TableRow>
                                        <TableCell sx={{ fontWeight: 700, width: '12%' }}>Unit</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '20%' }}>Improvements Section</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '16%' }}>Sales Grid (Subject)</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '16%' }}>Rent Schedule</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '16%', color: '#0284c7' }}>Building Sketch</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '12%' }}>Photo Addendum (Labels)</TableCell>
                                        <TableCell sx={{ fontWeight: 700, width: '8%' }}>Status</TableCell>
                                      </TableRow>
                                    </TableHead>
                                    <TableBody>
                                      {units.map((un) => (
                                        <TableRow key={un.u} hover>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#0f172a' }}>
                                              Unit #{un.u}
                                            </Typography>
                                            {un.matchedLevels.length > 0 && (
                                              <Typography variant="caption" sx={{ color: '#0284c7', fontWeight: 600, display: 'block' }}>
                                                Sketch: {un.matchedLevels.join(', ')}
                                              </Typography>
                                            )}
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#1e293b' }}>
                                              {fmtUnitSummary(un.impRooms, un.impBeds, un.impBaths, un.impGla, '')}
                                            </Typography>
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                                              {fmtUnitSummary(un.sgRooms, un.sgBeds, un.sgBaths, '', '')}
                                            </Typography>
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                                              {fmtUnitSummary(un.rentRooms, un.rentBeds, un.rentBaths, un.rentGla, un.rentAmt)}
                                            </Typography>
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#0369a1' }}>
                                              {fmtUnitSummary('', un.sketchBeds, un.sketchBaths, un.sketchGla, '')}
                                            </Typography>
                                            {un.matchedLevels.length > 0 && (
                                              <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                                                {un.matchedLevels.join(', ')}
                                              </Typography>
                                            )}
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            {un.unitPhotos.length > 0 ? (
                                              <Tooltip title={`Click to view ${un.unitPhotos.length} photo(s) for Unit #${un.u}`} arrow>
                                                <Box
                                                  role="button"
                                                  tabIndex={0}
                                                  onClick={() => setSelectedRoomPhotosModal({
                                                    title: `Unit #${un.u} — Photo Addendum`,
                                                    subtitle: `${un.unitPhotos.length} Photo${un.unitPhotos.length === 1 ? '' : 's'}`,
                                                    photos: un.unitPhotos
                                                  })}
                                                  onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                      e.preventDefault();
                                                      setSelectedRoomPhotosModal({
                                                        title: `Unit #${un.u} — Photo Addendum`,
                                                        subtitle: `${un.unitPhotos.length} Photo${un.unitPhotos.length === 1 ? '' : 's'}`,
                                                        photos: un.unitPhotos
                                                      });
                                                    }
                                                  }}
                                                  sx={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 0.6,
                                                    cursor: 'pointer',
                                                    px: 1,
                                                    py: 0.4,
                                                    ml: -1,
                                                    borderRadius: 1.5,
                                                    transition: 'all 0.15s ease',
                                                    '&:hover': {
                                                      bgcolor: '#eef2ff',
                                                      boxShadow: 'inset 0 0 0 1px #c7d2fe'
                                                    }
                                                  }}
                                                >
                                                  <Typography variant="body2" sx={{ fontWeight: 700, color: '#4338ca', textDecoration: 'underline', textDecorationStyle: 'dotted', textUnderlineOffset: '3px' }}>
                                                    {un.unitPhotos.length} Photo{un.unitPhotos.length === 1 ? '' : 's'}
                                                  </Typography>
                                                  <PhotoLibraryIcon sx={{ fontSize: 14, color: '#6366f1' }} />
                                                </Box>
                                              </Tooltip>
                                            ) : (
                                              <Typography variant="body2" sx={{ color: '#94a3b8' }}>—</Typography>
                                            )}
                                          </TableCell>
                                          <TableCell sx={{ verticalAlign: 'middle' }}>
                                            <Chip
                                              label={un.isConsistent ? 'Match' : 'Check'}
                                              size="small"
                                              sx={{
                                                fontWeight: 700,
                                                fontSize: '0.7rem',
                                                bgcolor: un.isConsistent ? '#dcfce7' : '#fee2e2',
                                                color: un.isConsistent ? '#15803d' : '#b91c1c',
                                                border: un.isConsistent ? '1px solid #bbf7d0' : '1px solid #fecaca'
                                              }}
                                            />
                                          </TableCell>
                                        </TableRow>
                                      ))}
                                      {units.length > 1 && (totalImpRooms > 0 || totalImpGla > 0) && (
                                        <TableRow sx={{ bgcolor: '#f8fafc' }}>
                                          <TableCell sx={{ fontWeight: 700, color: '#0f172a' }}>Total ({units.length} Units)</TableCell>
                                          <TableCell sx={{ fontWeight: 700, color: '#0f172a' }}>
                                            {fmtUnitSummary(
                                              totalImpRooms || '',
                                              totalImpBeds || '',
                                              totalImpBaths || '',
                                              totalImpGla || '',
                                              ''
                                            )}
                                          </TableCell>
                                          <TableCell colSpan={2} />
                                          <TableCell sx={{ fontWeight: 700, color: '#0369a1' }}>
                                            {fmtUnitSummary(
                                              '',
                                              totalSketchBeds || '',
                                              totalSketchBaths || '',
                                              totalSketchGla || '',
                                              ''
                                            )}
                                          </TableCell>
                                          <TableCell colSpan={2} />
                                        </TableRow>
                                      )}
                                    </TableBody>
                                  </Table>
                                </TableContainer>
                              </Paper>
                            );
                          })()}

                          {/* Detected Room & Feature Labels AND GLA Section */}
                          <Box sx={{ mt: 2.5, pt: 2, borderTop: '1px solid #e2e8f0' }}>
                            {/* SECTION A: DETECTED ROOM & FEATURE LABELS */}
                            <Box sx={{ mb: 2.5 }}>
                              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }} flexWrap="wrap" gap={1}>
                                <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                  <RoomIcon fontSize="small" sx={{ color: '#4f46e5' }} /> Detected Room & Feature Labels:
                                </Typography>
                                <Chip
                                  label={`${roomLabels.length} Detected Labels`}
                                  size="small"
                                  sx={{ fontWeight: 700, fontSize: '0.72rem', bgcolor: '#e0e7ff', color: '#3730a3', border: '1px solid #c7d2fe' }}
                                />
                              </Stack>

                              {/* Layout By Level / Floor breakdown */}
                              {Object.keys(roomLevels).length > 0 ? (
                                <Stack spacing={1}>
                                  {Object.entries(roomLevels).map(([levelName, items], lIdx) => (
                                    <Paper key={lIdx} variant="outlined" sx={{ p: 1.25, bgcolor: '#ffffff', borderRadius: 1.5, borderColor: '#e2e8f0' }}>
                                      <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" gap={0.75}>
                                        <Chip
                                          label={levelName}
                                          size="small"
                                          sx={{ fontWeight: 700, bgcolor: '#0f172a', color: '#ffffff' }}
                                        />
                                        {items.map((item, itmIdx) => {
                                          const theme = ROOM_THEMES[item.category] || DEFAULT_ROOM_THEME;
                                          return (
                                            <Chip
                                              key={itmIdx}
                                              icon={getRoomIconComponent(item.category)}
                                              label={item.label}
                                              size="small"
                                              sx={{
                                                bgcolor: theme.bg,
                                                color: theme.color,
                                                border: `1px solid ${theme.border}`,
                                                fontWeight: 600,
                                                '& .MuiChip-icon': { color: `${theme.color} !important`, fontSize: '14px' }
                                              }}
                                            />
                                          );
                                        })}
                                      </Stack>
                                    </Paper>
                                  ))}
                                </Stack>
                              ) : (
                                <Paper variant="outlined" sx={{ p: 1.5, bgcolor: '#ffffff', borderRadius: 1.5, borderColor: '#e2e8f0' }}>
                                  <Stack direction="row" spacing={0.75} flexWrap="wrap" gap={0.75}>
                                    {roomLabels.map((lbl, rIdx) => {
                                      const theme = getRoomTheme(null, lbl);
                                      const classified = classifyRoomLabel(lbl);
                                      return (
                                        <Chip
                                          key={rIdx}
                                          icon={getRoomIconComponent(classified.category)}
                                          label={lbl}
                                          size="small"
                                          sx={{
                                            bgcolor: theme.bg,
                                            color: theme.color,
                                            border: `1px solid ${theme.border}`,
                                            fontWeight: 600,
                                            '& .MuiChip-icon': { color: `${theme.color} !important`, fontSize: '14px' }
                                          }}
                                        />
                                      );
                                    })}
                                  </Stack>
                                </Paper>
                              )}
                            </Box>

                            {/* SECTION B: GROSS LIVING AREA (GLA) & AREA CALCULATIONS */}
                            <Box sx={{ mt: 2, pt: 2, borderTop: '1px dashed #cbd5e1' }}>
                              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }} flexWrap="wrap" gap={1}>
                                <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                  <ArchitectureIcon fontSize="small" sx={{ color: '#059669' }} /> Gross Living Area (GLA) & Area Calculations:
                                </Typography>
                                <Stack direction="row" spacing={1} alignItems="center">
                                  {effectiveGLA && (
                                    <Chip
                                      label={`${Number(effectiveGLA).toLocaleString()} Sq Ft Total Finished GLA`}
                                      size="small"
                                      sx={{ bgcolor: '#ecfdf5', color: '#047857', fontWeight: 700, border: '1px solid #a7f3d0' }}
                                    />
                                  )}
                                  <Chip
                                    label="ANSI Z765 Standard"
                                    size="small"
                                    variant="outlined"
                                    sx={{ fontWeight: 600, fontSize: '0.68rem', color: '#475569', borderColor: '#cbd5e1' }}
                                  />
                                </Stack>
                              </Stack>

                              {/* Area Calculations Breakdown Table */}
                              {effectiveAreaList.length > 0 ? (
                                <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 1.5, overflow: 'hidden', bgcolor: '#ffffff', borderColor: '#e2e8f0' }}>
                                  <Table size="small">
                                    <TableHead sx={{ bgcolor: '#f8fafc' }}>
                                      <TableRow>
                                        <TableCell sx={{ fontWeight: 700, color: '#475569', py: 0.75 }}>Area Level / Section</TableCell>
                                        <TableCell sx={{ fontWeight: 700, color: '#475569', py: 0.75 }}>Calculated Square Footage</TableCell>
                                        <TableCell sx={{ fontWeight: 700, color: '#475569', py: 0.75 }}>Category</TableCell>
                                      </TableRow>
                                    </TableHead>
                                    <TableBody>
                                      {effectiveAreaList.map((ar, aIdx) => {
                                        const nm = (ar.name || '').toLowerCase();
                                        const isBsmt = nm.includes('basement');
                                        const isGar = nm.includes('garage') || nm.includes('car');
                                        const isPorch = nm.includes('porch') || nm.includes('patio') || nm.includes('balcony') || nm.includes('deck');

                                        const catLabel = ar.isTotalGLA
                                          ? 'Total Finished GLA'
                                          : ar.isGLA
                                            ? 'Finished Living Area (GLA)'
                                            : isBsmt
                                              ? 'Basement (Non-GLA)'
                                              : isGar
                                                ? 'Garage (Non-GLA)'
                                                : isPorch
                                                  ? 'Outdoor / Porch (Non-GLA)'
                                                  : 'Non-Living Area';

                                        const catBg = ar.isTotalGLA ? '#dcfce7' : ar.isGLA ? '#e0f2fe' : isBsmt ? '#f8fafc' : '#f1f5f9';
                                        const catColor = ar.isTotalGLA ? '#166534' : ar.isGLA ? '#0369a1' : isBsmt ? '#334155' : '#475569';
                                        const catBorder = ar.isTotalGLA ? '#bbf7d0' : ar.isGLA ? '#bae6fd' : '#cbd5e1';

                                        return (
                                          <TableRow key={aIdx} hover sx={{ bgcolor: ar.isTotalGLA ? '#f0fdf4' : 'inherit' }}>
                                            <TableCell sx={{ fontWeight: ar.isTotalGLA ? 700 : 600, color: ar.isTotalGLA ? '#166534' : '#1e293b', py: 0.75 }}>
                                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                                {ar.isTotalGLA ? (
                                                  <CheckCircleIcon sx={{ fontSize: 16, color: '#16a34a' }} />
                                                ) : isGar ? (
                                                  <GarageIcon sx={{ fontSize: 16, color: '#64748b' }} />
                                                ) : isBsmt ? (
                                                  <LayersIcon sx={{ fontSize: 16, color: '#475569' }} />
                                                ) : isPorch ? (
                                                  <HomeIcon sx={{ fontSize: 16, color: '#0284c7' }} />
                                                ) : (
                                                  <ArchitectureIcon sx={{ fontSize: 16, color: '#059669' }} />
                                                )}
                                                {ar.name}
                                              </Box>
                                            </TableCell>
                                            <TableCell sx={{ fontWeight: 700, color: ar.isTotalGLA ? '#15803d' : '#0f172a', py: 0.75 }}>
                                              {ar.area || (ar.sqft ? `${Number(ar.sqft).toLocaleString()} Sq Ft` : '—')}
                                            </TableCell>
                                            <TableCell sx={{ py: 0.75 }}>
                                              <Chip
                                                label={catLabel}
                                                size="small"
                                                sx={{
                                                  fontSize: '0.68rem',
                                                  fontWeight: 700,
                                                  bgcolor: catBg,
                                                  color: catColor,
                                                  border: `1px solid ${catBorder}`
                                                }}
                                              />
                                            </TableCell>
                                          </TableRow>
                                        );
                                      })}
                                    </TableBody>
                                  </Table>
                                </TableContainer>
                              ) : (
                                <Paper variant="outlined" sx={{ p: 1.5, bgcolor: '#f0fdf4', borderRadius: 1.5, borderColor: '#bbf7d0' }}>
                                  <Typography variant="body2" sx={{ fontWeight: 600, color: '#166534' }}>
                                    Total Finished Above Grade GLA: {effectiveGLA ? `${Number(effectiveGLA).toLocaleString()} Sq Ft` : 'Refer to Improvements'}
                                  </Typography>
                                </Paper>
                              )}
                            </Box>
                          </Box>
                        </Box>
                      )}

                      {/* Extracted Exterior Dimensions & Wall Lengths */}
                      {sketchItem.dimensions && sketchItem.dimensions.length > 0 && (
                        <Box sx={{ mb: 2 }}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, color: '#0f172a' }}>
                            Extracted Exterior Dimensions & Wall Lengths:
                          </Typography>
                          <Stack direction="row" spacing={0.75} flexWrap="wrap" gap={0.75}>
                            {sketchItem.dimensions.map((dim, dIdx) => (
                              <Chip
                                key={dIdx}
                                label={dim}
                                size="small"
                                sx={{ bgcolor: '#f1f5f9', color: '#334155', fontWeight: 700, border: '1px solid #cbd5e1' }}
                              />
                            ))}
                          </Stack>
                        </Box>
                      )}

                      {/* Sales Grid GLA Verification */}
                      {salesGridGLA && (
                        <Box sx={{ mt: 2, p: 1.5, borderRadius: 1.5, bgcolor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                          <Typography variant="caption" sx={{ color: '#166534', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <CheckCircleIcon fontSize="inherit" /> Sales Grid GLA Reference:
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600, color: '#14532d' }}>
                            Report Sales Grid GLA: {salesGridGLA} Sq Ft
                          </Typography>
                        </Box>
                      )}
                    </Paper>
                  </Grid>

                  {/* Right: Building Sketch Image Canvas */}
                  <Grid size={{ xs: 12, lg: 5 }}>
                    <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
                      <Box sx={{ position: 'relative' }}>
                        {(() => {
                          const rawSk = sketchItem.image_preview || '';
                          const hasRealSk = Boolean(rawSk && !String(rawSk).startsWith('data:image/svg+xml'));
                          if (!hasRealSk) {
                            return (
                              <Box sx={{ height: 420, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', bgcolor: '#f8fafc', color: '#64748b', gap: 1 }}>
                                <ArchitectureIcon sx={{ fontSize: 40, color: '#94a3b8' }} />
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>Image not present</Typography>
                              </Box>
                            );
                          }
                          return (
                            <>
                              <CardMedia
                                component="img"
                                height="420"
                                image={rawSk}
                                alt="Building Sketch Canvas"
                                sx={{ objectFit: 'contain', bgcolor: '#ffffff', cursor: 'pointer' }}
                                onClick={() => {
                                  setPreviewImage(rawSk);
                                  setRotation(0);
                                }}
                              />
                              <Box sx={{ position: 'absolute', top: 8, right: 8, bgcolor: 'rgba(0,0,0,0.6)', borderRadius: 1, px: 1, py: 0.5, color: '#fff', fontSize: '0.75rem' }}>
                                Click to Enlarge
                              </Box>
                            </>
                          );
                        })()}
                      </Box>
                      <CardContent sx={{ py: 1.5 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                          Page {sketchItem.page_number} - {sketchItem.sketch_type} Canvas
                        </Typography>
                      </CardContent>
                    </Card>
                  </Grid>
                </Grid>
              );
            })
          ) : (
            extractingStage === 'building_sketch' ? (
              <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', bgcolor: '#f8fafc', borderRadius: 2 }}>
                <CircularProgress size={32} sx={{ color: '#0284c7', mb: 1.5 }} />
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#0f172a' }}>
                  Extracting Building Sketch & Architectural Floor Plans...
                </Typography>
                <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>
                  Parsing room labels (Bedrooms, Baths, Kitchen, Garage), wall dimensions, and gross living area.
                </Typography>
              </Paper>
            ) : loading && !completedStages.has('building_sketch') ? (
              <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', bgcolor: '#f8fafc', borderRadius: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#475569' }}>
                  Building Sketch Extraction Queued (Stage 3/4)
                </Typography>
                <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>
                  Will extract automatically once Aerial Map completes.
                </Typography>
              </Paper>
            ) : (
              <Alert severity="info">
                No Building Sketch or Floor Plan pages detected in this file.
              </Alert>
            )
          )}
        </Stack>
      )}

      {/* TAB 3: RENTALS & OTHER MAPS */}
      {activeTab === 3 && (
        <Stack spacing={2.5}>
          {rentalMaps.length > 0 ? (
            rentalMaps.map((mapItem, rIdx) => {
              const rawSourceList = (mapItem.rentals && mapItem.rentals.length > 0)
                ? mapItem.rentals
                : (mapItem.comparables || []).filter(c => c.item_type === 'Rental' || /rental/i.test(mapItem.map_type || ''));

              const {
                sortedRows,
                rentalsCount
              } = buildProcessedExhibitsRows(rawSourceList, mapItem, scanResult, data, allData, true);

              return (
                <Grid container spacing={2.5} key={rIdx}>
                  {/* Left: Rentals & Subject Data Table */}
                  <Grid size={{ xs: 12, lg: 8 }}>
                    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }} flexWrap="wrap" gap={1}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, color: (rentalsCount > 0 && rentalsCount < 3) ? '#b91c1c' : '#1e293b', display: 'flex', alignItems: 'center', gap: 1 }}>
                          <span>{rentalsCount > 0 && rentalsCount < 3 ? '🔴' : '🟢'}</span> {mapItem.map_type || 'Rentals Map'} (Page {mapItem.page_number})
                        </Typography>
                        <Chip
                          label={
                            rentalsCount > 0 && rentalsCount < 3
                              ? `${rentalsCount} Rental Comparables Detected (Minimum 3 Required)`
                              : rentalsCount > 0
                              ? `${rentalsCount} Rental Comparables Detected`
                              : 'Exhibits Reference Map'
                          }
                          size="small"
                          color={rentalsCount > 0 && rentalsCount < 3 ? 'error' : 'success'}
                          variant="outlined"
                          sx={{
                            fontWeight: 600,
                            color: rentalsCount > 0 && rentalsCount < 3 ? '#dc2626' : '#16a34a',
                            borderColor: rentalsCount > 0 && rentalsCount < 3 ? '#fca5a5' : '#bbf7d0',
                            bgcolor: rentalsCount > 0 && rentalsCount < 3 ? '#fef2f2' : '#f0fdf4'
                          }}
                        />
                      </Stack>

                      {rentalsCount > 0 && rentalsCount < 3 && (
                        <Alert
                          severity="error"
                          sx={{
                            mb: 1.5,
                            py: 0.5,
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            border: '1px solid #fecaca',
                            backgroundColor: '#fef2f2',
                            color: '#991b1b',
                            '& .MuiAlert-icon': { color: '#dc2626' }
                          }}
                        >
                          Minimum 3 rental comparables are required in the report. Found only {rentalsCount}. Please verify in report.
                        </Alert>
                      )}

                      <TableContainer>
                        <Table size="small">
                          <TableHead sx={{ bgcolor: '#f8fafc' }}>
                            <TableRow>
                              <TableCell sx={{ fontWeight: 700, width: '10%' }}>Item</TableCell>
                              <TableCell sx={{ fontWeight: 700, width: '22%', color: '#047857' }}>Rental Schedule / Grid</TableCell>
                              <TableCell sx={{ fontWeight: 700, width: '22%', color: '#0369a1' }}>Rentals Map Pin</TableCell>
                              <TableCell sx={{ fontWeight: 700, width: '24%', color: '#4338ca' }}>Photo Addendum Data</TableCell>
                              <TableCell sx={{ fontWeight: 700, width: '11%' }}>Miles / Prox</TableCell>
                              <TableCell sx={{ fontWeight: 700, width: '11%' }}>Match Status</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {/* Subject Property Row */}
                            {mapItem.subject && (() => {
                              const subInfo = cleanPinAddress(mapItem.subject);
                              const subGrid = getSubjectGridData(data, allData);
                              const subPhoto = getSubjectPhotoData(allData, data);
                              const subGridStreet = subGrid.fullAddress || subGrid.street || '';
                              const subMapStreet = (subInfo.street && subInfo.street !== '(Address pin)') ? subInfo.street : (subInfo.fullAddress || '');
                              const subPhotoStreet = subPhoto?.address || '';

                              const gridMatchesMap = subGridStreet && subMapStreet ? compareAddresses(subGridStreet, subMapStreet).status === 'match' : false;
                              const gridMatchesPhoto = subGridStreet && subPhotoStreet ? compareAddresses(subGridStreet, subPhotoStreet).status === 'match' : false;
                              const mapMatchesPhoto = subMapStreet && subPhotoStreet ? compareAddresses(subMapStreet, subPhotoStreet).status === 'match' : false;
                              const isThreeWayMatch = gridMatchesMap && (subPhotoStreet ? (gridMatchesPhoto || mapMatchesPhoto) : true);
                              const subSubjectAddress = subPhoto?.address || subGrid.street || subGrid.fullAddress || subInfo.street || subInfo.fullAddress || 'Subject Property';

                              return (
                                <TableRow sx={{ bgcolor: '#fef2f2' }}>
                                  <TableCell sx={{ verticalAlign: 'middle' }}>
                                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.25, borderRadius: 1, bgcolor: '#fee2e2', color: '#991b1b', fontWeight: 700, fontSize: '0.75rem' }}>
                                      🔴 Subject
                                    </Box>
                                  </TableCell>
                                  <TableCell>
                                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#0f172a' }}>
                                      {subGrid.fullAddress || subGrid.street || '—'}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: '#047857', fontWeight: 600 }}>
                                      Form Subject / Rental Schedule
                                    </Typography>
                                  </TableCell>
                                  <TableCell>
                                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b' }}>
                                      {(subInfo.street && subInfo.street !== '(Address pin)') ? subInfo.street : (subGrid.street || subGrid.fullAddress || subPhoto?.address || 'Subject Property')}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                                      {subInfo.city ? `${subInfo.city}, ${subInfo.state} ${subInfo.zipcode}` : (subGrid.city ? `${subGrid.city}, ${subGrid.state} ${subGrid.zipcode}` : '—')}
                                    </Typography>
                                  </TableCell>
                                  <TableCell>
                                    {subPhoto ? (
                                      <Stack direction="row" spacing={1} alignItems="center">
                                        <Box
                                          onClick={() => {
                                            setPreviewImage(subPhoto.base64_preview);
                                            setRotation(0);
                                          }}
                                          sx={{
                                            width: 44,
                                            height: 34,
                                            borderRadius: 1,
                                            overflow: 'hidden',
                                            bgcolor: '#0f172a',
                                            cursor: 'pointer',
                                            flexShrink: 0,
                                            boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                                            transition: 'transform 0.15s',
                                            '&:hover': { transform: 'scale(1.08)' }
                                          }}
                                        >
                                          <img
                                            src={subPhoto.base64_preview}
                                            alt={subSubjectAddress}
                                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                          />
                                        </Box>
                                        <Box>
                                          <Typography
                                            variant="body2"
                                            onClick={() => {
                                              setPreviewImage(subPhoto.base64_preview);
                                              setRotation(0);
                                            }}
                                            sx={{ fontWeight: 700, color: '#0f172a', cursor: 'pointer', '&:hover': { color: '#0284c7' } }}
                                          >
                                            {subSubjectAddress}
                                          </Typography>
                                          <Typography variant="caption" sx={{ color: '#0369a1', fontWeight: 600, display: 'block' }}>
                                            {subPhoto.caption ? `${subPhoto.caption} • ` : 'Subject Front • '}Page {subPhoto.page} Exhibit Photo
                                          </Typography>
                                          {subGrid.city && !subSubjectAddress.toLowerCase().includes(subGrid.city.toLowerCase()) && (
                                            <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                                              {subGrid.city}, {subGrid.state} {subGrid.zipcode}
                                            </Typography>
                                          )}
                                        </Box>
                                      </Stack>
                                    ) : (
                                      <Box>
                                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b' }}>
                                          {subSubjectAddress}
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block' }}>
                                          Form Subject (No Photo Attached)
                                        </Typography>
                                      </Box>
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    <Chip
                                      label={`${subInfo.miles} mi (Base)`}
                                      size="small"
                                      sx={{ bgcolor: '#fee2e2', color: '#991b1b', fontWeight: 700, border: '1px solid #fecaca' }}
                                    />
                                  </TableCell>
                                  <TableCell>
                                    {isThreeWayMatch ? (
                                      <Chip
                                        label="3-Way Match"
                                        size="small"
                                        icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#16a34a !important' }} />}
                                        sx={{ bgcolor: '#dcfce7', color: '#15803d', fontWeight: 700, border: '1px solid #bbf7d0', fontSize: '0.72rem' }}
                                      />
                                    ) : gridMatchesMap ? (
                                      <Chip
                                        label="Grid ↔ Map"
                                        size="small"
                                        icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#16a34a !important' }} />}
                                        sx={{ bgcolor: '#dcfce7', color: '#15803d', fontWeight: 700, border: '1px solid #bbf7d0', fontSize: '0.72rem' }}
                                      />
                                    ) : gridMatchesPhoto ? (
                                      <Chip
                                        label="Grid ↔ Photo"
                                        size="small"
                                        icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#4338ca !important' }} />}
                                        sx={{ bgcolor: '#e0e7ff', color: '#3730a3', fontWeight: 700, border: '1px solid #c7d2fe', fontSize: '0.72rem' }}
                                      />
                                    ) : mapMatchesPhoto ? (
                                      <Chip
                                        label="Map ↔ Photo"
                                        size="small"
                                        icon={<CheckCircleIcon sx={{ fontSize: '13px !important', color: '#0284c7 !important' }} />}
                                        sx={{ bgcolor: '#e0f2fe', color: '#0369a1', fontWeight: 700, border: '1px solid #bae6fd', fontSize: '0.72rem' }}
                                      />
                                    ) : (
                                      <Chip
                                        label={subGridStreet && subMapStreet ? compareAddresses(subGridStreet, subMapStreet).label : 'Mismatch'}
                                        size="small"
                                        sx={{ bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700, border: '1px solid #fecaca', fontSize: '0.72rem' }}
                                      />
                                    )}
                                  </TableCell>
                                </TableRow>
                              );
                            })()}

                            {/* Rental Comparables Rows Sorted in Strict Ascending Order (1..N) */}
                            {sortedRows.map((rowItem, rowIdx) => {
                              const { pinInfo, photoComp, gridComp, displayStreet, badgeLabel } = rowItem;
                                const compInfo = pinInfo || {};
                                const safeGridComp = gridComp || {
                                  gridCompNum: null,
                                  gridCompLabel: '—',
                                  address: '—',
                                  proximity: '—',
                                  sale_price: '—',
                                  gla: '—',
                                  bed_bath: '—',
                                  site: '—',
                                  quality_age: '—',
                                  isRental: true,
                                  matchStatus: 'missing',
                                  matchLabel: 'Not in Grid'
                                };

                                const mapStreet = (compInfo.street && compInfo.street !== '(Address pin)') ? compInfo.street : (compInfo.address !== '(Address pin)' ? compInfo.address : '');
                                const photoStreet = photoComp?.address || '';
                                const gridStreet = safeGridComp.address || '';

                                const mapMatchesPhoto = photoStreet ? compareAddresses(mapStreet, photoStreet).status === 'match' : false;
                                const mapMatchesGrid = safeGridComp.matchStatus === 'match';
                                const photoMatchesGrid = (photoStreet && gridStreet && gridStreet !== '—') ? compareAddresses(photoStreet, gridStreet).status === 'match' : false;

                                return (
                                  <TableRow key={rowIdx} hover>
                                    <TableCell sx={{ verticalAlign: 'middle' }}>
                                      <Box sx={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 0.5,
                                        px: 1,
                                        py: 0.25,
                                        borderRadius: 1,
                                        bgcolor: '#f0fdf4',
                                        color: '#166534',
                                        border: '1px solid #bbf7d0',
                                        fontWeight: 700,
                                        fontSize: '0.75rem'
                                      }}>
                                        🟢 {badgeLabel}
                                      </Box>
                                    </TableCell>
                                    <TableCell>
                                      <Typography variant="body2" sx={{ fontWeight: 700, color: safeGridComp.address !== '—' ? '#0f172a' : '#94a3b8' }}>
                                        {safeGridComp.address}
                                      </Typography>
                                      {safeGridComp.gridCompLabel !== '—' && (
                                        <Typography variant="caption" sx={{ color: '#047857', fontWeight: 600 }}>
                                          Rental Grid {safeGridComp.gridCompLabel} {safeGridComp.sale_price && safeGridComp.sale_price !== '—' ? `• ${String(safeGridComp.sale_price).trim().startsWith('$') ? safeGridComp.sale_price : `$${safeGridComp.sale_price}`}` : ''}
                                        </Typography>
                                      )}
                                    </TableCell>
                                    {renderMapPinCell(compInfo, displayStreet, gridComp)}
                                    <TableCell>
                                      {photoComp ? (
                                        <Stack direction="row" spacing={1} alignItems="center">
                                          {(photoComp.thumbnail || photoComp.base64_preview) && (
                                            <Tooltip title="Click to view photo & detailed cross-reference" arrow>
                                              <Box
                                                onClick={() => setSelectedCompPhotoModal({ compInfo, photoComp, gridComp })}
                                                sx={{
                                                  width: 44,
                                                  height: 34,
                                                  borderRadius: 1,
                                                  overflow: 'hidden',
                                                  bgcolor: '#0f172a',
                                                  cursor: 'pointer',
                                                  flexShrink: 0,
                                                  boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                                                  transition: 'transform 0.15s',
                                                  '&:hover': { transform: 'scale(1.08)' }
                                                }}
                                              >
                                                <img
                                                  src={photoComp.thumbnail || photoComp.base64_preview}
                                                  alt={photoComp.title || 'Rental Photo'}
                                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                />
                                              </Box>
                                            </Tooltip>
                                          )}
                                          <Box>
                                            <Typography
                                              variant="body2"
                                              onClick={() => setSelectedCompPhotoModal({ compInfo, photoComp, gridComp })}
                                              sx={{ fontWeight: 700, color: '#0f172a', cursor: 'pointer', '&:hover': { color: '#0284c7' } }}
                                            >
                                              {photoComp.address || photoComp.title}
                                            </Typography>
                                            <Typography variant="caption" sx={{ color: '#0369a1', fontWeight: 600, display: 'block' }}>
                                              Page {photoComp.page} {photoComp.rent_amount || photoComp.sale_price ? `• $${photoComp.rent_amount || photoComp.sale_price}/mo` : ''} {photoComp.gla ? `• ${photoComp.gla} sf` : ''} {photoComp.bedrooms ? `• ${photoComp.bedrooms}B/${photoComp.bathrooms || '1'}Ba` : ''}
                                            </Typography>
                                            {photoComp.proximity && (
                                              <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                                                Prox: <strong>{photoComp.proximity}</strong>
                                              </Typography>
                                            )}
                                          </Box>
                                        </Stack>
                                      ) : (
                                        <span style={{ color: '#94a3b8' }}>—</span>
                                      )}
                                    </TableCell>
                                    <TableCell>
                                      {safeGridComp.proximity && safeGridComp.proximity !== '—' && (
                                        <Typography variant="caption" sx={{ color: '#047857', display: 'block', mb: 0.25, fontWeight: 600 }}>
                                          Grid: {safeGridComp.proximity}
                                        </Typography>
                                      )}
                                      {compInfo.proximity ? (
                                        <Chip
                                          label={`Map: ${compInfo.proximity}`}
                                          size="small"
                                          sx={{ fontWeight: 700, bgcolor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '0.72rem' }}
                                        />
                                      ) : (
                                        <span style={{ color: '#94a3b8' }}>—</span>
                                      )}
                                      {photoComp?.proximity && (
                                        <Typography variant="caption" sx={{ color: '#4338ca', display: 'block', mt: 0.25, fontWeight: 600 }}>
                                          Photo: {photoComp.proximity}
                                        </Typography>
                                      )}
                                    </TableCell>
                                    <TableCell>
                                      {renderCompMatchChip(compInfo, safeGridComp, mapMatchesGrid, photoMatchesGrid, mapMatchesPhoto)}
                                    </TableCell>
                                  </TableRow>
                                );
                              })}

                              {rentalsCount > 0 && rentalsCount < 3 && Array.from({ length: 3 - rentalsCount }).map((_, idx) => {
                                const missingNum = rentalsCount + idx + 1;
                                return (
                                  <TableRow key={`missing-rental-${missingNum}`} sx={{ bgcolor: '#fef2f2' }}>
                                    <TableCell sx={{ verticalAlign: 'middle' }}>
                                      <Box sx={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 0.5,
                                        px: 1,
                                        py: 0.25,
                                        borderRadius: 1,
                                        bgcolor: '#fee2e2',
                                        color: '#b91c1c',
                                        border: '1px solid #fecaca',
                                        fontWeight: 700,
                                        fontSize: '0.75rem'
                                      }}>
                                        🔴 Rental #{missingNum}
                                      </Box>
                                    </TableCell>
                                    <TableCell>
                                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#dc2626', fontStyle: 'italic' }}>
                                        — Missing in Rental Grid —
                                      </Typography>
                                    </TableCell>
                                    <TableCell>
                                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#dc2626', fontStyle: 'italic' }}>
                                        — Missing on Map (Min 3 Required) —
                                      </Typography>
                                    </TableCell>
                                    <TableCell>
                                      <span style={{ color: '#94a3b8' }}>—</span>
                                    </TableCell>
                                    <TableCell>
                                      <span style={{ color: '#94a3b8' }}>—</span>
                                    </TableCell>
                                    <TableCell>
                                      <Chip
                                        label="Comp Missing"
                                        size="small"
                                        sx={{ bgcolor: '#fee2e2', color: '#b91c1c', fontWeight: 700, border: '1px solid #fecaca', fontSize: '0.72rem' }}
                                      />
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    </Paper>
                  </Grid>

                  {/* Right: Rentals Map Preview Image */}
                  <Grid size={{ xs: 12, lg: 4 }}>
                    <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
                      <Box sx={{ position: 'relative' }}>
                        {(() => {
                          const rawRent = mapItem.image_preview || '';
                          const hasRealRent = Boolean(rawRent && !String(rawRent).startsWith('data:image/svg+xml'));
                          if (!hasRealRent) {
                            return (
                              <Box sx={{ height: 320, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', bgcolor: '#f8fafc', color: '#64748b', gap: 1 }}>
                                <MapIcon sx={{ fontSize: 40, color: '#94a3b8' }} />
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>Image not present</Typography>
                              </Box>
                            );
                          }
                          return (
                            <CardMedia
                              component="img"
                              height="320"
                              image={rawRent}
                              alt="Rentals Map Preview"
                              sx={{ objectFit: 'contain', bgcolor: '#0f172a', cursor: 'pointer' }}
                              onClick={() => {
                                setPreviewImage(rawRent);
                                setRotation(0);
                              }}
                            />
                          );
                        })()}
                        <Stack
                          direction="row"
                          spacing={0.5}
                          sx={{
                            position: 'absolute',
                            top: 8,
                            right: 8,
                            bgcolor: 'rgba(15, 23, 42, 0.75)',
                            backdropFilter: 'blur(4px)',
                            borderRadius: 1,
                            p: 0.5
                          }}
                        >
                          <Tooltip title="View Fullscreen" arrow>
                            <IconButton
                              size="small"
                              sx={{ color: '#ffffff' }}
                              onClick={() => {
                                setPreviewImage(mapItem.image_preview);
                                setRotation(0);
                              }}
                            >
                              <FullscreenIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </Box>
                      <Box sx={{ p: 1.5, bgcolor: '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                            Page {mapItem.page_number} • {mapItem.map_type}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#0284c7', fontWeight: 700, cursor: 'pointer' }} onClick={() => { setPreviewImage(mapItem.image_preview); setRotation(0); }}>
                            Click image to expand
                          </Typography>
                        </Stack>
                      </Box>
                    </Card>
                  </Grid>
                </Grid>
              );
            })
          ) : (
            extractingStage === 'rental_map' ? (
              <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', bgcolor: '#f8fafc', borderRadius: 2 }}>
                <CircularProgress size={32} sx={{ color: '#0284c7', mb: 1.5 }} />
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#0f172a' }}>
                  Extracting Rentals, Flood & Plat Map Exhibits...
                </Typography>
                <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>
                  Scanning rental comparables, flood hazard boundaries, and plat maps.
                </Typography>
              </Paper>
            ) : loading && !completedStages.has('rental_map') ? (
              <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', bgcolor: '#f8fafc', borderRadius: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#475569' }}>
                  Rentals & Other Maps Extraction Queued (Stage 4/4)
                </Typography>
                <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>
                  Will extract automatically once Location Map completes.
                </Typography>
              </Paper>
            ) : (
              <Alert severity="info">
                No additional Rentals or Flood Map exhibits found.
              </Alert>
            )
          )}
        </Stack>
      )}

      {/* Room Count Photo Addendum Gallery Dialog (Moveable Frame) */}
      <Dialog
        open={Boolean(selectedRoomPhotosModal)}
        onClose={() => setSelectedRoomPhotosModal(null)}
        maxWidth="md"
        fullWidth
        PaperComponent={DraggableDialogPaper}
        aria-labelledby="draggable-dialog-title-room-photos"
        disableEnforceFocus
        PaperProps={{ sx: { borderRadius: 3, overflow: 'hidden' } }}
      >
        <DialogTitle
          id="draggable-dialog-title-room-photos"
          component="div"
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: 'grab',
            userSelect: 'none',
            bgcolor: '#0f172a',
            color: '#fff',
            py: 1.5,
            px: 2.5,
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
            '&:active': { cursor: 'grabbing' },
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <Tooltip title="Moveable Frame: Click and drag anywhere on this title bar to move this window">
              <OpenWithIcon sx={{ fontSize: 20, color: '#38bdf8', cursor: 'grab' }} />
            </Tooltip>
            <PhotoLibraryIcon sx={{ fontSize: 20, color: '#818cf8' }} />
            <Typography component="span" variant="subtitle1" sx={{ fontWeight: 700, color: '#f8fafc' }}>
              {selectedRoomPhotosModal?.title} — Photo Addendum
            </Typography>
            <Chip
              label={`${selectedRoomPhotosModal?.photos?.length || 0} Photo${(selectedRoomPhotosModal?.photos?.length || 0) !== 1 ? 's' : ''}`}
              size="small"
              sx={{
                bgcolor: 'rgba(129, 140, 248, 0.2)',
                color: '#c7d2fe',
                border: '1px solid rgba(129, 140, 248, 0.4)',
                fontWeight: 700,
                fontSize: '0.72rem'
              }}
            />
          </Box>
          <IconButton
            size="small"
            onClick={() => setSelectedRoomPhotosModal(null)}
            sx={{ color: '#94a3b8', '&:hover': { color: '#ef4444', bgcolor: 'rgba(239, 68, 68, 0.15)' } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ p: 2.5, bgcolor: '#f8fafc', maxHeight: '75vh', overflowY: 'auto' }}>
          {selectedRoomPhotosModal?.photos?.length > 0 ? (
            <Grid container spacing={2}>
              {selectedRoomPhotosModal.photos.map((photo, idx) => {
                const rawSrc = photo?.base64_preview || photo?.thumbnail || photo?.image_preview || photo?.image_data || photo?.image_url || photo?.url || '';
                const imgSrc = rawSrc && !rawSrc.startsWith('data:') && !rawSrc.startsWith('http') && !rawSrc.startsWith('/') ? `data:image/jpeg;base64,${rawSrc}` : rawSrc;
                const label = photo?.caption || photo?.title || photo?.original_label || photo?.label || `Photo ${idx + 1}`;
                return (
                  <Grid key={idx} size={{ xs: 12, sm: 6, md: 4 }}>
                    <Card
                      variant="outlined"
                      sx={{
                        borderRadius: 2,
                        overflow: 'hidden',
                        bgcolor: '#ffffff',
                        borderColor: '#e2e8f0',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                        '&:hover': {
                          transform: 'translateY(-2px)',
                          boxShadow: '0 6px 16px rgba(15, 23, 42, 0.1)'
                        }
                      }}
                    >
                      <Box
                        onClick={() => {
                          if (imgSrc) {
                            setPreviewImage(imgSrc);
                            setRotation(0);
                          }
                        }}
                        sx={{
                          position: 'relative',
                          height: 180,
                          bgcolor: '#0f172a',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: imgSrc ? 'pointer' : 'default',
                          overflow: 'hidden'
                        }}
                      >
                        {imgSrc ? (
                          <>
                            <img
                              src={imgSrc}
                              alt={label}
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                            <Tooltip title="Expand Full Resolution" arrow>
                              <IconButton
                                size="small"
                                sx={{
                                  position: 'absolute',
                                  top: 6,
                                  right: 6,
                                  bgcolor: 'rgba(15, 23, 42, 0.72)',
                                  color: '#fff',
                                  '&:hover': { bgcolor: 'rgba(15, 23, 42, 0.9)' }
                                }}
                              >
                                <FullscreenIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </>
                        ) : (
                          <Typography variant="caption" sx={{ color: '#94a3b8' }}>
                            No image preview available
                          </Typography>
                        )}
                      </Box>
                      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                          {label}
                        </Typography>
                        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 0.75 }}>
                          <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                            {photo?.page ? `Page ${photo.page}` : 'Photo Addendum'}
                          </Typography>
                          {imgSrc && (
                            <Typography
                              variant="caption"
                              onClick={() => {
                                setPreviewImage(imgSrc);
                                setRotation(0);
                              }}
                              sx={{ color: '#4338ca', fontWeight: 700, cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
                            >
                              Zoom
                            </Typography>
                          )}
                        </Stack>
                      </CardContent>
                    </Card>
                  </Grid>
                );
              })}
            </Grid>
          ) : (
            <Alert severity="info">No photos found for this category.</Alert>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Zoom & Rotate Dialog (Moveable Frame) */}
      <Dialog
        open={Boolean(previewImage)}
        onClose={() => setPreviewImage(null)}
        maxWidth="lg"
        fullWidth
        PaperComponent={DraggableDialogPaper}
        aria-labelledby="draggable-dialog-title"
        disableEnforceFocus
        BackdropProps={{
          sx: {
            bgcolor: 'rgba(0, 0, 0, 0.35)', // Translucent backdrop so the underlying report is clearly visible when moved
          }
        }}
      >
        <DialogTitle
          id="draggable-dialog-title"
          component="div"
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: 'grab',
            userSelect: 'none',
            bgcolor: '#0f172a',
            color: '#fff',
            py: 1.25,
            px: 2.5,
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
            '&:active': { cursor: 'grabbing' },
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Tooltip title="Moveable Frame: Click and drag anywhere on this title bar to move this window (Double-click to center)">
              <OpenWithIcon sx={{ fontSize: 20, color: '#38bdf8', cursor: 'grab' }} />
            </Tooltip>
            <Typography component="span" variant="subtitle1" sx={{ fontWeight: 700, color: '#f8fafc' }}>
              Exhibit Viewer (Full Resolution)
            </Typography>
            <Chip
              label="Moveable Frame"
              size="small"
              sx={{
                bgcolor: 'rgba(56, 189, 248, 0.15)',
                color: '#38bdf8',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                height: 20,
                fontSize: '0.68rem',
                fontWeight: 700,
                ml: 0.5,
              }}
            />
          </Box>
          <Stack direction="row" spacing={1} alignItems="center">
            <Tooltip title="Reset Window Position (Center)">
              <IconButton
                size="small"
                onClick={() => {
                  const paper = document.querySelector('.MuiDialog-paper');
                  if (paper) paper.style.transform = 'translate(0px, 0px)';
                }}
                sx={{ color: '#94a3b8', '&:hover': { color: '#fff', bgcolor: 'rgba(255, 255, 255, 0.1)' } }}
              >
                <RestartAltIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Rotate 90° Clockwise">
              <IconButton
                size="small"
                onClick={() => setRotation((prev) => (prev + 90) % 360)}
                sx={{ color: '#94a3b8', '&:hover': { color: '#fff', bgcolor: 'rgba(255, 255, 255, 0.1)' } }}
              >
                <RotateRightIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <IconButton
              size="small"
              onClick={() => setPreviewImage(null)}
              sx={{ color: '#94a3b8', '&:hover': { color: '#ef4444', bgcolor: 'rgba(239, 68, 68, 0.15)' } }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        </DialogTitle>
        <DialogContent sx={{ p: 0, bgcolor: '#090d16' }}>
          {previewImage && (
            <InteractiveZoomImageViewer
              src={previewImage}
              alt="Exhibit Enlarged Preview"
              maxHeight="75vh"
              initialRotation={rotation}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Comparable Photo Addendum & Location Map Cross-Reference Modal (Moveable Frame) */}
      <Dialog
        open={Boolean(selectedCompPhotoModal)}
        onClose={() => setSelectedCompPhotoModal(null)}
        maxWidth="md"
        fullWidth
        PaperComponent={DraggableDialogPaper}
        aria-labelledby="draggable-dialog-title-comp"
        disableEnforceFocus
        PaperProps={{ sx: { borderRadius: 3, p: 1 } }}
      >
        <DialogTitle
          id="draggable-dialog-title-comp"
          component="div"
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            pb: 1,
            cursor: 'grab',
            userSelect: 'none',
            '&:active': { cursor: 'grabbing' },
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Chip label={selectedCompPhotoModal?.photoComp?.title || 'Comparable Photo'} color="primary" size="small" sx={{ fontWeight: 700 }} />
            <Typography component="span" variant="h6" sx={{ fontWeight: 700, color: '#0f172a' }}>
              {selectedCompPhotoModal?.photoComp?.address || selectedCompPhotoModal?.compInfo?.street}
            </Typography>
            <Tooltip title={copiedKey === 'modal' ? 'Copied!' : 'Copy Clean Address'} arrow>
              <IconButton size="small" onClick={() => handleCopy(selectedCompPhotoModal?.photoComp?.address || selectedCompPhotoModal?.compInfo?.street, 'modal')}>
                {copiedKey === 'modal' ? <CheckIcon fontSize="small" color="success" /> : <ContentCopyIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          </Box>
          <IconButton onClick={() => setSelectedCompPhotoModal(null)} size="small">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: 1.5 }}>
          <Grid container spacing={2.5}>
            {/* Left: Image */}
            <Grid size={{ xs: 12, sm: 5 }}>
              <Box sx={{ borderRadius: 2, overflow: 'hidden', bgcolor: '#0f172a', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
                <img
                  src={selectedCompPhotoModal?.photoComp?.thumbnail || selectedCompPhotoModal?.photoComp?.base64_preview}
                  alt={selectedCompPhotoModal?.photoComp?.title}
                  style={{ width: '100%', height: 'auto', display: 'block', maxHeight: 260, objectFit: 'contain' }}
                />
              </Box>
              <Typography variant="caption" sx={{ color: '#64748b', display: 'block', textAlign: 'center', mt: 1 }}>
                Photo Addendum Page {selectedCompPhotoModal?.photoComp?.page}
              </Typography>
            </Grid>

            {/* Right: Cross-Reference Comparison Table */}
            <Grid size={{ xs: 12, sm: 7 }}>
              {(() => {
                const isRental = Boolean(selectedCompPhotoModal?.photoComp?.rent_amount || selectedCompPhotoModal?.photoComp?.title?.toLowerCase()?.includes('rental') || selectedCompPhotoModal?.compInfo?.badgeLabel?.includes('Rental'));
                return (
                  <>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, color: '#1e293b' }}>
                      Cross-Reference Comparison ({isRental ? 'Rental Grid vs. Rentals Map vs. Photo Addendum' : 'Sales Grid vs. Location Map vs. Photo Addendum'})
                    </Typography>
                    <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
                      <Table size="small">
                        <TableHead sx={{ bgcolor: '#f8fafc' }}>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 700 }}>Attribute</TableCell>
                            <TableCell sx={{ fontWeight: 700, color: '#047857' }}>{isRental ? 'Rental Schedule / Grid' : 'Sales Grid'}</TableCell>
                            <TableCell sx={{ fontWeight: 700, color: '#0369a1' }}>{isRental ? 'Rentals Map Pin' : 'Location Map Pin'}</TableCell>
                            <TableCell sx={{ fontWeight: 700, color: '#4338ca' }}>Photo Addendum Data</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 600 }}>Address</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#047857' }}>{selectedCompPhotoModal?.gridComp?.address || '—'}</TableCell>
                            <TableCell>{selectedCompPhotoModal?.compInfo?.street || '—'}</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#4338ca' }}>{selectedCompPhotoModal?.photoComp?.address || '—'}</TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 600 }}>Proximity</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#047857' }}>{selectedCompPhotoModal?.gridComp?.proximity || '—'}</TableCell>
                            <TableCell>{selectedCompPhotoModal?.compInfo?.proximity || selectedCompPhotoModal?.compInfo?.miles || '—'}</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#4338ca' }}>{selectedCompPhotoModal?.photoComp?.proximity || '—'}</TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 600 }}>{isRental ? 'Rent / Price' : 'Sale Price'}</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#047857' }}>{selectedCompPhotoModal?.gridComp?.sale_price && selectedCompPhotoModal?.gridComp?.sale_price !== '—' ? `$${selectedCompPhotoModal.gridComp.sale_price}${isRental ? '/mo' : ''}` : (selectedCompPhotoModal?.gridComp?.sale_price || '—')}</TableCell>
                            <TableCell>{selectedCompPhotoModal?.compInfo?.price || '—'}</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#16a34a' }}>
                              {selectedCompPhotoModal?.photoComp?.rent_amount
                                ? `$${selectedCompPhotoModal.photoComp.rent_amount}/mo`
                                : (selectedCompPhotoModal?.photoComp?.sale_price ? `$${selectedCompPhotoModal.photoComp.sale_price}${isRental ? '/mo' : ''}` : '—')}
                            </TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 600 }}>Living Area (GLA)</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#047857' }}>{selectedCompPhotoModal?.gridComp?.gla || '—'}</TableCell>
                            <TableCell>—</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>{selectedCompPhotoModal?.photoComp?.gla ? `${selectedCompPhotoModal.photoComp.gla} sf` : '—'}</TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 600 }}>Bed / Bath Count</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#047857' }}>{selectedCompPhotoModal?.gridComp?.bed_bath || '—'}</TableCell>
                            <TableCell>—</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>{selectedCompPhotoModal?.photoComp?.bedrooms ? `${selectedCompPhotoModal.photoComp.bedrooms} Bed / ${selectedCompPhotoModal.photoComp.bathrooms || '1'} Bath` : '—'}</TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 600 }}>Site Area</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#047857' }}>{selectedCompPhotoModal?.gridComp?.site || '—'}</TableCell>
                            <TableCell>—</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>{selectedCompPhotoModal?.photoComp?.site || '—'}</TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 600 }}>Quality / Age</TableCell>
                            <TableCell sx={{ fontWeight: 600, color: '#047857' }}>{selectedCompPhotoModal?.gridComp?.quality_age || '—'}</TableCell>
                            <TableCell>—</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>{selectedCompPhotoModal?.photoComp?.quality || '—'} {selectedCompPhotoModal?.photoComp?.age ? `/ ${selectedCompPhotoModal.photoComp.age} yrs` : ''}</TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </>
                );
              })()}
            </Grid>
          </Grid>
        </DialogContent>
      </Dialog>
    </Paper>
  );
};

export default MapAndSketchExhibitsSection;
