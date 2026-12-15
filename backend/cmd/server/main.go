package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"fdns-backend/internal/api"
	"fdns-backend/internal/database"
	"fdns-backend/internal/monitor"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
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

	store := database.NewPostgresStore(pool)
	apiServer := api.NewServer(store)

	// Ping every device in the background and keep its online/offline status
	// up to date.
	monitorCtx, stopMonitor := context.WithCancel(context.Background())
	defer stopMonitor()
	startMonitor(monitorCtx, store)

	srv := &http.Server{
		Addr:         ":" + port,
		Handler:      apiServer.Routes(),
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	go func() {
		log.Printf("F-DNS web backend listening on http://localhost:%s", port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	}()

	// Wait for Ctrl+C or termination signal from the parent launcher script
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("shutting down F-DNS web backend...")
	stopMonitor()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		log.Printf("forced shutdown: %v", err)
	}
}

// startMonitor starts the reachability monitor unless PING_INTERVAL turns it
// off. Without permission to send pings it logs why and leaves device
// statuses alone; the API still works.
func startMonitor(ctx context.Context, store monitor.Store) {
	interval := 30 * time.Second
	if v := os.Getenv("PING_INTERVAL"); v != "" {
		parsed, err := time.ParseDuration(v)
		if err != nil {
			log.Fatalf("PING_INTERVAL: %v (use a duration such as 30s, or 0 to turn pinging off)", err)
		}
		interval = parsed
	}
	if interval <= 0 {
		log.Println("reachability monitor off (PING_INTERVAL=0)")
		return
	}

	pinger, err := monitor.NewICMPPinger(3, time.Second)
	if err != nil {
		log.Printf("reachability monitor off: %v", err)
		return
	}
	m := &monitor.Monitor{Store: store, Pinger: pinger, Interval: interval, Workers: 16}
	go m.Run(ctx)
	log.Printf("reachability monitor pinging every device every %s", interval)
}
