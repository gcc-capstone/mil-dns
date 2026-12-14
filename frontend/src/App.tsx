import { AppDataProvider } from "./AppData";
import { EmptyState } from "./components/EmptyState";
import { Sidebar } from "./components/Sidebar";
import { Link, useLocation } from "./router";
import { AddDevice } from "./screens/AddDevice";
import { CreateTicket } from "./screens/CreateTicket";
import { Devices } from "./screens/Devices";
import { ImportExport } from "./screens/ImportExport";
import { TicketDetail } from "./screens/TicketDetail";
import { Tickets } from "./screens/Tickets";
import { Topology } from "./screens/Topology";

// Routes:
//   /                 device list (?device=<id> opens one device)
//   /devices/new      add a device (S6)
//   /tickets          ticket list
//   /tickets/new      open a ticket (?type=new_device, ?device=<id>)
//   /tickets/<id>     one ticket, where an S6 resolves it
//   /topology         network map (?device=<id> highlights one device)
//   /import-export    spreadsheet import and export
function Screen() {
  const { pathname } = useLocation();

  if (pathname === "/") return <Devices />;
  if (pathname === "/devices/new") return <AddDevice />;
  if (pathname === "/tickets") return <Tickets />;
  if (pathname === "/tickets/new") return <CreateTicket />;
  if (pathname === "/topology") return <Topology />;
  if (pathname === "/import-export") return <ImportExport />;

  const ticketId = pathname.match(/^\/tickets\/(\d+)$/)?.[1];
  // Keyed so the form resets when moving from one ticket to another.
  if (ticketId) return <TicketDetail key={ticketId} ticketId={Number(ticketId)} />;

  return (
    <div className="page">
      <EmptyState
        icon="search"
        title="Page not found"
        text="This address does not match any screen."
        action={
          <Link to="/" className="btn">
            Go to devices
          </Link>
        }
      />
    </div>
  );
}

export function App() {
  return (
    <AppDataProvider>
      <div className="app-shell">
        <Sidebar />
        <main className="main">
          <Screen />
        </main>
      </div>
    </AppDataProvider>
  );
}

export default App;
