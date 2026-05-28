# product-service Documentation

## Purpose

`product-service` manages products used by the UI and validated by `order-service` during order creation.

## Technology

- Node.js
- Express

## Port

- Default: `3002`
- Configurable with `PORT`

## Data Model

Product object:

```json
{
  "id": 1,
  "name": "Laptop",
  "price": 999
}
```

Seed data at startup:

- Laptop ($999)
- Monitor ($299)
- Keyboard ($79)

## Endpoints

### GET /health

Liveness endpoint.

- Success: `200 OK`

### GET /ready

Readiness endpoint.

- Success: `200 OK`

### GET /products

Returns all products.

- Success: `200 OK`
- Response: array of products

### GET /products/:id

Returns one product by numeric id.

- Success: `200 OK`
- Not found: `404 Not Found` with `{ "error": "Product not found" }`

### POST /products

Creates a new product.

Request body:

```json
{
  "name": "Mouse",
  "price": 49
}
```

Responses:

- Success: `201 Created` with created product object
- Validation error: `400 Bad Request` with `{ "error": "name and price are required" }`

## CORS

Supports:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type, X-Request-Id, traceparent`

## Logging

The service emits structured JSON logs for:

- service startup
- request completion
- product creation events

Every request carries or generates an `X-Request-Id`. If a `traceparent` header is present, it is included in logs so traces can be correlated later.

## Run Locally

```bash
cd product-service
npm install
npm start
```

## Docker

Docker image runs:

```bash
node index.js
```

Port mapping in Compose:

- host `3002` -> container `3002`

## Limitations

- No persistence layer
- No update/delete endpoints
- `price` accepts any numeric value supplied by client
