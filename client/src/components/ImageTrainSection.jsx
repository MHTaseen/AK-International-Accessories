import { memo, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { getProductDisplayTitle } from '../utils/whatsapp.js';
import './ImageTrainSection.css';

const ImageTrainSection = memo(function ImageTrainSection({
  items = [],
  onOpenProduct,
  onConfigUpdated,
}) {
  const { isAdmin } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [imageUrl, setImageUrl] = useState('');
  const [productId, setProductId] = useState('');
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!modalOpen || !isAdmin) return;
    fetch('/api/products/admin', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.products)) setProducts(d.products);
      })
      .catch(() => {});
  }, [modalOpen, isAdmin]);

  const handleUploadImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('files', file);
      const res = await fetch('/api/uploads', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.files?.[0]?.url) {
        setError(data.error || 'Image upload failed.');
        return;
      }
      setImageUrl(data.files[0].url);
    } catch {
      setError('Unable to upload image.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddTrainItem = async (event) => {
    event.preventDefault();
    if (!imageUrl) {
      setError('Please upload a product image first.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/site-config/image-train', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          imageUrl,
          productId,
          caption: caption.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not add image to train.');
        return;
      }
      if (data.config) onConfigUpdated?.(data.config);
      setImageUrl('');
      setProductId('');
      setCaption('');
      setModalOpen(false);
    } catch {
      setError('Unable to reach server.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (itemId, event) => {
    event.stopPropagation();
    try {
      const res = await fetch(
        `/api/site-config/image-train/${encodeURIComponent(itemId)}`,
        {
          method: 'DELETE',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
          credentials: 'same-origin',
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.config) {
        onConfigUpdated?.(data.config);
      }
    } catch {
      // ignore
    }
  };

  if (items.length === 0 && !isAdmin) return null;

  // Duplicate list seamlessly for smooth infinite left-to-right loop when >= 1 item
  const loopItems = items.length > 0 ? [...items, ...items] : [];

  return (
    <section className="image-train" aria-label="Featured products showcase train">
      <div className="image-train__card">
        {isAdmin && (
          <div className="image-train__admin-bar">
            <span className="image-train__admin-label">
              Image Train ({items.length})
            </span>
            <button
              type="button"
              className="image-train__add-btn"
              onClick={() => {
                setError('');
                setModalOpen(true);
              }}
            >
              + Add Image
            </button>
          </div>
        )}

        {items.length === 0 ? (
          <div className="image-train__empty">
            No images in the train yet. Click &quot;+ Add Image&quot; to add clickable product images.
          </div>
        ) : (
          <div className="image-train__viewport">
            <div
              className="image-train__track"
              style={{
                '--train-duration': `${Math.max(14, items.length * 4)}s`,
              }}
            >
              {loopItems.map((item, idx) => (
                <div
                  key={`${item.id}-${idx}`}
                  className="image-train__slide"
                  onClick={() => {
                    if (item.productId) onOpenProduct?.(item.productId);
                  }}
                  role={item.productId ? 'button' : undefined}
                  tabIndex={item.productId ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (
                      item.productId &&
                      (e.key === 'Enter' || e.key === ' ')
                    ) {
                      e.preventDefault();
                      onOpenProduct?.(item.productId);
                    }
                  }}
                >
                  <img
                    src={item.imageUrl}
                    alt={item.caption || 'Featured product'}
                    className="image-train__img"
                    loading="lazy"
                    decoding="async"
                  />
                  {item.caption && (
                    <span className="image-train__caption">{item.caption}</span>
                  )}
                  {isAdmin && idx < items.length && (
                    <button
                      type="button"
                      className="image-train__remove-btn"
                      aria-label="Remove from train"
                      onClick={(e) => handleDeleteItem(item.id, e)}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {modalOpen && isAdmin && (
        <div
          className="train-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add image to train"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <form className="train-modal" onSubmit={handleAddTrainItem}>
            <div className="train-modal__header">
              <h3 className="train-modal__title">Add Image to Train</h3>
              <button
                type="button"
                className="train-modal__close"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="train-modal__field">
              <span className="train-modal__label">Upload Product Image</span>
              <label className="train-modal__upload-btn">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  onChange={handleUploadImage}
                  className="train-modal__file-input"
                />
                <span>{uploading ? 'Uploading...' : 'Choose Image from Device'}</span>
              </label>
              {imageUrl && (
                <img src={imageUrl} alt="Preview" className="train-modal__preview" />
              )}
            </div>

            <div className="train-modal__field">
              <label className="train-modal__label" htmlFor="train-product-select">
                Link to Product (opens Product Details on click)
              </label>
              <select
                id="train-product-select"
                className="train-modal__select"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
              >
                <option value="">-- Select a product (optional) --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {getProductDisplayTitle(p)} ({p.categoryName})
                  </option>
                ))}
              </select>
            </div>

            <div className="train-modal__field">
              <label className="train-modal__label" htmlFor="train-caption-input">
                Caption (optional)
              </label>
              <input
                id="train-caption-input"
                type="text"
                className="train-modal__input"
                placeholder="e.g. MagSafe Armor Case"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={100}
              />
            </div>

            {error && (
              <div className="train-modal__error" role="alert">
                {error}
              </div>
            )}

            <div className="train-modal__actions">
              <button
                type="button"
                className="train-modal__cancel"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="train-modal__save"
                disabled={saving || uploading}
              >
                {saving ? 'Adding...' : 'Add to Train'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
});

export default ImageTrainSection;
