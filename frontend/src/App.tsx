import { useEffect, useState } from "react";
import { getDevices, type DeviceRecord } from "./api";
import { Dashboard } from "./screens/dashboard";
import { AddDevice } from "./screens/addDevice";
import { ImportExport } from "./screens/importExport";
import { Tickets } from "./screens/tickets";
import "./index.css";

type Page = "records" | "add" | "importExport" | "tickets";

export function App() {
  const [page, setPage] = useState<Page>("records");
  const [records, setRecords] = useState<DeviceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    getDevices()
      .then((devices) => {
        if (cancelled) return;
        setRecords(devices);
        setError("");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load records");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  function reloadRecords() {
    setReloadCount((count) => count + 1);
  }

  return (
    <main className="app">
      {page === "records" && (
        <Dashboard
          records={records}
          loading={loading}
          error={error}
          onAddClick={() => setPage("add")}
          onImportExportClick={() => setPage("importExport")}
          onTicketsClick={() => setPage("tickets")}
        />
      )}

      {page === "add" && (
        <AddDevice
          onBack={() => setPage("records")}
          onDeviceAdded={reloadRecords}
        />
      )}

      {page === "importExport" && (
        <ImportExport onBack={() => setPage("records")} />
      )}

      {page === "tickets" && (
        <>
          <Tickets />
          <button
            type="button"
            onClick={() => {
              // A new ticket can change its device's status
              reloadRecords();
              setPage("records");
            }}
          >
            Back
          </button>
        </>
      )}
    </main>
  );
}

export default App;
