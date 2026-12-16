import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LogOut, ShoppingCart, Clock, CheckCircle, MapPin, Bike, Settings, Star, Lock, ShoppingBag, MessageSquare, Home, ArrowLeft, Search, ArrowUpDown, Store as StoreIcon, ShoppingBasket, X, Phone, Eye, EyeOff, User as UserIcon, AlertCircle } from 'lucide-react';
import { useAuth } from '../App';
import { useCart } from '../context/CartContext';
import { logoutUser, updateUserEmail, updateUserPassword, updateUserDisplayName } from '../firebase/auth';
import { getProductsByStore, getUserOrders, resolveOrderCreatedAt, sendMessage, subscribeToMessages, subscribeToChats, markChatRead, getStores, updateOrderRating, getUserProfiles, defaultStoresList, getCategories, updateUserProfile, isPhoneRegistered, subscribeStores } from '../firebase/firestore';
import ProductCard from '../components/ProductCard';
import BannerSlider from '../components/BannerSlider';
import StoresSection, { isStoreOpen } from '../components/StoresSection';
import { SupportChatModal } from '../components/SupportChatModal';
import { SelectedStoreHeader } from '../components/SelectedStoreHeader';
import { UzunshopLogo } from '../components/UzunshopLogo';
import { Product, ProductType, Order, Message, Chat, Store, Category, UserProfile } from '../types';
import { formatOrderId, getOrderStatusCategory } from '../utils/orderUtils';
import { formatUzPhone, buildCustomerEmail } from '../utils/validators';
import toast from 'react-hot-toast';

const statusInfo: Record<string, { label: string; color: string; bg: string; icon: React.ReactNode }> = {
  awaiting_payment: { label: 'To\'lov tasdiqlanmoqda...', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)', icon: <CheckCircle size={16}/> },
  pending:   { label: 'Kuryer qidirilmoqda...', color: 'var(--primary)', bg: 'rgba(252,76,2,0.1)',  icon: <Bike size={16}/> },
  accepted:  { label: 'Kuryer yo\'lda!',         color: '#3b82f6',       bg: 'rgba(59,130,246,0.1)', icon: <Bike size={16}/> },
  picked_up: { label: 'Yetkazilmoqda 🚴',        color: '#f59e0b',       bg: 'rgba(245,158,11,0.1)', icon: <Bike size={16}/> },
  delivered: { label: 'Yetkazildi ✅',            color: '#22c55e',       bg: 'rgba(34,197,94,0.1)',  icon: <CheckCircle size={16}/> },
  cancelled: { label: 'To\'lovingiz rad etildi ❌', color: '#ef4444', bg: 'rgba(239,68,68,0.1)', icon: <CheckCircle size={16}/> },
};

const UserPage: React.FC = () => {
  const { user } = useAuth();
  const { totalItems } = useCart();
  const navigate = useNavigate();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('hammasi');
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc' | 'name'>('default');
  const [loading, setLoading] = useState(true);
  const [activeOrders, setActiveOrders] = useState<Order[]>([]);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [orderFilterTab, setOrderFilterTab] = useState<'all' | 'active' | 'closed'>('all');
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<Order | null>(null);

  // Store and Product Details
  const [stores, setStores] = useState<Store[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Rating
  const [unratedOrder, setUnratedOrder] = useState<Order | null>(null);
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

  // Chat state
  const [showChat, setShowChat] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatId, setChatId] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);

  // Settings state
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [updatingCreds, setUpdatingCreds] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);

  // Profile Edit State
  const [currentUserProfile, setCurrentUserProfile] = useState<UserProfile | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editConfirmPassword, setEditConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!user) {
      setCurrentUserProfile(null);
      return;
    }
    getUserProfiles().then(allUsers => {
      const myProfile = allUsers.find(u => u.uid === user.uid || u.email === user.email || u.cleanPhone === user.email?.replace('@delivery.uz', ''));
      if (myProfile) {
        setCurrentUserProfile(myProfile);
        setEditFirstName(myProfile.firstName || '');
        setEditLastName(myProfile.lastName || '');
        setEditPhone(myProfile.phone || '');
        setEditPassword(myProfile.password || '');
        setEditConfirmPassword(myProfile.password || '');
      } else {
        const saved = localStorage.getItem('userProfile');
        if (saved) {
          try {
            const p = JSON.parse(saved);
            setCurrentUserProfile(p);
            setEditFirstName(p.firstName || '');
            setEditLastName(p.lastName || '');
            setEditPhone(p.phone || '');
            setEditPassword(p.password || '');
            setEditConfirmPassword(p.password || '');
          } catch (e) {
            console.error("Error parsing saved profile:", e);
          }
        }
      }
    });
  }, [user, showSettingsModal]);

  useEffect(() => {
    const unsubStores = subscribeStores(data => {
      setStores(data);
      setLoading(false);
    });
    loadCategories();
    return () => {
      unsubStores();
    };
  }, []);

  // Load products strictly on-demand for selected store
  useEffect(() => {
    if (selectedStoreId) {
      setLoading(true);
      getProductsByStore(selectedStoreId)
        .then(data => {
          setProducts(data);
        })
        .catch(err => {
          console.error("Store products load error:", err);
          toast.error("Mahsulotlarni yuklashda xatolik yuz berdi");
        })
        .finally(() => {
          setLoading(false);
        });
    } else {
      setProducts([]);
    }
  }, [selectedStoreId]);

  const loadCategories = async () => {
    try { setCategories(await getCategories()); }
    catch { console.error('Category load error'); }
  };

  const currentStoreCategories = React.useMemo(() => {
    if (!selectedStoreId) return [];

    const dbCats = categories.filter(c => c.storeId === selectedStoreId);
    const catList: { id: string; name: string }[] = dbCats.map(c => ({
      id: c.id || c.name,
      name: c.name
    }));

    const storeProds = products.filter(p => p.storeId === selectedStoreId);
    storeProds.forEach(p => {
      const cName = p.categoryName || (p.type && p.type !== 'ovqat' && p.type !== 'ichimlik' && p.type !== 'desert' ? p.type : '');
      const cId = p.categoryId || p.categoryName || p.type;
      if (cName && !catList.some(c => c.name.toLowerCase() === cName.toLowerCase() || c.id === cId)) {
        catList.push({
          id: cId || cName,
          name: cName
        });
      }
    });

    return catList;
  }, [categories, products, selectedStoreId]);

  // Check URL tab param
  const [searchParams] = useSearchParams();
  useEffect(() => {
    if (searchParams.get('tab') === 'orders') {
      setShowHistory(true);
      setShowChat(false);
    }
  }, [searchParams]);

  // Check if current user is blocked
  useEffect(() => {
    if (!user) return;
    getUserProfiles().then(allUsers => {
      const myProfile = allUsers.find(u => u.uid === user.uid || u.email === user.email);
      if (myProfile && myProfile.isBlocked) {
        setIsBlocked(true);
      }
    });
  }, [user]);

  // Notification request
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  const prevUnreadCount = React.useRef(0);

  useEffect(() => {
    if (!user) return;
    const unsub = getUserOrders(user.uid, (orders) => {
      const visibleOrders = orders.filter(o => o.status !== 'purged');
      setAllOrders(visibleOrders);
      setActiveOrders(visibleOrders.filter(o => o.status !== 'delivered' && o.status !== 'cancelled'));
      
      // Check for unrated delivered orders (not yet rated and not dismissed)
      const unrated = orders.find(o => o.status === 'delivered' && !o.isRated && !localStorage.getItem(`dismissed_rating_${o.id}`));
      
      // Only set new unrated order if different from current
      if (unrated) {
        if (!unratedOrder || unratedOrder.id !== unrated.id) {
          setUnratedOrder(unrated);
          // Reset rating form when new order appears
          setRating(0);
          setRatingComment('');
        }
      } else if (unratedOrder) {
        // No unrated orders found, clear the modal
        setUnratedOrder(null);
        setRating(0);
        setRatingComment('');
      }
    });
    
    // Subscribe to chat list for unread count and ID
    const unsubChats = subscribeToChats((chats) => {
      const myChat = chats.find(c => c.userId === user.uid);
      if (myChat) {
        setChatId(myChat.id!);
        const currentUnread = myChat.unreadCountUser || 0;
        setUnreadCount(currentUnread);
        
        if (currentUnread > prevUnreadCount.current) {
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('Yangi xabar', { body: 'Admin sizga javob yozdi!' });
          }
        }
        prevUnreadCount.current = currentUnread;
      } else {
        setChatId(user.uid); // Default chat id
      }
    });

    return () => { unsub(); unsubChats(); };
  }, [user]);

  useEffect(() => {
    if (showChat && chatId) {
      markChatRead(chatId, 'user');
      const unsub = subscribeToMessages(chatId, (msgs) => setMessages(msgs));
      return () => unsub();
    }
  }, [showChat, chatId]);

  // Scroll to top whenever selected store or history view changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [selectedStoreId, showHistory]);

  useEffect(() => {
    if (!selectedStoreId) {
      setFilteredProducts([]);
      return;
    }

    let result = products.filter(p => p.storeId === selectedStoreId);

    if (activeCategory !== 'hammasi') {
      result = result.filter(p => {
        if (p.categoryId && p.categoryId === activeCategory) return true;
        if (p.categoryName && (p.categoryName === activeCategory || p.categoryName.toLowerCase() === activeCategory.toLowerCase())) return true;
        if (p.type && (p.type === activeCategory || p.type.toLowerCase() === activeCategory.toLowerCase())) return true;

        const catObj = currentStoreCategories.find(c => c.id === activeCategory);
        if (catObj) {
          if (p.categoryName && p.categoryName.toLowerCase() === catObj.name.toLowerCase()) return true;
          if (p.type && p.type.toLowerCase() === catObj.name.toLowerCase()) return true;
          if (p.categoryId && p.categoryId === catObj.id) return true;
        }
        return false;
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(p => {
        const pName = (p.name || '').toLowerCase();
        const pDesc = (p.description || '').toLowerCase();
        const pIdStr = (p.id || '').toLowerCase();
        const pCodeStr = (p.productCode || '').toLowerCase();

        // 5 digit hash id matching ProductCard
        let formatId = '';
        if (p.id) {
          const str = String(p.id).trim();
          if (/^\d+$/.test(str)) {
            formatId = String(parseInt(str, 10) % 100000).padStart(5, '0');
          } else {
            let hash = 0;
            for (let i = 0; i < str.length; i++) {
              hash = (hash * 31 + str.charCodeAt(i)) % 100000;
            }
            formatId = String(Math.abs(hash)).padStart(5, '0');
          }
        }

        return (
          pName.includes(q) ||
          pDesc.includes(q) ||
          pIdStr.includes(q) ||
          pCodeStr.includes(q) ||
          formatId.includes(q)
        );
      });
    }

    // Apply sorting
    if (sortBy === 'price_asc') {
      result = [...result].sort((a, b) => {
        const pA = typeof a.price === 'number' ? a.price : Number(a.price) || 0;
        const pB = typeof b.price === 'number' ? b.price : Number(b.price) || 0;
        return pA - pB;
      });
    } else if (sortBy === 'price_desc') {
      result = [...result].sort((a, b) => {
        const pA = typeof a.price === 'number' ? a.price : Number(a.price) || 0;
        const pB = typeof b.price === 'number' ? b.price : Number(b.price) || 0;
        return pB - pA;
      });
    } else if (sortBy === 'name') {
      result = [...result].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }

    setFilteredProducts(result);
  }, [products, selectedStoreId, activeCategory, searchQuery, sortBy]);

  // Auto-deselect if store becomes force closed
  useEffect(() => {
    if (selectedStoreId) {
      const cur = stores.find(s => s.id === selectedStoreId);
      if (cur?.isForceClosed) {
        setSelectedStoreId(null);
      }
    }
  }, [selectedStoreId, stores]);

  const loadStores = async () => {
    try { setStores(await getStores()); }
    catch { console.error('Store load error'); }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unratedOrder) return;
    if (rating === 0) {
      toast.error('Iltimos, yulduzchalarni belgilab baholang!');
      return;
    }
    setSubmittingRating(true);
    try {
      await updateOrderRating(unratedOrder.id!, rating, ratingComment);
      toast.success('Bahoingiz uchun rahmat! 😊');
      localStorage.setItem(`dismissed_rating_${unratedOrder.id}`, 'true');

      if (selectedOrderDetails && selectedOrderDetails.id === unratedOrder.id) {
        setSelectedOrderDetails(prev => prev ? {
          ...prev,
          rating,
          ratingComment,
          isRated: true,
          ratedAt: new Date()
        } : null);
      }

      setUnratedOrder(null);
      setRating(0);
      setRatingComment('');
    } catch {
      toast.error('Baho yuborishda xato');
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleDismissRating = () => {
    if (unratedOrder) {
      localStorage.setItem(`dismissed_rating_${unratedOrder.id}`, 'true');
      setUnratedOrder(null);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    toast.success('Chiqildi!');
    navigate('/');
  };

  const handleUpdateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const fName = editFirstName.trim();
    const lName = editLastName.trim();
    const pPhone = formatUzPhone(editPhone);
    const cPhone = pPhone.replace(/\D/g, '');
    const pass = editPassword.trim();
    const confirmPass = editConfirmPassword.trim();

    if (!fName) {
      toast.error("Ismingizni kiriting!");
      return;
    }
    if (!lName) {
      toast.error("Familiyangizni kiriting!");
      return;
    }
    if (cPhone.length < 9) {
      toast.error("Telefon raqami noto'g'ri kiritilgan!");
      return;
    }
    if (!pass || pass.length < 6) {
      toast.error("Parol kamida 6 ta belgidan iborat bo'lishi kerak!");
      return;
    }
    if (pass !== confirmPass) {
      toast.error("Parol va parolni tasdiqlash mos kelmadi!");
      return;
    }

    setUpdatingCreds(true);
    try {
      const allUsers = await getUserProfiles();
      const myProfile = currentUserProfile || allUsers.find(u => u.uid === user.uid || u.email === user.email || u.cleanPhone === cPhone);

      if (myProfile && cPhone !== myProfile.cleanPhone) {
        const phoneTaken = await isPhoneRegistered(cPhone, myProfile.uid);
        if (phoneTaken) {
          toast.error("Ushbu tel raqam tizimda mavjud, boshqa raqam kiriting");
          setUpdatingCreds(false);
          return;
        }
      }

      const updateData: Partial<UserProfile> = {
        firstName: fName,
        lastName: lName,
        phone: pPhone,
        cleanPhone: cPhone,
        email: myProfile && cPhone === myProfile.cleanPhone && myProfile.email?.endsWith('@ou.uz')
          ? myProfile.email
          : buildCustomerEmail(cPhone),
        password: pass,
        hasPendingEdits: true,
        updatedAt: new Date().toISOString()
      };

      if (myProfile) {
        if (fName !== myProfile.firstName) {
          updateData.oldFirstName = myProfile.firstName;
        } else if (myProfile.oldFirstName) {
          updateData.oldFirstName = myProfile.oldFirstName;
        }

        if (lName !== myProfile.lastName) {
          updateData.oldLastName = myProfile.lastName;
        } else if (myProfile.oldLastName) {
          updateData.oldLastName = myProfile.oldLastName;
        }

        if (pPhone !== myProfile.phone) {
          updateData.oldPhone = myProfile.phone;
        } else if (myProfile.oldPhone) {
          updateData.oldPhone = myProfile.oldPhone;
        }

        if (pass !== (myProfile.password || '')) {
          updateData.oldPassword = myProfile.password || '';
        } else if (myProfile.oldPassword) {
          updateData.oldPassword = myProfile.oldPassword;
        }

        await updateUserProfile(myProfile.uid, updateData);

        const updatedProfile = { ...myProfile, ...updateData };
        localStorage.setItem('userProfile', JSON.stringify(updatedProfile));
        setCurrentUserProfile(updatedProfile);

        if (pPhone !== myProfile.phone) {
          const storedPhones: string[] = JSON.parse(localStorage.getItem('registeredPhones') || '[]');
          const updatedPhones = storedPhones.filter(p => p !== myProfile.phone && p !== myProfile.cleanPhone);
          updatedPhones.push(pPhone);
          updatedPhones.push(cPhone);
          localStorage.setItem('registeredPhones', JSON.stringify(updatedPhones));
        }
      }

      if (pass && pass !== myProfile?.password) {
        try {
          await updateUserPassword(user, pass);
        } catch (e) {
          console.warn("Auth password update skipped or non-fatal:", e);
        }
      }

      const newFullName = `${fName} ${lName}`.trim();
      if (newFullName) {
        try {
          await updateUserDisplayName(user, newFullName);
        } catch (e) {
          console.warn("Auth displayName update skipped:", e);
        }
      }

      toast.success("Profil ma'lumotlaringiz muvaffaqiyatli saqlandi va tizimda yangilandi! ✅");
      setShowSettingsModal(false);
    } catch (err: any) {
      console.error("Settings update error:", err);
      toast.error("Sozlamalarni saqlashda xatolik yuz berdi");
    } finally {
      setUpdatingCreds(false);
    }
  };

  const profileFullName = currentUserProfile ? `${currentUserProfile.firstName || ''} ${currentUserProfile.lastName || ''}`.trim() : '';
  const displayName = profileFullName || user?.displayName || user?.email?.split('@')[0] || 'Foydalanuvchi';

  if (isBlocked) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: '#f8fafc' }}>
        <div style={{ maxWidth: 440, width: '100%', backgroundColor: '#ffffff', borderRadius: 24, padding: 36, textAlign: 'center', boxShadow: '0 25px 50px rgba(0,0,0,0.1)', border: '2px solid #ef4444' }}>
          <div style={{ width: 72, height: 72, borderRadius: '50%', background: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
            <Lock size={36} />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 900, color: '#991b1b', marginBottom: 12 }}>Ushbu profil vaqtincha bloklangan</h2>
          <p style={{ fontSize: 14, color: '#4b5563', lineHeight: 1.6, marginBottom: 28 }}>
            Sizning hisobingiz administrator tomonidan vaqtincha bloklangan. Mahsulotlarni ko'rish va buyurtma berish taqiqlangan.
          </p>
          <button
            onClick={() => { logoutUser(); navigate('/'); }}
            style={{ padding: '14px 24px', borderRadius: 14, background: '#ef4444', color: '#fff', fontWeight: 800, border: 'none', cursor: 'pointer', width: '100%', fontSize: 15 }}
          >
            Chiqish
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="userpage" style={{ paddingBottom: 'calc(84px + env(safe-area-inset-bottom, 0px))', minHeight: '100dvh', position: 'relative' }}>
      {/* Header */}
      <header style={{
        background: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderBottom: '1px solid var(--border-subtle)',
        position: 'sticky', top: 0, zIndex: 100,
        paddingTop: 'env(safe-area-inset-top, 0px)',
      }}>
        <div className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 70 }}>
          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }} onClick={() => { setSelectedStoreId(null); setShowHistory(false); navigate('/'); }}>
            <div className="navbar-logo-icon" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '38px', height: '38px', borderRadius: '10px', padding: '2px', background: 'rgba(2, 132, 199, 0.08)' }}>
              <UzunshopLogo size={34} />
            </div>
            <span className="navbar-logo-text">OsonUzun</span>
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* User avatar Dropdown */}
            <div style={{ position: 'relative' }}>
              <div 
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px',
                  background: 'var(--bg-card)', borderRadius: 'var(--radius-full)',
                  border: '1px solid var(--border-subtle)', fontSize: 14, color: 'var(--text-secondary)',
                  cursor: 'pointer'
                }}
                onClick={() => setShowProfileMenu(!showProfileMenu)}
              >
                <span style={{
                  width: 28, height: 28, background: 'var(--primary)',
                  borderRadius: '50%', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', color: 'white', fontSize: 12, fontWeight: 700,
                }}>
                  {displayName[0].toUpperCase()}
                </span>
                {displayName}
              </div>

              {showProfileMenu && (
                <>
                  <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 90 }} onClick={() => setShowProfileMenu(false)} />
                  <div style={{
                    position: 'absolute', top: '120%', right: 0, background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: 8,
                    width: 160, zIndex: 100, boxShadow: '0 10px 25px rgba(0,0,0,0.5)'
                  }}>
                    <button 
                      className="btn btn-ghost btn-sm" 
                      style={{ width: '100%', justifyContent: 'flex-start', marginBottom: 4 }} 
                      onClick={() => { setShowProfileMenu(false); setShowSettingsModal(true); }}
                    >
                      <Settings size={14}/> Sozlamalar
                    </button>
                    <button 
                      className="btn btn-ghost btn-sm" 
                      style={{ width: '100%', justifyContent: 'flex-start', color: '#ef4444' }} 
                      onClick={handleLogout}
                    >
                      <LogOut size={14}/> Chiqish
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Top Banner Slider (Only on main landing page, NOT when store is selected or on orders page) */}
      {!selectedStoreId && !showHistory && <BannerSlider />}

      {/* MAIN LANDING PAGE: Restoranlar va Do'konlar Section */}
      {!selectedStoreId && !showHistory && (
        <StoresSection
          dbStores={stores}
          selectedStoreId={selectedStoreId}
          onSelectStore={(id) => {
            setSelectedStoreId(id);
            setSearchQuery('');
            setActiveCategory('hammasi');
            setSortBy('default');
          }}
        />
      )}

      {/* STORE VIEW: Selected Store Banner, Category Filters, Search Bar & Sort Button */}
      {selectedStoreId && !showHistory && (
        <div className="container" style={{ marginTop: 20, marginBottom: 24 }}>
          {/* Store Info Header Card - 5-Second Store Panorama Banner */}
          {(() => {
            const currentStore = stores.find(s => s.id === selectedStoreId) || defaultStoresList.find(s => s.id === selectedStoreId) || {
              id: selectedStoreId,
              name: "Do'kon mahsulotlari",
              address: "Do'kon mahsulotlari menyusi",
              type: "shop" as const,
              location: { lat: 41.2995, lng: 69.2401 }
            };
            return (
              <SelectedStoreHeader
                store={currentStore}
                onBack={() => {
                  setSelectedStoreId(null);
                  setSearchQuery('');
                }}
              />
            );
          })()}

          {/* Categories Selector */}
          <div style={{ display: 'flex', gap: 10, overflowX: 'auto', padding: '16px 0 12px 0', scrollbarWidth: 'none' }}>
            <button
              key="hammasi"
              onClick={() => setActiveCategory('hammasi')}
              style={{
                background: activeCategory === 'hammasi' ? 'var(--primary)' : 'var(--bg-card)',
                color: activeCategory === 'hammasi' ? '#ffffff' : 'var(--text-primary)',
                border: activeCategory === 'hammasi' ? 'none' : '1px solid var(--border-subtle)',
                borderRadius: 20,
                padding: '8px 20px',
                fontSize: 13,
                fontWeight: activeCategory === 'hammasi' ? 800 : 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                boxShadow: activeCategory === 'hammasi' ? '0 4px 12px rgba(14, 165, 233, 0.3)' : 'none'
              }}
            >
              HAMMASI
            </button>
            {currentStoreCategories.map(cat => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                style={{
                  background: activeCategory === cat.id ? 'var(--primary)' : 'var(--bg-card)',
                  color: activeCategory === cat.id ? '#ffffff' : 'var(--text-primary)',
                  border: activeCategory === cat.id ? 'none' : '1px solid var(--border-subtle)',
                  borderRadius: 20,
                  padding: '8px 20px',
                  fontSize: 13,
                  fontWeight: activeCategory === cat.id ? 800 : 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  boxShadow: activeCategory === cat.id ? '0 4px 12px rgba(14, 165, 233, 0.3)' : 'none'
                }}
              >
                {cat.name.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Store Product Search Bar & Sort Button */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            marginTop: 4,
            flexWrap: 'wrap'
          }}>
            {/* Search Input for Products in Store */}
            <div style={{
              flex: 1,
              minWidth: 260,
              position: 'relative',
              background: 'var(--bg-card)',
              borderRadius: 14,
              border: '2px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              padding: '0 14px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
            }}>
              <Search size={18} color="var(--primary)" style={{ marginRight: 8, flexShrink: 0 }} />
              <input
                type="text"
                placeholder="Mahsulot nomi yoki 5 xonali ID bo'yicha qidirish..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  height: 46,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  fontSize: 14,
                  fontWeight: 600,
                  color: 'var(--text-primary)'
                }}
                id="store-product-search-input"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: 4, fontSize: 14 }}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Sort Dropdown Button (Prominently visible when searchQuery is empty, or togglable) */}
            {!searchQuery.trim() && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-card)', padding: '4px 12px', borderRadius: 14, border: '1px solid var(--border-subtle)' }}>
                <ArrowUpDown size={16} color="var(--primary)" />
                <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>Saralash:</span>
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as any)}
                  style={{
                    height: 38,
                    padding: '0 8px',
                    borderRadius: 10,
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                    fontWeight: 700,
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="default">Standart</option>
                  <option value="price_asc">Arzonrog'i birinchi ⬆</option>
                  <option value="price_desc">Qimmatrog'i birinchi ⬇</option>
                  <option value="name">Nomi bo'yicha (A-Z)</option>
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Categories / History Tab */}
      {showHistory && (
        <div style={{ padding: '16px 0 8px 0' }}>
          <div className="container">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                Mening buyurtmalarim
              </h2>
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                <button
                  className={`btn btn-sm ${orderFilterTab === 'all' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setOrderFilterTab('all')}
                  style={{
                    borderRadius: 20,
                    padding: '6px 16px',
                    fontSize: 13,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}
                >
                  BARCHASI ({allOrders.length})
                </button>
                <button
                  className={`btn btn-sm ${orderFilterTab === 'active' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setOrderFilterTab('active')}
                  style={{
                    borderRadius: 20,
                    padding: '6px 16px',
                    fontSize: 13,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}
                >
                  FAOL ({allOrders.filter(o => o.status !== 'delivered' && o.status !== 'cancelled').length})
                </button>
                <button
                  className={`btn btn-sm ${orderFilterTab === 'closed' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setOrderFilterTab('closed')}
                  style={{
                    borderRadius: 20,
                    padding: '6px 16px',
                    fontSize: 13,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}
                >
                  YOPILGAN ({allOrders.filter(o => o.status === 'delivered' || o.status === 'cancelled').length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Products Section (ONLY rendered when store is selected or when viewing history) */}
      {(selectedStoreId || showHistory) && (
        <div className="products-section">
          <div className="container">
            {showHistory ? (
              <div>
                {(() => {
                  const filteredOrders = allOrders.filter(o => {
                    const isClosed = o.status === 'delivered' || o.status === 'cancelled';
                    if (orderFilterTab === 'active') return !isClosed;
                    if (orderFilterTab === 'closed') return isClosed;
                    return true;
                  }).sort((a, b) => {
                    const timeA = resolveOrderCreatedAt(a, a.id)?.getTime() ?? 0;
                    const timeB = resolveOrderCreatedAt(b, b.id)?.getTime() ?? 0;
                    return timeB - timeA;
                  });

                  if (filteredOrders.length === 0) {
                    return (
                      <div style={{
                        padding: '40px 20px',
                        textAlign: 'center',
                        background: 'var(--bg-card)',
                        borderRadius: 16,
                        border: '1px solid var(--border-subtle)',
                        margin: '12px 0',
                        boxShadow: '0 4px 15px rgba(0,0,0,0.03)'
                      }}>
                        <div style={{ fontSize: 42, marginBottom: 10 }}>📦</div>
                        <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>
                          {orderFilterTab === 'active'
                            ? "Faol buyurtmalar mavjud emas"
                            : orderFilterTab === 'closed'
                            ? "Yopilgan buyurtmalar mavjud emas"
                            : "Buyurtmalar mavjud emas"}
                        </h3>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                          {orderFilterTab === 'active'
                            ? "Hozirda tayyorlanayotgan yoki yetkazilayotgan faol buyurtmalaringiz yo'q."
                            : orderFilterTab === 'closed'
                            ? "Yetkazib berilgan yoki bekor qilingan yopilgan buyurtmalaringiz shu yerda saqlanadi."
                            : "Sizda hali hech qanday buyurtma mavjud emas."}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {filteredOrders.map(o => {
                      const category = getOrderStatusCategory(o);
                      const isCard = o.paymentMethod === 'card';
                      const isClosed = o.status === 'delivered' || o.status === 'cancelled';
                      const itemCount = o.items?.length || 0;

                      return (
                        <div
                          key={o.id}
                          onClick={() => setSelectedOrderDetails(o)}
                          style={{
                            background: isClosed ? 'var(--bg-secondary)' : 'var(--bg-card)',
                            border: `1px solid ${isClosed ? 'var(--border-subtle)' : 'rgba(14, 165, 233, 0.3)'}`,
                            borderRadius: 14,
                            padding: '14px 16px',
                            boxShadow: isClosed ? 'none' : '0 2px 8px rgba(0,0,0,0.04)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 10,
                            cursor: 'pointer',
                            opacity: isClosed ? 0.8 : 1,
                            transition: 'all 0.15s ease'
                          }}
                        >
                          {/* 1-qator: Buyurtma ID va {NAQD}/{KARTA} va status label */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 600 }}>ID:</span>
                              <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'monospace', letterSpacing: '0.5px' }}>
                                {formatOrderId(o)}
                              </span>
                              {isClosed && (
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', background: 'rgba(100, 116, 139, 0.12)', padding: '2px 6px', borderRadius: 6, marginLeft: 2 }}>
                                  {o.status === 'delivered' ? 'Yopilgan' : 'Bekor qilingan'}
                                </span>
                              )}
                            </div>
                            <span style={{
                              fontSize: 12,
                              fontWeight: 800,
                              padding: '3px 10px',
                              borderRadius: 20,
                              background: isCard ? 'rgba(139, 92, 246, 0.12)' : 'rgba(34, 197, 94, 0.12)',
                              color: isCard ? '#8b5cf6' : '#16a34a',
                              border: `1px solid ${isCard ? 'rgba(139, 92, 246, 0.3)' : 'rgba(34, 197, 94, 0.3)'}`
                            }}>
                              {isCard ? '{KARTA}' : '{NAQD}'}
                            </span>
                          </div>

                          {/* 2-qator: Taomlar soni va do'kon nomi */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                            <span>📦 {itemCount} ta mahsulot {o.storeName ? `(${o.storeName})` : ''}</span>
                            {o.createdAt && (
                              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                {new Date(o.createdAt).toLocaleDateString('uz-UZ')} {new Date(o.createdAt).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>

                          {/* 3-qator: Toifa va Jami to'lov + Tafsilotlar tugmasi */}
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            borderTop: '1px dashed var(--border-subtle)',
                            paddingTop: 10
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span style={{
                                fontSize: 12.5,
                                fontWeight: 700,
                                color: category.color,
                                background: category.bg,
                                padding: '4px 10px',
                                borderRadius: 8
                              }}>
                                {category.label}
                              </span>
                              {o.status === 'delivered' && (
                                (o.isRated || (typeof o.rating === 'number' && o.rating > 0)) ? (
                                  <span style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    color: '#b45309',
                                    background: 'rgba(245, 158, 11, 0.12)',
                                    padding: '3px 8px',
                                    borderRadius: 6,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 3
                                  }}>
                                    ⭐ {o.rating}/5
                                  </span>
                                ) : (
                                  <span style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    color: '#d97706',
                                    background: 'rgba(245, 158, 11, 0.1)',
                                    border: '1px dashed rgba(245, 158, 11, 0.3)',
                                    padding: '3px 8px',
                                    borderRadius: 6,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 3
                                  }}>
                                    ⭐ Baholash
                                  </span>
                                )
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--primary)' }}>
                                {o.totalPrice.toLocaleString('ru-RU')} so'm
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
              </div>
            ) : (
              loading ? (
                <div className="loading-overlay"><div className="loading-spinner"/></div>
              ) : filteredProducts.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-icon">🍽️</div>
                  <div className="empty-state-title">{searchQuery ? 'Natija topilmadi' : 'Ushbu do\'konda mahsulotlar topilmadi'}</div>
                  <div className="empty-state-text">
                    {searchQuery ? `"${searchQuery}" bo'yicha hech narsa topilmadi` : 'Admin ushbu do\'kon uchun hali mahsulot biriktirmagan'}
                  </div>
                </div>
              ) : (
                <div className="products-grid">
                  {filteredProducts.map((product, i) => (
                    <ProductCard key={product.id} product={product} index={i} storeId={selectedStoreId || undefined}/>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* FIXED BOTTOM NAVIGATION BAR (1. Asosiy | 2. Buyurtmalar | 3. Savat | 4. Chat) */}
      <div style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        margin: '0 auto',
        width: '100%',
        maxWidth: 480,
        background: 'rgba(255, 255, 255, 0.96)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderTop: '1px solid var(--border-subtle)',
        boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.08)',
        zIndex: 1100,
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr 1fr',
        padding: '6px 6px calc(8px + env(safe-area-inset-bottom, 0px)) 6px',
        gap: 4,
        boxSizing: 'border-box'
      }}>
        {/* 1. Asosiy */}
        <button
          onClick={() => {
            setShowHistory(false);
            setShowChat(false);
            setSelectedStoreId(null);
            setSelectedProduct(null);
            setSelectedOrderDetails(null);
            navigate('/userpage');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            background: !showHistory && !showChat ? 'rgba(14, 165, 233, 0.12)' : 'transparent',
            border: 'none',
            borderRadius: 12,
            padding: '6px 2px',
            color: !showHistory && !showChat ? 'var(--primary)' : 'var(--text-secondary)',
            cursor: 'pointer',
            fontWeight: !showHistory && !showChat ? 800 : 600,
            fontSize: 11,
            transition: 'all 0.15s ease'
          }}
        >
          <Home size={20} color={!showHistory && !showChat ? 'var(--primary)' : 'var(--text-secondary)'} />
          <span>Asosiy</span>
        </button>

        {/* 2. Buyurtmalar */}
        <button
          onClick={() => {
            setShowHistory(true);
            setShowChat(false);
            setSelectedProduct(null);
            setSelectedOrderDetails(null);
            navigate('/userpage?tab=orders');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            background: showHistory && !showChat ? 'rgba(14, 165, 233, 0.12)' : 'transparent',
            border: 'none',
            borderRadius: 12,
            padding: '6px 2px',
            color: showHistory && !showChat ? 'var(--primary)' : 'var(--text-secondary)',
            cursor: 'pointer',
            position: 'relative',
            fontWeight: showHistory && !showChat ? 800 : 600,
            fontSize: 11,
            transition: 'all 0.15s ease'
          }}
        >
          <ShoppingBag size={20} color={showHistory && !showChat ? 'var(--primary)' : 'var(--text-secondary)'} />
          <span>Buyurtmalar</span>
          {activeOrders.length > 0 && (
            <span style={{
              position: 'absolute',
              top: 2,
              right: '12%',
              background: 'var(--primary)',
              color: '#ffffff',
              fontSize: 10,
              fontWeight: 800,
              borderRadius: '50%',
              width: 17,
              height: 17,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 5px rgba(14, 165, 233, 0.4)'
            }}>
              {activeOrders.length}
            </span>
          )}
        </button>

        {/* 3. Savat */}
        <button
          onClick={() => navigate('/cart')}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            background: 'transparent',
            border: 'none',
            borderRadius: 12,
            padding: '6px 2px',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            position: 'relative',
            fontWeight: 600,
            fontSize: 11,
            transition: 'all 0.15s ease'
          }}
        >
          <ShoppingCart size={20} color="var(--text-secondary)" />
          <span>Savat</span>
          {totalItems > 0 && (
            <span style={{
              position: 'absolute',
              top: 2,
              right: '12%',
              background: '#ef4444',
              color: '#ffffff',
              fontSize: 10,
              fontWeight: 800,
              borderRadius: '50%',
              width: 17,
              height: 17,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 5px rgba(239, 68, 68, 0.4)'
            }}>
              {totalItems}
            </span>
          )}
        </button>

        {/* 4. Chat */}
        <button
          onClick={() => setShowChat(!showChat)}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            background: showChat ? 'rgba(14, 165, 233, 0.12)' : 'transparent',
            border: 'none',
            borderRadius: 12,
            padding: '6px 2px',
            color: showChat ? 'var(--primary)' : 'var(--text-secondary)',
            cursor: 'pointer',
            position: 'relative',
            fontWeight: showChat ? 800 : 600,
            fontSize: 11,
            transition: 'all 0.15s ease'
          }}
        >
          <MessageSquare size={20} color={showChat ? 'var(--primary)' : 'var(--text-secondary)'} />
          <span>Chat</span>
          {unreadCount > 0 && (
            <span style={{
              position: 'absolute',
              top: 2,
              right: '12%',
              background: '#ef4444',
              color: '#ffffff',
              fontSize: 10,
              fontWeight: 800,
              borderRadius: '50%',
              width: 17,
              height: 17,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 5px rgba(239, 68, 68, 0.4)'
            }}>
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      <SupportChatModal
        isOpen={showChat}
        onClose={() => setShowChat(false)}
        chatId={chatId}
        userId={user!.uid}
        userName={displayName}
        messages={messages}
      />

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="modal-overlay" style={{ zIndex: 9999 }}>
          <div className="modal" style={{ maxWidth: 480, width: '100%', padding: 24, borderRadius: 20 }}>
            <button className="modal-close" onClick={() => setShowSettingsModal(false)}>✕</button>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, borderBottom: '1px solid var(--border-subtle)', paddingBottom: 16 }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(14,165,233,0.12)', color: '#0ea5e9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Settings size={22} />
              </div>
              <div>
                <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>⚙️ Profil Sozlamalari</h2>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Ro'yxatdan o'tgan barcha ma'lumotlaringizni tahrirlash</span>
              </div>
            </div>

            <form onSubmit={handleUpdateSettings} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              
              {/* Telefon raqami */}
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Phone size={14} color="#0284c7" /> Telefon Raqami
                </label>
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="+998 90 123 45 67" 
                  value={editPhone} 
                  onChange={e => setEditPhone(formatUzPhone(e.target.value))} 
                  required
                />
              </div>

              {/* Ism va Familiya */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <UserIcon size={14} color="#0284c7" /> Ismingiz
                  </label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="Ism" 
                    value={editFirstName} 
                    onChange={e => setEditFirstName(e.target.value.replace(/[^a-zA-Zʻʼ’\u0400-\u04FF\s-]/g, ''))} 
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <UserIcon size={14} color="#0284c7" /> Familiyangiz
                  </label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="Familiya" 
                    value={editLastName} 
                    onChange={e => setEditLastName(e.target.value.replace(/[^a-zA-Zʻʼ’\u0400-\u04FF\s-]/g, ''))} 
                    required
                  />
                </div>
              </div>

              {/* Parol va Qayta Parol */}
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Lock size={14} color="#0284c7" /> Parol
                </label>
                <div style={{ position: 'relative' }}>
                  <input 
                    type={showPassword ? "text" : "password"} 
                    className="form-input" 
                    placeholder="Yangi Parol (kamida 6 belgi)" 
                    value={editPassword} 
                    onChange={e => setEditPassword(e.target.value)} 
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Lock size={14} color="#0284c7" /> Parolni Tasdiqlang
                </label>
                <input 
                  type="password" 
                  className="form-input" 
                  placeholder="Parolni qayta kiriting" 
                  value={editConfirmPassword} 
                  onChange={e => setEditConfirmPassword(e.target.value)} 
                  required
                />
              </div>

              <div style={{ padding: 12, background: 'rgba(2, 132, 199, 0.08)', border: '1px solid rgba(2, 132, 199, 0.2)', borderRadius: 12, fontSize: 12, color: '#0369a1', display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Ma'lumotlaringiz tizimda yangilanadi! O'zgartirgan qismlarni eslab qoling!
                </span>
              </div>

              <button 
                type="submit" 
                className={`btn btn-primary ${updatingCreds ? 'btn-loading' : ''}`} 
                style={{ width: '100%', marginTop: 6, background: '#0284c7', borderColor: '#0284c7', color: '#ffffff', fontWeight: 800, padding: 12, borderRadius: 12, fontSize: 15 }} 
                disabled={updatingCreds}
              >
                {updatingCreds ? <span className="spinner" /> : <CheckCircle size={18} />}
                {updatingCreds ? 'Saqlanmoqda...' : 'O\'zgarishlarni saqlash'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ReCa Modal */}
      {selectedProduct && (
        <div className="modal-overlay" style={{ zIndex: 9999 }}>
          <div className="modal" style={{ maxWidth: 600, width: '90%', padding: 0, overflow: 'hidden' }}>
            <button className="modal-close" style={{ background: 'rgba(0,0,0,0.5)', color: 'white', border: 'none', zIndex: 10 }} onClick={() => setSelectedProduct(null)}>✕</button>
            
            {/* Find product store */}
            {(() => {
              const store = stores.find(s => s.id === selectedProduct.storeId);
              return (
                <div>
                  {store?.images && store.images.length > 0 ? (
                    <div style={{ height: 250, width: '100%', background: '#eee', position: 'relative' }}>
                      <img src={store.images[0]} alt={store.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <div style={{ position: 'absolute', bottom: 10, right: 10, background: 'rgba(0,0,0,0.6)', color: 'white', padding: '4px 10px', borderRadius: 20, fontSize: 12 }}>
                        {store.type === 'restaurant' ? '🍽️ Restoran' : store.type === 'cafe' ? '☕ Kafe' : '🏪 Do\'kon'}
                      </div>
                    </div>
                  ) : (
                    <div style={{ height: 100, width: '100%', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: 24, fontWeight: 700 }}>
                      {store ? store.name : 'OsonUzun'}
                    </div>
                  )}
                  
                  <div style={{ padding: 24 }}>
                    <h2 style={{ fontSize: 24, fontWeight: 800, marginBottom: 8, color: 'var(--text-primary)' }}>
                      {selectedProduct.name}
                    </h2>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
                      {selectedProduct.description}
                    </p>
                    
                    {store && (
                      <div style={{ background: 'var(--bg-elevated)', padding: 16, borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-subtle)' }}>
                        <h4 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 20 }}>{store.type === 'restaurant' ? '🍽️' : store.type === 'cafe' ? '☕' : '🏪'}</span>
                          {store.name}
                        </h4>

                        <ProductCard
                          key={selectedProduct.id}
                          product={selectedProduct}
                          index={0}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Rating Modal */}
      {unratedOrder && (
        <div className="modal-overlay" style={{ zIndex: 10000 }}>
          <div className="modal" style={{ width: 420 }}>
            <h2 className="modal-title">🎉 Buyurtma Baholash</h2>
            
            {/* Order Details */}
            <div style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: 16,
              marginBottom: 20,
            }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                📅 {(() => {
                  if (!unratedOrder.createdAt) return '';
                  const d = (unratedOrder.createdAt as any).toDate ? (unratedOrder.createdAt as any).toDate() : new Date(unratedOrder.createdAt);
                  return isNaN(d.getTime()) ? '' : `${d.toLocaleDateString('uz-UZ')} ${d.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}`;
                })()}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                <strong>Buyurtma raqami:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-primary)' }}>#{formatOrderId(unratedOrder)}</span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-primary)', marginBottom: 8 }}>
                <strong>Mahsulotlar:</strong>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginLeft: 16, marginBottom: 12 }}>
                {unratedOrder.items?.map(i => (
                  <div key={i.productId}>• {i.name} × {i.quantity}</div>
                ))}
              </div>
              <div style={{
                borderTop: '1px solid var(--border-subtle)',
                paddingTop: 10,
                fontSize: 14,
                fontWeight: 700,
                color: 'var(--primary)',
              }}>
                Jami: {unratedOrder.totalPrice.toLocaleString('ru-RU')} so'm
              </div>
            </div>

            <p style={{ color: 'var(--text-secondary)', marginBottom: 20, fontSize: 14, textAlign: 'center', lineHeight: 1.5 }}>
              Sizga xizmat ko'rsatganimizdan mamnnunmiz. Iltimos Xizmatimizni baholang!
            </p>
            
            <form onSubmit={handleSubmitRating}>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 24 }}>
                {[1, 2, 3, 4, 5].map(star => (
                  <Star
                    key={star}
                    size={36}
                    fill={star <= rating ? '#f59e0b' : 'none'}
                    color={star <= rating ? '#f59e0b' : 'var(--text-muted)'}
                    style={{ cursor: 'pointer', transition: 'all 0.2s' }}
                    onClick={() => setRating(star)}
                  />
                ))}
              </div>
              <div className="form-group" style={{ textAlign: 'left' }}>
                <label className="form-label">IZOH QOLDIRING (IXTIYORIY)</label>
                <textarea
                  className="form-textarea"
                  rows={3}
                  placeholder="Bahoyingiz izohlang"
                  value={ratingComment}
                  onChange={e => setRatingComment(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className={`btn btn-primary ${submittingRating ? 'btn-loading' : ''}`}
                style={{ width: '100%', marginBottom: 10 }}
                disabled={submittingRating || rating === 0}
              >
                {submittingRating ? <span className="spinner" /> : 'Bahoni yuborish'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ width: '100%' }}
                onClick={handleDismissRating}
              >
                Keyinroq
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Selected Order Details Modal */}
      {selectedOrderDetails && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedOrderDetails(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: 16
          }}
        >
          <div
            className="modal-content"
            onClick={e => e.stopPropagation()}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 20,
              width: '100%',
              maxWidth: 480,
              maxHeight: '85vh',
              overflowY: 'auto',
              padding: '22px',
              boxShadow: '0 10px 30px rgba(0,0,0,0.25)'
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ fontSize: 17, fontWeight: 800, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShoppingBag size={20} color="var(--primary)" />
                <span>Buyurtma #{formatOrderId(selectedOrderDetails)}</span>
              </h3>
              <button
                onClick={() => setSelectedOrderDetails(null)}
                style={{
                  background: 'var(--bg-secondary)',
                  border: 'none',
                  borderRadius: '50%',
                  width: 32,
                  height: 32,
                  fontSize: 16,
                  cursor: 'pointer',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                ✕
              </button>
            </div>

            {/* Status & Timing Box */}
            {(() => {
              const category = getOrderStatusCategory(selectedOrderDetails);
              const isCard = selectedOrderDetails.paymentMethod === 'card';
              return (
                <div style={{
                  background: 'var(--bg-secondary)',
                  padding: '12px 14px',
                  borderRadius: 14,
                  marginBottom: 16,
                  border: '1px solid var(--border-subtle)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{
                      fontSize: 13,
                      fontWeight: 800,
                      color: category.color,
                      background: category.bg,
                      padding: '4px 10px',
                      borderRadius: 8
                    }}>
                      {category.label}
                    </span>
                    <span style={{
                      fontSize: 12,
                      fontWeight: 800,
                      padding: '3px 10px',
                      borderRadius: 20,
                      background: isCard ? 'rgba(139, 92, 246, 0.12)' : 'rgba(34, 197, 94, 0.12)',
                      color: isCard ? '#8b5cf6' : '#16a34a'
                    }}>
                      {isCard ? '{KARTA}' : '{NAQD}'}
                    </span>
                  </div>
                  {selectedOrderDetails.createdAt && (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                      <Clock size={14} color="var(--text-muted)" />
                      <span>Vaqt: {new Date(selectedOrderDetails.createdAt).toLocaleString('uz-UZ')}</span>
                    </div>
                  )}
                  {selectedOrderDetails.storeName && (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                      <StoreIcon size={14} color="var(--text-muted)" />
                      <span>Do'kon: <strong>{selectedOrderDetails.storeName}</strong></span>
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Bike size={14} color="var(--text-muted)" />
                    <span>Kuryer: <strong style={{ color: selectedOrderDetails.courierName ? '#22c55e' : '#f59e0b' }}>{selectedOrderDetails.courierName || 'qidirilmoqda'}</strong> {selectedOrderDetails.courierPhone ? `(${selectedOrderDetails.courierPhone})` : ''}</span>
                  </div>
                </div>
              );
            })()}

            {/* Products / Items list */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10, color: 'var(--text-primary)' }}>
                🛒 Buyurtma mahsulotlari ({selectedOrderDetails.items?.length || 0} ta)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {selectedOrderDetails.items?.map((item, idx) => {
                  const rawCode = (item as any).productCode;
                  let displayId = '00000';
                  if (rawCode && String(rawCode).trim().length === 5) {
                    displayId = String(rawCode).trim();
                  } else {
                    const idStr = String(rawCode || item.productId || item.id || idx).trim();
                    if (/^\d+$/.test(idStr)) {
                      displayId = String(parseInt(idStr, 10) % 100000).padStart(5, '0');
                    } else {
                      let hash = 0;
                      for (let i = 0; i < idStr.length; i++) {
                        hash = (hash * 31 + idStr.charCodeAt(i)) % 100000;
                      }
                      displayId = String(Math.abs(hash)).padStart(5, '0');
                    }
                  }

                  const itemPrice = item.price || 0;
                  const itemQty = item.quantity || 1;
                  const itemTotal = itemPrice * itemQty;

                  return (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 12
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8 }}
                          />
                        ) : (
                          <div style={{ width: 44, height: 44, borderRadius: 8, background: 'var(--bg-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>
                            🍽️
                          </div>
                        )}
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                            {item.name}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                            ID {displayId}
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {itemPrice.toLocaleString('ru-RU')} so'm × {itemQty} ta
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--primary)', marginTop: 2 }}>
                          {itemTotal.toLocaleString('ru-RU')} so'm
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Customer & Delivery Details */}
            <div style={{
              background: 'var(--bg-secondary)',
              padding: '12px 14px',
              borderRadius: 14,
              marginBottom: 16,
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              fontSize: 12.5,
              color: 'var(--text-primary)'
            }}>
              <div><strong>Qabul qiluvchi:</strong> {selectedOrderDetails.userName}</div>
              <div><strong>Asosiy Tel:</strong> {selectedOrderDetails.userPhone}</div>
              {selectedOrderDetails.userPhone2 && selectedOrderDetails.userPhone2 !== '+998 ' && (
                <div><strong>Qo'shimcha Tel:</strong> {selectedOrderDetails.userPhone2}</div>
              )}
              <div><strong>Qabul qilish manzili:</strong> {selectedOrderDetails.userLocation?.address || selectedOrderDetails.address || 'Kiritilmagan'}</div>
              {selectedOrderDetails.comment && <div><strong>Izoh:</strong> {selectedOrderDetails.comment}</div>}
            </div>

            {/* Receipt image */}
            {selectedOrderDetails.receiptUrl && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, color: 'var(--text-primary)' }}>To'lov cheki:</div>
                <a href={selectedOrderDetails.receiptUrl} target="_blank" rel="noreferrer">
                  <img
                    src={selectedOrderDetails.receiptUrl}
                    alt="Chek"
                    style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border-subtle)' }}
                  />
                </a>
              </div>
            )}

            {/* Rating & Review Display or "Izoh qoldirish" Button */}
            {(() => {
              const hasRating = selectedOrderDetails.isRated || (typeof selectedOrderDetails.rating === 'number' && selectedOrderDetails.rating > 0);
              
              if (hasRating) {
                const currentRating = selectedOrderDetails.rating || 5;
                return (
                  <div style={{
                    background: 'rgba(245, 158, 11, 0.08)',
                    border: '1px solid rgba(245, 158, 11, 0.25)',
                    borderRadius: 14,
                    padding: '14px 16px',
                    marginBottom: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 800, color: '#b45309', display: 'flex', alignItems: 'center', gap: 6 }}>
                        ⭐ Sizning bahoyingiz:
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <div style={{ display: 'flex', gap: 2 }}>
                          {[1, 2, 3, 4, 5].map(star => (
                            <Star
                              key={star}
                              size={16}
                              fill={star <= currentRating ? '#f59e0b' : 'none'}
                              color={star <= currentRating ? '#f59e0b' : '#cbd5e1'}
                            />
                          ))}
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 800, color: '#b45309', marginLeft: 4 }}>
                          {currentRating}/5
                        </span>
                      </div>
                    </div>
                    
                    {selectedOrderDetails.ratingComment ? (
                      <div style={{
                        background: 'var(--bg-card)',
                        padding: '10px 12px',
                        borderRadius: 10,
                        fontSize: 13,
                        color: 'var(--text-primary)',
                        lineHeight: 1.45,
                        border: '1px solid var(--border-subtle)',
                      }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          Sizning izohingiz:
                        </div>
                        <span style={{ fontStyle: 'italic' }}>"{selectedOrderDetails.ratingComment}"</span>
                      </div>
                    ) : (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        Izoh qoldirilmagan
                      </div>
                    )}
                  </div>
                );
              }

              // If order is delivered, but not yet rated (e.g. user clicked "Keyinroq")
              if (selectedOrderDetails.status === 'delivered') {
                return (
                  <div style={{
                    background: 'rgba(245, 158, 11, 0.08)',
                    border: '1.5px dashed rgba(245, 158, 11, 0.4)',
                    borderRadius: 14,
                    padding: '14px 16px',
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#b45309', display: 'flex', alignItems: 'center', gap: 6 }}>
                        ⭐ Buyurtma baholanmagan
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.35 }}>
                        Xizmatimizni baholang va izoh qoldiring
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const targetOrder = selectedOrderDetails;
                        setSelectedOrderDetails(null);
                        setRating(0);
                        setRatingComment('');
                        setUnratedOrder(targetOrder);
                      }}
                      style={{
                        background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                        color: '#ffffff',
                        border: 'none',
                        padding: '9px 14px',
                        borderRadius: 10,
                        fontSize: 13,
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        boxShadow: '0 2px 8px rgba(245, 158, 11, 0.3)',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      <Star size={15} fill="#ffffff" /> Izoh qoldirish
                    </button>
                  </div>
                );
              }

              return null;
            })()}

            {/* Total Price */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingTop: 12,
              borderTop: '1px dashed var(--border-subtle)',
              marginBottom: 18
            }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-secondary)' }}>Jami summa:</span>
              <span style={{ fontSize: 18, fontWeight: 900, color: 'var(--primary)' }}>
                {selectedOrderDetails.totalPrice.toLocaleString('ru-RU')} so'm
              </span>
            </div>

            <button
              className="btn btn-primary btn-block"
              onClick={() => setSelectedOrderDetails(null)}
              style={{ borderRadius: 12, padding: '12px 0', fontSize: 14, fontWeight: 700 }}
            >
              Yopish
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserPage;
