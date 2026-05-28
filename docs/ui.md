# ui Documentation

## Purpose

`ui` is a static web dashboard that provides a single page to:

- List and create users
- List and create products
- Create and list orders

`ui` is frontend-only. API routing is handled by `api-gateway`.

## Technology

- Node.js
- Express static file server
- Plain HTML, CSS, and browser JavaScript

## Port

- Default: `8081`
- Configurable with `PORT`

## Files

- `server.js`: Express server that serves static files only
- `index.html`: Dashboard UI, API calls, rendering, and form handling

## API Targets Used by the Browser

`index.html` is configured to call same-origin gateway paths:

- `/api/users`
- `/api/products`
- `/api/orders`

Important:

- The browser should access UI via `api-gateway` at `http://localhost:8080`.
- Direct UI access at `http://localhost:8081` is mainly for debugging.

## Main UI Behavior

- On load:
  - Fetches users, products, and orders
- Every 10 seconds:
  - Auto-refreshes all three lists
- User form:
  - `POST /users`
- Product form:
  - `POST /products`
- Order form:
  - `POST /api/orders`
- Displays success/error toasts for operations

## Health Endpoints

- `GET /health`
- `GET /ready`

## Logging

The UI service emits structured JSON logs and records:

- request duration
- request ID
- service startup

## Run Locally

```bash
cd ui
npm install
npm start
```

Then open:

- `http://localhost:8081` (direct)
- `http://localhost:8080` (recommended through gateway)

## Docker

Docker image runs:

```bash
npm start
```

Port mapping in Compose:

- internal only, no host port by default

## Limitations

- No authentication/authorization
- No frontend build pipeline or tests
