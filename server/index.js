require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const connectDB = require('./src/config/db');

const app = express();
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, Postman)
    if (!origin) return callback(null, true);
    // Allow configured client, Render, Netlify, Vercel, or localhost origins
    const allowed = [
      process.env.CLIENT_URL,
      process.env.RENDER_EXTERNAL_URL,
      'http://localhost:5173',
      'http://localhost:3000',
    ].filter(Boolean);
    if (
      allowed.includes(origin) ||
      origin.endsWith('.onrender.com') ||
      origin.endsWith('.netlify.app') ||
      origin.endsWith('.vercel.app')
    ) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked: ${origin}`));
  },
  credentials: true,
}));
app.use(express.json());

app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/admin', require('./src/routes/admin'));
app.use('/api/shipments', require('./src/routes/shipments'));
app.use('/api/driver', require('./src/routes/driver'));

app.get('/api/health', (req, res) => res.json({ message: 'ShipLink API running' }));

const clientDistPath = path.join(__dirname, '../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ message: 'API route not found' });
    }
    return res.sendFile(path.join(clientDistPath, 'index.html'));
  });
} else {
  app.get('/', (req, res) => res.json({ message: 'ShipLink API running' }));
}

app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(500).json({ message: err.message || 'Server error' });
});

const PORT = process.env.PORT || 5000;

const seedAdmin = async () => {
  const User = require('./src/models/User');
  const exists = await User.findOne({ role: 'admin' });
  if (!exists) {
    const bcrypt = require('bcrypt');
    await User.create({
      name: 'Admin',
      email: 'admin@shiplink.com',
      password: await bcrypt.hash('admin123', 10),
      role: 'admin',
      status: 'active',
      isApproved: true,
    });
    console.log('Admin seeded: admin@shiplink.com / admin123');
  }
};

connectDB()
  .then(seedAdmin)
  .then(() => app.listen(PORT, () => console.log(`Server running on port ${PORT}`)))
  .catch((err) => { console.error(err.message); process.exit(1); });
