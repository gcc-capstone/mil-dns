import { useMemo, useState } from "react";
import { isResolved, type Ticket } from "../api";
import { useAppData } from "../AppData";
import { Banner } from "../components/Banner";
import { PriorityBadge } from "../components/Badges";
import { EmptyState } from "../components/EmptyState";
import { Icon } from "../components/Icon";
import { PageHeader } from "../components/PageHeader";
import {
  PRIORITY_RANK,
  TICKET_TYPE_LABELS,
  formatDateTime,
  formatRelative,
} from "../format";
import { Link, navigate } from "../router";
import "../styles/tickets.css";

type Tab = "open" | "assigned" | "resolved";

function time(value?: string | null): number {
  return value ? new Date(value).getTime() || 0 : 0;
}

export function Tickets() {
  const { tickets, devices, users, persona } = useAppData();
  const [tab, setTab] = useState<Tab>("open");
  const [search, setSearch] = useState("");

  const isS6 = persona?.role === "S6";
  const isSoldier = persona?.role === "Soldier";
  // The "Assigned to me" tab only exists for S6; fall back when switching persona.
  const activeTab: Tab = tab === "assigned" && !isS6 ? "open" : tab;

  const deviceById = useMemo(
    () => new Map(devices.data.map((device) => [device.id, device])),
    [devices.data]
  );
  const userById = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);

  // Soldiers only ever see their own tickets; S6 sees the whole queue.
  const scoped = useMemo(
    () =>
      persona
        ? tickets.data.filter((ticket) => isS6 || ticket.user_id === persona.id)
        : [],
    [tickets.data, persona, isS6]
  );

  const inTab = (ticket: Ticket, which: Tab) => {
    if (which === "resolved") return isResolved(ticket);
    if (isResolved(ticket)) return false;
    return which === "open" || ticket.assigned_engineer === persona?.name;
  };

  const tabCount = (which: Tab) => scoped.filter((ticket) => inTab(ticket, which)).length;

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matches = (ticket: Ticket) =>
      !query ||
      [
        ticket.title,
        ticket.description,
        (ticket.device_id != null && deviceById.get(ticket.device_id)?.device_name) || "",
      ].some((value) => value.toLowerCase().includes(query));

    return scoped
      .filter((ticket) => inTab(ticket, activeTab) && matches(ticket))
      .sort((a, b) => {
        if (activeTab === "resolved") return time(b.time_resolved) - time(a.time_resolved);
        const rank =
          (a.priority ? PRIORITY_RANK[a.priority] : 3) - (b.priority ? PRIORITY_RANK[b.priority] : 3);
        return rank || time(b.time_created) - time(a.time_created);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoped, activeTab, search, deviceById, persona]);

  const tabs: { id: Tab; label: string }[] = isS6
    ? [
        { id: "open", label: "Open" },
        { id: "assigned", label: "Assigned to me" },
        { id: "resolved", label: "Resolved" },
      ]
    : [
        { id: "open", label: "Open" },
        { id: "resolved", label: "Resolved" },
      ];
  const resolvedTab = activeTab === "resolved";
  const isSearching = Boolean(search.trim());

  const openTicketButton = (
    <Link to="/tickets/new" className="btn btn-primary">
      <Icon name="plus" />
      Open a ticket
    </Link>
  );

  function emptyState() {
    if (isSearching) {
      return (
        <EmptyState
          icon="search"
          title="No tickets match your search"
          text="Check the spelling, or clear the search to see every ticket in this tab."
          action={
            <button type="button" className="btn" onClick={() => setSearch("")}>
              Clear search
            </button>
          }
        />
      );
    }
    if (resolvedTab) {
      return (
        <EmptyState
          icon="ticket"
          title="No resolved tickets yet"
          text={
            isS6
              ? "Tickets show up here once an S6 engineer resolves them."
              : "When S6 resolves one of your tickets, it shows up here with their note."
          }
        />
      );
    }
    if (activeTab === "assigned") {
      return (
        <EmptyState
          icon="check"
          title="Nothing is assigned to you"
          text="Open tickets assigned to you show up here. Check the Open tab for unassigned work."
        />
      );
    }
    if (isS6) {
      return (
        <EmptyState
          icon="check"
          title="The queue is clear"
          text="There are no open tickets on this network."
        />
      );
    }
    return (
      <EmptyState
        icon="ticket"
        title="You have no open tickets"
        text="Open a ticket when something is broken or you need a device registered."
        action={openTicketButton}
      />
    );
  }

  return (
    <div className="page">
      <PageHeader
        title="Tickets"
        subtitle={
          isS6 ? "Every ticket on this network." : "The tickets you have opened."
        }
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => void tickets.reload()}>
              <Icon name="refresh" />
              Refresh
            </button>
            {isSoldier && openTicketButton}
          </>
        }
      />

      {tickets.error && (
        <Banner
          tone="error"
          title="Tickets could not be loaded"
          action={
            <button type="button" className="btn btn-sm" onClick={() => void tickets.reload()}>
              Try again
            </button>
          }
        >
          {tickets.error}
        </Banner>
      )}

      <div className="stack">
        <div className="toolbar">
          <div className="tabs" role="tablist" aria-label="Which tickets to show">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                className="tab"
                aria-selected={activeTab === item.id}
                onClick={() => setTab(item.id)}
              >
                {item.label}
                <span className="tab-count">{tickets.loading ? "–" : tabCount(item.id)}</span>
              </button>
            ))}
          </div>

          <div className="search-field">
            <Icon name="search" />
            <label className="sr-only" htmlFor="ticket-search">
              Search tickets
            </label>
            <input
              id="ticket-search"
              type="search"
              className="input"
              placeholder="Search by title, description or device"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>

        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Priority</th>
                <th>Device</th>
                {isS6 && <th>Requested by</th>}
                <th>Assigned to</th>
                <th>{resolvedTab ? "Resolved" : "Opened"}</th>
              </tr>
            </thead>
            <tbody>
              {tickets.loading &&
                [0, 1, 2, 3].map((row) => (
                  <tr key={row}>
                    {(isS6 ? [220, 70, 100, 80, 90, 70] : [220, 70, 100, 90, 70]).map((width, cell) => (
                      <td key={cell}>
                        <div className="skeleton" style={{ width }} />
                      </td>
                    ))}
                  </tr>
                ))}

              {!tickets.loading &&
                visible.map((ticket) => {
                  const device = ticket.device_id != null ? deviceById.get(ticket.device_id) : undefined;
                  const when = resolvedTab ? ticket.time_resolved : ticket.time_created;
                  const go = () => navigate(`/tickets/${ticket.id}`);
                  return (
                    <tr
                      key={ticket.id}
                      className="is-clickable"
                      tabIndex={0}
                      onClick={go}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") go();
                      }}
                    >
                      <td className="ticket-title-cell">
                        <div className="cell-primary">{ticket.title}</div>
                        <div className="cell-sub">
                          #{ticket.id} ·{" "}
                          {ticket.ticket_type ? TICKET_TYPE_LABELS[ticket.ticket_type] : "Ticket"}
                        </div>
                      </td>
                      <td>
                        <PriorityBadge priority={ticket.priority} />
                      </td>
                      <td>{device ? device.device_name : <span className="muted">—</span>}</td>
                      {isS6 && (
                        <td>{userById.get(ticket.user_id)?.name ?? <span className="muted">—</span>}</td>
                      )}
                      <td>{ticket.assigned_engineer ?? <span className="muted">Unassigned</span>}</td>
                      <td title={formatDateTime(when)}>{formatRelative(when)}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>

          {!tickets.loading && !tickets.error && visible.length === 0 && emptyState()}
        </div>
      </div>
    </div>
  );
}
