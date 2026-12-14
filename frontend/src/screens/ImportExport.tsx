import { useMemo, useRef, useState, type DragEvent } from "react";
import { createDevice } from "../api";
import { useAppData } from "../AppData";
import { Banner } from "../components/Banner";
import { StatusBadge } from "../components/Badges";
import { EmptyState } from "../components/EmptyState";
import { Icon } from "../components/Icon";
import { PageHeader } from "../components/PageHeader";
import { DEVICE_TYPE_LABELS } from "../format";
import { Link } from "../router";
import {
  EXPECTED_COLUMNS,
  SpreadsheetError,
  buildBlankWorkbook,
  buildDevicesWorkbook,
  countStates,
  downloadWorkbook,
  exportFileName,
  orderForImport,
  parseWorkbook,
  toCreateRequest,
  validateRows,
  type CheckedRow,
} from "../spreadsheet";
import "../styles/import-export.css";

type Review = { fileName: string; rows: CheckedRow[] };
type RowResult = { added: boolean; message: string };
type Outcome = { added: number; failed: number };

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function ResultBadge({ row, result }: { row: CheckedRow; result?: RowResult }) {
  if (result) {
    return result.added ? (
      <span className="badge badge-ok">
        <Icon name="check" size={13} />
        Added
      </span>
    ) : (
      <span className="badge badge-danger">Failed</span>
    );
  }
  if (row.state === "ready") return <span className="badge badge-ok">Ready</span>;
  if (row.state === "duplicate") return <span className="badge badge-warn">Duplicate</span>;
  return <span className="badge badge-danger">Invalid</span>;
}

export function ImportExport() {
  const { devices, users } = useAppData();
  const fileInput = useRef<HTMLInputElement>(null);

  const [review, setReview] = useState<Review | null>(null);
  const [fileError, setFileError] = useState<{ title: string; text: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [results, setResults] = useState<Record<number, RowResult>>({});
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const [showSelection, setShowSelection] = useState(false);
  const [deselected, setDeselected] = useState<Set<number>>(new Set());
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [blankError, setBlankError] = useState("");

  const records = devices.data;
  const ready = !devices.loading && !devices.error;
  const importing = progress !== null;

  const selectedDevices = useMemo(
    () => records.filter((device) => !deselected.has(device.id)),
    [records, deselected]
  );
  const counts = useMemo(() => (review ? countStates(review.rows) : null), [review]);

  const importPending = review !== null && outcome === null && (counts?.ready ?? 0) > 0;

  // Only one primary button at a time: importing wins once rows are ready,
  // then exporting a chosen set. Otherwise neither card needs the accent.
  const exportSelectedIsPrimary = showSelection && !importPending && !importing;

  async function readFile(file: File | undefined) {
    if (!file) return;
    setFileError(null);
    setReview(null);
    setResults({});
    setOutcome(null);
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setFileError({
        title: "This is not an .xlsx file",
        text: `Choose an Excel workbook that ends in .xlsx. The expected columns are ${EXPECTED_COLUMNS}.`,
      });
      return;
    }
    setReading(true);
    try {
      const rows = await parseWorkbook(await file.arrayBuffer());
      setReview({ fileName: file.name, rows: validateRows(rows, records, users) });
    } catch (error) {
      if (error instanceof SpreadsheetError) {
        const titles = {
          unreadable: "This file could not be read",
          "no-header": "No header row we recognise",
          "no-rows": "No devices in this file",
        };
        setFileError({
          title: titles[error.kind],
          text: `${error.message} The expected columns are ${EXPECTED_COLUMNS}. Hostname, device name and IPv4 address are required.`,
        });
      } else {
        setFileError({
          title: "This file could not be read",
          text: `It may be damaged or not an Excel workbook. The expected columns are ${EXPECTED_COLUMNS}.`,
        });
      }
    } finally {
      setReading(false);
    }
  }

  function chooseDifferentFile() {
    setReview(null);
    setResults({});
    setOutcome(null);
    setFileError(null);
    fileInput.current?.click();
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (!ready || reading || importing) return;
    void readFile(event.dataTransfer.files[0]);
  }

  async function runImport() {
    if (!review) return;
    const readyRows = review.rows.filter((row) => row.state === "ready");
    const { ordered, stuck } = orderForImport(readyRows);
    const next: Record<number, RowResult> = {};
    const failedHosts = new Set<string>();
    let added = 0;
    let failed = 0;
    setResults({});
    setOutcome(null);

    for (const row of stuck) {
      next[row.rowNumber] = {
        added: false,
        message: "Connects through a device that connects back to it. Remove the loop and import again",
      };
      failed += 1;
    }
    setResults({ ...next });

    for (const [index, row] of ordered.entries()) {
      setProgress({ done: index + 1, total: ordered.length });
      const parent = row.upstream.trim().toLowerCase();
      if (parent && failedHosts.has(parent)) {
        next[row.rowNumber] = { added: false, message: `"${row.upstream}" was not added, so this device was skipped` };
        failedHosts.add(row.hostname.trim().toLowerCase());
        failed += 1;
      } else {
        try {
          await createDevice(toCreateRequest(row));
          next[row.rowNumber] = { added: true, message: "" };
          added += 1;
        } catch (error) {
          next[row.rowNumber] = {
            added: false,
            message: error instanceof Error ? error.message : "The device could not be added",
          };
          failedHosts.add(row.hostname.trim().toLowerCase());
          failed += 1;
        }
      }
      setResults({ ...next });
    }

    await devices.reload();
    setProgress(null);
    setOutcome({ added, failed });
  }

  async function downloadBlank() {
    setBlankError("");
    try {
      downloadWorkbook(await buildBlankWorkbook(), "frontline-dns-blank-spreadsheet.xlsx");
    } catch {
      setBlankError("The blank spreadsheet could not be created. Try again.");
    }
  }

  async function exportDevices(list: typeof records) {
    setExportError("");
    setExporting(true);
    try {
      downloadWorkbook(await buildDevicesWorkbook(list), exportFileName());
    } catch {
      setExportError("The spreadsheet could not be created. Try again.");
    } finally {
      setExporting(false);
    }
  }

  function toggleDevice(id: number) {
    setDeselected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allSelected = records.length > 0 && selectedDevices.length === records.length;
  const someSelected = selectedDevices.length > 0 && !allSelected;

  return (
    <div className="page">
      <PageHeader
        title="Import & export"
        subtitle="Move device records between Frontline DNS and Excel. Importing adds hostnames to DNS. Exporting makes a spreadsheet you can share or print."
      />

      {devices.error && (
        <Banner
          tone="error"
          title="Devices could not be loaded"
          action={
            <button type="button" className="btn btn-sm" onClick={() => void devices.reload()}>
              Try again
            </button>
          }
        >
          {devices.error} Importing and exporting need the device list to check for repeated devices.
        </Banner>
      )}

      <div className="io-grid">
        <section
          className={dragging ? "card io-card is-dragging" : "card io-card"}
          aria-labelledby="import-title"
          onDragOver={(event) => {
            event.preventDefault();
            if (ready) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <div className="card-header">
            <div>
              <h2 className="card-title" id="import-title">
                Import from Excel
              </h2>
              <p className="card-subtitle">
                Add the devices in your unit spreadsheet to DNS. You review every row before anything is saved.
              </p>
            </div>
          </div>
          <div className="card-body io-body">
            <p className="io-note">
              Drop an .xlsx file here, or choose one. The blank spreadsheet shows the columns to fill in.
            </p>
            <div className="row row-wrap">
              <input
                ref={fileInput}
                id="import-file"
                type="file"
                accept=".xlsx"
                className="sr-only"
                disabled={!ready || reading || importing}
                onChange={(event) => {
                  void readFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <label
                htmlFor="import-file"
                className="btn"
                aria-disabled={!ready || reading || importing}
              >
                <Icon name="file" />
                {reading ? "Reading file…" : "Choose Excel file"}
              </label>
              <button type="button" className="btn btn-ghost" onClick={() => void downloadBlank()}>
                Download a blank spreadsheet
              </button>
            </div>
            {blankError && <p className="field-error">{blankError}</p>}
          </div>
        </section>

        <section className="card io-card" aria-labelledby="export-title">
          <div className="card-header">
            <div>
              <h2 className="card-title" id="export-title">
                Export to Excel
              </h2>
              <p className="card-subtitle">
                Save the device list as a spreadsheet. Export everything, or choose which devices to include.
              </p>
            </div>
          </div>
          <div className="card-body io-body">
            <p className="io-note">One row per device, with its hostname, address and status.</p>
            <div className="row row-wrap">
              <button
                type="button"
                className="btn"
                disabled={!ready || records.length === 0 || exporting}
                onClick={() => void exportDevices(records)}
              >
                <Icon name="download" />
                {devices.loading ? "Loading devices…" : `Export all ${records.length} devices`}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                aria-expanded={showSelection}
                aria-controls="export-selection"
                disabled={!ready || records.length === 0}
                onClick={() => setShowSelection((open) => !open)}
              >
                {showSelection ? "Hide devices" : "Choose devices"}
              </button>
            </div>
            {exportError && <p className="field-error">{exportError}</p>}
          </div>
        </section>
      </div>

      {fileError && (
        <Banner tone="error" title={fileError.title}>
          {fileError.text}
        </Banner>
      )}

      {review && counts && (
        <section className="stack" aria-labelledby="review-title">
          <div className="io-section-head">
            <div className="grow">
              <h2 className="io-section-title" id="review-title">
                Review {review.fileName}
              </h2>
              <p className="io-summary" aria-live="polite">
                {progress ? (
                  `Adding ${progress.done} of ${progress.total}…`
                ) : (
                  <>
                    {plural(review.rows.length, "row")}: {counts.ready} ready, {counts.duplicate}{" "}
                    {counts.duplicate === 1 ? "duplicate" : "duplicates"}, {counts.invalid} invalid.
                    {outcome === null && " Nothing is saved until you import."}
                  </>
                )}
              </p>
            </div>
            <div className="row row-wrap">
              <button
                type="button"
                className="btn"
                disabled={importing}
                onClick={chooseDifferentFile}
              >
                Choose a different file
              </button>
              {outcome === null && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={counts.ready === 0 || importing}
                  onClick={() => void runImport()}
                >
                  Import {plural(counts.ready, "device")}
                </button>
              )}
            </div>
          </div>

          {outcome && (
            <Banner
              tone={outcome.failed === 0 ? "success" : "warn"}
              title={
                outcome.failed === 0
                  ? `Added ${plural(outcome.added, "device")}`
                  : `Added ${outcome.added} of ${outcome.added + outcome.failed} devices`
              }
              action={
                <Link to="/" className="btn btn-sm">
                  View devices
                </Link>
              }
            >
              {outcome.failed === 0
                ? "Every ready device now has a hostname in DNS."
                : `${plural(outcome.failed, "device")} could not be added. The reason is in the Result column.`}
            </Banner>
          )}

          {counts.ready === 0 && outcome === null && (
            <Banner tone="warn" title="Nothing can be imported yet">
              Fix the rows marked Invalid or Duplicate in Excel, then choose the file again.
            </Banner>
          )}

          <div className="table-card">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Device name</th>
                  <th>Hostname</th>
                  <th>IPv4 address</th>
                  <th>Type</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {review.rows.map((row) => {
                  const result = results[row.rowNumber];
                  const reasons = result ? (result.added ? [] : [result.message]) : row.reasons;
                  return (
                    <tr key={row.rowNumber} data-state={result ? (result.added ? "added" : "failed") : row.state}>
                      <td className="mono">{row.rowNumber}</td>
                      <td className="cell-primary">{row.deviceName || <span className="muted">—</span>}</td>
                      <td className="mono nowrap">{row.hostname || <span className="muted">—</span>}</td>
                      <td className="mono nowrap">{row.ipv4 || <span className="muted">—</span>}</td>
                      <td>
                        {row.deviceType ? (
                          (DEVICE_TYPE_LABELS as Record<string, string>)[row.deviceType.toLowerCase()] ??
                          row.deviceType
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="io-result">
                        <ResultBadge row={row} result={result} />
                        {reasons.length > 0 && (
                          <ul className="io-reasons">
                            {reasons.map((reason) => (
                              <li key={reason}>{reason}</li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showSelection && (
        <section className="stack" id="export-selection" aria-labelledby="selection-title">
          <div className="io-section-head">
            <div className="grow">
              <h2 className="io-section-title" id="selection-title">
                Choose devices to export
              </h2>
              <p className="io-summary">
                {selectedDevices.length} of {records.length} devices selected.
              </p>
            </div>
            <button
              type="button"
              className={exportSelectedIsPrimary ? "btn btn-primary" : "btn"}
              disabled={selectedDevices.length === 0 || exporting}
              onClick={() => void exportDevices(selectedDevices)}
            >
              <Icon name="download" />
              Export {plural(selectedDevices.length, "selected device")}
            </button>
          </div>
          <div className="table-card">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="col-check">
                    <input
                      type="checkbox"
                      className="checkbox"
                      aria-label="Select all devices"
                      checked={allSelected}
                      ref={(element) => {
                        if (element) element.indeterminate = someSelected;
                      }}
                      onChange={() =>
                        setDeselected(allSelected ? new Set(records.map((device) => device.id)) : new Set())
                      }
                    />
                  </th>
                  <th>Device name</th>
                  <th>Hostname</th>
                  <th>IPv4 address</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {records.map((device) => (
                  <tr
                    key={device.id}
                    className={deselected.has(device.id) ? "is-clickable" : "is-clickable is-selected"}
                    onClick={() => toggleDevice(device.id)}
                  >
                    <td className="col-check">
                      <input
                        type="checkbox"
                        className="checkbox"
                        aria-label={`Include ${device.device_name}`}
                        checked={!deselected.has(device.id)}
                        onClick={(event) => event.stopPropagation()}
                        onChange={() => toggleDevice(device.id)}
                      />
                    </td>
                    <td className="cell-primary">{device.device_name}</td>
                    <td className="mono nowrap">{device.domain_name || "—"}</td>
                    <td className="mono">{device.ipaddr_v4}</td>
                    <td>
                      <StatusBadge status={device.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {records.length === 0 && (
              <EmptyState
                icon="devices"
                title="No devices to export"
                text="Import a spreadsheet or add a device first."
              />
            )}
          </div>
        </section>
      )}
    </div>
  );
}
