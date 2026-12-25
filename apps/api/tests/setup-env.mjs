const e2e = process.env.HOOKPILOT_E2E === "1";

process.env.NODE_ENV ??= e2e ? "development" : "test";
process.env.PORT ??= "4100";
process.env.CLIENT_URL ??= "http://localhost:3000";
process.env.POSTGRES_URI ??= process.env.TEST_POSTGRES_URI ?? "postgresql://test:test@127.0.0.1:5432/hookpilot_test";
process.env.REDIS_URL ??= process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:6379/15";
process.env.JWT_SECRET ??= "test-jwt-secret-that-is-long-enough-for-tests";
process.env.HMAC_SECRET ??= "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
