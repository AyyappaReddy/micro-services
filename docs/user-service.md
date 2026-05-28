# user-service Documentation

## Purpose

`user-service` manages user data and exposes CRUD-lite endpoints needed by the UI and `order-service`.

## Technology

- Node.js
- Express

## Port

- Default: `3001`
- Configurable with `PORT`

## Data Model

User object:

```json
{
  "id": 1,
  "name": "Alice",
  "email": "alice@example.com"
}
```

Seed data at startup:

- Alice
- Bob

## Endpoints

### GET /health

Liveness endpoint.

- Success: `200 OK`

### GET /ready

Readiness endpoint.

- Success: `200 OK`

### GET /users

Returns all users.

- Success: `200 OK`
- Response: array of users

### GET /users/:id

Returns one user by numeric id.

- Success: `200 OK`
- Not found: `404 Not Found` with `{ "error": "User not found" }`

### POST /users

Creates a new user.

Request body:

```json
{
  "name": "Charlie",
  "email": "charlie@example.com"
}
```

Responses:

- Success: `201 Created` with created user object
- Validation error: `400 Bad Request` with `{ "error": "name and email are required" }`

## CORS

Supports:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type, X-Request-Id, traceparent`

## Logging

The service emits structured JSON logs for:

- service startup
- request completion
- user creation events

Every request carries or generates an `X-Request-Id`. If a `traceparent` header is present, it is included in logs so traces can be correlated later.

## Run Locally

```bash
cd user-service
npm install
npm start
```

## Docker

Docker image runs:

```bash
node index.js
```

Port mapping in Compose:

- host `3001` -> container `3001`

## Limitations

- No persistence layer
- No update/delete endpoints
- No email format validation beyond required presence
