import { useMemo, useState } from "react";
import { DEVICE_TYPES, type DeviceRecord, type DeviceStatus } from "../api";
import { useAppData } from "../AppData";
import { Banner } from "../components/Banner";
import { StatusBadge } from "../components/Badges";
import { DeviceDrawer } from "../components/DeviceDrawer";
import { EmptyState } from "../components/EmptyState";
import { Icon } from "../components/Icon";
import { PageHeader } from "../components/PageHeader";
import { DEVICE_TYPE_LABELS } from "../format";
import { Link, navigate, useLocation } from "../router";

type Scope = "all" | "mine";

// Phrases for the summary line under the title, e.g. "3 offline".
const SUMMARY: { status: DeviceStatus; phrase: string }[] = [
  { status: "online", phrase: "online" },
  { status: "online - active ticket", phrase: "with an open ticket" },
  { status: "offline", phrase: "offline" },
];

type StatusSummaryProps = {
  total: number;
  count: (status: DeviceStatus) => number;
  active: string;
  onToggle: (status: DeviceStatus) => void;
};

/**
 * "10 devices: 6 online, 1 with an open ticket, 3 offline." Each count is a
 * button that shows only those devices, and pressing it again shows all.
 */
function StatusSummary({ total, count, active, onToggle }: StatusSummaryProps) {
  const parts = SUMMARY.filter(({ status }) => count(status) > 0 || active === status);
  return (
    <span className="status-summary">
      {total} {total === 1 ? "device" : "devices"}
      {parts.length > 0 && ": "}
      {parts.map(({ status, phrase }, index) => (
        <span key={status}>
          {index > 0 && ", "}
          <button
            type="button"
            className={`summary-filter summary-${status === "online" ? "ok" : status === "offline" ? "off" : "warn"}`}
            aria-pressed={active === status}
            onClick={() => onToggle(status)}
          >
            {count(status)} {phrase}
          </button>
        </span>
      ))}
      .
    </span>
  );
}

function matchesSearch(device: DeviceRecord, query: string): boolean {
  if (!query) return true;
  return [
    device.device_name,
    device.domain_name,
    device.ipaddr_v4,
    device.location ?? "",
    device.assigned_engineer ?? "",
  ].some((value) => value.toLowerCase().includes(query));
}

export function Devices() {
  const { devices, persona } = useAppData();
  const { params } = useLocation();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [scope, setScope] = useState<Scope>("all");

  const isS6 = persona?.role === "S6";
  const records = devices.data;

  // The open device lives in the URL (?device=3) so it survives a refresh and
  // other screens can link straight to it.
  const selectedId = Number(params.get("device"));
  const selected = records.find((device) => device.id === selectedId) ?? null;

  const mine = useMemo(
    () => records.filter((device) => !isS6 && device.assigned_engineer === persona?.name),
    [records, isS6, persona]
  );

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (scope === "mine" ? mine : records)
      .filter((device) => matchesSearch(device, query))
      .filter((device) => !typeFilter || device.device_type === typeFilter)
      .filter((device) => !statusFilter || device.status === statusFilter)
      .sort((a, b) => a.device_name.localeCompare(b.device_name));
  }, [records, mine, scope, search, typeFilter, statusFilter]);

  const count = (status: DeviceStatus) =>
    records.filter((device) => device.status === status).length;
  const isFiltered = Boolean(search.trim() || typeFilter || statusFilter);

  function clearFilters() {
    setSearch("");
    setTypeFilter("");
    setStatusFilter("");
  }

  return (
    <div className="page">
      <PageHeader
        title="Devices"
        subtitle={
          devices.loading ? (
            "Loading devices…"
          ) : (
            <StatusSummary
              total={records.length}
              count={count}
              active={statusFilter}
              onToggle={(status) => setStatusFilter(statusFilter === status ? "" : status)}
            />
          )
        }
        actions={
          <>
            <Link to="/import-export" className="btn">
              <Icon name="transfer" />
              Import or export
            </Link>
            {isS6 ? (
              <Link to="/devices/new" className="btn btn-primary">
                <Icon name="plus" />
                Add device
              </Link>
            ) : (
              <Link to="/tickets/new?type=new_device" className="btn btn-primary">
                <Icon name="plus" />
                Request a device
              </Link>
            )}
          </>
        }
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
          {devices.error}
        </Banner>
      )}

      <div className="stack">
        <div className="toolbar">
          {!isS6 && persona && (
            <div className="tabs" role="tablist" aria-label="Which devices to show">
              <button
                type="button"
                role="tab"
                className="tab"
                aria-selected={scope === "all"}
                onClick={() => setScope("all")}
              >
                All devices
              </button>
              <button
                type="button"
                role="tab"
                className="tab"
                aria-selected={scope === "mine"}
                onClick={() => setScope("mine")}
              >
                Assigned to me
                <span className="tab-count">{mine.length}</span>
              </button>
            </div>
          )}

          <div className="search-field">
            <Icon name="search" />
            <label className="sr-only" htmlFor="device-search">
              Search devices
            </label>
            <input
              id="device-search"
              type="search"
              className="input"
              placeholder="Search by name, hostname, IP or location"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <label className="sr-only" htmlFor="device-type-filter">
            Filter by type
          </label>
          <select
            id="device-type-filter"
            className="select"
            style={{ width: "auto" }}
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
          >
            <option value="">All types</option>
            {DEVICE_TYPES.map((type) => (
              <option key={type} value={type}>
                {DEVICE_TYPE_LABELS[type]}
              </option>
            ))}
          </select>

          {/* The total is in the summary line; only a filtered count adds anything. */}
          {!devices.loading && visible.length !== records.length && (
            <span className="toolbar-count">
              {visible.length} of {records.length} devices
            </span>
          )}
        </div>

        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Device</th>
                <th>Status</th>
                <th>Hostname</th>
                <th>IPv4 address</th>
                <th>Assigned to</th>
                <th>Location</th>
              </tr>
            </thead>
            <tbody>
              {devices.loading &&
                [0, 1, 2, 3].map((row) => (
                  <tr key={row}>
                    {[140, 80, 190, 110, 70, 90].map((width, cell) => (
                      <td key={cell}>
                        <div className="skeleton" style={{ width }} />
                      </td>
                    ))}
                  </tr>
                ))}

              {visible.map((device) => (
                <tr
                  key={device.id}
                  className={device.id === selectedId ? "is-clickable is-selected" : "is-clickable"}
                  tabIndex={0}
                  onClick={() => navigate(`/?device=${device.id}`)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") navigate(`/?device=${device.id}`);
                  }}
                >
                  <td>
                    <div className="cell-primary nowrap">{device.device_name}</div>
                    <div className="cell-sub">
                      {device.device_type ? DEVICE_TYPE_LABELS[device.device_type] : "Unknown type"}
                    </div>
                  </td>
                  <td>
                    <StatusBadge status={device.status} />
                  </td>
                  <td className="mono">{device.domain_name || "—"}</td>
                  <td className="mono">{device.ipaddr_v4}</td>
                  <td>{device.assigned_engineer ?? <span className="muted">Unassigned</span>}</td>
                  <td>{device.location ?? <span className="muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {!devices.loading && !devices.error && visible.length === 0 && (
            <EmptyState
              icon={isFiltered || scope === "mine" ? "search" : "devices"}
              title={
                isFiltered
                  ? "No devices match these filters"
                  : scope === "mine"
                    ? "No devices are assigned to you"
                    : "No devices registered yet"
              }
              text={
                isFiltered
                  ? "Check the spelling, or clear the filters to see every device."
                  : scope === "mine"
                    ? "Request a device to get one registered in your name."
                    : "Add a device or import a spreadsheet to give it a hostname."
              }
              action={
                isFiltered ? (
                  <button type="button" className="btn" onClick={clearFilters}>
                    Clear filters
                  </button>
                ) : undefined
              }
            />
          )}
        </div>
      </div>

      {selected && <DeviceDrawer device={selected} onClose={() => navigate("/")} />}
    </div>
  );
}
