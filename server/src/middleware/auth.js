const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer '))
    return res.status(401).json({ message: 'No token provided' });

  const token = authHeader.split(' ')[1];
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  req.user = await User.findById(decoded.id).select('-password');
  if (!req.user) return res.status(401).json({ message: 'User not found' });
  next();
};

const adminOnly = (req, res, next) => {
  if (req.user.role !== 'admin')
    return res.status(403).json({ message: 'Admin access required' });
  next();
};

const approvedOnly = (req, res, next) => {
  if (req.user.role === 'admin') return next(); // admin always passes
  if (req.user.status !== 'active' || !req.user.isApproved)
    return res.status(403).json({ message: 'Account not active or not yet approved' });
  next();
};

const driverOnly = (req, res, next) => {
  if (req.user.role !== 'driver')
    return res.status(403).json({ message: 'Driver access required' });
  next();
};

const adminOrDriver = (req, res, next) => {
  if (req.user.role === 'admin' || req.user.role === 'driver') return next();
  return res.status(403).json({ message: 'Access denied' });
};

module.exports = { protect, adminOnly, approvedOnly, driverOnly, adminOrDriver };
