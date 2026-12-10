import { useState } from "react";
import type { DummyDNSRecord } from "../App";

type AddDeviceProps = {
  onBack: () => void;
  onAddDevice: (record: DummyDNSRecord) => void;
};

export function AddDevice({ onBack, onAddDevice }: AddDeviceProps) {
  const [deviceName, setDeviceName] = useState("");
  const [domainName, setDomainName] = useState("");
  const [ipv4Address, setIpv4Address] = useState("");
  const [network, setNetwork] = useState("Unclassified");
  const [deviceType, setDeviceType] = useState("");
  const [assignedEngineers, setAssignedEngineers] = useState("");
  const [location, setLocation] = useState("");

  function handleSubmission(e: React.SubmitEvent) {
    e.preventDefault();

    onAddDevice({
      deviceName,
      domainName,
      ipv4Address,
      network,
      deviceType,
      assignedEngineers,
      location,
    });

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
          <label>Network</label>
          <select
            value={network}
            required
            onChange={(e) => setNetwork(e.target.value)}
          >
            <option>Unclassified</option>
            <option>Confidential</option>
            <option>Secret</option>
            <option>Top Secret</option>
          </select>
        </div>

        <div>
          <label>Device Type</label>
          <input
            type="text"
            value={deviceType}
            required
            placeholder="e.g. Mobile Device"
            onChange={(e) => setDeviceType(e.target.value)}
          />
        </div>

        <div>
          <label>Assigned Engineers</label>
          <input
            type="text"
            value={assignedEngineers}
            required
            placeholder="e.g. Tim, Matt"
            onChange={(e) => setAssignedEngineers(e.target.value)}
          />
        </div>

        <div>
          <label>Location</label>
          <input
            type="text"
            value={location}
            required
            placeholder="e.g. Field Base A"
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>

        <button type="submit">Add Record</button>
        <button type="button" onClick={onBack}>
          Back
        </button>
      </form>
    </>
  );
}