import { memo, useCallback, useEffect, useState } from 'react';
import { useCart } from '../context/CartContext.jsx';
import { buildAdminProductWhatsAppUrl } from '../utils/whatsapp.js';
import './HomeCategoriesSection.css';

const HomeCategoriesSection = memo(function HomeCategoriesSection({
  refreshKey = 0,
  onOpenProduct,
  whatsappNumber = '',
}) {
  const { bookProduct } = useCart();
  const [categories, setCategories] = useState([]);

  const fetchVisibleCategories = useCallback(async () => {
    try {
      const res = await fetch('/api/categories', { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.categories)) {
        // Render top-level main categories allowed on Home; subcategory products appear inside their main category
        setCategories(
          data.categories.filter((c) => !c.parentId && c.visibleOnHome !== false)
        );
      }
    } catch {
      // Backend may be offline during isolated preview
    }
  }, []);

  useEffect(() => {
    fetchVisibleCategories();
  }, [fetchVisibleCategories, refreshKey]);

  if (categories.length === 0) return null;

  return (
    <section className="home-categories" aria-label="Featured categories">
      <div className="home-categories__stack">
        {categories.map((category) => {
          // Direct products in this main category
          const directProducts = (category.products || [])
            .filter((p) => p.showOnHome !== false && !p.hidden)
            .map((p) => ({
              ...p,
              categoryName: category.name,
              subcategoryName: '',
            }));

          // Products in any subcategory inside this main category that are permitted on Home
          const subProducts = (category.subcategories || []).flatMap((sub) =>
            (sub.products || [])
              .filter((p) => p.showOnHome !== false && !p.hidden)
              .map((p) => ({
                ...p,
                categoryName: `${category.name} / ${sub.name}`,
                subcategoryName: sub.name,
              }))
          );

          const homeProducts = [...directProducts, ...subProducts];

          return (
            <div key={category.id} className="home-category-card">
              <div className="home-category-card__header">
                <div className="home-category-card__title-group">
                  <span className="home-category-card__accent" aria-hidden="true" />
                  <h2 className="home-category-card__title">{category.name}</h2>
                </div>
              </div>

              {homeProducts.length === 0 ? (
                <div className="home-category-card__empty">
                  No products displayed under {category.name} yet.
                </div>
              ) : (
                <div className="home-category-card__grid">
                  {homeProducts.map((product) => {
                    const primaryMedia =
                      (product.media || []).find(
                        (m) => m.kind === 'image' || m.kind === 'video'
                      ) || null;

                    const fields = product.fields || [];
                    const primaryField = fields[0] || null;
                    const extraFields = fields.slice(1);

                    return (
                      <article key={product.id} className="home-category-card__product">
                        {primaryMedia?.kind === 'image' && (
                          <div
                            className="home-category-card__media home-category-card__media--clickable"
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
                            {product.subcategoryName && (
                              <span className="home-category-card__sub-badge home-category-card__sub-badge--overlay">
                                {product.subcategoryName}
                              </span>
                            )}
                            <img
                              src={primaryMedia.url}
                              alt=""
                              aria-hidden="true"
                              className="home-category-card__img-ambient"
                              loading="lazy"
                              decoding="async"
                            />
                            <img
                              src={primaryMedia.url}
                              alt={product.title || category.name}
                              className="home-category-card__img"
                              loading="lazy"
                              decoding="async"
                            />
                          </div>
                        )}
                        {primaryMedia?.kind === 'video' && (
                          <div className="home-category-card__media">
                            {product.subcategoryName && (
                              <span className="home-category-card__sub-badge home-category-card__sub-badge--overlay">
                                {product.subcategoryName}
                              </span>
                            )}
                            <video
                              src={primaryMedia.url}
                              className="home-category-card__video"
                              controls
                              muted
                              playsInline
                              preload="metadata"
                            />
                          </div>
                        )}

                        <div className="home-category-card__product-body">
                          {!primaryMedia && product.subcategoryName && (
                            <span className="home-category-card__sub-badge">
                              {product.subcategoryName}
                            </span>
                          )}

                          {primaryField && (
                            <div
                              className="home-category-card__product-head"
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
                              <h3 className="home-category-card__product-title">
                                {primaryField.value || '—'}
                              </h3>
                              <span className="home-category-card__product-arrow" aria-hidden="true">
                                →
                              </span>
                            </div>
                          )}

                          {extraFields.length > 0 && (
                            <div className="home-category-card__specs">
                              {extraFields.map((field, idx) => (
                                <div
                                  key={`${field.label}-${idx}`}
                                  className="home-category-card__field-row"
                                >
                                  <span className="home-category-card__field-label">
                                    {field.label}
                                  </span>
                                  <span className="home-category-card__field-value">
                                    {field.value || '—'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="home-category-card__actions">
                            <button
                              type="button"
                              className="home-category-card__book-btn"
                              onClick={() => bookProduct(product)}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <circle cx="9" cy="20" r="1.4" />
                                <circle cx="18" cy="20" r="1.4" />
                                <path d="M2.5 4h2.8l2.2 11h11l2-8H6.3" />
                              </svg>
                              <span>Book / Cart</span>
                            </button>
                            <a
                              href={buildAdminProductWhatsAppUrl(product, whatsappNumber)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="home-category-card__wa-btn"
                            >
                              <span>WhatsApp</span>
                            </a>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
});

export default HomeCategoriesSection;
