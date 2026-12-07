import React, { useCallback, useState } from 'react';
import {
  Button,
  CircularProgress,
  Paper,
  Typography,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Stack,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Tooltip,
  IconButton,
  Box,
  TextField,
  InputAdornment
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  Warning as WarningIcon,
  Cancel as CancelIcon,
  HelpOutline as HelpOutlineIcon,
  ContentCopy as ContentCopyIcon,
  Check as CheckIcon,
  Search as SearchIcon,
  Clear as ClearIcon,
  Apartment as Form1025Icon
} from '@mui/icons-material';

export const FORM_1025_REQUIREMENTS_PROMPT = `
Based on the document, verify the following Form 1025 (Small Residential Income Property) appraisal requirements.
The output must be a JSON object with a "summary" and a "details" array. Each object in the "details" array should have "requirement", "status" ('Fulfilled', 'Not Fulfilled', 'Needs Review', or 'Not Applicable'), and "value_or_comment" keys.

Form 1025 Requirements to check:
1. 1007 is inbuilt in the 1025 form as page 2 (standalone 1007 is not required).
2. All rental comps must be multi-unit properties. (If SFR comps are provided, check & verify supporting commentary and confirm for rental comps.)
3. If subject is in rent control, then all rental comps must be rent control.
4. Opinion of market rent of all units must be completed in the rent schedule section. (Comment on lease data and Actual Rents may be blank or completed; both are OK.)
5. All photos and sketches must have unit# labels (i.e. unit#1, unit#2, unit#3, or unit#4).
6. UPDATE: On 1025 reports, sometimes the Final Market Value will NOT match the Sales Comparison Approach. If the appraiser includes a comment, then it is OK. Escalate if unsure.
7. No need for ANSI comment.
8. 1025 is a Non-UAD form, so UAD pages are not required.
9. If Form 216 is included in the report, it must match the data in the Subject Rent Schedule section (Expiration date, actual rent, and market rent).
10. If the rental & sale use the same comps in the report, details (Location, Actual Age, Condition, GBA, etc.) must also be the same. (If not, include a revision.)
11. If the rental & sale comps have the same used comps, separate photos must be provided and they must be shown separately on the location map as well.
12. Total GBA is the GLA area of the entire building, whereas GLA is the Gross Living Area of a specific unit—verify these two concepts are not confused.
`;

const Form1025Check = ({ onPromptSubmit, loading, response, error, formType }) => {
  const [filterValue, setFilterValue] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedIndex, setCopiedIndex] = useState(null);

  const handleCheck = () => {
    onPromptSubmit(FORM_1025_REQUIREMENTS_PROMPT);
  };

  const handleCopy = (text, idx) => {
    if (!text) return;
    const cleanText = typeof text === 'object' ? JSON.stringify(text) : String(text);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(cleanText);
    }
    setCopiedIndex(idx);
    setTimeout(() => {
      setCopiedIndex(null);
    }, 2000);
  };

  const renderResponse = useCallback(() => {
    if (!response) return null;

    let data = response;
    if (typeof response === 'string') {
      try {
        data = JSON.parse(response);
      } catch (e) {
        return <pre>{response}</pre>;
      }
    }

    const summary = data?.summary ?? 'No summary available.';
    const details = Array.isArray(data?.details) ? data.details : [];

    const renderValue = (val) => {
      if (val == null) return '';
      if (typeof val === 'object') {
        if (val.value && val.page_no) {
          return `${val.value} (Page ${val.page_no})`;
        }
        return JSON.stringify(val, null, 2);
      }
      return String(val);
    };

    const normalizeStatus = (status) => {
      const s = String(status || '').trim().toLowerCase();
      if (['fulfilled', 'ok', 'pass', 'passed', 'yes'].includes(s)) return 'fulfilled';
      if (['needs review', 'review', 'escalate', 'needs attention', 'pending'].includes(s)) return 'review';
      if (['not fulfilled', 'failed', 'fail', 'no', 'missing'].includes(s)) return 'not_fulfilled';
      if (['not applicable', 'n/a', 'na'].includes(s)) return 'na';
      return 'other';
    };

    const getStatusConfig = (status) => {
      const norm = normalizeStatus(status);
      if (norm === 'fulfilled') {
        return { label: status || 'Fulfilled', color: 'success', icon: <CheckCircleIcon fontSize="small" /> };
      }
      if (norm === 'review') {
        return { label: status || 'Needs Review', color: 'warning', icon: <WarningIcon fontSize="small" /> };
      }
      if (norm === 'not_fulfilled') {
        return { label: status || 'Not Fulfilled', color: 'error', icon: <CancelIcon fontSize="small" /> };
      }
      if (norm === 'na') {
        return { label: status || 'Not Applicable', color: 'default', icon: <HelpOutlineIcon fontSize="small" /> };
      }
      return { label: status || 'Unknown', color: 'default', icon: <HelpOutlineIcon fontSize="small" /> };
    };

    const filteredDetails = details.filter((item) => {
      const norm = normalizeStatus(item.status);
      if (filterValue !== 'all' && norm !== filterValue) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const reqMatch = String(item.requirement || '').toLowerCase().includes(q);
        const valMatch = renderValue(item.value_or_comment).toLowerCase().includes(q);
        if (!reqMatch && !valMatch) return false;
      }
      return true;
    });

    return (
      <Stack spacing={3} sx={{ mt: 3 }}>
        {summary && (
          <Paper elevation={1} sx={{ p: 2, bgcolor: 'background.default' }}>
            <Typography variant="h6" gutterBottom component="div" color="primary.main">
              Summary
            </Typography>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
              {summary}
            </Typography>
          </Paper>
        )}

        {details.length > 0 && (
          <Paper elevation={1} sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom component="div" color="primary.main">
              Details ({filteredDetails.length} / {details.length})
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
              <TextField
                size="small"
                placeholder="Search 1025 requirements..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                sx={{ flex: 1 }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                  endAdornment: searchQuery ? (
                    <InputAdornment position="end">
                      <IconButton size="small" onClick={() => setSearchQuery('')}>
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null
                }}
              />
              <FormControl size="small" sx={{ minWidth: 180 }}>
                <InputLabel>Filter Status</InputLabel>
                <Select
                  value={filterValue}
                  label="Filter Status"
                  onChange={(e) => setFilterValue(e.target.value)}
                >
                  <MenuItem value="all">All ({details.length})</MenuItem>
                  <MenuItem value="fulfilled">Fulfilled</MenuItem>
                  <MenuItem value="review">Needs Review</MenuItem>
                  <MenuItem value="not_fulfilled">Not Fulfilled</MenuItem>
                  <MenuItem value="na">Not Applicable</MenuItem>
                </Select>
              </FormControl>
            </Stack>

            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 'bold' }}>Requirement</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>Value / Comment</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredDetails.map((item, idx) => {
                    const statusCfg = getStatusConfig(item.status);
                    const valStr = renderValue(item.value_or_comment);
                    return (
                      <TableRow key={idx} hover>
                        <TableCell sx={{ fontWeight: 500 }}>{item.requirement}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            icon={statusCfg.icon}
                            label={statusCfg.label}
                            color={statusCfg.color}
                            variant="outlined"
                          />
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                              {valStr}
                            </Typography>
                            {valStr && (
                              <Tooltip title={copiedIndex === idx ? 'Copied!' : 'Copy comment'}>
                                <IconButton size="small" onClick={() => handleCopy(valStr, idx)}>
                                  {copiedIndex === idx ? <CheckIcon fontSize="small" color="success" /> : <ContentCopyIcon fontSize="small" />}
                                </IconButton>
                              </Tooltip>
                            )}
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        )}
      </Stack>
    );
  }, [response, filterValue, searchQuery, copiedIndex]);

  return (
    <div id="form-1025-check-section" className="card shadow mb-4">
      <div className="card-header CAR1 bg-primary text-white d-flex justify-content-between align-items-center">
        <span className="d-flex align-items-center gap-2">
          <Form1025Icon fontSize="small" />
          <strong>1025 Requirement Check</strong>
        </span>
        {formType && (
          <Chip
            size="small"
            label={`Form Type: ${formType}`}
            sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white', fontWeight: 600 }}
          />
        )}
      </div>
      <div className="card-body">
        <Stack spacing={2}>
          <Button onClick={handleCheck} variant="contained" color="secondary" disabled={loading}>
            {loading ? <CircularProgress size={24} /> : 'Check 1025 Requirements'}
          </Button>
          {error && <Alert severity="error">{error}</Alert>}
          {response && renderResponse()}
        </Stack>
      </div>
    </div>
  );
};

export default Form1025Check;
