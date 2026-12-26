//go:build load

package load

import (
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/redis/go-redis/v9"
)

func BenchmarkRedisStreamRoundTrip(b *testing.B) {
	redisURL := os.Getenv("TEST_REDIS_URL")
	if redisURL == "" {
		b.Fatal("set TEST_REDIS_URL to run the Redis Streams load benchmark")
	}
	options, err := redis.ParseURL(redisURL)
	if err != nil {
		b.Fatal(err)
	}
	client := redis.NewClient(options)
	defer client.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	if err := client.Ping(ctx).Err(); err != nil {
		b.Fatal(err)
	}

	stream := fmt.Sprintf("hookpilot:load:%d", time.Now().UnixNano())
	group := "load-test"
	consumer := "load-consumer"
	defer client.Del(context.Background(), stream)
	if err := client.XGroupCreateMkStream(ctx, stream, group, "0").Err(); err != nil {
		b.Fatal(err)
	}
	defer client.XGroupDestroy(context.Background(), stream, group)

	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		messageID, err := client.XAdd(ctx, &redis.XAddArgs{
			Stream: stream,
			Values: map[string]any{"delivery_id": fmt.Sprintf("load-%d", i)},
		}).Result()
		if err != nil {
			b.Fatal(err)
		}
		messages, err := client.XReadGroup(ctx, &redis.XReadGroupArgs{
			Group: group, Consumer: consumer, Streams: []string{stream, ">"}, Count: 1,
		}).Result()
		if err != nil {
			b.Fatal(err)
		}
		if len(messages) != 1 || len(messages[0].Messages) != 1 || messages[0].Messages[0].ID != messageID {
			b.Fatalf("unexpected stream read result for %s", messageID)
		}
		if err := client.XAck(ctx, stream, group, messageID).Err(); err != nil {
			b.Fatal(err)
		}
	}
}
