# Microservices Demo Application

This repository contains a simple microservices demo built with Node.js and Express. It includes:

- `api-gateway` as the single public entrypoint and router
- `user-service` for user management
- `product-service` for product catalog management
- `order-service` for order creation (depends on user and product services)
- `ui` for the browser dashboard (served behind the gateway)

This stack is now prepared for the next learning phase:

- `order-service` persists orders in PostgreSQL
- all services expose `health` and `ready` endpoints
- all services emit structured JSON logs with request IDs
- the browser talks to a single `/api/*` entrypoint through a dedicated API gateway

`user-service` and `product-service` still use in-memory data stores, so only those datasets reset on restart.

## Detailed Documentation

- [Architecture details](./docs/architecture.md)
- [System design roadmap](./docs/system-design-roadmap.md)
- [Application changelog for system design](./docs/application-changelog.md)
- [Cloud deployment architecture blueprint](./docs/cloud-deployment-architecture.md)
- [Entire system design diagram (draw.io)](./docs/system-design-entire.drawio)
- [api-gateway documentation](./docs/api-gateway.md)
- [user-service documentation](./docs/user-service.md)
- [product-service documentation](./docs/product-service.md)
- [order-service documentation](./docs/order-service.md)
- [ui documentation](./docs/ui.md)

## Architecture Overview

The application is composed of 5 application services plus a PostgreSQL database:

1. **api-gateway** (`:8443` HTTPS, `:8080` HTTP redirect)
2. **ui** (`:8081`, internal in Docker)
3. **user-service** (`:3001`)
4. **product-service** (`:3002`)
5. **order-service** (`:3003`)
6. **postgres** (`:5432`)

The browser sends all traffic to `api-gateway`, which routes API paths and UI pages.

`order-service` performs synchronous calls to:

- `GET /users/:id` on `user-service`
- `GET /products/:id` on `product-service`

before creating an order.

### High-Level Diagram

```mermaid
flowchart LR
  B[Browser]
  G[api-gateway:8443]
  UI[ui:8081]
  U[user-service:3001]
  P[product-service:3002]
  O[order-service:3003]
  DB[(postgres:5432)]

  B --> G
  G --> UI
  G --> U
  G --> P
  G --> O
  O --> U
  O --> P
  O --> DB
```

For sequence, gateway, and network details, see [Architecture details](./docs/architecture.md).

### Request Flow for Order Creation

1. Browser sends `POST /api/orders` to `api-gateway`
2. `api-gateway` proxies the request to `order-service`
3. `order-service` validates `userId` by calling `user-service`
4. `order-service` validates `productId` by calling `product-service`
5. If both exist, `order-service` writes the order to PostgreSQL
6. Created order is returned through the gateway to the browser

## Repository Structure

```text
micro-services/
  docker-compose.yml
  api-gateway/
    Dockerfile
    index.js
    package.json
  order-service/
    Dockerfile
    index.js
    package.json
  product-service/
    Dockerfile
    index.js
    package.json
  ui/
    Dockerfile
    index.html
    package.json
    server.js
  user-service/
    Dockerfile
    index.js
    package.json
```

## Service Details

### 1) user-service

- Port: `3001`
- Default seed data:
  - `{ id: 1, name: "Alice", email: "alice@example.com" }`
  - `{ id: 2, name: "Bob", email: "bob@example.com" }`

Endpoints:

- `GET /users` -> list all users
- `GET /users/:id` -> get one user
- `POST /users` -> create user
  - Body: `{ "name": "Charlie", "email": "charlie@example.com" }`

### 2) product-service

- Port: `3002`
- Default seed data:
  - `{ id: 1, name: "Laptop", price: 999 }`
  - `{ id: 2, name: "Monitor", price: 299 }`
  - `{ id: 3, name: "Keyboard", price: 79 }`

Endpoints:

- `GET /products` -> list all products
- `GET /products/:id` -> get one product
- `POST /products` -> create product
  - Body: `{ "name": "Mouse", "price": 49 }`

### 3) order-service

- Port: `3003`
- Depends on:
  - `DATABASE_URL`
  - `USER_SERVICE_URL` (default `http://localhost:3001`)
  - `PRODUCT_SERVICE_URL` (default `http://localhost:3002`)

Endpoints:

- `GET /health` -> liveness probe
- `GET /ready` -> readiness probe including database connectivity
- `GET /orders` -> list all orders
- `GET /orders/:id` -> get one order
- `POST /orders` -> create order
  - Body: `{ "userId": 1, "productId": 2 }`

Order creation behavior:

- Returns `404` if user does not exist
- Returns `404` if product does not exist
- Returns `201` with created order if both exist
- Returns `500` if dependent services are unreachable
- Persists orders in PostgreSQL

### 4) api-gateway

- Port: `8080`
- Routes:
  - `/api/users*` -> `user-service`
  - `/api/products*` -> `product-service`
  - `/api/orders*` -> `order-service`
  - `/*` -> `ui`

### 5) ui

- Port: `8081` (when running with gateway locally)
- Serves static dashboard from `index.html`

The UI supports:

- Creating users
- Creating products
- Placing orders
- Auto-refreshing lists every 10 seconds

## Prerequisites

Choose one runtime option.

### Option A: Docker Compose

- Docker Desktop (or Docker Engine + Compose plugin)

### Option B: Local Node.js

- Node.js 18+
- npm 8+
- PostgreSQL 16+ or run only the database via Docker Compose

## Run with Docker Compose (Recommended)

From the `micro-services` directory:

```bash
docker compose up --build
```

When startup completes:

- UI: `https://localhost:8443`
- Gateway-backed API entrypoint: `https://localhost:8443/api/orders`
- HTTP on `http://localhost:8080` redirects to HTTPS
- user-service: `http://localhost:3001/users`
- product-service: `http://localhost:3002/products`
- order-service: `http://localhost:3003/orders`
- postgres: `localhost:5432`

Stop services:

```bash
docker compose down
```

Stop and remove anonymous volumes/networks:

```bash
docker compose down -v
```

## Run Locally Without Docker

You still need PostgreSQL for `order-service`.

Quickest option:

```bash
docker compose up -d postgres
```

Then open 5 terminals from the `micro-services` directory.

### Terminal 1: user-service

```bash
cd user-service
npm install
npm start
```

### Terminal 2: product-service

```bash
cd product-service
npm install
npm start
```

### Terminal 3: order-service

```bash
cd order-service
npm install
# Linux/macOS:
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/orders_db USER_SERVICE_URL=http://localhost:3001 PRODUCT_SERVICE_URL=http://localhost:3002 npm start
# Windows PowerShell:
# $env:DATABASE_URL="postgresql://postgres:postgres@localhost:5432/orders_db"; $env:USER_SERVICE_URL="http://localhost:3001"; $env:PRODUCT_SERVICE_URL="http://localhost:3002"; npm start
```

### Terminal 4: ui

```bash
cd ui
npm install
# Linux/macOS:
PORT=8081 npm start
# Windows PowerShell:
# $env:PORT="8081"; npm start
```

### Terminal 5: api-gateway

```bash
cd api-gateway
npm install
# Linux/macOS:
PORT=8080 HTTPS_ENABLED=true HTTPS_PORT=8443 HTTP_TO_HTTPS_REDIRECT=true UI_SERVICE_URL=http://localhost:8081 USER_SERVICE_URL=http://localhost:3001 PRODUCT_SERVICE_URL=http://localhost:3002 ORDER_SERVICE_URL=http://localhost:3003 npm start
# Windows PowerShell:
# $env:PORT="8080"; $env:HTTPS_ENABLED="true"; $env:HTTPS_PORT="8443"; $env:HTTP_TO_HTTPS_REDIRECT="true"; $env:UI_SERVICE_URL="http://localhost:8081"; $env:USER_SERVICE_URL="http://localhost:3001"; $env:PRODUCT_SERVICE_URL="http://localhost:3002"; $env:ORDER_SERVICE_URL="http://localhost:3003"; npm start
```

Open `https://localhost:8443`.

If you want to access UI directly without gateway for debugging:

- `http://localhost:8081`

### API Quick Test (curl)

Use the gateway HTTPS endpoints on `:8443`.

### Create a user through the gateway

```bash
curl -k -X POST https://localhost:8443/api/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Charlie","email":"charlie@example.com"}'
```

### Create a product through the gateway

```bash
curl -k -X POST https://localhost:8443/api/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Headset","price":129}'
```

### Create an order through the gateway

```bash
curl -k -X POST https://localhost:8443/api/orders \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: demo-order-1" \
  -d '{"userId":1,"productId":2}'
```

### List orders through the gateway

```bash
curl -k https://localhost:8443/api/orders
```

## Environment Variables

- `PORT`: supported by all services
- `DATABASE_URL`: used by `order-service`
- `USER_SERVICE_URL`: used by `order-service`
- `PRODUCT_SERVICE_URL`: used by `order-service`
- `WEBHOOK_URL`: optional webhook target used by `order-service`
- `WEBHOOK_AUTH_TOKEN`: optional bearer token for webhook delivery
- `WEBHOOK_MAX_RETRIES`: retry count for webhook delivery
- `USER_SERVICE_URL`: used by `api-gateway` proxy
- `PRODUCT_SERVICE_URL`: used by `api-gateway` proxy
- `ORDER_SERVICE_URL`: used by `api-gateway` proxy
- `UI_SERVICE_URL`: used by `api-gateway` proxy
- `HTTPS_ENABLED`: enables HTTPS mode in `api-gateway`
- `HTTPS_PORT`: HTTPS listener port for `api-gateway`
- `HTTP_TO_HTTPS_REDIRECT`: enables HTTP redirect to HTTPS in `api-gateway`
- `HTTPS_CERT_PATH`: optional certificate path for `api-gateway`
- `HTTPS_KEY_PATH`: optional private key path for `api-gateway`
- `RATE_LIMIT_WINDOW_MS`: gateway rate-limit window
- `RATE_LIMIT_MAX`: gateway max requests per window
- `PRODUCT_CACHE_TTL_MS`: gateway cache TTL for product reads

Docker Compose already provides these values for the containerized setup.

## CORS Behavior

All API services (`user-service`, `product-service`, `order-service`) enable permissive CORS headers:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type, X-Request-Id, traceparent, Idempotency-Key`

The browser now uses same-origin `/api/*` calls through `api-gateway`. CORS remains useful for direct service testing and external client calls.

## Gateway And Observability Readiness

This repository now has the minimum hooks needed for system design and infrastructure experiments:

- single browser-facing API entrypoint via `ui`
- single browser-facing API entrypoint via `api-gateway`
- request ID propagation using `X-Request-Id`
- trace context pass-through using `traceparent`
- structured JSON logs across all services
- `health` and `ready` probes for load balancers and orchestration
- PostgreSQL-backed order storage for persistence and query-path design

Use this as the foundation for adding:

- ingress controller or managed cloud application gateway in front of `api-gateway`
- OpenTelemetry instrumentation and collector export
- Prometheus metrics and Grafana dashboards
- centralized log shipping to Loki, Elasticsearch, or OpenSearch
- auth, rate limiting, and policy enforcement at the gateway layer

## Known Limitations

- `user-service` and `product-service` are still in-memory
- No authentication/authorization
- No retries/circuit breaker for service-to-service calls
- No test suite configured
- No distributed tracing exporter or metrics endpoint yet

## Developer Workflow

Use this section as a quick command reference during development.

### One-Command Local Test Startup

Start required services for local testing in pure local mode (no Docker for app services):

```bash
./scripts/start-local-test.sh
```

In default mode, the script starts:

- `user-service`
- `product-service`
- `order-service`
- `ui`
- `api-gateway`

and expects PostgreSQL to already be running on `localhost:5432`.

Start with Docker Compose mode only when explicitly requested:

```bash
./scripts/start-local-test.sh --docker
```

Stop all services started by the script:

```bash
./scripts/stop-local-test.sh
```

Notes:

- Gateway starts in HTTPS mode at `https://localhost:8443`.
- HTTP `http://localhost:8080` redirects to HTTPS.
- Service logs are written to `.run/logs/`.
- If `mkcert` is installed, the startup script generates a trusted local certificate in `.run/certs/`.
- Without `mkcert`, the gateway falls back to a self-signed certificate and browser warnings are expected.

### Start and Stop

Start all services in attached mode:

```bash
docker compose up --build
```

Start all services in detached mode:

```bash
docker compose up -d --build
```

Stop and remove containers/network:

```bash
docker compose down
```

Stop and fully reset runtime state (including anonymous volumes):

```bash
docker compose down -v
```

### Logs and Debugging

Stream logs from all services:

```bash
docker compose logs -f
```

Stream logs from one service:

```bash
docker compose logs -f order-service
```

Show container status:

```bash
docker compose ps
```

### Rebuild and Restart a Single Service

Rebuild only one service image:

```bash
docker compose build order-service
```

Restart one service container:

```bash
docker compose up -d --no-deps order-service
```

This is useful when editing one service and you do not want to restart everything.

### Open a Shell in a Running Container

Open shell in `order-service` container:

```bash
docker compose exec order-service sh
```

Inside the container, useful checks include:

```bash
node -v
printenv | grep DATABASE_URL
printenv | grep SERVICE_URL
```

### Reset Demo Data

Because `user-service` and `product-service` store data in memory arrays, those records reset when processes restart.

PostgreSQL-backed orders persist across restarts unless you remove the `postgres-data` volume.

Quick reset steps:

1. `docker compose down`
2. `docker compose up -d --build`

### Local Development Workflow (Without Docker)

In each service folder (`user-service`, `product-service`, `order-service`, `ui`, `api-gateway`):

```bash
npm install
npm start
```

Recommended order:

1. Start `user-service`
2. Start `product-service`
3. Start `order-service`
4. Start `ui` on port `8081`
5. Start `api-gateway` on ports `8080` and `8443`

For `order-service`, set dependency URLs when running locally:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/orders_db USER_SERVICE_URL=http://localhost:3001 PRODUCT_SERVICE_URL=http://localhost:3002 npm start
```

PowerShell equivalent:

```powershell
$env:DATABASE_URL="postgresql://postgres:postgres@localhost:5432/orders_db"
$env:USER_SERVICE_URL="http://localhost:3001"
$env:PRODUCT_SERVICE_URL="http://localhost:3002"
npm start
```

For `api-gateway`, set upstream URLs when running locally:

```bash
PORT=8080 HTTPS_ENABLED=true HTTPS_PORT=8443 HTTP_TO_HTTPS_REDIRECT=true UI_SERVICE_URL=http://localhost:8081 USER_SERVICE_URL=http://localhost:3001 PRODUCT_SERVICE_URL=http://localhost:3002 ORDER_SERVICE_URL=http://localhost:3003 npm start
```

PowerShell equivalent:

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

## Troubleshooting

### `order-service` returns `Could not reach dependent service`

- Ensure `user-service` and `product-service` are running
- Verify `USER_SERVICE_URL` and `PRODUCT_SERVICE_URL`
- If running in Docker, use service DNS names (`http://user-service:3001`, `http://product-service:3002`)
- If running locally, use `http://localhost:3001` and `http://localhost:3002`

### `order-service` is not ready

- Ensure PostgreSQL is running on `localhost:5432` or in Docker Compose
- Verify `DATABASE_URL`
- Check `http://localhost:3003/ready`

### Gateway returns `502`

- Check `https://localhost:8443/health`
- Check direct backend health endpoints:
  - `http://localhost:8081/health`
  - `http://localhost:3001/health`
  - `http://localhost:3002/health`
  - `http://localhost:3003/health`
- Confirm `api-gateway` environment variables point to reachable services

### Port already in use

- Stop conflicting processes on ports `3001`, `3002`, `3003`, `8080`
- Or override `PORT` environment variables

### UI shows service offline

- Confirm each API service is reachable directly in browser/curl
- Check container or process logs for startup errors

## Next Improvements (Optional)

- Persist `user-service` and `product-service`
- Add authentication/authorization at the gateway layer
- Add rate limiting and circuit breaking policy in `api-gateway`
- Add tests (unit + integration)
- Add distributed tracing and metrics
