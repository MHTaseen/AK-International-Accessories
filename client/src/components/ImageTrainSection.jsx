import { memo, useEffect, useRef, useState } from 'react';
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
  const [editingItemId, setEditingItemId] = useState(null);
  const [products, setProducts] = useState([]);
  const [imageUrl, setImageUrl] = useState('');
  const [productId, setProductId] = useState('');
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  const viewportRef = useRef(null);
  const trackRef = useRef(null);
  const offsetRef = useRef(null);
  const isDraggingRef = useRef(false);
  const isHoveredRef = useRef(false);
  const isFocusedRef = useRef(false);
  const lastPointerXRef = useRef(0);
  const dragDistanceRef = useRef(0);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (items.length === 0) {
      offsetRef.current = null;
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    const durationSec = Math.max(12, 10 + items.length * 2.5);

    const step = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const viewport = viewportRef.current;
      const track = trackRef.current;
      if (viewport && track) {
        const vpW = viewport.clientWidth;
        const trW = track.scrollWidth;

        if (vpW > 0 && trW > 0) {
          if (offsetRef.current === null) {
            offsetRef.current = -trW;
          }

          if (
            !isDraggingRef.current &&
            !isHoveredRef.current &&
            !isFocusedRef.current
          ) {
            const speed = (vpW + trW) / durationSec;
            offsetRef.current += speed * dt;
            if (offsetRef.current > vpW) {
              offsetRef.current = -trW;
            }
          }

          track.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [items.length]);

  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target.closest('button')) return;

    isDraggingRef.current = true;
    setDragging(true);
    lastPointerXRef.current = event.clientX;
    dragDistanceRef.current = 0;
    suppressClickRef.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event) => {
    if (!isDraggingRef.current) return;

    const dx = event.clientX - lastPointerXRef.current;
    lastPointerXRef.current = event.clientX;
    dragDistanceRef.current += Math.abs(dx);

    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;

    const vpW = viewport.clientWidth;
    const trW = track.scrollWidth;
    if (offsetRef.current === null) {
      offsetRef.current = 0;
    }

    offsetRef.current += dx;
    if (vpW > 0 && trW > 0) {
      if (offsetRef.current > vpW) {
        offsetRef.current = -trW;
      } else if (offsetRef.current < -trW) {
        offsetRef.current = vpW;
      }
    }

    track.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
  };

  const endDrag = (event) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setDragging(false);

    if (dragDistanceRef.current > 6) {
      suppressClickRef.current = true;
      if (
        document.activeElement instanceof HTMLElement &&
        viewportRef.current?.contains(document.activeElement)
      ) {
        document.activeElement.blur();
      }
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }

    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  useEffect(() => {
    if (!modalOpen || !isAdmin) return;
    fetch('/api/products/admin', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.products)) setProducts(d.products);
      })
      .catch(() => {});
  }, [modalOpen, isAdmin]);

  const openAddModal = () => {
    setEditingItemId(null);
    setImageUrl('');
    setProductId('');
    setCaption('');
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (item, event) => {
    event.stopPropagation();
    setEditingItemId(item.id);
    setImageUrl(item.imageUrl || '');
    setProductId(item.productId || '');
    setCaption(item.caption || '');
    setError('');
    setModalOpen(true);
  };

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

  const handleSaveTrainItem = async (event) => {
    event.preventDefault();
    if (!imageUrl) {
      setError('Please upload a product image first.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const isEdit = Boolean(editingItemId);
      const url = isEdit
        ? `/api/site-config/image-train/${encodeURIComponent(editingItemId)}`
        : '/api/site-config/image-train';

      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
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
        setError(data.error || 'Could not save image train item.');
        return;
      }
      if (data.config) onConfigUpdated?.(data.config);
      setEditingItemId(null);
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
              onClick={openAddModal}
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
          <div
            ref={viewportRef}
            className={`image-train__viewport${dragging ? ' image-train__viewport--dragging' : ''}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <div ref={trackRef} className="image-train__track">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="image-train__slide"
                  onMouseEnter={() => {
                    isHoveredRef.current = true;
                  }}
                  onMouseLeave={() => {
                    isHoveredRef.current = false;
                  }}
                  onFocus={() => {
                    isFocusedRef.current = true;
                  }}
                  onBlur={() => {
                    isFocusedRef.current = false;
                  }}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    if (item.productId) onOpenProduct?.(item.productId);
                  }}
                  role={item.productId ? 'button' : undefined}
                  tabIndex={0}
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
                    alt=""
                    aria-hidden="true"
                    className="image-train__img-ambient"
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                  />
                  <img
                    src={item.imageUrl}
                    alt={item.caption || 'Featured product'}
                    className="image-train__img"
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                  />
                  {item.caption && (
                    <span className="image-train__caption">{item.caption}</span>
                  )}
                  {isAdmin && (
                    <div className="image-train__slide-controls">
                      <button
                        type="button"
                        className="image-train__edit-btn"
                        aria-label="Edit train item"
                        onClick={(e) => openEditModal(item, e)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="image-train__remove-btn"
                        aria-label="Remove from train"
                        onClick={(e) => handleDeleteItem(item.id, e)}
                      >
                        ×
                      </button>
                    </div>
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
          aria-label={editingItemId ? 'Edit train image' : 'Add image to train'}
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <form className="train-modal" onSubmit={handleSaveTrainItem}>
            <div className="train-modal__header">
              <h3 className="train-modal__title">
                {editingItemId ? 'Edit Train Image' : 'Add Image to Train'}
              </h3>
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
              <span className="train-modal__label">Product Image</span>
              <label className="train-modal__upload-btn">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                  onChange={handleUploadImage}
                  className="train-modal__file-input"
                />
                <span>
                  {uploading
                    ? 'Uploading...'
                    : imageUrl
                    ? 'Change Image from Device'
                    : 'Choose Image from Device'}
                </span>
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
                {saving
                  ? 'Saving...'
                  : editingItemId
                  ? 'Save Changes'
                  : 'Add to Train'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
});

export default ImageTrainSection;
