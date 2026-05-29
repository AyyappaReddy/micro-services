# Architecture Documentation

This document explains how the microservices system is wired and how requests move across services.

## Components

- API gateway (`api-gateway`) on port `8080`
- UI service (`ui`) on port `8081`
- User service (`user-service`) on port `3001`
- Product service (`product-service`) on port `3002`
- Order service (`order-service`) on port `3003`
- PostgreSQL database (`postgres`) on port `5432`

## Runtime Topology

```mermaid
flowchart LR
  Browser --> Gateway[api-gateway:8080]
  Gateway --> UI[ui:8081]
  Gateway --> User[user-service:3001]
  Gateway --> Product[product-service:3002]
  Gateway --> Order[order-service:3003]
  Order --> User
  Order --> Product
  Order --> DB[(postgres:5432)]
```

## Network and Service Discovery

When using Docker Compose:

- Each service runs in the default Compose network.
- Service-to-service DNS names are the Compose service names.
- `api-gateway` routes browser traffic:
  - `/api/users*` -> `user-service`
  - `/api/products*` -> `product-service`
  - `/api/orders*` -> `order-service`
  - `/*` -> `ui`
- `order-service` resolves dependencies using:
  - `http://user-service:3001`
  - `http://product-service:3002`
- `order-service` stores data in PostgreSQL using:
  - `postgresql://postgres:postgres@postgres:5432/orders_db`

When running locally (without Docker):

- Browser entrypoint is `http://localhost:8080` (`api-gateway`)
- `api-gateway` forwards to localhost services:
  - `http://localhost:8081` (`ui`)
  - `http://localhost:3001` (`user-service`)
  - `http://localhost:3002` (`product-service`)
  - `http://localhost:3003` (`order-service`)
- `order-service` connects to PostgreSQL over:
  - `postgresql://postgres:postgres@localhost:5432/orders_db`

## Order Creation Sequence

```mermaid
sequenceDiagram
  participant C as Browser
  participant G as api-gateway
  participant O as order-service
  participant U as user-service
  participant P as product-service
  participant D as postgres

  C->>G: POST /api/orders { userId, productId }
  G->>O: POST /orders
  O->>U: GET /users/:id
  U-->>O: 200 user or 404
  O->>P: GET /products/:id
  P-->>O: 200 product or 404
  O->>D: INSERT order
  D-->>O: persisted row
  O-->>G: 201 created order or error
  G-->>C: response
```

## Data Ownership

- `user-service` owns user records.
- `product-service` owns product records.
- `order-service` owns order records, enriches them with user/product data at creation time, and persists them in PostgreSQL.
- `api-gateway` owns edge routing only.
- `ui` owns frontend rendering only.

## State and Persistence

Current persistence model:

- `order-service` data persists in PostgreSQL.
- `user-service` and `product-service` still use in-memory arrays.
- User and product IDs reset on restart; order IDs continue in PostgreSQL.

## Logging and Trace Readiness

All services emit structured JSON logs with:

- `timestamp`
- `level`
- `service`
- `message`
- `requestId`
- `traceparent` when present

This makes the stack ready for log aggregation and OpenTelemetry trace correlation.

## Health and Readiness

All services expose:

- `/health` for liveness
- `/ready` for readiness

`order-service` readiness includes a database connectivity check.
`api-gateway` readiness checks downstream `/ready` endpoints.

## Startup Dependencies

In Docker Compose:

- `postgres` starts before `order-service` uses it.
- `order-service` depends on `user-service` and `product-service`.
- `api-gateway` depends on backend services and `ui`.

Note: `depends_on` controls startup ordering, not full runtime readiness.
