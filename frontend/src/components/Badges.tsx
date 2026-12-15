import type { DeviceStatus, DeviceType, TicketPriority } from "../api";
import { DEVICE_STATUS_LABELS, PRIORITY_LABELS } from "../format";
import { Icon, type IconName } from "./Icon";

// Only the exceptions get a pill: "Online" is the normal state, so it is plain
// text and the devices that need attention stand out. Offline is neutral, not
// red: devices on a field network come and go, so an offline device is not
// automatically a problem.
export function StatusBadge({ status }: { status: DeviceStatus | "" }) {
  if (!status) return <span className="muted">Unknown</span>;
  if (status === "online") return <span className="status-plain">Online</span>;
  const tone = status === "offline" ? "badge-neutral" : "badge-warn";
  return <span className={`badge ${tone}`}>{DEVICE_STATUS_LABELS[status]}</span>;
}

// Only urgent work gets a pill; the rest is plain text, so an urgent ticket
// is the loudest thing in the list.
export function PriorityBadge({ priority }: { priority: TicketPriority | "" }) {
  if (!priority) return <span className="muted">—</span>;
  if (priority === "urgent") return <span className="badge badge-danger">Urgent</span>;
  return <span className="muted">{PRIORITY_LABELS[priority]}</span>;
}

const DEVICE_ICONS: Record<DeviceType, IconName> = {
  laptop: "laptop",
  phone: "phone",
  drone: "drone",
  switch: "switch",
};

/** The square icon tile shown beside a device name on the map and the type picker. */
export function DeviceTypeIcon({ type }: { type: DeviceType | "" }) {
  return (
    <span className="type-icon">
      <Icon name={type ? DEVICE_ICONS[type] : "devices"} />
    </span>
  );
}
