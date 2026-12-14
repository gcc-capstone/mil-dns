import { useState, type SubmitEvent } from "react";
import type { UserRole } from "../App";
import type { TicketRecord } from "./tickets";

interface ResolveTicketProps {
  ticket: TicketRecord | null;
  role: UserRole;
  onBack: () => void;
  onResolved: () => void;
}

const API_BASE_URL = import.meta.env.VITE_API_URL ?? "";

function formatTimestamp(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

export function ResolveTicket({
  ticket,
  role,
  onBack,
  onResolved,
}: ResolveTicketProps) {
  const [resolutionNote, setResolutionNote] = useState<string>(
    ticket?.resolution_note ?? ""
  );
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  if (role !== "S6") {
    return (
      <div>
        <h1>Access Denied</h1>
        <p>Only S6 users can view and resolve tickets.</p>
        <button type="button" onClick={onBack}>
          Back to Tickets
        </button>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div>
        <h1>Ticket Not Found</h1>
        <p>No ticket was selected.</p>
        <button type="button" onClick={onBack}>
          Back to Tickets
        </button>
      </div>
    );
  }

  const isAlreadyResolved = Boolean(
    ticket.time_resolved && ticket.time_resolved.trim() !== ""
  );

  async function handleResolve(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ticket) return;

    setIsSubmitting(true);
    setStatusMessage("");

    const payload = {
      resolution_note: resolutionNote.trim(),
      time_resolved: new Date().toISOString(),
    };

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/tickets/${ticket.id}/resolve`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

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

      onResolved();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to resolve ticket.";
      setStatusMessage(`Error: ${message}`);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <div>
        <h1>Ticket #{ticket.id} Details</h1>
        <button type="button" onClick={onBack}>
          Back to Tickets
        </button>
      </div>

      <dl>
        <dt>Title</dt>
        <dd>{ticket.title ?? "—"}</dd>

        <dt>Status</dt>
        <dd>{isAlreadyResolved ? "Resolved" : "Unresolved"}</dd>

        <dt>Ticket Type</dt>
        <dd>{ticket.ticket_type ?? "—"}</dd>

        <dt>Priority</dt>
        <dd>{ticket.priority ?? "—"}</dd>

        <dt>Created By (User ID)</dt>
        <dd>{ticket.user_id}</dd>

        <dt>Device ID</dt>
        <dd>{ticket.device_id ?? "—"}</dd>

        <dt>Assigned Engineers</dt>
        <dd>{ticket.assigned_engineer ?? "—"}</dd>

        <dt>Deadline</dt>
        <dd>{formatTimestamp(ticket.deadline)}</dd>

        <dt>Time Created</dt>
        <dd>{formatTimestamp(ticket.time_created)}</dd>

        <dt>Time Resolved</dt>
        <dd>{formatTimestamp(ticket.time_resolved)}</dd>

        <dt>Description</dt>
        <dd>{ticket.description ?? "—"}</dd>
      </dl>

      <form onSubmit={handleResolve}>
        <div>
          <label htmlFor="resolution_note">Resolution Note: </label>
          <textarea
            id="resolution_note"
            required
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
          />
        </div>

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Resolving..." : "Resolve"}
        </button>
      </form>

      {statusMessage && <p>{statusMessage}</p>}
    </div>
  );
}

export default ResolveTicket;