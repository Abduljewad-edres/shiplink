import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../api/axios';
import { CheckCircle, Circle } from 'lucide-react';

const ALL_STATUSES = ['Created', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered'];

const ShipmentDetail = () => {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/shipments/${id}`)
      .then(({ data }) => setData(data))
      .catch((err) => setError(err.response?.data?.message || 'Not found'));
  }, [id]);

  if (error) return <div className="page"><div className="alert error">{error}</div></div>;
  if (!data) return <div className="page"><p className="loading-text">Loading...</p></div>;

  const { shipment, events, payments, balance } = data;
  const currentIndex = ALL_STATUSES.indexOf(shipment.status);
  const paid = payments?.reduce((s, p) => s + p.amount, 0) || 0;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Shipment Details</h1>
          <p className="mono tracking-num">{shipment.trackingNumber}</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className={`badge badge-${shipment.paymentStatus === 'Paid' ? 'green' : shipment.paymentStatus === 'Partial' ? 'yellow' : 'red'}`}>
            {shipment.paymentStatus}
          </span>
        </div>
      </div>

      <div className="detail-grid">
        <div className="detail-card">
          <h3>Sender &amp; Pickup</h3>
          <p><strong>{shipment.sender?.name || '—'}</strong></p>
          <p className="muted">Phone: {shipment.sender?.phone || '—'}</p>
          <p className="muted">City: {shipment.pickup?.city || '—'}</p>
          <p className="muted">Address: {shipment.pickup?.address || '—'}</p>
        </div>
        <div className="detail-card">
          <h3>Recipient &amp; Delivery</h3>
          <p><strong>{shipment.recipient?.name || '—'}</strong></p>
          <p className="muted">Phone: {shipment.recipient?.phone || '—'}</p>
          <p className="muted">City: {shipment.delivery?.city || '—'}</p>
          <p className="muted">Address: {shipment.delivery?.address || '—'}</p>
        </div>
        <div className="detail-card">
          <h3>Parcel</h3>
          <p>{shipment.parcel?.description || '—'}</p>
          <p className="muted">
            Weight: {shipment.parcel?.weightKg != null ? `${shipment.parcel.weightKg} kg` : '—'}
          </p>
        </div>
        <div className="detail-card">
          <h3>Payment &amp; Business</h3>
          <p><strong>{shipment.deliveryFee} {shipment.currency}</strong></p>
          <p className="muted">Paid: {paid} {shipment.currency}</p>
          <p className="muted">Balance: {balance} {shipment.currency}</p>
          {shipment.business?.businessName && (
            <p className="muted">Business: {shipment.business.businessName}</p>
          )}
          {shipment.business?.phone && (
            <p className="muted">Biz Phone: {shipment.business.phone}</p>
          )}
          {shipment.createdBy?.name && (
            <p className="muted">Created By: {shipment.createdBy.name} ({shipment.createdBy.email})</p>
          )}
        </div>
      </div>

      <div className="timeline-card">
        <h2>Status</h2>
        <div className="timeline">
          {ALL_STATUSES.map((status, i) => (
            <div key={status} className={`timeline-step ${i <= currentIndex ? 'done' : ''}`}>
              {i <= currentIndex ? <CheckCircle size={20} /> : <Circle size={20} />}
              <span>{status}</span>
            </div>
          ))}
        </div>
        {shipment.status === 'Failed' && <p className="alert error" style={{ marginTop: 12 }}>Delivery failed — see history below</p>}
      </div>

      <div className="events-card">
        <h2>History</h2>
        {events.map((ev) => (
          <div key={ev._id} className="event-item">
            <span className="event-status">{ev.status}</span>
            {ev.note && <span className="event-note">{ev.note}</span>}
            <span className="muted">{new Date(ev.createdAt).toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ShipmentDetail;
