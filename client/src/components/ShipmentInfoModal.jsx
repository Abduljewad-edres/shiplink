import { Link } from 'react-router-dom';
import { X } from 'lucide-react';

const STATUS_COLORS = {
  Created: 'blue',
  'Picked Up': 'yellow',
  'In Transit': 'orange',
  'Out for Delivery': 'purple',
  Delivered: 'green',
  Failed: 'red',
};

const PAYMENT_COLORS = {
  Paid: 'badge-green',
  Partial: 'badge-yellow',
  Unpaid: 'badge-red',
};

const ShipmentInfoModal = ({ shipment, onClose }) => {
  if (!shipment) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Shipment Information</h2>
            <p className="mono muted">{shipment.trackingNumber}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-badges">
          <span className={`badge badge-${STATUS_COLORS[shipment.status] || 'blue'}`}>{shipment.status}</span>
          <span className={`badge ${PAYMENT_COLORS[shipment.paymentStatus] || 'badge-red'}`}>{shipment.paymentStatus}</span>
          {shipment.createdAt && (
            <span className="muted">Created: {new Date(shipment.createdAt).toLocaleString()}</span>
          )}
        </div>

        <div className="detail-grid">
          <div className="detail-card">
            <h3>Sender</h3>
            <p><strong>{shipment.sender?.name || '—'}</strong></p>
            <p className="muted">Phone: {shipment.sender?.phone || '—'}</p>
            <p className="muted">Pickup City: {shipment.pickup?.city || '—'}</p>
            <p className="muted">Pickup Address: {shipment.pickup?.address || '—'}</p>
          </div>

          <div className="detail-card">
            <h3>Recipient</h3>
            <p><strong>{shipment.recipient?.name || '—'}</strong></p>
            <p className="muted">Phone: {shipment.recipient?.phone || '—'}</p>
            <p className="muted">Delivery City: {shipment.delivery?.city || '—'}</p>
            <p className="muted">Delivery Address: {shipment.delivery?.address || '—'}</p>
          </div>

          <div className="detail-card">
            <h3>Parcel</h3>
            <p>{shipment.parcel?.description || '—'}</p>
            <p className="muted">
              Weight: {shipment.parcel?.weightKg != null ? `${shipment.parcel.weightKg} kg` : '—'}
            </p>
          </div>

          <div className="detail-card">
            <h3>Fee &amp; Business</h3>
            <p><strong>{shipment.deliveryFee} {shipment.currency}</strong></p>
            <p className="muted">Business: {shipment.business?.businessName || '—'}</p>
            {shipment.business?.phone && <p className="muted">Biz Phone: {shipment.business.phone}</p>}
            {shipment.business?.address && <p className="muted">Biz Address: {shipment.business.address}</p>}
            {shipment.createdBy && (
              <p className="muted">Created By: {shipment.createdBy.name} ({shipment.createdBy.email})</p>
            )}
          </div>
        </div>

        <div className="form-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>Close</button>
          <Link to={`/shipments/${shipment._id}`} className="btn-primary" onClick={onClose}>
            Full Timeline &amp; Payments
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ShipmentInfoModal;
