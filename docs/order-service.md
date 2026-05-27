# order-service Documentation

## Purpose

`order-service` creates and exposes orders. It validates referenced user and product IDs by calling the corresponding downstream microservices.

## Technology

- Node.js
- Express
- node-fetch (for service-to-service HTTP calls)

## Port

- Default: `3003`
- Configurable with `PORT`

## Dependencies

- `USER_SERVICE_URL`
  - Docker Compose default: `http://user-service:3001`
  - Local default fallback: `http://localhost:3001`
- `PRODUCT_SERVICE_URL`
  - Docker Compose default: `http://product-service:3002`
  - Local default fallback: `http://localhost:3002`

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

Orders are stored in memory and reset on restart.

## Endpoints

### GET /orders

Returns all orders.

- Success: `200 OK`
- Response: array of orders

### GET /orders/:id

Returns one order by numeric id.

- Success: `200 OK`
- Not found: `404 Not Found` with `{ "error": "Order not found" }`

### POST /orders

Creates a new order after validating user and product references.

Request body:

```json
{
  "userId": 1,
  "productId": 2
}
```

Validation and behavior:

1. Returns `400` if `userId` or `productId` is missing
2. Calls `GET /users/:id` on `user-service`
3. Calls `GET /products/:id` on `product-service`
4. Returns `404` if either resource does not exist
5. Returns `201` with created order when valid
6. Returns `500` if dependent services are unreachable

Possible errors:

- `{ "error": "userId and productId are required" }`
- `{ "error": "User <id> not found" }`
- `{ "error": "Product <id> not found" }`
- `{ "error": "Could not reach dependent service", "details": "..." }`

## CORS

Supports:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type`

## Run Locally

```bash
cd order-service
npm install
USER_SERVICE_URL=http://localhost:3001 PRODUCT_SERVICE_URL=http://localhost:3002 npm start
```

Windows PowerShell alternative:

```powershell
$env:USER_SERVICE_URL="http://localhost:3001"
$env:PRODUCT_SERVICE_URL="http://localhost:3002"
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

- No persistence layer
- No retries, timeout tuning, or circuit breaker for downstream calls
- No update/delete endpoints
