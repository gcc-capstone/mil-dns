import { useEffect, useState } from "react";
import { getDevices, type DeviceRecord } from "./api";
import { TopBar } from "./screens/topBar";
import { Dashboard } from "./screens/dashboard";
import { AddDevice } from "./screens/addDevice";
import { ImportExport } from "./screens/importExport";
import { Tickets } from "./screens/tickets";
import { CreateTicket } from "./screens/createTicket";
import "./index.css";

export type Page = "records" | "add" | "importExport" | "tickets" | "createTicket";
export type UserRole = "Soldier" | "S6";

export function App() {
  const [page, setPage] = useState<Page>("records");
  const [records, setRecords] = useState<DeviceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);
  const [role, setRole] = useState<UserRole>("Soldier");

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

  function handleNavigate(nextPage: Page) {
    if ((page === "tickets" || page === "createTicket") && nextPage === "records") {
      // A new ticket can change its device's status
      reloadRecords();
    }
    setPage(nextPage);
  }

  return (
    <div className="app-shell">
      <TopBar
        currentPage={page}
        onNavigate={handleNavigate}
        role={role}
        onRoleChange={setRole}
      />

      <main className="app">
        {page === "records" && (
          <Dashboard
            records={records}
            loading={loading}
            error={error}
            onAddClick={() => handleNavigate("add")}
            onImportExportClick={() => handleNavigate("importExport")}
            //onTicketsClick={() => handleNavigate("tickets")}
            onCreateTicketClick={() => handleNavigate("createTicket")}
          />
        )}

        {page === "add" && (
          <AddDevice
            onBack={() => handleNavigate("records")}
            onDeviceAdded={reloadRecords}
          />
        )}

        {page === "importExport" && (
          <ImportExport onBack={() => handleNavigate("records")} />
        )}

        {page === "tickets" && (
          <Tickets
            role={role}
            currentUserId={null} // Replace with logged-in user's ID when auth is wired
            onCreateTicketClick={() => handleNavigate("createTicket")}
          />
        )}

        {page === "createTicket" && <CreateTicket />}
      </main>
    </div>
  );
}

export default App;