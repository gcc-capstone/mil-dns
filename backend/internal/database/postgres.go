package database

import (
	"context"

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

// ListDevices queries all devices joined with their paired domain names, ordered by device ID.
func (s *PostgresStore) ListDevices(ctx context.Context) ([]models.DeviceRecord, error) {
	// TODO: Query device LEFT JOIN domain_name and scan rows into []models.DeviceRecord
	return nil, nil
}

// GetDevice fetches a single device and its paired domain name by ID, returning ErrNotFound if no row exists.
func (s *PostgresStore) GetDevice(ctx context.Context, id int) (models.DeviceRecord, error) {
	// TODO: Query single device by ID and map pgx.ErrNoRows to ErrNotFound
	return models.DeviceRecord{}, nil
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