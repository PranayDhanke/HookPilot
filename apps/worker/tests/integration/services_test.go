package integration

import (
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

func TestPostgresAndRedisIntegration(t *testing.T) {
	postgresURL := os.Getenv("TEST_POSTGRES_URI")
	redisURL := os.Getenv("TEST_REDIS_URL")
	if postgresURL == "" || redisURL == "" {
		t.Skip("set TEST_POSTGRES_URI and TEST_REDIS_URL to run integration checks")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	db, err := pgxpool.New(ctx, postgresURL)
	if err != nil {
		t.Fatalf("connect PostgreSQL: %v", err)
	}
	defer db.Close()
	var postgresOK int
	if err := db.QueryRow(ctx, "SELECT 1").Scan(&postgresOK); err != nil || postgresOK != 1 {
		t.Fatalf("PostgreSQL health query failed: value=%d error=%v", postgresOK, err)
	}

	options, err := redis.ParseURL(redisURL)
	if err != nil {
		t.Fatalf("parse Redis URL: %v", err)
	}
	client := redis.NewClient(options)
	defer client.Close()
	if err := client.Ping(ctx).Err(); err != nil {
		t.Fatalf("connect Redis: %v", err)
	}

	stream := fmt.Sprintf("hookpilot:test:%d", time.Now().UnixNano())
	group := "integration-test"
	consumer := "integration-consumer"
	defer client.Del(context.Background(), stream)
	if err := client.XGroupCreateMkStream(ctx, stream, group, "0").Err(); err != nil {
		t.Fatalf("create stream consumer group: %v", err)
	}
	defer client.XGroupDestroy(context.Background(), stream, group)

	messageID, err := client.XAdd(ctx, &redis.XAddArgs{
		Stream: stream,
		Values: map[string]any{"delivery_id": "integration-delivery"},
	}).Result()
	if err != nil {
		t.Fatalf("publish stream message: %v", err)
	}
	streams, err := client.XReadGroup(ctx, &redis.XReadGroupArgs{
		Group: group, Consumer: consumer, Streams: []string{stream, ">"}, Count: 1,
	}).Result()
	if err != nil {
		t.Fatalf("read stream message: %v", err)
	}
	if len(streams) != 1 || len(streams[0].Messages) != 1 || streams[0].Messages[0].ID != messageID {
		t.Fatalf("unexpected stream read result: %#v", streams)
	}
	if err := client.XAck(ctx, stream, group, messageID).Err(); err != nil {
		t.Fatalf("ack stream message: %v", err)
	}
}
