const router = require('express').Router();
const Assignment = require('../models/Assignment');
const Shipment = require('../models/Shipment');
const ShipmentEvent = require('../models/ShipmentEvent');
const Driver = require('../models/Driver');
const Vehicle = require('../models/Vehicle');
const ProofOfDelivery = require('../models/ProofOfDelivery');
const { protect, driverOnly } = require('../middleware/auth');
const audit = require('../utils/audit');

const DRIVER_ALLOWED_TRANSITIONS = {
  'Created': ['Picked Up'],
  'Picked Up': ['In Transit'],
  'In Transit': ['Out for Delivery'],
  'Out for Delivery': ['Delivered', 'Failed'],
};

router.use(protect, driverOnly);

// GET /api/driver/assignments — driver's assigned deliveries
router.get('/assignments', async (req, res) => {
  const driver = await Driver.findOne({ user: req.user._id });
  if (!driver) return res.status(404).json({ message: 'Driver profile not found' });

  const assignments = await Assignment.find({ driver: driver._id })
    .populate({ path: 'shipment', populate: { path: 'business', select: 'businessName' } })
    .populate('vehicle', 'registrationNumber type')
    .sort({ createdAt: -1 });
  res.json(assignments);
});

// PATCH /api/driver/assignments/:id/status — update delivery status
router.patch('/assignments/:id/status', async (req, res) => {
  const { status, note } = req.body;
  const driver = await Driver.findOne({ user: req.user._id });
  if (!driver) return res.status(404).json({ message: 'Driver profile not found' });

  const assignment = await Assignment.findById(req.params.id).populate('shipment');
  if (!assignment) return res.status(404).json({ message: 'Assignment not found' });
  if (assignment.driver.toString() !== driver._id.toString())
    return res.status(403).json({ message: 'Not your assignment' });

  const currentStatus = assignment.shipment.status;
  const allowed = DRIVER_ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(status))
    return res.status(400).json({ message: `Cannot transition from ${currentStatus} to ${status}`, allowed });

  const previousStatus = currentStatus;
  await Shipment.findByIdAndUpdate(assignment.shipment._id, { status });
  await ShipmentEvent.create({
    shipment: assignment.shipment._id, previousStatus, status,
    note: note || '', updatedBy: req.user._id,
  });

  if (status === 'Delivered' || status === 'Failed') {
    await Assignment.findByIdAndUpdate(assignment._id, { status: 'Completed' });
    await Vehicle.findByIdAndUpdate(assignment.vehicle, { isAvailable: true });
  }

  await audit(req.user._id, 'DRIVER_STATUS_UPDATE', 'Shipment', assignment.shipment._id, `${previousStatus} → ${status}`);
  res.json({ message: 'Status updated', status });
});

// POST /api/driver/assignments/:id/proof — submit proof of delivery
router.post('/assignments/:id/proof', async (req, res) => {
  const { receivedBy, notes, imageUrl } = req.body;
  if (!receivedBy) return res.status(400).json({ message: 'receivedBy is required' });

  const driver = await Driver.findOne({ user: req.user._id });
  const assignment = await Assignment.findById(req.params.id).populate('shipment');
  if (!assignment) return res.status(404).json({ message: 'Assignment not found' });
  if (assignment.driver.toString() !== driver._id.toString())
    return res.status(403).json({ message: 'Not your assignment' });
  if (assignment.shipment.status !== 'Delivered')
    return res.status(400).json({ message: 'Shipment must be marked Delivered first' });

  const existing = await ProofOfDelivery.findOne({ shipment: assignment.shipment._id });
  if (existing) return res.status(409).json({ message: 'Proof already submitted' });

  const proof = await ProofOfDelivery.create({
    shipment: assignment.shipment._id,
    driver: driver._id,
    receivedBy, notes, imageUrl,
  });
  await audit(req.user._id, 'SUBMIT_PROOF', 'ProofOfDelivery', proof._id);
  res.status(201).json(proof);
});

module.exports = router;
