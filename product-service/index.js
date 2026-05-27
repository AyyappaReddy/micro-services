const express = require('express');
const app = express();
app.use(express.json());

// Allow browser requests from any origin (needed for the UI)
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// In-memory product store
const products = [
  { id: 1, name: 'Laptop',  price: 999 },
  { id: 2, name: 'Monitor', price: 299 },
  { id: 3, name: 'Keyboard', price: 79 },
];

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
  res.status(201).json(newProduct);
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => console.log(`Product Service running on port ${PORT}`));
