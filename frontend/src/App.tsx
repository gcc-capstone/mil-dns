import { useEffect, useState } from "react";
import { getDevices, type DeviceRecord } from "./api";
import { TopBar } from "./screens/topBar";
import { Dashboard } from "./screens/dashboard";
import { AddDevice } from "./screens/addDevice";
import { ImportExport } from "./screens/importExport";
import { Tickets, type TicketRecord } from "./screens/tickets";
import { CreateTicket } from "./screens/createTicket";
import { ResolveTicket } from "./screens/resolveTicket";
import Topology from "./screens/topology";
import "./index.css";

export type Page =
  | "records"
  | "add"
  | "importExport"
  | "tickets"
  | "createTicket"
  | "resolveTicket"
  | "topology";
export type UserRole = "Soldier" | "S6";

export function App() {
  const [page, setPage] = useState<Page>("records");
  const [records, setRecords] = useState<DeviceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);
  const [role, setRole] = useState<UserRole>("Soldier");
  const [selectedTicket, setSelectedTicket] = useState<TicketRecord | null>(null);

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
    if (
      (page === "tickets" || page === "createTicket" || page === "resolveTicket") &&
      nextPage === "records"
    ) {
      // Creating or resolving a ticket can change its device's status
      reloadRecords();
    }
    setPage(nextPage);
  }

  function handleRoleChange(nextRole: UserRole) {
    setRole(nextRole);
    if (nextRole !== "S6" && page === "resolveTicket") {
      setSelectedTicket(null);
      setPage("tickets");
    }
  }

  function handleSelectTicket(ticket: TicketRecord) {
    if (role !== "S6") return;
    setSelectedTicket(ticket);
    setPage("resolveTicket");
  }

  return (
    <div className="app-shell">
      <TopBar
        currentPage={page}
        onNavigate={handleNavigate}
        role={role}
        onRoleChange={handleRoleChange}
      />

      <main className="app">
        {page === "records" && (
          <Dashboard
            records={records}
            loading={loading}
            error={error}
            onAddClick={() => handleNavigate("add")}
            onImportExportClick={() => handleNavigate("importExport")}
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
            currentUserId={1} // Replace with logged-in user's ID when auth is wired
            onCreateTicketClick={() => handleNavigate("createTicket")}
            onSelectTicket={handleSelectTicket}
          />
        )}

        {page === "createTicket" && (
          <CreateTicket
            currentUserId={1} // Replace with logged-in user's ID when auth is wired
            onTicketCreated={() => handleNavigate("tickets")}
          />
        )}

        {page === "resolveTicket" && (
          <ResolveTicket
            ticket={selectedTicket}
            role={role}
            onBack={() => handleNavigate("tickets")}
            onResolved={() => {
              setSelectedTicket(null);
              handleNavigate("tickets");
            }}
          />
        )}

        
        {page === "topology" && (
          <Topology />
          
        )}
      </main>
    </div>
  );
}

export default App;