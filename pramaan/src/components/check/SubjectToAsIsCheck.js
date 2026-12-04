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
  AssignmentTurnedIn as SubjectToAsIsIcon
} from '@mui/icons-material';

export const SUBJECT_TO_AS_IS_PROMPT = `
Based on the document, verify Subject-To / As-Is appraisal requirements.
The output must be a JSON object with a "summary" and a "details" array. Each object in the "details" array should have "requirement", "status" ('Fulfilled', 'Not Fulfilled', 'Needs Review', or 'Not Applicable'), and "value_or_comment" keys.
`;

const SubjectToAsIsCheck = ({ onPromptSubmit, loading, response, error, formType }) => {
  const [filterValue, setFilterValue] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedIndex, setCopiedIndex] = useState(null);

  const handleCheck = () => {
    onPromptSubmit(SUBJECT_TO_AS_IS_PROMPT);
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
      return { label: status || 'Not Applicable', color: 'default', icon: <HelpOutlineIcon fontSize="small" /> };
    };

    const filteredDetails = details.filter((item) => {
      const norm = normalizeStatus(item.status);
      if (filterValue !== 'all' && norm !== filterValue) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const reqText = String(item.requirement || '').toLowerCase();
        const valText = renderValue(item.value_or_comment).toLowerCase();
        return reqText.includes(q) || valText.includes(q);
      }
      return true;
    });

    return (
      <Stack spacing={2} sx={{ mt: 2 }}>
        <Paper elevation={1} sx={{ p: 2, bgcolor: 'background.default' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
            <Typography variant="subtitle1" fontWeight="bold" color="primary.main">
              Summary
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap">
              {Array.isArray(data?.as_is_comparable_labels) && data.as_is_comparable_labels.map((lbl) => (
                <Chip
                  key={lbl}
                  size="small"
                  label={lbl}
                  color="secondary"
                  variant="outlined"
                />
              ))}
              {data?.condition && (
                <Chip
                  size="small"
                  label={`Condition: ${data.condition}`}
                  color={data.condition === 'Needs Review' ? 'warning' : 'info'}
                  variant="outlined"
                />
              )}
            </Stack>
          </Stack>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
            {summary}
          </Typography>
        </Paper>

        {details.length > 0 && (
          <Paper elevation={1} sx={{ p: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={2} mb={2}>
              <TextField
                size="small"
                placeholder="Search Subject-To / As-Is checks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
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
                sx={{ minWidth: 240 }}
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
    <div id="subject-to-as-is-check-section" className="card shadow mb-4">
      <div className="card-header CAR1 bg-primary text-white d-flex justify-content-between align-items-center">
        <span className="d-flex align-items-center gap-2">
          <SubjectToAsIsIcon fontSize="small" />
          <strong>Subject-To / As-Is Requirement Check</strong>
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
            {loading ? <CircularProgress size={24} /> : 'Check Subject-To / As-Is Requirements'}
          </Button>
          {error && <Alert severity="error">{error}</Alert>}
          {response && renderResponse()}
        </Stack>
      </div>
    </div>
  );
};

export default SubjectToAsIsCheck;
