# Worker tests

Run all fast tests from `apps/worker` (integration checks skip without service URLs):

```sh
go test ./...
```

Integration checks require disposable PostgreSQL and Redis instances. Set `TEST_POSTGRES_URI` and `TEST_REDIS_URL`; without them, the integration check is skipped. It verifies service connectivity and a Redis Streams consumer-group publish/read/ack round trip.

Run the opt-in Redis Streams load benchmark with:

```sh
TEST_REDIS_URL=redis://localhost:6379/0 go test -tags=load -run '^$' -bench=RedisStreamRoundTrip -benchmem ./tests/load
```

The benchmark measures Redis Streams round-trip throughput only. It does not represent full webhook delivery throughput because it does not include PostgreSQL writes or destination HTTP requests.
