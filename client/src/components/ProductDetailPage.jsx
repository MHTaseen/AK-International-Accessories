import { memo, useCallback, useEffect, useState } from 'react';
import { useCart } from '../context/CartContext.jsx';
import {
  buildAdminProductWhatsAppUrl,
  getProductDisplayTitle,
} from '../utils/whatsapp.js';
import './ProductDetailPage.css';

const ProductDetailPage = memo(function ProductDetailPage({
  productId,
  onBackHome,
  onOpenProducts,
  onOpenProduct,
  whatsappNumber = '',
}) {
  const { bookProduct } = useCart();
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDetail = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setError('');
    setActiveMediaIdx(0);
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(productId)}`, {
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Product not found.');
        setProduct(null);
        return;
      }
      setProduct(data.product || null);
      setRelated(Array.isArray(data.relatedProducts) ? data.relatedProducts : []);
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    loadDetail();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [loadDetail]);

  const visualMedia = (product?.media || []).filter(
    (m) => m.kind === 'image' || m.kind === 'video'
  );
  const fileAttachments = (product?.media || []).filter(
    (m) => m.kind !== 'image' && m.kind !== 'video'
  );
  const currentMedia = visualMedia[activeMediaIdx] || null;

  return (
    <section className="product-detail" aria-label="Product details">
      <div className="product-detail__container">
        <div className="product-detail__topbar">
          <button
            type="button"
            className="product-detail__nav-btn"
            onClick={onBackHome}
          >
            ← Back to Home
          </button>
          <button
            type="button"
            className="product-detail__nav-btn"
            onClick={() => onOpenProducts?.(product?.categoryId || null)}
          >
            View All {product?.categoryName ? `${product.categoryName} ` : ''}Products
          </button>
        </div>

        {loading && (
          <div className="product-detail__state-card">Loading product details...</div>
        )}

        {!loading && error && (
          <div className="product-detail__state-card">{error}</div>
        )}

        {!loading && product && (
          <>
            <div className="product-detail__main-card">
              <div className="product-detail__gallery">
                <div className="product-detail__stage">
                  {currentMedia?.kind === 'image' ? (
                    <img
                      src={currentMedia.url}
                      alt={getProductDisplayTitle(product)}
                      className="product-detail__stage-img"
                    />
                  ) : currentMedia?.kind === 'video' ? (
                    <video
                      src={currentMedia.url}
                      className="product-detail__stage-video"
                      controls
                      playsInline
                    />
                  ) : (
                    <span className="product-detail__placeholder">No preview media</span>
                  )}
                </div>

                {visualMedia.length > 1 && (
                  <div className="product-detail__thumbs">
                    {visualMedia.map((m, idx) => (
                      <button
                        key={`${m.url}-${idx}`}
                        type="button"
                        className={`product-detail__thumb${
                          idx === activeMediaIdx ? ' is-active' : ''
                        }`}
                        onClick={() => setActiveMediaIdx(idx)}
                      >
                        {m.kind === 'image' ? (
                          <img src={m.url} alt="" className="product-detail__thumb-img" />
                        ) : (
                          <span>Video</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="product-detail__info">
                {product.categoryName && (
                  <span className="product-detail__category">
                    {product.categoryName}
                  </span>
                )}

                <h1 className="product-detail__title">
                  {getProductDisplayTitle(product)}
                </h1>

                {product.fields.length > 0 && (
                  <dl className="product-detail__fields">
                    {product.fields.map((field, idx) => (
                      <div key={`${field.label}-${idx}`} className="product-detail__field-row">
                        <dt className="product-detail__field-label">{field.label}</dt>
                        <dd className="product-detail__field-value">
                          {field.value || '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}

                {fileAttachments.length > 0 && (
                  <div className="product-detail__files">
                    <span className="product-detail__files-label">Attachments</span>
                    <div className="product-detail__files-list">
                      {fileAttachments.map((file, idx) => (
                        <a
                          key={`${file.url}-${idx}`}
                          href={file.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="product-detail__file-chip"
                        >
                          {file.originalName}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                <div className="product-detail__cta-row">
                  <button
                    type="button"
                    className="product-detail__book-btn"
                    onClick={() => bookProduct(product)}
                  >
                    Book / Add to Cart
                  </button>

                  <a
                    href={buildAdminProductWhatsAppUrl(product, whatsappNumber)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="product-detail__wa-btn"
                  >
                    WhatsApp Inquiry
                  </a>
                </div>
              </div>
            </div>

            {related.length > 0 && (
              <div className="product-detail__related">
                <h2 className="product-detail__related-title">
                  More Products in {product.categoryName || 'this Category'}
                </h2>
                <div className="product-detail__related-grid">
                  {related.map((item) => {
                    const thumb = (item.media || []).find((m) => m.kind === 'image');
                    return (
                      <article key={item.id} className="product-detail__related-card">
                        <button
                          type="button"
                          className="product-detail__related-trigger"
                          onClick={() => onOpenProduct?.(item.id)}
                        >
                          <div className="product-detail__related-media">
                            {thumb ? (
                              <img
                                src={thumb.url}
                                alt={getProductDisplayTitle(item)}
                                loading="lazy"
                              />
                            ) : (
                              <span>{item.categoryName}</span>
                            )}
                          </div>
                          <div className="product-detail__related-body">
                            <h3>{getProductDisplayTitle(item)}</h3>
                            {item.fields[1] && (
                              <p>
                                {item.fields[1].label}: {item.fields[1].value}
                              </p>
                            )}
                          </div>
                        </button>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
});

export default ProductDetailPage;
