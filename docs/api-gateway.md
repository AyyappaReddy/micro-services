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
- built-in `https` and `http` modules for TLS and redirect handling
- `selfsigned` for local development certificates

## Port

- HTTP redirect port: `8080` (`PORT`)
- HTTPS service port: `8443` (`HTTPS_PORT`)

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
- `HTTPS_ENABLED` (default `false`)
- `HTTPS_PORT` (default `8443`)
- `HTTP_TO_HTTPS_REDIRECT` (default `true`)
- `HTTPS_CERT_PATH` (optional)
- `HTTPS_KEY_PATH` (optional)
- `RATE_LIMIT_WINDOW_MS` (default `60000`)
- `RATE_LIMIT_MAX` (default `120`)
- `PRODUCT_CACHE_TTL_MS` (default `10000`)

If `HTTPS_ENABLED=true` and no certificate paths are supplied, the gateway generates a self-signed certificate for local development.

## Traffic Policies

### Rate limiting

- Applied on `/api/*` paths.
- Scope: per client IP and per API group.
- If exceeded, gateway returns `429` with `Retry-After` and rate headers.

Rate headers:

- `X-RateLimit-Limit`
- `X-RateLimit-Remaining`
- `X-RateLimit-Reset`

### Product response cache

- `GET /api/products*` responses are cached in-memory for `PRODUCT_CACHE_TTL_MS`.
- Response includes `X-Cache: HIT|MISS`.
- Non-GET requests to product routes clear product cache.

### Retry behavior

- Gateway retries failed upstream fetch once for `GET` and `HEAD` requests.
- Write requests are not retried to avoid duplicate side effects.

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
- Forwards `Idempotency-Key` when provided

## Run Locally

```bash
cd api-gateway
npm install
PORT=8080 HTTPS_ENABLED=true HTTPS_PORT=8443 HTTP_TO_HTTPS_REDIRECT=true UI_SERVICE_URL=http://localhost:8081 USER_SERVICE_URL=http://localhost:3001 PRODUCT_SERVICE_URL=http://localhost:3002 ORDER_SERVICE_URL=http://localhost:3003 npm start
```

PowerShell:

```powershell
$env:PORT="8080"
$env:HTTPS_ENABLED="true"
$env:HTTPS_PORT="8443"
$env:HTTP_TO_HTTPS_REDIRECT="true"
$env:UI_SERVICE_URL="http://localhost:8081"
$env:USER_SERVICE_URL="http://localhost:3001"
$env:PRODUCT_SERVICE_URL="http://localhost:3002"
$env:ORDER_SERVICE_URL="http://localhost:3003"
npm start
```

## Docker

Port mapping in Compose:

- host `8080` -> container `8080`
- host `8443` -> container `8443`

## Next Gateway Enhancements

- authentication and authorization policy
- traffic shaping for canary/blue-green
- WAF policy integration
- distributed cache and distributed rate-limit store
