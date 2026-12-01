import React from 'react';
import { Card, CardContent, CardHeader, Typography } from '@mui/material';

const hasVal = (v) => v !== undefined && v !== null && String(v).trim() !== '';

const cellBg = (val, extractionAttempted) => {
  if (!extractionAttempted) return '#ffffff';
  return hasVal(val) ? '#76ff03' : '#ff1744';
};

const Cb = ({ checked, label }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', marginRight: 12, whiteSpace: 'nowrap', color: '#111', fontSize: '14px' }}>
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 15,
        height: 15,
        border: '1.5px solid #000',
        marginRight: 5,
        fontSize: 12,
        fontWeight: 700,
        lineHeight: 1,
        backgroundColor: '#fff',
        color: '#000',
      }}
    >
      {checked ? '✕' : ''}
    </span>
    <span>{label}</span>
  </span>
);

const isYes = (v) => String(v || '').trim().toLowerCase().startsWith('y');
const isNo = (v) => String(v || '').trim().toLowerCase() === 'no' || String(v || '').trim().toLowerCase() === 'n';

const ValBox = ({ val, extractionAttempted, minWidth = 70 }) => (
  <span
    style={{
      display: 'inline-block',
      minWidth,
      padding: '1px 6px',
      borderRadius: 2,
      backgroundColor: cellBg(val, extractionAttempted),
      color: !hasVal(val) && extractionAttempted ? '#fff' : '#000',
      fontWeight: 500,
    }}
  >
    {hasVal(val) ? String(val) : ' '}
  </span>
);

const tdStyle = {
  border: '1px solid #000',
  padding: '5px 8px',
  fontSize: '14px',
  color: '#111',
  verticalAlign: 'middle',
};

const hdrTdStyle = {
  ...tdStyle,
  backgroundColor: '#bdbdbd',
  fontWeight: 700,
  textAlign: 'center',
  color: '#000',
};

const vertLabelStyle = {
  border: '1px solid #000',
  backgroundColor: '#000',
  color: '#fff',
  fontWeight: 700,
  fontSize: '13px',
  writingMode: 'vertical-rl',
  transform: 'rotate(180deg)',
  textAlign: 'center',
  width: '26px',
  minWidth: '26px',
  padding: '6px 3px',
  letterSpacing: '0.5px',
};

export const CoopProjectDescriptionCard = ({ data = {}, extractionAttempted = true }) => {
  const p = { ...data, ...(data?.PROJECT_INFO || {}), ...(data?.['Project Information'] || {}) };

  const statusRaw = String(p['Existing/Proposed/Under Construction'] || p['Existing/Proposed/Under Const.'] || '').toLowerCase();
  const descRaw = String(p['Project Description'] || '').toLowerCase();
  const occRaw = String(p['Project Primary Occupancy'] || '').toLowerCase();
  const mgmtRaw = String(p['Cooperative Project Management'] || '').toLowerCase();

  return (
    <Card id="project-description-section" sx={{ mb: 3, borderRadius: 2, boxShadow: 2 }}>
      <CardHeader
        title={<Typography variant="h6" sx={{ fontWeight: 600 }}>Project Description</Typography>}
        sx={{ py: 1, borderBottom: '1px solid #e0e0e0' }}
      />
      <CardContent sx={{ p: 1.5, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', backgroundColor: '#fff' }}>
          <tbody>
            <tr>
              <td rowSpan={16} style={vertLabelStyle}>PROJECT DESCRIPTION</td>
              <td style={hdrTdStyle} colSpan={2}>General Description</td>
              <td style={hdrTdStyle} colSpan={2}>General Description</td>
              <td style={hdrTdStyle} colSpan={2}>General Description</td>
              <td style={hdrTdStyle} colSpan={2}>Car Storage</td>
            </tr>
            <tr>
              <td style={tdStyle}># of Units</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['# of Units'], extractionAttempted) }}>{p['# of Units'] || ''}</td>
              <td style={tdStyle} colSpan={2}><Cb checked={statusRaw.includes('exist')} label="Existing" /></td>
              <td style={tdStyle}>Condition</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Condition'], extractionAttempted) }}>{p['Condition'] || ''}</td>
              <td style={tdStyle}>Type of Parking</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Type of Parking'] || p['Type'], extractionAttempted) }}>{p['Type of Parking'] || p['Type'] || ''}</td>
            </tr>
            <tr>
              <td style={tdStyle}># of Buildings</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['# of Buildings'], extractionAttempted) }}>{p['# of Buildings'] || ''}</td>
              <td style={tdStyle} colSpan={2}><Cb checked={statusRaw.includes('propos')} label="Proposed" /></td>
              <td style={tdStyle}>Exterior Walls</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Exterior Walls'], extractionAttempted) }}>{p['Exterior Walls'] || ''}</td>
              <td style={tdStyle}>Guest Parking</td>
              <td style={tdStyle}>
                <Cb checked={isYes(p['Guest Parking'])} label="Yes" />
                <Cb checked={isNo(p['Guest Parking'])} label="No" />
              </td>
            </tr>
            <tr>
              <td style={tdStyle}># of Stories</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['# of Stories'], extractionAttempted) }}>{p['# of Stories'] || ''}</td>
              <td style={tdStyle} colSpan={2}><Cb checked={statusRaw.includes('under')} label="Under Construction" /></td>
              <td style={tdStyle}>Roof Surface</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Roof Surface'], extractionAttempted) }}>{p['Roof Surface'] || ''}</td>
              <td style={tdStyle}>Total # of Parking Spaces</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Total # of Parking Spaces'] || p['Total # Parking'], extractionAttempted) }}>{p['Total # of Parking Spaces'] || p['Total # Parking'] || ''}</td>
            </tr>
            <tr>
              <td style={tdStyle}># of Elevators</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['# of Elevators'], extractionAttempted) }}>{p['# of Elevators'] || ''}</td>
              <td style={tdStyle}>Year Built</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Year Built'], extractionAttempted) }}>{p['Year Built'] || ''}</td>
              <td style={tdStyle}>Window Type</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Window Type'], extractionAttempted) }}>{p['Window Type'] || ''}</td>
              <td style={tdStyle}>Ratio (spaces/units)</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Ratio (spaces/units)'], extractionAttempted) }}>{p['Ratio (spaces/units)'] || ''}</td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={8}>
                <strong style={{ marginRight: 10 }}>Project Description</strong>
                <Cb checked={descRaw === 'detached'} label="Detached" />
                <Cb checked={descRaw.includes('row') || descRaw.includes('town')} label="Row or Townhouse" />
                <Cb checked={descRaw === 'garden'} label="Garden" />
                <Cb checked={descRaw.includes('mid')} label="Mid-Rise" />
                <Cb checked={descRaw.includes('high')} label="High-Rise" />
                <Cb
                  checked={hasVal(p['Project Description']) && !['detached', 'garden'].includes(descRaw) && !descRaw.includes('row') && !descRaw.includes('town') && !descRaw.includes('mid') && !descRaw.includes('high')}
                  label="Other (describe)"
                />
                <ValBox val={p['Project Description']} extractionAttempted={extractionAttempted} minWidth={100} />
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={8}>
                <strong style={{ marginRight: 10 }}>Project Primary Occupancy</strong>
                <Cb checked={occRaw.includes('princ')} label="Principle Residence" />
                <Cb checked={occRaw.includes('second')} label="Second Home or Recreational" />
                <Cb checked={occRaw.includes('tenant') || occRaw.includes('invest')} label="Tenant" />
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={8}>
                <strong style={{ marginRight: 10 }}>Cooperative Project Management</strong>
                <Cb checked={mgmtRaw.includes('sponsor') || mgmtRaw.includes('develop')} label="Sponsor/Developer" />
                <Cb checked={mgmtRaw.includes('board')} label="Cooperative Board" />
                <Cb checked={mgmtRaw.includes('agent')} label="Management Agent - Provide name of management company." />
                <ValBox val={p['Management Company'] || p['Management Group']} extractionAttempted={extractionAttempted} minWidth={260} />
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={8}>
                <span style={{ marginRight: 12 }}>Is the cooperative project part of a master association?</span>
                <Cb checked={isYes(p['Is the cooperative project part of a master association?'])} label="Yes" />
                <Cb checked={isNo(p['Is the cooperative project part of a master association?'])} label="No" />
                <span style={{ marginLeft: 8, marginRight: 6 }}>If Yes, describe</span>
                <span>{p['Master Association Description'] || ''}</span>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={8}>
                <span style={{ marginRight: 12 }}>Was the project created by the conversion of existing building(s) into a cooperative?</span>
                <Cb checked={isYes(p['Was the project created by the conversion of existing building(s) into a cooperative?'])} label="Yes" />
                <Cb checked={isNo(p['Was the project created by the conversion of existing building(s) into a cooperative?'])} label="No" />
                <span style={{ marginLeft: 8 }}>If Yes, describe the original use and date of conversion. {p['Conversion Original Use and Date'] || ''}</span>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={8}>
                <span style={{ marginRight: 12 }}>Is there any commercial space in the project?</span>
                <Cb checked={isYes(p['Is there any commercial space in the project?'])} label="Yes" />
                <Cb checked={isNo(p['Is there any commercial space in the project?'])} label="No" />
                <span style={{ marginLeft: 8 }}>If Yes, describe and indicate the number of commercial units and the overall percentage of the commercial space. {p['Commercial Space Description'] || ''}</span>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={8}>
                <span style={{ marginRight: 10 }}>Describe the project amenities (including security features, recreational facilities, etc.).</span>
                <ValBox val={p['Describe the project amenities (including security features, recreational facilities, etc.).'] || p['Describe the common elements and recreational facilities.']} extractionAttempted={extractionAttempted} minWidth={250} />
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={8}>
                <span style={{ marginRight: 12 }}>Are the units and project amenities typical and complete?</span>
                <Cb checked={isYes(p['Are the units and project amenities typical and complete?'])} label="Yes" />
                <Cb checked={isNo(p['Are the units and project amenities typical and complete?'])} label="No" />
                <span style={{ marginLeft: 8 }}>If No, describe {p['Units and Amenities Incomplete Description'] || ''}</span>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={8}>
                <span style={{ marginRight: 10 }}>Describe the condition of the project and quality of construction.</span>
                <ValBox val={p['Describe the condition of the project and quality of construction.']} extractionAttempted={extractionAttempted} minWidth={300} />
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={8}>
                <span style={{ marginRight: 12 }}>Are there fees, other than regular monthly maintenance fees or monthly assessments, such as special assessments, etc. for use of facilities?</span>
                <Cb checked={isYes(p['Are there fees, other than regular monthly maintenance fees or monthly assessments, such as special assessments, etc. for use of facilities?'])} label="Yes" />
                <Cb checked={isNo(p['Are there fees, other than regular monthly maintenance fees or monthly assessments, such as special assessments, etc. for use of facilities?'])} label="No" />
                <span style={{ marginLeft: 8 }}>If Yes, describe and comment on compatibility to other projects in the market area. {p['Additional Facilities Fee Description'] || ''}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
};

export const CoopProjectInformationCard = ({ data = {}, extractionAttempted = true }) => {
  const p = { ...data, ...(data?.PROJECT_INFO || {}), ...(data?.['Project Information'] || {}) };
  const u = { ...data, ...(data?.UNIT_DESCRIPTIONS || {}), ...(data?.['Unit Descriptions'] || {}) };
  const pa = { ...data, ...(data?.PROJECT_ANALYSIS || {}), ...(data?.['Project Analysis'] || {}) };
  const blanketRows = data?.PROJECT_BLANKET_FINANCING || data?.clean_data?.PROJECT_BLANKET_FINANCING || [];
  const occRows = data?.PROJECT_OCCUPANCY || data?.clean_data?.PROJECT_OCCUPANCY || [];

  const dsType = String(p['Data Source Type'] || '').toLowerCase();
  const budgetTxt = String(pa['I did did not analyze the cooperative project budget for the current year. Explain the results of the analysis of the budget (adequacy of fees, reserves, etc.), or why the analysis was not performed.'] || '');
  const budgetDid = budgetTxt.toLowerCase().startsWith('did:') || (budgetTxt.toLowerCase().includes('did analyze') && !budgetTxt.toLowerCase().includes('did not'));
  const budgetDidNot = budgetTxt.toLowerCase().startsWith('did not') || budgetTxt.toLowerCase().includes('did not');

  return (
    <Card id="project-info-section" sx={{ mb: 3, borderRadius: 2, boxShadow: 2 }}>
      <CardHeader
        title={<Typography variant="h6" sx={{ fontWeight: 600 }}>Cooperative Project Information</Typography>}
        sx={{ py: 1, borderBottom: '1px solid #e0e0e0' }}
      />
      <CardContent sx={{ p: 1.5, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: '#fff' }}>
          <tbody>
            <tr>
              <td rowSpan={25} style={vertLabelStyle}>COOPERATIVE PROJECT INFORMATION</td>
              <td style={tdStyle} colSpan={4}>
                <strong>The following cooperative project information, including financing and occupancy data, is required to be current within 30 days of the Effective Date of Appraisal/Inspection.</strong>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={4}>
                <span style={{ marginRight: 10 }}>The appraiser's data source(s) for the cooperative project information is</span>
                <Cb checked={dsType.includes('management')} label="Management Agent," />
                <Cb checked={dsType.includes('board')} label="Cooperative Board," />
                <Cb checked={dsType.includes('sponsor') || dsType.includes('develop')} label="Sponsor/Developer," />
                <Cb checked={dsType.includes('other')} label="Other (describe)" />
                <div style={{ marginTop: 4 }}>
                  <span style={{ marginRight: 8 }}>Identify the data source(s) by name, title, company address, and telephone number and report the effective date of data source(s).</span>
                  <ValBox val={p['Data source(s) for project information']} extractionAttempted={extractionAttempted} minWidth={260} />
                </div>
              </td>
            </tr>
            <tr>
              <td style={tdStyle}>Number of shares issued and outstanding for the Cooperative Corporation</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Number of shares issued and outstanding for the Cooperative Corporation'], extractionAttempted), width: 110 }}>
                {p['Number of shares issued and outstanding for the Cooperative Corporation'] || ''}
              </td>
              <td style={tdStyle}>Number of shares attributable to the subject unit</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Number of shares attributable to the subject unit'], extractionAttempted), width: 110 }}>
                {p['Number of shares attributable to the subject unit'] || ''}
              </td>
            </tr>
            <tr>
              <td style={tdStyle}><em>Pro rata</em> share of the project blanket financing attributable to the subject unit</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Pro-rata share of the project blanket financing attributable to the subject unit'], extractionAttempted) }}>
                {p['Pro-rata share of the project blanket financing attributable to the subject unit'] || ''}
              </td>
              <td style={tdStyle}><em>Pro rata</em> share of each lien attributable to the subject unit</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['Pro-rata share of each lien attributable to the subject unit'], extractionAttempted) }}>
                {p['Pro-rata share of each lien attributable to the subject unit'] || ''}
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={4}>
                <span style={{ marginRight: 6 }}>Monthly Maintenance Fee (or Monthly Assessment Unit Charge) $</span>
                <ValBox val={u['Unit Charge$'] || p['Monthly Maintenance Fee']} extractionAttempted={extractionAttempted} minWidth={70} />
                <span style={{ margin: '0 6px' }}>x 12 Months = $</span>
                <ValBox val={u['per month X 12 = $'] || u['per year']} extractionAttempted={extractionAttempted} minWidth={90} />
                <span style={{ marginLeft: 6 }}>per year</span>
                <div style={{ marginTop: 4 }}>
                  <span style={{ marginRight: 6 }}>Annual maintenance fee (or assessment charge) divided by the square feet of gross living area for the subject unit = $</span>
                  <ValBox val={u['Annual assessment charge per year per square feet of gross living area = $']} extractionAttempted={extractionAttempted} minWidth={70} />
                </div>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={4}>
                <span style={{ marginRight: 12 }}>Is the Sponsor/Developer in Control of the Cooperative Corporation?</span>
                <Cb checked={isYes(p['Is the Sponsor/Developer in Control of the Cooperative Corporation?'])} label="Yes" />
                <Cb checked={isNo(p['Is the Sponsor/Developer in Control of the Cooperative Corporation?'])} label="No" />
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={4}>
                <span style={{ marginRight: 12 }}>Is the Sponsor/Developer offering any types of sales or financing concessions (such as a maintenance fee rebate or credit, etc.) with the transfer of units in the project?</span>
                <Cb checked={isYes(p['Is the Sponsor/Developer offering any types of sales or financing concessions (such as a maintenance fee rebate or credit, etc.) with the transfer of units in the project?'])} label="Yes" />
                <Cb checked={isNo(p['Is the Sponsor/Developer offering any types of sales or financing concessions (such as a maintenance fee rebate or credit, etc.) with the transfer of units in the project?'])} label="No" />
                <span style={{ marginLeft: 8 }}>If Yes, describe {p['Sponsor/Developer Concessions Description'] || ''}</span>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={4}>
                <span style={{ marginRight: 12 }}>Is the project subject to ground rent?</span>
                <Cb checked={isYes(p['Is the project subject to ground rent?'])} label="Yes" />
                <Cb checked={isNo(p['Is the project subject to ground rent?'])} label="No" />
                <span style={{ marginLeft: 8 }}>If Yes, $ {p['Ground Rent $ per year'] || ''} per year (describe terms and conditions) {p['Ground Rent Terms and Conditions'] || ''}</span>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={4}>
                <span style={{ marginRight: 12 }}>Are any of the project facilities leased to or by the Cooperative Corporation?</span>
                <Cb checked={isYes(p['Are any of the project facilities leased to or by the Cooperative Corporation?'])} label="Yes" />
                <Cb checked={isNo(p['Are any of the project facilities leased to or by the Cooperative Corporation?'])} label="No" />
                <span style={{ marginLeft: 8 }}>If Yes, describe which facilities and note any fees for their use. {p['Leased Facilities Description'] || ''}</span>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={4}>
                <span style={{ marginRight: 12 }}>Is the subject property the recipient of any tax abatements or exemptions?</span>
                <Cb checked={isYes(p['Is the subject property the recipient of any tax abatements or exemptions?'])} label="Yes" />
                <Cb checked={isNo(p['Is the subject property the recipient of any tax abatements or exemptions?'])} label="No" />
                <span style={{ marginLeft: 8 }}>If Yes, note the remaining term, provisions for escalation of real estate taxes and the dollar amount. {p['Tax Abatements or Exemptions Description'] || ''}</span>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={4}>
                <span style={{ marginRight: 12 }}>Are any of the units in the project subject to a stock transfer fee (such as waiver of options fees, flip taxes, etc.)?</span>
                <Cb checked={isYes(p['Are any of the units in the project subject to a stock transfer fee (such as waiver of options fees, flip taxes, etc.)?'])} label="Yes" />
                <Cb checked={isNo(p['Are any of the units in the project subject to a stock transfer fee (such as waiver of options fees, flip taxes, etc.)?'])} label="No" />
                <span style={{ marginLeft: 8 }}>If Yes, describe {p['Stock Transfer Fee Description'] || ''}</span>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={3}>How many owners of units in the project are two or more months delinquent in the payment of their financial obligations to the Cooperative Corporation?</td>
              <td style={{ ...tdStyle, backgroundColor: cellBg(p['How many owners of units in the project are two or more months delinquent in the payment of their financial obligations to the Cooperative Corporation?'], extractionAttempted) }}>
                {p['How many owners of units in the project are two or more months delinquent in the payment of their financial obligations to the Cooperative Corporation?'] || ''}
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={4}>
                <span style={{ marginRight: 12 }}>Does any single entity (the same individual, investor group, partnership, or corporation, as well as the developer or sponsor) own more than 10% of the stock or shares in the Cooperative Corporation and the related occupancy rights?</span>
                <Cb checked={isYes(p['Does any single entity (the same individual, investor group, partnership, or corporation, as well as the developer or sponsor) own more than 10% of the stock or shares in the Cooperative Corporation and the related occupancy rights?'])} label="Yes" />
                <Cb checked={isNo(p['Does any single entity (the same individual, investor group, partnership, or corporation, as well as the developer or sponsor) own more than 10% of the stock or shares in the Cooperative Corporation and the related occupancy rights?'])} label="No" />
                <span style={{ marginLeft: 8 }}>If Yes, describe {p['10% Ownership Description'] || ''}</span>
              </td>
            </tr>
            <tr>
              <td style={tdStyle} colSpan={4}>
                <span style={{ marginRight: 8 }}>I</span>
                <Cb checked={budgetDid} label="did" />
                <Cb checked={budgetDidNot} label="did not" />
                <span style={{ marginRight: 8 }}>analyze the cooperative project budget for the current year. Explain the results of the analysis of the budget (adequacy of fees, reserves, etc.), or why the analysis was not performed.</span>
                <div style={{ marginTop: 4 }}>
                  <ValBox val={budgetTxt} extractionAttempted={extractionAttempted} minWidth={350} />
                </div>
              </td>
            </tr>

            {/* Project Blanket Financing Sub-table */}
            <tr>
              <td style={hdrTdStyle} colSpan={4}>Project Blanket Financing</td>
            </tr>
            <tr>
              <td style={{ padding: 0, border: '1px solid #000' }} colSpan={4}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={tdStyle}>Lien Priority</th>
                      <th style={tdStyle}>Lien Type (Mortgage, Line of Credit, etc.)</th>
                      <th style={tdStyle}>Mortgage Balance</th>
                      <th style={tdStyle}>Balloon Mortgage</th>
                      <th style={tdStyle}>Remaining Term</th>
                      <th style={tdStyle}>Monthly Payment</th>
                      <th style={tdStyle}>Interest Rate</th>
                      <th style={tdStyle}>Fixed/Variable Rate</th>
                      <th style={tdStyle}>Lien holder</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(blanketRows.length > 0 ? blanketRows : [{ 'Lien Priority': 'First' }, { 'Lien Priority': 'Second' }, { 'Lien Priority': 'Other' }]).map((row, idx) => (
                      <tr key={idx}>
                        <td style={tdStyle}>{row['Lien Priority'] || ''}</td>
                        <td style={tdStyle}>{row['Lien Type'] || ''}</td>
                        <td style={tdStyle}>{row['Mortgage Balance'] ? `$ ${row['Mortgage Balance']}` : '$'}</td>
                        <td style={tdStyle}>{row['Balloon Mortgage'] || ''}</td>
                        <td style={tdStyle}>{row['Remaining Term'] || ''}</td>
                        <td style={tdStyle}>{row['Monthly Payment'] ? `$ ${row['Monthly Payment']}` : '$'}</td>
                        <td style={tdStyle}>{row['Interest Rate'] ? `${row['Interest Rate']} %` : '%'}</td>
                        <td style={tdStyle}>{row['Fixed/Variable Rate'] || ''}</td>
                        <td style={tdStyle}>{row['Lien Holder'] || ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </td>
            </tr>

            {/* Project Occupancy Sub-table */}
            <tr>
              <td style={hdrTdStyle} colSpan={4}>Project Occupancy</td>
            </tr>
            <tr>
              <td style={{ padding: 0, border: '1px solid #000' }} colSpan={4}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={tdStyle}>Unit Ownership and Occupancy</th>
                      <th style={{ ...tdStyle, textAlign: 'center', width: 140 }}># of Units</th>
                      <th style={{ ...tdStyle, textAlign: 'center', width: 160 }}>% of the Project</th>
                    </tr>
                  </thead>
                  <tbody>
                    {occRows.map((row, idx) => (
                      <tr key={idx}>
                        <td style={{ ...tdStyle, fontWeight: row['Unit Ownership and Occupancy'] === 'Total' ? 700 : 400 }}>
                          {row['Unit Ownership and Occupancy'] || ''}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'center', backgroundColor: cellBg(row['# of Units'], extractionAttempted) }}>
                          {row['# of Units'] || ''}
                        </td>
                        <td style={{ ...tdStyle, textAlign: 'center', backgroundColor: cellBg(row['% of the Project'], extractionAttempted) }}>
                          {row['% of the Project'] || ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
};

export const CoopNeighborhoodAcceptanceCard = ({ data = {}, extractionAttempted = true }) => {
  const nb = { ...data, ...(data?.NEIGHBORHOOD || {}), ...(data?.Neighborhood || {}) };
  const qKey = 'Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood?';
  const dKey = 'Is there a demonstrated market acceptance of the cooperative form of ownership in the subject neighborhood? If No, describe';
  const ans = nb[qKey];
  const desc = nb[dKey];

  return (
    <Card id="coop-neighborhood-acceptance-section" sx={{ mb: 3, borderRadius: 2, boxShadow: 2 }}>
      <CardContent sx={{ p: 1.5, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', backgroundColor: '#fff' }}>
          <tbody>
            <tr>
              <td style={{ ...tdStyle, backgroundColor: cellBg(ans, extractionAttempted) }}>
                <span style={{ marginRight: 12, fontWeight: 500 }}>{qKey}</span>
                <Cb checked={isYes(ans)} label="Yes" />
                <Cb checked={isNo(ans)} label="No" />
                <span style={{ marginLeft: 10, marginRight: 6 }}>If No, describe</span>
                <span>{hasVal(desc) ? String(desc) : ''}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
};

export const CoopArrayTableCard = () => null;
