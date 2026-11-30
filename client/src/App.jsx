import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import Navbar from './components/Navbar.jsx';
import CategoryNavbar from './components/CategoryNavbar.jsx';
import GlassShowcase from './components/GlassShowcase.jsx';
import FeatureStrip from './components/FeatureStrip.jsx';
import HomeCategoriesSection from './components/HomeCategoriesSection.jsx';
import AdminCategoriesPage from './components/AdminCategoriesPage.jsx';
import ProductsPage from './components/ProductsPage.jsx';
import Footer from './components/Footer.jsx';
import WhatsAppFloat from './components/WhatsAppFloat.jsx';
import AuthModal from './components/AuthModal.jsx';

function AppContent() {
  const { isAdmin } = useAuth();
  const [activePage, setActivePage] = useState('home');
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [categoriesRefreshKey, setCategoriesRefreshKey] = useState(0);

  // Immediately leave admin-only pages if admin logs out
  useEffect(() => {
    if (!isAdmin && activePage === 'categories') {
      setActivePage('home');
    }
  }, [isAdmin, activePage]);

  const handleNavigate = useCallback((page) => {
    if (page === 'products') {
      setSelectedCategoryId(null);
    }
    setActivePage(page);
  }, []);

  const handleOpenCategoryProducts = useCallback((categoryId) => {
    setSelectedCategoryId(categoryId);
    setActivePage('products');
  }, []);

  const handleDataChanged = useCallback(() => {
    setCategoriesRefreshKey((k) => k + 1);
  }, []);

  return (
    <div className="app-shell">
      <div className="site-header-stack">
        <Navbar activePage={activePage} onNavigate={handleNavigate} />
        {activePage === 'home' && (
          <CategoryNavbar refreshKey={categoriesRefreshKey} />
        )}
      </div>
      <main>
        {activePage === 'categories' && isAdmin ? (
          <AdminCategoriesPage
            onBackHome={() => handleNavigate('home')}
            onCategoriesChanged={handleDataChanged}
            onOpenCategoryProducts={handleOpenCategoryProducts}
          />
        ) : activePage === 'products' ? (
          <ProductsPage
            onBackHome={() => handleNavigate('home')}
            selectedCategoryId={selectedCategoryId}
            onClearCategoryFilter={() => setSelectedCategoryId(null)}
            onDataChanged={handleDataChanged}
          />
        ) : (
          <>
            <GlassShowcase />
            <FeatureStrip />
            <HomeCategoriesSection refreshKey={categoriesRefreshKey} />
          </>
        )}
      </main>
      <Footer />
      <WhatsAppFloat />
      <AuthModal />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
