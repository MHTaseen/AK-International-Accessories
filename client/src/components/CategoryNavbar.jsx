import { memo, useCallback, useEffect, useRef, useState } from 'react';
import './CategoryNavbar.css';

const CategoryNavbar = memo(function CategoryNavbar({ refreshKey = 0 }) {
  const [categories, setCategories] = useState([]);
  const [openCategoryId, setOpenCategoryId] = useState(null);
  const [dropdownPos, setDropdownPos] = useState({ left: 0, top: 0 });

  const navRef = useRef(null);
  const closeTimerRef = useRef(null);

  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch('/api/categories', { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.categories)) {
        setCategories(data.categories);
      }
    } catch {
      // Backend may be offline during isolated preview
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories, refreshKey]);

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setOpenCategoryId(null);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpenCategoryId(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openDropdownForElement = (categoryId, element) => {
    clearCloseTimer();
    if (element) {
      const rect = element.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const panelWidth = 240;
      const clampedLeft = Math.max(
        12,
        Math.min(rect.left, viewportWidth - panelWidth - 12)
      );
      setDropdownPos({ left: clampedLeft, top: rect.bottom + 8 });
    }
    setOpenCategoryId(categoryId);
  };

  const scheduleCloseDropdown = () => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setOpenCategoryId(null);
    }, 150);
  };

  const handleCategoryClick = (categoryId, event) => {
    if (openCategoryId === categoryId) {
      setOpenCategoryId(null);
    } else {
      openDropdownForElement(categoryId, event.currentTarget);
    }
  };

  const activeCategory = categories.find((c) => c.id === openCategoryId) || null;

  return (
    <nav
      ref={navRef}
      className="category-navbar"
      aria-label="Product categories"
    >
      <div className="category-navbar__inner">
        <div className="category-navbar__list" role="menubar">
          {categories.length === 0 ? (
            <span className="category-navbar__empty">
              Categories coming soon
            </span>
          ) : (
            categories.map((category) => {
              const isOpen = openCategoryId === category.id;
              return (
                <div
                  key={category.id}
                  className="category-navbar__item"
                  onMouseEnter={(e) => openDropdownForElement(category.id, e.currentTarget)}
                  onMouseLeave={scheduleCloseDropdown}
                >
                  <button
                    type="button"
                    className={`category-navbar__btn${isOpen ? ' is-open' : ''}`}
                    aria-haspopup="menu"
                    aria-expanded={isOpen}
                    onClick={(e) => handleCategoryClick(category.id, e)}
                  >
                    <span>{category.name}</span>
                    <svg
                      className="category-navbar__chevron"
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {activeCategory && (
        <div
          className="category-dropdown"
          role="menu"
          aria-label={`${activeCategory.name} products`}
          style={{ left: `${dropdownPos.left}px`, top: `${dropdownPos.top}px` }}
          onMouseEnter={clearCloseTimer}
          onMouseLeave={scheduleCloseDropdown}
        >
          <div className="category-dropdown__header">{activeCategory.name}</div>
          {activeCategory.products.length === 0 ? (
            <div className="category-dropdown__empty">
              No products added under this category yet.
            </div>
          ) : (
            <ul className="category-dropdown__list">
              {activeCategory.products.map((product) => (
                <li key={product.id} role="none">
                  <button
                    type="button"
                    role="menuitem"
                    className="category-dropdown__item"
                  >
                    {product.title || product.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </nav>
  );
});

export default CategoryNavbar;
