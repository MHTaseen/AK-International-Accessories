import { memo, useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { buildClientWhatsAppUrl } from '../utils/whatsapp.js';
import './AdminTrackerPage.css';

const AdminTrackerPage = memo(function AdminTrackerPage({
  onBackHome,
  onOpenProduct,
  onTrackerChanged,
}) {
  const { isAdmin } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTracker = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cart/tracker', { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not load cart tracker.');
        return;
      }
      if (Array.isArray(data.events)) {
        setEvents(data.events);
      }
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) loadTracker();
  }, [isAdmin, loadTracker]);

  if (!isAdmin) return null;

  const handleToggleStatus = async (eventItem) => {
    const nextStatus = eventItem.status === 'contacted' ? 'new' : 'contacted';
    try {
      const res = await fetch(`/api/cart/tracker/${encodeURIComponent(eventItem.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.event) {
        setEvents((prev) =>
          prev.map((e) => (e.id === data.event.id ? data.event : e))
        );
        onTrackerChanged?.();
      }
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id) => {
    try {
      const res = await fetch(`/api/cart/tracker/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin',
      });
      if (res.ok) {
        setEvents((prev) => prev.filter((e) => e.id !== id));
        onTrackerChanged?.();
      }
    } catch {
      // ignore
    }
  };

  return (
    <section className="admin-tracker" aria-label="Cart booking tracker">
      <div className="admin-tracker__container">
        <div className="admin-tracker__header">
          <div>
            <h1 className="admin-tracker__title">Client Cart &amp; Booking Tracker</h1>
            <p className="admin-tracker__subtitle">
              Track every client who added or booked a product in their cart and message them directly on WhatsApp.
            </p>
          </div>
          <div className="admin-tracker__header-actions">
            <button
              type="button"
              className="admin-tracker__btn"
              onClick={loadTracker}
            >
              Refresh
            </button>
            <button
              type="button"
              className="admin-tracker__btn"
              onClick={onBackHome}
            >
              ← Back to Home
            </button>
          </div>
        </div>

        {error && (
          <div className="admin-tracker__error" role="alert">
            {error}
          </div>
        )}

        <div className="admin-tracker__card">
          {loading ? (
            <p className="admin-tracker__empty">Loading tracker activity...</p>
          ) : events.length === 0 ? (
            <p className="admin-tracker__empty">
              No clients have added products to their cart yet. Activity will appear here in real time.
            </p>
          ) : (
            <div className="admin-tracker__list">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className={`admin-tracker__item${
                    ev.status === 'contacted' ? ' is-contacted' : ''
                  }`}
                >
                  <div className="admin-tracker__info">
                    <div className="admin-tracker__top-row">
                      <span className="admin-tracker__customer">{ev.customerName}</span>
                      <span
                        className={`admin-tracker__status${
                          ev.status === 'contacted' ? ' is-contacted' : ''
                        }`}
                      >
                        {ev.status === 'contacted' ? 'Contacted' : 'New Lead'}
                      </span>
                      <span className="admin-tracker__time">
                        {new Date(ev.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <div className="admin-tracker__product-row">
                      Product:{' '}
                      <button
                        type="button"
                        className="admin-tracker__product-link"
                        onClick={() => onOpenProduct?.(ev.productId)}
                      >
                        {ev.productTitle}
                      </button>
                      {ev.categoryName && (
                        <span className="admin-tracker__cat-pill">{ev.categoryName}</span>
                      )}
                    </div>

                    <div className="admin-tracker__contact-row">
                      <span>Phone: <strong>{ev.customerPhone}</strong></span>
                      {ev.customerEmail && <span>Email: {ev.customerEmail}</span>}
                      {ev.customerAddress && <span>Address: {ev.customerAddress}</span>}
                    </div>
                  </div>

                  <div className="admin-tracker__actions">
                    <a
                      href={buildClientWhatsAppUrl(ev)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="admin-tracker__wa-btn"
                      onClick={() => {
                        if (ev.status !== 'contacted') handleToggleStatus(ev);
                      }}
                    >
                      WhatsApp Client
                    </a>
                    <button
                      type="button"
                      className="admin-tracker__small-btn"
                      onClick={() => handleToggleStatus(ev)}
                    >
                      {ev.status === 'contacted' ? 'Mark New' : 'Mark Contacted'}
                    </button>
                    <button
                      type="button"
                      className="admin-tracker__small-btn admin-tracker__small-btn--danger"
                      onClick={() => handleDelete(ev.id)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
});

export default AdminTrackerPage;
