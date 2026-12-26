package worker

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/PranayDhanke/hookpilot/internal/infrastructure/db/queries"
	"github.com/jackc/pgx/v5"
	"github.com/redis/go-redis/v9"
)

type webhookEnvelope struct {
	EventID    string          `json:"event_id"`
	EventType  string          `json:"event_type"`
	CreatedAt  time.Time       `json:"created_at"`
	OccurredAt *time.Time      `json:"occurred_at,omitempty"`
	Payload    json.RawMessage `json:"payload"`
}

func (w *Worker) finishAttempt(ctx context.Context, id string, number int, started time.Time, status *int, code, message string, retryable bool) error {
	duration := time.Since(started).Milliseconds()
	outcome := "http_error"

	if code == "" {
		outcome = "succeeded"
	} else if code == "timeout" {
		outcome = "timeout"
	} else if code == "connection_error" {
		outcome = "connection_error"
	}

	tx, err := w.db.Begin(ctx)

	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	_, err = tx.Exec(ctx, queries.InsertDeliveryAttempt, id, number, started, status, duration, outcome, code, message, truncate(message, 1000))
	if err != nil {
		return fmt.Errorf("insert attempt: %w", err)

	}
	if code == "" {
		_, err = tx.Exec(ctx, queries.MarkDeliverySucceeded, id)
	} else if retryable && number < 5 {
		delay := retryDelay(number)
		_, err = tx.Exec(ctx, queries.ScheduleDeliveryRetry, id, delay.Milliseconds(), code, truncate(message, 1000))
	} else {
		_, err = tx.Exec(ctx, queries.MarkDeliveryFailed, id, code, truncate(message, 1000))
		if err == nil {
			_, err = tx.Exec(ctx, queries.InsertDeadLetterOutbox, id, code)
		}
	}

	if err != nil {
		return fmt.Errorf("update delivery: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return err
	}
	result := "permanently_failed"
	if code == "" {
		result = "delivered"
	} else if retryable && number < 5 {
		result = "retry_scheduled"
	}
	w.metrics.recordAttempt(outcome, result, time.Since(started).Seconds())
	return nil
}

func truncate(s string, max int) string {
	if len(s) > max {
		return s[:max]
	}
	return s
}

func (w *Worker) runConsumer(ctx context.Context) {
	for ctx.Err() == nil {
		pending, _, pendingErr := w.redis.XAutoClaim(ctx, &redis.XAutoClaimArgs{Stream: w.cfg.Stream.Name, Group: w.cfg.Stream.ConsumerGroup, Consumer: w.cfg.App.WorkerID, MinIdle: time.Minute, Start: "0-0", Count: 20}).Result()
		if pendingErr != nil && !errors.Is(pendingErr, redis.Nil) {
			w.logger.Error("claim pending stream entries failed", "error", pendingErr)
		}
		for _, msg := range pending {
			w.handleMessage(ctx, msg)
		}
		entries, err := w.redis.XReadGroup(ctx, &redis.XReadGroupArgs{Group: w.cfg.Stream.ConsumerGroup, Consumer: w.cfg.App.WorkerID, Streams: []string{w.cfg.Stream.Name, ">"}, Count: 20, Block: 2 * time.Second}).Result()
		if err != nil {
			if errors.Is(err, redis.Nil) || ctx.Err() != nil {
				continue
			}
			w.logger.Error("read delivery stream failed", "error", err)
			sleep(ctx, time.Second)
			continue
		}
		for _, stream := range entries {
			for _, msg := range stream.Messages {
				w.handleMessage(ctx, msg)
			}
		}
	}
}

func (w *Worker) handleMessage(ctx context.Context, msg redis.XMessage) {
	id, _ := msg.Values["delivery_id"].(string)
	if id == "" {
		w.logger.Error("stream entry has no delivery id", "stream_entry_id", msg.ID)
		_ = w.redis.XAck(ctx, w.cfg.Stream.Name, w.cfg.Stream.ConsumerGroup, msg.ID).Err()
		return
	}
	if err := w.processDelivery(ctx, id); err != nil {
		w.logger.Error("delivery processing failed", "delivery_id", id, "error", err)
		return
	}
	if err := w.redis.XAck(ctx, w.cfg.Stream.Name, w.cfg.Stream.ConsumerGroup, msg.ID).Err(); err != nil {
		w.logger.Error("ack stream entry failed", "stream_entry_id", msg.ID, "error", err)
	}
}

func (w *Worker) processDelivery(ctx context.Context, deliveryID string) error {
	var attempt int
	err := w.db.QueryRow(ctx, queries.ClaimDelivery, deliveryID).Scan(&attempt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		return fmt.Errorf("claim delivery: %w", err)
	}
	started := time.Now()
	var env webhookEnvelope
	var destinationURL, encrypted string
	err = w.db.QueryRow(ctx, queries.LoadDelivery, deliveryID).Scan(&env.EventID, &env.EventType, &env.Payload, &env.CreatedAt, &env.OccurredAt, &destinationURL, &encrypted)
	if err != nil {
		return w.finishAttempt(ctx, deliveryID, attempt, started, nil, "destination_unavailable", err.Error(), false)
	}
	secret, err := decryptSecret(w.cfg.Security.HMACSecret, encrypted)
	if err != nil {
		return w.finishAttempt(ctx, deliveryID, attempt, started, nil, "secret_decryption_failed", "destination signing secret could not be decrypted", false)
	}
	body, err := json.Marshal(env)
	if err != nil {
		return w.finishAttempt(ctx, deliveryID, attempt, started, nil, "payload_invalid", err.Error(), false)
	}
	timestamp := fmt.Sprint(time.Now().Unix())
	mac := hmac.New(sha256.New, secret)
	_, _ = mac.Write([]byte(timestamp + "."))
	_, _ = mac.Write(body)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, destinationURL, bytes.NewReader(body))
	if err != nil {
		return w.finishAttempt(ctx, deliveryID, attempt, started, nil, "destination_url_invalid", err.Error(), false)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-HookPilot-Event-ID", env.EventID)
	req.Header.Set("X-HookPilot-Delivery-ID", deliveryID)
	req.Header.Set("X-HookPilot-Event-Type", env.EventType)
	req.Header.Set("X-HookPilot-Timestamp", timestamp)
	req.Header.Set("X-HookPilot-Signature", "v1="+hex.EncodeToString(mac.Sum(nil)))
	client, err := safeHTTPClient(destinationURL, w.cfg.App.Env)
	if err != nil {
		return w.finishAttempt(ctx, deliveryID, attempt, started, nil, "destination_url_blocked", err.Error(), false)
	}
	resp, reqErr := client.Do(req)
	if reqErr != nil {
		code := "connection_error"
		if errors.Is(reqErr, context.DeadlineExceeded) {
			code = "timeout"
		}
		return w.finishAttempt(ctx, deliveryID, attempt, started, nil, code, reqErr.Error(), true)
	}
	defer resp.Body.Close()
	excerpt, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
	status := resp.StatusCode
	if status >= 200 && status < 300 {
		return w.finishAttempt(ctx, deliveryID, attempt, started, &status, "", string(excerpt), false)
	}
	transient := status == 408 || status == 429 || status >= 500
	return w.finishAttempt(ctx, deliveryID, attempt, started, &status, fmt.Sprintf("http_%d", status), string(excerpt), transient)
}

// ssrfSafe transport resolves the host once per request and dials only a public address,
// preventing both private-network requests and DNS rebinding between validation and connect.
func safeHTTPClient(raw, nodeEnv string) (*http.Client, error) {
	u, err := url.Parse(raw)
	if err != nil {
		return nil, err
	}
	localDev := nodeEnv == "development" && (strings.EqualFold(u.Hostname(), "localhost") || u.Hostname() == "127.0.0.1" || u.Hostname() == "::1")
	if (u.Scheme != "https" && !localDev) || u.Hostname() == "" || u.User != nil {
		return nil, errors.New("destination URL must use HTTPS and cannot contain credentials")
	}
	if localDev {
		return &http.Client{Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}, nil
	}
	ips, err := net.DefaultResolver.LookupIPAddr(context.Background(), u.Hostname())
	if err != nil || len(ips) == 0 {
		return nil, errors.New("destination host did not resolve")
	}
	for _, ip := range ips {
		if ip.IP.IsPrivate() || ip.IP.IsLoopback() || ip.IP.IsLinkLocalUnicast() || ip.IP.IsLinkLocalMulticast() || ip.IP.IsUnspecified() || ip.IP.IsMulticast() {
			return nil, errors.New("destination resolves to a non-public IP address")
		}
	}
	port := u.Port()
	if port == "" {
		if u.Scheme == "https" {
			port = "443"
		} else {
			port = "80"
		}
	}
	transport := &http.Transport{DialContext: func(ctx context.Context, network, _ string) (net.Conn, error) {
		var last error
		for _, ip := range ips {
			conn, e := (&net.Dialer{Timeout: 5 * time.Second}).DialContext(ctx, network, net.JoinHostPort(ip.IP.String(), port))
			if e == nil {
				return conn, nil
			}
			last = e
		}
		return nil, last
	}}
	return &http.Client{Transport: transport, Timeout: 15 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}, nil
}

func decryptSecret(keyHex, value string) ([]byte, error) {
	key, err := hex.DecodeString(keyHex)
	if err != nil || len(key) != 32 {
		return nil, errors.New("invalid HMAC_SECRET")
	}
	parts := strings.Split(value, ":")
	if len(parts) != 3 {
		return nil, errors.New("invalid encrypted secret format")
	}
	iv, e1 := hex.DecodeString(parts[0])
	tag, e2 := hex.DecodeString(parts[1])
	ciphertext, e3 := hex.DecodeString(parts[2])
	if e1 != nil || e2 != nil || e3 != nil {
		return nil, errors.New("invalid encrypted secret encoding")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	if len(iv) != gcm.NonceSize() || len(tag) != gcm.Overhead() {
		return nil, errors.New("invalid encrypted secret dimensions")
	}
	return gcm.Open(nil, iv, append(ciphertext, tag...), nil)
}
