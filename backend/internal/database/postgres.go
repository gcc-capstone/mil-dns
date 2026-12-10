package database

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"fdns-backend/internal/models"
)

// PostgresStore implements the Store interface backed by a PostgreSQL connection pool.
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
	// TODO: Begin tx -> INSERT INTO device -> INSERT INTO domain_name -> Commit
	return models.DeviceRecord{}, nil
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
	// TODO: Begin tx -> INSERT INTO ticket -> UPDATE device status if device_id is set -> Commit
	return models.Ticket{}, nil
}

// ---------- Helper Functions ----------
// mapPgError translates PostgreSQL SQLSTATE error codes (unique and foreign-key violations) into sentinel errors.
func mapPgError(err error) error {
	// TODO: Map *pgconn.PgError codes (23505, 23503) to ErrDuplicateDomain, ErrDuplicateIP, or ErrInvalidRef
	return err
}
