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
	mux.HandleFunc("GET /api/devices", s.handleGetDevices)
	mux.HandleFunc("GET /api/devices/{id}", s.handleGetDeviceByID)
	mux.HandleFunc("POST /api/devices", s.handleAddDevice)

	// Add a new device

	// Ticket Info

	// Add a new ticket

	return mux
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