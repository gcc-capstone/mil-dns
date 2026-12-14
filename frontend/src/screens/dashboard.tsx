import type { DeviceRecord } from "../api";

type DashboardProps = {
  records: DeviceRecord[];
  loading: boolean;
  error: string;
  onAddClick: () => void;
  onImportExportClick: () => void;
  //onTicketsClick?: () => void;
  onCreateTicketClick: () => void;
};

export function Dashboard({
  records,
  loading,
  error,
  onAddClick,
  onImportExportClick,
  onCreateTicketClick,
}: DashboardProps) {
  return (
    <>
      <h1>Frontline DNS</h1>
      <h2>DNS Records</h2>

      <button onClick={onAddClick}>Add Record</button>
      <button onClick={onImportExportClick}>Import / Export</button>
      <button onClick={onCreateTicketClick}>Create Ticket</button>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <table>
        <thead>
          <tr>
            <th>Device Name</th>
            <th>Domain Name</th>
            <th>IPv4 Address</th>
            <th>Device Type</th>
            <th>Assigned Engineers</th>
            <th>Location</th>
          </tr>
        </thead>

        <tbody>
          {records.map((record) => (
            <tr key={record.id}>
              <td>{record.device_name}</td>
              <td>{record.domain_name}</td>
              <td>{record.ipaddr_v4}</td>
              <td>{record.device_type}</td>
              <td>{record.assigned_engineers?.join(", ")}</td>
              <td>{record.location}</td>
            </tr>
          ))}
          {records.length === 0 && !error && (
            <tr>
              <td colSpan={6}>
                {loading ? "Loading records..." : "No records yet."}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}