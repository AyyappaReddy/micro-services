# Microservices Demo Application

This repository contains a simple microservices demo built with Node.js and Express. It includes:

- `user-service` for user management
- `product-service` for product catalog management
- `order-service` for order creation (depends on user and product services)
- `ui` for a browser dashboard to interact with all services

All services use in-memory data stores, so data resets when containers/processes restart.

## Detailed Documentation

- [Architecture details](./docs/architecture.md)
- [user-service documentation](./docs/user-service.md)
- [product-service documentation](./docs/product-service.md)
- [order-service documentation](./docs/order-service.md)
- [ui documentation](./docs/ui.md)

## Architecture Overview

The application is composed of 4 services:

1. **user-service** (`:3001`)
2. **product-service** (`:3002`)
3. **order-service** (`:3003`)
4. **ui** (`:8080`)

`order-service` performs synchronous calls to:

- `GET /users/:id` on `user-service`
- `GET /products/:id` on `product-service`

before creating an order.

### High-Level Diagram

```mermaid
flowchart LR
  B[Browser]
  UI[ui:8080]
  U[user-service:3001]
  P[product-service:3002]
  O[order-service:3003]

  B --> UI
  UI --> U
  UI --> P
  UI --> O
  O --> U
  O --> P
```

For sequence and network details, see [Architecture details](./docs/architecture.md).

### Request Flow for Order Creation

1. UI sends `POST /orders` to `order-service`
2. `order-service` validates `userId` by calling `user-service`
3. `order-service` validates `productId` by calling `product-service`
4. If both exist, `order-service` creates and stores the order in memory
5. Created order is returned to UI/client

## Repository Structure

```text
micro-services/
  docker-compose.yml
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
  - `USER_SERVICE_URL` (default `http://localhost:3001`)
  - `PRODUCT_SERVICE_URL` (default `http://localhost:3002`)

Endpoints:

- `GET /orders` -> list all orders
- `GET /orders/:id` -> get one order
- `POST /orders` -> create order
  - Body: `{ "userId": 1, "productId": 2 }`

Order creation behavior:

- Returns `404` if user does not exist
- Returns `404` if product does not exist
- Returns `201` with created order if both exist
- Returns `500` if dependent services are unreachable

### 4) ui

- Port: `8080`
- Serves static dashboard from `index.html`
- Interacts with APIs at:
  - `http://localhost:3001`
  - `http://localhost:3002`
  - `http://localhost:3003`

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

## Run with Docker Compose (Recommended)

From the `micro-services` directory:

```bash
docker compose up --build
```

When startup completes:

- UI: `http://localhost:8080`
- user-service: `http://localhost:3001/users`
- product-service: `http://localhost:3002/products`
- order-service: `http://localhost:3003/orders`

Stop services:

```bash
docker compose down
```

Stop and remove anonymous volumes/networks:

```bash
docker compose down -v
```

## Run Locally Without Docker

Open 4 terminals from the `micro-services` directory.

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
USER_SERVICE_URL=http://localhost:3001 PRODUCT_SERVICE_URL=http://localhost:3002 npm start
# Windows PowerShell:
# $env:USER_SERVICE_URL="http://localhost:3001"; $env:PRODUCT_SERVICE_URL="http://localhost:3002"; npm start
```

### Terminal 4: ui

```bash
cd ui
npm install
npm start
```

Open `http://localhost:8080`.

## API Quick Test (curl)

### Create a user

```bash
curl -X POST http://localhost:3001/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Charlie","email":"charlie@example.com"}'
```

### Create a product

```bash
curl -X POST http://localhost:3002/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Headset","price":129}'
```

### Create an order

```bash
curl -X POST http://localhost:3003/orders \
  -H "Content-Type: application/json" \
  -d '{"userId":1,"productId":2}'
```

### List orders

```bash
curl http://localhost:3003/orders
```

## Environment Variables

- `PORT`: supported by all services
- `USER_SERVICE_URL`: used by `order-service`
- `PRODUCT_SERVICE_URL`: used by `order-service`

Docker Compose already provides these values for the containerized setup.

## CORS Behavior

All API services (`user-service`, `product-service`, `order-service`) enable permissive CORS headers:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type`

This allows the browser UI to call APIs directly from `http://localhost:8080`.

## Known Limitations

- No database persistence (in-memory only)
- No authentication/authorization
- No retries/circuit breaker for service-to-service calls
- No health-check endpoints
- No test suite configured

## Developer Workflow

Use this section as a quick command reference during development.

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
printenv | grep SERVICE_URL
```

### Reset Demo Data

Because each service stores data in memory arrays, data is reset when processes restart.

Quick reset steps:

1. `docker compose down`
2. `docker compose up -d --build`

### Local Development Workflow (Without Docker)

In each service folder (`user-service`, `product-service`, `order-service`, `ui`):

```bash
npm install
npm start
```

Recommended order:

1. Start `user-service`
2. Start `product-service`
3. Start `order-service`
4. Start `ui`

For `order-service`, set dependency URLs when running locally:

```bash
USER_SERVICE_URL=http://localhost:3001 PRODUCT_SERVICE_URL=http://localhost:3002 npm start
```

PowerShell equivalent:

```powershell
$env:USER_SERVICE_URL="http://localhost:3001"
$env:PRODUCT_SERVICE_URL="http://localhost:3002"
npm start
```

## Troubleshooting

### `order-service` returns `Could not reach dependent service`

- Ensure `user-service` and `product-service` are running
- Verify `USER_SERVICE_URL` and `PRODUCT_SERVICE_URL`
- If running in Docker, use service DNS names (`http://user-service:3001`, `http://product-service:3002`)
- If running locally, use `http://localhost:3001` and `http://localhost:3002`

### Port already in use

- Stop conflicting processes on ports `3001`, `3002`, `3003`, `8080`
- Or override `PORT` environment variables

### UI shows service offline

- Confirm each API service is reachable directly in browser/curl
- Check container or process logs for startup errors

## Next Improvements (Optional)

- Add persistent data store (PostgreSQL/MongoDB)
- Add API gateway and centralized routing
- Add health checks (`/health`) and readiness endpoints
- Add tests (unit + integration)
- Add distributed tracing and metrics
