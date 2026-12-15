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
	       (
	           SELECT u.name
	           FROM device_user_assignment AS a
	           JOIN "user" AS u ON u.id = a.user_assigned
	           WHERE a.device_assigned = d.id AND u.name IS NOT NULL
	           ORDER BY u.id
	           LIMIT 1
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
		&device.DomainName, &device.UpstreamDomain, &device.AssignedEngineer,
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

	if err := assignEngineers(ctx, tx, id, req.AssignedEngineer); err != nil {
		return models.DeviceRecord{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return models.DeviceRecord{}, mapPgError(err)
	}
	return s.GetDeviceByID(ctx, id)
}

// assignEngineers links a device to an existing user by name. Any name without a
// matching user row fails the whole request with ErrInvalidRef.
func assignEngineers(ctx context.Context, tx pgx.Tx, deviceID int, assignedEngineer *string) error {
	var names []string
	if assignedEngineer != nil {
		names = []string{*assignedEngineer}
	}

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
	SELECT t.id, t.user_id, t.device_id, ne.name, COALESCE(t.title, ''),
	       COALESCE(t.ticket_type::text, ''), COALESCE(t.priority::text, ''),
	       COALESCE(t.description, ''), t.deadline, t.time_created, t.resolution_note, t.time_resolved
	FROM ticket AS t
	LEFT JOIN network_engineer AS ne ON ne.id = t.assigned_engineer`

func (s *PostgresStore) GetTickets(ctx context.Context) ([]models.Ticket, error) {
	rows, err := s.pool.Query(ctx, selectTicket+` ORDER BY t.time_created DESC NULLS LAST, t.id DESC`)
	if err != nil {
		return nil, err
	}
	tickets, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.Ticket, error) {
		return scanTicket(row)
	})
	if err != nil {
		return nil, err
	}
	if tickets == nil {
		return []models.Ticket{}, nil
	}
	return tickets, nil
}

func (s *PostgresStore) GetTicketByID(ctx context.Context, id int) (models.Ticket, error) {
	ticket, err := scanTicket(s.pool.QueryRow(ctx, selectTicket+` WHERE t.id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return models.Ticket{}, ErrNotFound
	}
	return ticket, err
}

func scanTicket(row pgx.Row) (models.Ticket, error) {
	var ticket models.Ticket
	var created *time.Time
	err := row.Scan(
		&ticket.ID, &ticket.UserID, &ticket.DeviceID, &ticket.AssignedEngineer, &ticket.Title,
		&ticket.TicketType, &ticket.Priority, &ticket.Description, &ticket.Deadline,
		&created, &ticket.ResolutionNote, &ticket.TimeResolved,
	)
	if created != nil {
		ticket.TimeCreated = *created
	}
	return ticket, err
}

func (s *PostgresStore) CreateTicket(ctx context.Context, req models.CreateTicketRequest) (models.Ticket, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return models.Ticket{}, err
	}
	defer tx.Rollback(ctx)

	userID := 1
	if req.UserID != nil {
		userID = *req.UserID
	}

	var assignedEngineerID *int
	var assignedEngineerName *string
	if req.AssignedEngineer != nil && strings.TrimSpace(*req.AssignedEngineer) != "" {
		var id int
		var name string
		err := tx.QueryRow(
			ctx,
			`SELECT id, name FROM network_engineer WHERE LOWER(name) = LOWER($1) LIMIT 1`,
			strings.TrimSpace(*req.AssignedEngineer),
		).Scan(&id, &name)
		if errors.Is(err, pgx.ErrNoRows) {
			return models.Ticket{}, ErrInvalidRef
		}
		if err != nil {
			return models.Ticket{}, err
		}
		assignedEngineerID = &id
		assignedEngineerName = &name
	}

	const insertTicket = `
		INSERT INTO ticket (
			user_id, device_id, assigned_engineer,
			title, ticket_type, priority, description, deadline
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING
			id, user_id, device_id,
			title, ticket_type::text, priority::text, description,
			deadline, time_created, resolution_note, time_resolved
	`

	var t models.Ticket
	err = tx.QueryRow(
		ctx,
		insertTicket,
		userID,
		req.DeviceID,
		assignedEngineerID,
		strings.TrimSpace(req.Title),
		req.TicketType,
		req.Priority,
		strings.TrimSpace(req.Description),
		req.Deadline,
	).Scan(
		&t.ID, &t.UserID, &t.DeviceID,
		&t.Title, &t.TicketType, &t.Priority, &t.Description,
		&t.Deadline, &t.TimeCreated, &t.ResolutionNote, &t.TimeResolved,
	)
	if err != nil {
		return models.Ticket{}, mapPgError(err)
	}
	t.AssignedEngineer = assignedEngineerName

	if req.DeviceID != nil {
		const updateDevice = `
			UPDATE device
			SET status = 'online - active ticket'
			WHERE id = $1 AND status = 'online'
		`
		if _, err := tx.Exec(ctx, updateDevice, *req.DeviceID); err != nil {
			return models.Ticket{}, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return models.Ticket{}, err
	}

	return t, nil
}

// ResolveTicket updates resolution_note and time_resolved for a ticket and returns the updated record.
func (s *PostgresStore) ResolveTicket(ctx context.Context, id int, req models.ResolveTicketRequest) (models.Ticket, error) {
	resolvedAt := time.Now().UTC()
	if req.TimeResolved != nil {
		resolvedAt = *req.TimeResolved
	}

	// Resolving a device's last open ticket puts the device back to 'online',
	// undoing the 'online - active ticket' status that CreateTicket set. The
	// device update cannot see the ticket update made in the same statement,
	// so it excludes the ticket being resolved by ID.
	const query = `
		WITH updated AS (
			UPDATE ticket
			SET resolution_note = $1,
			    time_resolved = $2
			WHERE id = $3
			RETURNING *
		), device_cleared AS (
			UPDATE device AS d
			SET status = 'online'
			FROM updated AS u
			WHERE d.id = u.device_id
			  AND d.status = 'online - active ticket'
			  AND NOT EXISTS (
			      SELECT 1 FROM ticket AS other
			      WHERE other.device_id = d.id
			        AND other.id <> u.id
			        AND other.time_resolved IS NULL
			  )
		)
		SELECT u.id, u.user_id, u.device_id, ne.name, COALESCE(u.title, ''),
		       COALESCE(u.ticket_type::text, ''), COALESCE(u.priority::text, ''),
		       COALESCE(u.description, ''), u.deadline, u.time_created, u.resolution_note, u.time_resolved
		FROM updated AS u
		LEFT JOIN network_engineer AS ne ON ne.id = u.assigned_engineer
	`
	var ticket models.Ticket
	err := s.pool.QueryRow(ctx, query, strings.TrimSpace(req.ResolutionNote), resolvedAt, id).Scan(
		&ticket.ID,
		&ticket.UserID,
		&ticket.DeviceID,
		&ticket.AssignedEngineer,
		&ticket.Title,
		&ticket.TicketType,
		&ticket.Priority,
		&ticket.Description,
		&ticket.Deadline,
		&ticket.TimeCreated,
		&ticket.ResolutionNote,
		&ticket.TimeResolved,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return models.Ticket{}, ErrNotFound
		}
		return models.Ticket{}, mapPgError(err)
	}

	return ticket, nil
}

func (s *PostgresStore) GetEngineers(ctx context.Context) ([]models.NetworkEngineer, error) {
	const query = `
		SELECT id, dodid, name, grade::text
		FROM network_engineer
		ORDER BY name ASC
	`

	rows, err := s.pool.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	engineers := make([]models.NetworkEngineer, 0)
	for rows.Next() {
		var e models.NetworkEngineer
		if err := rows.Scan(&e.ID, &e.DODID, &e.Name, &e.Grade); err != nil {
			return nil, err
		}
		engineers = append(engineers, e)
	}
	return engineers, rows.Err()
}

// GetUsers returns every user ordered by ID, so the first entry is the user
// that owns tickets created without a user_id.
func (s *PostgresStore) GetUsers(ctx context.Context) ([]models.User, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, COALESCE(dodid, 0), COALESCE(name, ''), COALESCE(grade::text, '')
		FROM "user"
		ORDER BY id`)
	if err != nil {
		return nil, err
	}
	users, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.User, error) {
		var u models.User
		err := row.Scan(&u.ID, &u.DODID, &u.Name, &u.Grade)
		return u, err
	})
	if err != nil {
		return nil, err
	}
	if users == nil {
		return []models.User{}, nil
	}
	return users, nil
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

// ---------- Reachability Methods ----------

// PingTargets returns every device with its addresses, for the reachability
// monitor (internal/monitor).
func (s *PostgresStore) PingTargets(ctx context.Context) ([]models.PingTarget, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, COALESCE(device_name, ''), host(ipaddr_v4), COALESCE(host(ipaddr_v6), '')
		FROM device
		ORDER BY id`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.PingTarget, error) {
		var t models.PingTarget
		var v4, v6 string
		if err := row.Scan(&t.ID, &t.Name, &v4, &v6); err != nil {
			return t, err
		}
		var err error
		if t.IPv4, err = netip.ParseAddr(v4); err != nil {
			return t, fmt.Errorf("parse IPv4 address of device %d: %w", t.ID, err)
		}
		if v6 != "" {
			if t.IPv6, err = netip.ParseAddr(v6); err != nil {
				return t, fmt.Errorf("parse IPv6 address of device %d: %w", t.ID, err)
			}
		}
		return t, nil
	})
}

// SetReachable records whether a device answered the monitor's ping. An
// unreachable device becomes 'offline'. A device that comes back becomes
// 'online - active ticket' if it has an open ticket and 'online' if not, the
// same statuses CreateTicket and ResolveTicket keep. A device that is
// already in the right state is left alone, and changed is false.
func (s *PostgresStore) SetReachable(ctx context.Context, deviceID int, reachable bool) (models.DeviceStatus, bool, error) {
	var status models.DeviceStatus
	err := s.pool.QueryRow(ctx, `
		UPDATE device AS d
		SET status = CASE
			WHEN NOT $2 THEN 'offline'::status
			WHEN EXISTS (
				SELECT 1 FROM ticket AS t
				WHERE t.device_id = d.id AND t.time_resolved IS NULL
			) THEN 'online - active ticket'::status
			ELSE 'online'::status
		END
		WHERE d.id = $1
		  AND (d.status IS NULL OR (d.status = 'offline') = $2)
		RETURNING d.status::text`,
		deviceID, reachable,
	).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		// Already in the right state, or the device was deleted meanwhile.
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return status, true, nil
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
