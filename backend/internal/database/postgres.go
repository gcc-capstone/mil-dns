package database

import (
	"context"
	"errors"
	"fmt"
	"net/netip"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"fdns-backend/internal/models"
)

// PostgresStore implements the Database interface backed by a PostgreSQL connection pool.
type PostgresStore struct {
	pool *pgxpool.Pool
}

// Connect initializes a PostgreSQL connection pool and verifies connectivity with a ping.
func Connect(ctx context.Context, connString string) (*pgxpool.Pool, error) {
	pool, err := pgxpool.New(ctx, connString)
	if err != nil {
		return nil, fmt.Errorf("initialize PostgreSQL pool: %w", err)
	}

	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping PostgreSQL: %w", err)
	}

	return pool, nil
}

// NewPostgresStore wraps an active pgxpool.Pool in a PostgresStore.
func NewPostgresStore(pool *pgxpool.Pool) *PostgresStore {
	return &PostgresStore{pool: pool}
}

// ---------- Device Methods ----------

const selectDevice = `
	SELECT d.id, COALESCE(d.device_name, ''), host(d.ipaddr_v4), host(d.ipaddr_v6),
	       COALESCE(d.status::text, ''), COALESCE(d.device_type::text, ''), d.location,
	       COALESCE(dn.hostname, ''), dn.upstream_domain,
	       ARRAY(
	           SELECT u.name
	           FROM device_user_assignment AS a
	           JOIN "user" AS u ON u.id = a.user_assigned
	           WHERE a.device_assigned = d.id AND u.name IS NOT NULL
	           ORDER BY u.id
	       )
	FROM device AS d
	LEFT JOIN domain_name AS dn ON dn.device_id = d.id`

// GetDevices returns device records ordered by device ID.
func (s *PostgresStore) GetDevices(ctx context.Context) ([]models.DeviceRecord, error) {
	rows, err := s.pool.Query(ctx, selectDevice+` ORDER BY d.id`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.DeviceRecord, error) {
		return scanDevice(row)
	})
}

// GetDeviceByID returns ErrNotFound when no device has the given ID.
func (s *PostgresStore) GetDeviceByID(ctx context.Context, id int) (models.DeviceRecord, error) {
	device, err := scanDevice(s.pool.QueryRow(ctx, selectDevice+` WHERE d.id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return models.DeviceRecord{}, ErrNotFound
	}
	return device, err
}

func scanDevice(row pgx.Row) (models.DeviceRecord, error) {
	var device models.DeviceRecord
	err := row.Scan(
		&device.ID, &device.DeviceName, &device.IPv4, &device.IPv6,
		&device.Status, &device.DeviceType, &device.Location,
		&device.DomainName, &device.UpstreamDomain, &device.AssignedEngineers,
	)
	return device, err
}

// CreateDevice atomically inserts a new device and its paired domain_name record inside a transaction.
func (s *PostgresStore) CreateDevice(ctx context.Context, req models.CreateDeviceRequest) (models.DeviceRecord, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return models.DeviceRecord{}, err
	}
	defer tx.Rollback(ctx)

	// The schema has no unique constraint on ipaddr_v4, so check explicitly.
	var ipTaken bool
	err = tx.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM device WHERE ipaddr_v4 = $1::inet)`, req.IPv4,
	).Scan(&ipTaken)
	if err != nil {
		return models.DeviceRecord{}, err
	}
	if ipTaken {
		return models.DeviceRecord{}, ErrDuplicateIP
	}

	var deviceType *string
	if req.DeviceType != nil {
		t := string(*req.DeviceType)
		deviceType = &t
	}

	var id int
	err = tx.QueryRow(ctx, `
		INSERT INTO device (device_name, ipaddr_v4, ipaddr_v6, status, device_type, location)
		VALUES ($1, $2::inet, $3::inet, $4::status, $5::device_type, $6)
		RETURNING id`,
		req.DeviceName, req.IPv4, req.IPv6, string(models.StatusOnline), deviceType, req.Location,
	).Scan(&id)
	if err != nil {
		return models.DeviceRecord{}, mapPgError(err)
	}

	_, err = tx.Exec(ctx,
		`INSERT INTO domain_name (device_id, hostname, upstream_domain) VALUES ($1, $2, $3)`,
		id, req.DomainName, req.UpstreamDomain,
	)
	if err != nil {
		return models.DeviceRecord{}, mapPgError(err)
	}

	if err := assignEngineers(ctx, tx, id, req.AssignedEngineers); err != nil {
		return models.DeviceRecord{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return models.DeviceRecord{}, mapPgError(err)
	}
	return s.GetDeviceByID(ctx, id)
}

// assignEngineers links a device to existing users by name. Any name without a
// matching user row fails the whole request with ErrInvalidRef.
func assignEngineers(ctx context.Context, tx pgx.Tx, deviceID int, names []string) error {
	cleaned := make([]string, 0, len(names))
	for _, name := range names {
		if name = strings.TrimSpace(name); name != "" {
			cleaned = append(cleaned, name)
		}
	}
	if len(cleaned) == 0 {
		return nil
	}

	rows, err := tx.Query(ctx, `
		SELECT n FROM unnest($1::text[]) AS n
		WHERE NOT EXISTS (SELECT 1 FROM "user" AS u WHERE u.name = n)`, cleaned)
	if err != nil {
		return err
	}
	unknown, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	if len(unknown) > 0 {
		return fmt.Errorf("%w: no user named %s", ErrInvalidRef, strings.Join(unknown, ", "))
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO device_user_assignment (device_assigned, user_assigned)
		SELECT DISTINCT $1::integer, u.id FROM "user" AS u WHERE u.name = ANY($2::text[])`,
		deviceID, cleaned)
	return mapPgError(err)
}

// ---------- Ticket Methods ----------

const selectTicket = `
	SELECT id, user_id, device_id, assigned_admin, COALESCE(title, ''),
	       COALESCE(ticket_type::text, ''), COALESCE(priority::text, ''),
	       COALESCE(description, ''), deadline, time_created, resolution_note, time_resolved
	FROM ticket`

// GetTickets returns tickets ordered by creation time, newest first.
func (s *PostgresStore) GetTickets(ctx context.Context) ([]models.Ticket, error) {
	rows, err := s.pool.Query(ctx, selectTicket+` ORDER BY time_created DESC NULLS LAST, id DESC`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.Ticket, error) {
		return scanTicket(row)
	})
}

// GetTicketByID returns ErrNotFound when no ticket has the given ID.
func (s *PostgresStore) GetTicketByID(ctx context.Context, id int) (models.Ticket, error) {
	ticket, err := scanTicket(s.pool.QueryRow(ctx, selectTicket+` WHERE id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return models.Ticket{}, ErrNotFound
	}
	return ticket, err
}

func scanTicket(row pgx.Row) (models.Ticket, error) {
	var ticket models.Ticket
	var created *time.Time
	err := row.Scan(
		&ticket.ID, &ticket.UserID, &ticket.DeviceID, &ticket.AssignedAdmin, &ticket.Title,
		&ticket.TicketType, &ticket.Priority, &ticket.Description, &ticket.Deadline,
		&created, &ticket.ResolutionNote, &ticket.TimeResolved,
	)
	if created != nil {
		ticket.TimeCreated = *created
	}
	return ticket, err
}

// CreateTicket inserts a new ticket and updates any linked 'online' device to 'online - active ticket' in a transaction.
func (s *PostgresStore) CreateTicket(ctx context.Context, req models.CreateTicketRequest) (models.Ticket, error) {
	// Until auth exists, tickets without a user_id belong to the dev user (see README).
	userID := defaultUserID
	if req.UserID != nil {
		userID = *req.UserID
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return models.Ticket{}, err
	}
	defer tx.Rollback(ctx)

	var id int
	err = tx.QueryRow(ctx, `
		INSERT INTO ticket (user_id, device_id, title, ticket_type, priority, description, deadline)
		VALUES ($1, $2, $3, $4::ticket_type, $5::priority, $6, $7)
		RETURNING id`,
		userID, req.DeviceID, req.Title, string(req.TicketType), string(req.Priority),
		req.Description, req.Deadline,
	).Scan(&id)
	if err != nil {
		return models.Ticket{}, mapPgError(err)
	}

	if req.DeviceID != nil {
		_, err = tx.Exec(ctx,
			`UPDATE device SET status = $1::status WHERE id = $2 AND status = $3::status`,
			string(models.StatusOnlineActiveTicket), *req.DeviceID, string(models.StatusOnline),
		)
		if err != nil {
			return models.Ticket{}, mapPgError(err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return models.Ticket{}, mapPgError(err)
	}
	return s.GetTicketByID(ctx, id)
}

// defaultUserID owns tickets created without a user_id until auth is added.
const defaultUserID = 1

// ---------- DNS Methods ----------

// dnsRecordsChannel is the NOTIFY channel that the triggers in
// database/schema.sql signal whenever a hostname or its address changes.
const dnsRecordsChannel = "fdns_dns_records"

// DNSRecords returns every registered hostname with the IPv4 address of its
// device, for the DNS server's in-memory copy.
func (s *PostgresStore) DNSRecords(ctx context.Context) ([]models.DNSRecord, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT dn.hostname, host(d.ipaddr_v4)
		FROM domain_name AS dn
		JOIN device AS d ON d.id = dn.device_id
		ORDER BY dn.hostname`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.DNSRecord, error) {
		var hostname, ip string
		if err := row.Scan(&hostname, &ip); err != nil {
			return models.DNSRecord{}, err
		}
		addr, err := netip.ParseAddr(ip)
		if err != nil {
			return models.DNSRecord{}, fmt.Errorf("parse address of %q: %w", hostname, err)
		}
		return models.DNSRecord{Hostname: hostname, IPv4: addr}, nil
	})
}

// ListenForDNSRecordChanges blocks until ctx is done or the database
// connection breaks. It calls changed once it is listening, and again each
// time a transaction that changed the DNS records commits.
func (s *PostgresStore) ListenForDNSRecordChanges(ctx context.Context, changed func()) error {
	acquireCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	conn, err := s.pool.Acquire(acquireCtx)
	cancel()
	if err != nil {
		return fmt.Errorf("acquire connection: %w", err)
	}
	// The connection stays subscribed for as long as it is open, so close it
	// instead of handing it back to the pool for other queries to reuse.
	defer func() {
		closeCtx, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		_ = conn.Hijack().Close(closeCtx)
	}()

	if _, err := conn.Exec(ctx, "LISTEN "+dnsRecordsChannel); err != nil {
		return fmt.Errorf("listen on %s: %w", dnsRecordsChannel, err)
	}
	// Changes made before the LISTEN took effect were not announced to us.
	changed()

	for {
		if _, err := conn.Conn().WaitForNotification(ctx); err != nil {
			return fmt.Errorf("wait for notification: %w", err)
		}
		changed()
	}
}

// ---------- Helper Functions ----------
// mapPgError translates PostgreSQL SQLSTATE error codes (unique and foreign-key violations) into sentinel errors.
func mapPgError(err error) error {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		return err
	}
	switch pgErr.Code {
	case "23505": // unique_violation
		switch pgErr.TableName {
		case "domain_name":
			return ErrDuplicateDomain
		case "device":
			return ErrDuplicateIP
		}
	case "23503": // foreign_key_violation
		return ErrInvalidRef
	}
	return err
}
