import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { getProductDisplayTitle } from '../utils/whatsapp.js';
import './GlassShowcase.css';

const SLOT_CLASSES = [
  'glass-panel glass-panel--primary',
  'glass-panel glass-panel--top-right',
  'glass-panel glass-panel--bottom-right',
];

const STAGGER_INTERVAL_MS = 2200; // Advances Box 1 -> Box 2 -> Box 3 one after another

const GlassShowcase = memo(function GlassShowcase({
  slots = [],
  onOpenProduct,
  onOpenCategory,
  onConfigUpdated,
}) {
  const { isAdmin } = useAuth();

  // Independent slide index for each of the 3 boxes
  const [slideIndices, setSlideIndices] = useState([0, 0, 0]);
  const hoveredSlotRef = useRef(null);
  const turnRef = useRef(0);

  // Admin editor state
  const [editingSlot, setEditingSlot] = useState(null);
  const [editSlides, setEditSlides] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);

  // Draft / edit slide form inside modal
  const [editingSlideId, setEditingSlideId] = useState(null);
  const [draftImageUrl, setDraftImageUrl] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategoryId, setDraftCategoryId] = useState('');
  const [draftProductId, setDraftProductId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const normalizedSlots = useMemo(() => {
    return [0, 1, 2].map((idx) => {
      const found = slots.find((s) => s.slot === idx);
      let slides = Array.isArray(found?.slides) ? found.slides : [];
      // Backward compatibility if a single image was saved previously
      if (slides.length === 0 && found?.imageUrl) {
        slides = [
          {
            id: `legacy-${idx}`,
            imageUrl: found.imageUrl,
            title: found.title || '',
            categoryId: found.categoryId || '',
            productId: found.productId || '',
          },
        ];
      }
      return { slot: idx, slides };
    });
  }, [slots]);

  // Staggered round-robin slider: advances ONE box at a time (0 -> 1 -> 2 -> 0...)
  useEffect(() => {
    const counts = normalizedSlots.map((s) => s.slides.length);
    if (counts.every((c) => c <= 1)) return undefined;

    const timer = setInterval(() => {
      // Find next box in sequence that has > 1 slide and isn't currently hovered
      for (let step = 0; step < 3; step += 1) {
        const boxIdx = (turnRef.current + step) % 3;
        if (counts[boxIdx] > 1 && hoveredSlotRef.current !== boxIdx) {
          setSlideIndices((prev) => {
            const next = [...prev];
            next[boxIdx] = (prev[boxIdx] + 1) % counts[boxIdx];
            return next;
          });
          turnRef.current = (boxIdx + 1) % 3;
          return;
        }
      }
    }, STAGGER_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [normalizedSlots]);

  // Clamp indices if admin removes slides
  useEffect(() => {
    setSlideIndices((prev) =>
      prev.map((idx, slotIdx) => {
        const len = normalizedSlots[slotIdx]?.slides.length || 0;
        if (len === 0) return 0;
        return idx % len;
      })
    );
  }, [normalizedSlots]);

  // Load categories & website products when admin opens the box editor
  useEffect(() => {
    if (editingSlot === null || !isAdmin) return;
    Promise.all([
      fetch('/api/products/admin', { credentials: 'same-origin' }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('/api/categories/admin', { credentials: 'same-origin' }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([pData, cData]) => {
        if (Array.isArray(pData?.products)) setProducts(pData.products);
        if (Array.isArray(cData?.categories)) setCategories(cData.categories);
      })
      .catch(() => {});
  }, [editingSlot, isAdmin]);

  const openEditor = (slotObj, event) => {
    event.stopPropagation();
    setEditingSlot(slotObj.slot);
    setEditSlides(slotObj.slides.map((s) => ({ ...s })));
    setEditingSlideId(null);
    setDraftImageUrl('');
    setDraftTitle('');
    setDraftCategoryId('');
    setDraftProductId('');
    setError('');
  };

  const startEditSlide = (slide) => {
    setEditingSlideId(slide.id);
    setDraftImageUrl(slide.imageUrl || '');
    setDraftTitle(slide.title || '');
    setDraftCategoryId(slide.categoryId || '');
    setDraftProductId(slide.productId || '');
    setError('');
  };

  const cancelEditSlide = () => {
    setEditingSlideId(null);
    setDraftImageUrl('');
    setDraftTitle('');
    setDraftCategoryId('');
    setDraftProductId('');
    setError('');
  };

  const handleUploadDeviceImage = async (event) => {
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
      setDraftImageUrl(data.files[0].url);
    } catch {
      setError('Unable to upload image.');
    } finally {
      setUploading(false);
    }
  };

  const handlePickWebsiteProduct = (selectedProdId) => {
    setDraftProductId(selectedProdId);
    if (!selectedProdId) return;
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    const firstImg = (prod.media || []).find((m) => m.kind === 'image');
    if (firstImg) setDraftImageUrl(firstImg.url);
    if (prod.categoryId) setDraftCategoryId(prod.categoryId);
    if (!draftTitle) setDraftTitle(getProductDisplayTitle(prod));
  };

  const buildDraftSlide = (existingId = null) => {
    const catName = categories.find((c) => c.id === draftCategoryId)?.name || '';
    return {
      id: existingId || `slide-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      imageUrl: draftImageUrl,
      title: draftTitle.trim() || catName,
      categoryId: draftCategoryId || '',
      productId: draftProductId || '',
    };
  };

  const handleAddSlideToDraft = () => {
    if (!draftImageUrl) {
      setError('Upload an image from your device or pick a product image from the website.');
      return;
    }

    if (editingSlideId) {
      setEditSlides((prev) =>
        prev.map((s) => (s.id === editingSlideId ? buildDraftSlide(s.id) : s))
      );
      setEditingSlideId(null);
    } else {
      setEditSlides((prev) => [...prev, buildDraftSlide()]);
    }
    setDraftImageUrl('');
    setDraftTitle('');
    setDraftCategoryId('');
    setDraftProductId('');
    setError('');
  };

  const handleRemoveDraftSlide = (slideId) => {
    setEditSlides((prev) => prev.filter((s) => s.id !== slideId));
    if (editingSlideId === slideId) cancelEditSlide();
  };

  const handleSaveSlot = async (event) => {
    event.preventDefault();

    // Auto-include any uploaded/selected draft image even if the user clicked "Save Slider" directly
    let slidesToSave = editSlides;
    if (draftImageUrl) {
      if (editingSlideId) {
        slidesToSave = editSlides.map((s) =>
          s.id === editingSlideId ? buildDraftSlide(s.id) : s
        );
      } else {
        slidesToSave = [...editSlides, buildDraftSlide()];
      }
      setEditSlides(slidesToSave);
      setEditingSlideId(null);
      setDraftImageUrl('');
      setDraftTitle('');
      setDraftCategoryId('');
      setDraftProductId('');
    }

    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/site-config/showcase/${editingSlot}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({ slides: slidesToSave }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not save showcase slider.');
        return;
      }
      if (data.config) onConfigUpdated?.(data.config);
      setEditingSlot(null);
    } catch {
      setError('Unable to reach server.');
    } finally {
      setSaving(false);
    }
  };

  const handleSlideClick = (slide) => {
    if (!slide) return;
    if (slide.categoryId) {
      onOpenCategory?.(slide.categoryId);
      return;
    }
    if (slide.productId) {
      onOpenProduct?.(slide.productId);
    }
  };

  const websiteProductsWithImages = products.filter((p) =>
    (p.media || []).some((m) => m.kind === 'image')
  );

  return (
    <section className="glass-showcase" aria-label="Featured category showcase sliders">
      <div className="glass-showcase__grid">
        {normalizedSlots.map((slotObj) => {
          const activeIdx = slideIndices[slotObj.slot] || 0;
          const activeSlide = slotObj.slides[activeIdx] || null;
          const clickable = Boolean(activeSlide?.categoryId || activeSlide?.productId);

          return (
            <div
              key={slotObj.slot}
              className={`${SLOT_CLASSES[slotObj.slot]}${
                clickable ? ' is-clickable' : ''
              }`}
              onMouseEnter={() => {
                hoveredSlotRef.current = slotObj.slot;
              }}
              onMouseLeave={() => {
                if (hoveredSlotRef.current === slotObj.slot) {
                  hoveredSlotRef.current = null;
                }
              }}
              onClick={() => handleSlideClick(activeSlide)}
              role={clickable ? 'button' : undefined}
              tabIndex={clickable ? 0 : undefined}
              onKeyDown={(e) => {
                if (clickable && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  handleSlideClick(activeSlide);
                }
              }}
            >
              {slotObj.slides.length > 0 && (
                <div
                  className="glass-panel__slider-track"
                  style={{ transform: `translate3d(-${activeIdx * 100}%, 0, 0)` }}
                >
                  {slotObj.slides.map((slide) => (
                    <div key={slide.id} className="glass-panel__slide">
                      <img
                        src={slide.imageUrl}
                        alt=""
                        aria-hidden="true"
                        className="glass-panel__bg-ambient"
                        decoding="async"
                      />
                      <img
                        src={slide.imageUrl}
                        alt={slide.title || 'Featured category'}
                        className="glass-panel__bg-img"
                        decoding="async"
                      />
                      {slide.title && (
                        <div className="glass-panel__overlay">
                          <span className="glass-panel__title">{slide.title}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {slotObj.slides.length > 1 && (
                <div
                  className="glass-panel__dots"
                  onClick={(e) => e.stopPropagation()}
                >
                  {slotObj.slides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`glass-panel__dot${idx === activeIdx ? ' is-active' : ''}`}
                      aria-label={`Slide ${idx + 1}`}
                      onClick={() =>
                        setSlideIndices((prev) => {
                          const next = [...prev];
                          next[slotObj.slot] = idx;
                          return next;
                        })
                      }
                    />
                  ))}
                </div>
              )}

              {isAdmin && (
                <button
                  type="button"
                  className="glass-panel__edit-btn"
                  onClick={(e) => openEditor(slotObj, e)}
                >
                  Edit ({slotObj.slides.length})
                </button>
              )}
            </div>
          );
        })}
      </div>

      {editingSlot !== null && isAdmin && (
        <div
          className="showcase-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Edit showcase slider"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingSlot(null);
          }}
        >
          <form className="showcase-modal" onSubmit={handleSaveSlot}>
            <div className="showcase-modal__header">
              <h3 className="showcase-modal__title">
                Showcase Box #{editingSlot + 1} Slider ({editSlides.length} slides)
              </h3>
              <button
                type="button"
                className="showcase-modal__close"
                onClick={() => setEditingSlot(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {/* Existing Slides List */}
            {editSlides.length > 0 && (
              <div className="showcase-modal__slides-list">
                {editSlides.map((s, idx) => {
                  const catName = categories.find((c) => c.id === s.categoryId)?.name || '';
                  return (
                    <div key={s.id} className="showcase-modal__slide-item">
                      <img src={s.imageUrl} alt="" className="showcase-modal__slide-thumb" />
                      <div className="showcase-modal__slide-meta">
                        <strong>{s.title || `Slide ${idx + 1}`}</strong>
                        <span>{catName ? `Opens: ${catName}` : 'Banner image (no linked category)'}</span>
                      </div>
                      <button
                        type="button"
                        className="showcase-modal__slide-edit"
                        onClick={() => startEditSlide(s)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="showcase-modal__slide-remove"
                        onClick={() => handleRemoveDraftSlide(s.id)}
                        aria-label="Remove slide"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add / Edit Slide Builder */}
            <div className="showcase-modal__add-box">
              <span className="showcase-modal__subhead">
                {editingSlideId ? 'Edit Selected Slide' : 'Add Slide to This Box'}
              </span>

              <div className="showcase-modal__field">
                <label className="showcase-modal__label" htmlFor="sc-category">
                  Target Category (optional — clicking slide opens this category)
                </label>
                <select
                  id="sc-category"
                  className="showcase-modal__select"
                  value={draftCategoryId}
                  onChange={(e) => setDraftCategoryId(e.target.value)}
                >
                  <option value="">-- Choose Category --</option>
                  {categories
                    .filter((c) => !c.parentId)
                    .map((mainCat) => {
                      const subs = categories.filter((s) => s.parentId === mainCat.id);
                      if (subs.length === 0) {
                        return (
                          <option key={mainCat.id} value={mainCat.id}>
                            {mainCat.name}
                          </option>
                        );
                      }
                      return (
                        <optgroup key={mainCat.id} label={mainCat.name}>
                          <option value={mainCat.id}>All {mainCat.name}</option>
                          {subs.map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              ↳ {sub.name}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                </select>
              </div>

              <div className="showcase-modal__field">
                <span className="showcase-modal__label">
                  Image: Upload from Device OR Pick from Website Products
                </span>
                <div className="showcase-modal__upload-row">
                  <label className="showcase-modal__upload-btn">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                      onChange={handleUploadDeviceImage}
                      className="showcase-modal__file-input"
                    />
                    <span>{uploading ? 'Uploading...' : 'Upload from Device'}</span>
                  </label>
                </div>

                {websiteProductsWithImages.length > 0 && (
                  <select
                    className="showcase-modal__select"
                    value={draftProductId}
                    onChange={(e) => handlePickWebsiteProduct(e.target.value)}
                    aria-label="Pick existing website product image"
                  >
                    <option value="">-- Or pick an image from website products --</option>
                    {websiteProductsWithImages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {getProductDisplayTitle(p)} ({p.categoryName})
                      </option>
                    ))}
                  </select>
                )}

                {draftImageUrl && (
                  <img
                    src={draftImageUrl}
                    alt="Slide preview"
                    className="showcase-modal__preview"
                  />
                )}
              </div>

              <div className="showcase-modal__field">
                <label className="showcase-modal__label" htmlFor="sc-title">
                  Slide Label (optional)
                </label>
                <input
                  id="sc-title"
                  type="text"
                  className="showcase-modal__input"
                  placeholder="e.g. iPhone MagSafe Collection"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  maxLength={80}
                />
              </div>

              <div className="showcase-modal__upload-row">
                <button
                  type="button"
                  className="showcase-modal__add-slide-btn"
                  onClick={handleAddSlideToDraft}
                  disabled={uploading}
                >
                  {editingSlideId ? 'Update Slide' : '+ Add Slide to Box'}
                </button>
                {editingSlideId && (
                  <button
                    type="button"
                    className="showcase-modal__clear"
                    onClick={cancelEditSlide}
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="showcase-modal__error" role="alert">
                {error}
              </div>
            )}

            <div className="showcase-modal__actions">
              <button
                type="button"
                className="showcase-modal__cancel"
                onClick={() => setEditingSlot(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="showcase-modal__save"
                disabled={saving || uploading}
              >
                {saving ? 'Saving...' : 'Save Slider'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
});

export default GlassShowcase;
