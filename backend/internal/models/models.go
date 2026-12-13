package models

import (
	"net/netip"
	"time"
)

type Grade string

const (
	GradeE1  Grade = "E1"
	GradeE2  Grade = "E2"
	GradeE3  Grade = "E3"
	GradeE4  Grade = "E4"
	GradeE5  Grade = "E5"
	GradeE6  Grade = "E6"
	GradeE7  Grade = "E7"
	GradeE8  Grade = "E8"
	GradeE9  Grade = "E9"
	GradeO1  Grade = "O1"
	GradeO2  Grade = "O2"
	GradeO3  Grade = "O3"
	GradeO4  Grade = "O4"
	GradeO5  Grade = "O5"
	GradeO6  Grade = "O6"
	GradeO7  Grade = "O7"
	GradeO8  Grade = "O8"
	GradeO9  Grade = "O9"
	GradeO10 Grade = "O10"
	GradeWO1 Grade = "WO1"
	GradeWO2 Grade = "WO2"
	GradeWO3 Grade = "WO3"
	GradeWO4 Grade = "WO4"
	GradeWO5 Grade = "WO5"
)

type DeviceStatus string

const (
	StatusOnline             DeviceStatus = "online"
	StatusOffline            DeviceStatus = "offline"
	StatusOnlineActiveTicket DeviceStatus = "online - active ticket"
)

type DeviceType string

const (
	DeviceLaptop DeviceType = "laptop"
	DevicePhone  DeviceType = "phone"
	DeviceDrone  DeviceType = "drone"
	DeviceSwitch DeviceType = "switch"
)

func (d DeviceType) IsValid() bool {
	switch d {
	case DeviceLaptop, DevicePhone, DeviceDrone, DeviceSwitch:
		return true
	default:
		return false
	}
}

type TicketType string

const (
	TicketProblem       TicketType = "problem"
	TicketNewDevice     TicketType = "new_device"
	TicketMiscellaneous TicketType = "miscellaneous"
)

func (t TicketType) IsValid() bool {
	switch t {
	case TicketProblem, TicketNewDevice, TicketMiscellaneous:
		return true
	default:
		return false
	}
}

type Priority string

const (
	PriorityUrgent    Priority = "urgent"
	PriorityPreferred Priority = "preferred"
	PriorityRoutine   Priority = "routine"
)

func (p Priority) IsValid() bool {
	switch p {
	case PriorityUrgent, PriorityPreferred, PriorityRoutine:
		return true
	default:
		return false
	}
}

// --- Core ER Entities ---

type User struct {
	ID    int    `json:"id"`
	DODID int64  `json:"dodid"`
	Name  string `json:"name"`
	Grade Grade  `json:"grade"`
}

type NetworkAdmin struct {
	ID    int    `json:"id"`
	DODID int64  `json:"dodid"`
	Name  string `json:"name"`
	Grade Grade  `json:"grade"`
}

type Device struct {
	ID         int          `json:"id"`
	DeviceName string       `json:"device_name"`
	IPv4       string       `json:"ipaddr_v4"`
	IPv6       *string      `json:"ipaddr_v6,omitempty"`
	Status     DeviceStatus `json:"status"`
	DeviceType DeviceType   `json:"device_type"`
	Location   *string      `json:"location,omitempty"`
}

type DomainName struct {
	DeviceID       int     `json:"device_id"`
	Hostname       string  `json:"hostname"`
	UpstreamDomain *string `json:"upstream_domain,omitempty"`
}

// DeviceRecord joins Device, DomainName, and assigned engineers for API responses.
type DeviceRecord struct {
	Device
	DomainName        string   `json:"domain_name"`
	UpstreamDomain    *string  `json:"upstream_domain,omitempty"`
	AssignedEngineers []string `json:"assigned_engineers,omitempty"`
}

type Ticket struct {
	ID             int        `json:"id"`
	UserID         int        `json:"user_id"`
	DeviceID       *int       `json:"device_id,omitempty"`
	AssignedAdmin  *int       `json:"assigned_admin,omitempty"`
	Title          string     `json:"title"`
	TicketType     TicketType `json:"ticket_type"`
	Priority       Priority   `json:"priority"`
	Description    string     `json:"description"`
	Deadline       *time.Time `json:"deadline,omitempty"`
	TimeCreated    time.Time  `json:"time_created"`
	ResolutionNote *string    `json:"resolution_note,omitempty"`
	TimeResolved   *time.Time `json:"time_resolved,omitempty"`
}

// DNSRecord is one hostname and the IPv4 address the DNS server resolves it to.
type DNSRecord struct {
	Hostname string
	IPv4     netip.Addr
}

// --- API Request Payloads ---

type CreateDeviceRequest struct {
	DeviceName        string      `json:"device_name"`
	IPv4              string      `json:"ipaddr_v4"`
	DomainName        string      `json:"domain_name"`
	IPv6              *string     `json:"ipaddr_v6,omitempty"`
	DeviceType        *DeviceType `json:"device_type,omitempty"`
	Location          *string     `json:"location,omitempty"`
	UpstreamDomain    *string     `json:"upstream_domain,omitempty"`
	AssignedEngineers []string    `json:"assigned_engineers,omitempty"`
}

type CreateTicketRequest struct {
	TicketType  TicketType `json:"ticket_type"`
	Priority    Priority   `json:"priority"`
	Title       string     `json:"title"`
	Description string     `json:"description"`
	DeviceID    *int       `json:"device_id,omitempty"`
	UserID      *int       `json:"user_id,omitempty"` // Optional until auth is added
	Deadline    *time.Time `json:"deadline,omitempty"`
}