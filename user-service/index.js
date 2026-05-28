const express = require('express');
const { randomUUID } = require('crypto');

const app = express();
app.use(express.json());

const serviceName = 'user-service';

function log(level, message, meta = {}) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service: serviceName,
    message,
    ...meta,
  }));
}

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Request-Id, traceparent');

  if (req.method === 'OPTIONS') return res.sendStatus(204);

  const requestId = req.header('x-request-id') || randomUUID();
  const startTime = Date.now();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    log('info', 'request.completed', {
      requestId,
      traceparent: req.header('traceparent') || null,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - startTime,
    });
  });

  next();
});

// In-memory user store
const users = [
  { id: 1, name: 'Alice', email: 'alice@example.com' },
  { id: 2, name: 'Bob',   email: 'bob@example.com'   },
];

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: serviceName, timestamp: new Date().toISOString() });
});

app.get('/ready', (req, res) => {
  res.json({ status: 'ready', service: serviceName });
});

// GET all users
app.get('/users', (req, res) => {
  res.json(users);
});

// GET single user by id
app.get('/users/:id', (req, res) => {
  const user = users.find(u => u.id === parseInt(req.params.id));
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// POST create a user
app.post('/users', (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) return res.status(400).json({ error: 'name and email are required' });
  const newUser = { id: users.length + 1, name, email };
  users.push(newUser);
  log('info', 'user.created', { requestId: req.requestId, userId: newUser.id });
  res.status(201).json(newUser);
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => log('info', 'service.started', { port: PORT }));
