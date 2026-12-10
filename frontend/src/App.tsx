import { useState } from "react";
import { Dashboard } from "./screens/dashboard";
import { AddDevice } from "./screens/addDevice";
import { ImportExport } from "./screens/importExport";
import "./index.css";

export type DummyDNSRecord = {
  deviceName: string;
  domainName: string;
  ipv4Address: string;
  ipv6Address?: string;
  network: string;
  deviceType: string;
  assignedEngineers: string;
  location: string;
};

type Page = "records" | "add" | "importExport";

const INITIAL_RECORDS: DummyDNSRecord[] = [
  {
    deviceName: "drone1",
    domainName: "drone1.frontline.local",
    ipv4Address: "192.168.1.10",
    network: "Confidential",
    deviceType: "Mobile Device",
    assignedEngineers: "Tim",
    location: "Field A",
  },
  {
    deviceName: "James's Phone",
    domainName: "jphone.frontline.local",
    ipv4Address: "192.168.1.20",
    network: "Unclassified",
    deviceType: "Mobile Device",
    assignedEngineers: "Matt",
    location: "Field A",
  },
  {
    deviceName: "Cole's Laptop",
    domainName: "claptop.frontline.local",
    ipv4Address: "192.168.1.30",
    network: "Top Secret",
    deviceType: "Laptop",
    assignedEngineers: "Tim",
    location: "Field A",
  },
];

export function App() {
  const [page, setPage] = useState<Page>("records");
  const [records, setRecords] = useState<DummyDNSRecord[]>(INITIAL_RECORDS);

  function handleAddDevice(record: DummyDNSRecord) {
    setRecords((prev) => [...prev, record]);
  }

  return (
    <main className="app">
      {page === "records" && (
        <Dashboard
          records={records}
          onAddClick={() => setPage("add")}
          onImportExportClick={() => setPage("importExport")}
        />
      )}

      {page === "add" && (
        <AddDevice
          onBack={() => setPage("records")}
          onAddDevice={handleAddDevice}
        />
      )}

      {page === "importExport" && (
        <ImportExport onBack={() => setPage("records")} />
      )}
    </main>
  );
}

export default App;