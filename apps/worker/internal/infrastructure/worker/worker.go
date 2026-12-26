package worker

import (
	"context"
	"fmt"
	"log/slog"
	"math/rand/v2"
	"time"

	"github.com/PranayDhanke/hookpilot/internal/config"
	"github.com/PranayDhanke/hookpilot/internal/infrastructure/db/queries"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

type Worker struct {
	cfg     config.Config
	db      *pgxpool.Pool
	redis   *redis.Client
	logger  *slog.Logger
	metrics *workerMetrics
}

func New(cfg *config.Config, db *pgxpool.Pool, redisClient *redis.Client, logger *slog.Logger) *Worker {
	return &Worker{cfg: *cfg, db: db, redis: redisClient, logger: logger, metrics: newWorkerMetrics()}
}

func (w *Worker) Run(ctx context.Context) error {
	if err := ensureGroup(ctx, w.redis, w.cfg.Stream.Name, w.cfg.Stream.ConsumerGroup); err != nil {
		return fmt.Errorf("create consumer group: %w", err)
	}

	go w.runRelay(ctx)
	go w.runRetryScheduler(ctx)
	go w.runMetricsServer(ctx)
	w.runConsumer(ctx)

	return nil
}

func (w *Worker) runRelay(ctx context.Context) {
	for ctx.Err() == nil {
		n, err := w.relayBatch(ctx)
		if err != nil {
			w.logger.Error("outbox relay failed", "error", err)
		}
		if n == 0 {
			sleep(ctx, time.Second)
		}
	}
}

func sleep(ctx context.Context, duration time.Duration) {
	timer := time.NewTimer(duration)
	defer timer.Stop()

	select {
	case <-ctx.Done():
	case <-timer.C:
	}
}

func (w *Worker) relayBatch(ctx context.Context) (int, error) {
	rows, err := w.db.Query(ctx, queries.ClaimOutboxBatch)
	if err != nil {
		return 0, err
	}

	type item struct{ id, deliveryID, typ string }

	items := make([]item, 0, 100)

	for rows.Next() {
		var i item
		if err := rows.Scan(&i.id, &i.deliveryID, &i.typ); err != nil {
			rows.Close()
			return 0, err
		}
		items = append(items, i)
	}

	if err := rows.Err(); err != nil {
		rows.Close()
		return 0, err
	}

	rows.Close()

	for _, i := range items {
		stream := w.cfg.Stream.Name

		if i.typ == "delivery.dlq" {
			stream = w.cfg.Stream.DLQName
		}

		if err := w.redis.XAdd(ctx,
			&redis.XAddArgs{Stream: stream, Values: map[string]any{"outbox_id": i.id,
				"delivery_id":  i.deliveryID,
				"message_type": i.typ}}).Err(); err != nil {
			w.metrics.recordOutboxPublishError()
			_, _ = w.db.Exec(ctx, queries.DelayOutbox, i.id, retryDelay(1).Milliseconds())
			w.logger.Error("publish outbox failed", "outbox_id", i.id, "error", err)
			continue
		}
		streamLabel := "deliveries"
		if i.typ == "delivery.dlq" {
			streamLabel = "dead_letter"
		}
		w.metrics.recordOutboxPublished(streamLabel)

		if _, err := w.db.Exec(ctx, queries.MarkOutboxPublished, i.id); err != nil {
			w.logger.Error("mark outbox published failed", "outbox_id", i.id, "error", err)
		}
	}
	return len(items), nil
}

func ensureGroup(ctx context.Context, client *redis.Client, stream, group string) error {
	err := client.XGroupCreateMkStream(ctx, stream, group, "0").Err()
	if err != nil && err.Error() != "BUSYGROUP Consumer Group name already exists" {
		return err
	}
	return nil
}

func retryDelay(attempt int) time.Duration {
	d := time.Second << min(attempt-1, 8)
	if d > 5*time.Minute {
		d = 5 * time.Minute
	}
	return d + time.Duration(rand.Int64N(int64(d/4+1)))
}
