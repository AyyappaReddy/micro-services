# System Design Roadmap

This document describes the application-level evolution path for this microservices demo.

Infrastructure concerns (DNS, TLS, load balancers, cloud networking, autoscaling, Kubernetes) are intentionally managed during deployment. This roadmap focuses on service behavior, API contracts, reliability patterns, and data flow.

For deployment topology and cloud service mapping, see [Cloud Deployment Architecture Blueprint](./cloud-deployment-architecture.md).

## Current State (Implemented)

The repository now includes these application-level capabilities:

- `api-gateway` as single API entrypoint for browser traffic
- gateway rate limiting on `/api/*`
- gateway in-memory caching for `GET /api/products*`
- request ID and `traceparent` propagation across services
- retry behavior at gateway for idempotent read calls
- `order-service` persistence in PostgreSQL
- idempotent `POST /orders` with `Idempotency-Key`
- in-memory async event queue in `order-service`
- webhook delivery with retries for `order.created` events
- `/health` and `/ready` endpoints on all services
- structured JSON logging across services

These changes already cover major concepts such as API gateways, rate limiting, caching, idempotency, async processing, and webhook integration.

## Concept Coverage Snapshot

Concepts currently demonstrated in code:

- Client-server architecture
- APIs and REST APIs
- HTTP request/response behavior
- Proxy and API gateway routing
- Databases (SQL/PostgreSQL)
- SQL usage patterns
- Caching
- Microservices
- Message queue pattern (application-level queue semantics)
- Rate limiting
- Webhooks
- Idempotency

Concepts partially demonstrated (good next depth areas):

- Latency optimization and budgets
- Database indexing strategy
- Replication and horizontal scale behavior
- CAP tradeoffs in failure scenarios

## Updated Evolution Path

### Phase 1: Strengthen Already-Added App Patterns

Goal: harden the newly implemented patterns without introducing infrastructure dependencies.

Add next:

- gateway timeout budgets per upstream route
- explicit retry backoff strategy for safe operations
- better cache controls (TTL by endpoint, stale-while-revalidate behavior)
- rate limit policies by route criticality

Learning outcomes:

- latency and reliability tuning at API layer
- edge policy design for shared microservice backends

### Phase 2: Durable Async Processing

Goal: evolve from in-memory queue to durable event workflow.

Add next:

- transactional outbox table in `order-service`
- outbox poller worker process
- delivery status tracking (`pending`, `delivered`, `failed`)
- dead-letter handling for permanently failed webhook deliveries

Learning outcomes:

- eventual consistency
- reliable event publication
- failure recovery design

### Phase 3: Data Ownership and Read Models

Goal: deepen database design concepts in application code.

Add next:

- persist `user-service` and `product-service` (separate schemas or stores)
- add indexes for query-heavy lookup paths
- add denormalized order summary read model
- keep service boundary rule: no cross-service direct table joins

Learning outcomes:

- SQL schema ownership
- indexing and read optimization
- denormalization tradeoffs

### Phase 4: API Evolution and Integration Style

Goal: compare API styles and integration contracts.

Add next:

- optional GraphQL read gateway for aggregated read paths
- API versioning policy (`/api/v1`, `/api/v2`)
- webhook signature verification strategy
- pagination, filtering, and sort contracts

Learning outcomes:

- REST vs GraphQL tradeoffs
- API compatibility management
- external integration contract design

### Phase 5: Realtime and User-Facing Consistency

Goal: demonstrate push-based updates and consistency behavior in UI.

Add next:

- WebSocket channel for order status updates
- client reconciliation logic for async state changes
- idempotent UI retry flows for create operations

Learning outcomes:

- pull vs push architecture decisions
- eventual consistency in user experience

### Phase 6: Observability as Application Feedback Loop

Goal: make app-level behavior measurable before infra scaling.

Add next:

- request latency histograms and route-level counters
- queue depth and webhook retry metrics
- idempotency hit/miss/conflict metrics
- error budget signals (`5xx`, timeout, dependency failure rates)

Learning outcomes:

- SLI/SLO thinking tied to API behavior
- bottleneck localization and regression detection

## Practical Learning Checklist (App-Level)

Use this order to keep complexity manageable:

1. Harden gateway policies (timeouts, retries, cache controls)
2. Make async events durable (outbox + delivery tracking)
3. Persist all services with clear data ownership
4. Add indexing and denormalized read models
5. Add API versioning and optional GraphQL read path
6. Add WebSockets for realtime UX
7. Add app-level metrics for reliability and performance

## Design Guidance

- Keep service responsibilities narrow and explicit.
- Favor deterministic API contracts over hidden coupling.
- Treat retries as part of API design, not a transport afterthought.
- Keep idempotency keys and event identities first-class data.
- Validate behavior under duplicate requests and partial failures.
