import React, { useState, useEffect } from 'react';
import { MapPin, Clock, Star, ArrowLeft, Search, Filter, Utensils, ShoppingBag, Coffee, Sparkles } from 'lucide-react';
import Navbar from '../components/Navbar';
import ProductCard from '../components/ProductCard';
import BannerSlider from '../components/BannerSlider';
import StoresSection, { defaultStoresList, formatHoursString } from '../components/StoresSection';
import { SelectedStoreHeader } from '../components/SelectedStoreHeader';
import { getProductsByStore, getStores, getCategories, subscribeStores, isInitialAdmin } from '../firebase/firestore';
import { Product, ProductType, Store, Category } from '../types';
import toast from 'react-hot-toast';
import { useAuth } from '../App';
import { useNavigate } from 'react-router-dom';

const HomePage: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('hammasi');
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc' | 'name'>('default');
  const [loading, setLoading] = useState(true);

  // Store and Product Details
  const [stores, setStores] = useState<Store[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Panorama index for current selected store header
  const [bannerImgIndex, setBannerImgIndex] = useState(0);

  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const storeSession = localStorage.getItem('storeSession');
    const courierSession = localStorage.getItem('courierSession');
    if (storeSession) {
      navigate('/storepage');
    } else if (courierSession) {
      navigate('/courierpage');
    } else if (user) {
      if (isInitialAdmin(user.email) || localStorage.getItem('subAdminSession')) {
        navigate('/adminpage');
      } else {
        navigate('/userpage' + (window.location.search || ''));
      }
    } else {
      const unsubStores = subscribeStores(data => {
        setStores(data);
        setLoading(false);
      });
      loadCategories();
      return () => {
        unsubStores();
      };
    }
  }, [user, navigate]);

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

  // Combine Firestore stores + default stores
  const allStores = [...stores];
  defaultStoresList.forEach(ds => {
    if (!allStores.some(s => s.id === ds.id || s.name.toLowerCase() === ds.name.toLowerCase())) {
      allStores.push(ds);
    }
  });

  const activeStore = allStores.find(s => s.id === selectedStoreId);

  // Auto-rotating panorama banner for selected store header (3s)
  useEffect(() => {
    if (!activeStore || !activeStore.images || activeStore.images.length <= 1) return;
    const interval = setInterval(() => {
      setBannerImgIndex(prev => (prev + 1) % activeStore.images!.length);
    }, 3000);
    return () => clearInterval(interval);
  }, [activeStore]);

  // Scroll to top whenever selected store changes
  useEffect(() => {
    if (selectedStoreId && activeStore?.isForceClosed) {
      setSelectedStoreId(null);
      return;
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [selectedStoreId, activeStore]);

  // Filter products for selected store
  useEffect(() => {
    if (!selectedStoreId) {
      setFilteredProducts([]);
      return;
    }

    let result = products.filter(p => p.storeId === selectedStoreId);

    // If store has no specific products in database, generate or show store items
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
      const q = searchQuery.toLowerCase();
      result = result.filter(p =>
        p.name?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q)
      );
    }

    // Sort
    if (sortBy === 'price-asc') {
      result.sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sortBy === 'price-desc') {
      result.sort((a, b) => Number(b.price) - Number(a.price));
    } else if (sortBy === 'name') {
      result.sort((a, b) => a.name.localeCompare(b.name));
    }

    setFilteredProducts(result);
  }, [products, selectedStoreId, activeCategory, searchQuery, sortBy]);

  const loadStores = async () => {
    try { setStores(await getStores()); }
    catch { console.error('Store load error'); }
  };

  return (
    <div style={{ minHeight: '100dvh', background: '#ffffff', color: '#0f172a' }}>
      <Navbar
        onLogoClick={() => setSelectedStoreId(null)}
        showBackToHome={!!selectedStoreId}
        onBackToHome={() => setSelectedStoreId(null)}
      />

      {/* CASE 1: HOME PAGE - ALL STORES LIST (NO LOGIN) */}
      {!selectedStoreId ? (
        <div>
          {/* Promotional Ads Banner */}
          <BannerSlider />

          {/* All Stores with 3-Second Panorama Cards */}
          <StoresSection
            dbStores={stores}
            selectedStoreId={null}
            onSelectStore={(storeId) => {
              setSelectedStoreId(storeId);
              setActiveCategory('hammasi');
              setSearchQuery('');
              setBannerImgIndex(0);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>
      ) : (
        /* CASE 2: MAIN STORE MARKET VIEW FOR SELECTED STORE */
        <div style={{ paddingBottom: 60, background: '#ffffff', color: '#0f172a' }}>

          {/* Selected Store Banner Header */}
          {activeStore && (
            <div className="container" style={{ marginTop: 12, marginBottom: 16 }}>
              <SelectedStoreHeader
                store={activeStore}
                onBack={() => {
                  setSelectedStoreId(null);
                  setSearchQuery('');
                }}
              />
            </div>
          )}

          {/* STORE MARKET TOOLS: Search, Categories, Sorting */}
          <div className="container">
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 20, padding: 20, marginBottom: 24, boxShadow: '0 2px 10px rgba(0,0,0,0.02)', display: 'flex', flexDirection: 'column', gap: 16 }}>
              
              {/* Top Controls Row */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
                
                {/* Search Bar in Store */}
                <div style={{ position: 'relative', flex: '1 1 300px' }}>
                  <Search size={18} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    placeholder={`${activeStore?.name || "Ushbu do'kon"} mahsulotlarini qidirish...`}
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '12px 14px 12px 42px',
                      borderRadius: 12,
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      color: '#0f172a',
                      fontSize: 14,
                      outline: 'none'
                    }}
                  />
                </div>

                {/* Sort Dropdown */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Filter size={16} color="#0284c7" />
                  <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Saralash:</span>
                  <select
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value as any)}
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      color: '#0f172a',
                      padding: '10px 14px',
                      borderRadius: 12,
                      fontSize: 13,
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="default">Ommaboplik bo'yicha</option>
                    <option value="price-asc">Arzonroq narx</option>
                    <option value="price-desc">Qimmatroq narx</option>
                    <option value="name">Nomi bo'yicha (A-Z)</option>
                  </select>
                </div>

              </div>

              {/* Category Filter Tabs */}
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                <button
                  key="hammasi"
                  onClick={() => setActiveCategory('hammasi')}
                  style={{
                    padding: '10px 18px',
                    borderRadius: 12,
                    fontSize: 13,
                    fontWeight: 700,
                    border: '1px solid',
                    borderColor: activeCategory === 'hammasi' ? '#0284c7' : '#e2e8f0',
                    background: activeCategory === 'hammasi' ? '#0284c7' : '#f8fafc',
                    color: activeCategory === 'hammasi' ? '#ffffff' : '#64748b',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}
                >
                  HAMMASI
                </button>
                {currentStoreCategories.map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => setActiveCategory(cat.id)}
                    style={{
                      padding: '10px 18px',
                      borderRadius: 12,
                      fontSize: 13,
                      fontWeight: 700,
                      border: '1px solid',
                      borderColor: activeCategory === cat.id ? '#0284c7' : '#e2e8f0',
                      background: activeCategory === cat.id ? '#0284c7' : '#f8fafc',
                      color: activeCategory === cat.id ? '#ffffff' : '#64748b',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px'
                    }}
                  >
                    {cat.name.toUpperCase()}
                  </button>
                ))}
              </div>

            </div>

            {/* Products Grid for Selected Store */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <h3 style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', margin: 0 }}>
                  {activeStore?.name} Mahsulotlari
                </h3>
                <span style={{ fontSize: 13, color: '#64748b' }}>
                  {filteredProducts.length} ta mahsulot
                </span>
              </div>

              {loading ? (
                <div className="loading-overlay">
                  <div className="loading-spinner" />
                </div>
              ) : filteredProducts.length === 0 ? (
                <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 20, padding: '50px 20px', textAlign: 'center' }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>🍽️</div>
                  <h4 style={{ fontSize: 18, fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>
                    Ushbu do'konda mahsulot topilmadi
                  </h4>
                  <p style={{ color: '#64748b', fontSize: 14, margin: 0 }}>
                    {searchQuery ? 'Qidiruv so\'rovi bo\'yicha mahsulot topilmadi' : 'Do\'kon egasi hali ushbu do\'konga mahsulotlar kiritmagan'}
                  </p>
                </div>
              ) : (
                <div className="products-grid">
                  {filteredProducts.map((product, i) => (
                    <ProductCard
                      key={product.id || i}
                      product={product}
                      index={i}
                      onClick={(p) => setSelectedProduct(p)}
                    />
                  ))}
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* ReCa Product Details Modal */}
      {selectedProduct && (
        <div className="modal-overlay" style={{ zIndex: 9999 }}>
          <div className="modal" style={{ maxWidth: 600, width: '90%', padding: 0, overflow: 'hidden' }}>
            <button className="modal-close" style={{ background: 'rgba(0,0,0,0.5)', color: 'white', border: 'none', zIndex: 10 }} onClick={() => setSelectedProduct(null)}>✕</button>
            
            {/* Find product store */}
            {(() => {
              const store = allStores.find(s => s.id === selectedProduct.storeId) || activeStore;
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
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, color: 'var(--text-secondary)', fontSize: 14, marginBottom: 10 }}>
                          <MapPin size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--primary)' }} />
                          <span>{store.address || 'Manzil kiritilmagan'}</span>
                        </div>
                        {store.description && (
                          <div style={{ fontSize: 14, color: 'var(--text-muted)', background: 'var(--bg-surface)', padding: 12, borderRadius: 'var(--radius-md)', fontStyle: 'italic' }}>
                            "{store.description}"
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

export default HomePage;
