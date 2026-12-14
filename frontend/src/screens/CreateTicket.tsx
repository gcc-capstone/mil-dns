import { useState, type FormEvent } from "react";
import {
  DEVICE_TYPES,
  TICKET_PRIORITIES,
  TICKET_TYPES,
  createTicket,
  type DeviceType,
  type TicketPriority,
  type TicketType,
} from "../api";
import { useAppData } from "../AppData";
import { Banner } from "../components/Banner";
import { EmptyState } from "../components/EmptyState";
import { Field } from "../components/Field";
import { PageHeader } from "../components/PageHeader";
import { formatDeviceRequest } from "../deviceRequest";
import {
  DEVICE_TYPE_LABELS,
  PRIORITY_LABELS,
  TICKET_TYPE_LABELS,
  isValidHostname,
  isValidIPv4,
} from "../format";
import { Link, navigate, useLocation } from "../router";
import "../styles/tickets.css";

const TYPE_HINTS: Record<TicketType, string> = {
  problem: "Something is broken or unreachable",
  new_device: "Get a device registered on the network",
  miscellaneous: "Anything else for S6",
};

const PRIORITY_HINTS: Record<TicketPriority, string> = {
  urgent: "Blocking operations now",
  preferred: "Needed soon",
  routine: "When convenient",
};

const TITLE_PLACEHOLDERS: Record<TicketType, string> = {
  problem: "drone1 keeps dropping off the network",
  new_device: "Register a laptop for second squad",
  miscellaneous: "Question about network access for the new site",
};

const DESCRIPTION_PLACEHOLDERS: Record<TicketType, string> = {
  problem: "What happened, when it started, and what you already tried.",
  new_device: "Anything S6 should know, such as who will use it and when you need it.",
  miscellaneous: "Tell S6 what you need.",
};

type Errors = Partial<
  Record<"title" | "description" | "domain_name" | "ipaddr_v4", string>
>;

export function CreateTicket() {
  const { persona, devices, tickets, engineers } = useAppData();
  const { params } = useLocation();

  const presetDevice = params.get("device") ?? "";
  const presetType = params.get("type");
  const [ticketType, setTicketType] = useState<TicketType>(() =>
    presetDevice
      ? "problem"
      : (TICKET_TYPES as readonly string[]).includes(presetType ?? "")
        ? (presetType as TicketType)
        : "problem"
  );
  const [title, setTitle] = useState("");
  const [deviceId, setDeviceId] = useState(presetDevice);
  const [priority, setPriority] = useState<TicketPriority>("routine");
  const [description, setDescription] = useState("");
  const [assignedEngineer, setAssignedEngineer] = useState("");
  const [deviceName, setDeviceName] = useState("");
  const [hostname, setHostname] = useState("");
  const [ipv4, setIpv4] = useState("");
  const [deviceType, setDeviceType] = useState<DeviceType | "">("");
  const [location, setLocation] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);

  const isNewDevice = ticketType === "new_device";

  if (persona?.role === "S6") {
    return (
      <div className="page page-narrow">
        <PageHeader title="Open a ticket" back={{ to: "/tickets", label: "Tickets" }} />
        <div className="card">
          <EmptyState
            icon="user"
            title="Tickets are opened by Soldiers"
            text={`You are viewing as ${persona.name}, an S6 engineer. Use the switcher in the sidebar to view as a Soldier and open a ticket.`}
            action={
              <Link to="/tickets" className="btn">
                Back to the queue
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  function validate(): Errors {
    const next: Errors = {};
    if (!title.trim()) next.title = `Enter a short title. For example: ${TITLE_PLACEHOLDERS[ticketType]}.`;
    if (isNewDevice) {
      if (hostname.trim() && !isValidHostname(hostname)) {
        next.domain_name =
          "Use letters, numbers and hyphens, with dots between parts. For example sq2-laptop1.frontline.local.";
      }
      if (ipv4.trim() && !isValidIPv4(ipv4)) {
        next.ipaddr_v4 = "Enter four numbers from 0 to 255 separated by dots. For example 192.168.2.31.";
      }
      if (!description.trim() && !deviceName.trim() && !hostname.trim()) {
        next.description = "Add a note, or fill in at least a device name or hostname above.";
      }
    } else if (!description.trim()) {
      next.description = "Describe what you need so S6 can act on it.";
    }
    return next;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!persona || saving) return;
    const found = validate();
    setErrors(found);
    setSubmitError("");
    if (Object.keys(found).length > 0) return;

    const finalDescription = isNewDevice
      ? formatDeviceRequest(description, {
          device_name: deviceName,
          domain_name: hostname,
          ipaddr_v4: ipv4,
          device_type: deviceType,
          location,
        })
      : description.trim();

    setSaving(true);
    try {
      const created = await createTicket({
        user_id: persona.id,
        title: title.trim(),
        ticket_type: ticketType,
        priority,
        description: finalDescription,
        ...(!isNewDevice && deviceId ? { device_id: Number(deviceId) } : {}),
        ...(assignedEngineer ? { assigned_engineer: assignedEngineer } : {}),
      });
      await Promise.all([tickets.reload(), devices.reload()]);
      navigate(`/tickets/${created.id}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "The ticket could not be opened");
      setSaving(false);
    }
  }

  return (
    <div className="page page-narrow">
      <PageHeader
        title="Open a ticket"
        subtitle="Tell S6 what you need. You can follow it on the Tickets screen."
        back={{ to: "/tickets", label: "Tickets" }}
      />

      <form className="card" onSubmit={handleSubmit} noValidate>
        <div className="card-body">
          <div className="form-section">
            <div className="choice-stack">
              <div className="field">
                <span className="field-label" id="ticket-type-label">
                  What do you need?
                </span>
                <div className="choice-group" role="radiogroup" aria-labelledby="ticket-type-label">
                  {TICKET_TYPES.map((type) => (
                    <label key={type} className="choice">
                      <input
                        type="radio"
                        name="ticket-type"
                        value={type}
                        checked={ticketType === type}
                        onChange={() => setTicketType(type)}
                      />
                      <span className="choice-title">{TICKET_TYPE_LABELS[type]}</span>
                      <span className="choice-hint">{TYPE_HINTS[type]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <Field label="Title" htmlFor="ticket-title" error={errors.title}>
                <input
                  id="ticket-title"
                  className="input"
                  value={title}
                  placeholder={TITLE_PLACEHOLDERS[ticketType]}
                  aria-invalid={Boolean(errors.title)}
                  aria-describedby={errors.title ? "ticket-title-error" : undefined}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </Field>

              {!isNewDevice && (
                <Field
                  label="Device"
                  htmlFor="ticket-device"
                  optional
                  hint="Pick the device this is about. Its status changes to Open ticket."
                >
                  <select
                    id="ticket-device"
                    className="select"
                    value={deviceId}
                    onChange={(event) => setDeviceId(event.target.value)}
                  >
                    <option value="">No specific device</option>
                    {devices.data.map((device) => (
                      <option key={device.id} value={device.id}>
                        {device.device_name} ({device.domain_name})
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
          </div>

          {isNewDevice && (
            <div className="form-section">
              <h2 className="form-section-title">Device to register</h2>
              <p className="form-section-hint">
                Fill in what you know. S6 checks the details before the device is added.
              </p>
              <div className="form-grid">
                <Field label="Device name" htmlFor="ticket-device-name" optional>
                  <input
                    id="ticket-device-name"
                    className="input"
                    value={deviceName}
                    placeholder="Squad 2 laptop"
                    onChange={(event) => setDeviceName(event.target.value)}
                  />
                </Field>
                <Field
                  label="Hostname"
                  htmlFor="ticket-hostname"
                  optional
                  hint="S6 can assign one if you leave it empty."
                  error={errors.domain_name}
                >
                  <input
                    id="ticket-hostname"
                    className="input mono"
                    value={hostname}
                    placeholder="sq2-laptop1.frontline.local"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-invalid={Boolean(errors.domain_name)}
                    aria-describedby={
                      errors.domain_name ? "ticket-hostname-error" : "ticket-hostname-hint"
                    }
                    onChange={(event) => setHostname(event.target.value)}
                  />
                </Field>
                <Field
                  label="IPv4 address"
                  htmlFor="ticket-ipv4"
                  optional
                  hint="Four numbers separated by dots, like 192.168.2.31. S6 can assign one if you leave it empty."
                  error={errors.ipaddr_v4}
                >
                  <input
                    id="ticket-ipv4"
                    className="input mono"
                    value={ipv4}
                    placeholder="192.168.2.31"
                    inputMode="decimal"
                    spellCheck={false}
                    aria-invalid={Boolean(errors.ipaddr_v4)}
                    aria-describedby={errors.ipaddr_v4 ? "ticket-ipv4-error" : "ticket-ipv4-hint"}
                    onChange={(event) => setIpv4(event.target.value)}
                  />
                </Field>
                <Field label="Device type" htmlFor="ticket-device-type" optional>
                  <select
                    id="ticket-device-type"
                    className="select"
                    value={deviceType}
                    onChange={(event) => setDeviceType(event.target.value as DeviceType | "")}
                  >
                    <option value="">Not sure</option>
                    {DEVICE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {DEVICE_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Location" htmlFor="ticket-location" optional full>
                  <input
                    id="ticket-location"
                    className="input"
                    value={location}
                    placeholder="Field B, tent 2"
                    onChange={(event) => setLocation(event.target.value)}
                  />
                </Field>
              </div>
            </div>
          )}

          <div className="form-section">
            <div className="choice-stack">
              <div className="field">
                <span className="field-label" id="ticket-priority-label">
                  Priority
                </span>
                <div className="choice-group" role="radiogroup" aria-labelledby="ticket-priority-label">
                  {TICKET_PRIORITIES.map((value) => (
                    <label key={value} className="choice">
                      <input
                        type="radio"
                        name="ticket-priority"
                        value={value}
                        checked={priority === value}
                        onChange={() => setPriority(value)}
                      />
                      <span className="choice-title">{PRIORITY_LABELS[value]}</span>
                      <span className="choice-hint">{PRIORITY_HINTS[value]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <Field
                label="Description"
                htmlFor="ticket-description"
                error={errors.description}
              >
                <textarea
                  id="ticket-description"
                  className="textarea"
                  rows={5}
                  value={description}
                  placeholder={DESCRIPTION_PLACEHOLDERS[ticketType]}
                  aria-invalid={Boolean(errors.description)}
                  aria-describedby={errors.description ? "ticket-description-error" : undefined}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </Field>

              <Field
                label="Assign to"
                htmlFor="ticket-engineer"
                optional
                hint="Leave this as it is unless you know which S6 engineer should take it."
              >
                <select
                  id="ticket-engineer"
                  className="select"
                  value={assignedEngineer}
                  onChange={(event) => setAssignedEngineer(event.target.value)}
                >
                  <option value="">Let S6 decide</option>
                  {engineers.map((engineer) => (
                    <option key={engineer.id} value={engineer.name}>
                      {engineer.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>

          {submitError && (
            <div style={{ marginTop: 20 }}>
              <Banner tone="error" title="The ticket was not opened">
                {submitError}
              </Banner>
            </div>
          )}
        </div>

        <div className="form-actions">
          <Link to="/tickets" className="btn btn-ghost">
            Cancel
          </Link>
          <button type="submit" className="btn btn-primary" disabled={saving || !persona}>
            {saving ? "Opening…" : "Open ticket"}
          </button>
        </div>
      </form>
    </div>
  );
}
