import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, LogIn, User as UserIcon, LogOut, Shield, ShoppingCart, Home } from 'lucide-react';
import { UzunshopLogo } from './UzunshopLogo';
import { useAuth } from '../App';
import { useCart } from '../context/CartContext';
import { logoutUser } from '../firebase/auth';
import { getUserProfiles, isInitialAdmin } from '../firebase/firestore';
import LoginModal from './LoginModal';
import RegisterModal from './RegisterModal';
import toast from 'react-hot-toast';

interface NavbarProps {
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onLogoClick?: () => void;
  showBackToHome?: boolean;
  onBackToHome?: () => void;
}

const Navbar: React.FC<NavbarProps> = ({
  searchQuery = '',
  onSearchChange,
  onLogoClick,
  showBackToHome = false,
  onBackToHome,
}) => {
  const { user } = useAuth();
  const { totalItems } = useCart();
  const navigate = useNavigate();
  const [showLogin, setShowLogin] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [userDisplayName, setUserDisplayName] = useState<string>('');

  React.useEffect(() => {
    if (!user) {
      setUserDisplayName('');
      return;
    }
    const defaultName = user.displayName || user.email?.split('@')[0] || 'Foydalanuvchi';
    setUserDisplayName(defaultName);

    getUserProfiles().then(profiles => {
      const myP = profiles.find(p => p.uid === user.uid || p.email === user.email);
      if (myP && (myP.firstName || myP.lastName)) {
        setUserDisplayName(`${myP.firstName || ''} ${myP.lastName || ''}`.trim());
      }
    }).catch(() => {});
  }, [user]);

  const handleLogout = async () => {
    localStorage.removeItem('courierSession');
    localStorage.removeItem('storeSession');
    localStorage.removeItem('subAdminSession');
    await logoutUser();
    toast.success('Chiqildi!');
    navigate('/');
  };

  const handleLogoClick = () => {
    if (onLogoClick) {
      onLogoClick();
    }
    navigate('/');
  };

  const handleBackToHome = () => {
    if (onBackToHome) {
      onBackToHome();
    } else {
      navigate('/');
    }
  };

  const isAdmin = isInitialAdmin(user?.email) || !!localStorage.getItem('subAdminSession');

  return (
    <>
      <nav className="navbar">
        <div className="navbar-inner">
          {/* Logo */}
          <div className="navbar-logo" onClick={handleLogoClick} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="navbar-logo-icon" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '38px', height: '38px', borderRadius: '10px', padding: '2px', background: 'rgba(2, 132, 199, 0.08)' }}>
              <UzunshopLogo size={34} />
            </div>
            <span className="navbar-logo-text">UZUNSHOP</span>
          </div>

          {/* Search */}
          {onSearchChange && (
            <div className="navbar-search">
              <Search size={16} className="navbar-search-icon" />
              <input
                type="text"
                placeholder="Mahsulot qidiring..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                id="navbar-search-input"
              />
            </div>
          )}

          {/* Actions */}
          <div className="navbar-actions">
            {showBackToHome ? (
              <>
                <button
                  id="back-to-home-btn"
                  className="btn btn-primary btn-sm"
                  onClick={handleBackToHome}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontWeight: 700,
                    borderRadius: '10px',
                    padding: '8px 16px',
                    cursor: 'pointer'
                  }}
                >
                  <Home size={16} />
                  Bosh sahifaga qaytish
                </button>
                {user && !isAdmin && (
                  <button
                    id="cart-nav-btn"
                    className="btn btn-outline btn-sm"
                    onClick={() => navigate('/cart')}
                    style={{ position: 'relative' }}
                  >
                    <ShoppingCart size={14} />
                    Savat
                    {totalItems > 0 && (
                      <span className="cart-badge">{totalItems}</span>
                    )}
                  </button>
                )}
                {user && (
                  <button
                    id="logout-btn"
                    className="btn btn-ghost btn-sm"
                    onClick={handleLogout}
                  >
                    <LogOut size={14} />
                    Chiqish
                  </button>
                )}
              </>
            ) : user ? (
              <>
                {isAdmin ? (
                  <button
                    id="admin-panel-btn"
                    className="btn btn-outline btn-sm"
                    onClick={() => navigate('/adminpage')}
                  >
                    <Shield size={14} />
                    Admin Panel
                  </button>
                ) : (
                  <>
                    <button
                      id="userpage-btn"
                      className="btn btn-ghost btn-sm"
                      onClick={() => navigate('/userpage')}
                    >
                      <UserIcon size={14} />
                      {userDisplayName || user.displayName || user.email?.split('@')[0]}
                    </button>
                    {/* Cart Button */}
                    <button
                      id="cart-nav-btn"
                      className="btn btn-outline btn-sm"
                      onClick={() => navigate('/cart')}
                      style={{ position: 'relative' }}
                    >
                      <ShoppingCart size={14} />
                      Savat
                      {totalItems > 0 && (
                        <span className="cart-badge">{totalItems}</span>
                      )}
                    </button>
                  </>
                )}
                <button
                  id="logout-btn"
                  className="btn btn-ghost btn-sm"
                  onClick={handleLogout}
                >
                  <LogOut size={14} />
                  Chiqish
                </button>
              </>
            ) : (
              <>
                <button
                  id="login-btn"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowLogin(true)}
                >
                  <LogIn size={14} />
                  Kirish
                </button>
                <button
                  id="register-btn"
                  className="btn btn-primary btn-sm"
                  onClick={() => setShowRegister(true)}
                >
                  Ro'yxatdan o'tish
                </button>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Modals */}
      {showLogin && (
        <LoginModal
          onClose={() => setShowLogin(false)}
          onOpenRegister={() => {
            setShowLogin(false);
            setShowRegister(true);
          }}
        />
      )}
      {showRegister && (
        <RegisterModal
          onClose={() => setShowRegister(false)}
          onOpenLogin={() => {
            setShowRegister(false);
            setShowLogin(true);
          }}
        />
      )}
    </>
  );
};

export default Navbar;
