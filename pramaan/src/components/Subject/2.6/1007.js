import React from 'react';
import { SubjectInfoCard, GridInfoCard } from '../components/FormComponents';
import ActionButtons from '../components/ActionButtons';
import MapAndSketchExhibitsSection from '../components/MapAndSketchExhibitsSection';
import ComparableRentScheduleSection from '../components/ComparableRentScheduleSection';

const Form1007 = ({
  data, allData, extractionAttempted, handleDataChange, editingField, setEditingField,
  highlightedSubjectFields, subjectFields, appraiserFields, appraisalAndReportIdentificationFields,
  comparableRents, rentScheduleReconciliationFields,
  comparisonData, getComparisonStyle, loading, loadingSection,
  handleStateRequirementCheck, stateReqLoading, handleClientRequirementCheck, clientReqLoading,
  handleEscalationCheck, escalationLoading, manualValidations, handleManualValidation,
  onSubjectRevisionButtonClick, onCertificationRevisionButtonClick,
  on1007RevisionButtonClick, selectedFile, revisionHandlers
}) => {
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
        title="Subject Information"
        fields={subjectFields}
        hideEmptyFields={true}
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
        isEditable={true}
      />

      <GridInfoCard
        id="rent-schedule-reconciliation-section"
        title="Comparable Rent Schedule Reconciliation"
        fields={rentScheduleReconciliationFields}
        data={{
          ...data,
          ...(data?.['Comparable Rent Schedule Reconciliation'] || {}),
          ...(allData?.['Comparable Rent Schedule Reconciliation'] || {}),
          ...(data?.clean_data?.['Comparable Rent Schedule Reconciliation'] || {})
        }}
        cardClass="bg-info"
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

      {(() => {
        const certData = data?.CERTIFICATION || {};
        const hasCertValues = Array.isArray(appraiserFields) && appraiserFields.length > 0
          ? appraiserFields.some(f => {
              const k = typeof f === 'string' ? f : (f?.name || f?.key || f?.label);
              const v = k ? certData[k] : undefined;
              return v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '—';
            })
          : Object.values(certData).some(v => v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '—');
        if (!hasCertValues) return null;
        return (
          <GridInfoCard
            id="appraiser-section"
            title="CERTIFICATION"
            fields={appraiserFields}
            hideEmptyFields={true}
            data={certData}
            cardClass="bg-info"
            extractionAttempted={extractionAttempted}
            onDataChange={(field, value) => handleDataChange(['CERTIFICATION', ...field], value)}
            editingField={editingField}
            setEditingField={setEditingField}
            isEditable={true}
            allData={allData}
            loading={loading}
            loadingSection={loadingSection}
            manualValidations={manualValidations}
            handleManualValidation={handleManualValidation}
            onRevisionButtonClick={onCertificationRevisionButtonClick}
            revisionHandlers={revisionHandlers}
          />
        );
      })()}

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

export default Form1007;
