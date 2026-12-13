package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/miekg/dns"

	"fdns-backend/internal/database"
	"fdns-backend/internal/dnsserver"
)

func main() {
	// The standard DNS port (53) needs root, so development defaults to 1053.
	port := os.Getenv("DNS_PORT")
	if port == "" {
		port = "1053"
	}

	// Defaults to the local development database described in database/README.md
	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		dbURL = "postgres://fdns:development@localhost:5432/fdns"
	}

	connectCtx, cancelConnect := context.WithTimeout(context.Background(), 10*time.Second)
	pool, err := database.Connect(connectCtx, dbURL)
	cancelConnect()
	if err != nil {
		log.Fatalf("database connection failed: %v", err)
	}
	defer pool.Close()

	// Every query reads the database, so hostnames added through the web
	// backend resolve immediately.
	handler := dnsserver.NewHandler(database.NewPostgresStore(pool))

	// DNS is served over UDP, with TCP as the fallback clients use for large
	// replies, so listen on both.
	servers := []*dns.Server{
		{Addr: ":" + port, Net: "udp", Handler: handler},
		{Addr: ":" + port, Net: "tcp", Handler: handler},
	}
	for _, srv := range servers {
		go func() {
			if err := srv.ListenAndServe(); err != nil {
				log.Fatalf("dns %s server error: %v", srv.Net, err)
			}
		}()
	}
	log.Printf("F-DNS DNS server listening on port %s (udp+tcp)", port)

	// Wait for Ctrl+C or termination signal from the parent launcher script
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("shutting down F-DNS DNS server...")
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	for _, srv := range servers {
		if err := srv.ShutdownContext(ctx); err != nil {
			log.Printf("forced %s shutdown: %v", srv.Net, err)
		}
	}
}
