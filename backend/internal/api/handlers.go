package api

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/netip"
	"strconv"
	"strings"

	"fdns-backend/internal/models"
	"fdns-backend/internal/database"
)

type Server struct {
	store database.Store
}

func NewServer(s database.Store) *Server {
	return &Server{store: s}
}

func (s *Server) Routes() http.Handler {
	mux := http.NewServeMux()

	// Device Info

	// Add a new device

	// Ticket Info

	// Add a new ticket

	return mux
}