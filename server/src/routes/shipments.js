const router = require('express').Router();
const Shipment = require('../models/Shipment');
const ShipmentEvent = require('../models/ShipmentEvent');
const Business = require('../models/Business');
const { protect, approvedOnly } = require('../middleware/auth');
const { generateTrackingNumber } = require('../utils/tracking');
const audit = require('../utils/audit');

// POST /api/shipments — create
router.post('/', protect, approvedOnly, async (req, res) => {
  const { sender, recipient, pickup, delivery, parcel, deliveryFee, currency } = req.body;
  if (!sender?.name || !recipient?.name || !pickup?.city || !pickup?.address || !delivery?.city || !delivery?.address)
    return res.status(400).json({ message: 'sender, recipient, pickup and delivery details are required' });
  if (!deliveryFee || deliveryFee < 0)
    return res.status(400).json({ message: 'deliveryFee is required' });

  // Resolve business
  let business;
  if (req.user.role === 'admin') {
    const { businessId } = req.body;
    if (!businessId) return res.status(400).json({ message: 'businessId required for admin-created shipments' });
    business = await Business.findById(businessId);
  } else {
    business = await Business.findOne({ user: req.user._id });
  }
  if (!business) return res.status(404).json({ message: 'Business profile not found' });

  let trackingNumber, exists;
  do {
    trackingNumber = generateTrackingNumber();
    exists = await Shipment.findOne({ trackingNumber });
  } while (exists);

  const shipment = await Shipment.create({
    trackingNumber, business: business._id,
    createdBy: req.user._id,
    sender, recipient, pickup, delivery,
    parcel, deliveryFee, currency: currency || 'ETB',
  });

  await ShipmentEvent.create({
    shipment: shipment._id, status: 'Created',
    note: 'Shipment created', updatedBy: req.user._id,
  });
  await audit(req.user._id, 'CREATE_SHIPMENT', 'Shipment', shipment._id, trackingNumber);
  res.status(201).json(shipment);
});

// GET /api/shipments — list (admin sees all, business sees own)
router.get('/', protect, approvedOnly, async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (req.user.role !== 'admin') {
    const business = await Business.findOne({ user: req.user._id });
    if (!business) return res.json({ shipments: [], total: 0 });
    filter.business = business._id;
  }
  const shipments = await Shipment.find(filter)
    .populate('business', 'businessName')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));
  const total = await Shipment.countDocuments(filter);
  res.json({ shipments, total, page: Number(page), pages: Math.ceil(total / limit) });
});

// GET /api/shipments/track/:trackingNumber — public, no auth
router.get('/track/:trackingNumber', async (req, res) => {
  const shipment = await Shipment.findOne({ trackingNumber: req.params.trackingNumber })
    .select('trackingNumber status paymentStatus pickup delivery sender recipient parcel deliveryFee currency createdAt');
  if (!shipment) return res.status(404).json({ message: 'Shipment not found' });

  const events = await ShipmentEvent.find({ shipment: shipment._id })
    .select('status note createdAt previousStatus')
    .sort({ createdAt: 1 });
  res.json({ shipment, events });
});

// GET /api/shipments/:id — detail
router.get('/:id', protect, approvedOnly, async (req, res) => {
  const shipment = await Shipment.findById(req.params.id)
    .populate('business', 'businessName phone address')
    .populate('createdBy', 'name email');
  if (!shipment) return res.status(404).json({ message: 'Shipment not found' });

  if (req.user.role !== 'admin') {
    const business = await Business.findOne({ user: req.user._id });
    if (!business || shipment.business._id.toString() !== business._id.toString())
      return res.status(403).json({ message: 'Access denied' });
  }

  const events = await ShipmentEvent.find({ shipment: shipment._id })
    .sort({ createdAt: 1 })
    .populate('updatedBy', 'name');
  const Payment = require('../models/Payment');
  const payments = await Payment.find({ shipment: shipment._id, status: 'Confirmed' });
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);

  res.json({ shipment, events, payments, balance: shipment.deliveryFee - paid });
});

module.exports = router;
