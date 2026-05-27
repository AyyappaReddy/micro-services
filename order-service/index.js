const express = require('express');
const fetch   = require('node-fetch');
const app     = express();
app.use(express.json());

// Allow browser requests from any origin (needed for the UI)
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// URLs for the other services.
// When running with Docker Compose the hostnames are the service names.
// When running locally they fall back to localhost.
const USER_SERVICE_URL    = process.env.USER_SERVICE_URL    || 'http://localhost:3001';
const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'http://localhost:3002';

// In-memory order store
const orders = [];

// GET all orders
app.get('/orders', (req, res) => {
  res.json(orders);
});

// GET single order by id
app.get('/orders/:id', (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
});

// POST create an order
// Body: { userId: 1, productId: 2 }
app.post('/orders', async (req, res) => {
  const { userId, productId } = req.body;
  if (!userId || !productId) {
    return res.status(400).json({ error: 'userId and productId are required' });
  }

  try {
    // Call user-service to validate the user
    const userRes = await fetch(`${USER_SERVICE_URL}/users/${userId}`);
    if (!userRes.ok) return res.status(404).json({ error: `User ${userId} not found` });
    const user = await userRes.json();

    // Call product-service to validate the product
    const productRes = await fetch(`${PRODUCT_SERVICE_URL}/products/${productId}`);
    if (!productRes.ok) return res.status(404).json({ error: `Product ${productId} not found` });
    const product = await productRes.json();

    // Build and persist the order
    const newOrder = {
      id:        orders.length + 1,
      userId:    user.id,
      userName:  user.name,
      productId: product.id,
      productName: product.name,
      price:     product.price,
      createdAt: new Date().toISOString(),
    };
    orders.push(newOrder);
    res.status(201).json(newOrder);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not reach dependent service', details: err.message });
  }
});

const PORT = process.env.PORT || 3003;
app.listen(PORT, () => console.log(`Order Service running on port ${PORT}`));
