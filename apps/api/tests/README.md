# API tests

Run unit and HTTP integration tests from `apps/api`:

```sh
npm test
```

Type-check the test files with `npm run test:types`.

The test runner supplies local-only placeholder configuration when variables are unset. The HTTP integration checks cover the Express stack and API-key rejection without connecting to PostgreSQL or Redis.

Run the event-ingestion load test against a dedicated test environment:

```sh
LOAD_API_URL=http://localhost:3000 LOAD_API_KEY=hp_test_example npm run test:load
```

`LOAD_REQUESTS` defaults to 200 and `LOAD_CONCURRENCY` defaults to 10. The test creates real events in the target environment, so use a disposable development environment. Only HTTP 202 is counted as a successful new publish.

Run the full Node-to-Go delivery path against disposable PostgreSQL and Redis containers:

```sh
docker compose -f tests/e2e/compose.yaml up -d --wait
TEST_POSTGRES_URI=postgresql://hookpilot_test:hookpilot_test@127.0.0.1:55432/hookpilot_e2e_test \
TEST_REDIS_URL=redis://127.0.0.1:56379/0 npm run test:e2e
docker compose -f tests/e2e/compose.yaml down -v
```

The E2E test applies the API migrations, seeds and removes its own uniquely named records, starts the API and Go worker, and verifies the webhook body, HMAC signature, delivery status, and outbox status. It then stops Go, publishes another event, confirms that the outbox row remains pending, restarts Go, and verifies recovery. `TEST_POSTGRES_URI` must name a database containing `test` or `e2e`; never point this test at a development or production database.

The Go toolchain must be installed on the host because the E2E test builds and launches the worker executable directly.
