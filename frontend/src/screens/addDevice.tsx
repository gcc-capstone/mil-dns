import { useState } from "react";
import { DEVICE_TYPES, createDevice, type DeviceType } from "../api";

type AddDeviceProps = {
  onBack: () => void;
  onDeviceAdded: () => void;
};

export function AddDevice({ onBack, onDeviceAdded }: AddDeviceProps) {
  const [deviceName, setDeviceName] = useState("");
  const [domainName, setDomainName] = useState("");
  const [ipv4Address, setIpv4Address] = useState("");
  const [deviceType, setDeviceType] = useState<DeviceType>(DEVICE_TYPES[0]);
  const [assignedEngineers, setAssignedEngineers] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmission(e: React.SubmitEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await createDevice({
        device_name: deviceName.trim(),
        domain_name: domainName.trim(),
        ipaddr_v4: ipv4Address.trim(),
        device_type: deviceType,
        location: location.trim() || undefined,
        assigned_engineers: assignedEngineers
          .split(",")
          .map((name) => name.trim())
          .filter(Boolean),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add record");
      setSubmitting(false);
      return;
    }

    onDeviceAdded();
    onBack();
  }

  return (
    <>
      <h1>Add Record</h1>

      <form onSubmit={handleSubmission}>
        <div>
          <label>Device Name</label>
          <input
            type="text"
            value={deviceName}
            required
            placeholder="e.g. Drone 1"
            onChange={(e) => setDeviceName(e.target.value)}
          />
        </div>

        <div>
          <label>Domain Name</label>
          <input
            type="text"
            value={domainName}
            required
            placeholder="e.g. drone1.frontline.local"
            onChange={(e) => setDomainName(e.target.value)}
          />
        </div>

        <div>
          <label>IPv4 Address</label>
          <input
            type="text"
            value={ipv4Address}
            required
            placeholder="e.g. 192.168.1.10"
            pattern="^(\d{1,3}\.){3}\d{1,3}$"
            onChange={(e) => setIpv4Address(e.target.value)}
          />
        </div>

        <div>
          <label>Device Type</label>
          <select
            value={deviceType}
            required
            onChange={(e) => setDeviceType(e.target.value as DeviceType)}
          >
            {DEVICE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label>Assigned Engineers</label>
          <input
            type="text"
            value={assignedEngineers}
            placeholder="Existing user names, e.g. Tim, Matt"
            onChange={(e) => setAssignedEngineers(e.target.value)}
          />
        </div>

        <div>
          <label>Location</label>
          <input
            type="text"
            value={location}
            placeholder="e.g. Field Base A"
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" disabled={submitting}>
          {submitting ? "Adding..." : "Add Record"}
        </button>
        <button type="button" onClick={onBack}>
          Back
        </button>
      </form>
    </>
  );
}