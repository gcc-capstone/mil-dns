import type { Page, UserRole } from "../App";
import fdnsLogo from "../assets/FrontlineDNSLogo.png";

type TopBarProps = {
  currentPage: Page;
  onNavigate: (page: Page) => void;
  role: UserRole;
  onRoleChange: (role: UserRole) => void;
};

export function TopBar({
  currentPage,
  onNavigate,
  role,
  onRoleChange,
}: TopBarProps) {
  const isDevicesActive =
    currentPage === "records" ||
    currentPage === "add" ||
    currentPage === "importExport";

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="topbar-brand"
          onClick={() => onNavigate("records")}
        >
          <img src={fdnsLogo} alt="FDNS Logo" className="topbar-logo" />
          <span className="topbar-title">Frontline DNS</span>
        </button>

        <nav className="topbar-nav">
          <button
            type="button"
            className={isDevicesActive ? "active" : ""}
            onClick={() => onNavigate("records")}
          >
            Devices
          </button>

          <button
            type="button"
            className={currentPage === "tickets" ? "active" : ""}
            onClick={() => onNavigate("tickets")}
          >
            Tickets
          </button>

          <button
          type="button"
          className={currentPage === "topology" ? "active" : ""}
          onClick={() => onNavigate("topology")}
          >
            Topology
            </button>
        </nav>
      </div>

      <div className="role-switcher">
        <span className="role-label">View as:</span>
        <button
          type="button"
          className={role === "Soldier" ? "active" : ""}
          onClick={() => onRoleChange("Soldier")}
        >
          Soldier
        </button>
        <button
          type="button"
          className={role === "S6" ? "active" : ""}
          onClick={() => onRoleChange("S6")}
        >
          S6
        </button>
      </div>
    </header>
  );
}