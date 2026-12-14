import { useEffect, useMemo, useState } from "react";
import type { UserRole } from "../App";

export type TicketType = "problem" | "new_device" | "miscellaneous";
export type TicketPriority = "urgent" | "preferred" | "routine";

export interface TicketRecord {
  id: number;
  user_id: number;
  device_id?: number | null;
  assigned_engineer?: string | null;
  title?: string | null;
  ticket_type?: TicketType | null;
  priority?: TicketPriority | null;
  description?: string | null;
  deadline?: string | null;
  time_created?: string | null;
  resolution_note?: string | null;
  time_resolved?: string | null;
}

type S6Tab = "created" | "assigned";

interface TicketsProps {
  role?: UserRole;
  currentUserId?: number | null;
  onCreateTicketClick?: () => void;
  onSelectTicket?: (ticket: TicketRecord) => void;
}

const API_BASE_URL = import.meta.env.VITE_API_URL ?? "";

const PRIORITY_RANK: Record<TicketPriority, number> = {
  urgent: 0,
  preferred: 1,
  routine: 2,
};

function isTicketResolved(ticket: TicketRecord): boolean {
  return Boolean(ticket.time_resolved && ticket.time_resolved.trim() !== "");
}

function getPriorityRank(priority?: TicketPriority | null): number {
  if (!priority) return 3;
  return PRIORITY_RANK[priority] ?? 3;
}

function formatTimestamp(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

export function Tickets({
  role = "Soldier",
  currentUserId = null,
  onCreateTicketClick,
  onSelectTicket,
}: TicketsProps) {
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [activeTab, setActiveTab] = useState<S6Tab>("created");
  const [reloadCount, setReloadCount] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    fetch(`${API_BASE_URL}/api/tickets`)
      .then(async (res) => {
        if (!res.ok) {
          const text = await res.text().catch(() => "");
          throw new Error(text || `Failed to load tickets (${res.status})`);
        }
        return res.json();
      })
      .then((data: unknown) => {
        if (cancelled) return;
        if (!Array.isArray(data)) {
          throw new Error("Unexpected tickets response format");
        }
        setTickets(data as TicketRecord[]);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load tickets");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  const visibleTickets = useMemo(() => {
  let filtered = tickets;

  if (currentUserId !== null) {
    if (role === "Soldier") {
      filtered = tickets.filter((ticket) => ticket.user_id === currentUserId);
    } 
    else if (activeTab === "assigned") {
      filtered = tickets.filter(
        (ticket) =>
          Boolean(ticket.assigned_engineer) &&
          ticket.assigned_engineer === String(currentUserId)
      );
    }
    else {
      filtered = tickets.filter((ticket) => ticket.user_id === currentUserId);
    }
  }

  return [...filtered].sort((a, b) => {
    const resolvedDiff = Number(isTicketResolved(a)) - Number(isTicketResolved(b));
    if (resolvedDiff !== 0) return resolvedDiff;

    const priorityDiff = getPriorityRank(a.priority) - getPriorityRank(b.priority);
    if (priorityDiff !== 0) return priorityDiff;

    const aTime = a.time_created ? Date.parse(a.time_created) : 0;
    const bTime = b.time_created ? Date.parse(b.time_created) : 0;
    if (!Number.isNaN(aTime) && !Number.isNaN(bTime) && aTime !== bTime) {
      return bTime - aTime;
    }

    return b.id - a.id;
  });
}, [tickets, role, currentUserId, activeTab]);

  return (
    <div>
      <div>
        <h1>Tickets</h1>
        <button type="button" onClick={() => setReloadCount((c) => c + 1)}>
          Refresh
        </button>
        {onCreateTicketClick && (
          <button type="button" onClick={onCreateTicketClick}>
            Create Ticket
          </button>
        )}
      </div>

      {currentUserId === null && (
        <p>
          Note: No logged-in user ID provided yet. Showing all returned tickets until
          user auth is connected.
        </p>
      )}

      {role === "S6" && (
        <div role="tablist" aria-label="S6 Ticket Views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "created"}
            className={activeTab === "created" ? "active" : ""}
            onClick={() => setActiveTab("created")}
          >
            Created
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "assigned"}
            className={activeTab === "assigned" ? "active" : ""}
            onClick={() => setActiveTab("assigned")}
          >
            Assigned
          </button>
        </div>
      )}

      {error && (
        <p role="alert">
          {error}
        </p>
      )}

      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Title</th>
            <th>Type</th>
            <th>Priority</th>
            <th>Description</th>
            <th>Created By (User ID)</th>
            <th>Assigned Engineers</th>
            <th>Device ID</th>
            <th>Deadline</th>
            <th>Created</th>
            <th>Resolved</th>
            <th>Resolution Note</th>
          </tr>
        </thead>
        <tbody>
          {visibleTickets.map((ticket) => (
            <tr
              key={ticket.id}
              onClick={
                role === "S6" && onSelectTicket
                  ? () => onSelectTicket(ticket)
                  : undefined
              }
              style={role === "S6" ? { cursor: "pointer" } : undefined}
            >
              <td>{ticket.id}</td>
              <td>
                {role === "S6" && onSelectTicket ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTicket(ticket);
                    }}
                  >
                    {ticket.title ?? `Ticket #${ticket.id}`}
                  </button>
                ) : (
                  (ticket.title ?? "—")
                )}
              </td>
              <td>{ticket.ticket_type ?? "—"}</td>
              <td>{ticket.priority ?? "—"}</td>
              <td>{ticket.description ?? "—"}</td>
              <td>{ticket.user_id}</td>
              <td>{ticket.assigned_engineer ?? "—"}</td>
              <td>{ticket.device_id ?? "—"}</td>
              <td>{formatTimestamp(ticket.deadline)}</td>
              <td>{formatTimestamp(ticket.time_created)}</td>
              <td>{formatTimestamp(ticket.time_resolved)}</td>
              <td>{ticket.resolution_note ?? "—"}</td>
            </tr>
          ))}
          {visibleTickets.length === 0 && !error && (
            <tr>
              <td colSpan={12}>
                {loading
                  ? "Loading tickets..."
                  : role === "S6"
                    ? `No ${activeTab} tickets found.`
                    : "No tickets found."}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default Tickets;