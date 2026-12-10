import type { DummyDNSRecord } from "../App";

type DashboardProps = {
  records: DummyDNSRecord[];
  onAddClick: () => void;
  onImportExportClick: () => void;
};

export function Dashboard({
  records,
  onAddClick,
  onImportExportClick,
}: DashboardProps) {
  return (
    <>
      <h1>Frontline DNS</h1>
      <h2>DNS Records</h2>

      <button onClick={onAddClick}>Add Record</button>
      <button onClick={onImportExportClick}>Import / Export</button>

      <table>
        <thead>
          <tr>
            <th>Device Name</th>
            <th>Domain Name</th>
            <th>IPv4 Address</th>
            <th>Network</th>
            <th>Device Type</th>
            <th>Assigned Engineers</th>
            <th>Location</th>
          </tr>
        </thead>

        <tbody>
          {records.map((record) => (
            <tr key={record.ipv4Address}>
              <td>{record.deviceName}</td>
              <td>{record.domainName}</td>
              <td>{record.ipv4Address}</td>
              <td>{record.network}</td>
              <td>{record.deviceType}</td>
              <td>{record.assignedEngineers}</td>
              <td>{record.location}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}