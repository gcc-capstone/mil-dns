import { useState, type FormEvent } from "react";
import { isResolved, resolveTicket } from "../api";
import { useAppData } from "../AppData";
import { Banner } from "../components/Banner";
import { PriorityBadge, TicketStateBadge } from "../components/Badges";
import { EmptyState } from "../components/EmptyState";
import { Field } from "../components/Field";
import { PageHeader } from "../components/PageHeader";
import { parseDeviceRequest } from "../deviceRequest";
import { DEVICE_TYPE_LABELS, TICKET_TYPE_LABELS, formatDateTime } from "../format";
import { Link, useLocation } from "../router";
import "../styles/tickets.css";

export function TicketDetail({ ticketId }: { ticketId: number }) {
  const { tickets, devices, users, persona } = useAppData();
  const { params } = useLocation();
  const registered = params.get("registered") ?? "";

  const [note, setNote] = useState(registered ? `Registered ${registered}.` : "");
  const [noteError, setNoteError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);

  const back = { to: "/tickets", label: "Tickets" };
  const ticket = tickets.data.find((item) => item.id === ticketId);

  if (!ticket) {
    if (tickets.loading) {
      return (
        <div className="page">
          <PageHeader title="Ticket" back={back} />
          <div className="card">
            <div className="card-body">
              <div className="skeleton" style={{ width: 240, marginBottom: 12 }} />
              <div className="skeleton" style={{ width: 360, marginBottom: 12 }} />
              <div className="skeleton" style={{ width: 180 }} />
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="page">
        <PageHeader title="Ticket" back={back} />
        <div className="card">
          {tickets.error ? (
            <EmptyState
              icon="alert"
              title="Tickets could not be loaded"
              text={tickets.error}
              action={
                <button type="button" className="btn" onClick={() => void tickets.reload()}>
                  Try again
                </button>
              }
            />
          ) : (
            <EmptyState
              icon="ticket"
              title={`Ticket #${ticketId} was not found`}
              text="It may have been removed, or the link is wrong."
              action={
                <Link to="/tickets" className="btn">
                  Back to tickets
                </Link>
              }
            />
          )}
        </div>
      </div>
    );
  }

  const isS6 = persona?.role === "S6";
  if (persona && !isS6 && ticket.user_id !== persona.id) {
    return (
      <div className="page">
        <PageHeader title="Ticket" back={back} />
        <div className="card">
          <EmptyState
            icon="user"
            title="This ticket belongs to someone else"
            text="You can only read tickets you opened. Use the switcher in the sidebar if you meant to view as someone else."
            action={
              <Link to="/tickets" className="btn">
                Back to your tickets
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const resolved = isResolved(ticket);
  const { notes, device: request } = parseDeviceRequest(ticket.description);
  const device =
    ticket.device_id != null ? devices.data.find((item) => item.id === ticket.device_id) : undefined;
  const author = users.find((user) => user.id === ticket.user_id);
  const requestRows: [string, string, boolean][] = request
    ? [
        ["Device name", request.device_name, false],
        ["Hostname", request.domain_name, true],
        ["IPv4 address", request.ipaddr_v4, true],
        ["Device type", request.device_type ? DEVICE_TYPE_LABELS[request.device_type] : "", false],
        ["Location", request.location, false],
      ]
    : [];
  const filledRows = requestRows.filter(([, value]) => value);

  async function handleResolve(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!note.trim()) {
      setNoteError("Write what was done, so the Soldier who opened this knows it is fixed.");
      return;
    }
    setNoteError("");
    setSubmitError("");
    setSaving(true);
    try {
      await resolveTicket(ticketId, note.trim());
      await Promise.all([tickets.reload(), devices.reload()]);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "The ticket could not be resolved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        title={ticket.title}
        back={back}
        subtitle={`#${ticket.id} · ${ticket.ticket_type ? TICKET_TYPE_LABELS[ticket.ticket_type] : "Ticket"} · opened ${formatDateTime(ticket.time_created)}`}
        actions={<TicketStateBadge ticket={ticket} />}
      />

      {registered && isS6 && !resolved && (
        <Banner tone="success">
          <span className="mono">{registered}</span> was added. Resolve this ticket to close the
          request.
        </Banner>
      )}

      <div className="detail-layout">
        <div className="ticket-main">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Description</h2>
            </div>
            <div className="card-body">
              {notes ? (
                <p className="prose">{notes}</p>
              ) : (
                <p className="muted">No description was written.</p>
              )}

              {request && (
                <div className="requested-device">
                  <h3 className="requested-device-title">Requested device</h3>
                  {filledRows.length > 0 ? (
                    <dl className="meta-list">
                      {filledRows.map(([label, value, mono]) => (
                        <div className="meta-row" key={label}>
                          <dt>{label}</dt>
                          <dd className={mono ? "mono" : undefined}>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="muted">No details were given.</p>
                  )}
                  {isS6 && !resolved && (
                    <Link to={`/devices/new?ticket=${ticket.id}`} className="btn">
                      Review and add device
                    </Link>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Resolution</h2>
            </div>
            {resolved ? (
              <div className="card-body">
                <p className="prose">{ticket.resolution_note || "No note was left."}</p>
                <p className="muted" style={{ marginTop: 12 }}>
                  Resolved {formatDateTime(ticket.time_resolved)}
                </p>
              </div>
            ) : isS6 ? (
              <form onSubmit={handleResolve} noValidate>
                <div className="card-body">
                  <Field
                    label="Resolution note"
                    htmlFor="resolution-note"
                    hint="The Soldier who opened this ticket reads this."
                    error={noteError}
                  >
                    <textarea
                      id="resolution-note"
                      className="textarea"
                      rows={4}
                      value={note}
                      placeholder="Replaced the switch port cable and confirmed drone1 answers on its hostname."
                      aria-invalid={Boolean(noteError)}
                      aria-describedby={noteError ? "resolution-note-error" : "resolution-note-hint"}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  </Field>
                  {submitError && (
                    <div style={{ marginTop: 16 }}>
                      <Banner tone="error" title="The ticket was not resolved">
                        {submitError}
                      </Banner>
                    </div>
                  )}
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? "Resolving…" : "Resolve ticket"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="card-body">
                <p className="muted">
                  S6 has not resolved this yet.
                  {ticket.assigned_engineer
                    ? ` It is assigned to ${ticket.assigned_engineer}.`
                    : " It is not assigned to an engineer yet."}
                </p>
              </div>
            )}
          </section>
        </div>

        <aside className="ticket-aside">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Details</h2>
            </div>
            <div className="card-body">
              <dl className="meta-list">
                <div className="meta-row">
                  <dt>Priority</dt>
                  <dd>
                    <PriorityBadge priority={ticket.priority} />
                  </dd>
                </div>
                <div className="meta-row">
                  <dt>Type</dt>
                  <dd>{ticket.ticket_type ? TICKET_TYPE_LABELS[ticket.ticket_type] : "—"}</dd>
                </div>
                <div className="meta-row">
                  <dt>Device</dt>
                  <dd>
                    {device ? (
                      <>
                        <Link to={`/?device=${device.id}`}>{device.device_name}</Link>
                        <div className="mono cell-sub">{device.domain_name}</div>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </dd>
                </div>
                <div className="meta-row">
                  <dt>Requested by</dt>
                  <dd>
                    {author ? (
                      <>
                        {author.name}
                        <div className="cell-sub">{author.grade}</div>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </dd>
                </div>
                <div className="meta-row">
                  <dt>Assigned to</dt>
                  <dd>{ticket.assigned_engineer ?? <span className="muted">Unassigned</span>}</dd>
                </div>
                <div className="meta-row">
                  <dt>Opened</dt>
                  <dd>{formatDateTime(ticket.time_created)}</dd>
                </div>
                {resolved && (
                  <div className="meta-row">
                    <dt>Resolved</dt>
                    <dd>{formatDateTime(ticket.time_resolved)}</dd>
                  </div>
                )}
              </dl>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
