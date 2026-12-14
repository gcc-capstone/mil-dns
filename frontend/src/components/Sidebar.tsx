import { isResolved } from "../api";
import { useAppData, type Persona } from "../AppData";
import logo from "../assets/FrontlineDNSLogo.png";
import { initials } from "../format";
import { Link, useLocation } from "../router";
import { Icon, type IconName } from "./Icon";

type NavItem = {
  to: string;
  label: string;
  icon: IconName;
  /** Path prefixes that keep this item highlighted. */
  matches: (pathname: string) => boolean;
};

const NAV_ITEMS: NavItem[] = [
  {
    to: "/",
    label: "Devices",
    icon: "devices",
    matches: (pathname) => pathname === "/" || pathname.startsWith("/devices"),
  },
  {
    to: "/tickets",
    label: "Tickets",
    icon: "ticket",
    matches: (pathname) => pathname.startsWith("/tickets"),
  },
  {
    to: "/topology",
    label: "Topology",
    icon: "topology",
    matches: (pathname) => pathname.startsWith("/topology"),
  },
  {
    to: "/import-export",
    label: "Import & export",
    icon: "transfer",
    matches: (pathname) => pathname.startsWith("/import-export"),
  },
];

function personaKey(persona: Persona): string {
  return `${persona.role}:${persona.id}`;
}

export function Sidebar() {
  const { pathname } = useLocation();
  const { tickets, users, engineers, persona, setPersona, peopleError } = useAppData();

  // A Soldier follows their own tickets; an S6 works the whole queue.
  const openTicketCount = tickets.data.filter(
    (ticket) =>
      !isResolved(ticket) && (persona?.role === "S6" || ticket.user_id === persona?.id)
  ).length;

  function handlePersonaChange(key: string) {
    const [role, id] = key.split(":");
    const pool = role === "S6" ? engineers : users;
    const person = pool.find((candidate) => String(candidate.id) === id);
    if (!person) return;
    setPersona({
      role: role === "S6" ? "S6" : "Soldier",
      id: person.id,
      name: person.name,
      grade: person.grade,
    });
  }

  return (
    <aside className="sidebar">
      <Link to="/" className="sidebar-brand" aria-label="Frontline DNS, go to devices">
        <img src={logo} alt="" className="sidebar-logo" />
      </Link>

      <nav aria-label="Main">
        <div className="nav-heading">Network</div>
        <ul className="nav-list">
          {NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <Link
                to={item.to}
                className="nav-link"
                aria-current={item.matches(pathname) ? "page" : undefined}
              >
                <Icon name={item.icon} />
                {item.label}
                {item.to === "/tickets" && openTicketCount > 0 && (
                  <span className="nav-count" title={`${openTicketCount} open`}>
                    {openTicketCount}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="sidebar-footer">
        {persona ? (
          <div className="persona">
            <span className="persona-avatar" aria-hidden="true">
              {initials(persona.name)}
            </span>
            <div className="grow">
              <div className="persona-name">{persona.name}</div>
              <div className="persona-role">
                {persona.role === "S6" ? "S6 engineer" : `Soldier · ${persona.grade}`}
              </div>
            </div>
          </div>
        ) : (
          <div className="persona-role">{peopleError || "Loading users…"}</div>
        )}

        {persona && (
          <>
            <label className="sr-only" htmlFor="persona-select">
              View as
            </label>
            <select
              id="persona-select"
              className="select select-sm"
              value={personaKey(persona)}
              onChange={(event) => handlePersonaChange(event.target.value)}
            >
              <optgroup label="Soldiers">
                {users.map((user) => (
                  <option key={user.id} value={`Soldier:${user.id}`}>
                    {user.name} ({user.grade})
                  </option>
                ))}
              </optgroup>
              <optgroup label="S6 engineers">
                {engineers.map((engineer) => (
                  <option key={engineer.id} value={`S6:${engineer.id}`}>
                    {engineer.name}
                  </option>
                ))}
              </optgroup>
            </select>
            <p className="sidebar-note">Sign-in is not set up yet. Switch users here to try each role.</p>
          </>
        )}
      </div>
    </aside>
  );
}
