# Architecture Documentation

This document explains how the microservices system is wired and how requests move across services.

## Components

- UI service (`ui`) on port `8080`
- User service (`user-service`) on port `3001`
- Product service (`product-service`) on port `3002`
- Order service (`order-service`) on port `3003`

## Runtime Topology

```mermaid
flowchart LR
    Browser --> UI[ui:8080]
    UI --> User[user-service:3001]
    UI --> Product[product-service:3002]
    UI --> Order[order-service:3003]
    Order --> User
    Order --> Product
```

## Network and Service Discovery

When using Docker Compose:

- Each service runs in the default Compose network.
- Service-to-service DNS names are the Compose service names.
- `order-service` resolves dependencies using:
  - `http://user-service:3001`
  - `http://product-service:3002`

When running locally (without Docker):

- Services communicate over localhost:
  - `http://localhost:3001`
  - `http://localhost:3002`
  - `http://localhost:3003`

## Order Creation Sequence

```mermaid
sequenceDiagram
    participant C as Client or UI
    participant O as order-service
    participant U as user-service
    participant P as product-service

    C->>O: POST /orders { userId, productId }
    O->>U: GET /users/:id
    U-->>O: 200 user or 404
    O->>P: GET /products/:id
    P-->>O: 200 product or 404
    O-->>C: 201 created order or error
```

## Data Ownership

- `user-service` owns user records.
- `product-service` owns product records.
- `order-service` owns order records and enriches them with user/product data at creation time.
- `ui` does not store data; it only reads/writes through APIs.

## State and Persistence

All services use in-memory arrays. Effects:

- Data is reset on restart.
- IDs are generated in process memory and start from 1 after restart.
- The architecture is ideal for demos and local learning, not production durability.

## Cross-Origin Requests

`user-service`, `product-service`, and `order-service` set permissive CORS headers:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type`

This allows the browser UI on port `8080` to call APIs on ports `3001` to `3003`.

## Startup Dependencies

In Docker Compose:

- `order-service` has `depends_on` for `user-service` and `product-service`.
- `ui` has `depends_on` for all API services.

Note: `depends_on` controls startup ordering, not readiness. If a dependent service is still initializing, first calls may fail until services are fully available.
