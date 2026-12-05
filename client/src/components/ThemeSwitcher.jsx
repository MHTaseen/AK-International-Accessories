import { memo, useEffect, useState } from 'react';
import './ThemeSwitcher.css';

const THEME_OPTIONS = [
  { id: 'carbon-crimson-pro', label: '🔥 Carbon & Crimson Pro', dot: '#e11d48' },
  { id: 'quantum-prism', label: '✨ Quantum Prism', dot: '#00d4ff' },
  { id: 'carbon-crimson', label: '05. Carbon & Crimson', dot: '#c81e2b' },
  { id: 'emerald-ivory', label: '03. Emerald & Ivory', dot: '#0b463b' },
  { id: 'navy-silver', label: 'Navy & Silver', dot: '#062466' },
];

const STORAGE_KEY = 'ak_preview_theme_v3';

const ThemeSwitcher = memo(function ThemeSwitcher() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (THEME_OPTIONS.some((t) => t.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'carbon-crimson-pro';
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  return (
    <div className="theme-switcher" role="region" aria-label="Color theme preview">
      <span className="theme-switcher__title">Theme:</span>
      <div className="theme-switcher__buttons">
        {THEME_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`theme-switcher__btn${theme === opt.id ? ' is-active' : ''}`}
            onClick={() => setTheme(opt.id)}
          >
            <span
              className="theme-switcher__dot"
              style={{ backgroundColor: opt.dot }}
              aria-hidden="true"
            />
            <span>{opt.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
});

export default ThemeSwitcher;
