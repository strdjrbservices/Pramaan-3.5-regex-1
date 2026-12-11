import React from 'react';
import {
  Paper,
  Box,
  Typography,
  Chip,
  TableContainer,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Grid,
} from '@mui/material';
import { EditableField } from './EditableField';

const Form216Section = ({
  id = 'operating-income-statement-section',
  data = {},
  allData = {},
  handleDataChange,
  editingField,
  setEditingField,
  isEditable = true,
}) => {
  const _pickNonEmpty = (...cands) => {
    for (const c of cands) {
      if (c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).length > 0) {
        return c;
      }
    }
    return {};
  };

  const form216 = _pickNonEmpty(
    data?.['Operating Income Statement'],
    data?.FORM_216,
    data?.['216'],
    data?.clean_data?.['Operating Income Statement'],
    data?.clean_data?.FORM_216,
    data?.clean_data?.['216'],
    allData?.['Operating Income Statement'],
    allData?.FORM_216,
    allData?.['216'],
  );

  const has216 = Boolean(
    Object.keys(form216).length > 0 && (
      data?.has_216 === true ||
      allData?.has_216 === true ||
      form216?.has_216 === true ||
      Array.isArray(form216.units) ||
      Array.isArray(form216.income) ||
      Array.isArray(form216.expenses)
    )
  );

  if (!has216) return null;

  const basePath = data?.['Operating Income Statement']
    ? ['Operating Income Statement']
    : data?.FORM_216
    ? ['FORM_216']
    : ['216'];

  const propAddr = form216['Property Address'] || {};
  const units = Array.isArray(form216.units) ? form216.units : [];
  const utilities = Array.isArray(form216.utilities) ? form216.utilities : [];
  const incomeRows = Array.isArray(form216.income) ? form216.income : [];
  const expenseRows = Array.isArray(form216.expenses) ? form216.expenses : [];
  const replacementReserves = Array.isArray(form216.replacement_reserves) ? form216.replacement_reserves : [];
  const carpetingReserves = Array.isArray(form216.carpeting_reserves) ? form216.carpeting_reserves : [];
  const recon = form216.reconciliation || {};
  const pagesLabel = Array.isArray(form216.pages) && form216.pages.length > 0
    ? `Pages ${form216.pages.join(', ')}`
    : '';

  const cellSx = { border: '1px solid #ccc', p: 0.75, fontSize: '0.82rem' };
  const headCellSx = { ...cellSx, fontWeight: 'bold', bgcolor: 'grey.100' };

  return (
    <Paper
      id={id}
      elevation={1}
      sx={{
        mb: 4,
        borderRadius: 2,
        overflow: 'hidden',
        borderTop: '3px solid',
        borderTopColor: 'primary.main',
      }}
    >
      <Box
        sx={{
          bgcolor: 'grey.50',
          color: 'text.primary',
          borderBottom: '1px solid',
          borderColor: 'grey.200',
          px: 2,
          py: 1.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        <Typography variant="h6" component="h5" sx={{ fontSize: '1.05rem', fontWeight: 'bold' }}>
          Operating Income Statement (Fannie Mae Form 216 / Freddie Mac Form 998)
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          {pagesLabel && <Chip label={pagesLabel} size="small" color="primary" variant="outlined" />}
          {propAddr['File #'] && <Chip label={`File # ${propAddr['File #']}`} size="small" variant="outlined" />}
        </Box>
      </Box>

      <Box sx={{ p: 2 }}>
        {/* Property Address Header */}
        <Box sx={{ mb: 2, p: 1.5, bgcolor: 'grey.50', borderRadius: 1, border: '1px solid #e0e0e0' }}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={5}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">Street</Typography>
              <Typography variant="body2">{propAddr.Street || '—'}</Typography>
            </Grid>
            <Grid item xs={12} sm={3}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">City</Typography>
              <Typography variant="body2">{propAddr.City || '—'}</Typography>
            </Grid>
            <Grid item xs={6} sm={2}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">State</Typography>
              <Typography variant="body2">{propAddr.State || '—'}</Typography>
            </Grid>
            <Grid item xs={6} sm={2}>
              <Typography variant="caption" color="text.secondary" fontWeight="bold">Zip Code</Typography>
              <Typography variant="body2">{propAddr['Zip Code'] || '—'}</Typography>
            </Grid>
          </Grid>
        </Box>

        {/* Page 1 Top: Unit Rental Schedule & Utility Expense */}
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} lg={7}>
            <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
              Unit Rental Schedule (Page 1)
            </Typography>
            <TableContainer>
              <Table size="small" sx={{ border: '1px solid #ccc' }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={headCellSx}>Unit</TableCell>
                    <TableCell align="center" sx={headCellSx}>Currently Rented</TableCell>
                    <TableCell align="center" sx={headCellSx}>Expiration Date</TableCell>
                    <TableCell align="right" sx={headCellSx}>Current Rent / Mo.</TableCell>
                    <TableCell align="right" sx={headCellSx}>Market Rent / Mo.</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {units.map((u, idx) => (
                    <TableRow key={u.unit || idx} hover>
                      <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>{u.unit}</TableCell>
                      <TableCell align="center" sx={cellSx}>{u.currently_rented || '—'}</TableCell>
                      <TableCell align="center" sx={cellSx}>{u.expiration_date || '—'}</TableCell>
                      <TableCell align="right" sx={cellSx}>{u.current_rent_per_month || '—'}</TableCell>
                      <TableCell align="right" sx={cellSx}>{u.market_rent_per_month || '—'}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
                    <TableCell colSpan={3} sx={{ ...cellSx, fontWeight: 'bold' }}>Total</TableCell>
                    <TableCell align="right" sx={{ ...cellSx, fontWeight: 'bold' }}>
                      <EditableField
                        fieldPath={[...basePath, 'Total Current Rent Per Month']}
                        value={form216['Total Current Rent Per Month'] || ''}
                        onDataChange={handleDataChange}
                        editingField={editingField}
                        setEditingField={setEditingField}
                        isEditable={isEditable}
                        allData={allData}
                      />
                    </TableCell>
                    <TableCell align="right" sx={{ ...cellSx, fontWeight: 'bold' }}>
                      <EditableField
                        fieldPath={[...basePath, 'Total Market Rent Per Month']}
                        value={form216['Total Market Rent Per Month'] || ''}
                        onDataChange={handleDataChange}
                        editingField={editingField}
                        setEditingField={setEditingField}
                        isEditable={isEditable}
                        allData={allData}
                      />
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>

          <Grid item xs={12} lg={5}>
            <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
              Utility Expense Responsibility (Page 1)
            </Typography>
            <TableContainer>
              <Table size="small" sx={{ border: '1px solid #ccc' }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={headCellSx}>Utility Expense</TableCell>
                    <TableCell align="center" sx={headCellSx}>Paid By Owner</TableCell>
                    <TableCell align="center" sx={headCellSx}>Paid By Tenant</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {utilities.map((ut, idx) => (
                    <TableRow key={ut.name || idx} hover>
                      <TableCell sx={cellSx}>{ut.name}</TableCell>
                      <TableCell align="center" sx={cellSx}>
                        {ut.paid_by === 'Paid By Owner' ? '✓' : ''}
                      </TableCell>
                      <TableCell align="center" sx={cellSx}>
                        {ut.paid_by === 'Paid By Tenant' ? '✓' : ''}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>
        </Grid>

        {/* Page 1 Bottom: Annual Income & Expense Projection */}
        <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
          Annual Income and Expense Projection for Next 12 Months (Page 1)
        </Typography>
        <TableContainer sx={{ mb: 3 }}>
          <Table size="small" sx={{ border: '1px solid #ccc' }}>
            <TableHead>
              <TableRow>
                <TableCell sx={headCellSx}>Income / Expense Item</TableCell>
                <TableCell align="center" sx={headCellSx}>Note / %</TableCell>
                <TableCell align="right" sx={headCellSx}>By Applicant / Appraiser</TableCell>
                <TableCell align="right" sx={headCellSx}>Adjustments by Lender&apos;s Underwriter</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow sx={{ bgcolor: 'grey.100' }}>
                <TableCell colSpan={4} sx={{ ...cellSx, fontWeight: 'bold' }}>
                  Income (Do not include income for owner-occupied units)
                </TableCell>
              </TableRow>
              {incomeRows.map((row, idx) => {
                const isBold = row.label === 'Total' || row.label === 'Effective Gross Income';
                return (
                  <TableRow key={`inc-${idx}`} hover sx={isBold ? { bgcolor: 'grey.50' } : undefined}>
                    <TableCell sx={{ ...cellSx, fontWeight: isBold ? 'bold' : 'normal' }}>{row.label}</TableCell>
                    <TableCell align="center" sx={cellSx}>{row.note || '—'}</TableCell>
                    <TableCell align="right" sx={{ ...cellSx, fontWeight: isBold ? 'bold' : 'normal' }}>
                      {row.appraiser || '—'}
                    </TableCell>
                    <TableCell align="right" sx={{ ...cellSx, fontWeight: isBold ? 'bold' : 'normal' }}>
                      {row.underwriter ? `${row.underwriter}${row.underwriter_pct ? ` (${row.underwriter_pct})` : ''}` : '—'}
                    </TableCell>
                  </TableRow>
                );
              })}

              <TableRow sx={{ bgcolor: 'grey.100' }}>
                <TableCell colSpan={4} sx={{ ...cellSx, fontWeight: 'bold' }}>
                  Expenses (Do not include expenses for owner-occupied units)
                </TableCell>
              </TableRow>
              {expenseRows.map((row, idx) => {
                const isBold = row.label === 'Total Operating Expenses' || row.label.startsWith('Total Replacement Reserves');
                return (
                  <TableRow key={`exp-${idx}`} hover sx={row.label === 'Total Operating Expenses' ? { bgcolor: 'grey.50' } : undefined}>
                    <TableCell sx={{ ...cellSx, fontWeight: isBold ? 'bold' : 'normal' }}>{row.label}</TableCell>
                    <TableCell align="center" sx={cellSx}>—</TableCell>
                    <TableCell align="right" sx={{ ...cellSx, fontWeight: isBold ? 'bold' : 'normal' }}>
                      {row.appraiser || '—'}
                    </TableCell>
                    <TableCell align="right" sx={{ ...cellSx, fontWeight: isBold ? 'bold' : 'normal' }}>
                      {row.underwriter || '—'}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Page 2 Top: Replacement Reserve Schedule */}
        <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
          Replacement Reserve Schedule (Page 2)
        </Typography>
        <TableContainer sx={{ mb: 3 }}>
          <Table size="small" sx={{ border: '1px solid #ccc' }}>
            <TableHead>
              <TableRow>
                <TableCell sx={headCellSx}>Equipment</TableCell>
                <TableCell align="right" sx={headCellSx}>Replacement Cost</TableCell>
                <TableCell align="center" sx={headCellSx}>Remaining Life (Yrs.)</TableCell>
                <TableCell align="center" sx={headCellSx}>Units</TableCell>
                <TableCell align="right" sx={headCellSx}>By Applicant / Appraiser</TableCell>
                <TableCell align="right" sx={headCellSx}>Lender Adjustments</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {replacementReserves.map((row, idx) => (
                <TableRow key={`rr-${idx}`} hover>
                  <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>{row.equipment}</TableCell>
                  <TableCell align="right" sx={cellSx}>{row.replacement_cost || '—'}</TableCell>
                  <TableCell align="center" sx={cellSx}>{row.remaining_life || '—'}</TableCell>
                  <TableCell align="center" sx={cellSx}>{row.units || '—'}</TableCell>
                  <TableCell align="right" sx={cellSx}>{row.appraiser || '—'}</TableCell>
                  <TableCell align="right" sx={cellSx}>{row.underwriter || '—'}</TableCell>
                </TableRow>
              ))}
              {carpetingReserves.length > 0 && (
                <>
                  <TableRow sx={{ bgcolor: 'grey.100' }}>
                    <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>Carpeting (Wall to Wall)</TableCell>
                    <TableCell align="right" sx={headCellSx}>Total Sq. Yds.</TableCell>
                    <TableCell align="right" sx={headCellSx}>Per Sq. Yd.</TableCell>
                    <TableCell align="center" sx={headCellSx}>Remaining Life</TableCell>
                    <TableCell align="right" sx={headCellSx}>By Applicant / Appraiser</TableCell>
                    <TableCell align="right" sx={headCellSx}>Lender Adjustments</TableCell>
                  </TableRow>
                  {carpetingReserves.map((row, idx) => (
                    <TableRow key={`carp-${idx}`} hover>
                      <TableCell sx={cellSx}>{row.area}</TableCell>
                      <TableCell align="right" sx={cellSx}>{row.total_sq_yds || '—'}</TableCell>
                      <TableCell align="right" sx={cellSx}>{row.per_sq_yd || '—'}</TableCell>
                      <TableCell align="center" sx={cellSx}>{row.remaining_life || '—'}</TableCell>
                      <TableCell align="right" sx={cellSx}>{row.appraiser || '—'}</TableCell>
                      <TableCell align="right" sx={cellSx}>{row.underwriter || '—'}</TableCell>
                    </TableRow>
                  ))}
                </>
              )}
              <TableRow sx={{ bgcolor: 'grey.50' }}>
                <TableCell colSpan={4} sx={{ ...cellSx, fontWeight: 'bold' }}>
                  Total Replacement Reserves (Enter on Pg. 1)
                </TableCell>
                <TableCell align="right" sx={{ ...cellSx, fontWeight: 'bold' }}>
                  {form216['Total Replacement Reserves'] || '—'}
                </TableCell>
                <TableCell align="right" sx={{ ...cellSx, fontWeight: 'bold' }}>
                  {form216['Total Replacement Reserves (Underwriter)'] || '—'}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>

        {/* Page 2 Middle: Operating Income Reconciliation */}
        <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
          Operating Income Reconciliation (Page 2)
        </Typography>
        <TableContainer sx={{ mb: 3 }}>
          <Table size="small" sx={{ border: '1px solid #ccc' }}>
            <TableHead>
              <TableRow>
                <TableCell align="right" sx={headCellSx}>Effective Gross Income</TableCell>
                <TableCell align="right" sx={headCellSx}>Total Operating Expenses</TableCell>
                <TableCell align="right" sx={headCellSx}>Operating Income</TableCell>
                <TableCell align="right" sx={headCellSx}>Monthly Operating Income</TableCell>
                <TableCell align="right" sx={headCellSx}>Monthly Housing Expense</TableCell>
                <TableCell align="right" sx={headCellSx}>Net Cash Flow</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell align="right" sx={cellSx}>{recon['Effective Gross Income'] || '—'}</TableCell>
                <TableCell align="right" sx={cellSx}>{recon['Total Operating Expenses'] || '—'}</TableCell>
                <TableCell align="right" sx={{ ...cellSx, fontWeight: 'bold' }}>{recon['Operating Income'] || '—'}</TableCell>
                <TableCell align="right" sx={{ ...cellSx, fontWeight: 'bold' }}>{recon['Monthly Operating Income'] || '—'}</TableCell>
                <TableCell align="right" sx={cellSx}>{recon['Monthly Housing Expense'] || '—'}</TableCell>
                <TableCell align="right" sx={{ ...cellSx, fontWeight: 'bold' }}>{recon['Net Cash Flow'] || '—'}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>

        {/* Page 2 Bottom: Comments & Signatures */}
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <Box sx={{ p: 1.5, border: '1px solid #ccc', borderRadius: 1, height: '100%' }}>
              <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                Appraiser&apos;s Comments
              </Typography>
              <Typography variant="body2" sx={{ mb: 1.5, whiteSpace: 'pre-wrap' }}>
                {form216["Appraiser's Comments"] || '—'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                <strong>Appraiser Name:</strong> {form216['Appraiser Name'] || '—'} &nbsp;|&nbsp;{' '}
                <strong>Date:</strong> {form216['Appraiser Date'] || '—'}
              </Typography>
            </Box>
          </Grid>
          <Grid item xs={12} md={6}>
            <Box sx={{ p: 1.5, border: '1px solid #ccc', borderRadius: 1, height: '100%' }}>
              <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                Underwriter&apos;s Comments and Rationale for Adjustments
              </Typography>
              <Typography variant="body2" sx={{ mb: 1.5, whiteSpace: 'pre-wrap' }}>
                {form216["Underwriter's Comments"] || '—'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                <strong>Underwriter Name:</strong> {form216['Underwriter Name'] || '—'} &nbsp;|&nbsp;{' '}
                <strong>Date:</strong> {form216['Underwriter Date'] || '—'}
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </Box>
    </Paper>
  );
};

export default Form216Section;
