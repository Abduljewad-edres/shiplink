const mongoose = require('mongoose');

const proofSchema = new mongoose.Schema({
  shipment: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true, unique: true },
  driver: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver', required: true },
  receivedBy: { type: String, required: true },
  notes: { type: String },
  imageUrl: { type: String }, // file reference (future upload integration)
  deliveredAt: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('ProofOfDelivery', proofSchema);
