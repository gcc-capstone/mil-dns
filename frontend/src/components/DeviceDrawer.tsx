import { useEffect, useRef } from "react";
import { isResolved, type DeviceRecord } from "../api";
import { useAppData } from "../AppData";
import { DEVICE_TYPE_LABELS, formatRelative } from "../format";
import { Link } from "../router";
import { DeviceTypeIcon, PriorityBadge, StatusBadge } from "./Badges";
import { Icon } from "./Icon";

type DeviceDrawerProps = {
  device: DeviceRecord;
  onClose: () => void;
};

/** A side panel with everything known about one device and its open tickets. */
export function DeviceDrawer({ device, onClose }: DeviceDrawerProps) {
  const { devices, tickets, persona } = useAppData();
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    // Move keyboard focus into the panel so Tab continues from here.
    panel.current?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const upstream = devices.data.find(
    (candidate) => device.upstream_domain && candidate.domain_name === device.upstream_domain
  );
  const downstream = devices.data.filter(
    (candidate) => candidate.upstream_domain === device.domain_name
  );
  const openTickets = tickets.data.filter(
    (ticket) => ticket.device_id === device.id && !isResolved(ticket)
  );

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        tabIndex={-1}
        ref={panel}
      >
        <div className="drawer-header">
          <div className="cell-with-icon">
            <DeviceTypeIcon type={device.device_type} />
            <div>
              <h2 className="drawer-title" id="drawer-title">
                {device.device_name}
              </h2>
              <div className="cell-sub mono">{device.domain_name}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            aria-label="Close"
            onClick={onClose}
          >
            <Icon name="x" />
          </button>
        </div>

        <div className="drawer-body">
          <section>
            <h3 className="section-label">Record</h3>
            <dl className="meta-list">
              <div className="meta-row">
                <dt>Status</dt>
                <dd>
                  <StatusBadge status={device.status} />
                </dd>
              </div>
              <div className="meta-row">
                <dt>Hostname</dt>
                <dd className="mono">{device.domain_name || "—"}</dd>
              </div>
              <div className="meta-row">
                <dt>IPv4 address</dt>
                <dd className="mono">{device.ipaddr_v4}</dd>
              </div>
              {device.ipaddr_v6 && (
                <div className="meta-row">
                  <dt>IPv6 address</dt>
                  <dd className="mono">{device.ipaddr_v6}</dd>
                </div>
              )}
              <div className="meta-row">
                <dt>Type</dt>
                <dd>{device.device_type ? DEVICE_TYPE_LABELS[device.device_type] : "—"}</dd>
              </div>
              <div className="meta-row">
                <dt>Location</dt>
                <dd>{device.location ?? "—"}</dd>
              </div>
              <div className="meta-row">
                <dt>Assigned to</dt>
                <dd>{device.assigned_engineer ?? "Unassigned"}</dd>
              </div>
            </dl>
          </section>

          <section>
            <h3 className="section-label">Connections</h3>
            <dl className="meta-list">
              <div className="meta-row">
                <dt>Connects through</dt>
                <dd>
                  {upstream ? (
                    <Link to={`/?device=${upstream.id}`}>{upstream.device_name}</Link>
                  ) : (
                    (device.upstream_domain ?? "Nothing upstream")
                  )}
                </dd>
              </div>
              <div className="meta-row">
                <dt>Devices behind it</dt>
                <dd>
                  {downstream.length === 0
                    ? "None"
                    : downstream.map((child, index) => (
                        <span key={child.id}>
                          {index > 0 && ", "}
                          <Link to={`/?device=${child.id}`}>{child.device_name}</Link>
                        </span>
                      ))}
                </dd>
              </div>
            </dl>
          </section>

          <section>
            <h3 className="section-label">Open tickets</h3>
            {openTickets.length === 0 ? (
              <p className="muted">No open tickets for this device.</p>
            ) : (
              <ul className="stack" style={{ gap: 8 }}>
                {openTickets.map((ticket) => {
                  // A Soldier can only open tickets they filed themselves.
                  const canOpen = persona?.role === "S6" || ticket.user_id === persona?.id;
                  return (
                    <li key={ticket.id} className="drawer-ticket">
                      <div className="grow">
                        {canOpen ? (
                          <Link to={`/tickets/${ticket.id}`}>{ticket.title}</Link>
                        ) : (
                          ticket.title
                        )}
                        <div className="cell-sub">Opened {formatRelative(ticket.time_created)}</div>
                      </div>
                      <PriorityBadge priority={ticket.priority} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="drawer-footer">
          <Link to={`/tickets/new?device=${device.id}`} className="btn btn-primary grow">
            <Icon name="alert" />
            Report a problem
          </Link>
          <Link to={`/topology?device=${device.id}`} className="btn grow">
            <Icon name="topology" />
            Show on topology
          </Link>
        </div>
      </aside>
    </>
  );
}
