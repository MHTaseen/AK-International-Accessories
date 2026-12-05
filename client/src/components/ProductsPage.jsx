import { memo, useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import {
  buildAdminProductWhatsAppUrl,
  getProductDisplayTitle,
} from '../utils/whatsapp.js';
import './ProductsPage.css';

const ProductsPage = memo(function ProductsPage({
  onBackHome,
  selectedCategoryId = null,
  onClearCategoryFilter,
  searchQuery = '',
  onClearSearch,
  onOpenProduct,
  onDataChanged,
  whatsappNumber = '',
}) {
  const { isAdmin } = useAuth();
  const { bookProduct } = useCart();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Add / Edit Product Modal State (Admin-only)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [formMainCatId, setFormMainCatId] = useState('');
  const [formSubCatId, setFormSubCatId] = useState('');
  const [formFields, setFormFields] = useState([]);
  const [formMedia, setFormMedia] = useState([]);
  const [formShowOnHome, setFormShowOnHome] = useState(true);
  const [formHidden, setFormHidden] = useState(false);

  // Inline "+ New Category" inside product modal
  const [showInlineNewCat, setShowInlineNewCat] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [inlineAsSubcategory, setInlineAsSubcategory] = useState(false);
  const [inlineDupWarning, setInlineDupWarning] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  // Link Existing Products (from matched/other categories) Modal State
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [allStoreProducts, setAllStoreProducts] = useState([]);
  const [draftLinks, setDraftLinks] = useState([]);
  const [savingLinks, setSavingLinks] = useState(false);

  const loadCategories = useCallback(async () => {
    try {
      const url = isAdmin ? '/api/categories/admin' : '/api/categories';
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.categories)) {
        setCategories(data.categories);
      }
    } catch {
      // ignore
    }
  }, [isAdmin]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const base = isAdmin ? '/api/products/admin' : '/api/products';
      const url = selectedCategoryId
        ? `${base}?categoryId=${encodeURIComponent(selectedCategoryId)}`
        : base;
      const res = await fetch(url, { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not load products.');
        return;
      }
      if (Array.isArray(data.products)) {
        setProducts(data.products);
      }
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, selectedCategoryId]);

  useEffect(() => {
    loadCategories();
    loadProducts();
  }, [loadCategories, loadProducts]);

  useEffect(() => {
    if (!isAdmin) setModalOpen(false);
  }, [isAdmin]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  const topLevelCategories = categories.filter((c) => !c.parentId);
  const subcategoriesForSelectedMain = formMainCatId
    ? categories.filter((c) => c.parentId === formMainCatId)
    : [];
  const effectiveCategoryId = formSubCatId || formMainCatId;

  const resolveMainAndSub = (catId) => {
    if (!catId) return { mainId: '', subId: '' };
    const found = categories.find((c) => c.id === catId);
    if (!found) return { mainId: '', subId: '' };
    if (found.parentId) return { mainId: found.parentId, subId: found.id };
    return { mainId: found.id, subId: '' };
  };

  const openAddModal = () => {
    setEditingProductId(null);
    const initialTarget = selectedCategoryId || topLevelCategories[0]?.id || '';
    const { mainId, subId } = resolveMainAndSub(initialTarget);
    setFormMainCatId(mainId);
    setFormSubCatId(subId);
    setFormFields([]); // Strictly NO initial/inbuilt fields
    setFormMedia([]);
    setFormShowOnHome(true);
    setFormHidden(false);
    setShowInlineNewCat(false);
    setInlineCatName('');
    setInlineAsSubcategory(false);
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProductId(product.id);
    const { mainId, subId } = resolveMainAndSub(product.categoryId || '');
    setFormMainCatId(mainId);
    setFormSubCatId(subId);
    setFormFields(product.fields.map((f) => ({ label: f.label, value: f.value })));
    setFormMedia(product.media.map((m) => ({ ...m })));
    setFormShowOnHome(product.showOnHome !== false);
    setFormHidden(Boolean(product.hidden));
    setShowInlineNewCat(false);
    setInlineCatName('');
    setInlineAsSubcategory(false);
    setModalError('');
    setModalOpen(true);
  };

  const handleAddFieldRow = () => {
    setFormFields((prev) => [...prev, { label: '', value: '' }]);
  };

  const handleFieldChange = (index, key, val) => {
    setFormFields((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [key]: val } : row))
    );
  };

  const handleRemoveFieldRow = (index) => {
    setFormFields((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateInlineCategory = async (allowDuplicate = false) => {
    const trimmed = inlineCatName.trim();
    if (!trimmed) {
      setModalError('Enter a category name to create.');
      return;
    }

    setCreatingCat(true);
    setModalError('');
    try {
      const parentId = inlineAsSubcategory && formMainCatId ? formMainCatId : null;
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          name: trimmed,
          parentId,
          visibleInNavbar: true,
          visibleOnHome: true,
          allowDuplicate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.duplicateWarning) {
        setInlineDupWarning(
          data.error || `A category named "${trimmed}" already exists.`
        );
        return;
      }
      if (!res.ok) {
        setModalError(data.error || 'Could not create category.');
        return;
      }
      if (data.category) {
        setCategories((prev) => [...prev, data.category]);
        if (data.category.parentId) {
          setFormMainCatId(data.category.parentId);
          setFormSubCatId(data.category.id);
        } else {
          setFormMainCatId(data.category.id);
          setFormSubCatId('');
        }
        setInlineCatName('');
        setInlineAsSubcategory(false);
        setInlineDupWarning('');
        setShowInlineNewCat(false);
        onDataChanged?.();
      }
    } catch {
      setModalError('Unable to reach server.');
    } finally {
      setCreatingCat(false);
    }
  };

  const handleFilesSelected = async (event) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    if (selected.length === 0) return;

    setUploadingFiles(true);
    setModalError('');
    try {
      const formData = new FormData();
      for (const file of selected) {
        formData.append('files', file);
      }

      const res = await fetch('/api/uploads', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(data.error || 'File upload failed.');
        return;
      }
      if (Array.isArray(data.files)) {
        setFormMedia((prev) => [...prev, ...data.files]);
      }
    } catch {
      setModalError('Unable to upload files.');
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleRemoveMedia = (index) => {
    setFormMedia((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveProduct = async (event) => {
    event.preventDefault();
    if (!effectiveCategoryId) {
      setModalError('Please choose a category or create a new one.');
      return;
    }

    for (const f of formFields) {
      if (!f.label.trim()) {
        setModalError('Every added field must have a field name.');
        return;
      }
    }

    if (formFields.length === 0 && formMedia.length === 0) {
      setModalError('Add at least one custom field or upload a file for this product.');
      return;
    }

    setSaving(true);
    setModalError('');
    try {
      const payload = {
        categoryId: effectiveCategoryId,
        fields: formFields.map((f) => ({
          label: f.label.trim(),
          value: f.value.trim(),
        })),
        media: formMedia,
        showOnHome: formShowOnHome,
        hidden: formHidden,
      };

      const isEdit = Boolean(editingProductId);
      const url = isEdit
        ? `/api/products/${encodeURIComponent(editingProductId)}`
        : '/api/products';

      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(data.error || 'Could not save product.');
        return;
      }

      setModalOpen(false);
      await loadProducts();
      onDataChanged?.();
    } catch {
      setModalError('Unable to reach server.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (product, patch) => {
    setError('');
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(product.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not update product.');
        return;
      }
      if (data.product) {
        setProducts((prev) =>
          prev.map((p) => (p.id === data.product.id ? data.product : p))
        );
        onDataChanged?.();
      }
    } catch {
      setError('Unable to reach server.');
    }
  };

  const handleDeleteProduct = async (productId) => {
    setError('');
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Could not delete product.');
        return;
      }
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      onDataChanged?.();
    } catch {
      setError('Unable to reach server.');
    }
  };

  const activeFilterCategory = selectedCategoryId
    ? categories.find((c) => c.id === selectedCategoryId)
    : null;

  const openLinkModal = async () => {
    if (!activeFilterCategory) return;
    setDraftLinks(
      (activeFilterCategory.linkedProducts || []).map((lp) => ({
        productId: lp.productId,
        hidden: Boolean(lp.hidden),
      }))
    );
    setLinkModalOpen(true);
    try {
      const res = await fetch('/api/products/admin', { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.products)) {
        // Exclude products already owned directly by this category
        setAllStoreProducts(
          data.products.filter((p) => p.categoryId !== activeFilterCategory.id)
        );
      }
    } catch {
      // ignore
    }
  };

  const toggleDraftLink = (productId) => {
    setDraftLinks((prev) => {
      if (prev.some((l) => l.productId === productId)) {
        return prev.filter((l) => l.productId !== productId);
      }
      return [...prev, { productId, hidden: false }];
    });
  };

  const toggleDraftLinkHidden = (productId) => {
    setDraftLinks((prev) =>
      prev.map((l) =>
        l.productId === productId ? { ...l, hidden: !l.hidden } : l
      )
    );
  };

  const saveCategoryLinks = async (nextLinks) => {
    if (!activeFilterCategory) return;
    setSavingLinks(true);
    setError('');
    try {
      const res = await fetch(
        `/api/categories/${encodeURIComponent(activeFilterCategory.id)}/linked-products`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          credentials: 'same-origin',
          body: JSON.stringify({ linkedProducts: nextLinks }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not update linked products.');
        return;
      }
      if (data.category) {
        setCategories((prev) =>
          prev.map((c) => (c.id === data.category.id ? data.category : c))
        );
      }
      setLinkModalOpen(false);
      await loadProducts();
      onDataChanged?.();
    } catch {
      setError('Unable to reach server.');
    } finally {
      setSavingLinks(false);
    }
  };

  const handleToggleLinkedVisibility = (product) => {
    if (!activeFilterCategory) return;
    const current = activeFilterCategory.linkedProducts || [];
    const next = current.map((lp) =>
      lp.productId === product.id ? { ...lp, hidden: !lp.hidden } : lp
    );
    saveCategoryLinks(next);
  };

  const handleUnlinkProduct = (productId) => {
    if (!activeFilterCategory) return;
    const current = activeFilterCategory.linkedProducts || [];
    const next = current.filter((lp) => lp.productId !== productId);
    saveCategoryLinks(next);
  };

  const trimmedSearch = searchQuery.trim();
  const visibleProducts = trimmedSearch
    ? products.filter((product) => {
      const cat = categories.find((c) => c.id === product.categoryId);
      const parentCat = cat?.parentId
        ? categories.find((c) => c.id === cat.parentId)
        : null;
      const haystack = [
        product.categoryName || '',
        cat?.name || '',
        parentCat?.name || '',
        ...(Array.isArray(product.customFields)
          ? product.customFields.flatMap((f) => [f.label || '', f.value || ''])
          : []),
      ]
        .join(' ')
        .toLowerCase();

      const tokens = trimmedSearch.toLowerCase().split(/\s+/).filter(Boolean);
      return tokens.every((tok) => haystack.includes(tok));
    })
    : products;

  return (
    <section className="products-page" aria-label="All products">
      <div className="products-page__container">
        <div className="products-page__header">
          <div>
            <h1 className="products-page__title">
              {trimmedSearch
                ? `Search: "${trimmedSearch}"`
                : activeFilterCategory
                  ? `${activeFilterCategory.name} Products`
                  : 'All Products'}
            </h1>
            <p className="products-page__subtitle">
              {loading
                ? 'Loading catalog...'
                : `${visibleProducts.length} ${visibleProducts.length === 1 ? 'product' : 'products'} ${trimmedSearch
                  ? `matching "${trimmedSearch}"`
                  : activeFilterCategory
                    ? `in ${activeFilterCategory.name}`
                    : 'across all categories'
                }`}
            </p>
          </div>

          <div className="products-page__header-actions">
            {trimmedSearch && (
              <button
                type="button"
                className="products-page__filter-clear"
                onClick={onClearSearch}
              >
                Clear Search
              </button>
            )}

            {selectedCategoryId && (
              <button
                type="button"
                className="products-page__filter-clear"
                onClick={onClearCategoryFilter}
              >
                Show All Categories
              </button>
            )}

            {isAdmin && activeFilterCategory && (
              <button
                type="button"
                className="products-page__filter-clear"
                onClick={openLinkModal}
              >
                + Link Existing Products
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                className="products-page__add-btn"
                onClick={openAddModal}
              >
                + Add Product
              </button>
            )}

            <button
              type="button"
              className="products-page__back-btn"
              onClick={onBackHome}
            >
              ← Back to Home
            </button>
          </div>
        </div>

        {error && (
          <div className="products-page__error" role="alert">
            {error}
          </div>
        )}

        {!loading && !error && visibleProducts.length === 0 && (
          <div className="products-page__empty-card">
            <p className="products-page__empty-title">
              {trimmedSearch ? `No products found for "${trimmedSearch}"` : 'No products added yet'}
            </p>
            <p className="products-page__empty-text">
              {trimmedSearch
                ? 'Try a different model, brand, or category name, or click "Clear Search" above.'
                : isAdmin
                  ? 'Click "+ Add Product" above to choose a category, upload files, and add custom fields.'
                  : 'Products added by the admin in any category will automatically appear here.'}
            </p>
          </div>
        )}

        {!loading && visibleProducts.length > 0 && (
          <div className="products-page__grid">
            {visibleProducts.map((product) => {
              const primaryMedia =
                product.media.find((m) => m.kind === 'image' || m.kind === 'video') || null;
              const extraFiles = product.media.filter((m) => m !== primaryMedia);

              return (
                <article
                  key={product.id}
                  className={`product-card${product.hidden ? ' is-hidden-product' : ''}`}
                >
                  <div
                    className="product-card__media product-card__media--clickable"
                    onClick={() => onOpenProduct?.(product.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenProduct?.(product.id);
                      }
                    }}
                  >
                    {primaryMedia?.kind === 'image' ? (
                      <>
                        <img
                          src={primaryMedia.url}
                          alt=""
                          aria-hidden="true"
                          className="product-card__img-ambient"
                          loading="lazy"
                          decoding="async"
                        />
                        <img
                          src={primaryMedia.url}
                          alt={product.fields[0]?.value || product.categoryName || 'Product'}
                          className="product-card__img"
                          loading="lazy"
                          decoding="async"
                        />
                      </>
                    ) : primaryMedia?.kind === 'video' ? (
                      <video
                        src={primaryMedia.url}
                        className="product-card__video"
                        controls
                        muted
                        playsInline
                        preload="metadata"
                      />
                    ) : (
                      <span className="product-card__media-placeholder" aria-hidden="true">
                        <svg
                          width="32"
                          height="32"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="6" y="2" width="12" height="20" rx="2.5" />
                          <line x1="12" y1="18" x2="12.01" y2="18" />
                        </svg>
                      </span>
                    )}
                  </div>

                  <div className="product-card__body">
                    <div className="product-card__badges">
                      {product.categoryName && (
                        <span className="product-card__category">
                          {product.categoryName}
                        </span>
                      )}
                      {isAdmin && (
                        <>
                          <span
                            className={`product-card__status${product.showOnHome ? ' is-home' : ''
                              }`}
                          >
                            {product.showOnHome ? 'On Home' : 'Not on Home'}
                          </span>
                          {product.isLinked && (
                            <span className="product-card__status">Linked</span>
                          )}
                          {(product.hidden || product.linkedHidden) && (
                            <span className="product-card__status is-hidden">Hidden</span>
                          )}
                        </>
                      )}
                    </div>

                    {product.fields.length > 0 && (
                      <dl className="product-card__fields">
                        {product.fields.map((field, idx) => (
                          <div key={`${field.label}-${idx}`} className="product-card__field-row">
                            <dt className="product-card__field-label">{field.label}</dt>
                            <dd className="product-card__field-value">{field.value || '—'}</dd>
                          </div>
                        ))}
                      </dl>
                    )}

                    {extraFiles.length > 0 && (
                      <div className="product-card__attachments">
                        {extraFiles.map((file, idx) => (
                          <a
                            key={`${file.url}-${idx}`}
                            href={file.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="product-card__file-link"
                          >
                            {file.originalName}
                          </a>
                        ))}
                      </div>
                    )}

                    <div className="product-card__client-actions">
                      <button
                        type="button"
                        className="product-card__book-btn"
                        onClick={() => bookProduct(product)}
                      >
                        Book / Cart
                      </button>
                      <a
                        href={buildAdminProductWhatsAppUrl(product, whatsappNumber)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="product-card__wa-btn"
                      >
                        WhatsApp
                      </a>
                    </div>

                    {isAdmin && (
                      <div className="product-card__admin-actions">
                        {product.isLinked ? (
                          <>
                            <button
                              type="button"
                              className="product-card__btn"
                              onClick={() => handleToggleLinkedVisibility(product)}
                            >
                              {product.linkedHidden ? 'Show in Category' : 'Hide in Category'}
                            </button>
                            <button
                              type="button"
                              className="product-card__btn product-card__btn--danger"
                              onClick={() => handleUnlinkProduct(product.id)}
                            >
                              Unlink
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="product-card__btn"
                              onClick={() => openEditModal(product)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="product-card__btn"
                              onClick={() =>
                                handleQuickToggle(product, { showOnHome: !product.showOnHome })
                              }
                            >
                              {product.showOnHome ? 'Remove Home' : 'Show Home'}
                            </button>
                            <button
                              type="button"
                              className="product-card__btn"
                              onClick={() =>
                                handleQuickToggle(product, { hidden: !product.hidden })
                              }
                            >
                              {product.hidden ? 'Unhide' : 'Hide'}
                            </button>
                            <button
                              type="button"
                              className="product-card__btn product-card__btn--danger"
                              onClick={() => handleDeleteProduct(product.id)}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Admin Add / Edit Product Glass Modal */}
      {modalOpen && isAdmin && (
        <div
          className="product-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={editingProductId ? 'Edit product' : 'Add product'}
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <form className="product-modal" onSubmit={handleSaveProduct}>
            <div className="product-modal__header">
              <h2 className="product-modal__title">
                {editingProductId ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                className="product-modal__close"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            {/* Category (Main Category -> Optional Subcategory inside it) */}
            <div className="product-modal__section">
              <div className="product-modal__section-head">
                <label className="product-modal__label" htmlFor="product-category-select">
                  Main Category (Required)
                </label>
                <button
                  type="button"
                  className="product-modal__inline-toggle"
                  onClick={() => {
                    setShowInlineNewCat((prev) => !prev);
                    setModalError('');
                  }}
                >
                  {showInlineNewCat ? 'Cancel New Category' : '+ New Category'}
                </button>
              </div>

              <select
                id="product-category-select"
                className="product-modal__select"
                value={formMainCatId}
                onChange={(e) => {
                  setFormMainCatId(e.target.value);
                  setFormSubCatId('');
                }}
                required
              >
                <option value="">-- Choose a main category --</option>
                {topLevelCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>

              {subcategoriesForSelectedMain.length > 0 && (
                <>
                  <label
                    className="product-modal__label"
                    htmlFor="product-subcategory-select"
                  >
                    Subcategory (Inside{' '}
                    {topLevelCategories.find((c) => c.id === formMainCatId)?.name})
                  </label>
                  <select
                    id="product-subcategory-select"
                    className="product-modal__select"
                    value={formSubCatId}
                    onChange={(e) => setFormSubCatId(e.target.value)}
                  >
                    <option value="">
                      -- Direct in{' '}
                      {topLevelCategories.find((c) => c.id === formMainCatId)?.name} --
                    </option>
                    {subcategoriesForSelectedMain.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </>
              )}

              {showInlineNewCat && (
                <div className="product-modal__inline-wrap">
                  <div className="product-modal__inline-cat">
                    <input
                      type="text"
                      className="product-modal__input"
                      placeholder="New category or subcategory name"
                      value={inlineCatName}
                      onChange={(e) => setInlineCatName(e.target.value)}
                      maxLength={50}
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      className="product-modal__inline-create"
                      onClick={() => handleCreateInlineCategory(false)}
                      disabled={creatingCat}
                    >
                      {creatingCat ? 'Creating...' : 'Create'}
                    </button>
                  </div>
                  {inlineDupWarning && (
                    <div className="product-modal__error" role="alert">
                      <span>{inlineDupWarning} </span>
                      <button
                        type="button"
                        className="product-modal__inline-toggle"
                        onClick={() => handleCreateInlineCategory(true)}
                        disabled={creatingCat}
                      >
                        Create Anyway
                      </button>
                    </div>
                  )}
                  {formMainCatId && (
                    <label className="product-modal__checkbox">
                      <input
                        type="checkbox"
                        checked={inlineAsSubcategory}
                        onChange={(e) => setInlineAsSubcategory(e.target.checked)}
                      />
                      <span>
                        Create as subcategory inside{' '}
                        {topLevelCategories.find((c) => c.id === formMainCatId)?.name}
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Device File Uploads (Images, Videos, PDFs, Web Files, etc.) */}
            <div className="product-modal__section">
              <div className="product-modal__section-head">
                <span className="product-modal__label">
                  Media & Files (Images, Videos, PDF, Web Files)
                </span>
                <label className="product-modal__upload-btn">
                  <input
                    type="file"
                    multiple
                    onChange={handleFilesSelected}
                    className="product-modal__file-input"
                  />
                  <span>{uploadingFiles ? 'Uploading...' : '+ Upload Files'}</span>
                </label>
              </div>

              {formMedia.length > 0 && (
                <div className="product-modal__media-list">
                  {formMedia.map((item, idx) => (
                    <div key={`${item.url}-${idx}`} className="product-modal__media-chip">
                      {item.kind === 'image' && (
                        <img
                          src={item.url}
                          alt=""
                          className="product-modal__media-thumb"
                        />
                      )}
                      <span className="product-modal__media-name">
                        {item.originalName}
                      </span>
                      <button
                        type="button"
                        className="product-modal__chip-remove"
                        onClick={() => handleRemoveMedia(idx)}
                        aria-label={`Remove ${item.originalName}`}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Dynamic Custom Fields (Zero Built-in Fields) */}
            <div className="product-modal__section">
              <div className="product-modal__section-head">
                <span className="product-modal__label">Custom Product Fields</span>
                <button
                  type="button"
                  className="product-modal__add-field-btn"
                  onClick={handleAddFieldRow}
                >
                  + Add Field
                </button>
              </div>

              {formFields.length === 0 ? (
                <p className="product-modal__empty-hint">
                  No fields added yet. Click &quot;+ Add Field&quot; to create your own fields and enter information.
                </p>
              ) : (
                <div className="product-modal__fields-list">
                  {formFields.map((row, idx) => (
                    <div key={idx} className="product-modal__field-row">
                      <input
                        type="text"
                        className="product-modal__input product-modal__input--label"
                        placeholder="Field name (e.g. Price, Model)"
                        value={row.label}
                        onChange={(e) => handleFieldChange(idx, 'label', e.target.value)}
                        maxLength={60}
                        required
                      />
                      <input
                        type="text"
                        className="product-modal__input product-modal__input--val"
                        placeholder="Information"
                        value={row.value}
                        onChange={(e) => handleFieldChange(idx, 'value', e.target.value)}
                        maxLength={500}
                      />
                      <button
                        type="button"
                        className="product-modal__field-remove"
                        onClick={() => handleRemoveFieldRow(idx)}
                        aria-label="Remove field"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Visibility & Home Display Controls */}
            <div className="product-modal__toggles">
              <label className="product-modal__checkbox">
                <input
                  type="checkbox"
                  checked={formShowOnHome}
                  onChange={(e) => setFormShowOnHome(e.target.checked)}
                />
                <span>Display on Home page</span>
              </label>

              <label className="product-modal__checkbox">
                <input
                  type="checkbox"
                  checked={formHidden}
                  onChange={(e) => setFormHidden(e.target.checked)}
                />
                <span>Hide from visitors</span>
              </label>
            </div>

            {modalError && (
              <div className="product-modal__error" role="alert">
                {modalError}
              </div>
            )}

            <div className="product-modal__actions">
              <button
                type="button"
                className="product-modal__cancel"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="product-modal__save"
                disabled={saving || uploadingFiles}
              >
                {saving
                  ? 'Saving...'
                  : editingProductId
                    ? 'Save Changes'
                    : 'Create Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Modal: Select & Hide Existing Products From Matched/Other Categories */}
      {linkModalOpen && isAdmin && activeFilterCategory && (
        <div
          className="product-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Link existing products to category"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLinkModalOpen(false);
          }}
        >
          <div className="product-modal">
            <div className="product-modal__header">
              <h2 className="product-modal__title">
                Link Existing Products to {activeFilterCategory.name}
              </h2>
              <button
                type="button"
                className="product-modal__close"
                onClick={() => setLinkModalOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <p className="product-modal__empty-hint">
              Select products from matched or other categories to display in{' '}
              <strong>{activeFilterCategory.name}</strong>. You can also hide any linked product here without affecting its original category.
            </p>

            {allStoreProducts.length === 0 ? (
              <p className="product-modal__empty-hint">
                No products exist in other categories yet.
              </p>
            ) : (
              <div className="product-modal__link-list">
                {[...allStoreProducts]
                  .sort((a, b) => {
                    const targetName = activeFilterCategory.name.toLowerCase();
                    const aMatch = (a.categoryName || '').toLowerCase() === targetName ? 0 : 1;
                    const bMatch = (b.categoryName || '').toLowerCase() === targetName ? 0 : 1;
                    return aMatch - bMatch;
                  })
                  .map((p) => {
                    const linkObj = draftLinks.find((l) => l.productId === p.id);
                    const isSelected = Boolean(linkObj);
                    const isMatchedCat =
                      (p.categoryName || '').toLowerCase() ===
                      activeFilterCategory.name.toLowerCase();

                    return (
                      <div key={p.id} className="product-modal__link-row">
                        <label className="product-modal__checkbox">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleDraftLink(p.id)}
                          />
                          <span>
                            <strong>{getProductDisplayTitle(p)}</strong>{' '}
                            <small>
                              ({p.categoryName}
                              {isMatchedCat ? ' • Matched Category' : ''})
                            </small>
                          </span>
                        </label>

                        {isSelected && (
                          <button
                            type="button"
                            className="product-modal__inline-toggle"
                            onClick={() => toggleDraftLinkHidden(p.id)}
                          >
                            {linkObj.hidden ? 'Hidden (Click to Show)' : 'Visible (Click to Hide)'}
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            <div className="product-modal__actions">
              <button
                type="button"
                className="product-modal__cancel"
                onClick={() => setLinkModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="product-modal__save"
                disabled={savingLinks}
                onClick={() => saveCategoryLinks(draftLinks)}
              >
                {savingLinks ? 'Saving...' : 'Save Linked Products'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});

export default ProductsPage;
