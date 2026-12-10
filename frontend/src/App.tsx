import { useState } from "react";
import "./index.css";

type DummyDNSRecord = {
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

function DevicesPage({
  records, onAddClick, onImportExportClick,
} :
  {
    records: DummyDNSRecord[];
    onAddClick: () => void;
    onImportExportClick: () => void;
  })
  {
    return (
            <>
                <h1>Frontline DNS</h1>

                <h2>DNS Records</h2>

                <button onClick={onAddClick}>
                  Add Record
                </button>
                <button onClick={onImportExportClick}>
                  Import / Export
                </button>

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

function AddDevicePage({
  onBack,
  onAddDevice,
} : {
  onBack: () => void;
  onAddDevice: (record: DummyDNSRecord) => void;
}) {

const [deviceName, setDeviceName] = useState("");
const [domainName, setDomainName] = useState("");
const [ipv4Address, setIpv4Address] = useState("");
const [network, setNetwork] = useState("");
const [deviceType, setDeviceType] = useState("");
const [assignedEngineers, setAssignedEngineers] = useState("");
const [location, setLocation] = useState("");

  function handleSubmission(e: React.SubmitEvent){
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

        <form onSubmit={(handleSubmission)}>
          <div>
            <label>Device Name</label>
            <input type="text"
            value={deviceName}
            required
            placeholder="e.g. Drone 1"
            onChange={(e) => setDeviceName(e.target.value)}
            />
          </div>

          <div>
            <label>Domain Name</label>
          <input type="text"
                  value={domainName}
                  required
                  placeholder="e.g. drone1.frontline.local"
                  onChange={(e) => setDomainName(e.target.value)}
                  />
          </div>
                    <div>
            <label>IPv4 Address</label>
          <input type="text"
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
          <input type="text"
                  value={deviceType}
                  required
                  placeholder="e.g. Mobile Device"
                  onChange={(e) => setDeviceType(e.target.value)}
                  />
          </div>
          <div>
            <label>Assigned Engineers</label>
          <input type="text"
                  value={assignedEngineers}
                  required
                  placeholder="e.g. Tim, Matt"
                  onChange={(e) => setAssignedEngineers(e.target.value)}
                  />
          </div>
            <div>
            <label>Location</label>
          <input type="text"
                  value={location}
                  required
                  placeholder="e.g. Field Base A"
                  onChange={(e) => setLocation(e.target.value)}
                  />
          </div>

          <button type="submit">
            Add Record
          </button>
        

        <button
            type="button"
            onClick={onBack}>
          Back
          </button>
          </form>
      </>

  )
}

function ImportExportPage({
  onBack,
} : {
  onBack: () => void;
}) {
  return (
    <>
      <h1>Import / Export Records</h1>

      <h2> Import from Excel</h2>

      <input
        type="file"
        accept=".xlsx"
    />
    <h2>Export to Excel</h2>

    <button>
      Export Records
    </button>

    <br />

    <button
      type="button"
      onClick={onBack}
      >
        Back
      </button>
    </>
  );
}


export function App() {
  const [page, setPage] = useState<Page>("records");

  const [records, setRecords] = useState<DummyDNSRecord[]>([
    {deviceName: "drone1",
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
]);

  return (
    <main className="app">
            {page === "records" ? (
                <DevicesPage
                    records={records}
                    onAddClick={() => setPage("add")}
                    onImportExportClick={() => setPage("importExport")}
                />
            ) : page === "add" ? (
                <AddDevicePage
                  onBack={() => setPage("records")}
                  onAddDevice={(record) => {
                    setRecords([...records, record]);
                  }}
                  />
            ) : (
                <ImportExportPage
                onBack={() => setPage("records")}
                />
              )}
     </main>
    );
}
export default App;