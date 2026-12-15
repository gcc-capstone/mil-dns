# Frontline DNS (mil-dns)

A DNS record and ticket manager: React frontend, Go backend, PostgreSQL database.

## Running with Docker

```bash
docker compose up --build -d   # start database, backend, DNS server and frontend
docker compose logs -f backend # follow backend logs
docker compose down            # stop (add -v to also wipe the database)
```

Then open http://localhost:5173. The UI reaches the API through the same port
(`/api` is proxied to the backend), so only 5173 has to be free in the browser.
The API is also published directly on http://localhost:8080, Postgres on
localhost:5432 and the DNS server on localhost:1053 (UDP and TCP). The schema
and sample data load automatically the first time the database volume is
created. Re-run with `--build` after code changes.

By default only this machine can reach the DNS server. To let other devices
on the network query it, start it bound to every interface:

```bash
DNS_BIND=0.0.0.0 docker compose up --build -d
dig @<this machine's IP> -p 1053 +short drone1.frontline.local   # from another device
```

It still listens on port 1053. Phones and laptops can only be pointed at a DNS
server on port 53, so using it as a device's DNS server also needs port 53
forwarded to 1053 on the host, which takes administrator rights.

## Running without Docker

1. **Database** — install PostgreSQL and load the schema as described in
   [database/README.md](database/README.md). Optionally load sample data:

   ```bash
   psql -h localhost -U fdns -d fdns -v ON_ERROR_STOP=1 --single-transaction -f database/seed.sql
   ```

2. **Backend** — serves the API on http://localhost:8080:

   ```bash
   cd backend
   go run ./cmd/server
   ```

   | Variable | Default |
   |---|---|
   | `PORT` | `8080` |
   | `DATABASE_URL` | `postgres://fdns:development@localhost:5432/fdns` |
   | `PING_INTERVAL` | `30s` (`0` turns pinging off) |

   The backend pings every device's IPv4 address (and its IPv6 address, if it
   has one and IPv4 got no answer) once per `PING_INTERVAL`. A device that
   answers none of 3 pings is marked `offline`. When it answers again it goes
   back to `online`, or to `online - active ticket` if it has an open ticket.
   Sending pings needs an ICMP socket: on Linux the process's group must be
   in `net.ipv4.ping_group_range`, or it needs root or `CAP_NET_RAW`.
   `docker-compose.yml` sets the sysctl. Without either, the backend logs
   that the monitor is off and leaves device statuses as they are.

3. **Frontend** — serves the UI on http://localhost:5173:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

   The dev server proxies `/api` to `http://localhost:8080`; set
   `API_PROXY_TARGET` if the backend is elsewhere.

4. **DNS server** — answers DNS queries on port 1053 (UDP and TCP):

   ```bash
   cd backend
   go run ./cmd/dns
   ```

   | Variable | Default |
   |---|---|
   | `DNS_PORT` | `1053` (the standard port, 53, needs root) |
   | `DATABASE_URL` | `postgres://fdns:development@localhost:5432/fdns` |

   It answers from an in-memory copy of the hostname records in the backend's
   database. The database notifies it of every change, so a hostname added
   through the UI or `POST /api/devices` resolves right away, and it keeps
   answering from the copy if the database goes down. It also reloads every
   record every 30 seconds in case a notification was missed. Unknown
   hostnames get `NXDOMAIN`. Query it with `dig`:

   ```bash
   dig @127.0.0.1 -p 1053 +short drone1.frontline.local   # 192.168.1.10 with the sample data
   ```

   Run its tests with `go test ./internal/dnsserver`.

   The notifications come from triggers at the end of `database/schema.sql`.
   A database created before they were added does not have them, so changes
   take up to 30 seconds to resolve there. Recreate it (`docker compose down
   -v`) or run those trigger statements against it.

## Using the UI

There is no sign-in yet. The switcher at the bottom of the sidebar picks which
user the app is viewed as, and the choice is remembered in the browser:

- A **Soldier** (a row of the `user` table) browses devices, opens tickets and
  follows their own tickets. Soldiers ask for a new device through a ticket.
- An **S6 engineer** (a row of the `network_engineer` table) adds devices
  directly, sees every ticket and resolves them.

The switcher only changes what the UI shows. The API does not check who is
calling it.

| Screen | Path | What it does |
|---|---|---|
| Devices | `/` | Search and filter devices; select one to see its record, connections and open tickets |
| Add device | `/devices/new` | Pair a hostname with an IPv4 address (S6) |
| Tickets | `/tickets`, `/tickets/new`, `/tickets/{id}` | Open, follow and resolve tickets |
| Topology | `/topology` | Map of devices, drawn from each device's upstream hostname |
| Import & export | `/import-export` | Move device records to and from Excel (`.xlsx`) |

The frontend code is in `frontend/src`: `screens/` has one component per
screen, `components/` the shared pieces, `index.css` the design system and
`api.ts` the API client. Check it with `npm run build` in `frontend/`.

## API

| Route | Description |
|---|---|
| `GET /api/devices` | List devices with their domain name and assigned user |
| `GET /api/devices/{id}` | Get one device |
| `POST /api/devices` | Create a device and its domain name |
| `GET /api/tickets` | List tickets, newest first |
| `GET /api/tickets/{id}` | Get one ticket |
| `POST /api/tickets` | Create a ticket |
| `PATCH /api/tickets/{id}/resolve` | Resolve a ticket with a resolution note |
| `GET /api/users` | List users |
| `GET /api/engineers` | List S6 network engineers |
