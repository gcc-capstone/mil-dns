// Shared server data and the simulated user. Devices and tickets are loaded
// here because most screens need both: the device list shows ticket state,
// tickets show device names, and the sidebar counts open tickets. Devices are
// also refetched every 30 seconds to show status changes from the backend's
// ping monitor.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  getDevices,
  getEngineers,
  getTickets,
  getUsers,
  type DeviceRecord,
  type Person,
  type Ticket,
} from "./api";

export type UserRole = "Soldier" | "S6";

/**
 * Who the app is being viewed as. There is no authentication yet, so this is
 * picked freely in the sidebar. A Soldier is a row of the user table; an S6 is
 * a row of the network_engineer table.
 */
export type Persona = {
  role: UserRole;
  id: number;
  name: string;
  grade: string;
};

type Resource<T> = {
  data: T;
  /** True until the first load finishes. Later reloads keep showing the old data. */
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
};

function useResource<T>(fetcher: () => Promise<T>, empty: T, failure: string): Resource<T> {
  const [data, setData] = useState<T>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setData(await fetcher());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : failure);
    } finally {
      setLoading(false);
    }
  }, [fetcher, failure]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, error, reload };
}

type AppData = {
  devices: Resource<DeviceRecord[]>;
  tickets: Resource<Ticket[]>;
  /** Regular users (Soldiers). */
  users: Person[];
  /** S6 network engineers. */
  engineers: Person[];
  peopleError: string;
  /** Null only while users are loading or when the database has no people. */
  persona: Persona | null;
  setPersona: (persona: Persona) => void;
};

const AppDataContext = createContext<AppData | null>(null);

const PERSONA_STORAGE_KEY = "fdns.persona";
/** How often the device list is refetched to pick up status changes. */
const DEVICE_REFRESH_MS = 30_000;
const NO_DEVICES: DeviceRecord[] = [];
const NO_TICKETS: Ticket[] = [];
const NO_PEOPLE: Person[] = [];

function toPersona(role: UserRole, person: Person): Persona {
  return { role, id: person.id, name: person.name, grade: person.grade };
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const devices = useResource(getDevices, NO_DEVICES, "Failed to load devices");
  const tickets = useResource(getTickets, NO_TICKETS, "Failed to load tickets");
  const users = useResource(getUsers, NO_PEOPLE, "Failed to load users");
  const engineers = useResource(getEngineers, NO_PEOPLE, "Failed to load engineers");

  // The backend pings devices in the background and updates their status, so
  // refresh the list while the page is open to show those changes.
  const reloadDevices = devices.reload;
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void reloadDevices();
    }, DEVICE_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reloadDevices]);

  // The stored choice is "<role>:<id>", e.g. "S6:2".
  const [personaKey, setPersonaKey] = useState<string>(
    () => window.localStorage.getItem(PERSONA_STORAGE_KEY) ?? ""
  );

  const persona = useMemo<Persona | null>(() => {
    const [role, id] = personaKey.split(":");
    const pool = role === "S6" ? engineers.data : users.data;
    const match = pool.find((person) => String(person.id) === id);
    if (match) return toPersona(role === "S6" ? "S6" : "Soldier", match);

    // Nothing stored, or the stored person no longer exists: default to the
    // first user, which is also who the backend assumes when user_id is missing.
    if (users.data.length > 0) return toPersona("Soldier", users.data[0]);
    if (engineers.data.length > 0) return toPersona("S6", engineers.data[0]);
    return null;
  }, [personaKey, users.data, engineers.data]);

  const setPersona = useCallback((next: Persona) => {
    const key = `${next.role}:${next.id}`;
    window.localStorage.setItem(PERSONA_STORAGE_KEY, key);
    setPersonaKey(key);
  }, []);

  const value: AppData = {
    devices,
    tickets,
    users: users.data,
    engineers: engineers.data,
    peopleError: users.error || engineers.error,
    persona,
    setPersona,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppData {
  const value = useContext(AppDataContext);
  if (!value) throw new Error("useAppData must be used inside AppDataProvider");
  return value;
}
