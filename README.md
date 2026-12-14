# Frontline DNS (mil-dns)

A DNS record and ticket manager: React frontend, Go backend, PostgreSQL database.

Existing databases with separate user and engineer tables need the [one-time user migration](database/README.md#upgrading-from-separate-user-and-engineer-tables) before starting the updated API.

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

## API

| Route | Description |
|---|---|
| `GET /api/devices` | List devices with their domain name and assigned engineers |
| `GET /api/devices/{id}` | Get one device |
| `POST /api/devices` | Create a device and its domain name |
| `GET /api/tickets` | List tickets, newest first |
| `GET /api/tickets/{id}` | Get one ticket |
| `POST /api/tickets` | Create a ticket |
