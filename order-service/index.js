const express = require('express');
const fetch = require('node-fetch');
const { Pool } = require('pg');
const { randomUUID } = require('crypto');

const app = express();
app.use(express.json());

const serviceName = 'order-service';
const PORT = process.env.PORT || 3003;
const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://localhost:3001';
const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'http://localhost:3002';
const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/orders_db';

const pool = new Pool({ connectionString: DATABASE_URL });

function log(level, message, meta = {}) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service: serviceName,
    message,
    ...meta,
  }));
}

function mapOrderRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    productId: row.product_id,
    productName: row.product_name,
    price: Number(row.price),
    createdAt: row.created_at,
  };
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

async function ensureDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      price NUMERIC(10, 2) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function waitForDatabase(maxAttempts = 15, delayMs = 2000) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await ensureDatabase();
      log('info', 'database.ready', { databaseUrl: DATABASE_URL.replace(/:[^:@/]+@/, ':***@') });
      return;
    } catch (error) {
      log('warn', 'database.connect.retry', { attempt, error: error.message });
      if (attempt === maxAttempts) {
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
}

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Request-Id, traceparent');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  const requestId = req.header('x-request-id') || randomUUID();
  const traceparent = req.header('traceparent') || null;
  const startTime = Date.now();

  req.requestId = requestId;
  req.traceparent = traceparent;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    log('info', 'request.completed', {
      requestId,
      traceparent,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - startTime,
    });
  });

  next();
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: serviceName, timestamp: new Date().toISOString() });
});

app.get('/ready', asyncHandler(async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ready', service: serviceName });
  } catch (error) {
    res.status(503).json({ status: 'not_ready', service: serviceName, error: error.message });
  }
}));

app.get('/orders', asyncHandler(async (req, res) => {
  const result = await pool.query('SELECT * FROM orders ORDER BY id ASC');
  res.json(result.rows.map(mapOrderRow));
}));

app.get('/orders/:id', asyncHandler(async (req, res) => {
  const orderId = Number.parseInt(req.params.id, 10);
  const result = await pool.query('SELECT * FROM orders WHERE id = $1', [orderId]);

  if (result.rowCount === 0) {
    return res.status(404).json({ error: 'Order not found' });
  }

  return res.json(mapOrderRow(result.rows[0]));
}));

app.post('/orders', asyncHandler(async (req, res) => {
  const { userId, productId } = req.body;
  if (!userId || !productId) {
    return res.status(400).json({ error: 'userId and productId are required' });
  }

  try {
    const headers = {
      'X-Request-Id': req.requestId,
    };

    if (req.traceparent) {
      headers.traceparent = req.traceparent;
    }

    const userRes = await fetch(`${USER_SERVICE_URL}/users/${userId}`, { headers });
    if (!userRes.ok) {
      return res.status(404).json({ error: `User ${userId} not found` });
    }
    const user = await userRes.json();

    const productRes = await fetch(`${PRODUCT_SERVICE_URL}/products/${productId}`, { headers });
    if (!productRes.ok) {
      return res.status(404).json({ error: `Product ${productId} not found` });
    }
    const product = await productRes.json();

    const insertResult = await pool.query(
      `INSERT INTO orders (user_id, user_name, product_id, product_name, price)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [user.id, user.name, product.id, product.name, product.price]
    );

    const newOrder = mapOrderRow(insertResult.rows[0]);
    log('info', 'order.created', {
      requestId: req.requestId,
      orderId: newOrder.id,
      userId: newOrder.userId,
      productId: newOrder.productId,
    });

    return res.status(201).json(newOrder);
  } catch (error) {
    log('error', 'order.create.failed', {
      requestId: req.requestId,
      error: error.message,
    });
    return res.status(500).json({ error: 'Could not reach dependent service', details: error.message });
  }
}));

app.use((error, req, res, next) => {
  log('error', 'request.failed', {
    requestId: req.requestId || null,
    error: error.message,
  });

  if (res.headersSent) {
    return next(error);
  }

  return res.status(500).json({ error: 'Internal server error' });
});

waitForDatabase()
  .then(() => {
    app.listen(PORT, () => {
      log('info', 'service.started', { port: PORT });
    });
  })
  .catch(error => {
    log('error', 'service.startup.failed', { error: error.message });
    process.exit(1);
  });

process.on('SIGTERM', async () => {
  await pool.end();
  process.exit(0);
});
