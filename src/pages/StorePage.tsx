import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Store as StoreIcon, LogOut, Package, CheckCircle, Clock,
  Phone, MapPin, Search, RefreshCw, AlertCircle, ShoppingBag,
  ChefHat, MessageSquare, Info, User, Tag, ArrowRight, Eye, EyeOff, FileSpreadsheet, Edit3, X,
  BarChart3, CreditCard, Banknote, Calendar, TrendingUp, DollarSign, ChevronLeft, ChevronRight, CheckCircle2
} from 'lucide-react';
import ExcelImportModal from '../components/ExcelImportModal';
import { isStoreOpen, getStoreTimingDetails, formatHoursString, is24HoursValue } from '../components/StoresSection';
import { ensureAuth } from '../firebase/auth';
import { updateProduct } from '../firebase/firestore';
import {
  subscribeAllOrders, getOrderById, getStores, getProductsByStore, updateOrderPreparationStatus, getCategories, updateStore,
  subscribeStores, subscribeProductsStore, updateOrderStatus, updateOrderReceipt, subscribeAdminSettings,
  subscribeStoreSettlements, resolveOrderCreatedAt, toSafeDate
} from '../firebase/firestore';
import { Order, StoreSession, Store as StoreType, Product, Category, AdminSettings, StoreSettlement } from '../types';
import { formatOrderId } from '../utils/orderUtils';
import { playOrderNotificationSound, stopOrderNotificationSound } from '../utils/audioAlert';
import {
  sendOrderSystemNotification,
  requestNotificationPermission
} from '../utils/notificationHelper';
import toast from 'react-hot-toast';

const toStoreDateKey = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const STORE_UZ_MONTHS = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'
];

const STORE_UZ_WEEKDAYS = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];

const formatStoreDisplayDate = (dateKey: string): string => {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return `${d}-${STORE_UZ_MONTHS[m - 1] || ''}, ${y}`;
};

export const getOrderStoreItemsPrice = (order: Order, storeId?: string): number => {
  if (order.items && order.items.length > 0) {
    const itemsForStore = storeId 
      ? order.items.filter(item => !item.storeId || item.storeId === storeId)
      : order.items;
    if (itemsForStore.length > 0) {
      return itemsForStore.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
    }
  }
  const total = Number(order.totalPrice) || 0;
  const delivery = Number(order.deliveryFee) || 0;
  return Math.max(0, total - delivery);
};

/* StoreProductDetailModal for store owners to view details and request price/availability edits */
const StoreProductDetailModal: React.FC<{
  product: Product | null;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}> = ({ product, onClose, onRefresh }) => {
  const [isEditingPrice, setIsEditingPrice] = useState(false);
  const [isEditingAvailable, setIsEditingAvailable] = useState(false);
  const [editedPrice, setEditedPrice] = useState<string>('');
  const [editedIsAvailable, setEditedIsAvailable] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (product) {
      setEditedPrice(product.price !== undefined ? product.price.toString() : '');
      setEditedIsAvailable(product.isAvailable !== false);
      setIsEditingPrice(false);
      setIsEditingAvailable(false);
    }
  }, [product]);

  if (!product) return null;

  const displayId = product.productCode || (product.id ? product.id.slice(-5).toUpperCase() : '-----');
  const hasPending = Boolean(product.pendingEdit);

  const handleSendPriceToAdmin = async () => {
    if (!product.id) return;
    const pNum = parseInt(editedPrice.toString().replace(/\D/g, ''), 10);
    if (isNaN(pNum) || pNum <= 0) {
      toast.error("Iltimos, to'g'ri narx kiriting!");
      return;
    }

    setSubmitting(true);
    try {
      const pendingObj = {
        price: pNum,
        requestedAt: new Date().toISOString()
      };
      await updateProduct(product.id, {
        pendingEdit: pendingObj
      });
      toast.success("Narx o'zgarishi ADMINga yuborildi! ✅");
      setIsEditingPrice(false);
      await onRefresh();
    } catch (err) {
      console.error("Error sending edit to admin:", err);
      toast.error("So'rov yuborishda xatolik yuz berdi");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateAvailability = async (newVal: boolean) => {
    if (!product.id) return;
    setSubmitting(true);
    try {
      await updateProduct(product.id, {
        isAvailable: newVal
      });
      toast.success(newVal ? "Mahsulot holati: Mavjud ✅ (Mijozlar buyurtma bera oladi)" : "Mahsulot holati: Tugagan 🔴 (Sotuvdan olindi)");
      await onRefresh();
    } catch (err) {
      console.error("Error updating availability:", err);
      toast.error("Mavjudlikni yangilashda xatolik yuz berdi");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelPending = async () => {
    if (!product.id) return;
    setSubmitting(true);
    try {
      await updateProduct(product.id, {
        pendingEdit: null
      });
      toast.success("O'zgarish so'rovi bekor qilindi");
      await onRefresh();
    } catch (err) {
      console.error(err);
      toast.error("Xatolik yuz berdi");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="modal" style={{ width: '100%', maxWidth: 500, maxHeight: '90vh', overflowY: 'auto', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, color: '#0f172a', boxShadow: '0 20px 40px rgba(0,0,0,0.15)' }}>
        
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, borderBottom: '1px solid #e2e8f0', paddingBottom: 10 }}>
          <h3 style={{ fontWeight: 800, fontSize: 16, color: '#0284c7', display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
            <Package size={18} /> Mahsulot Tafsilotlari
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: 4 }}><X size={20}/></button>
        </div>

        {/* 1. Rasm */}
        <div style={{ width: '100%', height: 220, borderRadius: 12, overflow: 'hidden', border: '1px solid #cbd5e1', marginBottom: 16, background: '#f8fafc', position: 'relative' }}>
          <img
            src={product.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600'}
            alt={product.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>

        {/* 2. ID va Kategoriya */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>ID:</span>
          <span style={{ fontSize: 13, fontWeight: 800, color: '#0284c7', background: 'rgba(2, 132, 199, 0.1)', border: '1px solid rgba(2, 132, 199, 0.3)', padding: '2px 8px', borderRadius: 6, fontFamily: 'monospace' }}>
            #{displayId}
          </span>
          <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600, marginLeft: 6 }}>Kategoriya:</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#9333ea', background: 'rgba(147, 51, 234, 0.1)', padding: '2px 8px', borderRadius: 6 }}>
            📁 {product.categoryName || (product.type && product.type !== 'ovqat' && product.type !== 'ichimlik' && product.type !== 'desert' ? product.type : "Ko'rsatilmagan")}
          </span>
        </div>

        {/* 3. Nomi */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600, flexShrink: 0 }}>Nomi:</span>
          <span style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', wordBreak: 'break-word' }}>
            {product.name}
          </span>
        </div>

        {/* 5. Izoh */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 16 }}>
          <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600, flexShrink: 0 }}>Izoh:</span>
          <span style={{ fontSize: 13, color: '#334155', lineHeight: 1.5, wordBreak: 'break-word' }}>
            {product.description || product.comment || "Izoh yo'q"}
          </span>
        </div>

        {/* 6. Narx section */}
        <div style={{ background: '#f8fafc', border: product.pendingEdit?.price !== undefined ? '1px solid #ef4444' : '1px solid #e2e8f0', borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Narxi</span>
            {!isEditingPrice ? (
              <button
                onClick={() => setIsEditingPrice(true)}
                style={{ background: 'rgba(2, 132, 199, 0.1)', color: '#0284c7', border: '1px solid #0284c7', borderRadius: 6, padding: '4px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <Edit3 size={12}/> Narxni o'zgartirish
              </button>
            ) : (
              <button
                onClick={() => setIsEditingPrice(false)}
                style={{ background: '#e2e8f0', color: '#64748b', border: 'none', borderRadius: 6, padding: '3px 8px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
              >
                Bekor qilish
              </button>
            )}
          </div>

          {isEditingPrice ? (
            <div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <input
                    type="number"
                    value={editedPrice}
                    onChange={e => setEditedPrice(e.target.value)}
                    placeholder="Masalan: 18000"
                    style={{ width: '100%', background: '#ffffff', border: '1px solid #0284c7', borderRadius: 8, padding: '7px 10px', color: '#0f172a', fontWeight: 800, fontSize: 14 }}
                  />
                  <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: '#64748b', fontSize: 12, fontWeight: 700 }}>so'm</span>
                </div>
                <button
                  onClick={handleSendPriceToAdmin}
                  disabled={submitting}
                  style={{ background: '#0284c7', color: '#fff', border: 'none', borderRadius: 8, padding: '7px 14px', fontSize: 12, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  {submitting ? 'Yuborilmoqda...' : 'ADMINga yuborish'}
                </button>
              </div>
              <p style={{ margin: '6px 0 0 0', fontSize: 11, color: '#64748b' }}>
                💡 Narx o'zgarishi adminga yuboriladi va admin tasdiqlagach butun tizimda yangilanadi.
              </p>
            </div>
          ) : (
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#059669' }}>
                {product.price?.toLocaleString()} so'm
              </div>

              {product.pendingEdit?.price !== undefined && (
                <div style={{ marginTop: 6, background: 'rgba(239, 68, 68, 0.08)', border: '1px solid #ef4444', borderRadius: 8, padding: '6px 10px', fontSize: 12, color: '#b91c1c', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Clock size={14} /> Admin tasdiqlashi kutilmoqda: <strong>{product.pendingEdit.price.toLocaleString()} so'm</strong>
                  </span>
                  <button
                    onClick={handleCancelPending}
                    disabled={submitting}
                    style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: 11, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', padding: 0 }}
                  >
                    Bekor qilish
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 7. Mavjudligi section (Direct real-time selection, no admin needed) */}
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12, marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Mavjudligi (Real-vaqt)</span>
            <span style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>Avtomatik saqlanadi ⚡</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleUpdateAvailability(true)}
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                border: product.isAvailable !== false ? '2px solid #10b981' : '1px solid #cbd5e1',
                background: product.isAvailable !== false ? 'rgba(16, 185, 129, 0.15)' : '#ffffff',
                color: product.isAvailable !== false ? '#065f46' : '#64748b',
                fontWeight: 800,
                fontSize: 13,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                transition: 'all 0.15s ease'
              }}
            >
              <CheckCircle size={16} color={product.isAvailable !== false ? '#10b981' : '#94a3b8'} />
              Mavjud ✅
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => handleUpdateAvailability(false)}
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                border: product.isAvailable === false ? '2px solid #ef4444' : '1px solid #cbd5e1',
                background: product.isAvailable === false ? 'rgba(239, 68, 68, 0.15)' : '#ffffff',
                color: product.isAvailable === false ? '#991b1b' : '#64748b',
                fontWeight: 800,
                fontSize: 13,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                transition: 'all 0.15s ease'
              }}
            >
              <AlertCircle size={16} color={product.isAvailable === false ? '#ef4444' : '#94a3b8'} />
              Mavjud emas 🔴
            </button>
          </div>

          <p style={{ margin: '8px 0 0 0', fontSize: 11, color: '#64748b', lineHeight: 1.4 }}>
            {product.isAvailable !== false
              ? '✅ Hozir sotuvda mavjud: butun tizimda mijozlar buyurtma bera oladi.'
              : '🔴 Hozir tugagan: tizimda avtomatik "Tugagan" deb saqlanadi va mijozlar buyurtma bera olmaydi.'}
          </p>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
          {hasPending ? (
            <button
              onClick={handleCancelPending}
              disabled={submitting}
              style={{ background: 'rgba(239,68,68,0.1)', color: '#dc2626', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, padding: '8px 12px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
            >
              {submitting ? '...' : "So'rovni bekor qilish"}
            </button>
          ) : <div />}

          <button
            onClick={onClose}
            style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: 8, padding: '8px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            Yopish
          </button>
        </div>

      </div>
    </div>
  );
};

const StorePage: React.FC = () => {
  const navigate = useNavigate();
  const [session, setSession] = useState<StoreSession | null>(null);
  const [storeDetails, setStoreDetails] = useState<StoreType | null>(null);
  const [adminSettings, setAdminSettings] = useState<AdminSettings | null>(null);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [storeProducts, setStoreProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  // Real-time current commission rate for this store (if store has custom rate, uses it, otherwise uses real-time admin default)
  const currentStoreCommissionRate = useMemo(() => {
    if (storeDetails?.useStandardPercent === false && storeDetails?.storeCommissionPercent !== undefined) {
      return Number(storeDetails.storeCommissionPercent);
    }
    return adminSettings?.defaultStoreCommission !== undefined ? Number(adminSettings.defaultStoreCommission) : 10;
  }, [storeDetails, adminSettings]);

  // Helper to get commission data for an order (prioritizing immutable order snapshot rate)
  const getOrderCommissionData = (order: Order, storeId?: string) => {
    const storeItemsPrice = getOrderStoreItemsPrice(order, storeId);
    const commRate = order.storeCommissionPercent !== undefined
      ? Number(order.storeCommissionPercent)
      : currentStoreCommissionRate;
    const adminFee = order.storeCommissionAmount !== undefined
      ? Number(order.storeCommissionAmount)
      : Math.round((storeItemsPrice * commRate) / 100);
    const storeNet = order.storeNetSum !== undefined
      ? Number(order.storeNetSum)
      : Math.max(0, storeItemsPrice - adminFee);
    return { storeItemsPrice, commRate, adminFee, storeNet };
  };

  // Tabs & Filters
  const [activeTab, setActiveTab] = useState<'orders' | 'products' | 'reports' | 'profile'>('orders');
  const [selectedReportDateKey, setSelectedReportDateKey] = useState<string>(() => toStoreDateKey(new Date()));
  const [reportWindowOffset, setReportWindowOffset] = useState<number>(0);
  const [storeSettlements, setStoreSettlements] = useState<StoreSettlement[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'awaiting_payment' | 'yangi' | 'yigilmoqda' | 'tayyor' | 'yopilgan' | 'cancelled'>('all');
  const [orderDateRangeFilter, setOrderDateRangeFilter] = useState<'today' | '7days' | '30days' | 'all'>('today');
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  // Auto-request background notification permissions on login/mount
  useEffect(() => {
    requestNotificationPermission();
    ensureAuth();
  }, []);

  // Modals & Alerts (ID-based single source of truth from allOrders)
  const [newOrderAlertId, setNewOrderAlertId] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [cashConfirmOrderId, setCashConfirmOrderId] = useState<string | null>(null);

  const newOrderAlert = useMemo(
    () => (newOrderAlertId ? allOrders.find(o => o.id === newOrderAlertId) || null : null),
    [allOrders, newOrderAlertId]
  );
  const selectedOrder = useMemo(
    () => (selectedOrderId ? allOrders.find(o => o.id === selectedOrderId) || null : null),
    [allOrders, selectedOrderId]
  );
  const cashConfirmModalOrder = useMemo(
    () => (cashConfirmOrderId ? allOrders.find(o => o.id === cashConfirmOrderId) || null : null),
    [allOrders, cashConfirmOrderId]
  );

  const [selectedProductModal, setSelectedProductModal] = useState<Product | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [preparationNoteInput, setPreparationNoteInput] = useState('');
  const [isExcelImportOpen, setIsExcelImportOpen] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [panoramaIndex, setPanoramaIndex] = useState(0);

  // Timing & Status evaluation hook
  const timingInfo = useMemo(() => {
    return getStoreTimingDetails(storeDetails?.hours, storeDetails?.manualStatus);
  }, [storeDetails?.hours, storeDetails?.manualStatus]);

  const currentStoreIsOpen = timingInfo.isOpen;

  const panoramaImages = useMemo(() => {
    if (storeDetails?.images && storeDetails.images.length > 0) {
      return storeDetails.images;
    }
    if (storeDetails?.imageUrl) {
      return [storeDetails.imageUrl];
    }
    return ['https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80'];
  }, [storeDetails?.images, storeDetails?.imageUrl]);

  useEffect(() => {
    if (panoramaImages.length <= 1) return;
    const interval = setInterval(() => {
      setPanoramaIndex((prev) => (prev + 1) % panoramaImages.length);
    }, 3000);
    return () => clearInterval(interval);
  }, [panoramaImages.length]);

  const handleSetManualStatus = async (newStatus: 'open' | 'closed' | 'auto') => {
    const targetId = storeDetails?.id || session?.id;
    if (!targetId) return;

    try {
      toast.loading("Do'kon statusi yangilanmoqda...", { id: 'manualStatusUpdate' });
      await updateStore(targetId, { manualStatus: newStatus });
      
      setStoreDetails(prev => prev ? { ...prev, manualStatus: newStatus } : null);
      toast.dismiss('manualStatusUpdate');

      if (newStatus === 'open') {
        toast.success("Do'kon vaqtinchalik OCHIQ deb belgilandi! 🟢");
      } else if (newStatus === 'closed') {
        toast.success("Do'kon vaqtinchalik YOPIQ deb belgilandi! 🔴");
      } else {
        toast.success("Ish vaqti jadvaliga qaytarildi 🕒");
      }
    } catch (err) {
      console.error("Error updating manual status:", err);
      toast.dismiss('manualStatusUpdate');
      toast.error("Statusni o'zgartirishda xatolik yuz berdi");
    }
  };

  const refreshStoreProducts = async () => {
    if (!session?.id) return;
    try {
      const myProds = await getProductsByStore(session.id);
      setStoreProducts(myProds);
      const cats = await getCategories();
      setCategories(cats);

      if (selectedProductModal) {
        const fresh = myProds.find(p => p.id === selectedProductModal.id);
        if (fresh) {
          setSelectedProductModal(fresh);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Periodic timer (every 10s) to dynamically refresh open/closed schedule calculations in real-time
  const [, setTimeTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeTick(t => t + 1);
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // 1. Session check & load initial data + realtime subscriptions
  useEffect(() => {
    const saved = localStorage.getItem('storeSession');
    if (!saved) {
      navigate('/');
      return;
    }
    try {
      const s: StoreSession = JSON.parse(saved);
      setSession(s);

      getCategories().then(setCategories).catch(console.error);

      // Subscribe to admin settings in real time
      const unsubAdmin = subscribeAdminSettings((settings) => {
        setAdminSettings(settings);
      });

      // Subscribe to stores in real time
      const unsubStores = subscribeStores((storesList) => {
        const found = storesList.find(st => st.id === s.id);
        if (found) {
          setStoreDetails(found);
        } else {
          setStoreDetails({
            id: s.id,
            login: s.login,
            name: s.name,
            owner: s.owner || '',
            phone: s.phone || '',
            address: '—',
            location: { lat: 41.2995, lng: 69.2401 }
          });
        }
      });

      // Subscribe to store products in real time
      const unsubProducts = subscribeProductsStore(s.id, (myProds) => {
        setStoreProducts(myProds);
      });

      // Subscribe to store daily settlements in real time
      const unsubSettlements = subscribeStoreSettlements((data) => {
        setStoreSettlements(data);
      });

      return () => {
        if (typeof unsubAdmin === 'function') unsubAdmin();
        if (typeof unsubStores === 'function') unsubStores();
        if (typeof unsubProducts === 'function') unsubProducts();
        if (typeof unsubSettlements === 'function') unsubSettlements();
      };
    } catch (err) {
      console.error('Store session parsing error:', err);
      navigate('/');
    }
  }, [navigate]);

  const prevOrderIdsRef = React.useRef<Set<string> | null>(null);

  // 2. Realtime subscribe to orders (ensure Firebase Auth is ready first)
  useEffect(() => {
    if (!session) return;

    let active = true;
    let unsubscribe: (() => void) | undefined;
    setLoading(true);

    (async () => {
      await ensureAuth();
      if (!active) return;

      unsubscribe = subscribeAllOrders((orders) => {
        const myStoreOrders = orders.filter(order => {
          if (order.status === 'purged') return false;
          if (order.storeId === session.id) return true;
          if (order.items && order.items.some(item => item.storeId === session.id)) return true;
          return false;
        });

        const currentIds = new Set(myStoreOrders.map(o => o.id).filter(Boolean) as string[]);

        if (prevOrderIdsRef.current !== null) {
          let brandNewOrder: Order | undefined;
          for (const id of currentIds) {
            if (!prevOrderIdsRef.current.has(id)) {
              brandNewOrder = myStoreOrders.find(o => o.id === id);
              break;
            }
          }

          if (brandNewOrder && brandNewOrder.id) {
            const ordNum = formatOrderId(brandNewOrder);
            const priceStr = (Number(brandNewOrder.totalPrice) || 0).toLocaleString('ru-RU');
            setNewOrderAlertId(brandNewOrder.id);
            sendOrderSystemNotification({
              title: "🔔 Do'konga yangi buyurtma keldi!",
              body: `Buyurtma #${ordNum} | Mijoz: ${brandNewOrder.userName || 'Mijoz'} | Summa: ${priceStr} so'm`,
              orderId: brandNewOrder.id,
              url: '/storepage',
              soundDuration: 30
            });
            toast.success(`🔔 Do'konga yangi buyurtma keldi! (#${ordNum})`, { duration: 6000 });
          }
        }

        prevOrderIdsRef.current = currentIds;
        setAllOrders(myStoreOrders);
        setLoading(false);
      });
    })();

    return () => {
      active = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [session]);

  const handleLogout = () => {
    localStorage.removeItem('storeSession');
    toast.success("Do'kon tizimidan chiqdingiz");
    navigate('/');
  };

  const getOrderCategory = (order: Order): 'awaiting_payment' | 'yangi' | 'yigilmoqda' | 'tayyor' | 'yopilgan' | 'cancelled' => {
    if (order.status === 'cancelled') {
      return 'cancelled';
    }
    if (order.status === 'awaiting_payment') {
      return 'awaiting_payment';
    }
    if (
      order.status === 'delivered' ||
      order.status === 'picked_up'
    ) {
      return 'yopilgan';
    }
    if (order.preparationStatus === 'ready') {
      return 'tayyor';
    }
    if (order.preparationStatus === 'preparing') {
      return 'yigilmoqda';
    }
    return 'yangi';
  };

  const parseOrderDate = (o: Order): Date => {
    const raw = o.createdAt;
    if (!raw) return new Date(0);
    if (raw instanceof Date) return raw;
    if (typeof (raw as any)?.toDate === 'function') return (raw as any).toDate();
    if (typeof (raw as any)?.seconds === 'number') return new Date((raw as any).seconds * 1000);
    return new Date(raw);
  };

  const isOrderInDateRange = (order: Order, range: 'today' | '7days' | '30days' | 'all') => {
    if (range === 'all') return true;
    const d = parseOrderDate(order);
    if (isNaN(d.getTime())) return false;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (range === 'today') {
      return d >= todayStart && d <= todayEnd;
    }
    if (range === '7days') {
      const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
      return d >= sevenDaysAgo && d <= todayEnd;
    }
    if (range === '30days') {
      const thirtyDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0);
      return d >= thirtyDaysAgo && d <= todayEnd;
    }
    return true;
  };

  const dateFilteredOrders = useMemo(() => {
    return allOrders.filter(order => isOrderInDateRange(order, orderDateRangeFilter));
  }, [allOrders, orderDateRangeFilter]);

  const filteredOrders = useMemo(() => {
    return dateFilteredOrders
      .filter(order => {
        const cat = getOrderCategory(order);

        if (orderStatusFilter !== 'all') {
          if (orderStatusFilter === 'awaiting_payment' && cat !== 'awaiting_payment') return false;
          if (orderStatusFilter === 'yangi' && cat !== 'yangi') return false;
          if (orderStatusFilter === 'yigilmoqda' && cat !== 'yigilmoqda') return false;
          if (orderStatusFilter === 'tayyor' && cat !== 'tayyor') return false;
          if (orderStatusFilter === 'yopilgan' && cat !== 'yopilgan') return false;
          if (orderStatusFilter === 'cancelled' && cat !== 'cancelled') return false;
        }

        if (orderSearchQuery.trim()) {
          const q = orderSearchQuery.toLowerCase().trim();
          const orderIdStr = (order.id || '').toLowerCase();
          const formattedId = formatOrderId(order).toLowerCase();
          const itemsPrice = getOrderStoreItemsPrice(order, session?.id);
          const deliveryFee = Number(order.deliveryFee) || 0;
          const fullTotal = Number(order.totalPrice) || (itemsPrice + deliveryFee);
          const priceStr = String(itemsPrice).toLowerCase();
          const formattedPriceStr = itemsPrice.toLocaleString().toLowerCase();
          const fullTotalStr = String(fullTotal).toLowerCase();
          const formattedFullTotalStr = fullTotal.toLocaleString().toLowerCase();

          return (
            orderIdStr.includes(q) ||
            formattedId.includes(q) ||
            priceStr.includes(q) ||
            formattedPriceStr.includes(q) ||
            fullTotalStr.includes(q) ||
            formattedFullTotalStr.includes(q)
          );
        }

        return true;
      })
      .sort((a, b) => {
        const catA = getOrderCategory(a);
        const catB = getOrderCategory(b);

        const isInactiveA = catA === 'yopilgan' || catA === 'cancelled';
        const isInactiveB = catB === 'yopilgan' || catB === 'cancelled';

        if (isInactiveA && !isInactiveB) return 1;
        if (!isInactiveA && isInactiveB) return -1;

        const timeA = new Date(a.createdAt || 0).getTime();
        const timeB = new Date(b.createdAt || 0).getTime();
        return timeB - timeA;
      });
  }, [dateFilteredOrders, orderStatusFilter, orderSearchQuery]);

  const storeCategories = useMemo(() => {
    const catMap = new Map<string, { id: string; name: string }>();
    storeProducts.forEach(p => {
      const catId = p.categoryId || p.type || p.categoryName;
      if (catId && !catMap.has(catId)) {
        const found = categories.find(c => c.id === catId || c.name === catId);
        if (found) {
          catMap.set(found.id!, { id: found.id!, name: found.name });
        } else {
          catMap.set(catId, { id: catId, name: p.categoryName || p.type || catId });
        }
      }
    });
    return Array.from(catMap.values());
  }, [storeProducts, categories]);

  const filteredProducts = storeProducts.filter(product => {
    if (selectedCategory !== 'all' && product.categoryId !== selectedCategory && product.type !== selectedCategory && product.categoryName !== selectedCategory) {
      return false;
    }
    if (productSearchQuery.trim()) {
      const q = productSearchQuery.toLowerCase().trim();
      const nameMatch = (product.name || '').toLowerCase().includes(q);
      const codeMatch = (product.productCode || product.id?.slice(-5) || product.id || '').toLowerCase().includes(q);
      const priceMatch = (product.price?.toString() || '').includes(q);
      return nameMatch || codeMatch || priceMatch;
    }
    return true;
  });

  const handleSetPrepStatus = async (orderId: string, status: 'pending' | 'preparing' | 'ready', note?: string) => {
    stopOrderNotificationSound();
    try {
      toast.loading('Holat yangilanmoqda...', { id: 'prepStatus' });
      await updateOrderPreparationStatus(orderId, status, note || preparationNoteInput.trim() || undefined);
      toast.dismiss('prepStatus');

      if (status === 'preparing') {
        toast.success("🍳 Buyurtma tayyorlanishga tushdi!");
      } else if (status === 'ready') {
        toast.success("✅ Buyurtma tayyor deb belgilandi! Kuryer kutilmoqda.");
      } else {
        toast.success("Holat yangilandi");
      }

      const noteText = note || preparationNoteInput.trim() || undefined;
      setPreparationNoteInput('');
      setAllOrders(prev => prev.map(o => (
        o.id === orderId
          ? { ...o, preparationStatus: status, ...(noteText !== undefined ? { preparationNote: noteText } : {}) }
          : o
      )));
    } catch (err) {
      console.error(err);
      toast.dismiss('prepStatus');
      toast.error("Holatni yangilashda xato");
    }
  };

  const getPrepStatusBadge = (order: Order) => {
    const cat = getOrderCategory(order);
    if (order.status === 'cancelled' || cat === 'cancelled') {
      return (
        <span style={{ background: 'rgba(239, 68, 68, 0.12)', color: '#dc2626', border: '1px solid rgba(239, 68, 68, 0.35)', padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          ❌ Bekor qilingan
        </span>
      );
    }
    if (cat === 'awaiting_payment') {
      return (
        <span style={{ background: 'rgba(147, 51, 234, 0.12)', color: '#9333ea', border: '1px solid rgba(147, 51, 234, 0.35)', padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          💳 Tasdiqlanish kutilmoqda
        </span>
      );
    }
    if (cat === 'yopilgan') {
      return (
        <span style={{ background: '#f1f5f9', color: '#64748b', border: '1px solid #cbd5e1', padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          📦 Yopilgan
        </span>
      );
    }
    if (cat === 'tayyor') {
      return (
        <span style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563eb', border: '1px solid rgba(37, 99, 235, 0.3)', padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          ✅ Tayyor
        </span>
      );
    }
    if (cat === 'yigilmoqda') {
      return (
        <span style={{ background: 'rgba(217, 119, 6, 0.1)', color: '#d97706', border: '1px solid rgba(217, 119, 6, 0.3)', padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          🍳 Yig'ilmoqda
        </span>
      );
    }
    return (
      <span style={{ background: 'rgba(2, 132, 199, 0.1)', color: '#0284c7', border: '1px solid rgba(2, 132, 199, 0.3)', padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        🔔 Yangi
      </span>
    );
  };

  return (
    <div style={{ minHeight: '100dvh', background: '#ffffff', color: '#0f172a', fontFamily: 'system-ui, -apple-system, sans-serif', display: 'flex', flexDirection: 'column', position: 'relative', paddingBottom: 'calc(30px + env(safe-area-inset-bottom, 0px))' }}>
      
      {/* 30-Second Audio Notification Alert for Store */}
      {newOrderAlert && (
        <div style={{
          position: 'fixed',
          top: 'calc(12px + env(safe-area-inset-top, 0px))',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'calc(100% - 24px)',
          maxWidth: 500,
          zIndex: 9999,
          background: 'linear-gradient(135deg, #059669, #047857)',
          color: '#ffffff',
          borderRadius: 16,
          padding: '12px 14px',
          boxShadow: '0 10px 30px rgba(5, 150, 105, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          border: '2px solid #34d399',
          animation: 'pulse 1.5s infinite',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div style={{ fontSize: 24, flexShrink: 0 }}>🚨</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Do'konga Yangi Buyurtma!
              </div>
              <div style={{ fontSize: 11, color: '#d1fae5', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                #{formatOrderId(newOrderAlert)} • 🔊 30s Ovozli bildirishnoma
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, marginLeft: 8 }}>
            <button
              type="button"
              onClick={() => {
                const targetId = newOrderAlert.id;
                if (targetId) {
                  setSelectedOrderId(targetId);
                  getOrderById(targetId).then((fresh) => {
                    if (fresh && fresh.id) {
                      setAllOrders(prev => prev.map(o => o.id === fresh.id ? fresh : o));
                    }
                  }).catch(console.warn);
                }
                setNewOrderAlertId(null);
                stopOrderNotificationSound();
              }}
              style={{
                background: '#ffffff',
                color: '#047857',
                border: 'none',
                borderRadius: 8,
                padding: '6px 12px',
                fontSize: 11,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
              }}
            >
              Ko'rish
            </button>
            <button
              type="button"
              onClick={() => {
                setNewOrderAlertId(null);
                stopOrderNotificationSound();
              }}
              style={{
                background: 'rgba(255,255,255,0.2)',
                color: '#ffffff',
                border: 'none',
                borderRadius: 8,
                padding: '6px 10px',
                fontSize: 12,
                fontWeight: 800,
                cursor: 'pointer',
              }}
              title="Ovozni o'chirish"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* HEADER SECTION */}
        <div style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0', padding: 'calc(12px + env(safe-area-inset-top, 0px)) 16px 12px 16px', position: 'sticky', top: 0, zIndex: 50, boxShadow: '0 2px 10px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg, #0284c7, #2563eb)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', boxShadow: '0 4px 12px rgba(2,132,199,0.25)', flexShrink: 0 }}>
                <StoreIcon size={22} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: 6 }}>
                  {storeDetails?.name || session?.name || "Do'kon Paneli"}
                </div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{
                    color: currentStoreIsOpen ? '#059669' : '#dc2626',
                    fontWeight: 800,
                    fontSize: 11,
                    background: currentStoreIsOpen ? 'rgba(16, 185, 129, 0.12)' : 'rgba(220, 38, 38, 0.12)',
                    padding: '2px 8px',
                    borderRadius: 6,
                    border: currentStoreIsOpen ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(220, 38, 38, 0.3)'
                  }}>
                    {currentStoreIsOpen ? 'OCHIQ' : 'YOPIQ'}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <button
                onClick={() => {
                  setActiveTab('profile');
                  setSelectedOrderId(null);
                  setSelectedProductModal(null);
                  setIsExcelImportOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{
                  background: activeTab === 'profile' ? 'linear-gradient(135deg, #0284c7, #2563eb)' : '#f1f5f9',
                  border: activeTab === 'profile' ? 'none' : '1px solid #cbd5e1',
                  color: activeTab === 'profile' ? '#ffffff' : '#334155',
                  padding: '6px 10px',
                  borderRadius: 8,
                  fontWeight: 700,
                  fontSize: 11,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                <User size={14} /> Profil
              </button>

              <button
                onClick={handleLogout}
                style={{
                  background: '#fee2e2',
                  border: '1px solid #fca5a5',
                  color: '#dc2626',
                  padding: '6px 10px',
                  borderRadius: 8,
                  fontWeight: 700,
                  fontSize: 11,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                <LogOut size={14} /> Chiqish
              </button>
            </div>

          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0', padding: '8px 12px', position: 'sticky', top: 65, zIndex: 40 }}>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
            
            <button
              onClick={() => {
                setActiveTab('orders');
                setSelectedOrderId(null);
                setSelectedProductModal(null);
                setIsExcelImportOpen(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              style={{
                flex: 1,
                padding: '8px 10px',
                borderRadius: 10,
                fontWeight: 700,
                fontSize: 12,
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                background: activeTab === 'orders' ? 'linear-gradient(135deg, #0284c7, #2563eb)' : '#f1f5f9',
                color: activeTab === 'orders' ? '#ffffff' : '#475569',
                whiteSpace: 'nowrap'
              }}
            >
              <Package size={15} /> Buyurtmalar ({allOrders.length})
            </button>

            <button
              onClick={() => {
                setActiveTab('products');
                setSelectedOrderId(null);
                setSelectedProductModal(null);
                setIsExcelImportOpen(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              style={{
                flex: 1,
                padding: '8px 10px',
                borderRadius: 10,
                fontWeight: 700,
                fontSize: 12,
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                background: activeTab === 'products' ? 'linear-gradient(135deg, #0284c7, #2563eb)' : '#f1f5f9',
                color: activeTab === 'products' ? '#ffffff' : '#475569',
                whiteSpace: 'nowrap'
              }}
            >
              <ShoppingBag size={15} /> Mahsulotlar ({storeProducts.length})
            </button>

            <button
              onClick={() => {
                setActiveTab('reports');
                setSelectedOrderId(null);
                setSelectedProductModal(null);
                setIsExcelImportOpen(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              style={{
                flex: 1,
                padding: '8px 10px',
                borderRadius: 10,
                fontWeight: 700,
                fontSize: 12,
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                background: activeTab === 'reports' ? 'linear-gradient(135deg, #0284c7, #2563eb)' : '#f1f5f9',
                color: activeTab === 'reports' ? '#ffffff' : '#475569',
                whiteSpace: 'nowrap'
              }}
            >
              <BarChart3 size={15} /> Hisobotlar
            </button>

          </div>
        </div>

        {/* MAIN CONTENT AREA */}
        <div style={{ padding: 12, flex: 1, background: '#f8fafc' }}>

          {/* TAB 1: BUYURTMALAR */}
          {activeTab === 'orders' && (
            <div>
              {/* Filter pills & Search */}
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 10, marginBottom: 12, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
                
                {/* Search Bar */}
                <div style={{ position: 'relative', width: '100%', marginBottom: 8 }}>
                  <Search size={16} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    placeholder="Buyurtma ID yoki narxi bo'yicha qidiruv..."
                    value={orderSearchQuery}
                    onChange={e => setOrderSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 10px 8px 34px',
                      borderRadius: 8,
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      color: '#0f172a',
                      fontSize: 12,
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                {/* Horizontal Scrollable Status Filter Pills */}
                <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
                  <button
                    onClick={() => setOrderStatusFilter('all')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      border: '1px solid',
                      borderColor: orderStatusFilter === 'all' ? '#0284c7' : '#cbd5e1',
                      background: orderStatusFilter === 'all' ? '#0284c7' : '#f1f5f9',
                      color: orderStatusFilter === 'all' ? '#fff' : '#475569',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    Barchasi ({dateFilteredOrders.length})
                  </button>

                  <button
                    onClick={() => setOrderStatusFilter('awaiting_payment')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      border: '1px solid',
                      borderColor: orderStatusFilter === 'awaiting_payment' ? '#9333ea' : 'rgba(147, 51, 234, 0.3)',
                      background: orderStatusFilter === 'awaiting_payment' ? '#9333ea' : 'rgba(147, 51, 234, 0.08)',
                      color: orderStatusFilter === 'awaiting_payment' ? '#fff' : '#9333ea',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    💳 Tasdiqlanish kutilmoqda ({dateFilteredOrders.filter(o => o.status === 'awaiting_payment').length})
                  </button>

                  <button
                    onClick={() => setOrderStatusFilter('yangi')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      border: '1px solid',
                      borderColor: orderStatusFilter === 'yangi' ? '#0284c7' : 'rgba(2, 132, 199, 0.3)',
                      background: orderStatusFilter === 'yangi' ? '#0284c7' : 'rgba(2, 132, 199, 0.08)',
                      color: orderStatusFilter === 'yangi' ? '#fff' : '#0284c7',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    🔔 Yangi ({dateFilteredOrders.filter(o => getOrderCategory(o) === 'yangi').length})
                  </button>

                  <button
                    onClick={() => setOrderStatusFilter('yigilmoqda')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      border: '1px solid',
                      borderColor: orderStatusFilter === 'yigilmoqda' ? '#d97706' : 'rgba(217, 119, 6, 0.3)',
                      background: orderStatusFilter === 'yigilmoqda' ? '#d97706' : 'rgba(217, 119, 6, 0.08)',
                      color: orderStatusFilter === 'yigilmoqda' ? '#fff' : '#b45309',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    🍳 Yig'ilmoqda ({dateFilteredOrders.filter(o => getOrderCategory(o) === 'yigilmoqda').length})
                  </button>

                  <button
                    onClick={() => setOrderStatusFilter('tayyor')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      border: '1px solid',
                      borderColor: orderStatusFilter === 'tayyor' ? '#2563eb' : 'rgba(37, 99, 235, 0.3)',
                      background: orderStatusFilter === 'tayyor' ? '#2563eb' : 'rgba(37, 99, 235, 0.08)',
                      color: orderStatusFilter === 'tayyor' ? '#fff' : '#1d4ed8',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    ✅ Tayyor ({dateFilteredOrders.filter(o => getOrderCategory(o) === 'tayyor').length})
                  </button>

                  <button
                    onClick={() => setOrderStatusFilter('yopilgan')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      border: '1px solid',
                      borderColor: orderStatusFilter === 'yopilgan' ? '#64748b' : '#cbd5e1',
                      background: orderStatusFilter === 'yopilgan' ? '#64748b' : '#f1f5f9',
                      color: orderStatusFilter === 'yopilgan' ? '#fff' : '#64748b',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    📦 Yopilgan ({dateFilteredOrders.filter(o => getOrderCategory(o) === 'yopilgan').length})
                  </button>

                  <button
                    onClick={() => setOrderStatusFilter('cancelled')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      border: '1px solid',
                      borderColor: orderStatusFilter === 'cancelled' ? '#dc2626' : 'rgba(239, 68, 68, 0.3)',
                      background: orderStatusFilter === 'cancelled' ? '#dc2626' : 'rgba(239, 68, 68, 0.08)',
                      color: orderStatusFilter === 'cancelled' ? '#fff' : '#dc2626',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    ❌ Bekor qilingan ({dateFilteredOrders.filter(o => getOrderCategory(o) === 'cancelled').length})
                  </button>
                </div>

                {/* Sana oralig'i filtri bloki ("Bugun", "7kun", "30kun", "Hammasi") */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  paddingTop: 8,
                  marginTop: 6,
                  borderTop: '1px solid #f1f5f9',
                  overflowX: 'auto'
                }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', marginRight: 2 }}>
                    <Calendar size={13} style={{ color: '#0284c7' }} /> Davr:
                  </span>

                  {[
                    { id: 'today', label: 'Bugun' },
                    { id: '7days', label: '7kun' },
                    { id: '30days', label: '30kun' },
                    { id: 'all', label: 'Hammasi' }
                  ].map(tab => {
                    const active = orderDateRangeFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setOrderDateRangeFilter(tab.id as any)}
                        style={{
                          padding: '3px 9px',
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: active ? 800 : 600,
                          border: '1px solid',
                          borderColor: active ? '#0284c7' : '#e2e8f0',
                          background: active ? '#e0f2fe' : '#ffffff',
                          color: active ? '#0284c7' : '#64748b',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

              </div>

              {/* ORDER LIST - ROW BY ROW */}
              {loading ? (
                <div style={{ textAlign: 'center', padding: '40px 10px', color: '#64748b' }}>
                  <RefreshCw size={28} className="spin" style={{ opacity: 0.7, marginBottom: 8 }} />
                  <div style={{ fontSize: 13 }}>Buyurtmalar yuklanmoqda...</div>
                </div>
              ) : filteredOrders.length === 0 ? (
                <div style={{ background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: 14, padding: '36px 16px', textAlign: 'center', color: '#64748b' }}>
                  <Package size={40} style={{ opacity: 0.4, marginBottom: 8, color: '#0284c7' }} />
                  <h4 style={{ fontSize: 15, color: '#0f172a', margin: '0 0 4px 0', fontWeight: 700 }}>Buyurtmalar topilmadi</h4>
                  <p style={{ fontSize: 12, margin: 0 }}>Hozircha ushbu toifada sizning do'koningizga xos buyurtmalar yo'q.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {filteredOrders.map(order => {
                    const isAwaitingPay = order.status === 'awaiting_payment';
                    const itemsPrice = getOrderStoreItemsPrice(order, session?.id);
                    const deliveryFee = Number(order.deliveryFee) || 0;
                    const fullTotal = Number(order.totalPrice) || (itemsPrice + deliveryFee);

                    return (
                      <div
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id || null)}
                        style={{
                          background: isAwaitingPay ? 'linear-gradient(to right, #faf5ff, #ffffff)' : '#ffffff',
                          border: isAwaitingPay ? '1.5px solid #c084fc' : '1px solid #e2e8f0',
                          borderRadius: 12,
                          padding: '12px 14px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          transition: 'all 0.15s ease',
                          boxShadow: isAwaitingPay ? '0 2px 8px rgba(192, 132, 252, 0.15)' : '0 2px 6px rgba(0,0,0,0.03)'
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 13, fontWeight: 800, color: '#0284c7', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                              ID: #{formatOrderId(order)}
                            </span>
                            <span style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: 6,
                              background: order.paymentMethod === 'card' ? 'rgba(147, 51, 234, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                              color: order.paymentMethod === 'card' ? '#9333ea' : '#059669',
                              border: order.paymentMethod === 'card' ? '1px solid rgba(147, 51, 234, 0.25)' : '1px solid rgba(16, 185, 129, 0.25)'
                            }}>
                              {order.paymentMethod === 'card' ? '💳 Karta' : '💵 Naqd'}
                            </span>
                          </div>

                          {/* ASOSIY NARX (Yetkazib berish bilan jami summa) */}
                          <div style={{ fontSize: 14, fontWeight: 900, color: '#059669' }}>
                            Jami: {fullTotal.toLocaleString()} so'm
                          </div>

                          {/* TAQSIMOT QATORI */}
                          <div style={{ fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span>Mahsulotlar: <strong>{itemsPrice.toLocaleString()}</strong></span>
                            <span>•</span>
                            <span>Yetkazish: <strong style={{ color: '#0284c7' }}>{deliveryFee.toLocaleString()}</strong></span>
                          </div>

                          {/* KURYER HOLATI */}
                          {(() => {
                            const courierDisplayName = order.courierName || order.courierUsername;
                            const hasCourier = Boolean(order.courierId || courierDisplayName);
                            return (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                                <span style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: '2px 7px',
                                  borderRadius: 6,
                                  background: hasCourier ? 'rgba(5, 150, 105, 0.1)' : 'rgba(217, 119, 6, 0.1)',
                                  color: hasCourier ? '#059669' : '#d97706',
                                  border: hasCourier ? '1px solid rgba(5, 150, 105, 0.25)' : '1px solid rgba(217, 119, 6, 0.25)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4
                                }}>
                                  🚴 {hasCourier ? (courierDisplayName ? `Kuryer: ${courierDisplayName}` : 'Kuryer biriktirilgan') : 'Kuryer qidirilmoqda...'}
                                </span>
                              </div>
                            );
                          })()}

                          {isAwaitingPay && (
                            <div style={{ fontSize: 11, color: '#9333ea', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                              ⚡ Chekni tekshiring!
                            </div>
                          )}
                        </div>

                        <div style={{ flexShrink: 0 }}>
                          {getPrepStatusBadge(order)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        {/* TAB 2: MAHSULOTLAR */}
        {activeTab === 'products' && (
          <div>
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 14, marginBottom: 16, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <h3 style={{ margin: 0, fontSize: 16, color: '#0f172a', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Package size={18} color="#0284c7"/> Do'kon mahsulotlari ({storeProducts.length})
                </h3>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                
                {/* Search Input */}
                <div style={{ position: 'relative', width: '100%' }}>
                  <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                  <input
                    type="text"
                    placeholder="Qidiruv: nomi, 5 xonali ID yoki narxi bo'yicha..."
                    value={productSearchQuery}
                    onChange={e => setProductSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px 9px 36px',
                      borderRadius: 10,
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      color: '#0f172a',
                      fontSize: 13
                    }}
                  />
                </div>

                {/* Categories */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    onClick={() => setSelectedCategory('all')}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 8,
                      fontSize: 11,
                      fontWeight: 700,
                      border: '1px solid',
                      borderColor: selectedCategory === 'all' ? '#0284c7' : '#cbd5e1',
                      background: selectedCategory === 'all' ? '#0284c7' : '#f1f5f9',
                      color: selectedCategory === 'all' ? '#fff' : '#475569',
                      cursor: 'pointer'
                    }}
                  >
                    Barcha kategoriyalar ({storeProducts.length})
                  </button>

                  {storeCategories.map(cat => (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(cat.id)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 8,
                        fontSize: 11,
                        fontWeight: 700,
                        border: '1px solid',
                        borderColor: selectedCategory === cat.id ? '#0284c7' : '#cbd5e1',
                        background: selectedCategory === cat.id ? '#0284c7' : '#f1f5f9',
                        color: selectedCategory === cat.id ? '#fff' : '#475569',
                        cursor: 'pointer'
                      }}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

              </div>
            </div>

            {/* MAHSULOTLAR RO'YXATI */}
            {filteredProducts.length === 0 ? (
              <div style={{ background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: 16, padding: '40px 20px', textAlign: 'center', color: '#64748b' }}>
                <ShoppingBag size={40} style={{ opacity: 0.4, marginBottom: 8, color: '#0284c7' }} />
                <h4 style={{ fontSize: 15, color: '#0f172a', margin: '0 0 4px 0', fontWeight: 700 }}>Mahsulotlar topilmadi</h4>
                <p style={{ fontSize: 12, margin: 0 }}>Qidiruv parametrlari bo'yicha mos keladigan mahsulot yo'q.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {filteredProducts.map(product => {
                  const isAvail = product.isAvailable !== false;
                  const displayId = product.productCode || (product.id ? product.id.slice(-5).toUpperCase() : '-----');
                  const hasPending = Boolean(product.pendingEdit);

                  return (
                    <div
                      key={product.id}
                      onClick={() => setSelectedProductModal(product)}
                      style={{
                        background: '#ffffff',
                        border: hasPending ? '1px solid #f59e0b' : '1px solid #e2e8f0',
                        borderRadius: 12,
                        padding: 10,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                        opacity: isAvail ? 1 : 0.75,
                        cursor: 'pointer',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setZoomImage(product.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500');
                        }}
                        style={{ position: 'relative', cursor: 'pointer', flexShrink: 0 }}
                        title="Kattalashtirish uchun bosing"
                      >
                        <img
                          src={product.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200'}
                          alt={product.name}
                          style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'cover', border: '1px solid #e2e8f0', filter: isAvail ? 'none' : 'grayscale(60%)' }}
                        />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <h4 style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', margin: 0, wordBreak: 'break-word' }}>
                            {product.name}
                          </h4>
                          <span style={{ fontSize: 11, fontWeight: 800, color: '#0284c7', background: 'rgba(2, 132, 199, 0.1)', padding: '1px 6px', borderRadius: 6, fontFamily: 'monospace' }}>
                            ID: #{displayId}
                          </span>
                          {product.pendingEdit?.price !== undefined ? (
                            <span style={{ fontSize: 10, fontWeight: 800, color: '#b91c1c', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid #ef4444', padding: '2px 7px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              🔴 Narx so'rovi: {product.pendingEdit.price.toLocaleString()} so'm
                            </span>
                          ) : hasPending ? (
                            <span style={{ fontSize: 10, fontWeight: 800, color: '#b45309', background: 'rgba(245, 158, 11, 0.15)', border: '1px solid rgba(245, 158, 11, 0.4)', padding: '1px 6px', borderRadius: 6 }}>
                              ⏳ O'zgarish kutilmoqda
                            </span>
                          ) : null}
                        </div>

                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 3, wordBreak: 'break-word' }}>
                          Izoh: {product.description || product.comment || "Izoh yo'q"}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 800, color: '#059669' }}>
                          {product.price?.toLocaleString()} so'm
                        </div>

                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (!product.id) return;
                            const nextVal = !isAvail;
                            try {
                              await updateProduct(product.id, { isAvailable: nextVal });
                              toast.success(nextVal ? `"${product.name}" mavjud deb belgilandi ✅` : `"${product.name}" tugagan deb belgilandi 🔴`);
                              refreshStoreProducts();
                            } catch (err) {
                              console.error(err);
                              toast.error("Holatni yangilashda xato yuz berdi");
                            }
                          }}
                          title="Real-vaqtda almashtirish uchun bosing (Mijozlar uchun darhol saqlanadi)"
                          style={{
                            fontSize: 11,
                            background: isAvail ? 'rgba(16, 185, 129, 0.12)' : 'rgba(220, 38, 38, 0.12)',
                            color: isAvail ? '#059669' : '#dc2626',
                            padding: '4px 10px',
                            borderRadius: 8,
                            border: isAvail ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid rgba(220, 38, 38, 0.4)',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            transition: 'all 0.15s ease'
                          }}
                        >
                          {isAvail ? 'Mavjud ✅' : 'Tugagan 🔴'}
                        </button>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: HISOBOTLAR (REPORTS) */}
        {activeTab === 'reports' && (() => {
          const todayKey = toStoreDateKey(new Date());

          // Build 7-day scrollable/shiftable strip centered around today + reportWindowOffset
          const stripDays = Array.from({ length: 7 }, (_, idx) => {
            const d = new Date();
            d.setHours(0, 0, 0, 0);
            d.setDate(d.getDate() + reportWindowOffset + (idx - 3));
            const dateKey = toStoreDateKey(d);
            return {
              dateKey,
              dayNum: d.getDate(),
              weekday: STORE_UZ_WEEKDAYS[d.getDay()],
              isToday: dateKey === todayKey,
            };
          });

          const getOrderReportDate = (o: Order): Date => {
            return resolveOrderCreatedAt(o, o.id) || toSafeDate(o.createdAt) || toSafeDate(o.deliveredAt) || new Date(0);
          };

          // Tanlangan kundagi yetkazilgan buyurtmalar
          const reportOrders = allOrders.filter(order => {
            if (order.status !== 'delivered') return false;
            const orderDate = getOrderReportDate(order);
            if (isNaN(orderDate.getTime()) || orderDate.getTime() === 0) return false;
            return toStoreDateKey(orderDate) === selectedReportDateKey;
          });

          let cashCount = 0;
          let cardCount = 0;
          let cashTotal = 0;
          let cardTotal = 0;
          let storePureSum = 0;
          let courierFeeSum = 0;
          let systemFeeSum = 0;
          let totalAdminFeeSum = 0;

          reportOrders.forEach(order => {
            const storeItemsPrice = getOrderStoreItemsPrice(order, session?.id);
            const delivery = Number(order.deliveryFee) || 0;
            const systemFee = Number(order.systemFee) || 0;
            const { adminFee } = getOrderCommissionData(order, session?.id);
            const orderInflow = storeItemsPrice + delivery + systemFee;

            storePureSum += storeItemsPrice;
            courierFeeSum += delivery;
            systemFeeSum += systemFee;
            totalAdminFeeSum += adminFee;

            if (order.paymentMethod === 'card') {
              cardCount++;
              cardTotal += orderInflow;
            } else {
              cashCount++;
              cashTotal += orderInflow;
            }
          });

          const totalOrdersCount = cashCount + cardCount;
          // Jami kirim = mahsulot narxi + yetkazish + servis summasi
          const totalJamiKirim = storePureSum + courierFeeSum + systemFeeSum;
          // Jami chiqim (admin oladigan summa) = sotuv foizi + yetkazish + servis summasi
          const totalJamiChiqim = totalAdminFeeSum + courierFeeSum + systemFeeSum;
          // Do'kon sof daromadi
          const storeNetProfit = Math.max(0, totalJamiKirim - totalJamiChiqim);

          // Admin tomonidan pul olingan/olinmaganligini tekshirish
          const daySettlement = storeSettlements.find(st => {
            if (st.dateKey !== selectedReportDateKey) return false;
            if (session?.id && st.storeId === session.id) return true;
            if (storeDetails?.id && st.storeId === storeDetails.id) return true;
            if (session?.login && st.storeLogin && st.storeLogin === session.login) return true;
            return false;
          }) || null;

          const isSettledToAdmin = Boolean(
            totalOrdersCount > 0 &&
            daySettlement &&
            daySettlement.status === 'settled' &&
            (Number(daySettlement.receivedAmount) || 0) >= totalJamiChiqim
          );

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

              {/* div:nth-of-type(1) -> DATE FILTER HEADER */}
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 14, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
                {/* div:nth-of-type(1) -> Header Title & Selected Date Badge */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <BarChart3 size={18} color="#0284c7" /> Kunlik Hisobotlar
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReportDateKey(todayKey);
                      setReportWindowOffset(0);
                    }}
                    style={{
                      fontSize: 11,
                      color: selectedReportDateKey === todayKey ? '#15803d' : '#0284c7',
                      fontWeight: 800,
                      background: selectedReportDateKey === todayKey ? '#dcfce7' : '#e0f2fe',
                      border: `1px solid ${selectedReportDateKey === todayKey ? '#86efac' : '#bae6fd'}`,
                      padding: '4px 10px',
                      borderRadius: 20,
                      cursor: 'pointer',
                    }}
                  >
                    📅 {formatStoreDisplayDate(selectedReportDateKey)}{selectedReportDateKey === todayKey ? ' (Bugun)' : ''}
                  </button>
                </div>

                {/* div:nth-of-type(2) -> 7-Day Shiftable Date Strip (CSS selector 1) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <button
                    type="button"
                    onClick={() => setReportWindowOffset(prev => prev - 7)}
                    style={{
                      width: 30,
                      height: 46,
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      color: '#334155',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                    title="Oldingi 7 kun"
                  >
                    <ChevronLeft size={16} />
                  </button>

                  <div style={{
                    flex: 1,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, minmax(36px, 1fr))',
                    gap: 5,
                    overflowX: 'auto',
                    scrollbarWidth: 'none',
                  }}>
                    {stripDays.map((day) => {
                      const isSelected = day.dateKey === selectedReportDateKey;
                      let bg = '#f8fafc';
                      let border = '1px solid #cbd5e1';
                      let color = '#334155';
                      let subColor = '#64748b';
                      let shadow = 'none';

                      if (day.isToday) {
                        if (isSelected) {
                          bg = '#16a34a';
                          border = '1.5px solid #15803d';
                          color = '#ffffff';
                          subColor = '#dcfce7';
                          shadow = '0 3px 10px rgba(22, 163, 74, 0.35)';
                        } else {
                          bg = '#dcfce7';
                          border = '1.5px solid #22c55e';
                          color = '#15803d';
                          subColor = '#166534';
                        }
                      } else if (isSelected) {
                        bg = '#0284c7';
                        border = '1.5px solid #0369a1';
                        color = '#ffffff';
                        subColor = '#e0f2fe';
                        shadow = '0 3px 10px rgba(2, 132, 199, 0.3)';
                      }

                      return (
                        <button
                          key={day.dateKey}
                          type="button"
                          onClick={() => setSelectedReportDateKey(day.dateKey)}
                          style={{
                            height: 46,
                            borderRadius: 10,
                            border,
                            background: bg,
                            color,
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 1,
                            padding: '2px 0',
                            boxShadow: shadow,
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <span style={{ fontSize: 9, fontWeight: 700, color: subColor, lineHeight: 1 }}>
                            {day.weekday}
                          </span>
                          <span style={{ fontSize: 15, fontWeight: 900, lineHeight: 1.15 }}>
                            {day.dayNum}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setReportWindowOffset(prev => prev + 7)}
                    style={{
                      width: 30,
                      height: 46,
                      borderRadius: 10,
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      color: '#334155',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                    title="Keyingi 7 kun"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              {/* div:nth-of-type(2) -> JAMI KIRIM BANNER (CSS selector 3) */}
              <div style={{
                background: 'linear-gradient(135deg, #0284c7, #1e40af)',
                borderRadius: 16,
                padding: 16,
                color: '#ffffff',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.25)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ fontSize: 12, opacity: 0.92, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Jami kirim
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 700, background: 'rgba(255,255,255,0.16)', padding: '2px 9px', borderRadius: 12 }}>
                    📦 {totalOrdersCount} ta (💵 {cashCount} • 💳 {cardCount})
                  </div>
                </div>
                <div style={{ fontSize: 26, fontWeight: 900, marginTop: 4, letterSpacing: '-0.5px', fontFamily: 'monospace' }}>
                  {totalJamiKirim.toLocaleString()} so'm
                </div>
                <div style={{ fontSize: 11, opacity: 0.92, marginTop: 6, lineHeight: 1.4 }}>
                  Mahsulot ({storePureSum.toLocaleString()}) + Yetkazish ({courierFeeSum.toLocaleString()}) + Servis ({systemFeeSum.toLocaleString()})
                </div>
                <div style={{
                  marginTop: 8,
                  paddingTop: 7,
                  borderTop: '1px solid rgba(255, 255, 255, 0.2)',
                  fontSize: 11,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 6,
                  opacity: 0.96,
                }}>
                  <span>💵 Naqd ({cashTotal.toLocaleString()}) + 💳 Karta ({cardTotal.toLocaleString()}) so'm</span>
                </div>
              </div>

              {/* div:nth-of-type(3) -> SIMPLIFIED CHIQIM + SOF DAROMAD + STATUS (CSS selector 2) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {/* Jami chiqim (admin oladigan summa) */}
                  <div style={{
                    background: '#ffffff',
                    border: '1.5px solid #f59e0b',
                    borderRadius: 14,
                    padding: 13,
                    boxShadow: '0 2px 8px rgba(245, 158, 11, 0.08)'
                  }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#d97706', textTransform: 'uppercase', marginBottom: 4 }}>
                      📤 Jami chiqim
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#b45309', fontFamily: 'monospace' }}>
                      {totalJamiChiqim.toLocaleString()} so'm
                    </div>
                    <div style={{ fontSize: 10, color: '#64748b', marginTop: 4, lineHeight: 1.35 }}>
                      Admin oladi: {totalAdminFeeSum.toLocaleString()} ({currentStoreCommissionRate}%) + {courierFeeSum.toLocaleString()} + {systemFeeSum.toLocaleString()}
                    </div>
                  </div>

                  {/* Do'kon sof daromadi */}
                  <div style={{
                    background: 'linear-gradient(135deg, #ecfdf5, #ffffff)',
                    border: '1.5px solid #10b981',
                    borderRadius: 14,
                    padding: 13,
                    boxShadow: '0 2px 8px rgba(16, 185, 129, 0.12)'
                  }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#059669', textTransform: 'uppercase', marginBottom: 4 }}>
                      💰 Do'kon sof daromadi
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#047857', fontFamily: 'monospace' }}>
                      {storeNetProfit.toLocaleString()} so'm
                    </div>
                    <div style={{ fontSize: 10, color: '#059669', marginTop: 4, lineHeight: 1.35, fontWeight: 600 }}>
                      Do'konga qoladigan sof foyda
                    </div>
                  </div>
                </div>

                {/* Admin pulni olgani yoki olmagani haqida bosilmaydigan izohli tugma */}
                <div style={{
                  background: '#ffffff',
                  border: `1px solid ${isSettledToAdmin ? '#86efac' : '#cbd5e1'}`,
                  borderRadius: 14,
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                  boxShadow: '0 2px 6px rgba(0,0,0,0.02)',
                }}>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: isSettledToAdmin ? '#15803d' : '#0f172a' }}>
                      {isSettledToAdmin
                        ? "Admin ushbu kungi chiqim summasini qabul qilgan"
                        : totalOrdersCount > 0
                          ? "Admin kun yakunida chiqim summasini olib tasdiqlashi kutilmoqda"
                          : "Ushbu sanada yetkazilgan buyurtmalar mavjud emas"}
                    </div>
                    {isSettledToAdmin && daySettlement?.settledAt && (
                      <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
                        Tasdiqlangan vaqt: {new Date(daySettlement.settledAt).toLocaleString('uz-UZ')}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 14px',
                      borderRadius: 10,
                      border: isSettledToAdmin ? '1px solid #22c55e' : '1px solid #0ea5e9',
                      background: isSettledToAdmin ? '#dcfce7' : '#e0f2fe',
                      color: isSettledToAdmin ? '#15803d' : '#0284c7',
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'default',
                      opacity: 1,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {isSettledToAdmin ? (
                      <>
                        <CheckCircle2 size={15} /> Adminga berilgan
                      </>
                    ) : (
                      <>
                        <Clock size={15} /> Kutilmoqda
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* ORDER DETAILS LIST FOR THE SELECTED DAY */}
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 14, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
                <h4 style={{ margin: '0 0 10px 0', fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                  Yetkazilgan buyurtmalar ro'yxati ({reportOrders.length})
                </h4>

                {reportOrders.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '24px 10px', color: '#64748b', fontSize: 12 }}>
                    Ushbu kunda yetkazilgan buyurtmalar mavjud emas.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {reportOrders.map(ord => {
                      const { storeItemsPrice, adminFee, storeNet } = getOrderCommissionData(ord, session?.id);
                      const delivery = Number(ord.deliveryFee) || 0;
                      const systemFee = Number(ord.systemFee) || 0;
                      const orderInflow = storeItemsPrice + delivery + systemFee;
                      const isCard = ord.paymentMethod === 'card';

                      return (
                        <div
                          key={ord.id}
                          onClick={() => setSelectedOrderId(ord.id || null)}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                            padding: '10px 12px',
                            borderRadius: 12,
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            cursor: 'pointer'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontSize: 12, fontWeight: 800, color: '#0284c7', fontFamily: 'monospace' }}>
                                #{formatOrderId(ord)}
                              </span>
                              <span style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 4,
                                background: isCard ? 'rgba(147, 51, 234, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                                color: isCard ? '#9333ea' : '#059669'
                              }}>
                                {isCard ? '💳 Karta' : '💵 Naqd'}
                              </span>
                            </div>

                            <div style={{ fontSize: 14, fontWeight: 900, color: '#0284c7' }}>
                              Kirim: {orderInflow.toLocaleString()} so'm
                            </div>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b', borderTop: '1px dashed #e2e8f0', paddingTop: 4, flexWrap: 'wrap', gap: 4 }}>
                            <span>Chiqim: <strong style={{ color: '#d97706' }}>{adminFee.toLocaleString()} + {delivery.toLocaleString()}{systemFee > 0 ? ` + ${systemFee.toLocaleString()}` : ''}</strong></span>
                            <span>Sof foyda: <strong style={{ color: '#059669' }}>{storeNet.toLocaleString()}</strong></span>
                            <span style={{ fontSize: 10, color: '#94a3b8' }}>
                              {ord.createdAt ? new Date(ord.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>
          );
        })()}

        {/* TAB 4: DO'KON MA'LUMOTLARI & STATUS VAQTI */}
        {activeTab === 'profile' && (
          <div style={{ maxWidth: 800, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
            
            {/* RASMI PANORAMA */}
            <div style={{
              width: '100%',
              height: 220,
              borderRadius: 18,
              overflow: 'hidden',
              position: 'relative',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 16px rgba(0,0,0,0.06)'
            }}>
              <img
                src={panoramaImages[panoramaIndex % panoramaImages.length]}
                alt="Do'kon rasmi"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  transition: 'opacity 0.6s ease-in-out'
                }}
              />
              {panoramaImages.length > 1 && (
                <div style={{
                  position: 'absolute',
                  bottom: 12,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  gap: 6,
                  background: 'rgba(0, 0, 0, 0.4)',
                  padding: '4px 10px',
                  borderRadius: 20,
                  backdropFilter: 'blur(4px)'
                }}>
                  {panoramaImages.map((_, idx) => (
                    <div
                      key={idx}
                      style={{
                        width: (idx === (panoramaIndex % panoramaImages.length)) ? 18 : 6,
                        height: 6,
                        borderRadius: 3,
                        background: (idx === (panoramaIndex % panoramaImages.length)) ? '#38bdf8' : 'rgba(255,255,255,0.4)',
                        transition: 'all 0.3s ease'
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* 1-BLOK MA'LUMOTLARI */}
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 18, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>
                  <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>Nomi:</span>
                  <span style={{ color: '#0f172a', fontWeight: 800, fontSize: 15 }}>{storeDetails?.name || session?.name || '—'}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>
                  <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>egasi:</span>
                  <span style={{ color: '#334155', fontWeight: 700, fontSize: 14 }}>{storeDetails?.owner || session?.owner || '—'}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>
                  <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>tel:</span>
                  <span style={{ color: '#0284c7', fontWeight: 700, fontSize: 14, fontFamily: 'monospace' }}>{storeDetails?.phone || session?.phone || '—'}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>
                  <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>Manzili:</span>
                  <span style={{ color: '#334155', fontWeight: 600, fontSize: 13, textAlign: 'right' }}>{storeDetails?.address || '—'}</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>izoh:</span>
                  <div style={{ color: '#334155', fontSize: 13, whiteSpace: 'pre-wrap', background: '#f8fafc', padding: 10, borderRadius: 10, border: '1px solid #e2e8f0' }}>
                    {storeDetails?.comment || "Izoh mavjud emas"}
                  </div>
                </div>
              </div>
            </div>

            {/* 2-BLOK MA'LUMOTLARI */}
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 18, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>
                  <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>kodi:</span>
                  <span style={{ color: '#d97706', fontWeight: 800, fontSize: 14, fontFamily: 'monospace' }}>{storeDetails?.kodi || '—'}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>
                  <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>ID diapazoni:</span>
                  <span style={{ color: '#059669', fontWeight: 800, fontSize: 14, fontFamily: 'monospace' }}>
                    {(storeDetails?.idStart || storeDetails?.idStop) ? `${storeDetails.idStart || '00000'} - ${storeDetails.idStop || '00000'}` : '—'}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>list nomi:</span>
                  <span style={{ color: '#9333ea', fontWeight: 700, fontSize: 14 }}>{storeDetails?.listName || '—'}</span>
                </div>
              </div>
            </div>

            {/* 3-BLOK: ISH VAQTI VA TUGMALAR (MANTIQAN AVTOMATIK VA TAYMER BO'YICHA) */}
            {(() => {
              const formattedHours = formatHoursString(storeDetails?.hours);
              const is24Hours =
                timingInfo.hoursText === '24/7' ||
                formattedHours === '24/7' ||
                is24HoursValue(storeDetails?.hours);

              return (
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 18, boxShadow: '0 2px 6px rgba(0,0,0,0.02)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderBottom: is24Hours ? 'none' : '1px solid #f1f5f9',
                      paddingBottom: is24Hours ? 0 : 12,
                    }}>
                      <span style={{ color: '#64748b', fontSize: 13, fontWeight: 600 }}>ish vaqti:</span>
                      <span style={{ color: '#0284c7', fontWeight: 800, fontSize: 15, fontFamily: 'monospace' }}>
                        {formattedHours}
                      </span>
                    </div>

                    {!is24Hours && (
                      <>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                          <button
                            disabled={!timingInfo.canEarlyOpen}
                            onClick={() => handleSetManualStatus('open')}
                            title={
                              timingInfo.canEarlyOpen
                                ? "Ish vaqtigacha 1 soatdan kam vaqt qoldi. Do'konni ertaroq ochishingiz mumkin."
                                : "Ochilish vaqtiga 1 soatdan kam vaqt qolganda aktiv bo'ladi."
                            }
                            style={{
                              padding: '12px 14px',
                              borderRadius: 12,
                              fontWeight: 800,
                              fontSize: 13,
                              border: 'none',
                              cursor: timingInfo.canEarlyOpen ? 'pointer' : 'not-allowed',
                              background: timingInfo.canEarlyOpen
                                ? 'linear-gradient(135deg, #16a34a, #22c55e)'
                                : '#e2e8f0',
                              color: timingInfo.canEarlyOpen ? '#ffffff' : '#94a3b8',
                              opacity: timingInfo.canEarlyOpen ? 1 : 0.65,
                              boxShadow: timingInfo.canEarlyOpen ? '0 4px 12px rgba(34, 197, 94, 0.25)' : 'none',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6
                            }}
                          >
                            🟢 Oldinroq ochish
                          </button>

                          <button
                            disabled={!timingInfo.canEarlyClose}
                            onClick={() => handleSetManualStatus('closed')}
                            title={
                              timingInfo.canEarlyClose
                                ? "Yopilish vaqtiga 1 soatdan kam vaqt qoldi. Do'konni ertaroq yopishingiz mumkin."
                                : "Yopilish vaqtiga 1 soatdan kam vaqt qolganda aktiv bo'ladi."
                            }
                            style={{
                              padding: '12px 14px',
                              borderRadius: 12,
                              fontWeight: 800,
                              fontSize: 13,
                              border: 'none',
                              cursor: timingInfo.canEarlyClose ? 'pointer' : 'not-allowed',
                              background: timingInfo.canEarlyClose
                                ? 'linear-gradient(135deg, #dc2626, #ef4444)'
                                : '#e2e8f0',
                              color: timingInfo.canEarlyClose ? '#ffffff' : '#94a3b8',
                              opacity: timingInfo.canEarlyClose ? 1 : 0.65,
                              boxShadow: timingInfo.canEarlyClose ? '0 4px 12px rgba(239, 68, 68, 0.25)' : 'none',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6
                            }}
                          >
                            🔴 Oldinroq yopish
                          </button>
                        </div>

                        <div style={{ fontSize: 11, color: '#64748b', background: '#f8fafc', padding: '10px 12px', borderRadius: 10, border: '1px solid #e2e8f0', lineHeight: 1.5 }}>
                          💡 <strong>Avto ish rejim:</strong> Oldinroq ochish tugmasi ochilish vaqtiga 1 soatdan kam qolganda, Oldinroq yopish tugmasi yopilish vaqtiga 1 soatdan kam qolganda aktiv bo'ladi. Agar tugmalar bosilmasa, do'kon avtomatik belgilangan jadval bo'yicha ishlayveradi.
                        </div>
                      </>
                    )}

                    {storeDetails?.manualStatus && storeDetails.manualStatus !== 'auto' && (
                      <button
                        onClick={() => handleSetManualStatus('auto')}
                        style={{
                          width: '100%',
                          padding: '8px 12px',
                          borderRadius: 10,
                          fontWeight: 700,
                          fontSize: 12,
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer',
                          background: '#f1f5f9',
                          color: '#475569'
                        }}
                      >
                        🔄 Ish vaqti jadvaliga qaytarish (Avto)
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* NOTICE NOTE AT BOTTOM OF PROFILE */}
            <div style={{ padding: '12px 16px', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 12, color: '#dc2626', fontSize: 12, fontWeight: 700, textAlign: 'center', lineHeight: 1.4 }}>
              Biron bir ma'lumotni o'zgartirmoqchi bo'lsangiz Adminga murojaat qiling
            </div>

          </div>
        )}

      </div>

      {/* ORDER DETAILS MODAL */}
      {selectedOrder && (() => {
        const liveOrder = selectedOrder;
        const orderCat = getOrderCategory(liveOrder);
        const isCancelled = liveOrder.status === 'cancelled' || orderCat === 'cancelled';
        const isClosed = orderCat === 'yopilgan' || isCancelled;
        const isAwaitingPayment = liveOrder.paymentMethod === 'card' && liveOrder.status === 'awaiting_payment';
        const isAccepted = liveOrder.preparationStatus === 'preparing' || liveOrder.preparationStatus === 'ready';
        const isReady = liveOrder.preparationStatus === 'ready';

        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
            <div style={{ width: '100%', maxWidth: 460, maxHeight: '92vh', overflowY: 'auto', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 18, padding: 18, color: '#0f172a', boxShadow: '0 20px 40px rgba(0,0,0,0.15)' }}>
              
              <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 12, marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', margin: 0, fontFamily: 'monospace' }}>
                    Buyurtma ID #{liveOrder.id}
                  </h3>
                  <button
                    onClick={() => setSelectedOrderId(null)}
                    style={{ background: '#f1f5f9', border: 'none', color: '#64748b', borderRadius: '50%', width: 28, height: 28, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}
                  >
                    ✕
                  </button>
                </div>

                <div style={{ fontSize: 12, color: '#64748b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, background: '#f8fafc', padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                  <span>🕒 Vaqt: <strong style={{ color: '#0f172a' }}>{liveOrder.createdAt ? new Date(liveOrder.createdAt).toLocaleString('uz-UZ') : 'Hozirgina'}</strong></span>
                  <span>👤 Mijoz: <strong style={{ color: '#0284c7' }}>{liveOrder.userName || 'Mijoz'}</strong></span>
                  {(() => {
                    const courierText = liveOrder.courierName || liveOrder.courierUsername || (liveOrder.courierId ? 'Kuryer biriktirilgan' : null);
                    return (
                      <span>
                        🚴 Kuryer: <strong style={{ color: courierText ? '#059669' : '#d97706' }}>{courierText || 'qidirilmoqda'}</strong>
                        {liveOrder.courierPhone && (
                          <a href={`tel:${liveOrder.courierPhone}`} style={{ marginLeft: 6, color: '#0284c7', textDecoration: 'none', fontWeight: 700 }}>
                            📞 {liveOrder.courierPhone}
                          </a>
                        )}
                      </span>
                    );
                  })()}
                </div>
              </div>

              {/* KARTA TO'LOVI VA CHEKNI TASDIQLASH */}
              {liveOrder.paymentMethod === 'card' && (
                <div style={{
                  background: liveOrder.status === 'awaiting_payment' ? '#faf5ff' : isCancelled ? '#fef2f2' : '#f8fafc',
                  border: liveOrder.status === 'awaiting_payment' ? '1.5px solid #c084fc' : isCancelled ? '1.5px solid #fca5a5' : '1px solid #e2e8f0',
                  borderRadius: 14,
                  padding: 14,
                  marginBottom: 16,
                  boxShadow: liveOrder.status === 'awaiting_payment' ? '0 4px 12px rgba(192, 132, 252, 0.15)' : 'none'
                }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: isCancelled ? '#dc2626' : '#9333ea', marginBottom: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <CreditCard size={17} /> Karta orqali to'lov (Chek)
                    </span>
                    <span style={{
                      fontSize: 10,
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: 12,
                      background: liveOrder.status === 'awaiting_payment'
                        ? 'rgba(192, 132, 252, 0.2)'
                        : isCancelled
                        ? 'rgba(239, 68, 68, 0.15)'
                        : 'rgba(34, 197, 94, 0.15)',
                      color: liveOrder.status === 'awaiting_payment'
                        ? '#9333ea'
                        : isCancelled
                        ? '#dc2626'
                        : '#16a34a'
                    }}>
                      {liveOrder.status === 'awaiting_payment'
                        ? 'Tasdiqlash kutilmoqda'
                        : isCancelled
                        ? 'To\'lov rad etilgan (Bekor)'
                        : 'To\'lov tasdiqlangan'}
                    </span>
                  </div>

                  {liveOrder.receiptUrl ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div
                        onClick={() => setZoomImage(liveOrder.receiptUrl!)}
                        style={{
                          cursor: 'pointer',
                          textAlign: 'center',
                          background: '#0f172a',
                          padding: 10,
                          borderRadius: 10,
                          border: '1px solid #334155',
                          position: 'relative'
                        }}
                        title="Kattalashtirish uchun bosing"
                      >
                        <img
                          src={liveOrder.receiptUrl}
                          alt="To'lov cheki"
                          style={{ maxHeight: 180, maxWidth: '100%', objectFit: 'contain', borderRadius: 6, margin: '0 auto', display: 'block' }}
                        />
                        <div style={{ marginTop: 6, fontSize: 11, color: '#38bdf8', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                          🔍 Kattalashtirib ko'rish uchun bosing
                        </div>
                      </div>

                      {/* CHEKDA TEKSHIRILADIGAN ANIQ SUMMA BLOKI */}
                      {(() => {
                        const { storeItemsPrice, commRate, adminFee, storeNet } = getOrderCommissionData(liveOrder, session?.id);
                        const delivery = Number(liveOrder.deliveryFee) || 0;
                        const totalPaidByCustomer = Number(liveOrder.totalPrice) || (storeItemsPrice + delivery);

                        return (
                          <div style={{
                            background: '#ffffff',
                            border: '1.5px solid #d8b4fe',
                            borderRadius: 12,
                            padding: '12px 14px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                            boxShadow: '0 2px 8px rgba(147, 51, 234, 0.08)'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px dashed #e9d5ff', paddingBottom: 8 }}>
                              <span style={{ fontSize: 12, fontWeight: 800, color: '#6b21a8' }}>
                                💳 Chekda kutilayotgan summa (Jami):
                              </span>
                              <span style={{ fontSize: 18, fontWeight: 900, color: '#9333ea', fontFamily: 'monospace' }}>
                                {totalPaidByCustomer.toLocaleString()} so'm
                              </span>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#475569' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>🛍️ Mahsulotlar (Do'kon hisobi):</span>
                                <strong style={{ color: '#0f172a' }}>{storeItemsPrice.toLocaleString()} so'm</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>🛵 Yetkazib berish (Kuryer hisobi):</span>
                                <strong style={{ color: '#0284c7' }}>{delivery.toLocaleString()} so'm</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #f1f5f9', paddingTop: 4 }}>
                                <span>👑 Admin ulushi ({commRate}%):</span>
                                <strong style={{ color: '#d97706' }}>{adminFee.toLocaleString()} so'm</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span>💰 Do'kon sof daromadi:</span>
                                <strong style={{ color: '#059669' }}>{storeNet.toLocaleString()} so'm</strong>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Store Action Buttons for Card Payment */}
                      {liveOrder.status === 'awaiting_payment' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                          <div style={{ fontSize: 11, color: '#64748b', lineHeight: 1.4 }}>
                            Mijoz yuklagan chekni tekshiring. To'lov to'g'ri bo'lsa, tasdiqlang — buyurtma darhol kuryerlarga yuboriladi.
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <button
                              onClick={async () => {
                                try {
                                  toast.loading("To'lov tasdiqlanmoqda...", { id: 'confirmPay' });
                                  await updateOrderStatus(liveOrder.id!, 'pending');
                                  await updateOrderReceipt(liveOrder.id!, 'read');
                                  toast.dismiss('confirmPay');
                                  toast.success("✅ To'lov tasdiqlandi va kuryerlarga yuborildi!");
                                  setAllOrders(prev => prev.map(o => o.id === liveOrder.id ? { ...o, status: 'pending', receiptStatus: 'read' } : o));
                                } catch (err) {
                                  console.error(err);
                                  toast.dismiss('confirmPay');
                                  toast.error("Xatolik yuz berdi");
                                }
                              }}
                              style={{
                                padding: '10px 12px',
                                background: 'linear-gradient(135deg, #16a34a, #22c55e)',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: 8,
                                fontWeight: 800,
                                fontSize: 12,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                boxShadow: '0 3px 8px rgba(34,197,94,0.3)'
                              }}
                            >
                              ✅ To'lovni tasdiqlash
                            </button>

                            <button
                              onClick={async () => {
                                try {
                                  toast.loading("To'lov rad etilmoqda...", { id: 'rejectPay' });
                                  await updateOrderStatus(liveOrder.id!, 'cancelled');
                                  await updateOrderReceipt(liveOrder.id!, 'read');
                                  toast.dismiss('rejectPay');
                                  toast.error("❌ To'lov rad etildi va buyurtma bekor qilindi!");
                                  setAllOrders(prev => prev.map(o => o.id === liveOrder.id ? { ...o, status: 'cancelled', receiptStatus: 'read' } : o));
                                } catch (err) {
                                  console.error(err);
                                  toast.dismiss('rejectPay');
                                  toast.error("Xatolik yuz berdi");
                                }
                              }}
                              style={{
                                padding: '10px 12px',
                                background: '#fee2e2',
                                color: '#dc2626',
                                border: '1px solid #fca5a5',
                                borderRadius: 8,
                                fontWeight: 800,
                                fontSize: 12,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6
                              }}
                            >
                              ❌ Rad etish
                            </button>
                          </div>
                        </div>
                      )}

                      {liveOrder.status !== 'awaiting_payment' && !isCancelled && (
                        <div style={{ background: 'rgba(34,197,94,0.12)', color: '#16a34a', padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, textAlign: 'center', border: '1px solid rgba(34,197,94,0.25)' }}>
                          ✅ To'lov cheki tasdiqlangan
                        </div>
                      )}

                      {isCancelled && (
                        <div style={{ background: 'rgba(239,68,68,0.12)', color: '#dc2626', padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 700, textAlign: 'center', border: '1px solid rgba(239,68,68,0.25)' }}>
                          ❌ To'lov rad etilgan va buyurtma bekor qilingan
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: '#64748b', fontStyle: 'italic', background: '#ffffff', padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', textAlign: 'center' }}>
                      To'lov cheki rasmi yuklanmagan
                    </div>
                  )}
                </div>
              )}

              {/* MAHSULOTLAR RO'YXATI */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 14, padding: 12, marginBottom: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#0284c7', marginBottom: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>Mahsulotlar ro'yxati</span>
                  <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>({liveOrder.items?.length || 0} ta mahsulot)</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {liveOrder.items?.map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: 10,
                        padding: 10,
                        display: 'flex',
                        gap: 12,
                        alignItems: 'center'
                      }}
                    >
                      <div
                        onClick={() => setZoomImage(item.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400')}
                        style={{ position: 'relative', cursor: 'pointer', flexShrink: 0 }}
                        title="Rasmni kattalashtirish"
                      >
                        <img
                          src={item.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=120'}
                          alt={item.name}
                          style={{ width: 56, height: 56, borderRadius: 8, objectFit: 'cover', border: '1px solid #e2e8f0' }}
                        />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', wordBreak: 'break-word', lineHeight: 1.3 }}>
                          {item.name}
                        </div>
                        
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                          {item.categoryName || (item.type && item.type !== 'ovqat' && item.type !== 'ichimlik' && item.type !== 'desert' ? item.type : "Toifa ko'rsatilmagan")}
                        </div>

                        <div style={{ fontSize: 12, fontWeight: 700, color: '#0284c7', marginTop: 4, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span>{item.price?.toLocaleString()} so'm</span>
                          <span style={{ color: '#64748b' }}>x{item.quantity}</span>
                          <span style={{ color: '#059669', fontWeight: 800 }}>{((item.price || 0) * (item.quantity || 1)).toLocaleString()} so'm</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* TUGMALAR - Real holat (faol yoki yopilgan bo'lsa ham tugmalarning bosilgan/bosilmagan holati boricha ko'rinadi) */}
              {!isClosed ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                  {isAwaitingPayment && (
                    <div style={{
                      padding: '8px 12px',
                      background: 'rgba(147, 51, 234, 0.08)',
                      border: '1px solid rgba(147, 51, 234, 0.25)',
                      borderRadius: 8,
                      fontSize: 12,
                      color: '#9333ea',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}>
                      ⚠️ <span>Karta to'lovi tasdiqlanmaguncha buyurtmani qabul qilib bo'lmaydi. Yuqoridagi <strong>"✅ To'lovni tasdiqlash"</strong> tugmasini bosing.</span>
                    </div>
                  )}

                  <button
                    disabled={isAccepted || isAwaitingPayment}
                    onClick={() => {
                      if (isAwaitingPayment) {
                        toast.error("Iltimos, avval to'lov chekini tekshirib tasdiqlang!");
                        return;
                      }
                      if (!isAccepted) {
                        handleSetPrepStatus(liveOrder.id!, 'preparing');
                      }
                    }}
                    title={isAwaitingPayment ? "Avval to'lovni tasdiqlashingiz kerak" : undefined}
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: 10,
                      fontWeight: 800,
                      fontSize: 14,
                      border: 'none',
                      cursor: (isAccepted || isAwaitingPayment) ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      background: isAccepted
                        ? '#0284c7'
                        : isAwaitingPayment
                        ? '#cbd5e1'
                        : 'linear-gradient(135deg, #0284c7, #2563eb)',
                      color: isAwaitingPayment ? '#64748b' : '#ffffff',
                      opacity: (isAccepted || isAwaitingPayment) ? 0.75 : 1,
                      boxShadow: (!isAccepted && !isAwaitingPayment) ? '0 4px 12px rgba(2,132,199,0.25)' : 'none'
                    }}
                  >
                    {isAccepted ? '✓ Qabul qilindi' : isAwaitingPayment ? '🔒 To\'lov tasdiqlanishi kutilmoqda' : 'Qabul qilindi'}
                  </button>

                  <button
                    disabled={!isAccepted || isReady}
                    onClick={() => {
                      if (!isAccepted || isReady) return;
                      if (liveOrder.paymentMethod === 'cash') {
                        setCashConfirmOrderId(liveOrder.id || null);
                      } else {
                        handleSetPrepStatus(liveOrder.id!, 'ready');
                      }
                    }}
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: 10,
                      fontWeight: 800,
                      fontSize: 14,
                      border: 'none',
                      cursor: (!isAccepted || isReady) ? 'default' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      background: isReady
                        ? '#16a34a'
                        : isAccepted
                        ? 'linear-gradient(135deg, #22c55e, #16a34a)'
                        : '#e2e8f0',
                      color: isAccepted ? '#ffffff' : '#64748b',
                      opacity: (!isAccepted || isReady) ? (isReady ? 0.9 : 0.5) : 1,
                      boxShadow: (isAccepted && !isReady) ? '0 4px 12px rgba(34,197,94,0.25)' : 'none'
                    }}
                  >
                    {isReady ? '✓ Tayyor' : 'Tayyor'}
                  </button>
                </div>
              ) : !isCancelled ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                  <div style={{
                    padding: '10px 14px',
                    background: liveOrder.status === 'delivered' ? 'rgba(34, 197, 94, 0.1)' : 'rgba(14, 165, 233, 0.1)',
                    border: liveOrder.status === 'delivered' ? '1.5px solid rgba(34, 197, 94, 0.35)' : '1.5px solid rgba(14, 165, 233, 0.35)',
                    borderRadius: 12,
                    color: liveOrder.status === 'delivered' ? '#15803d' : '#0369a1',
                    fontSize: 13,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}>
                    {liveOrder.status === 'delivered' ? '✅' : '🚴'}
                    <span>
                      {liveOrder.status === 'delivered'
                        ? 'Buyurtma mijozga yetkazib berildi (Yopilgan).'
                        : 'Buyurtmani kuryer olib ketdi (Yetkazilmoqda).'}
                    </span>
                  </div>

                  <button
                    disabled
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: 10,
                      fontWeight: 800,
                      fontSize: 14,
                      border: 'none',
                      cursor: 'not-allowed',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      background: isAccepted ? '#0284c7' : '#e2e8f0',
                      color: isAccepted ? '#ffffff' : '#64748b',
                      opacity: 0.78
                    }}
                  >
                    {isAccepted ? '✓ Qabul qilindi' : 'Qabul qilinmagan'}
                  </button>

                  <button
                    disabled
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: 10,
                      fontWeight: 800,
                      fontSize: 14,
                      border: 'none',
                      cursor: 'not-allowed',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      background: isReady ? '#16a34a' : '#e2e8f0',
                      color: isReady ? '#ffffff' : '#64748b',
                      opacity: 0.82
                    }}
                  >
                    {isReady ? '✓ Tayyor' : 'Tayyor belgilanmagan'}
                  </button>
                </div>
              ) : null}

              {/* BEKOR QILINGAN BUYURTMA XABARI */}
              {isCancelled && (
                <div style={{
                  padding: '12px 14px',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1.5px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: 12,
                  marginBottom: 16,
                  color: '#dc2626',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}>
                  ❌ <span>Ushbu buyurtma bekor qilingan (To'lov rad etilgan yoki buyurtma bekor qilingan).</span>
                </div>
              )}

              {/* Total Price & Close */}
              {(() => {
                const { storeItemsPrice, commRate, adminFee } = getOrderCommissionData(liveOrder, session?.id);
                const delivery = Number(liveOrder.deliveryFee) || 0;
                const totalPaidByCustomer = Number(liveOrder.totalPrice) || (storeItemsPrice + delivery);

                return (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12, borderTop: '1px solid #e2e8f0', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>Jami to'lov (Yetkazib berish bilan):</div>
                      <div style={{ fontSize: 18, fontWeight: 900, color: '#059669' }}>
                        {totalPaidByCustomer.toLocaleString()} so'm
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 2, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span>Do'kon: <strong style={{ color: '#0f172a' }}>{storeItemsPrice.toLocaleString()}</strong></span>
                        <span>•</span>
                        <span>Yetkazish: <strong style={{ color: '#0284c7' }}>{delivery.toLocaleString()}</strong></span>
                        <span>•</span>
                        <span>Admin({commRate}%): <strong style={{ color: '#d97706' }}>{adminFee.toLocaleString()}</strong></span>
                      </div>
                    </div>

                    <button
                      onClick={() => setSelectedOrderId(null)}
                      style={{
                        background: '#f1f5f9',
                        color: '#475569',
                        border: '1px solid #cbd5e1',
                        padding: '8px 16px',
                        borderRadius: 8,
                        fontWeight: 700,
                        fontSize: 12,
                        cursor: 'pointer'
                      }}
                    >
                      Yopish
                    </button>
                  </div>
                );
              })()}

            </div>
          </div>
        );
      })()}

      {/* FULLSCREEN IMAGE OVERLAY */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.85)',
            zIndex: 2000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16
          }}
        >
          <div style={{ position: 'relative', maxWidth: '95vw', maxHeight: '95vh', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <img
              src={zoomImage}
              alt="Mahsulot rasmi"
              style={{ maxWidth: '100%', maxHeight: '85vh', borderRadius: 12, objectFit: 'contain', boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}
            />
            <button
              onClick={() => setZoomImage(null)}
              style={{
                marginTop: 14,
                background: '#ef4444',
                color: '#fff',
                border: 'none',
                padding: '8px 20px',
                borderRadius: 20,
                fontWeight: 800,
                fontSize: 13,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(239,68,68,0.3)'
              }}
            >
              ✕ Yopish
            </button>
          </div>
        </div>
      )}

      {/* Store Product Detail Modal */}
      {selectedProductModal && (
        <StoreProductDetailModal
          product={selectedProductModal}
          onClose={() => setSelectedProductModal(null)}
          onRefresh={refreshStoreProducts}
        />
      )}

      {/* Cash Payment Confirmation Modal for Store */}
      {cashConfirmModalOrder && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setCashConfirmOrderId(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: 20,
              width: '100%',
              maxWidth: 380,
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
              overflow: 'hidden',
              border: '1px solid #e2e8f0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{
              background: 'linear-gradient(135deg, #fef3c7, #fde68a)',
              padding: '20px 20px 16px',
              textAlign: 'center',
              borderBottom: '1px solid #fcd34d',
              position: 'relative'
            }}>
              <button
                type="button"
                onClick={() => setCashConfirmOrderId(null)}
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  background: 'rgba(255,255,255,0.7)',
                  border: 'none',
                  borderRadius: '50%',
                  width: 28,
                  height: 28,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#78350f'
                }}
              >
                <X size={16} />
              </button>

              <div style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                background: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 28,
                margin: '0 auto 12px',
                boxShadow: '0 4px 12px rgba(217, 119, 6, 0.15)',
                border: '2px solid #f59e0b'
              }}>
                💵
              </div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#92400e' }}>
                Naqd pulni qabul qilish
              </h3>
              <div style={{ fontSize: 12, color: '#b45309', marginTop: 4, fontWeight: 600 }}>
                Buyurtma: #{formatOrderId(cashConfirmModalOrder)}
              </div>
            </div>

            {/* Body */}
            <div style={{ padding: '20px', textAlign: 'center' }}>
              {(() => {
                const storeItemsPrice = getOrderStoreItemsPrice(cashConfirmModalOrder, session?.id);
                const deliveryFee = Number(cashConfirmModalOrder.deliveryFee) || 0;
                const fullTotalAmount = Number(cashConfirmModalOrder.totalPrice) || (storeItemsPrice + deliveryFee);
                const formattedAmount = `${fullTotalAmount.toLocaleString('ru-RU')} so'm`;

                return (
                  <>
                    <p style={{
                      fontSize: 16,
                      fontWeight: 700,
                      color: '#1e293b',
                      margin: '0 0 8px',
                      lineHeight: 1.4
                    }}>
                      Kuryerdan to'liq summa: <span style={{ color: '#059669', fontWeight: 900 }}>{formattedAmount}</span> qabul qiling
                    </p>
                    
                    <p style={{
                      fontSize: 12,
                      color: '#64748b',
                      margin: '0 0 20px',
                      lineHeight: 1.45
                    }}>
                      Kuryerdan to'liq naqd pul olinganini tasdiqlagan holda buyurtma "Tayyor" holatiga o'tkaziladi. Mijoz to'lagan to'liq summa do'konga tushadi, keyin admin hisob-kitob qiladi.
                    </p>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <button
                        type="button"
                        onClick={async () => {
                          const orderId = cashConfirmModalOrder.id!;
                          setCashConfirmOrderId(null);
                          await handleSetPrepStatus(orderId, 'ready');
                        }}
                        style={{
                          width: '100%',
                          padding: '14px 16px',
                          borderRadius: 12,
                          background: 'linear-gradient(135deg, #16a34a, #15803d)',
                          color: '#ffffff',
                          fontSize: 15,
                          fontWeight: 800,
                          border: 'none',
                          cursor: 'pointer',
                          boxShadow: '0 4px 14px rgba(22, 163, 74, 0.35)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                        }}
                      >
                        <span>✓</span> {formattedAmount} to'liq olindi
                      </button>

                      <button
                        type="button"
                        onClick={() => setCashConfirmOrderId(null)}
                        style={{
                          width: '100%',
                          padding: '10px 16px',
                          borderRadius: 10,
                          background: '#f1f5f9',
                          color: '#64748b',
                          fontSize: 13,
                          fontWeight: 700,
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer',
                        }}
                      >
                        Bekor qilish
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default StorePage;
