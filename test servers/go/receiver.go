package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"
)

func main() {
	secret := os.Getenv("DESTINATION_SIGNING_SECRET")
	if secret == "" {
		log.Fatal("Set DESTINATION_SIGNING_SECRET to the secret shown when creating the HookPilot destination")
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "server": "webhook-receiver"})
	})
	mux.HandleFunc("POST /webhooks", func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
		if err != nil {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "payload_too_large"})
			return
		}

		timestamp := r.Header.Get("X-HookPilot-Timestamp")
		unixTimestamp, err := strconv.ParseInt(timestamp, 10, 64)
		unixTime := time.Unix(unixTimestamp, 0)
		if err != nil || time.Since(unixTime).Abs() > 5*time.Minute {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid_or_expired_timestamp"})
			return
		}

		signature := strings.TrimPrefix(r.Header.Get("X-HookPilot-Signature"), "v1=")
		supplied, err := hex.DecodeString(signature)
		mac := hmac.New(sha256.New, []byte(secret))
		_, _ = mac.Write([]byte(timestamp + "."))
		_, _ = mac.Write(body)
		if err != nil || !hmac.Equal(supplied, mac.Sum(nil)) {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid_signature"})
			return
		}

		var event map[string]any
		if err := json.Unmarshal(body, &event); err != nil || event == nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_json_object"})
			return
		}

		log.Printf("received event_id=%s delivery_id=%s event_type=%s body=%s",
			r.Header.Get("X-HookPilot-Event-ID"),
			r.Header.Get("X-HookPilot-Delivery-ID"),
			r.Header.Get("X-HookPilot-Event-Type"),
			strings.TrimSpace(string(body)),
		)
		writeJSON(w, http.StatusAccepted, map[string]any{"received": true, "event": event})
	})

	address := os.Getenv("GO_ADDR")
	if address == "" {
		address = ":8081"
	}
	log.Printf("Webhook receiver listening on %s", address)
	log.Fatal(http.ListenAndServe(address, mux))
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
