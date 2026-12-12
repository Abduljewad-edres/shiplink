require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./src/config/db');

const app = express();
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, Postman)
    if (!origin) return callback(null, true);
    // Allow any netlify, vercel, or localhost origin
    const allowed = [
      process.env.CLIENT_URL,
      'http://localhost:5173',
      'http://localhost:3000',
    ].filter(Boolean);
    if (allowed.includes(origin) || origin.endsWith('.netlify.app') || origin.endsWith('.vercel.app')) {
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

app.get('/', (req, res) => res.json({ message: 'ShipLink API running' }));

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
