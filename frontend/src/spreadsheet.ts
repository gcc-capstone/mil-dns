// Pure helpers for the Import & export screen: build a workbook, read one back
// and check every row before anything is saved. exceljs is loaded on demand so
// it ships as its own chunk and does not slow the first page load.

import { DEVICE_TYPES, type CreateDeviceRequest, type DeviceRecord, type DeviceType, type Person } from "./api";
import { DEVICE_STATUS_LABELS, isValidHostname, isValidIPv4 } from "./format";

export type FieldKey =
  | "deviceName"
  | "hostname"
  | "ipv4"
  | "deviceType"
  | "location"
  | "assignedTo"
  | "upstream";

export const COLUMNS: { key: FieldKey; header: string; width: number }[] = [
  { key: "deviceName", header: "Device name", width: 26 },
  { key: "hostname", header: "Hostname", width: 32 },
  { key: "ipv4", header: "IPv4 address", width: 18 },
  { key: "deviceType", header: "Device type", width: 14 },
  { key: "location", header: "Location", width: 22 },
  { key: "assignedTo", header: "Assigned to", width: 18 },
  { key: "upstream", header: "Connects through", width: 32 },
];

const REQUIRED: FieldKey[] = ["deviceName", "hostname", "ipv4"];
const FIELD_LABELS: Record<FieldKey, string> = Object.fromEntries(
  COLUMNS.map((column) => [column.key, column.header])
) as Record<FieldKey, string>;

export const EXPECTED_COLUMNS = COLUMNS.map((column) => column.header).join(", ");

// Header spellings we accept, already normalised (see normalise).
const ALIASES: Record<FieldKey, string[]> = {
  deviceName: ["devicename", "name", "device", "devicelabel"],
  hostname: ["hostname", "domainname", "domain", "fqdn", "dnsname", "dnshostname", "host"],
  ipv4: ["ipv4address", "ipv4", "ipaddress", "ip", "ipaddr", "ipaddrv4", "ipv4addr"],
  deviceType: ["devicetype", "type", "kind"],
  location: ["location", "site", "place"],
  assignedTo: ["assignedto", "assigned", "assignedengineer", "owner", "engineers", "engineer", "user"],
  upstream: [
    "connectsthrough",
    "connectedthrough",
    "upstream",
    "upstreamdevice",
    "upstreamhostname",
    "upstreamdomain",
    "parent",
    "parenthostname",
  ],
};

/** Lower case, with spaces, underscores and punctuation removed. */
export function normaliseHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export type SheetRow = {
  /** Row number in the spreadsheet, so people can find it there. */
  rowNumber: number;
  deviceName: string;
  hostname: string;
  ipv4: string;
  deviceType: string;
  location: string;
  assignedTo: string;
  upstream: string;
};

export type ParseFailure = "unreadable" | "no-header" | "no-rows";

export class SpreadsheetError extends Error {
  kind: ParseFailure;
  constructor(kind: ParseFailure, message: string) {
    super(message);
    this.kind = kind;
  }
}

/** The example row in the blank spreadsheet. Rows that start like this are skipped on import. */
export const EXAMPLE_PREFIX = "Example (delete this row)";

const HEADER_SCAN_ROWS = 10;

// ---------- Writing ----------

type ExcelModule = typeof import("exceljs");

async function loadExcel(): Promise<ExcelModule> {
  const module = await import("exceljs");
  // exceljs is CommonJS: bundlers expose it as the default export.
  return (module as unknown as { default?: ExcelModule }).default ?? module;
}

async function writeSheet(rows: string[][], extraHeaders: string[] = []): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcel();
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Devices");
  const headers = [...COLUMNS.map((column) => column.header), ...extraHeaders];
  sheet.columns = headers.map((header, index) => ({
    header,
    key: `c${index}`,
    width: COLUMNS[index]?.width ?? 18,
  }));
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  for (const row of rows) sheet.addRow(row);
  return (await workbook.xlsx.writeBuffer()) as ArrayBuffer;
}

/** One sheet, header row, one device per row, plus a Status column. */
export function buildDevicesWorkbook(devices: DeviceRecord[]): Promise<ArrayBuffer> {
  return writeSheet(
    devices.map((device) => [
      device.device_name,
      device.domain_name,
      device.ipaddr_v4,
      device.device_type,
      device.location ?? "",
      device.assigned_engineer ?? "",
      device.upstream_domain ?? "",
      device.status ? DEVICE_STATUS_LABELS[device.status] : "",
    ]),
    ["Status"]
  );
}

/** Just the header row and one clearly marked example row. */
export function buildBlankWorkbook(): Promise<ArrayBuffer> {
  return writeSheet([
    [EXAMPLE_PREFIX, "laptop-example.frontline.local", "192.168.1.200", "laptop", "Supply tent", "", ""],
  ]);
}

export function downloadWorkbook(buffer: ArrayBuffer, fileName: string): void {
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "frontline-dns-devices-2026-12-14.xlsx", using the viewer's local date. */
export function exportFileName(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `frontline-dns-devices-${day}.xlsx`;
}

// ---------- Reading ----------

export async function parseWorkbook(buffer: ArrayBuffer): Promise<SheetRow[]> {
  const ExcelJS = await loadExcel();
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new SpreadsheetError("unreadable", "This file could not be read as an Excel .xlsx workbook.");
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new SpreadsheetError("unreadable", "This workbook has no sheets.");
  }

  const cellText = (row: import("exceljs").Row, column: number): string => {
    try {
      return row.getCell(column).text.trim();
    } catch {
      return "";
    }
  };

  // Find the header row: the first of the top rows that names at least two known columns.
  let headerRow = 0;
  let columnOf: Partial<Record<FieldKey, number>> = {};
  for (let number = 1; number <= Math.min(HEADER_SCAN_ROWS, sheet.rowCount); number++) {
    const found: Partial<Record<FieldKey, number>> = {};
    const row = sheet.getRow(number);
    for (let column = 1; column <= sheet.columnCount; column++) {
      const key = normaliseHeader(cellText(row, column));
      if (!key) continue;
      for (const field of COLUMNS) {
        if (found[field.key] === undefined && ALIASES[field.key].includes(key)) found[field.key] = column;
      }
    }
    if (Object.keys(found).length >= 2) {
      headerRow = number;
      columnOf = found;
      break;
    }
  }
  if (!headerRow) {
    throw new SpreadsheetError(
      "no-header",
      "No header row was found in the first sheet."
    );
  }
  const missing = REQUIRED.filter((field) => columnOf[field] === undefined);
  if (missing.length > 0) {
    throw new SpreadsheetError(
      "no-header",
      `The header row has no ${missing.map((field) => FIELD_LABELS[field]).join(", ")} column.`
    );
  }

  const rows: SheetRow[] = [];
  for (let number = headerRow + 1; number <= sheet.rowCount; number++) {
    const row = sheet.getRow(number);
    const read = (field: FieldKey) => {
      const column = columnOf[field];
      return column === undefined ? "" : cellText(row, column);
    };
    const parsed: SheetRow = {
      rowNumber: number,
      deviceName: read("deviceName"),
      hostname: read("hostname"),
      ipv4: read("ipv4"),
      deviceType: read("deviceType"),
      location: read("location"),
      assignedTo: read("assignedTo"),
      upstream: read("upstream"),
    };
    const blank = COLUMNS.every((column) => parsed[column.key] === "");
    if (blank || parsed.deviceName.startsWith(EXAMPLE_PREFIX)) continue;
    rows.push(parsed);
  }
  if (rows.length === 0) {
    throw new SpreadsheetError("no-rows", "The header row is there, but no device rows follow it.");
  }
  return rows;
}

// ---------- Checking ----------

export type RowState = "ready" | "duplicate" | "invalid";

export type CheckedRow = SheetRow & {
  state: RowState;
  /** Plain-words reasons, empty when the row is ready. */
  reasons: string[];
};

const lower = (value: string) => value.trim().toLowerCase();

export function validateRows(rows: SheetRow[], devices: DeviceRecord[], users: Person[]): CheckedRow[] {
  const userNames = new Set(users.map((user) => lower(user.name)));
  const existingByHost = new Map(devices.map((device) => [lower(device.domain_name), device]));
  const existingByIp = new Map(devices.map((device) => [device.ipaddr_v4.trim(), device]));

  const rowsByHost = new Map<string, SheetRow[]>();
  const rowsByIp = new Map<string, SheetRow[]>();
  for (const row of rows) {
    if (row.hostname) rowsByHost.set(lower(row.hostname), [...(rowsByHost.get(lower(row.hostname)) ?? []), row]);
    if (row.ipv4) rowsByIp.set(row.ipv4.trim(), [...(rowsByIp.get(row.ipv4.trim()) ?? []), row]);
  }
  const others = (group: SheetRow[] | undefined, self: SheetRow) =>
    (group ?? []).filter((row) => row !== self).map((row) => row.rowNumber);
  const rowList = (numbers: number[]) =>
    numbers.length === 1 ? `row ${numbers[0]}` : `rows ${numbers.join(", ")}`;

  const checked: CheckedRow[] = rows.map((row) => {
    const problems: string[] = [];
    const duplicates: string[] = [];

    if (!row.deviceName) problems.push("Device name is missing");
    if (!row.hostname) problems.push("Hostname is missing");
    else if (!isValidHostname(row.hostname))
      problems.push(`"${row.hostname}" is not a valid hostname. Use letters, numbers, hyphens and dots`);
    if (!row.ipv4) problems.push("IPv4 address is missing");
    else if (!isValidIPv4(row.ipv4))
      problems.push(`"${row.ipv4}" is not a valid IPv4 address. Use four numbers from 0 to 255, like 192.168.1.20`);

    if (row.deviceType && !(DEVICE_TYPES as readonly string[]).includes(lower(row.deviceType)))
      problems.push(`Device type "${row.deviceType}" is not one of ${DEVICE_TYPES.join(", ")}`);
    if (row.assignedTo && !userNames.has(lower(row.assignedTo)))
      problems.push(`"${row.assignedTo}" is not a registered user`);

    if (row.hostname) {
      const same = others(rowsByHost.get(lower(row.hostname)), row);
      if (same.length > 0) duplicates.push(`Hostname is also used on ${rowList(same)}`);
      const existing = existingByHost.get(lower(row.hostname));
      if (existing) duplicates.push(`Hostname is already registered to ${existing.device_name}`);
    }
    if (row.ipv4) {
      const same = others(rowsByIp.get(row.ipv4.trim()), row);
      if (same.length > 0) duplicates.push(`IPv4 address is also used on ${rowList(same)}`);
      const existing = existingByIp.get(row.ipv4.trim());
      if (existing) duplicates.push(`IPv4 address is already registered to ${existing.device_name}`);
    }

    const state: RowState = problems.length > 0 ? "invalid" : duplicates.length > 0 ? "duplicate" : "ready";
    return { ...row, state, reasons: [...problems, ...duplicates] };
  });

  // "Connects through" must name an existing device, or a row of this file that
  // will itself be imported. Repeat until chains of rows settle.
  let changed = true;
  while (changed) {
    changed = false;
    const readyByHost = new Map(
      checked.filter((row) => row.state === "ready").map((row) => [lower(row.hostname), row])
    );
    for (const row of checked) {
      if (!row.upstream) continue;
      const wanted = lower(row.upstream);
      if (existingByHost.has(wanted)) continue;
      const reason = (() => {
        if (wanted === lower(row.hostname)) return "Connects through its own hostname";
        const inFile = rowsByHost.get(wanted);
        if (!inFile) return `Connects through "${row.upstream}", which is not a registered hostname or a row in this file`;
        if (!readyByHost.has(wanted))
          return `Connects through "${row.upstream}" (${rowList(inFile.map((r) => r.rowNumber))}), which cannot be imported`;
        return "";
      })();
      if (reason) {
        if (row.state === "ready") {
          row.state = "invalid";
          changed = true;
        }
        if (!row.reasons.includes(reason)) row.reasons.push(reason);
      }
    }
  }

  const rank: Record<RowState, number> = { invalid: 0, duplicate: 1, ready: 2 };
  return checked.sort((a, b) => rank[a.state] - rank[b.state] || a.rowNumber - b.rowNumber);
}

export function countStates(rows: CheckedRow[]): Record<RowState, number> {
  const counts: Record<RowState, number> = { ready: 0, duplicate: 0, invalid: 0 };
  for (const row of rows) counts[row.state] += 1;
  return counts;
}

/**
 * Orders ready rows so a device comes after the row it connects through.
 * Rows that depend on each other in a loop come back in `stuck`.
 */
export function orderForImport(ready: CheckedRow[]): { ordered: CheckedRow[]; stuck: CheckedRow[] } {
  const inFile = new Set(ready.map((row) => lower(row.hostname)));
  const placed = new Set<string>();
  const ordered: CheckedRow[] = [];
  let pending = [...ready].sort((a, b) => a.rowNumber - b.rowNumber);
  let progress = true;
  while (pending.length > 0 && progress) {
    progress = false;
    const next: CheckedRow[] = [];
    for (const row of pending) {
      const parent = lower(row.upstream);
      if (!parent || !inFile.has(parent) || placed.has(parent)) {
        ordered.push(row);
        placed.add(lower(row.hostname));
        progress = true;
      } else {
        next.push(row);
      }
    }
    pending = next;
  }
  return { ordered, stuck: pending };
}

export function toCreateRequest(row: CheckedRow): CreateDeviceRequest {
  const request: CreateDeviceRequest = {
    device_name: row.deviceName.trim(),
    domain_name: row.hostname.trim(),
    ipaddr_v4: row.ipv4.trim(),
  };
  if (row.deviceType) request.device_type = lower(row.deviceType) as DeviceType;
  if (row.location) request.location = row.location.trim();
  if (row.upstream) request.upstream_domain = row.upstream.trim();
  if (row.assignedTo) request.assigned_engineer = row.assignedTo.trim();
  return request;
}
