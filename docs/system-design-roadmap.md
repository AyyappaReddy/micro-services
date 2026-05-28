# System Design Roadmap

This document describes how to evolve the current microservices demo into a stronger learning platform for system design, infrastructure design, and observability.

## Current State

The repository now has these baseline capabilities:

- `order-service` persists orders in PostgreSQL
- `user-service` and `product-service` still use in-memory storage
- `api-gateway` provides a dedicated edge routing layer
- `ui` is frontend-only and runs behind the gateway
- all services expose `/health` and `/ready`
- all services emit structured JSON logs
- request IDs and `traceparent` headers are propagated across service calls

This is a good intermediate state because it introduces persistence and edge routing without making the system too complex too early.

## Recommended Evolution Path

### Phase 1: Persistence Boundaries

Goals:

- Keep one real database-backed service first
- Learn service ownership and schema boundaries
- Understand sync call chains and write paths

What to do next:

- keep `orders` in PostgreSQL
- later move `users` and `products` into their own dedicated databases or schemas
- avoid one shared database across all services if the learning goal is service autonomy

Suggested rule:

- each service owns its own schema and migration history
- cross-service reads happen over APIs or events, not by direct table joins across services

## Phase 2: Application Gateway

The dedicated gateway already exposes one browser-facing API surface:

- `/api/users`
- `/api/products`
- `/api/orders`

For a more advanced gateway design, evolve the current gateway or replace it with:

- NGINX
- Kong
- Traefik
- Azure Application Gateway / API Management
- Kubernetes Ingress + gateway controller

Gateway responsibilities:

- single external entrypoint
- TLS termination
- path-based and host-based routing
- authentication and token validation
- request throttling and rate limiting
- web application firewall rules
- centralized access logs
- propagation of tracing headers

A common target design looks like this:

```mermaid
flowchart LR
    Browser --> Gateway[Application Gateway]
    Gateway --> UI[ui]
    Gateway --> User[user-service]
    Gateway --> Product[product-service]
    Gateway --> Order[order-service]
    Order --> User
    Order --> Product
    Order --> DB[(PostgreSQL)]
```

## Phase 3: Logging

Current logging is structured JSON to stdout. That is the correct starting point.

Why this matters:

- container platforms can scrape stdout easily
- centralized log platforms work best with structured fields
- request IDs make cross-service debugging much easier

Next step options:

- Loki + Promtail + Grafana
- Elasticsearch/OpenSearch + Fluent Bit + Kibana/OpenSearch Dashboards
- cloud-native logging services

Recommended log fields:

- `timestamp`
- `level`
- `service`
- `message`
- `requestId`
- `traceparent`
- `path`
- `method`
- `statusCode`
- `durationMs`

## Phase 4: Tracing

The services already preserve `traceparent`, which is the right preparation step.

Next implementation path:

- instrument services with OpenTelemetry SDK
- export traces to an OpenTelemetry Collector
- send traces to Jaeger, Tempo, Zipkin, or a cloud backend

Target flow:

```mermaid
flowchart LR
    Browser --> Gateway
    Gateway --> UI
    UI --> Order
    Order --> User
    Order --> Product
    Order --> OTEL[OpenTelemetry Collector]
    User --> OTEL
    Product --> OTEL
    UI --> OTEL
```

What tracing will teach you:

- end-to-end latency breakdown
- synchronous call chain cost
- dependency hot spots
- failure localization across services

## Phase 5: Metrics and Monitoring

Add:

- Prometheus metrics endpoints
- dashboards in Grafana
- alerts on latency, error rate, and saturation

Suggested first metrics:

- request count by route and status
- request latency histogram
- database query latency
- database connection pool usage
- downstream dependency failure count

Suggested first alerts:

- elevated `5xx` rate on `order-service`
- increased p95 order creation latency
- PostgreSQL unavailable
- gateway `502` spike

## Phase 6: Async Architecture

Once synchronous design is understood, introduce event-driven patterns.

Examples:

- order created events
- product inventory reservations
- notification workflows

Possible tooling:

- RabbitMQ
- Kafka
- Azure Service Bus

This helps teach:

- eventual consistency
- idempotency
- outbox pattern
- saga/workflow design

## Recommended Infrastructure Learning Sequence

1. Docker Compose with Postgres, logs, and health probes
2. Dedicated gateway (already implemented) and reverse-proxy hardening
3. OpenTelemetry Collector + tracing backend
4. Prometheus + Grafana
5. Centralized log aggregation
6. Kubernetes deployment with ingress and autoscaling

## Practical Gateway Pattern For This App

For this specific application, the gateway should own:

- `/` -> UI static app
- `/api/users` -> `user-service`
- `/api/products` -> `product-service`
- `/api/orders` -> `order-service`

Benefits:

- browser never needs service-specific hostnames
- CORS complexity is reduced
- auth and rate limiting can be added in one place
- traffic policy stays out of business services

## Important Design Guidance

Keep the learning surface intentional:

- do not add every platform concern at once
- introduce one new infrastructure concern per phase
- measure before optimizing
- keep service responsibilities narrow
- prefer explicit boundaries over hidden shared dependencies
