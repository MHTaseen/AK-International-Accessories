import { memo, useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import './AdminCategoriesPage.css';

const AdminCategoriesPage = memo(function AdminCategoriesPage({
  onBackHome,
  onCategoriesChanged,
  onOpenCategoryProducts,
}) {
  const { isAdmin } = useAuth();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newVisible, setNewVisible] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [deleteWarningCat, setDeleteWarningCat] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAllCategories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/categories/admin', {
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not load categories.');
        return;
      }
      if (Array.isArray(data.categories)) {
        setCategories(data.categories);
      }
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      loadAllCategories();
    }
  }, [isAdmin, loadAllCategories]);

  useEffect(() => {
    if (!deleteWarningCat) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setDeleteWarningCat(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [deleteWarningCat]);

  if (!isAdmin) return null;

  const handleAddCategory = async (event) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setError('Category name is required.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({ name: trimmed, visibleOnHome: newVisible }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not create category.');
        return;
      }
      if (data.category) {
        setCategories((prev) => [...prev, data.category]);
        onCategoriesChanged?.();
      }
      setNewName('');
      setNewVisible(true);
    } catch {
      setError('Unable to reach server.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleVisibility = async (category) => {
    setError('');
    try {
      const res = await fetch(`/api/categories/${encodeURIComponent(category.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({ visibleOnHome: !category.visibleOnHome }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not update visibility.');
        return;
      }
      if (data.category) {
        setCategories((prev) =>
          prev.map((c) => (c.id === data.category.id ? data.category : c))
        );
        onCategoriesChanged?.();
      }
    } catch {
      setError('Unable to reach server.');
    }
  };

  const startRename = (category) => {
    setEditingId(category.id);
    setEditingName(category.name);
    setError('');
  };

  const handleSaveRename = async (event, categoryId) => {
    event.preventDefault();
    const trimmed = editingName.trim();
    if (!trimmed) {
      setError('Category name is required.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/categories/${encodeURIComponent(categoryId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not rename category.');
        return;
      }
      if (data.category) {
        setCategories((prev) =>
          prev.map((c) => (c.id === data.category.id ? data.category : c))
        );
        onCategoriesChanged?.();
      }
      setEditingId(null);
      setEditingName('');
    } catch {
      setError('Unable to reach server.');
    } finally {
      setBusy(false);
    }
  };

  const executeDelete = async (categoryId, confirmed = false) => {
    setBusy(true);
    setError('');
    try {
      const url = `/api/categories/${encodeURIComponent(categoryId)}${
        confirmed ? '?confirm=true' : ''
      }`;
      const res = await fetch(url, {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.requiresConfirm) {
        const target = categories.find((c) => c.id === categoryId);
        if (target) {
          setDeleteWarningCat({
            ...target,
            productCount: data.productCount ?? target.productCount,
          });
        }
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Could not delete category.');
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== categoryId));
      setDeleteWarningCat(null);
      onCategoriesChanged?.();
    } catch {
      setError('Unable to reach server.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteClick = (category) => {
    const count = category.productCount ?? category.products?.length ?? 0;
    if (count > 0) {
      setDeleteWarningCat({ ...category, productCount: count });
      return;
    }
    executeDelete(category.id, false);
  };

  return (
    <section className="admin-cats" aria-label="Admin category management">
      <div className="admin-cats__container">
        <div className="admin-cats__header">
          <div>
            <h1 className="admin-cats__title">Manage Categories</h1>
            <p className="admin-cats__subtitle">
              Create, rename, show/hide, or delete categories. Click any category to manage its products on the Products page.
            </p>
          </div>
          <button
            type="button"
            className="admin-cats__back-btn"
            onClick={onBackHome}
          >
            ← Back to Home
          </button>
        </div>

        <form className="admin-cats__create-card" onSubmit={handleAddCategory}>
          <div className="admin-cats__create-row">
            <input
              type="text"
              className="admin-cats__input"
              placeholder="Enter new category name (e.g. iPhone, Chargers, Earbuds)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={50}
              autoComplete="off"
              required
            />
            <label className="admin-cats__checkbox-label">
              <input
                type="checkbox"
                checked={newVisible}
                onChange={(e) => setNewVisible(e.target.checked)}
              />
              <span>Display on Home page</span>
            </label>
            <button
              type="submit"
              className="admin-cats__primary-btn"
              disabled={busy}
            >
              {busy ? 'Adding...' : '+ Add Category'}
            </button>
          </div>

          {error && (
            <div className="admin-cats__error" role="alert">
              {error}
            </div>
          )}
        </form>

        <div className="admin-cats__list-card">
          <div className="admin-cats__list-header">
            <h2>All Categories ({categories.length})</h2>
            <span className="admin-cats__hint">
              Click a category name to open its products on the Products page.
            </span>
          </div>

          {loading ? (
            <p className="admin-cats__empty">Loading categories...</p>
          ) : categories.length === 0 ? (
            <p className="admin-cats__empty">
              No categories added yet. Create your first category above.
            </p>
          ) : (
            <div className="admin-cats__items">
              {categories.map((category) => {
                const count = category.productCount ?? category.products?.length ?? 0;
                return (
                  <div key={category.id} className="admin-cats__item">
                    <div className="admin-cats__item-main">
                      {editingId === category.id ? (
                        <form
                          className="admin-cats__rename-form"
                          onSubmit={(e) => handleSaveRename(e, category.id)}
                        >
                          <input
                            type="text"
                            className="admin-cats__rename-input"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            maxLength={50}
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="admin-cats__small-btn admin-cats__small-btn--primary"
                            disabled={busy}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="admin-cats__small-btn"
                            onClick={() => setEditingId(null)}
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="admin-cats__name-link"
                            onClick={() => onOpenCategoryProducts?.(category.id)}
                            title={`Open ${category.name} products`}
                          >
                            <span>{category.name}</span>
                            <span className="admin-cats__name-arrow" aria-hidden="true">
                              →
                            </span>
                          </button>
                          <span
                            className={`admin-cats__badge${
                              category.visibleOnHome ? ' is-visible' : ' is-hidden'
                            }`}
                          >
                            {category.visibleOnHome ? 'Visible on Home' : 'Hidden from Home'}
                          </span>
                          <span className="admin-cats__product-count">
                            {count} {count === 1 ? 'product' : 'products'}
                          </span>
                        </>
                      )}
                    </div>

                    {editingId !== category.id && (
                      <div className="admin-cats__item-actions">
                        <button
                          type="button"
                          className="admin-cats__small-btn"
                          onClick={() => handleToggleVisibility(category)}
                        >
                          {category.visibleOnHome ? 'Hide from Home' : 'Show on Home'}
                        </button>
                        <button
                          type="button"
                          className="admin-cats__small-btn"
                          onClick={() => startRename(category)}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className="admin-cats__small-btn admin-cats__small-btn--danger"
                          onClick={() => handleDeleteClick(category)}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Warning Pop-up Modal when Deleting a Category That Contains Products */}
      {deleteWarningCat && (
        <div
          className="admin-cats__modal-backdrop"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-cat-warning-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteWarningCat(null);
          }}
        >
          <div className="admin-cats__warning-modal">
            <h3 id="delete-cat-warning-title" className="admin-cats__warning-title">
              Warning: Category Contains Products
            </h3>
            <p className="admin-cats__warning-text">
              <strong>{deleteWarningCat.name}</strong> currently has{' '}
              <strong>
                {deleteWarningCat.productCount}{' '}
                {deleteWarningCat.productCount === 1 ? 'product' : 'products'}
              </strong>{' '}
              inside it. Deleting this category will permanently remove the category and all products under it.
            </p>
            <div className="admin-cats__warning-actions">
              <button
                type="button"
                className="admin-cats__warning-cancel"
                onClick={() => setDeleteWarningCat(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-cats__warning-confirm"
                onClick={() => executeDelete(deleteWarningCat.id, true)}
                disabled={busy}
              >
                {busy ? 'Deleting...' : 'Yes, Delete Category & Products'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});

export default AdminCategoriesPage;
