import { memo, useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import './Footer.css';

const DEFAULT_SECTIONS = [
  {
    key: 'contact',
    order: 0,
    title: 'Contact',
    items: [
      'Phone: 01600332120',
      'Email: aajmhtaseen@gmail.com',
      'Hours: Sat – Thu, 10:00 AM – 9:00 PM',
    ],
  },
  {
    key: 'location',
    order: 1,
    title: 'Location',
    items: [
      'AK international, 4th Floor',
      'Sattar Khan Complex, Cumilla 3500',
      'Bangladesh',
      'Nationwide Express Delivery',
    ],
  },
  {
    key: 'quick-links',
    order: 2,
    title: 'Quick Links',
    items: ['Home', 'All Products', 'New Arrivals', 'Featured Accessories'],
  },
  {
    key: 'customer-service',
    order: 3,
    title: 'Customer Service',
    items: [
      'Order Tracking',
      '7 Days Easy Return',
      'Warranty & Replacement',
      '24/7 Dedicated Support',
    ],
  },
  {
    key: 'privacy-policy',
    order: 4,
    title: 'Privacy & Policy',
    items: [
      'Privacy Policy',
      'Terms & Conditions',
      'Refund & Exchange Policy',
      '100% Secure Payment Guarantee',
    ],
  },
];

function normalizeMapInput(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  // If admin pasted a Google Maps <iframe> embed snippet, extract its src URL
  const iframeSrcMatch = trimmed.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  if (iframeSrcMatch?.[1]) {
    return iframeSrcMatch[1].trim();
  }
  return trimmed;
}

function resolveMapUrls(rawLocation, fallbackAddress = 'AK international, 4th Floor, Sattar Khan Complex, Cumilla 3500') {
  const cleaned = normalizeMapInput(rawLocation) || fallbackAddress;
  const fallbackQuery = encodeURIComponent(fallbackAddress || 'AK international, 4th Floor, Sattar Khan Complex, Cumilla 3500');

  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      const host = parsed.hostname.toLowerCase();
      const isGoogleMapsHost =
        host === 'maps.google.com' ||
        host === 'www.google.com' ||
        host === 'google.com' ||
        host === 'maps.app.goo.gl' ||
        host === 'goo.gl';

      if (isGoogleMapsHost) {
        // Direct Google Maps embed URL
        if (parsed.pathname.startsWith('/maps/embed') || parsed.searchParams.get('output') === 'embed') {
          const qParam = parsed.searchParams.get('q');
          const directionsUrl = qParam
            ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(qParam)}`
            : `https://www.google.com/maps/search/?api=1&query=${fallbackQuery}`;
          return { embedUrl: cleaned, directionsUrl };
        }

        // Extract @lat,lng from Google Maps place/view URLs
        const atCoords = cleaned.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
        if (atCoords) {
          const coords = `${atCoords[1]},${atCoords[2]}`;
          return {
            embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(coords)}&t=&z=16&ie=UTF8&iwloc=&output=embed`,
            directionsUrl: cleaned,
          };
        }

        // Extract ?q=... or ?query=...
        const queryParam =
          parsed.searchParams.get('q') ||
          parsed.searchParams.get('query') ||
          parsed.searchParams.get('destination');
        if (queryParam) {
          return {
            embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(queryParam)}&t=&z=15&ie=UTF8&iwloc=&output=embed`,
            directionsUrl: cleaned,
          };
        }

        // Extract /maps/place/<Place+Name>/
        const placeMatch = parsed.pathname.match(/\/maps\/place\/([^/]+)/);
        if (placeMatch?.[1]) {
          const placeName = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '));
          return {
            embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(placeName)}&t=&z=15&ie=UTF8&iwloc=&output=embed`,
            directionsUrl: cleaned,
          };
        }

        // Short link (e.g. maps.app.goo.gl): use exact link for directions and address lines for embed
        return {
          embedUrl: `https://maps.google.com/maps?q=${fallbackQuery}&t=&z=15&ie=UTF8&iwloc=&output=embed`,
          directionsUrl: cleaned,
        };
      }
    } catch {
      // Fall through to plain address search
    }
  }

  const encodedLoc = encodeURIComponent(cleaned);
  return {
    embedUrl: `https://maps.google.com/maps?q=${encodedLoc}&t=&z=15&ie=UTF8&iwloc=&output=embed`,
    directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodedLoc}`,
  };
}

const Footer = memo(function Footer({
  mapLocation = 'AK international, 4th Floor, Sattar Khan Complex, Cumilla 3500',
  onConfigUpdated,
}) {
  const { isAdmin } = useAuth();
  const [sections, setSections] = useState(DEFAULT_SECTIONS);

  const [editingKey, setEditingKey] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editLinesText, setEditLinesText] = useState('');
  const [editMapLocation, setEditMapLocation] = useState(mapLocation);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadFooter = useCallback(async () => {
    try {
      const res = await fetch('/api/footer', { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.sections) && data.sections.length > 0) {
        setSections(data.sections);
      }
    } catch {
      // Fall back to defaults if backend is unreachable
    }
  }, []);

  useEffect(() => {
    loadFooter();
  }, [loadFooter]);

  useEffect(() => {
    setEditMapLocation(mapLocation);
  }, [mapLocation]);

  useEffect(() => {
    if (!isAdmin) setEditingKey(null);
  }, [isAdmin]);

  useEffect(() => {
    if (!editingKey) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setEditingKey(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [editingKey]);

  const openEditor = (section) => {
    setEditingKey(section.key);
    setEditTitle(section.title);
    setEditLinesText((section.items || []).join('\n'));
    setEditMapLocation(mapLocation);
    setSaveError('');
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) {
      setSaveError('Section heading is required.');
      return;
    }

    const items = editLinesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    setSaving(true);
    setSaveError('');
    try {
      const res = await fetch(`/api/footer/${encodeURIComponent(editingKey)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({ title: trimmedTitle, items }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveError(data.error || 'Could not update footer section.');
        return;
      }
      if (data.section) {
        setSections((prev) =>
          prev.map((s) => (s.key === data.section.key ? data.section : s))
        );
      }

      // If editing Location section, also persist Google Maps shop location
      if (editingKey === 'location') {
        const nextMapLoc = normalizeMapInput(editMapLocation) || items.join(', ');
        if (nextMapLoc.length < 3) {
          setSaveError('Please enter a valid shop location, address, or Google Maps link.');
          return;
        }
        const mapRes = await fetch('/api/site-config/location', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          credentials: 'same-origin',
          body: JSON.stringify({ mapLocation: nextMapLoc }),
        });
        const mapData = await mapRes.json().catch(() => ({}));
        if (!mapRes.ok) {
          setSaveError(mapData.error || 'Could not update shop map location.');
          return;
        }
        if (mapData.config) {
          onConfigUpdated?.(mapData.config);
        }
      }

      setEditingKey(null);
    } catch {
      setSaveError('Unable to reach server.');
    } finally {
      setSaving(false);
    }
  };

  const locationSection = sections.find((s) => s.key === 'location');
  const fallbackAddress =
    (locationSection?.items || []).join(', ') || 'AK international, 4th Floor, Sattar Khan Complex, Cumilla 3500';
  const { embedUrl: mapEmbedUrl, directionsUrl: mapDirectionsUrl } = resolveMapUrls(
    mapLocation,
    fallbackAddress
  );
  const previewMap = resolveMapUrls(editMapLocation, editLinesText.split('\n').filter(Boolean).join(', ') || fallbackAddress);

  return (
    <footer className="glass-footer" role="contentinfo">
      <div className="glass-footer__inner">
        <div className="glass-footer__grid">
          {sections.map((section) => (
            <div key={section.key} className="glass-footer__col">
              <div className="glass-footer__col-header">
                <h2 className="glass-footer__heading">{section.title}</h2>
                {isAdmin && (
                  <button
                    type="button"
                    className="glass-footer__edit-btn"
                    onClick={() => openEditor(section)}
                    aria-label={`Edit ${section.title}`}
                  >
                    Edit
                  </button>
                )}
              </div>

              <ul className="glass-footer__list">
                {section.items.map((item, idx) => (
                  <li key={`${section.key}-${idx}`} className="glass-footer__item">
                    {item}
                  </li>
                ))}
              </ul>

              {section.key === 'location' && (
                <div className="glass-footer__map-wrap">
                  <iframe
                    title="AK iNTERNATIONAL Shop Location on Google Maps"
                    src={mapEmbedUrl}
                    className="glass-footer__map-iframe"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                  <a
                    href={mapDirectionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="glass-footer__map-link"
                  >
                    Get Directions on Google Maps →
                  </a>
                  {isAdmin && (
                    <button
                      type="button"
                      className="glass-footer__map-edit-btn"
                      onClick={() => openEditor(section)}
                    >
                      Set Shop Location
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="glass-footer__bottom">
          <span>© {new Date().getFullYear()} AK iNTERNATIONAL. All rights reserved.</span>
        </div>
      </div>

      {editingKey && isAdmin && (
        <div
          className="footer-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Edit footer section"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingKey(null);
          }}
        >
          <form className="footer-modal" onSubmit={handleSave}>
            <div className="footer-modal__header">
              <h3 className="footer-modal__title">Edit Footer Section</h3>
              <button
                type="button"
                className="footer-modal__close"
                aria-label="Close editor"
                onClick={() => setEditingKey(null)}
              >
                ×
              </button>
            </div>

            <div className="footer-modal__field">
              <label className="footer-modal__label" htmlFor="footer-title-input">
                Section Title
              </label>
              <input
                id="footer-title-input"
                type="text"
                className="footer-modal__input"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                maxLength={50}
                required
              />
            </div>

            <div className="footer-modal__field">
              <label className="footer-modal__label" htmlFor="footer-lines-input">
                Lines (one item per line)
              </label>
              <textarea
                id="footer-lines-input"
                className="footer-modal__textarea"
                rows={5}
                value={editLinesText}
                onChange={(e) => setEditLinesText(e.target.value)}
                placeholder="Enter one line per item..."
              />
            </div>

            {editingKey === 'location' && (
              <div className="footer-modal__field">
                <label className="footer-modal__label" htmlFor="footer-map-input">
                  Shop Location (Address, Coordinates, or Google Maps Link)
                </label>
                <input
                  id="footer-map-input"
                  type="text"
                  className="footer-modal__input"
                  value={editMapLocation}
                  onChange={(e) => setEditMapLocation(e.target.value)}
                  placeholder="Paste shop address, lat/lng, or Google Maps link"
                  maxLength={1000}
                  required
                />
                <span className="footer-modal__hint">
                  Accepts a full address, coordinates (e.g. 23.4607, 91.1809), or any Google Maps share/embed link.
                </span>
                <iframe
                  title="Shop Location Live Map Preview"
                  src={previewMap.embedUrl}
                  className="footer-modal__map-preview"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            )}

            {saveError && (
              <div className="footer-modal__error" role="alert">
                {saveError}
              </div>
            )}

            <div className="footer-modal__actions">
              <button
                type="button"
                className="footer-modal__cancel"
                onClick={() => setEditingKey(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="footer-modal__save"
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </footer>
  );
});

export default Footer;
