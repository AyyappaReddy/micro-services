const express = require('express');
const { randomUUID } = require('crypto');

const app = express();
app.use(express.json());

const serviceName = 'product-service';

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

// In-memory product store
const products = [
  { id: 1, name: 'Laptop',  price: 999 },
  { id: 2, name: 'Monitor', price: 299 },
  { id: 3, name: 'Keyboard', price: 79 },
];

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: serviceName, timestamp: new Date().toISOString() });
});

app.get('/ready', (req, res) => {
  res.json({ status: 'ready', service: serviceName });
});

// GET all products
app.get('/products', (req, res) => {
  res.json(products);
});

// GET single product by id
app.get('/products/:id', (req, res) => {
  const product = products.find(p => p.id === parseInt(req.params.id));
  if (!product) return res.status(404).json({ error: 'Product not found' });
  res.json(product);
});

// POST create a product
app.post('/products', (req, res) => {
  const { name, price } = req.body;
  if (!name || price == null) return res.status(400).json({ error: 'name and price are required' });
  const newProduct = { id: products.length + 1, name, price };
  products.push(newProduct);
  log('info', 'product.created', { requestId: req.requestId, productId: newProduct.id });
  res.status(201).json(newProduct);
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => log('info', 'service.started', { port: PORT }));
