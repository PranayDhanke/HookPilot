package unit

import (
	"testing"

	"github.com/PranayDhanke/hookpilot/internal/config"
)

func TestLoadConfigAppliesWorkerDefaults(t *testing.T) {
	t.Setenv("POSTGRES_URI", "postgres://test:test@localhost:5432/hookpilot_test")
	t.Setenv("REDIS_URL", "redis://localhost:6379/0")
	t.Setenv("HMAC_SECRET", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")
	t.Setenv("WORKER_ID", "")
	t.Setenv("DELIVERY_STREAM", "")
	t.Setenv("DELIVERY_DLQ_STREAM", "")
	t.Setenv("DELIVERY_CONSUMER_GROUP", "")

	cfg, err := config.LoadConfig()
	if err != nil {
		t.Fatalf("LoadConfig returned error: %v", err)
	}
	if cfg.App.WorkerID != "worker-1" {
		t.Errorf("worker ID = %q, want worker-1", cfg.App.WorkerID)
	}
	if cfg.Stream.Name != "hookpilot:deliveries:v1" {
		t.Errorf("delivery stream = %q, want default stream", cfg.Stream.Name)
	}
	if cfg.Stream.DLQName != "hookpilot:deliveries:dlq:v1" {
		t.Errorf("DLQ stream = %q, want default DLQ stream", cfg.Stream.DLQName)
	}
	if cfg.Stream.ConsumerGroup != "delivery-workers" {
		t.Errorf("consumer group = %q, want delivery-workers", cfg.Stream.ConsumerGroup)
	}
}
