import { useEffect, useMemo, useState, type SubmitEvent } from "react";

type TicketTypeOption = "problem" | "new_device" | "miscellaneous";
type PriorityOption = "urgent" | "preferred" | "routine";

interface EngineerOption {
  id: number;
  name: string | null;
  grade: string | null;
}

interface DeviceOption {
  id: number;
  device_name: string | null;
  ipaddr_v4?: string;
  domain_name?: string;
  status?: string | null;
}

interface TicketFormState {
  device_id: string;
  assigned_engineer: string;
  title: string;
  ticket_type: TicketTypeOption;
  priority: PriorityOption;
  description: string;
  deadline: string;
  resolution_note: string;
  time_resolved: string;
}

interface TicketsProps {
  currentUserId?: number | null;
  onTicketCreated?: () => void;
}

const initialFormState: TicketFormState = {
  device_id: "",
  assigned_engineer: "",
  title: "",
  ticket_type: "problem",
  priority: "routine",
  description: "",
  deadline: "",
  resolution_note: "",
  time_resolved: "",
};

const API_BASE_URL = import.meta.env.VITE_API_URL ?? "";

export function CreateTicket({
  currentUserId = null,
  onTicketCreated,
}: TicketsProps) {
  const [form, setForm] = useState<TicketFormState>(initialFormState);
  const [engineers, setEngineers] = useState<EngineerOption[]>([]);
  const [devices, setDevices] = useState<DeviceOption[]>([]);
  const [deviceSearch, setDeviceSearch] = useState<string>("");
  const [lookupError, setLookupError] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // TODO: Replace with real logged-in user ID from your auth context/session
  const loggedInUserId = currentUserId;

  useEffect(() => {
    let active = true;

    async function loadOptions() {
      const errors: string[] = [];

      try {
        const devicesRes = await fetch(`${API_BASE_URL}/api/devices`);
        if (!devicesRes.ok) {
          throw new Error(`Devices request failed (${devicesRes.status})`);
        }
        const devicesData = await devicesRes.json();
        if (active && Array.isArray(devicesData)) {
          setDevices(devicesData);
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : "Failed to load devices");
      }

      try {
        // Endpoint not yet in handlers.go; will populate once added on the backend
        const engineersRes = await fetch(`${API_BASE_URL}/api/engineers`);
        if (!engineersRes.ok) {
          throw new Error(`Engineers request failed (${engineersRes.status})`);
        }
        const engineersData = await engineersRes.json();
        if (active && Array.isArray(engineersData)) {
          setEngineers(engineersData);
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : "Failed to load engineers");
      }

      if (active && errors.length > 0) {
        setLookupError(errors.join(" | "));
      }
    }

    loadOptions();

    return () => {
      active = false;
    };
  }, []);

  const filteredDevices = useMemo(() => {
    const query = deviceSearch.trim().toLowerCase();
    if (!query) {
      return devices;
    }

    return devices.filter((device) => {
      const name = (device.device_name ?? "").toLowerCase();
      const domain = (device.domain_name ?? "").toLowerCase();
      const ip = (device.ipaddr_v4 ?? "").toLowerCase();
      const idMatch = String(device.id).includes(query);
      return name.includes(query) || domain.includes(query) || ip.includes(query) || idMatch;
    });
  }, [devices, deviceSearch]);

  function handleChange<K extends keyof TicketFormState>(
    field: K,
    value: TicketFormState[K]
  ) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatusMessage("");

    if (!loggedInUserId) {
      setStatusMessage("Error: No logged-in user found. Connect auth to supply user_id.");
      return;
    }

    setIsSubmitting(true);

    // Aligns with models.CreateTicketRequest (unknown fields are rejected by DisallowUnknownFields)
    const payload = {
      user_id: loggedInUserId,
      device_id: form.device_id ? Number(form.device_id) : null,
      title: form.title.trim(),
      ticket_type: form.ticket_type,
      priority: form.priority,
      description: form.description.trim(),
      assigned_engineer: form.assigned_engineer.trim() || null,
    };

    try {
      const response = await fetch(`${API_BASE_URL}/api/tickets`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const errorMessage =
          data &&
          typeof data === "object" &&
          "error" in data &&
          typeof data.error === "string"
            ? data.error
            : `Request failed with status ${response.status}`;
        throw new Error(errorMessage);
      }

      setForm(initialFormState);
      setDeviceSearch("");
      if (onTicketCreated) {
        onTicketCreated();
      } else {
        setStatusMessage(
          data && typeof data === "object" && "id" in data
            ? `Ticket #${String(data.id)} created.`
            : "Ticket created."
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to submit ticket.";
      setStatusMessage(`Error: ${message}`);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <h1>Create Ticket</h1>

      {lookupError && <p>Lookup notice: {lookupError}</p>}

      <form onSubmit={handleSubmit}>

        <div>
          <label htmlFor="ticket_type">Ticket Type (required): </label>
          <select
            id="ticket_type"
            value={form.ticket_type}
            onChange={(e) =>
              handleChange("ticket_type", e.target.value as TicketTypeOption)
            }
          >
            <option value="problem">problem</option>
            <option value="new_device">new_device</option>
            <option value="miscellaneous">miscellaneous</option>
          </select>
        </div>

        <div>
          <label htmlFor="title">Title (required): </label>
          <input
            id="title"
            type="text"
            required
            value={form.title}
            onChange={(e) => handleChange("title", e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="device_search">Search Devices: </label>
          <input
            id="device_search"
            type="search"
            placeholder="Filter by name, domain, IP, or ID..."
            value={deviceSearch}
            onChange={(e) => setDeviceSearch(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="device_id">Device: </label>
          <select
            id="device_id"
            value={form.device_id}
            onChange={(e) => handleChange("device_id", e.target.value)}
          >
            <option value="">-- None --</option>
            {filteredDevices.map((device) => (
              <option key={device.id} value={String(device.id)}>
                {`${device.id}`}
                {device.device_name ?? `${device.device_name}`}
                {device.domain_name ? ` (${device.domain_name})` : ""}
                {device.ipaddr_v4 ? ` - ${device.ipaddr_v4}` : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="description">Description (required): </label>
          <textarea
            id="description"
            required
            value={form.description}
            onChange={(e) => handleChange("description", e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="assigned_engineer">Assigned Engineer: </label>
          <select
            id="assigned_engineer"
            value={form.assigned_engineer ?? ""}
            onChange={(e) => handleChange("assigned_engineer", e.target.value)}
          >
            <option value="">Unassigned</option>
            {engineers
              .filter((engineer): engineer is EngineerOption & { name: string } =>
                Boolean(engineer.name && engineer.name.trim() !== "")
              )
              .map((engineer) => (
                <option key={engineer.id} value={engineer.name}>
                  {engineer.grade ? `${engineer.name} - ${engineer.grade}` : engineer.name}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label htmlFor="priority">Priority (required): </label>
          <select
            id="priority"
            value={form.priority}
            onChange={(e) =>
              handleChange("priority", e.target.value as PriorityOption)
            }
          >
            <option value="routine">routine</option>
            <option value="preferred">preferred</option>
            <option value="urgent">urgent</option>
          </select>
        </div>

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Submitting..." : "Submit Ticket"}
        </button>
      </form>

      {statusMessage && <p>{statusMessage}</p>}
    </div>
  );
}

export default CreateTicket;