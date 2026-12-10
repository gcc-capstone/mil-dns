package database

import (
	"context"
	"errors"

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
	// TODO: Initialize pgxpool.New and ping the database
	return nil, nil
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

// ListTickets retrieves all submitted tickets ordered by newest creation timestamp first.
func (s *PostgresStore) ListTickets(ctx context.Context) ([]models.Ticket, error) {
	// TODO: Query ticket table ordered by time_created DESC
	return nil, nil
}

// GetTicket fetches a single ticket by ID, returning ErrNotFound if no matching row exists.
func (s *PostgresStore) GetTicket(ctx context.Context, id int) (models.Ticket, error) {
	// TODO: Query single ticket by ID and map pgx.ErrNoRows to ErrNotFound
	return models.Ticket{}, nil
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
