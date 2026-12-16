import React, { useState, useEffect, createContext, useContext, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { User } from 'firebase/auth';
import { onAuthChange } from './firebase/auth';
import { CartProvider } from './context/CartContext';
import HomePage from './pages/HomePage';
import PWAInstallPrompt from './components/PWAInstallPrompt';

// Lazy load non-landing pages for lightning-fast initial bundle & load time
const UserPage = lazy(() => import('./pages/UserPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const CourierPage = lazy(() => import('./pages/CourierPage'));
const StorePage = lazy(() => import('./pages/StorePage'));

import { checkIsAdmin, isInitialAdmin, ensureUserDocOnAuth } from './firebase/firestore';

// Auth Context
interface AuthContextType {
  user: User | null;
  loading: boolean;
}

export const AuthContext = createContext<AuthContextType>({ user: null, loading: true });
export const useAuth = () => useContext(AuthContext);

// Protected route for users
const UserRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading-overlay"><div className="loading-spinner" /></div>;
  if (!user) return <Navigate to="/" replace />;
  if (isInitialAdmin(user.email)) return <Navigate to="/adminpage" replace />;
  return <>{children}</>;
};

// Protected route for admin
const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  const [isAdminUser, setIsAdminUser] = useState<boolean | null>(null);
  const subAdminSession = localStorage.getItem('subAdminSession');

  useEffect(() => {
    let isMounted = true;
    if (user) {
      if (isInitialAdmin(user.email)) {
        ensureUserDocOnAuth(user).catch(err => console.error("Admin sync err:", err));
        if (isMounted) setIsAdminUser(true);
      } else {
        checkIsAdmin(user.uid, user.email).then(adminStatus => {
          if (isMounted) setIsAdminUser(adminStatus);
        });
      }
    } else {
      if (isMounted) setIsAdminUser(null);
    }
    return () => { isMounted = false; };
  }, [user]);

  if (loading || (user && isAdminUser === null)) {
    return <div className="loading-overlay"><div className="loading-spinner" /></div>;
  }

  if (subAdminSession) return <>{children}</>;
  if (!user) return <Navigate to="/" replace />;
  if (isAdminUser || isInitialAdmin(user.email)) return <>{children}</>;

  return <Navigate to="/" replace />;
};

// Protected route for courier
const CourierRoute = ({ children }: { children: React.ReactNode }) => {
  const session = localStorage.getItem('courierSession');
  if (!session) return <Navigate to="/" replace />;
  return <>{children}</>;
};

// Protected route for store
const StoreRoute = ({ children }: { children: React.ReactNode }) => {
  const session = localStorage.getItem('storeSession');
  if (!session) return <Navigate to="/" replace />;
  return <>{children}</>;
};

// Page loading fallback
const PageLoader = () => (
  <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-slate-500">
    <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin"></div>
    <p className="text-xs font-medium tracking-wide">Yuklanmoqda...</p>
  </div>
);

// Mobile shell frame layout wrapper for customer, courier, and public pages
const MobileLayout = ({ children }: { children: React.ReactNode }) => (
  <div className="mobile-app-shell">
    <div className="mobile-app-frame">
      {children}
    </div>
  </div>
);

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthChange((u) => {
      setUser(u);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading }}>
      <CartProvider>
        <BrowserRouter>
          <Toaster
            position="top-center"
            containerStyle={{ zIndex: 99999, top: 'calc(12px + env(safe-area-inset-top, 0px))' }}
            toastOptions={{
              style: {
                background: '#FFFFFF',
                color: '#0F172A',
                border: '1px solid #E2E8F0',
                boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
                borderRadius: '12px',
                fontFamily: 'Outfit, sans-serif',
              },
              success: {
                iconTheme: { primary: '#0ea5e9', secondary: '#FFFFFF' },
              },
            }}
          />
          <PWAInstallPrompt />
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Admin Page: Full Desktop Layout */}
              <Route path="/adminpage" element={
                <AdminRoute><AdminPage /></AdminRoute>
              } />

              {/* Smartphone frame pages */}
              <Route path="/" element={<MobileLayout><HomePage /></MobileLayout>} />
              <Route path="/userpage" element={
                <UserRoute><MobileLayout><UserPage /></MobileLayout></UserRoute>
              } />
              <Route path="/cart" element={
                <UserRoute><MobileLayout><CartPage /></MobileLayout></UserRoute>
              } />
              <Route path="/courierpage" element={
                <CourierRoute><MobileLayout><CourierPage /></MobileLayout></CourierRoute>
              } />
              <Route path="/storepage" element={
                <StoreRoute><MobileLayout><StorePage /></MobileLayout></StoreRoute>
              } />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </CartProvider>
    </AuthContext.Provider>
  );
}

export default App;

