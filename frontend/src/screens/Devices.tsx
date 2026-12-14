import { useMemo, useState } from "react";
import { DEVICE_TYPES, type DeviceRecord, type DeviceStatus } from "../api";
import { useAppData } from "../AppData";
import { Banner } from "../components/Banner";
import { DeviceTypeIcon, StatusBadge } from "../components/Badges";
import { DeviceDrawer } from "../components/DeviceDrawer";
import { EmptyState } from "../components/EmptyState";
import { Icon } from "../components/Icon";
import { PageHeader } from "../components/PageHeader";
import { DEVICE_STATUS_LABELS, DEVICE_TYPE_LABELS } from "../format";
import { Link, navigate, useLocation } from "../router";

type Scope = "all" | "mine";

const STATUSES: DeviceStatus[] = ["online", "online - active ticket", "offline"];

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
        subtitle="Every device registered on this network and the hostname that resolves to it."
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

      <div className="stat-row">
        <div className="stat">
          <div className="stat-label">Registered</div>
          <div className="stat-value">{devices.loading ? "–" : records.length}</div>
          <div className="stat-hint">Hostnames in DNS</div>
        </div>
        <div className="stat">
          <div className="stat-label">
            <span className="badge-dot" style={{ color: "var(--ok)" }} />
            Online
          </div>
          <div className="stat-value">{devices.loading ? "–" : count("online")}</div>
          <div className="stat-hint">No open tickets</div>
        </div>
        <div className="stat">
          <div className="stat-label">
            <span className="badge-dot" style={{ color: "var(--warn)" }} />
            Open ticket
          </div>
          <div className="stat-value">
            {devices.loading ? "–" : count("online - active ticket")}
          </div>
          <div className="stat-hint">Online with a problem reported</div>
        </div>
        <div className="stat">
          <div className="stat-label">
            <span className="badge-dot" style={{ color: "var(--neutral)" }} />
            Offline
          </div>
          <div className="stat-value">{devices.loading ? "–" : count("offline")}</div>
          <div className="stat-hint">Not reachable right now</div>
        </div>
      </div>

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

          <label className="sr-only" htmlFor="device-status-filter">
            Filter by status
          </label>
          <select
            id="device-status-filter"
            className="select"
            style={{ width: "auto" }}
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">Any status</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {DEVICE_STATUS_LABELS[status]}
              </option>
            ))}
          </select>

          {!devices.loading && (
            <span className="toolbar-count">
              {visible.length === records.length
                ? `${records.length} devices`
                : `${visible.length} of ${records.length} devices`}
            </span>
          )}
        </div>

        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Device</th>
                <th>Hostname</th>
                <th>IPv4 address</th>
                <th>Status</th>
                <th>Assigned to</th>
                <th>Location</th>
              </tr>
            </thead>
            <tbody>
              {devices.loading &&
                [0, 1, 2, 3].map((row) => (
                  <tr key={row}>
                    {[140, 190, 110, 80, 70, 90].map((width, cell) => (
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
                    <div className="cell-with-icon">
                      <DeviceTypeIcon type={device.device_type} />
                      <div>
                        <div className="cell-primary nowrap">{device.device_name}</div>
                        <div className="cell-sub">
                          {device.device_type ? DEVICE_TYPE_LABELS[device.device_type] : "Unknown type"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="mono">{device.domain_name || "—"}</td>
                  <td className="mono">{device.ipaddr_v4}</td>
                  <td>
                    <StatusBadge status={device.status} />
                  </td>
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
