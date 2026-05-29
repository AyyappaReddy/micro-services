const express = require('express');
const fetch = require('node-fetch');
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const selfsigned = require('selfsigned');

const app = express();
const serviceName = 'api-gateway';
const PORT = process.env.PORT || 8080;
const HTTPS_ENABLED = (process.env.HTTPS_ENABLED || 'false') === 'true';
const HTTPS_PORT = Number.parseInt(process.env.HTTPS_PORT || '8443', 10);
const HTTP_TO_HTTPS_REDIRECT = (process.env.HTTP_TO_HTTPS_REDIRECT || 'true') === 'true';
const HTTPS_CERT_PATH = process.env.HTTPS_CERT_PATH || '';
const HTTPS_KEY_PATH = process.env.HTTPS_KEY_PATH || '';
const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://localhost:3001';
const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'http://localhost:3002';
const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL || 'http://localhost:3003';
const UI_SERVICE_URL = process.env.UI_SERVICE_URL || 'http://localhost:8081';
const RATE_LIMIT_WINDOW_MS = Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10);
const RATE_LIMIT_MAX = Number.parseInt(process.env.RATE_LIMIT_MAX || '120', 10);
const PRODUCT_CACHE_TTL_MS = Number.parseInt(process.env.PRODUCT_CACHE_TTL_MS || '10000', 10);

const rateLimitStore = new Map();
const productCache = new Map();

function log(level, message, meta = {}) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service: serviceName,
    message,
    ...meta,
  }));
}

function loadTlsCredentials() {
  if (HTTPS_CERT_PATH && HTTPS_KEY_PATH) {
    const certPath = path.resolve(HTTPS_CERT_PATH);
    const keyPath = path.resolve(HTTPS_KEY_PATH);

    if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
      log('info', 'tls.certificate.loaded', { certPath, keyPath });
      return {
        cert: fs.readFileSync(certPath),
        key: fs.readFileSync(keyPath),
      };
    }

    log('warn', 'tls.certificate.paths_not_found', { certPath, keyPath });
  }

  const attrs = [{ name: 'commonName', value: 'localhost' }];
  const pems = selfsigned.generate(attrs, {
    keySize: 2048,
    days: 365,
    algorithm: 'sha256',
    extensions: [{
      name: 'subjectAltName',
      altNames: [
        { type: 2, value: 'localhost' },
        { type: 7, ip: '127.0.0.1' },
      ],
    }],
  });

  log('warn', 'tls.self_signed_certificate.generated', {
    reason: 'no valid HTTPS_CERT_PATH/HTTPS_KEY_PATH provided',
  });

  return {
    cert: pems.cert,
    key: pems.private,
  };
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

  if (req.header('idempotency-key')) {
    headers['Idempotency-Key'] = req.header('idempotency-key');
  }

  if (req.header('traceparent')) {
    headers.traceparent = req.header('traceparent');
  }

  const maxAttempts = req.method === 'GET' || req.method === 'HEAD' ? 2 : 1;
  let response;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      response = await fetch(targetUrl, {
        method: req.method,
        headers,
        body: req.method === 'GET' || req.method === 'HEAD' ? undefined : JSON.stringify(req.body),
      });
      break;
    } catch (error) {
      lastError = error;
      if (attempt === maxAttempts) {
        throw error;
      }
      log('warn', 'proxy.retry', {
        requestId: req.requestId,
        attempt,
        targetUrl,
        error: error.message,
      });
    }
  }

  if (!response) {
    throw lastError || new Error('upstream request failed');
  }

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
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Request-Id, traceparent, Idempotency-Key');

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

app.use('/api', (req, res, next) => {
  const key = `${req.ip}:${req.path.split('/')[2] || 'unknown'}`;
  const now = Date.now();
  const existing = rateLimitStore.get(key);

  if (!existing || now > existing.resetAt) {
    const nextWindow = { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateLimitStore.set(key, nextWindow);
    res.setHeader('X-RateLimit-Limit', RATE_LIMIT_MAX);
    res.setHeader('X-RateLimit-Remaining', RATE_LIMIT_MAX - 1);
    res.setHeader('X-RateLimit-Reset', Math.ceil(nextWindow.resetAt / 1000));
    return next();
  }

  if (existing.count >= RATE_LIMIT_MAX) {
    const retrySeconds = Math.ceil((existing.resetAt - now) / 1000);
    res.setHeader('Retry-After', retrySeconds);
    res.setHeader('X-RateLimit-Limit', RATE_LIMIT_MAX);
    res.setHeader('X-RateLimit-Remaining', 0);
    res.setHeader('X-RateLimit-Reset', Math.ceil(existing.resetAt / 1000));
    return res.status(429).json({ error: 'Rate limit exceeded', retryAfterSeconds: retrySeconds });
  }

  existing.count += 1;
  rateLimitStore.set(key, existing);
  res.setHeader('X-RateLimit-Limit', RATE_LIMIT_MAX);
  res.setHeader('X-RateLimit-Remaining', Math.max(RATE_LIMIT_MAX - existing.count, 0));
  res.setHeader('X-RateLimit-Reset', Math.ceil(existing.resetAt / 1000));
  return next();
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
    const cacheable = req.method === 'GET';
    const cacheKey = `${req.method}:${req.originalUrl}`;
    const cached = productCache.get(cacheKey);

    if (cacheable && cached && cached.expiresAt > Date.now()) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('X-Cache', 'HIT');
      return res.status(cached.statusCode).send(cached.body);
    }

    const targetPath = req.originalUrl.replace(/^\/api/, '');
    const targetUrl = `${PRODUCT_SERVICE_URL}${targetPath}`;
    const headers = {
      'X-Request-Id': req.requestId,
      Accept: req.header('accept') || '*/*',
    };

    if (req.header('content-type')) {
      headers['Content-Type'] = req.header('content-type');
    }

    if (req.header('idempotency-key')) {
      headers['Idempotency-Key'] = req.header('idempotency-key');
    }

    if (req.header('traceparent')) {
      headers.traceparent = req.header('traceparent');
    }

    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : JSON.stringify(req.body),
    });

    const body = await upstreamRes.text();
    const contentType = upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8';
    res.setHeader('Content-Type', contentType);

    if (cacheable && upstreamRes.ok) {
      productCache.set(cacheKey, {
        statusCode: upstreamRes.status,
        body,
        contentType,
        expiresAt: Date.now() + PRODUCT_CACHE_TTL_MS,
      });
      res.setHeader('X-Cache', 'MISS');
    }

    if (!cacheable) {
      productCache.clear();
    }

    return res.status(upstreamRes.status).send(body);
  } catch (error) {
    log('error', 'proxy.product_service.failed', { requestId: req.requestId, error: error.message });
    return res.status(502).json({ error: 'product-service unavailable', details: error.message });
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

function startServers() {
  if (!HTTPS_ENABLED) {
    app.listen(PORT, () => {
      log('info', 'service.started', { protocol: 'http', port: PORT });
    });
    return;
  }

  const tlsCredentials = loadTlsCredentials();
  https.createServer(tlsCredentials, app).listen(HTTPS_PORT, () => {
    log('info', 'service.started', { protocol: 'https', port: HTTPS_PORT });
  });

  if (HTTP_TO_HTTPS_REDIRECT) {
    if (Number(PORT) === HTTPS_PORT) {
      log('warn', 'http.redirect.disabled', {
        reason: 'PORT and HTTPS_PORT are the same',
        port: PORT,
      });
      return;
    }

    http.createServer((req, res) => {
      const host = (req.headers.host || 'localhost').split(':')[0];
      const redirectUrl = `https://${host}:${HTTPS_PORT}${req.url || '/'}`;
      res.writeHead(301, { Location: redirectUrl });
      res.end();
    }).listen(PORT, () => {
      log('info', 'http.redirect_server.started', { httpPort: PORT, httpsPort: HTTPS_PORT });
    });
  }
}

startServers();
