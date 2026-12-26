package main

import (
	"context"
	"os"
	"os/signal"
	"syscall"

	"github.com/PranayDhanke/hookpilot/internal/config"
	database "github.com/PranayDhanke/hookpilot/internal/infrastructure/db"
	redisclient "github.com/PranayDhanke/hookpilot/internal/infrastructure/redis"
	"github.com/PranayDhanke/hookpilot/internal/infrastructure/worker"
	"github.com/PranayDhanke/hookpilot/internal/logger"
)

func main() {

	//global context to catch the system signals for graceful shutdown
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM, syscall.SIGQUIT, syscall.SIGINT)
	defer cancel()

	//loading the config
	cfg, err := config.LoadConfig()
	if err != nil {
		panic(err)
	}

	//adding the logger
	log := logger.NewLogger(cfg.App)

	//connect the database
	db, err := database.ConnectDB(cfg.Postgres)
	if err != nil {
		log.Error("Database failed to connect", "Error", err)
		os.Exit(1)
	}
	defer db.Close()
	log.Info("database connected")

	//connect the redis
	rClient, err := redisclient.ConnectRedis(cfg.Redis)
	if err != nil {
		log.Error("Redis failed to connect", "Error", err)
		os.Exit(1)
	}
	defer rClient.Close()
	log.Info("redis connected")

	workerService := worker.New(cfg, db, rClient, log)
	if err := workerService.Run(ctx); err != nil {
		log.Error("worker stopped", "error", err)
		os.Exit(1)
	}
}
