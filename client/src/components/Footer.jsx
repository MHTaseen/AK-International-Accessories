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
      '1126, Jhawtola, Cumilla',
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

const Footer = memo(function Footer() {
  const { isAdmin } = useAuth();
  const [sections, setSections] = useState(DEFAULT_SECTIONS);

  const [editingKey, setEditingKey] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editLinesText, setEditLinesText] = useState('');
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
      setEditingKey(null);
    } catch {
      setSaveError('Unable to reach server.');
    } finally {
      setSaving(false);
    }
  };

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
                rows={6}
                value={editLinesText}
                onChange={(e) => setEditLinesText(e.target.value)}
                placeholder="Enter one line per item..."
              />
            </div>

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
