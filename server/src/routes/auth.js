const router = require('express').Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Business = require('../models/Business');
const audit = require('../utils/audit');

const signToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

// POST /api/auth/register — business self-registration
router.post('/register', async (req, res) => {
  const { name, email, password, businessName, phone } = req.body;
  if (!name || !email || !password || !businessName)
    return res.status(400).json({ message: 'Name, email, password, and business name are required' });

  const exists = await User.findOne({ email });
  if (exists) return res.status(409).json({ message: 'Email already registered' });

  const hash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name, email, password: hash,
    role: 'business', status: 'pending', isApproved: false,
    businessName, phone,
  });

  await Business.create({ user: user._id, businessName, phone, status: 'pending' });
  await audit(user._id, 'REGISTER', 'User', user._id, `Business registration: ${email}`);

  res.status(201).json({
    message: 'Registration successful. Await admin approval.',
    user: { id: user._id, name: user.name, email: user.email },
  });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ message: 'Email and password required' });

  const user = await User.findOne({ email });
  if (!user) return res.status(401).json({ message: 'Invalid credentials' });

  const match = await bcrypt.compare(password, user.password);
  if (!match) return res.status(401).json({ message: 'Invalid credentials' });

  if (user.status === 'suspended')
    return res.status(403).json({ message: 'Account suspended. Contact admin.' });
  if (user.status === 'rejected')
    return res.status(403).json({ message: 'Account rejected. Contact admin.' });

  // Load driver profile id if driver
  let driverProfileId = null;
  if (user.role === 'driver') {
    const Driver = require('../models/Driver');
    const driver = await Driver.findOne({ user: user._id });
    driverProfileId = driver?._id || null;
  }

  // Load business id if business
  let businessId = null;
  if (user.role === 'business') {
    const business = await Business.findOne({ user: user._id });
    businessId = business?._id || null;
  }

  res.json({
    token: signToken(user._id),
    user: {
      id: user._id, name: user.name, email: user.email,
      role: user.role, status: user.status, isApproved: user.isApproved,
      businessId, driverProfileId,
    },
  });
});

module.exports = router;
