package database

import (
	"context"
	"errors"

	"fdns-backend/internal/models"
)

// Create common error types
var (
	ErrNotFound        = errors.New("resource not found")
	ErrDuplicateDomain = errors.New("domain name already exists")
	ErrDuplicateIP     = errors.New("ipv4 address already assigned")
	ErrInvalidRef      = errors.New("referenced record does not exist")
)

// Method contracts
type Database interface {
	GetDevices(ctx context.Context) ([]models.DeviceRecord, error)
	GetDeviceByID(ctx context.Context, id int) (models.DeviceRecord, error)
	CreateDevice(ctx context.Context, req models.CreateDeviceRequest) (models.DeviceRecord, error)

	GetTickets(ctx context.Context) ([]models.Ticket, error)
	GetTicketByID(ctx context.Context, id int) (models.Ticket, error)
	CreateTicket(ctx context.Context, req models.CreateTicketRequest) (models.Ticket, error)
	ResolveTicket(ctx context.Context, id int, req models.ResolveTicketRequest) (models.Ticket, error)

	GetEngineers(ctx context.Context) ([]models.NetworkEngineer, error)
	GetUsers(ctx context.Context) ([]models.User, error)
}