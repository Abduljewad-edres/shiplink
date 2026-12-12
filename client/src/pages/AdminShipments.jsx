import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import ShipmentInfoModal from '../components/ShipmentInfoModal';

const STATUSES = ['', 'Created', 'Picked Up', 'In Transit', 'Out for Delivery', 'Delivered', 'Failed'];
const STATUS_COLORS = { Created: 'blue', 'Picked Up': 'yellow', 'In Transit': 'orange', 'Out for Delivery': 'purple', Delivered: 'green', Failed: 'red' };

const AdminShipments = () => {
  const [data, setData] = useState({ shipments: [], total: 0, pages: 1 });
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedShipment, setSelectedShipment] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ page, limit: 20 });
    if (statusFilter) params.append('status', statusFilter);
    api.get(`/admin/shipments?${params}`)
      .then(({ data }) => setData(data))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load shipments'))
      .finally(() => setLoading(false));
  }, [page, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const updateStatus = async (id, status) => {
    try {
      await api.patch(`/admin/shipments/${id}/status`, { status });
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update status');
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <h1>All Shipments</h1>
        <div className="filter-row">
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            {STATUSES.map((s) => <option key={s} value={s}>{s || 'All statuses'}</option>)}
          </select>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      {loading ? (
        <p className="loading-text">Loading...</p>
      ) : data.shipments.length === 0 ? (
        <p className="loading-text">No shipments found.</p>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Tracking #</th><th>Business</th><th>Sender &amp; Pickup</th><th>Recipient &amp; Delivery</th>
                <th>Parcel</th><th>Fee</th><th>Status</th><th>Payment</th><th>Update</th><th></th>
              </tr>
            </thead>
            <tbody>
              {data.shipments.map((s) => (
                <tr key={s._id}>
                  <td className="mono">
                    <Link to={`/shipments/${s._id}`}>{s.trackingNumber}</Link>
                  </td>
                  <td>
                    <div className="cell-stack">
                      <span>{s.business?.businessName || '—'}</span>
                      {s.createdBy?.name && <span className="cell-sub">{s.createdBy.name}</span>}
                    </div>
                  </td>
                  <td>
                    <div className="cell-stack">
                      <span>{s.sender?.name || '—'}</span>
                      <span className="cell-sub">{s.sender?.phone || 'No phone'}</span>
                      <span className="cell-sub">{s.pickup?.address}, {s.pickup?.city}</span>
                    </div>
                  </td>
                  <td>
                    <div className="cell-stack">
                      <span>{s.recipient?.name || '—'}</span>
                      <span className="cell-sub">{s.recipient?.phone || 'No phone'}</span>
                      <span className="cell-sub">{s.delivery?.address}, {s.delivery?.city}</span>
                    </div>
                  </td>
                  <td>
                    <div className="cell-stack">
                      <span>{s.parcel?.description || '—'}</span>
                      {s.parcel?.weightKg != null && <span className="cell-sub">{s.parcel.weightKg} kg</span>}
                    </div>
                  </td>
                  <td>{s.deliveryFee} {s.currency}</td>
                  <td><span className={`badge badge-${STATUS_COLORS[s.status] || 'blue'}`}>{s.status}</span></td>
                  <td>
                    <span className={`badge ${s.paymentStatus === 'Paid' ? 'badge-green' : s.paymentStatus === 'Partial' ? 'badge-yellow' : 'badge-red'}`}>
                      {s.paymentStatus}
                    </span>
                  </td>
                  <td>
                    <select value={s.status} onChange={(e) => updateStatus(s._id, e.target.value)}>
                      {STATUSES.filter(Boolean).map((st) => <option key={st}>{st}</option>)}
                    </select>
                  </td>
                  <td>
                    <button type="button" className="btn-ghost small" onClick={() => setSelectedShipment(s)}>
                      Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="pagination">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn-ghost">Prev</button>
        <span>Page {page} of {data.pages}</span>
        <button disabled={page >= data.pages} onClick={() => setPage(page + 1)} className="btn-ghost">Next</button>
      </div>

      <ShipmentInfoModal shipment={selectedShipment} onClose={() => setSelectedShipment(null)} />
    </div>
  );
};

export default AdminShipments;
