const express = require('express');
const fetch = require('node-fetch');
const { randomUUID } = require('crypto');

const app = express();
const serviceName = 'api-gateway';
const PORT = process.env.PORT || 8080;
const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://localhost:3001';
const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'http://localhost:3002';
const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL || 'http://localhost:3003';
const UI_SERVICE_URL = process.env.UI_SERVICE_URL || 'http://localhost:8081';

function log(level, message, meta = {}) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service: serviceName,
    message,
    ...meta,
  }));
}

async function proxyRequest(req, res, targetBaseUrl, rewriteFn) {
  const targetPath = rewriteFn ? rewriteFn(req.originalUrl) : req.originalUrl;
  const targetUrl = `${targetBaseUrl}${targetPath}`;

  const headers = {
    'X-Request-Id': req.requestId,
    Accept: req.header('accept') || '*/*',
  };

  if (req.header('content-type')) {
    headers['Content-Type'] = req.header('content-type');
  }

  if (req.header('traceparent')) {
    headers.traceparent = req.header('traceparent');
  }

  const response = await fetch(targetUrl, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : JSON.stringify(req.body),
  });

  const contentType = response.headers.get('content-type');
  if (contentType) {
    res.setHeader('Content-Type', contentType);
  }

  res.status(response.status).send(await response.text());
}

app.use(express.json());
app.use((req, res, next) => {
  const requestId = req.header('x-request-id') || randomUUID();
  const startTime = Date.now();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Request-Id, traceparent');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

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

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: serviceName, timestamp: new Date().toISOString() });
});

app.get('/ready', async (req, res) => {
  try {
    const checks = await Promise.all([
      fetch(`${USER_SERVICE_URL}/ready`),
      fetch(`${PRODUCT_SERVICE_URL}/ready`),
      fetch(`${ORDER_SERVICE_URL}/ready`),
      fetch(`${UI_SERVICE_URL}/ready`),
    ]);

    if (checks.some(check => !check.ok)) {
      return res.status(503).json({ status: 'not_ready', service: serviceName });
    }

    return res.json({ status: 'ready', service: serviceName });
  } catch (error) {
    return res.status(503).json({ status: 'not_ready', service: serviceName, error: error.message });
  }
});

app.all('/api/users*', async (req, res) => {
  try {
    await proxyRequest(req, res, USER_SERVICE_URL, url => url.replace(/^\/api/, ''));
  } catch (error) {
    log('error', 'proxy.user_service.failed', { requestId: req.requestId, error: error.message });
    res.status(502).json({ error: 'user-service unavailable', details: error.message });
  }
});

app.all('/api/products*', async (req, res) => {
  try {
    await proxyRequest(req, res, PRODUCT_SERVICE_URL, url => url.replace(/^\/api/, ''));
  } catch (error) {
    log('error', 'proxy.product_service.failed', { requestId: req.requestId, error: error.message });
    res.status(502).json({ error: 'product-service unavailable', details: error.message });
  }
});

app.all('/api/orders*', async (req, res) => {
  try {
    await proxyRequest(req, res, ORDER_SERVICE_URL, url => url.replace(/^\/api/, ''));
  } catch (error) {
    log('error', 'proxy.order_service.failed', { requestId: req.requestId, error: error.message });
    res.status(502).json({ error: 'order-service unavailable', details: error.message });
  }
});

app.all('*', async (req, res) => {
  try {
    await proxyRequest(req, res, UI_SERVICE_URL);
  } catch (error) {
    log('error', 'proxy.ui.failed', { requestId: req.requestId, error: error.message });
    res.status(502).json({ error: 'ui-service unavailable', details: error.message });
  }
});

app.listen(PORT, () => {
  log('info', 'service.started', { port: PORT });
});
