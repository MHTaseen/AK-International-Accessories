import { memo, useCallback, useEffect, useState } from 'react';
import './HomeCategoriesSection.css';

const HomeCategoriesSection = memo(function HomeCategoriesSection({
  refreshKey = 0,
}) {
  const [categories, setCategories] = useState([]);

  const fetchVisibleCategories = useCallback(async () => {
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
    fetchVisibleCategories();
  }, [fetchVisibleCategories, refreshKey]);

  if (categories.length === 0) return null;

  return (
    <section className="home-categories" aria-label="Featured categories">
      <div className="home-categories__stack">
        {categories.map((category) => {
          const homeProducts = (category.products || []).filter(
            (p) => p.showOnHome !== false && !p.hidden
          );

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

                    return (
                      <article key={product.id} className="home-category-card__product">
                        {primaryMedia?.kind === 'image' && (
                          <div className="home-category-card__media">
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
                          {(product.fields || []).map((field, idx) => (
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
