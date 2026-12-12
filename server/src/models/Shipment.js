const mongoose = require('mongoose');

const STATUSES = ['Created', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered', 'Failed'];

const shipmentSchema = new mongoose.Schema({
  trackingNumber: { type: String, required: true, unique: true, index: true },
  business: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

  sender: {
    name: { type: String, required: true },
    phone: { type: String },
  },
  recipient: {
    name: { type: String, required: true },
    phone: { type: String },
  },
  pickup: {
    city: { type: String, required: true },
    address: { type: String, required: true },
  },
  delivery: {
    city: { type: String, required: true },
    address: { type: String, required: true },
  },
  parcel: {
    description: { type: String },
    weightKg: { type: Number },
  },

  deliveryFee: { type: Number, required: true, default: 0 },
  currency: { type: String, default: 'ETB' },

  status: { type: String, enum: STATUSES, default: 'Created' },
  paymentStatus: { type: String, enum: ['Unpaid', 'Partial', 'Paid'], default: 'Unpaid' },
}, { timestamps: true });

module.exports = mongoose.model('Shipment', shipmentSchema);
