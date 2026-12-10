import { useState } from "react";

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

type Page = "records" | "add";

function DevicesPage({
  records, onAddClick,} :
  {
    records: DummyDNSRecord[];
    onAddClick: () => void;
  })
  {
    return (
            <>
                <h1>Frontline DNS</h1>

                <h2>DNS Records</h2>

                <button onClick={onAddClick}>
                  Add Record
                </button>

                <table>
                    <thead>
                        <tr>
                            <th>Hostname</th>
                            <th>IP Address</th>
                        </tr>
                    </thead>

                    <tbody>
                        {records.map((record) => (
                            <tr key={record.ipv4Address}>
                                <td>{record.deviceName}</td>
                                <td>{record.ipv4Address}</td>
                                <td>{record.domainName}</td>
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
            onChange={(e) => setDeviceName(e.target.value)}
            />
          </div>

          <div>
            <label>Domain Name</label>
          <input type="text"
                  value={domainName}
                  onChange={(e) => setDomainName(e.target.value)}
                  />
          </div>
                    <div>
            <label>IPv4 Address</label>
          <input type="text"
                  value={ipv4Address}
                  onChange={(e) => setIpv4Address(e.target.value)}
                  />
          </div>
                    <div>
            <label>Network</label>
          <select
                  value={network}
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
                  onChange={(e) => setDeviceType(e.target.value)}
                  />
          </div>
          <div>
            <label>Assigned Engineers</label>
          <input type="text"
                  value={assignedEngineers}
                  onChange={(e) => setAssignedEngineers(e.target.value)}
                  />
          </div>
            <div>
            <label>Location</label>
          <input type="text"
                  value={location}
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
                />
            ) : (
                <AddDevicePage
                  onBack={() => setPage("records")}
                  onAddDevice={(record) => {
                    setRecords([...records, record]);
                  }}
                  />
            )}
     </main>
  );
}
export default App;