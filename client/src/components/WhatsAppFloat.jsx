import { memo, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { normalizeWhatsAppDigits } from '../utils/whatsapp.js';
import './WhatsAppFloat.css';

const DEFAULT_MESSAGE =
  'Hello AK iNTERNATIONAL, I would like to inquire about your phone accessories.';

const WhatsAppFloat = memo(function WhatsAppFloat({
  whatsappNumber = '',
  onConfigUpdated,
}) {
  const { isAdmin } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [inputNumber, setInputNumber] = useState(whatsappNumber);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setInputNumber(whatsappNumber);
  }, [whatsappNumber]);

  const cleanDigits = normalizeWhatsAppDigits(whatsappNumber);
  const href = cleanDigits
    ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(DEFAULT_MESSAGE)}`
    : `https://wa.me/?text=${encodeURIComponent(DEFAULT_MESSAGE)}`;

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/site-config/whatsapp', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({ whatsappNumber: inputNumber.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not save WhatsApp number.');
        return;
      }
      if (data.config) onConfigUpdated?.(data.config);
      setModalOpen(false);
    } catch {
      setError('Unable to reach server.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="whatsapp-float-wrap">
        {isAdmin && (
          <button
            type="button"
            className="whatsapp-float__edit-btn"
            onClick={() => {
              setError('');
              setModalOpen(true);
            }}
            title="Set Admin WhatsApp Number"
          >
            Edit #
          </button>
        )}

        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="whatsapp-float"
          aria-label="Chat with admin on WhatsApp"
          title={whatsappNumber ? `Chat on WhatsApp (${whatsappNumber})` : 'Chat on WhatsApp'}
        >
          <svg
            className="whatsapp-float__icon"
            width="30"
            height="30"
            viewBox="0 0 32 32"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M16.01 3.2c-7.07 0-12.8 5.73-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 28.8l6.58-1.73a12.75 12.75 0 0 0 6.33 1.68h.01c7.06 0 12.8-5.73 12.8-12.79 0-3.42-1.33-6.63-3.75-9.05A12.72 12.72 0 0 0 16.01 3.2Zm0 23.38h-.01a10.6 10.6 0 0 1-5.4-1.48l-.39-.23-3.9 1.02 1.04-3.8-.25-.4a10.56 10.56 0 0 1-1.63-5.64c0-5.85 4.76-10.6 10.62-10.6 2.84 0 5.5 1.1 7.5 3.11a10.53 10.53 0 0 1 3.11 7.5c0 5.86-4.76 10.61-10.61 10.61Zm5.82-7.95c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.5-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.18.21-.37.24-.69.08-.32-.16-1.34-.5-2.56-1.58-.95-.84-1.59-1.88-1.77-2.2-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.18.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66s1.15 3.09 1.31 3.3c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.67.77.24 1.46.21 2.01.13.61-.09 1.89-.77 2.15-1.52.27-.75.27-1.38.19-1.52-.08-.13-.29-.21-.61-.37Z" />
          </svg>
        </a>
      </div>

      {modalOpen && isAdmin && (
        <div
          className="wa-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Set Admin WhatsApp Number"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <form className="wa-modal" onSubmit={handleSave}>
            <div className="wa-modal__header">
              <h3 className="wa-modal__title">Admin WhatsApp Number</h3>
              <button
                type="button"
                className="wa-modal__close"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <p className="wa-modal__hint">
              Enter your WhatsApp number (e.g. 01600332120 or +8801600332120). All WhatsApp buttons on the website will use this number.
            </p>
            <input
              type="tel"
              className="wa-modal__input"
              placeholder="e.g. 01600332120"
              value={inputNumber}
              onChange={(e) => setInputNumber(e.target.value)}
              maxLength={25}
              autoFocus
            />
            {error && (
              <div className="wa-modal__error" role="alert">
                {error}
              </div>
            )}
            <div className="wa-modal__actions">
              <button
                type="button"
                className="wa-modal__cancel"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="wa-modal__save"
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Number'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
});

export default WhatsAppFloat;
