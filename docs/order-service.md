# order-service Documentation

## Purpose

`order-service` creates and exposes orders. It validates referenced user and product IDs by calling the corresponding downstream microservices.

## Technology

- Node.js
- Express
- node-fetch (for service-to-service HTTP calls)
- PostgreSQL via `pg`

## Port

- Default: `3003`
- Configurable with `PORT`

## Dependencies

- `DATABASE_URL`
  - Docker Compose default: `postgresql://postgres:postgres@postgres:5432/orders_db`
  - Local default fallback: `postgresql://postgres:postgres@localhost:5432/orders_db`
- `USER_SERVICE_URL`
  - Docker Compose default: `http://user-service:3001`
  - Local default fallback: `http://localhost:3001`
- `PRODUCT_SERVICE_URL`
  - Docker Compose default: `http://product-service:3002`
  - Local default fallback: `http://localhost:3002`
- `WEBHOOK_URL` (optional, default disabled)
- `WEBHOOK_AUTH_TOKEN` (optional bearer token)
- `WEBHOOK_MAX_RETRIES` (default `3`)

## Data Model

Order object:

```json
{
  "id": 1,
  "userId": 1,
  "userName": "Alice",
  "productId": 2,
  "productName": "Monitor",
  "price": 299,
  "createdAt": "2026-05-27T00:00:00.000Z"
}
```

Orders are stored in PostgreSQL and persist across service restarts.

## Endpoints

### GET /health

Liveness endpoint.

- Success: `200 OK`

### GET /ready

Readiness endpoint.

- Success: `200 OK` when database connectivity succeeds
- Failure: `503 Service Unavailable` when database is unavailable

### GET /orders

Returns all orders.

- Success: `200 OK`
- Response: array of orders

### GET /orders/:id

Returns one order by numeric id.

- Success: `200 OK`
- Not found: `404 Not Found` with `{ "error": "Order not found" }`

### GET /events/queue-depth

Returns async event queue status for webhook delivery.

- Success: `200 OK`

Response example:

```json
{
  "service": "order-service",
  "queueDepth": 0,
  "webhookEnabled": false
}
```

### POST /orders

Creates a new order after validating user and product references.

Request body:

```json
{
  "userId": 1,
  "productId": 2
}
```

Required headers:

- `Idempotency-Key`: unique key for safe retries

Validation and behavior:

1. Returns `400` if `userId` or `productId` is missing
2. Calls `GET /users/:id` on `user-service`
3. Calls `GET /products/:id` on `product-service`
4. Returns `404` if either resource does not exist
5. Returns `201` with created order when valid
6. Replays previous response when `Idempotency-Key` is reused with same payload
7. Returns `409` if the same key is reused with a different payload
8. Returns `500` if dependent services are unreachable

Possible errors:

- `{ "error": "userId and productId are required" }`
- `{ "error": "idempotency-key header is required" }`
- `{ "error": "User <id> not found" }`
- `{ "error": "Product <id> not found" }`
- `{ "error": "idempotency-key reused with different payload" }`
- `{ "error": "Could not reach dependent service", "details": "..." }`

## Async Webhook Delivery

When an order is created, the service enqueues an `order.created` event and a background worker attempts to deliver it to `WEBHOOK_URL`.

Behavior:

- Best-effort async delivery
- Retries up to `WEBHOOK_MAX_RETRIES`
- Adds headers:
  - `X-Event-Type: order.created`
  - `X-Request-Id`
  - `Authorization: Bearer ...` when `WEBHOOK_AUTH_TOKEN` is set

## CORS

Supports:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type, X-Request-Id, traceparent, Idempotency-Key`

## Logging

The service emits structured JSON logs for:

- startup
- request completion
- database retry events
- order creation events
- request failures

Every request carries or generates an `X-Request-Id`. If a `traceparent` header exists, it is forwarded to downstream services and included in logs.

## Run Locally

```bash
cd order-service
npm install
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/orders_db USER_SERVICE_URL=http://localhost:3001 PRODUCT_SERVICE_URL=http://localhost:3002 npm start
```

Windows PowerShell alternative:

```powershell
$env:USER_SERVICE_URL="http://localhost:3001"
$env:PRODUCT_SERVICE_URL="http://localhost:3002"
$env:DATABASE_URL="postgresql://postgres:postgres@localhost:5432/orders_db"
npm start
```

## Docker

Docker image runs:

```bash
node index.js
```

Port mapping in Compose:

- host `3003` -> container `3003`

## Limitations

- Event queue is in-memory and not durable across restarts
- No circuit breaker for downstream calls
- No update/delete endpoints
