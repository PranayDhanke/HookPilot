package worker

import (
	"context"
	"fmt"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"
)

var deliveryDurationBuckets = []float64{0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30}

type workerMetrics struct {
	mu                sync.Mutex
	outboxPublished   map[string]uint64
	outboxPublishErrs uint64
	attempts          map[string]uint64
	deliveries        map[string]uint64
	durationBuckets   []uint64
	durationCount     uint64
	durationSum       float64
}

func newWorkerMetrics() *workerMetrics {
	return &workerMetrics{
		outboxPublished: make(map[string]uint64),
		attempts:        make(map[string]uint64),
		deliveries:      make(map[string]uint64),
		durationBuckets: make([]uint64, len(deliveryDurationBuckets)),
	}
}

func (m *workerMetrics) recordOutboxPublished(stream string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.outboxPublished[stream]++
}

func (m *workerMetrics) recordOutboxPublishError() {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.outboxPublishErrs++
}

func (m *workerMetrics) recordAttempt(outcome, result string, seconds float64) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.attempts[outcome]++
	m.deliveries[result]++
	m.durationCount++
	m.durationSum += seconds
	for i, bucket := range deliveryDurationBuckets {
		if seconds <= bucket {
			m.durationBuckets[i]++
		}
	}
}

func (w *Worker) runMetricsServer(ctx context.Context) {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /metrics", func(rw http.ResponseWriter, _ *http.Request) {
		rw.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
		w.metrics.writePrometheus(rw)
	})
	server := &http.Server{
		Addr:              w.cfg.App.MetricsAddr,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}
	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = server.Shutdown(shutdownCtx)
	}()
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		w.logger.Error("worker metrics server stopped", "address", server.Addr, "error", err)
	}
}

func (m *workerMetrics) writePrometheus(out http.ResponseWriter) {
	m.mu.Lock()
	defer m.mu.Unlock()
	fmt.Fprintln(out, "# HELP hookpilot_worker_outbox_published_total Outbox records successfully added to Redis Streams.")
	fmt.Fprintln(out, "# TYPE hookpilot_worker_outbox_published_total counter")
	streams := make([]string, 0, len(m.outboxPublished))
	for stream := range m.outboxPublished {
		streams = append(streams, stream)
	}
	sort.Strings(streams)
	for _, stream := range streams {
		fmt.Fprintf(out, "hookpilot_worker_outbox_published_total{stream=%q} %d\n", stream, m.outboxPublished[stream])
	}
	fmt.Fprintln(out, "# HELP hookpilot_worker_outbox_publish_errors_total Failed attempts to publish outbox records to Redis Streams.")
	fmt.Fprintln(out, "# TYPE hookpilot_worker_outbox_publish_errors_total counter")
	fmt.Fprintf(out, "hookpilot_worker_outbox_publish_errors_total %d\n", m.outboxPublishErrs)
	fmt.Fprintln(out, "# HELP hookpilot_worker_delivery_attempts_total Completed webhook HTTP attempts by outcome.")
	fmt.Fprintln(out, "# TYPE hookpilot_worker_delivery_attempts_total counter")
	writeLabelCounts(out, "hookpilot_worker_delivery_attempts_total", "outcome", m.attempts)
	fmt.Fprintln(out, "# HELP hookpilot_worker_deliveries_total Completed delivery attempts by resulting delivery state.")
	fmt.Fprintln(out, "# TYPE hookpilot_worker_deliveries_total counter")
	writeLabelCounts(out, "hookpilot_worker_deliveries_total", "result", m.deliveries)
	fmt.Fprintln(out, "# HELP hookpilot_worker_delivery_duration_seconds Webhook attempt duration in seconds.")
	fmt.Fprintln(out, "# TYPE hookpilot_worker_delivery_duration_seconds histogram")
	for i, bucket := range deliveryDurationBuckets {
		fmt.Fprintf(out, "hookpilot_worker_delivery_duration_seconds_bucket{le=%q} %d\n", fmt.Sprint(bucket), m.durationBuckets[i])
	}
	fmt.Fprintf(out, "hookpilot_worker_delivery_duration_seconds_bucket{le=\"+Inf\"} %d\n", m.durationCount)
	fmt.Fprintf(out, "hookpilot_worker_delivery_duration_seconds_sum %g\n", m.durationSum)
	fmt.Fprintf(out, "hookpilot_worker_delivery_duration_seconds_count %d\n", m.durationCount)
}

func writeLabelCounts(out http.ResponseWriter, metric, label string, counts map[string]uint64) {
	values := make([]string, 0, len(counts))
	for value := range counts {
		values = append(values, value)
	}
	sort.Strings(values)
	for _, value := range values {
		fmt.Fprintf(out, "%s{%s=%q} %d\n", metric, label, strings.ReplaceAll(value, `"`, `\"`), counts[value])
	}
}
