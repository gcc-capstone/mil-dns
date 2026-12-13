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

   It reads the same database as the backend on every query, so a hostname
   added through the UI or `POST /api/devices` resolves immediately. Unknown
   hostnames get `NXDOMAIN`. Query it with `dig`:

   ```bash
   dig @127.0.0.1 -p 1053 +short drone1.frontline.local   # 192.168.1.10 with the sample data
   ```

   Run its tests with `go test ./internal/dnsserver`.

## API

| Route | Description |
|---|---|
| `GET /api/devices` | List devices with their domain name and assigned engineers |
| `GET /api/devices/{id}` | Get one device |
| `POST /api/devices` | Create a device and its domain name |
| `GET /api/tickets` | List tickets, newest first |
| `GET /api/tickets/{id}` | Get one ticket |
| `POST /api/tickets` | Create a ticket |
