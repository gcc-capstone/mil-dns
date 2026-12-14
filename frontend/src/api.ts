// Client for the Go backend (backend/internal/api). Field names match the
// JSON tags in backend/internal/models/models.go.

// Same-origin by default: whatever serves the frontend proxies /api to the
// backend (the Vite dev server does this, see vite.config.ts).
const API_BASE_URL = import.meta.env.VITE_API_URL ?? "";

export const DEVICE_TYPES = ["laptop", "phone", "drone", "switch"] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

export type DeviceRecord = {
  id: number;
  device_name: string;
  domain_name: string;
  ipaddr_v4: string;
  ipaddr_v6?: string;
  status: string;
  device_type: DeviceType | "";
  location?: string;
  upstream_domain?: string;
  assigned_engineer?: string | null;
};

// The backend rejects unknown fields, so this must stay in sync with
// models.CreateDeviceRequest.
export type CreateDeviceRequest = {
  device_name: string;
  domain_name: string;
  ipaddr_v4: string;
  device_type?: DeviceType;
  location?: string;
  assigned_engineer?: string | null;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new Error("Could not reach the backend");
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error ?? `Request failed (${response.status})`);
  }
  return body as T;
}

export function getDevices(): Promise<DeviceRecord[]> {
  return request<DeviceRecord[]>("/api/devices");
}

export function createDevice(device: CreateDeviceRequest): Promise<DeviceRecord> {
  return request<DeviceRecord>("/api/devices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(device),
  });
}
