package worker

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"encoding/hex"
	"strings"
	"testing"
	"time"
)

func TestDecryptSecretRoundTrip(t *testing.T) {
	key := bytes.Repeat([]byte{0x2a}, 32)
	block, err := aes.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		t.Fatal(err)
	}
	nonce := bytes.Repeat([]byte{0x07}, gcm.NonceSize())
	plaintext := []byte("hookpilot test signing secret")
	sealed := gcm.Seal(nil, nonce, plaintext, nil)
	tagStart := len(sealed) - gcm.Overhead()
	encoded := strings.Join([]string{
		hex.EncodeToString(nonce),
		hex.EncodeToString(sealed[tagStart:]),
		hex.EncodeToString(sealed[:tagStart]),
	}, ":")

	decrypted, err := decryptSecret(hex.EncodeToString(key), encoded)
	if err != nil {
		t.Fatalf("decryptSecret returned error: %v", err)
	}
	if !bytes.Equal(decrypted, plaintext) {
		t.Fatalf("decrypted secret = %q, want %q", decrypted, plaintext)
	}
}

func TestDecryptSecretRejectsInvalidKeyAndCiphertext(t *testing.T) {
	if _, err := decryptSecret("not-hex", "00:00:00"); err == nil {
		t.Fatal("expected invalid key to be rejected")
	}
	if _, err := decryptSecret(strings.Repeat("00", 32), "bad-format"); err == nil {
		t.Fatal("expected invalid ciphertext format to be rejected")
	}
}

func TestSafeHTTPClientRejectsNonHTTPSProductionURL(t *testing.T) {
	if _, err := safeHTTPClient("http://example.com/hook", "production"); err == nil {
		t.Fatal("expected non-HTTPS production URL to be rejected")
	}
}

func TestSafeHTTPClientRejectsPrivateProductionAddress(t *testing.T) {
	if _, err := safeHTTPClient("https://127.0.0.1/hook", "production"); err == nil {
		t.Fatal("expected private production address to be rejected")
	}
}

func TestSafeHTTPClientAllowsLocalDevelopmentHTTP(t *testing.T) {
	client, err := safeHTTPClient("http://localhost:8080/hook", "development")
	if err != nil {
		t.Fatalf("expected local development URL to be allowed: %v", err)
	}
	if client.Timeout <= 0 {
		t.Fatal("expected client timeout to be configured")
	}
}

func TestRetryDelayIsBoundedWithJitter(t *testing.T) {
	delay := retryDelay(1)
	if delay < time.Second || delay > 1250*time.Millisecond {
		t.Fatalf("retryDelay(1) = %s, want between 1s and 1.25s", delay)
	}
}
