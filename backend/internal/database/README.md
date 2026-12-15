# internal/database

PostgreSQL persistence layer for the F-DNS Go web backend. This package isolates all SQL queries, connection pooling, and database error translation behind a `Database` interface so the HTTP layer (`internal/api`) stays decoupled from PostgreSQL driver details.

## Installation & Prerequisites

### 1. Install the Go PostgreSQL Driver
From the root of the Go module (`backend/`), install `pgx/v5`:

```bash
go get [github.com/jackc/pgx/v5](https://github.com/jackc/pgx/v5)
go mod tidy
```

### 2. PostgreSQL Setup
Cole you can fill this in if you want

## Package Structure

| File | Responsibility |
| :--- | :--- |
| `database.go` | Defines the `Database` interface contract consumed by `internal/api` and domain sentinel errors (`ErrNotFound`, `ErrDuplicateDomain`, `ErrDuplicateIP`, `ErrInvalidRef`). |
| `postgres.go` | Implements `Database` using `pgxpool.Pool`, manages database startup pings (`Connect`), wraps multi-table writes in transactions, and maps PostgreSQL error codes. Also implements `DNSRecords` and `ListenForDNSRecordChanges`, which the DNS server (`cmd/dns`) uses to load its in-memory copy of the hostname records and to hear when they change. And `PingTargets` and `SetReachable`, which the reachability monitor (`internal/monitor`) uses to list device addresses and record whether each answered. |

## Architecture & Conventions

- **Context Propagation:** Every `Database` method accepts `context.Context` (passed from `r.Context()` in HTTP handlers) so canceled client requests automatically abort in-flight queries.
- **Atomic Transactions:** Multi-table mutations—such as creating a device alongside its `domain_name` record (`CreateDevice`) or logging a ticket while updating device status (`CreateTicket`)—run inside explicit `pgx` transactions (`Begin` / `defer Rollback` / `Commit`).
- **Sentinel Error Mapping:** `mapPgError` translates raw PostgreSQL `SQLSTATE` codes (`23505` unique violation, `23503` foreign key violation) into package-level sentinel errors so HTTP handlers can return proper `409 Conflict` or `400 Bad Request` responses without inspecting driver errors.
- **Dev Foreign-Key Note:** Because `ticket.user_id` is a `NOT NULL` foreign key referencing `user(id)`, ensure at least one user row (e.g., `id = 1`) exists in PostgreSQL before testing `POST /api/tickets`.