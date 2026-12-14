import { useEffect, useRef, useState, type FormEvent } from "react";
import { createDevice, DEVICE_TYPES, type DeviceType } from "../api";
import { useAppData } from "../AppData";
import { Banner } from "../components/Banner";
import { EmptyState } from "../components/EmptyState";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { PageHeader } from "../components/PageHeader";
import { DeviceTypeIcon } from "../components/Badges";
import { parseDeviceRequest } from "../deviceRequest";
import { DEVICE_TYPE_LABELS, isValidHostname, isValidIPv4 } from "../format";
import { Link, navigate, useLocation } from "../router";
import "../styles/add-device.css";

type Errors = Partial<Record<"name" | "hostname" | "ip" | "type", string>>;

export function AddDevice() {
  const { devices, tickets, users, persona } = useAppData();
  const { params } = useLocation();

  const ticketId = Number(params.get("ticket")) || null;
  const ticket = ticketId ? tickets.data.find((t) => t.id === ticketId) ?? null : null;

  const [name, setName] = useState("");
  const [hostname, setHostname] = useState("");
  const [ip, setIp] = useState("");
  const [type, setType] = useState<DeviceType | "">("");
  const [location, setLocation] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [upstream, setUpstream] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const prefilled = useRef(false);

  // A field's error goes away as soon as the field is edited.
  function clearError(field: keyof Errors) {
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  }

  // Fill the form from the ticket once, without overwriting anything typed.
  useEffect(() => {
    if (prefilled.current || !ticket) return;
    prefilled.current = true;
    const { device } = parseDeviceRequest(ticket.description);
    if (!device) return;
    setName((v) => v || device.device_name);
    setHostname((v) => v || device.domain_name);
    setIp((v) => v || device.ipaddr_v4);
    setType((v) => v || device.device_type);
    setLocation((v) => v || device.location);
  }, [ticket]);

  const backTo = ticketId ? `/tickets/${ticketId}` : "/";

  if (!persona) {
    return (
      <div className="page page-narrow">
        <PageHeader title="Add a device" back={{ to: backTo, label: ticketId ? "Ticket" : "Devices" }} />
      </div>
    );
  }

  if (persona.role === "Soldier") {
    return (
      <div className="page page-narrow">
        <PageHeader title="Add a device" back={{ to: "/", label: "Devices" }} />
        <div className="card">
          <EmptyState
            icon="devices"
            title="S6 engineers add devices"
            text="Ask S6 to add your device by sending a request. They will set it up and reply on your ticket."
            action={
              <Link to="/tickets/new?type=new_device" className="btn btn-primary">
                Request a device
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  function validate(): Errors {
    const found: Errors = {};
    const host = hostname.trim().toLowerCase();
    const addr = ip.trim();
    if (!name.trim()) found.name = "Enter a name people will recognize, such as Drone 1.";
    if (!host) found.hostname = "Enter a hostname, such as drone1.frontline.local.";
    else if (!isValidHostname(host))
      found.hostname = "Use letters, numbers, dots and hyphens only, such as drone1.frontline.local.";
    else {
      const taken = devices.data.find((d) => d.domain_name.toLowerCase() === host);
      if (taken) found.hostname = `${taken.device_name} already uses this hostname. Choose a different one.`;
    }
    if (!addr) found.ip = "Enter an IPv4 address, such as 192.168.1.10.";
    else if (!isValidIPv4(addr))
      found.ip = "Enter four numbers from 0 to 255 separated by dots, such as 192.168.1.10.";
    else {
      const taken = devices.data.find((d) => d.ipaddr_v4 === addr);
      if (taken) found.ip = `${taken.device_name} already uses this address. Choose a different one.`;
    }
    if (!type) found.type = "Choose what kind of device this is.";
    return found;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const created = await createDevice({
        device_name: name.trim(),
        domain_name: hostname.trim().toLowerCase(),
        ipaddr_v4: ip.trim(),
        device_type: type as DeviceType,
        location: location.trim() || undefined,
        upstream_domain: upstream || undefined,
        assigned_engineer: assignedTo || null,
      });
      await devices.reload();
      navigate(
        ticketId
          ? `/tickets/${ticketId}?registered=${encodeURIComponent(created.domain_name)}`
          : `/?device=${created.id}`
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong.";
      const lower = message.toLowerCase();
      if (lower.includes("domain name")) {
        setErrors({ hostname: "This hostname is already registered. Choose a different one." });
      } else if (lower.includes("ipv4")) {
        setErrors({ ip: "This address is already assigned. Choose a different one." });
      } else {
        setFormError(message);
      }
      setSaving(false);
    }
  }

  const sortedDevices = [...devices.data].sort((a, b) => a.device_name.localeCompare(b.device_name));
  const describe = (id: string, key: keyof Errors, hint?: boolean) =>
    errors[key] ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="page page-narrow">
      <PageHeader
        title="Add a device"
        subtitle="Pair a hostname with an IPv4 address so people can reach the device by name."
        back={{ to: backTo, label: ticketId ? `Ticket #${ticketId}` : "Devices" }}
      />

      {ticketId && ticket && (
        <Banner tone="info">
          Filled in from ticket #{ticket.id}: {ticket.title}. Check the details before adding.{" "}
          <Link to={`/tickets/${ticket.id}`}>View ticket</Link>
        </Banner>
      )}

      <form className="card" onSubmit={handleSubmit} noValidate>
        <div className="card-body">
          <section className="form-section">
            <h2 className="form-section-title">Device</h2>
            <p className="form-section-hint">What the device is and how people reach it.</p>
            <div className="form-grid">
              <Field label="Device name" htmlFor="device-name" error={errors.name}>
                <input
                  id="device-name"
                  className="input"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearError("name");
                  }}
                  placeholder="Drone 1"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={describe("device-name", "name")}
                />
              </Field>
              <Field
                label="Hostname"
                htmlFor="device-hostname"
                hint="The name people type to reach the device."
                error={errors.hostname}
              >
                <input
                  id="device-hostname"
                  className="input mono"
                  value={hostname}
                  onChange={(e) => {
                    setHostname(e.target.value);
                    clearError("hostname");
                  }}
                  placeholder="drone1.frontline.local"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={Boolean(errors.hostname)}
                  aria-describedby={describe("device-hostname", "hostname", true)}
                />
              </Field>
              <Field
                label="IPv4 address"
                htmlFor="device-ip"
                hint="Four numbers from 0 to 255 separated by dots."
                error={errors.ip}
              >
                <input
                  id="device-ip"
                  className="input mono"
                  value={ip}
                  onChange={(e) => {
                    setIp(e.target.value);
                    clearError("ip");
                  }}
                  placeholder="192.168.1.10"
                  inputMode="decimal"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={Boolean(errors.ip)}
                  aria-describedby={describe("device-ip", "ip", true)}
                />
              </Field>
              <Field label="Location" htmlFor="device-location" optional>
                <input
                  id="device-location"
                  className="input"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Field Base A"
                  autoComplete="off"
                />
              </Field>
              <Field label="Device type" htmlFor="device-type-laptop" error={errors.type} full>
                <div className="choice-group" role="radiogroup" aria-label="Device type">
                  {DEVICE_TYPES.map((value) => (
                    <label className="choice" key={value}>
                      <input
                        type="radio"
                        name="device-type"
                        id={`device-type-${value}`}
                        value={value}
                        checked={type === value}
                        onChange={() => {
                          setType(value);
                          clearError("type");
                        }}
                      />
                      <span className="choice-title add-device-choice">
                        <DeviceTypeIcon type={value} />
                        {DEVICE_TYPE_LABELS[value]}
                      </span>
                    </label>
                  ))}
                </div>
              </Field>
            </div>
          </section>

          <section className="form-section">
            <h2 className="form-section-title">Ownership and network</h2>
            <p className="form-section-hint">Both are optional and can be changed later.</p>
            <div className="form-grid">
              <Field label="Assigned to" htmlFor="device-assigned" optional>
                <select
                  id="device-assigned"
                  className="select"
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.name}>
                      {user.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Connects through"
                htmlFor="device-upstream"
                optional
                hint="Places the device on the topology map."
              >
                <select
                  id="device-upstream"
                  className="select"
                  value={upstream}
                  onChange={(e) => setUpstream(e.target.value)}
                  aria-describedby="device-upstream-hint"
                >
                  <option value="">Nothing (top of the network)</option>
                  {sortedDevices.map((device) => (
                    <option key={device.id} value={device.domain_name}>
                      {device.device_name} ({device.domain_name})
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </section>

          <section className="form-section add-device-summary" aria-live="polite">
            <h2 className="form-section-title">What will be created</h2>
            <p className="add-device-route">
              <span className={`mono${hostname.trim() ? "" : " add-device-empty"}`}>
                {hostname.trim() || "hostname"}
              </span>
              <Icon name="chevron-right" size={16} />
              <span className={`mono${ip.trim() ? "" : " add-device-empty"}`}>
                {ip.trim() || "IPv4 address"}
              </span>
            </p>
            <p className="form-section-hint">
              The hostname resolves on the DNS server as soon as the device is added.
            </p>
          </section>
        </div>

        {formError && (
          <div className="add-device-banner">
            <Banner tone="error" title="Could not add the device">
              {formError}
            </Banner>
          </div>
        )}

        <div className="form-actions">
          <Link to={backTo} className="btn btn-ghost">
            Cancel
          </Link>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Adding…" : "Add device"}
          </button>
        </div>
      </form>
    </div>
  );
}
