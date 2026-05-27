# ui Documentation

## Purpose

`ui` is a static web dashboard that provides a single page to:

- List and create users
- List and create products
- Create and list orders

It acts as a thin client for the API microservices.

## Technology

- Node.js
- Express static file server
- Plain HTML, CSS, and browser JavaScript

## Port

- Default: `8080`
- Configurable with `PORT`

## Files

- `server.js`: Express server that serves static files from the UI folder
- `index.html`: Dashboard UI, API calls, rendering, and form handling

## API Targets Used by the Browser

`index.html` is configured to call:

- `http://localhost:3001` (`user-service`)
- `http://localhost:3002` (`product-service`)
- `http://localhost:3003` (`order-service`)

Important:

- This is correct for local access from your host browser.
- If you later serve UI from another domain/host, update these URLs or introduce environment-based configuration.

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
  - `POST /orders`
- Displays success/error toasts for operations

## Run Locally

```bash
cd ui
npm install
npm start
```

Then open:

- `http://localhost:8080`

## Docker

Docker image runs:

```bash
npm start
```

Port mapping in Compose:

- host `8080` -> container `8080`

## Limitations

- Hardcoded API base URLs in `index.html`
- No authentication/authorization
- No frontend build pipeline or tests
