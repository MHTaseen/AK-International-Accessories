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
  const [newParentId, setNewParentId] = useState('');
  const [newVisibleNavbar, setNewVisibleNavbar] = useState(true);
  const [newVisibleHome, setNewVisibleHome] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [deleteWarningCat, setDeleteWarningCat] = useState(null);
  const [duplicateWarningMsg, setDuplicateWarningMsg] = useState('');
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

  const topLevelCategories = categories.filter((c) => !c.parentId);
  const getParentName = (parentId) =>
    categories.find((c) => c.id === parentId)?.name || '';

  const submitCreateCategory = async (allowDuplicate = false) => {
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
        body: JSON.stringify({
          name: trimmed,
          parentId: newParentId || null,
          visibleInNavbar: newVisibleNavbar,
          visibleOnHome: newVisibleHome,
          allowDuplicate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.duplicateWarning) {
        setDuplicateWarningMsg(
          data.error || `A category named "${trimmed}" already exists. Create it anyway?`
        );
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Could not create category.');
        return;
      }
      if (data.category) {
        setCategories((prev) => [...prev, data.category]);
        onCategoriesChanged?.();
      }
      setDuplicateWarningMsg('');
      setNewName('');
      setNewParentId('');
      setNewVisibleNavbar(true);
      setNewVisibleHome(true);
    } catch {
      setError('Unable to reach server.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCategory = async (event) => {
    event.preventDefault();
    await submitCreateCategory(false);
  };

  const handleToggleFlag = async (category, field) => {
    setError('');
    try {
      const res = await fetch(`/api/categories/${encodeURIComponent(category.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({ [field]: !category[field] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not update category.');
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
      const url = `/api/categories/${encodeURIComponent(categoryId)}${confirmed ? '?confirm=true' : ''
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
            subcategoryCount: data.subcategoryCount ?? 0,
          });
        }
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Could not delete category.');
        return;
      }
      setCategories((prev) =>
        prev.filter((c) => c.id !== categoryId && c.parentId !== categoryId)
      );
      setDeleteWarningCat(null);
      onCategoriesChanged?.();
    } catch {
      setError('Unable to reach server.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteClick = (category) => {
    const count = category.productCount ?? 0;
    const subCount = categories.filter((c) => c.parentId === category.id).length;
    if (count > 0 || subCount > 0) {
      setDeleteWarningCat({
        ...category,
        productCount: count,
        subcategoryCount: subCount,
      });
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
              Create categories and nested subcategories, choose which ones appear in the Nav Bar or Home page, and click any category to manage its products.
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
              placeholder="Category or subcategory name (e.g. iPhone, MagSafe Cases)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={50}
              autoComplete="off"
              required
            />

            <select
              className="admin-cats__input"
              style={{ maxWidth: '240px' }}
              value={newParentId}
              onChange={(e) => setNewParentId(e.target.value)}
              aria-label="Parent category (optional)"
            >
              <option value="">Top-Level Category</option>
              {topLevelCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  Inside: {c.name}
                </option>
              ))}
            </select>

            <label className="admin-cats__checkbox-label">
              <input
                type="checkbox"
                checked={newVisibleNavbar}
                onChange={(e) => setNewVisibleNavbar(e.target.checked)}
              />
              <span>Show in Nav Bar</span>
            </label>

            <label className="admin-cats__checkbox-label">
              <input
                type="checkbox"
                checked={newVisibleHome}
                onChange={(e) => setNewVisibleHome(e.target.checked)}
              />
              <span>Show on Home</span>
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
              Click any category name to open its products on the Products page.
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
                const count = category.productCount ?? 0;
                const parentLabel = category.parentId
                  ? getParentName(category.parentId)
                  : '';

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
                            <span>
                              {parentLabel ? `${parentLabel} / ` : ''}
                              {category.name}
                            </span>
                            <span className="admin-cats__name-arrow" aria-hidden="true">
                              →
                            </span>
                          </button>
                          <span
                            className={`admin-cats__badge${category.visibleInNavbar !== false ? ' is-visible' : ' is-hidden'
                              }`}
                          >
                            {category.visibleInNavbar !== false ? 'In Nav Bar' : 'Hidden in Nav'}
                          </span>
                          <span
                            className={`admin-cats__badge${category.visibleOnHome !== false ? ' is-visible' : ' is-hidden'
                              }`}
                          >
                            {category.visibleOnHome !== false ? 'On Home' : 'Hidden on Home'}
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
                          onClick={() => handleToggleFlag(category, 'visibleInNavbar')}
                        >
                          {category.visibleInNavbar !== false ? 'Hide in Nav' : 'Show in Nav'}
                        </button>
                        <button
                          type="button"
                          className="admin-cats__small-btn"
                          onClick={() => handleToggleFlag(category, 'visibleOnHome')}
                        >
                          {category.visibleOnHome !== false ? 'Hide Home' : 'Show Home'}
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

      {/* Duplicate Category Name Warning Modal (allows creating anyway) */}
      {duplicateWarningMsg && (
        <div
          className="admin-cats__modal-backdrop"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="dup-cat-warning-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDuplicateWarningMsg('');
          }}
        >
          <div className="admin-cats__warning-modal">
            <h3 id="dup-cat-warning-title" className="admin-cats__warning-title">
              Warning: Category Name Already Exists
            </h3>
            <p className="admin-cats__warning-text">{duplicateWarningMsg}</p>
            <div className="admin-cats__warning-actions">
              <button
                type="button"
                className="admin-cats__warning-cancel"
                onClick={() => setDuplicateWarningMsg('')}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-cats__warning-confirm"
                onClick={() => submitCreateCategory(true)}
                disabled={busy}
              >
                {busy ? 'Creating...' : 'Create Anyway'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Warning Pop-up Modal when Deleting a Category With Products or Subcategories */}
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
              Warning: Category Is Not Empty
            </h3>
            <p className="admin-cats__warning-text">
              <strong>{deleteWarningCat.name}</strong> contains{' '}
              <strong>{deleteWarningCat.productCount || 0} product(s)</strong>
              {deleteWarningCat.subcategoryCount > 0 && (
                <>
                  {' '}and <strong>{deleteWarningCat.subcategoryCount} subcategory(ies)</strong>
                </>
              )}
              . Deleting this category will permanently remove everything inside it. Are you sure?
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
                {busy ? 'Deleting...' : 'Yes, Delete Everything'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});

export default AdminCategoriesPage;
