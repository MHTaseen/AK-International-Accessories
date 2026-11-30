import { memo, useState } from 'react';
import { useCart } from '../context/CartContext.jsx';
import {
  buildAdminProductWhatsAppUrl,
  getProductDisplayTitle,
} from '../utils/whatsapp.js';
import './CartDrawer.css';

const CartDrawer = memo(function CartDrawer({
  onOpenProduct,
  whatsappNumber = '',
}) {
  const {
    items,
    drawerOpen,
    setDrawerOpen,
    pendingProduct,
    setPendingProduct,
    confirmGuestBooking,
    removeFromCart,
    toastMessage,
  } = useCart();

  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestAddress, setGuestAddress] = useState('');
  const [guestError, setGuestError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleGuestSubmit = async (e) => {
    e.preventDefault();
    setGuestError('');
    setSubmitting(true);
    const res = await confirmGuestBooking({
      name: guestName.trim(),
      phone: guestPhone.trim(),
      address: guestAddress.trim(),
    });
    setSubmitting(false);
    if (!res.ok) {
      setGuestError(res.error || 'Could not complete booking.');
      return;
    }
    setGuestName('');
    setGuestPhone('');
    setGuestAddress('');
  };

  return (
    <>
      {toastMessage && (
        <div className="cart-toast" role="status">
          {toastMessage}
        </div>
      )}

      {/* Guest Quick Booking Modal (captures WhatsApp phone for Admin Tracker) */}
      {pendingProduct && (
        <div
          className="cart-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Quick product booking"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingProduct(null);
          }}
        >
          <form className="cart-modal" onSubmit={handleGuestSubmit}>
            <div className="cart-modal__header">
              <h3 className="cart-modal__title">Book / Add to Cart</h3>
              <button
                type="button"
                className="cart-modal__close"
                onClick={() => setPendingProduct(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <p className="cart-modal__subtitle">
              Booking: <strong>{getProductDisplayTitle(pendingProduct)}</strong>. Enter your WhatsApp number so our team can reach out to confirm.
            </p>
            <input
              type="text"
              className="cart-modal__input"
              placeholder="Your Name"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              minLength={2}
              maxLength={80}
              required
              autoFocus
            />
            <input
              type="tel"
              className="cart-modal__input"
              placeholder="WhatsApp / Phone Number (e.g. 01XXXXXXXXX)"
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              minLength={7}
              maxLength={20}
              required
            />
            <input
              type="text"
              className="cart-modal__input"
              placeholder="Address (optional)"
              value={guestAddress}
              onChange={(e) => setGuestAddress(e.target.value)}
              maxLength={250}
            />
            {guestError && (
              <div className="cart-modal__error" role="alert">
                {guestError}
              </div>
            )}
            <div className="cart-modal__actions">
              <button
                type="button"
                className="cart-modal__cancel"
                onClick={() => setPendingProduct(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="cart-modal__submit"
                disabled={submitting}
              >
                {submitting ? 'Booking...' : 'Confirm & Add to Cart'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cart Drawer */}
      {drawerOpen && (
        <div
          className="cart-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping cart"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="cart-drawer">
            <div className="cart-drawer__header">
              <h2 className="cart-drawer__title">Your Cart ({items.length})</h2>
              <button
                type="button"
                className="cart-drawer__close"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close cart"
              >
                ×
              </button>
            </div>

            {items.length === 0 ? (
              <p className="cart-drawer__empty">
                Your cart is empty. Click &quot;Book / Cart&quot; on any product to add it here.
              </p>
            ) : (
              <div className="cart-drawer__list">
                {items.map(({ product, quantity }) => (
                  <div key={product.id} className="cart-drawer__item">
                    <div className="cart-drawer__item-info">
                      <button
                        type="button"
                        className="cart-drawer__item-name"
                        onClick={() => {
                          setDrawerOpen(false);
                          onOpenProduct?.(product.id);
                        }}
                      >
                        {getProductDisplayTitle(product)}
                      </button>
                      <span className="cart-drawer__item-meta">
                        {product.categoryName} • Qty: {quantity}
                      </span>
                    </div>
                    <div className="cart-drawer__item-actions">
                      <a
                        href={buildAdminProductWhatsAppUrl(product, whatsappNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="cart-drawer__wa-btn"
                      >
                        WhatsApp
                      </a>
                      <button
                        type="button"
                        className="cart-drawer__remove-btn"
                        onClick={() => removeFromCart(product.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
});

export default CartDrawer;
