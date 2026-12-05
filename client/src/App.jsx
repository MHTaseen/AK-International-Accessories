import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import Navbar from './components/Navbar.jsx';
import CategoryNavbar from './components/CategoryNavbar.jsx';
import GlassShowcase from './components/GlassShowcase.jsx';
import ImageTrainSection from './components/ImageTrainSection.jsx';
import FeatureStrip from './components/FeatureStrip.jsx';
import HomeCategoriesSection from './components/HomeCategoriesSection.jsx';
import AdminCategoriesPage from './components/AdminCategoriesPage.jsx';
import AdminTrackerPage from './components/AdminTrackerPage.jsx';
import ProductsPage from './components/ProductsPage.jsx';
import ProductDetailPage from './components/ProductDetailPage.jsx';
import CartDrawer from './components/CartDrawer.jsx';
import Footer from './components/Footer.jsx';
import WhatsAppFloat from './components/WhatsAppFloat.jsx';
import ThemeSwitcher from './components/ThemeSwitcher.jsx';
import AuthModal from './components/AuthModal.jsx';

const DEFAULT_CONFIG = {
  homeSectionOrder: ['showcase', 'image-train', 'features', 'categories'],
  imageTrain: [],
  showcaseSlots: [],
  mapLocation: '1126, Jhawtola, Cumilla, Bangladesh',
  whatsappNumber: '',
};

const SECTION_LABELS = {
  showcase: '3-Glass Showcase',
  'image-train': 'Image Train',
  features: '4 Highlight Boxes',
  categories: 'Categories & Products',
};

function AppContent() {
  const { isAdmin } = useAuth();
  const [activePage, setActivePage] = useState('home');
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoriesRefreshKey, setCategoriesRefreshKey] = useState(0);
  const [siteConfig, setSiteConfig] = useState(DEFAULT_CONFIG);
  const [newTrackerCount, setNewTrackerCount] = useState(0);

  const loadSiteConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/site-config', { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.config) setSiteConfig(data.config);
    } catch {
      // ignore
    }
  }, []);

  const loadTrackerBadge = useCallback(async () => {
    if (!isAdmin) {
      setNewTrackerCount(0);
      return;
    }
    try {
      const res = await fetch('/api/cart/tracker', { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.events)) {
        setNewTrackerCount(data.events.filter((e) => e.status === 'new').length);
      }
    } catch {
      // ignore
    }
  }, [isAdmin]);

  useEffect(() => {
    loadSiteConfig();
  }, [loadSiteConfig]);

  useEffect(() => {
    loadTrackerBadge();
  }, [loadTrackerBadge]);

  // Immediately leave admin-only pages if admin logs out
  useEffect(() => {
    if (!isAdmin && (activePage === 'categories' || activePage === 'tracker')) {
      setActivePage('home');
    }
  }, [isAdmin, activePage]);

  const handleNavigate = useCallback((page) => {
    if (page === 'products') {
      setSelectedCategoryId(null);
      setSearchQuery('');
    }
    setActivePage(page);
  }, []);

  const handleSearch = useCallback((query) => {
    setSelectedCategoryId(null);
    setSearchQuery(query);
    setActivePage('products');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenCategoryProducts = useCallback((categoryId) => {
    setSelectedCategoryId(categoryId);
    setSearchQuery('');
    setActivePage('products');
  }, []);

  const handleOpenProductDetail = useCallback((productId) => {
    setSelectedProductId(productId);
    setActivePage('product-detail');
  }, []);

  const handleDataChanged = useCallback(() => {
    setCategoriesRefreshKey((k) => k + 1);
  }, []);

  const handleMoveSection = async (index, direction) => {
    const order = [...siteConfig.homeSectionOrder];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= order.length) return;
    [order[index], order[targetIdx]] = [order[targetIdx], order[index]];

    // Optimistic UI update + persist to server
    setSiteConfig((prev) => ({ ...prev, homeSectionOrder: order }));
    try {
      const res = await fetch('/api/site-config/layout', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({ homeSectionOrder: order }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.config) {
        setSiteConfig(data.config);
      }
    } catch {
      // ignore
    }
  };

  const renderHomeSection = (sectionId) => {
    switch (sectionId) {
      case 'showcase':
        return (
          <GlassShowcase
            slots={siteConfig.showcaseSlots}
            onOpenProduct={handleOpenProductDetail}
            onOpenCategory={handleOpenCategoryProducts}
            onConfigUpdated={setSiteConfig}
          />
        );
      case 'image-train':
        return (
          <ImageTrainSection
            items={siteConfig.imageTrain}
            onOpenProduct={handleOpenProductDetail}
            onConfigUpdated={setSiteConfig}
          />
        );
      case 'features':
        return <FeatureStrip />;
      case 'categories':
        return (
          <HomeCategoriesSection
            refreshKey={categoriesRefreshKey}
            onOpenProduct={handleOpenProductDetail}
            whatsappNumber={siteConfig.whatsappNumber}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="app-shell">
      <div className="site-header-stack">
        <Navbar
          activePage={activePage}
          onNavigate={handleNavigate}
          newTrackerCount={newTrackerCount}
          searchQuery={searchQuery}
          onSearch={handleSearch}
        />
        {activePage === 'home' && (
          <CategoryNavbar
            refreshKey={categoriesRefreshKey}
            onOpenProduct={handleOpenProductDetail}
            onOpenCategory={handleOpenCategoryProducts}
          />
        )}
      </div>

      <main>
        {activePage === 'categories' && isAdmin ? (
          <AdminCategoriesPage
            onBackHome={() => handleNavigate('home')}
            onCategoriesChanged={handleDataChanged}
            onOpenCategoryProducts={handleOpenCategoryProducts}
          />
        ) : activePage === 'tracker' && isAdmin ? (
          <AdminTrackerPage
            onBackHome={() => handleNavigate('home')}
            onOpenProduct={handleOpenProductDetail}
            onTrackerChanged={loadTrackerBadge}
          />
        ) : activePage === 'products' ? (
          <ProductsPage
            onBackHome={() => handleNavigate('home')}
            selectedCategoryId={selectedCategoryId}
            onClearCategoryFilter={() => setSelectedCategoryId(null)}
            searchQuery={searchQuery}
            onClearSearch={() => setSearchQuery('')}
            onOpenProduct={handleOpenProductDetail}
            onDataChanged={handleDataChanged}
            whatsappNumber={siteConfig.whatsappNumber}
          />
        ) : activePage === 'product-detail' ? (
          <ProductDetailPage
            productId={selectedProductId}
            onBackHome={() => handleNavigate('home')}
            onOpenProducts={handleOpenCategoryProducts}
            onOpenProduct={handleOpenProductDetail}
            whatsappNumber={siteConfig.whatsappNumber}
          />
        ) : (
          siteConfig.homeSectionOrder.map((sectionId, idx) => (
            <div key={sectionId} className="home-section-wrap">
              {isAdmin && (
                <div className="home-section-reorder">
                  <span className="home-section-reorder__label">
                    {SECTION_LABELS[sectionId] || sectionId}
                  </span>
                  <button
                    type="button"
                    className="home-section-reorder__btn"
                    disabled={idx === 0}
                    onClick={() => handleMoveSection(idx, -1)}
                  >
                    ↑ Move Up
                  </button>
                  <button
                    type="button"
                    className="home-section-reorder__btn"
                    disabled={idx === siteConfig.homeSectionOrder.length - 1}
                    onClick={() => handleMoveSection(idx, 1)}
                  >
                    ↓ Move Down
                  </button>
                </div>
              )}
              {renderHomeSection(sectionId)}
            </div>
          ))
        )}
      </main>

      <Footer
        mapLocation={siteConfig.mapLocation}
        onConfigUpdated={setSiteConfig}
      />
      <WhatsAppFloat
        whatsappNumber={siteConfig.whatsappNumber}
        onConfigUpdated={setSiteConfig}
      />
      <ThemeSwitcher />
      <CartDrawer
        onOpenProduct={handleOpenProductDetail}
        whatsappNumber={siteConfig.whatsappNumber}
      />
      <AuthModal />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <AppContent />
      </CartProvider>
    </AuthProvider>
  );
}
