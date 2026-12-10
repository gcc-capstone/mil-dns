type ImportExportProps = {
  onBack: () => void;
};

export function ImportExport({ onBack }: ImportExportProps) {
  return (
    <>
      <h1>Import / Export Records</h1>

      <h2>Import from Excel</h2>
      <input type="file" accept=".xlsx" />

      <h2>Export to Excel</h2>
      <button>Export Records</button>

      <br />

      <button type="button" onClick={onBack}>
        Back
      </button>
    </>
  );
}