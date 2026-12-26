package config

import (
	"fmt"

	"github.com/caarlos0/env/v11"

	"github.com/joho/godotenv"
)

// Config holds all configuration for the delivery worker
type Config struct {
	App      AppConfig
	Postgres PostgresConfig
	Redis    RedisConfig
	Stream   StreamConfig
	Security SecurityConfig
}

// AppConfig holds general worker runtime settings
type AppConfig struct {
	Env         string `env:"NODE_ENV" envDefault:"production"`
	WorkerID    string `env:"WORKER_ID" envDefault:"worker-1"`
	MetricsAddr string `env:"WORKER_METRICS_ADDR" envDefault:":9091"`
}

// PostgresConfig holds database connection settings
type PostgresConfig struct {
	URL string `env:"POSTGRES_URI,required"`
}

// RedisConfig holds Redis connection settings
type RedisConfig struct {
	URL string `env:"REDIS_URL,required"`
}

// StreamConfig holds Redis Streams consumer settings
type StreamConfig struct {
	Name          string `env:"DELIVERY_STREAM" envDefault:"hookpilot:deliveries:v1"`
	DLQName       string `env:"DELIVERY_DLQ_STREAM" envDefault:"hookpilot:deliveries:dlq:v1"`
	ConsumerGroup string `env:"DELIVERY_CONSUMER_GROUP" envDefault:"delivery-workers"`
}

// SecurityConfig holds cryptographic secrets
type SecurityConfig struct {
	HMACSecret string `env:"HMAC_SECRET,required"`
}

func LoadConfig() (*Config, error) {

	//go dot env to load the env variables from the local env
	_ = godotenv.Load()

	//config as var
	var cfg Config

	//Parse parses a struct containing `env` tags and loads its values from environment variables.
	if err := env.Parse(&cfg); err != nil {
		return nil, fmt.Errorf("failed to load config: %w", err)
	}

	//return the config
	return &cfg, nil
}
