const express = require('express');
const serverless = require('serverless-http');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(express.json());

// Temporary JSON storage
let users = [];
let apiKeys = [];

// JWT Secret (in production, use environment variable)
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-this';

// Initialize admin user if not exists
const initAdmin = () => {
  const adminExists = users.find(u => u.username === 'admin');
  if (!adminExists) {
    const hashedPassword = bcrypt.hashSync('admin123', 10);
    users.push({
      id: uuidv4(),
      username: 'admin',
      password: hashedPassword,
      role: 'admin',
      apiKey: `admin-${uuidv4()}`,
      createdAt: new Date().toISOString()
    });
  }
};
initAdmin();

// Middleware to verify JWT
const authenticate = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// Middleware to verify admin role
const isAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

// Routes

// POST /api/login
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  
  const user = users.find(u => u.username === username);
  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const validPassword = bcrypt.compareSync(password, user.password);
  if (!validPassword) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: '24h' }
  );

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      apiKey: user.apiKey
    }
  });
});

// POST /api/register
app.post('/api/register', (req, res) => {
  const { username, password } = req.body;
  
  if (users.find(u => u.username === username)) {
    return res.status(400).json({ error: 'Username already exists' });
  }

  const hashedPassword = bcrypt.hashSync(password, 10);
  const newUser = {
    id: uuidv4(),
    username,
    password: hashedPassword,
    role: 'user',
    apiKey: `user-${uuidv4()}`,
    createdAt: new Date().toISOString()
  };

  users.push(newUser);
  
  const token = jwt.sign(
    { id: newUser.id, username: newUser.username, role: newUser.role },
    JWT_SECRET,
    { expiresIn: '24h' }
  );

  res.status(201).json({
    token,
    user: {
      id: newUser.id,
      username: newUser.username,
      role: newUser.role,
      apiKey: newUser.apiKey
    }
  });
});

// GET /api/profile
app.get('/api/profile', authenticate, (req, res) => {
  const user = users.find(u => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    id: user.id,
    username: user.username,
    role: user.role,
    apiKey: user.apiKey,
    createdAt: user.createdAt
  });
});

// GET /api/apikey
app.get('/api/apikey', authenticate, (req, res) => {
  const user = users.find(u => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  // Find or create API key entry
  let apiKeyEntry = apiKeys.find(k => k.owner === user.id);
  if (!apiKeyEntry) {
    apiKeyEntry = {
      key: user.apiKey || `key-${uuidv4()}`,
      status: 'active',
      owner: user.id,
      createdAt: new Date().toISOString()
    };
    apiKeys.push(apiKeyEntry);
    user.apiKey = apiKeyEntry.key;
  }

  res.json({
    key: apiKeyEntry.key,
    status: apiKeyEntry.status,
    createdAt: apiKeyEntry.createdAt
  });
});

// POST /api/admin/generate-key
app.post('/api/admin/generate-key', authenticate, isAdmin, (req, res) => {
  const { userId } = req.body;
  
  const user = users.find(u => u.id === userId);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const newKey = `key-${uuidv4()}`;
  user.apiKey = newKey;

  // Update or create API key entry
  const existingKey = apiKeys.find(k => k.owner === userId);
  if (existingKey) {
    existingKey.key = newKey;
    existingKey.status = 'active';
    existingKey.createdAt = new Date().toISOString();
  } else {
    apiKeys.push({
      key: newKey,
      status: 'active',
      owner: userId,
      createdAt: new Date().toISOString()
    });
  }

  res.json({
    key: newKey,
    status: 'active',
    createdAt: new Date().toISOString()
  });
});

// POST /api/admin/revoke-key
app.post('/api/admin/revoke-key', authenticate, isAdmin, (req, res) => {
  const { userId } = req.body;
  
  const user = users.find(u => u.id === userId);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const apiKeyEntry = apiKeys.find(k => k.owner === userId);
  if (apiKeyEntry) {
    apiKeyEntry.status = 'revoked';
  }

  res.json({ message: 'API key revoked successfully' });
});

// GET /api/admin/dashboard
app.get('/api/admin/dashboard', authenticate, isAdmin, (req, res) => {
  const totalUsers = users.length;
  const activeApiKeys = apiKeys.filter(k => k.status === 'active').length;
  const connectedUsers = users.filter(u => u.online).length || 0;

  res.json({
    totalUsers,
    activeApiKeys,
    connectedUsers,
    systemStatus: 'online',
    users: users.map(u => ({
      id: u.id,
      username: u.username,
      role: u.role,
      apiKey: u.apiKey,
      createdAt: u.createdAt
    })),
    apiKeys: apiKeys
  });
});

// GET /api/ai/status
app.get('/api/ai/status', (req, res) => {
  res.json({
    status: 'online',
    message: 'AI Connected Successfully',
    checker: false
  });
});

// Export the serverless function
exports.handler = serverless(app);