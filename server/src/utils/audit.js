const AuditLog = require('../models/AuditLog');

const audit = async (userId, action, resource, resourceId, details) => {
  try {
    await AuditLog.create({ user: userId, action, resource, resourceId, details });
  } catch (_) { /* non-blocking */ }
};

module.exports = audit;
