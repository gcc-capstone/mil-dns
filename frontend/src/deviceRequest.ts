// A "new device" ticket carries the requested device's details so an S6 can
// review, correct and register it in one step. The ticket table has no columns
// for them yet, so they travel as labelled lines at the end of the description:
//
//   <free-text notes>
//
//   Requested device
//   Device name: Squad 2 Laptop
//   Hostname: sq2-laptop1.frontline.local
//   IPv4 address: 192.168.2.31
//   Device type: laptop
//   Location: Field B
//
// The text stays readable anywhere a description is shown, and tickets written
// without the block simply have no parsed request.

import { DEVICE_TYPES, type DeviceType } from "./api";

export type DeviceRequest = {
  device_name: string;
  domain_name: string;
  ipaddr_v4: string;
  device_type: DeviceType | "";
  location: string;
};

const MARKER = "Requested device";

const LABELS: Record<keyof DeviceRequest, string> = {
  device_name: "Device name",
  domain_name: "Hostname",
  ipaddr_v4: "IPv4 address",
  device_type: "Device type",
  location: "Location",
};

/** Appends the device details to the requester's notes. Empty fields are left out. */
export function formatDeviceRequest(notes: string, device: DeviceRequest): string {
  const lines = (Object.keys(LABELS) as (keyof DeviceRequest)[])
    .filter((key) => device[key].trim() !== "")
    .map((key) => `${LABELS[key]}: ${device[key].trim()}`);
  if (lines.length === 0) return notes.trim();
  return [notes.trim(), [MARKER, ...lines].join("\n")].filter(Boolean).join("\n\n");
}

/** Splits a description back into notes and device details. `device` is null when there is no block. */
export function parseDeviceRequest(description: string): {
  notes: string;
  device: DeviceRequest | null;
} {
  const lines = description.split("\n");
  const start = lines.findIndex((line) => line.trim() === MARKER);
  if (start === -1) return { notes: description.trim(), device: null };

  const device: DeviceRequest = {
    device_name: "",
    domain_name: "",
    ipaddr_v4: "",
    device_type: "",
    location: "",
  };
  for (const line of lines.slice(start + 1)) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const label = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    const key = (Object.keys(LABELS) as (keyof DeviceRequest)[]).find(
      (candidate) => LABELS[candidate] === label
    );
    if (!key) continue;
    if (key === "device_type") {
      device.device_type = (DEVICE_TYPES as readonly string[]).includes(value)
        ? (value as DeviceType)
        : "";
    } else {
      device[key] = value;
    }
  }

  return { notes: lines.slice(0, start).join("\n").trim(), device };
}
