// Display helpers shared by the screens.

import type { DeviceStatus, DeviceType, TicketPriority, TicketType } from "./api";

export const DEVICE_TYPE_LABELS: Record<DeviceType, string> = {
  laptop: "Laptop",
  phone: "Phone",
  drone: "Drone",
  switch: "Switch",
};

export const DEVICE_STATUS_LABELS: Record<DeviceStatus, string> = {
  online: "Online",
  offline: "Offline",
  "online - active ticket": "Open ticket",
};

export const TICKET_TYPE_LABELS: Record<TicketType, string> = {
  problem: "Problem",
  new_device: "New device",
  miscellaneous: "Other",
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  urgent: "Urgent",
  preferred: "Preferred",
  routine: "Routine",
};

/** Sort order: most urgent first. */
export const PRIORITY_RANK: Record<TicketPriority, number> = {
  urgent: 0,
  preferred: 1,
  routine: 2,
};

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "14 Dec 2026, 05:14" in the viewer's time zone, or an em dash when empty. */
export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : dateTimeFormat.format(parsed);
}

/** "5 min ago", "3 h ago", "2 d ago"; falls back to the date after a week. */
export function formatRelative(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;

  const minutes = Math.round((Date.now() - parsed.getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days <= 7) return `${days} d ago`;
  return dateTimeFormat.format(parsed);
}

/** "Tim Heiser" -> "TH", "drone1" -> "D". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

const IPV4_PATTERN = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

export function isValidIPv4(value: string): boolean {
  return IPV4_PATTERN.test(value.trim());
}

// Letters, digits and hyphens in dot-separated labels, e.g. drone1.frontline.local
const HOSTNAME_PATTERN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;

export function isValidHostname(value: string): boolean {
  return HOSTNAME_PATTERN.test(value.trim());
}
