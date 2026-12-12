const router = require('express').Router();
const bcrypt = require('bcrypt');
const User = require('../models/User');
const Business = require('../models/Business');
const Driver = require('../models/Driver');
const Vehicle = require('../models/Vehicle');
const Shipment = require('../models/Shipment');
const ShipmentEvent = require('../models/ShipmentEvent');
const Assignment = require('../models/Assignment');
const Payment = require('../models/Payment');
const AuditLog = require('../models/AuditLog');
const { protect, adminOnly } = require('../middleware/auth');
const audit = require('../utils/audit');

const VALID_STATUSES = ['Created', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered', 'Failed'];
const TERMINAL_SHIPMENT_STATUSES = ['Delivered', 'Failed'];
const ACTIVE_ASSIGNMENT_STATUSES = ['Assigned', 'Accepted'];

const completeAssignmentsAndFreeVehicles = async (assignments) => {
  if (assignments.length === 0) return;

  await Assignment.updateMany(
    { _id: { $in: assignments.map((a) => a._id) } },
    { status: 'Completed' }
  );

  const vehicleIds = [...new Set(assignments.map((a) => a.vehicle.toString()))];
  await Promise.all(
    vehicleIds.map(async (vehicleId) => {
      const stillBusy = await Assignment.exists({
        vehicle: vehicleId,
        status: { $in: ACTIVE_ASSIGNMENT_STATUSES },
      });
      if (!stillBusy) {
        await Vehicle.findByIdAndUpdate(vehicleId, { isAvailable: true });
      }
    })
  );
};

const releaseVehiclesForShipments = async (shipmentIds) => {
  const activeAssignments = await Assignment.find({
    shipment: { $in: shipmentIds },
    status: { $in: ACTIVE_ASSIGNMENT_STATUSES },
  });
  await completeAssignmentsAndFreeVehicles(activeAssignments);
};

const syncCompletedAssignments = async () => {
  const activeAssignments = await Assignment.find({
    status: { $in: ACTIVE_ASSIGNMENT_STATUSES },
  }).populate('shipment', 'status');

  const finishedAssignments = activeAssignments.filter(
    (a) => !a.shipment || TERMINAL_SHIPMENT_STATUSES.includes(a.shipment.status)
  );
  await completeAssignmentsAndFreeVehicles(finishedAssignments);
};

router.use(protect, adminOnly);

// ── Businesses ────────────────────────────────────────────────
router.get('/businesses', async (req, res) => {
  const businesses = await Business.find().populate('user', 'name email status');
  res.json(businesses);
});

router.patch('/businesses/:id/status', async (req, res) => {
  const { status, notes } = req.body; // active | rejected | suspended | pending
  const business = await Business.findByIdAndUpdate(req.params.id, { status, notes }, { new: true });
  if (!business) return res.status(404).json({ message: 'Business not found' });

  const isApproved = status === 'active';
  await User.findByIdAndUpdate(business.user, { status, isApproved });
  if (isApproved) {
    business.approvedBy = req.user._id;
    business.approvedAt = new Date();
    await business.save();
  }
  await audit(req.user._id, `BUSINESS_${status.toUpperCase()}`, 'Business', business._id);
  res.json({ message: `Business ${status}`, business });
});

// ── Drivers ───────────────────────────────────────────────────
router.get('/drivers', async (req, res) => {
  const drivers = await Driver.find().populate('user', 'name email status');
  res.json(drivers);
});

router.post('/drivers', async (req, res) => {
  const { name, email, password, phone, licenseNumber, licenseExpiry } = req.body;
  if (!name || !email || !password || !phone || !licenseNumber)
    return res.status(400).json({ message: 'name, email, password, phone and licenseNumber required' });

  const exists = await User.findOne({ email });
  if (exists) return res.status(409).json({ message: 'Email already registered' });

  const hash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, password: hash, role: 'driver', status: 'active', isApproved: true });
  const driver = await Driver.create({ user: user._id, phone, licenseNumber, licenseExpiry });
  await User.findByIdAndUpdate(user._id, { driverProfile: driver._id });
  await audit(req.user._id, 'CREATE_DRIVER', 'Driver', driver._id, email);
  res.status(201).json({ user, driver });
});

router.patch('/drivers/:id', async (req, res) => {
  const driver = await Driver.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!driver) return res.status(404).json({ message: 'Driver not found' });
  res.json(driver);
});

// ── Vehicles ──────────────────────────────────────────────────
router.get('/vehicles', async (req, res) => {
  await syncCompletedAssignments();
  const vehicles = await Vehicle.find();
  res.json(vehicles);
});

router.post('/vehicles', async (req, res) => {
  const { registrationNumber, type, make, model } = req.body;
  if (!registrationNumber || !type)
    return res.status(400).json({ message: 'registrationNumber and type required' });
  const vehicle = await Vehicle.create({ registrationNumber, type, make, model });
  await audit(req.user._id, 'CREATE_VEHICLE', 'Vehicle', vehicle._id, registrationNumber);
  res.status(201).json(vehicle);
});

router.patch('/vehicles/:id', async (req, res) => {
  const vehicle = await Vehicle.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!vehicle) return res.status(404).json({ message: 'Vehicle not found' });
  res.json(vehicle);
});

// ── Assignments ───────────────────────────────────────────────
router.get('/assignments', async (req, res) => {
  await syncCompletedAssignments();
  const assignments = await Assignment.find()
    .populate('shipment', 'trackingNumber status recipient delivery')
    .populate({ path: 'driver', populate: { path: 'user', select: 'name' } })
    .populate('vehicle', 'registrationNumber type')
    .sort({ createdAt: -1 });
  res.json(assignments);
});

// GET /api/admin/unassigned-shipments — shipments not yet assigned
router.get('/unassigned-shipments', async (req, res) => {
  // Find shipment IDs that already have an active assignment
  const activeAssignments = await Assignment.find({ status: { $in: ['Assigned', 'Accepted'] } }).select('shipment');
  const assignedIds = activeAssignments.map((a) => a.shipment.toString());

  const shipments = await Shipment.find({
    status: { $in: ['Created', 'Picked Up', 'In Transit', 'Out for Delivery'] },
    _id: { $nin: assignedIds },
  })
    .populate('business', 'businessName')
    .sort({ createdAt: -1 })
    .limit(100);

  res.json(shipments);
});

router.post('/assignments', async (req, res) => {
  const { shipmentId, driverId, vehicleId, notes } = req.body;
  if (!shipmentId || !driverId || !vehicleId)
    return res.status(400).json({ message: 'shipmentId, driverId, vehicleId required' });

  await syncCompletedAssignments();

  const shipment = await Shipment.findById(shipmentId);
  if (!shipment) return res.status(404).json({ message: 'Shipment not found' });
  if (TERMINAL_SHIPMENT_STATUSES.includes(shipment.status))
    return res.status(400).json({ message: `Cannot assign a ${shipment.status} shipment` });

  const existing = await Assignment.findOne({ shipment: shipmentId, status: { $in: ACTIVE_ASSIGNMENT_STATUSES } });
  if (existing) return res.status(409).json({ message: 'Shipment already assigned' });

  const vehicle = await Vehicle.findById(vehicleId);
  if (!vehicle) return res.status(404).json({ message: 'Vehicle not found' });
  if (!vehicle.isAvailable)
    return res.status(409).json({ message: 'Vehicle is currently assigned to another active shipment' });

  const assignment = await Assignment.create({
    shipment: shipmentId, driver: driverId, vehicle: vehicleId,
    assignedBy: req.user._id, notes,
  });
  await Vehicle.findByIdAndUpdate(vehicleId, { isAvailable: false });
  await audit(req.user._id, 'ASSIGN_DELIVERY', 'Assignment', assignment._id);
  res.status(201).json(assignment);
});

// ── Shipments ─────────────────────────────────────────────────
router.get('/shipments', async (req, res) => {
  const { status, paymentStatus, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  const shipments = await Shipment.find(filter)
    .populate('business', 'businessName phone address')
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));
  const total = await Shipment.countDocuments(filter);
  res.json({ shipments, total, page: Number(page), pages: Math.ceil(total / limit) });
});

router.patch('/shipments/:id/status', async (req, res) => {
  const { status, note } = req.body;
  if (!VALID_STATUSES.includes(status))
    return res.status(400).json({ message: 'Invalid status', validStatuses: VALID_STATUSES });

  const shipment = await Shipment.findById(req.params.id);
  if (!shipment) return res.status(404).json({ message: 'Shipment not found' });

  const previousStatus = shipment.status;
  shipment.status = status;
  await shipment.save();

  if (TERMINAL_SHIPMENT_STATUSES.includes(status)) {
    await releaseVehiclesForShipments([shipment._id]);
  }

  await ShipmentEvent.create({ shipment: shipment._id, previousStatus, status, note: note || '', updatedBy: req.user._id });
  await audit(req.user._id, 'UPDATE_STATUS', 'Shipment', shipment._id, `${previousStatus} → ${status}`);
  res.json(shipment);
});

// ── Payments ──────────────────────────────────────────────────
router.get('/payments', async (req, res) => {
  const payments = await Payment.find()
    .populate('shipment', 'trackingNumber deliveryFee')
    .populate('business', 'businessName')
    .populate('recordedBy', 'name')
    .sort({ createdAt: -1 });
  res.json(payments);
});

router.post('/payments', async (req, res) => {
  const { shipmentId, amount, method, reference, notes } = req.body;
  if (!shipmentId || !amount || !method)
    return res.status(400).json({ message: 'shipmentId, amount, method required' });

  const shipment = await Shipment.findById(shipmentId);
  if (!shipment) return res.status(404).json({ message: 'Shipment not found' });

  const payment = await Payment.create({
    shipment: shipmentId, business: shipment.business,
    amount, method, reference, notes,
    recordedBy: req.user._id,
  });

  // Recalculate payment status
  const payments = await Payment.find({ shipment: shipmentId, status: 'Confirmed' });
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  const paymentStatus = paid >= shipment.deliveryFee ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';
  await Shipment.findByIdAndUpdate(shipmentId, { paymentStatus });

  await audit(req.user._id, 'RECORD_PAYMENT', 'Payment', payment._id, `${amount} ${shipment.currency}`);
  res.status(201).json(payment);
});

// ── Dashboard Stats ───────────────────────────────────────────
router.get('/stats', async (req, res) => {
  const [totalShipments, delivered, inTransit, pending, unpaidCount, businesses] = await Promise.all([
    Shipment.countDocuments(),
    Shipment.countDocuments({ status: 'Delivered' }),
    Shipment.countDocuments({ status: 'In Transit' }),
    Shipment.countDocuments({ status: 'Created' }),
    Shipment.countDocuments({ paymentStatus: 'Unpaid' }),
    Business.countDocuments({ status: 'pending' }),
  ]);
  const revenueResult = await Payment.aggregate([
    { $match: { status: 'Confirmed' } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const revenue = revenueResult[0]?.total || 0;
  res.json({ totalShipments, delivered, inTransit, pending, unpaidCount, pendingBusinesses: businesses, revenue });
});

// ── Audit Logs ────────────────────────────────────────────────
router.get('/audit-logs', async (req, res) => {
  const logs = await AuditLog.find()
    .populate('user', 'name email')
    .sort({ createdAt: -1 })
    .limit(100);
  res.json(logs);
});

module.exports = router;
