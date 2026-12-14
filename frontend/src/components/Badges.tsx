import { isResolved, type DeviceStatus, type DeviceType, type Ticket, type TicketPriority } from "../api";
import { DEVICE_STATUS_LABELS, PRIORITY_LABELS } from "../format";
import { Icon, type IconName } from "./Icon";

// Offline is neutral, not red: devices on a field network come and go, so an
// offline device is not automatically a problem.
const STATUS_TONE: Record<DeviceStatus, string> = {
  online: "badge-ok",
  offline: "badge-neutral",
  "online - active ticket": "badge-warn",
};

export function StatusBadge({ status }: { status: DeviceStatus | "" }) {
  if (!status) return <span className="badge badge-neutral">Unknown</span>;
  return (
    <span className={`badge ${STATUS_TONE[status]}`}>
      <span className="badge-dot" />
      {DEVICE_STATUS_LABELS[status]}
    </span>
  );
}

const PRIORITY_TONE: Record<TicketPriority, string> = {
  urgent: "badge-danger",
  preferred: "badge-warn",
  routine: "badge-neutral",
};

export function PriorityBadge({ priority }: { priority: TicketPriority | "" }) {
  if (!priority) return <span className="muted">—</span>;
  return <span className={`badge ${PRIORITY_TONE[priority]}`}>{PRIORITY_LABELS[priority]}</span>;
}

export function TicketStateBadge({ ticket }: { ticket: Ticket }) {
  return isResolved(ticket) ? (
    <span className="badge badge-ok">
      <Icon name="check" size={13} />
      Resolved
    </span>
  ) : (
    <span className="badge badge-info">
      <span className="badge-dot" />
      Open
    </span>
  );
}

const DEVICE_ICONS: Record<DeviceType, IconName> = {
  laptop: "laptop",
  phone: "phone",
  drone: "drone",
  switch: "switch",
};

/** The square icon tile shown beside a device name. */
export function DeviceTypeIcon({ type }: { type: DeviceType | "" }) {
  return (
    <span className="type-icon">
      <Icon name={type ? DEVICE_ICONS[type] : "devices"} />
    </span>
  );
}
