import { useState, type SubmitEvent } from "react";

type TicketTypeOption = "problem" | "new_device" | "miscellaneous";
type PriorityOption = "urgent" | "preferred" | "routine";

interface TicketFormState {
  user_id: string;
  device_id: string;
  assigned_admin: string;
  title: string;
  ticket_type: TicketTypeOption;
  priority: PriorityOption;
  description: string;
  deadline: string;
  resolution_note: string;
  time_resolved: string;
}

const initialFormState: TicketFormState = {
  user_id: "",
  device_id: "",
  assigned_admin: "",
  title: "",
  ticket_type: "problem",
  priority: "routine",
  description: "",
  deadline: "",
  resolution_note: "",
  time_resolved: "",
};

const API_BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8080";

export function Tickets() {
  const [form, setForm] = useState<TicketFormState>(initialFormState);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  function handleChange<K extends keyof TicketFormState>(
    field: K,
    value: TicketFormState[K]
  ) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setStatusMessage("");

    // Matches models.CreateTicketRequest (unknown fields are rejected by DisallowUnknownFields)
    const payload = {
      ticket_type: form.ticket_type,
      priority: form.priority,
      title: form.title.trim(),
      description: form.description.trim(),
      device_id: form.device_id.trim() ? Number(form.device_id) : null,
      user_id: form.user_id.trim() ? Number(form.user_id) : null,
      deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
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
          data && typeof data === "object" && "error" in data && typeof data.error === "string"
            ? data.error
            : `Request failed with status ${response.status}`;
        throw new Error(errorMessage);
      }

      setStatusMessage(
        data && typeof data === "object" && "id" in data
          ? `Ticket #${String(data.id)} created.`
          : "Ticket created."
      );
      setForm(initialFormState);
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

      <form onSubmit={handleSubmit}>
        <div>
          <label htmlFor="user_id">User ID: </label>
          <input
            id="user_id"
            type="number"
            value={form.user_id}
            onChange={(e) => handleChange("user_id", e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="device_id">Device ID: </label>
          <input
            id="device_id"
            type="number"
            value={form.device_id}
            onChange={(e) => handleChange("device_id", e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="assigned_admin">Assigned Admin ID (not sent on create): </label>
          <input
            id="assigned_admin"
            type="number"
            value={form.assigned_admin}
            onChange={(e) => handleChange("assigned_admin", e.target.value)}
          />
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
          <label htmlFor="deadline">Deadline: </label>
          <input
            id="deadline"
            type="datetime-local"
            value={form.deadline}
            onChange={(e) => handleChange("deadline", e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="resolution_note">Resolution Note (not sent on create): </label>
          <textarea
            id="resolution_note"
            value={form.resolution_note}
            onChange={(e) => handleChange("resolution_note", e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="time_resolved">Time Resolved (not sent on create): </label>
          <input
            id="time_resolved"
            type="datetime-local"
            value={form.time_resolved}
            onChange={(e) => handleChange("time_resolved", e.target.value)}
          />
        </div>

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Submitting..." : "Submit Ticket"}
        </button>
      </form>

      {statusMessage && <p>{statusMessage}</p>}
    </div>
  );
}

export default Tickets;