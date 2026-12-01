import React from 'react';
import { SubjectInfoCard, GridInfoCard, MarketConditionsTable } from '../components/FormComponents';
import { CondoCoopProjectsTable } from '../components/tables';
import ActionButtons from '../components/ActionButtons';
import MapAndSketchExhibitsSection from '../components/MapAndSketchExhibitsSection';
import SalesComparisonSection from '../components/SalesComparisonSection';
import ComparableRentScheduleSection from '../components/ComparableRentScheduleSection';
import {
  CoopProjectDescriptionCard,
  CoopProjectInformationCard,
  CoopNeighborhoodAcceptanceCard,
} from './Coop2090Sections';
import {
  SUBJECT_EXTRA_FIELDS_2090,
  HIDDEN_SUBJECT_FIELDS_2090,
  NEIGHBORHOOD_EXTRA_FIELDS_2090,
  COOP_UNIT_DESCRIPTION_EXTRA_FIELDS,
  SALES_GRID_ROWS_2090,
} from './form2090Config';

const mergeUnique = (base = [], extra = []) => {
  const seen = new Set(base);
  const out = [...base];
  extra.forEach((f) => {
    if (!seen.has(f)) {
      seen.add(f);
      out.push(f);
    }
  });
  return out;
};

const Form2090 = ({
  data, allData, extractionAttempted, handleDataChange, editingField, setEditingField, isEditable,
  highlightedSubjectFields, highlightedContractFields, subjectFields, contractFields,
  neighborhoodFields, salesGridRows2090, comparableSales, salesHistoryFields, priorSaleHistoryFields,
  salesComparisonAdditionalInfoFields, marketConditionsRows, marketConditionsFields,
  reconciliationFields, incomeApproachFields, condoCoopProjectsRows,
  condoForeclosureFields, appraiserFields, appraisalAndReportIdentificationFields, projectSiteFields, projectInfoFields,
  projectAnalysisFields, unitDescriptionsFields, formType, comparisonData, getComparisonStyle,
  infoOfSalesFields, loading, loadingSection, handleStateRequirementCheck, stateReqLoading,
  handleClientRequirementCheck, clientReqLoading, handleEscalationCheck, escalationLoading,
  manualValidations, handleManualValidation, onSubjectRevisionButtonClick, onContractRevisionButtonClick,
  onNeighborhoodRevisionButtonClick, onSalesGridRevisionButtonClick, onReconciliationRevisionButtonClick,
  onCertificationRevisionButtonClick, on1007RevisionButtonClick,
  comparableRents, rentScheduleReconciliationFields,
  selectedFile, revisionHandlers,
}) => {
  const is1007Present = Boolean(
    formType === '2090 + 1007' ||
    allData?.formType === '2090 + 1007' ||
    (typeof formType === 'string' && formType.includes('1007')) ||
    (typeof allData?.formType === 'string' && allData?.formType.includes('1007')) ||
    data?.has_1007 === true ||
    allData?.has_1007 === true
  );

  const effectiveSubjectFields = React.useMemo(() => {
    const hiddenSet = new Set(HIDDEN_SUBJECT_FIELDS_2090.map((s) => s.toLowerCase()));
    return mergeUnique(subjectFields || [], SUBJECT_EXTRA_FIELDS_2090).filter(
      (f) => !hiddenSet.has(String(f || '').trim().toLowerCase())
    );
  }, [subjectFields]);

  const effectiveNeighborhoodFields = React.useMemo(
    () => mergeUnique(neighborhoodFields || [], NEIGHBORHOOD_EXTRA_FIELDS_2090),
    [neighborhoodFields]
  );

  const effectiveUnitDescriptionsFields = React.useMemo(
    () => mergeUnique(unitDescriptionsFields || [], COOP_UNIT_DESCRIPTION_EXTRA_FIELDS),
    [unitDescriptionsFields]
  );

  const effectiveSalesGridRows = React.useMemo(
    () => (salesGridRows2090 && salesGridRows2090.length > 0 ? salesGridRows2090 : SALES_GRID_ROWS_2090),
    [salesGridRows2090]
  );

  return (
    <>
      <ActionButtons
        handleStateRequirementCheck={handleStateRequirementCheck}
        stateReqLoading={stateReqLoading}
        handleClientRequirementCheck={handleClientRequirementCheck}
        clientReqLoading={clientReqLoading}
        handleEscalationCheck={handleEscalationCheck}
        escalationLoading={escalationLoading}
      />

      <SubjectInfoCard
        id="subject-info"
        title="Subject Information (Form 2090 Cooperative)"
        fields={effectiveSubjectFields}
        data={data}
        extractionAttempted={extractionAttempted}
        onDataChange={handleDataChange}
        isEditable={true}
        editingField={editingField}
        setEditingField={setEditingField}
        highlightedFields={highlightedSubjectFields}
        allData={allData}
        comparisonData={comparisonData}
        getComparisonStyle={getComparisonStyle}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        onRevisionButtonClick={onSubjectRevisionButtonClick}
        revisionHandlers={revisionHandlers}
      />

      <GridInfoCard
        id="contract-section"
        title="Contract Section"
        fields={contractFields}
        data={data.CONTRACT}
        cardClass="bg-secondary"
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(['CONTRACT', ...field], value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={true}
        highlightedFields={highlightedContractFields}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        onRevisionButtonClick={onContractRevisionButtonClick}
        revisionHandlers={revisionHandlers}
      />

      <GridInfoCard
        id="neighborhood-section"
        title="Neighborhood Section"
        fields={effectiveNeighborhoodFields}
        data={data.NEIGHBORHOOD}
        cardClass="bg-info"
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(['NEIGHBORHOOD', ...field], value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={true}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        onRevisionButtonClick={onNeighborhoodRevisionButtonClick}
        revisionHandlers={revisionHandlers}
      />

      <CoopNeighborhoodAcceptanceCard data={data} extractionAttempted={extractionAttempted} />

      <GridInfoCard
        id="project-site-section"
        title="Project Site"
        fields={projectSiteFields}
        data={data}
        cardClass="bg-primary"
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(field, value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={true}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        revisionHandlers={revisionHandlers}
      />

      <CoopProjectDescriptionCard data={data} extractionAttempted={extractionAttempted} />

      <CoopProjectInformationCard data={data} extractionAttempted={extractionAttempted} />

      <GridInfoCard
        id="unit-descriptions-section"
        title="Unit Descriptions"
        fields={effectiveUnitDescriptionsFields}
        data={{ ...data, ...(data?.UNIT_DESCRIPTIONS || {}) }}
        cardClass="bg-warning"
        usePre={true}
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(field, value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={true}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        revisionHandlers={revisionHandlers}
      />

      <GridInfoCard
        id="prior-sale-history-section"
        title="Prior Sale History"
        fields={priorSaleHistoryFields}
        data={data}
        cardClass="bg-dark"
        usePre={true}
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(field, value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={true}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        revisionHandlers={revisionHandlers}
      />

      <GridInfoCard
        id="info-of-sales-section"
        title="Sales Comparison Approach"
        fields={infoOfSalesFields}
        data={data.INFO_OF_SALES}
        cardClass="bg-primary"
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(['INFO_OF_SALES', ...field], value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={true}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        revisionHandlers={revisionHandlers}
      />

      <SalesComparisonSection
        data={data}
        extractionAttempted={extractionAttempted}
        handleDataChange={handleDataChange}
        editingField={editingField}
        setEditingField={setEditingField}
        salesGridRows={effectiveSalesGridRows}
        comparableSales={comparableSales}
        salesHistoryFields={salesHistoryFields}
        salesComparisonAdditionalInfoFields={salesComparisonAdditionalInfoFields}
        isEditable={true}
        allData={allData}
        formType={formType}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        onRevisionButtonClick={onSalesGridRevisionButtonClick}
        revisionHandlers={revisionHandlers}
      />

      {is1007Present && (
        <>
          <ComparableRentScheduleSection
            data={data}
            allData={allData}
            extractionAttempted={extractionAttempted}
            handleDataChange={handleDataChange}
            editingField={editingField}
            setEditingField={setEditingField}
            comparableRents={comparableRents}
            on1007RevisionButtonClick={on1007RevisionButtonClick}
            manualValidations={manualValidations}
            handleManualValidation={handleManualValidation}
            revisionHandlers={revisionHandlers}
            isEditable={isEditable}
          />
          <GridInfoCard
            id="rent-schedule-reconciliation-section"
            title="Comparable Rent Schedule Reconciliation"
            fields={rentScheduleReconciliationFields}
            data={{
              ...data,
              ...(data?.['Comparable Rent Schedule Reconciliation'] || {}),
              ...(allData?.['Comparable Rent Schedule Reconciliation'] || {}),
              ...(data?.clean_data?.['Comparable Rent Schedule Reconciliation'] || {}),
            }}
            cardClass="bg-info"
            usePre={true}
            extractionAttempted={extractionAttempted}
            onDataChange={(field, value) => handleDataChange(field, value)}
            editingField={editingField}
            setEditingField={setEditingField}
            isEditable={isEditable}
            loading={loading}
            loadingSection={loadingSection}
            manualValidations={manualValidations}
            handleManualValidation={handleManualValidation}
            revisionHandlers={revisionHandlers}
          />
        </>
      )}

      <GridInfoCard
        id="reconciliation-section"
        title="RECONCILIATION"
        fields={reconciliationFields}
        data={data.RECONCILIATION}
        cardClass="bg-secondary"
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(['RECONCILIATION', ...field], value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={isEditable}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        onRevisionButtonClick={onReconciliationRevisionButtonClick}
        revisionHandlers={revisionHandlers}
      />

      <GridInfoCard
        id="income-approach-section"
        title="Income Approach"
        fields={incomeApproachFields}
        data={data}
        cardClass="bg-danger"
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(field, value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={isEditable}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        revisionHandlers={revisionHandlers}
      />

      <CondoCoopProjectsTable
        id="condo-coop-section"
        title="CONDO/CO-OP PROJECTS"
        data={data}
        onDataChange={handleDataChange}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={isEditable}
        condoCoopProjectsRows={condoCoopProjectsRows}
        extractionAttempted={extractionAttempted}
        revisionHandlers={revisionHandlers}
      />

      <GridInfoCard
        id="condo-foreclosure-section"
        fields={condoForeclosureFields}
        data={data.CONDO_FORECLOSURE}
        cardClass="bg-primary"
        usePre={true}
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(['CONDO_FORECLOSURE', ...field], value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={isEditable}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        revisionHandlers={revisionHandlers}
      />

      <GridInfoCard
        id="market-conditions-summary"
        title="Market Conditions Narrative"
        fields={marketConditionsFields}
        data={{ ...data, ...(data?.MARKET_CONDITIONS || {}) }}
        cardClass="bg-warning"
        usePre={true}
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(['MARKET_CONDITIONS', field], value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={isEditable}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        revisionHandlers={revisionHandlers}
      />

      <MarketConditionsTable
        id="market-conditions-section"
        data={data}
        onDataChange={(field, value) => handleDataChange(field, value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={isEditable}
        marketConditionsRows={marketConditionsRows}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        revisionHandlers={revisionHandlers}
      />

      <GridInfoCard
        id="appraiser-section"
        title="CERTIFICATION"
        fields={appraiserFields}
        data={data.CERTIFICATION}
        cardClass="bg-info"
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(['CERTIFICATION', ...field], value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={isEditable}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        onRevisionButtonClick={onCertificationRevisionButtonClick}
        revisionHandlers={revisionHandlers}
      />

      <GridInfoCard
        id="uspap-identification-section"
        title="USPAP / Appraisal and Report Identification"
        fields={appraisalAndReportIdentificationFields}
        data={data?.USPAP_IDENTIFICATION || data?.['USPAP / Report Identification'] || {}}
        cardClass="bg-info"
        extractionAttempted={extractionAttempted}
        onDataChange={(field, value) => handleDataChange(['USPAP_IDENTIFICATION', ...field], value)}
        editingField={editingField}
        setEditingField={setEditingField}
        isEditable={true}
        allData={allData}
        loading={loading}
        loadingSection={loadingSection}
        manualValidations={manualValidations}
        handleManualValidation={handleManualValidation}
        revisionHandlers={revisionHandlers}
      />

      <MapAndSketchExhibitsSection id="map-sketch-exhibits-section" data={data} allData={allData} selectedFile={selectedFile} />
    </>
  );
};

export default Form2090;
