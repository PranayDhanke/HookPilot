package worker

import (
	"context"
	"fmt"
	"github.com/PranayDhanke/hookpilot/internal/infrastructure/db/queries"
	"time"
)

// Due retries become new outbox records. This keeps the same durable path as
// initial, test, and user-requested replay deliveries.
func (w *Worker) runRetryScheduler(ctx context.Context) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for ctx.Err() == nil {
		if err := w.scheduleDueRetries(ctx); err != nil {
			w.logger.Error("retry scheduler failed", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (w *Worker) scheduleDueRetries(ctx context.Context) error {
	tx, err := w.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// A process may die after claiming a stream entry. Expired leases get a
	// fresh durable outbox record, even if the old stream entry was acked.
	_, err = tx.Exec(ctx, queries.RequeueExpiredDeliveries)
	if err != nil {
		return err
	}
	rows, err := tx.Query(ctx, queries.SelectDueRetries)
	if err != nil {
		return err
	}
	type due struct{ id, environmentID, eventID string }
	list := make([]due, 0, 100)
	for rows.Next() {
		var d due
		if err := rows.Scan(&d.id, &d.environmentID, &d.eventID); err != nil {
			rows.Close()
			return err
		}
		list = append(list, d)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()
	for _, d := range list {
		_, err = tx.Exec(ctx, queries.MarkRetryQueued, d.id)
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, queries.InsertRetryOutbox, d.environmentID, d.eventID, d.id)
		if err != nil {
			return fmt.Errorf("create retry outbox for %s: %w", d.id, err)
		}
	}
	return tx.Commit(ctx)
}
