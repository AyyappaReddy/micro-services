# Application Changelog: System Design Enhancements

This changelog tracks application-level changes added to support system design learning goals, focused on API behavior and service interaction patterns.

## 2026-05-28 V0.0.3

### 1) API gateway rate limiting

- Added a per-IP, per-route fixed-window rate limiter in `api-gateway`.
- Added standard response headers:
  - `X-RateLimit-Limit`
  - `X-RateLimit-Remaining`
  - `X-RateLimit-Reset`
  - `Retry-After` on limit breaches

Why this was added:
- Demonstrates **rate limiting** as a gateway policy.
- Shows how to protect downstream services from traffic spikes.
- Teaches edge-level protection and API fairness controls.

Mapped concepts:
- Rate Limiting
- API Gateways
- Latency (through load shedding under pressure)

### 2) Product read caching at gateway

- Added in-memory TTL cache for `GET /api/products*` responses.
- Added `X-Cache: HIT|MISS` header to observe cache behavior.
- Cache is invalidated when non-GET requests hit product routes.

Why this was added:
- Demonstrates **caching** in a read-heavy API path.
- Shows cache freshness tradeoff vs lower response time.
- Teaches where to place cache in front of service dependencies.

Mapped concepts:
- Caching
- API Gateways
- Latency

### 3) Idempotent order creation

- `order-service` now requires `Idempotency-Key` on `POST /orders`.
- Added `idempotency_keys` table in PostgreSQL.
- Repeated requests with same key and same payload replay prior response.
- Reusing the same key with a different payload returns `409`.

Why this was added:
- Demonstrates **idempotency** for safe retries.
- Prevents duplicate orders from client retries/timeouts.
- Teaches request-deduplication backed by persistent storage.

Mapped concepts:
- Idempotency
- SQL data modeling (request key table)
- API reliability under retries

### 4) Async event queue + webhook delivery

- Added in-memory event queue in `order-service`.
- On successful order creation, emits `order.created` event to queue.
- Background worker processes queue and delivers webhook to `WEBHOOK_URL`.
- Retry behavior added with configurable max retries.
- Added diagnostic endpoint: `GET /events/queue-depth`.

Why this was added:
- Demonstrates **asynchronous processing** and queue-backed workflow.
- Demonstrates **webhooks** as external integration pattern.
- Teaches retriable delivery and eventual side effects.

Mapped concepts:
- Message Queues (application-level queue semantics)
- Webhooks
- Microservices integration patterns

### 5) UI support for idempotent API usage

- UI now sends `Idempotency-Key` automatically when placing an order.

Why this was added:
- Demonstrates client responsibility for idempotent create operations.
- Keeps dashboard behavior aligned with production API contract.

Mapped concepts:
- APIs
- REST API contract design
- Idempotency

### 6) HTTPS enabled at API gateway

- Added TLS termination directly in `api-gateway`.
- Added HTTPS mode controls:
  - `HTTPS_ENABLED`
  - `HTTPS_PORT`
  - `HTTP_TO_HTTPS_REDIRECT`
  - `HTTPS_CERT_PATH`
  - `HTTPS_KEY_PATH`
- Added HTTP-to-HTTPS redirect server for local/dev traffic on `:8080`.
- Added fallback self-signed certificate generation when cert/key paths are not supplied.

Why this was added:
- Demonstrates moving from plaintext HTTP to encrypted HTTPS communication.
- Teaches transport security concepts at edge gateway layer.
- Keeps local development simple while allowing custom cert injection.

Mapped concepts:
- HTTP/HTTPS
- Proxy / Reverse Proxy
- API Gateways
- Security at service edge

### 7) Runtime and documentation updates for HTTPS access

- Updated Docker Compose gateway configuration to expose `8443` and run HTTPS by default.
- Updated quick-start and curl examples to use `https://localhost:8443`.
- Added notes for self-signed local certificate behavior and `curl -k` usage.

Why this was added:
- Ensures runtime configuration and docs match the new secure default path.
- Reduces onboarding friction by keeping commands aligned with actual gateway behavior.

Mapped concepts:
- Client-server secure transport
- API consumption over TLS
- Operational documentation hygiene

## Notes and Limits

- Rate limiting and cache are in-memory: good for local learning, not distributed.
- Event queue is in-memory: restart clears queued events.
- For production-grade behavior, move these to shared infrastructure:
  - Redis for distributed rate limits and cache
  - RabbitMQ/Kafka/SQS for durable queues
  - Dedicated webhook outbox table and worker deployment
