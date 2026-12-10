package api

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/netip"
	"strconv"
	"strings"

	"backend/internal/models"
	"backend/internal/database"
)

type Server struct {
	database database.Database
}

func NewServer(db database.Database) *Server {
	return &Server{database: db}
}

func (s *Server) Routes() http.Handler {
	mux := http.NewServeMux()

	// Device Info
	mux.HandleFunc("GET /api/devices", s.handleGetDevices)
	mux.HandleFunc("GET /api/devices/{id}", s.handleGetDeviceByID)

	// Add a new device
	mux.HandleFunc("POST /api/devices", s.handleAddDevice)

	// Ticket Info
	mux.HandleFunc("GET /api/tickets", s.handleGetTickets)
	mux.HandleFunc("GET /api/tickets/{id}", s.handleGetTicketByID)

	// Add a new ticket
	mux.HandleFunc("POST /api/tickets", s.handleCreateTicket)

	return withCORS(WithLogging(mux))
}

func (s *Server) handleGetDevices(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, s.store.GetDevices())
}

func (s *Server) handleGetDeviceByID(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(r.PathValue("id"))

	if err != nil {
		writeError(w, http.StatusBadRequest, "Invalid device ID")
		return
	}

	device, err := s.store.GetDevice(id)
	if errors.Is(err, database.ErrNotFound) {
		writeError(w, http.StatusNotFound, "Device not found")
		return
	}
	writeJSON(w, http.StatusOK, device)
}

func (s *Server) handleAddDevice(w http.ResponseWriter, r *http.Request) {
	var req models.CreateDeviceRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	// Required fields
	if strings.TrimSpace(req.DeviceName) == "" {
		writeError(w, http.StatusBadRequest, "device_name is required")
		return
	}
	if strings.TrimSpace(req.DomainName) == "" {
		writeError(w, http.StatusBadRequest, "domain_name is required")
		return
	}
	ipv4, err := netip.ParseAddr(strings.TrimSpace(req.IPv4))
	if err != nil || !ipv4.Is4() {
		writeError(w, http.StatusBadRequest, "ipaddr_v4 must be a valid IPv4 address")
		return
	}
	req.IPv4 = ipv4.String()

	// Optional IPv6 validation
	if req.IPv6 != nil && strings.TrimSpace(*req.IPv6) != "" {
		ipv6, err := netip.ParseAddr(strings.TrimSpace(*req.IPv6))
		if err != nil || !ipv6.Is6() || ipv6.Is4In6() {
			writeError(w, http.StatusBadRequest, "ipaddr_v6 must be a valid IPv6 address")
			return
		}
		normalized := ipv6.String()
		req.IPv6 = &normalized
	} else {
		req.IPv6 = nil
	}

	// Optional DeviceType validation
	if req.DeviceType != nil && !req.DeviceType.IsValid() {
		writeError(w, http.StatusBadRequest, "device_type must be one of: laptop, phone, drone, switch")
		return
	}

	created, err := s.store.CreateDevice(req)
	if err != nil {
		switch {
		case errors.Is(err, database.ErrDuplicateDomain), errors.Is(err, database.ErrDuplicateIP):
			writeError(w, http.StatusConflict, err.Error())
		default:
			writeError(w, http.StatusInternalServerError, "failed to create device")
		}
		return
	}

	writeJSON(w, http.StatusCreated, created)
}

func (s *Server) handleGetTickets(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, s.store.GetTickets())
}

func (s *Server) handleGetTicketByID(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(r.PathValue("id"))

	if err != nil {
		writeError(w, http.StatusBadRequest, "Invalid ticket ID")
		return
	}

	ticket, err := s.store.GetTicket(id)
	if errors.Is(err, database.ErrNotFound) {
		writeError(w, http.StatusNotFound, "Ticket not found")
		return
	}
	writeJSON(w, http.StatusOK, ticket)
}

func (s *Server) handleCreateTicket(w http.ResponseWriter, r *http.Request) {
	var req models.CreateTicketRequest
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	// Required fields
	if !req.TicketType.IsValid() {
		writeError(w, http.StatusBadRequest, "ticket_type must be one of: problem, new_device, miscellaneous")
		return
	}
	if !req.Priority.IsValid() {
		writeError(w, http.StatusBadRequest, "priority must be one of: urgent, preferred, routine")
		return
	}
	if strings.TrimSpace(req.Title) == "" {
		writeError(w, http.StatusBadRequest, "title is required")
		return
	}
	if strings.TrimSpace(req.Description) == "" {
		writeError(w, http.StatusBadRequest, "description is required")
		return
	}

	created, err := s.store.CreateTicket(req)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeError(w, http.StatusBadRequest, "related device_id does not exist")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to create ticket")
		return
	}

	writeJSON(w, http.StatusCreated, created)
}

// Helper functions

func decodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return errors.New("invalid JSON payload: " + err.Error())
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}