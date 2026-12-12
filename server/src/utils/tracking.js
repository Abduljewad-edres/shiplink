const crypto = require('crypto');

/**
 * Generates a unique tracking number like SL-20261016-A3F2B1
 */
const generateTrackingNumber = () => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SL-${date}-${random}`;
};

module.exports = { generateTrackingNumber };
