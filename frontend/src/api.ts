// Client for the Go backend (backend/internal/api). Field names match the
// JSON tags in backend/internal/models/models.go.

// Same-origin by default: whatever serves the frontend proxies /api to the
// backend (the Vite dev server does this, see vite.config.ts).
const API_BASE_URL = import.meta.env.VITE_API_URL ?? "";

export const DEVICE_TYPES = ["laptop", "phone", "drone", "switch"] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

export type DeviceStatus = "online" | "offline" | "online - active ticket";

export type DeviceRecord = {
  id: number;
  device_name: string;
  domain_name: string;
  ipaddr_v4: string;
  ipaddr_v6?: string;
  status: DeviceStatus | "";
  device_type: DeviceType | "";
  location?: string;
  /** Hostname of the device this one connects through, if any. */
  upstream_domain?: string;
  /** Name of the user the device is assigned to. */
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
  upstream_domain?: string;
  assigned_engineer?: string | null;
};

export const TICKET_TYPES = ["problem", "new_device", "miscellaneous"] as const;
export type TicketType = (typeof TICKET_TYPES)[number];

export const TICKET_PRIORITIES = ["urgent", "preferred", "routine"] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export type Ticket = {
  id: number;
  user_id: number;
  device_id?: number | null;
  /** Name of the S6 engineer the ticket is assigned to. */
  assigned_engineer?: string | null;
  title: string;
  ticket_type: TicketType | "";
  priority: TicketPriority | "";
  description: string;
  deadline?: string | null;
  time_created: string;
  resolution_note?: string | null;
  time_resolved?: string | null;
};

// Must stay in sync with models.CreateTicketRequest.
export type CreateTicketRequest = {
  user_id: number;
  title: string;
  ticket_type: TicketType;
  priority: TicketPriority;
  description: string;
  device_id?: number | null;
  assigned_engineer?: string | null;
};

/** A row of the user or network_engineer table. */
export type Person = {
  id: number;
  dodid: number;
  name: string;
  grade: string;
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

function send<T>(method: string, path: string, payload: unknown): Promise<T> {
  return request<T>(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getDevices(): Promise<DeviceRecord[]> {
  return request<DeviceRecord[]>("/api/devices");
}

export function createDevice(device: CreateDeviceRequest): Promise<DeviceRecord> {
  return send<DeviceRecord>("POST", "/api/devices", device);
}

export function getTickets(): Promise<Ticket[]> {
  return request<Ticket[]>("/api/tickets");
}

export function createTicket(ticket: CreateTicketRequest): Promise<Ticket> {
  return send<Ticket>("POST", "/api/tickets", ticket);
}

export function resolveTicket(id: number, resolutionNote: string): Promise<Ticket> {
  return send<Ticket>("PATCH", `/api/tickets/${id}/resolve`, {
    resolution_note: resolutionNote,
  });
}

/** Regular users, who own devices and open tickets. */
export function getUsers(): Promise<Person[]> {
  return request<Person[]>("/api/users");
}

/** S6 network engineers, who tickets are assigned to. */
export function getEngineers(): Promise<Person[]> {
  return request<Person[]>("/api/engineers");
}

export function isResolved(ticket: Ticket): boolean {
  return Boolean(ticket.time_resolved);
}
