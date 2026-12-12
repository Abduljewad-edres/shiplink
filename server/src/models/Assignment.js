const mongoose = require('mongoose');

const assignmentSchema = new mongoose.Schema({
  shipment: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true },
  driver: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver', required: true },
  vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
  assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['Assigned', 'Accepted', 'Completed', 'Cancelled'], default: 'Assigned' },
  notes: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('Assignment', assignmentSchema);
