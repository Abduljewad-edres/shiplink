const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  shipment: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
  business: { type: mongoose.Schema.Types.ObjectId, ref: 'Business', required: true },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'ETB' },
  method: { type: String, enum: ['Cash', 'Bank Transfer', 'Mobile Money', 'Other'], required: true },
  reference: { type: String },
  status: { type: String, enum: ['Pending', 'Confirmed', 'Rejected'], default: 'Confirmed' },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  notes: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('Payment', paymentSchema);
