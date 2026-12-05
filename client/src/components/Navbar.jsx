import { memo, useEffect, useState } from 'react';
import akLogo from '../assets/ak-logo.png';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import './Navbar.css';

const Navbar = memo(function Navbar({
  activePage = 'home',
  onNavigate,
  newTrackerCount = 0,
  searchQuery = '',
  onSearch,
}) {
  const { user, isAdmin, openAuthModal, logout } = useAuth();
  const { totalCount, setDrawerOpen } = useCart();
  const [query, setQuery] = useState(searchQuery);

  useEffect(() => {
    setQuery(searchQuery);
  }, [searchQuery]);

  const handleSubmit = (event) => {
    event.preventDefault();
    onSearch?.(query.trim());
  };

  const handleBrandClick = (event) => {
    event.preventDefault();
    onNavigate?.('home');
  };

  const firstName = user?.name ? user.name.split(' ')[0] : '';

  return (
    <header className="glass-navbar" role="banner">
      <div className="glass-navbar__inner">
        <a
          href="/"
          className="glass-navbar__brand"
          aria-label="AK iNTERNATIONAL Accessories Home"
          onClick={handleBrandClick}
        >
          <span
            role="img"
            aria-label="AK iNTERNATIONAL Logo"
            className="glass-navbar__logo"
            style={{
              WebkitMaskImage: `url(${akLogo})`,
              maskImage: `url(${akLogo})`,
            }}
          />

          <span className="glass-navbar__brand-text">
            <span className="glass-navbar__brand-name">
              AK <span className="glass-navbar__brand-i">i</span>NTERNATIONAL
            </span>
            <span className="glass-navbar__brand-sub">Accessories</span>
          </span>
        </a>

        <form
          className="glass-navbar__search"
          role="search"
          aria-label="Product search"
          onSubmit={handleSubmit}
        >
          <span className="glass-navbar__search-icon" aria-hidden="true">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="7.5" />
              <path d="m20 20-3.8-3.8" />
            </svg>
          </span>

          <input
            type="search"
            name="q"
            className="glass-navbar__search-input"
            placeholder="Search phone accessories, models, brands..."
            aria-label="Search products"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            spellCheck="false"
            maxLength={120}
          />

          <button
            type="submit"
            className="glass-navbar__search-btn"
            aria-label="Submit search"
          >
            Search
          </button>
        </form>

        <nav className="glass-navbar__actions" aria-label="Primary actions">
          {isAdmin && (
            <>
              <button
                type="button"
                className={`glass-navbar__action-btn glass-navbar__categories-btn${
                  activePage === 'categories' ? ' is-active' : ''
                }`}
                onClick={() =>
                  onNavigate?.(activePage === 'categories' ? 'home' : 'categories')
                }
              >
                <svg
                  className="glass-navbar__action-icon"
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 6h16" />
                  <path d="M4 12h16" />
                  <path d="M4 18h10" />
                </svg>
                <span>Categories</span>
              </button>

              <button
                type="button"
                className={`glass-navbar__action-btn glass-navbar__nav-toggle${
                  activePage === 'tracker' ? ' is-active' : ''
                }`}
                onClick={() =>
                  onNavigate?.(activePage === 'tracker' ? 'home' : 'tracker')
                }
              >
                <svg
                  className="glass-navbar__action-icon"
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                </svg>
                <span>Tracker</span>
                {newTrackerCount > 0 && (
                  <span className="glass-navbar__count-badge">{newTrackerCount}</span>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            className={`glass-navbar__action-btn glass-navbar__nav-toggle${
              activePage === 'products' ? ' is-active' : ''
            }`}
            onClick={() =>
              onNavigate?.(activePage === 'products' ? 'home' : 'products')
            }
          >
            <svg
              className="glass-navbar__action-icon"
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
            <span>Products</span>
          </button>

          {user ? (
            <div className="glass-navbar__account-group">
              <span className="glass-navbar__user-pill" title={user.email}>
                <svg
                  className="glass-navbar__action-icon"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
                </svg>
                <span>{firstName}</span>
                {isAdmin && <span className="glass-navbar__admin-badge">Admin</span>}
              </span>
              <button
                type="button"
                className="glass-navbar__action-btn glass-navbar__signout-btn"
                onClick={logout}
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="glass-navbar__action-btn"
              onClick={() => openAuthModal('signin')}
            >
              <svg
                className="glass-navbar__action-icon"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
              </svg>
              <span>Register/ Sign In</span>
            </button>
          )}

          <button
            type="button"
            className="glass-navbar__action-btn"
            onClick={() => setDrawerOpen(true)}
          >
            <svg
              className="glass-navbar__action-icon"
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="9" cy="20" r="1.5" />
              <circle cx="18" cy="20" r="1.5" />
              <path d="M2.5 3.5h3l2.2 11.2a1.5 1.5 0 0 0 1.5 1.2h8.8a1.5 1.5 0 0 0 1.45-1.15L21 7.5H6.5" />
            </svg>
            <span>Cart</span>
            {totalCount > 0 && (
              <span className="glass-navbar__count-badge">{totalCount}</span>
            )}
          </button>
        </nav>
      </div>
    </header>
  );
});

export default Navbar;
