# api-gateway Documentation

## Purpose

`api-gateway` is the dedicated edge service for this application.

It provides:

- one public entrypoint for browser and API clients
- path-based routing to backend services
- request ID and trace header propagation
- structured access logging
- liveness and readiness endpoints

## Technology

- Node.js
- Express
- node-fetch

## Port

- Default: `8080`
- Configurable with `PORT`

## Routing Rules

- `/api/users*` -> `user-service`
- `/api/products*` -> `product-service`
- `/api/orders*` -> `order-service`
- `/*` -> `ui`

## Environment Variables

- `USER_SERVICE_URL` (default `http://localhost:3001`)
- `PRODUCT_SERVICE_URL` (default `http://localhost:3002`)
- `ORDER_SERVICE_URL` (default `http://localhost:3003`)
- `UI_SERVICE_URL` (default `http://localhost:8081`)

## Health Endpoints

- `GET /health`
- `GET /ready`

`/ready` checks downstream `/ready` endpoints and returns `503` if any dependency is unavailable.

## Logging and Headers

The gateway emits structured JSON logs and includes:

- `requestId`
- `traceparent` (if present)
- request path, status, and duration

Headers:

- Generates `X-Request-Id` if missing
- Forwards `X-Request-Id` to downstream services
- Forwards `traceparent` when provided

## Run Locally

```bash
cd api-gateway
npm install
PORT=8080 UI_SERVICE_URL=http://localhost:8081 USER_SERVICE_URL=http://localhost:3001 PRODUCT_SERVICE_URL=http://localhost:3002 ORDER_SERVICE_URL=http://localhost:3003 npm start
```

PowerShell:

```powershell
$env:PORT="8080"
$env:UI_SERVICE_URL="http://localhost:8081"
$env:USER_SERVICE_URL="http://localhost:3001"
$env:PRODUCT_SERVICE_URL="http://localhost:3002"
$env:ORDER_SERVICE_URL="http://localhost:3003"
npm start
```

## Docker

Port mapping in Compose:

- host `8080` -> container `8080`

## Next Gateway Enhancements

- authentication and authorization policy
- rate limiting and quota
- traffic shaping for canary/blue-green
- TLS termination and certificates
- WAF policy integration
- centralized access logging pipeline
