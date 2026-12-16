import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapPin, LogOut, Package, CheckCircle, Clock, Navigation, Store as StoreIcon, Bike,
  Phone, MessageSquare, X, ExternalLink, Send, ChevronRight, AlertCircle, RefreshCw,
  Search, ShoppingBag, Info, User, BarChart2, Wallet, CheckCircle2, Image as ImageIcon, Loader2, Star, Calendar, Check
} from 'lucide-react';
import { ensureAuth } from '../firebase/auth';
import {
  subscribeAllOrders, getOrderById, updateOrderStatus, getStores,
  subscribeToChats, subscribeToMessages, markChatRead, sendMessage,
  subscribeCourierUser, subscribeStores,
  subscribeAdminSettings, subscribeCourierSettlements, confirmCourierSettlement,
  resolveOrderCreatedAt, toSafeDate
} from '../firebase/firestore';
import { uploadChatImage } from '../firebase/storage';
import { Order, CourierSession, Store as StoreType, Message, TransportType, AdminSettings, CourierSettlement } from '../types';
import { formatOrderId, getOrderStoreItemsPrice } from '../utils/orderUtils';
import { playOrderNotificationSound, stopOrderNotificationSound } from '../utils/audioAlert';
import { isCourierEligibleForStore, getTransportIcon } from '../utils/transportUtils';
import {
  sendOrderSystemNotification,
  requestNotificationPermission
} from '../utils/notificationHelper';
import { SlideToConfirm } from '../components/SlideToConfirm';
import toast from 'react-hot-toast';

const toDateKey = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const UZ_MONTHS_SHORT = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'
];

const formatDateKeyDisplay = (dateKey: string): string => {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return `${d}-${UZ_MONTHS_SHORT[m - 1] || ''}, ${y}`;
};

const YANDEX_API_KEY = 'ada6b1c6-e5b3-4316-a8f4-61ff91cdb1e2';

type YMap = any;

const getDistance = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const formatShortDateTime = (d?: Date | any): string => {
  if (!d) return '—';
  let dateObj: Date;
  if (d instanceof Date) {
    dateObj = d;
  } else if (typeof d?.toDate === 'function') {
    dateObj = d.toDate();
  } else if (typeof d?.seconds === 'number') {
    dateObj = new Date(d.seconds * 1000);
  } else {
    dateObj = new Date(d);
  }
  if (isNaN(dateObj.getTime())) return '—';
  const yy = String(dateObj.getFullYear()).slice(-2);
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const min = String(dateObj.getMinutes()).padStart(2, '0');
  return `${yy}.${mm}.${dd}-${hh}.${min}`;
};

const StorePanoramaCarousel: React.FC<{ store: StoreType }> = ({ store }) => {
  const [currentIndex, setCurrentIndex] = useState(0);

  // Collect all available images for the store
  const rawImages = [
    ...(store.images && store.images.length > 0 ? store.images : []),
    ...(store.imageUrl ? [store.imageUrl] : [])
  ].filter(Boolean);

  // Fallback store / restaurant interior & exterior panorama photos if none provided
  const images = rawImages.length > 0 ? rawImages : [
    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80'
  ];

  useEffect(() => {
    if (images.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % images.length);
    }, 2000); // Rotates every 2 seconds as requested

    return () => clearInterval(interval);
  }, [images.length]);

  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', marginBottom: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>🖼️</span> Do'kon rasmlari (Panaroma)
        </div>
        <div style={{ fontSize: 11, color: '#0284c7', fontWeight: 700, background: '#e0f2fe', padding: '2px 8px', borderRadius: 10 }}>
          ⚡ 2s panaroma
        </div>
      </div>

      <div style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '16 / 9',
        borderRadius: 14,
        overflow: 'hidden',
        border: '1px solid #cbd5e1',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
        background: '#e2e8f0'
      }}>
        <img
          src={images[currentIndex]}
          alt={`${store.name} panorama ${currentIndex + 1}`}
          onError={(e) => {
            const img = e.currentTarget as HTMLImageElement;
            const fallback = 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80';
            if (img.src !== fallback) img.src = fallback;
          }}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transition: 'opacity 0.6s ease-in-out, transform 2s ease-out',
            transform: 'scale(1.03)'
          }}
        />

        {/* Counter Badge */}
        <div style={{
          position: 'absolute',
          top: 8,
          right: 8,
          background: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(4px)',
          color: '#ffffff',
          fontSize: 11,
          fontWeight: 800,
          padding: '3px 8px',
          borderRadius: 8,
          border: '1px solid rgba(255, 255, 255, 0.2)'
        }}>
          {currentIndex + 1} / {images.length}
        </div>

        {/* Bottom Dot Indicators */}
        <div style={{
          position: 'absolute',
          bottom: 8,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          gap: 6,
          background: 'rgba(0, 0, 0, 0.4)',
          padding: '4px 8px',
          borderRadius: 12,
          backdropFilter: 'blur(4px)'
        }}>
          {images.map((_, idx) => (
            <div
              key={idx}
              onClick={() => setCurrentIndex(idx)}
              style={{
                width: idx === currentIndex ? 16 : 6,
                height: 6,
                borderRadius: 3,
                background: idx === currentIndex ? '#38bdf8' : 'rgba(255, 255, 255, 0.5)',
                transition: 'all 0.3s ease',
                cursor: 'pointer'
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

const getStoreForOrder = (order: Order | null | undefined, storesList: StoreType[]): StoreType | null => {
  if (!order) return null;

  // 1. Direct match by storeId on order
  if (order.storeId) {
    const s = storesList.find(st => st.id === order.storeId);
    if (s) return s;
  }

  // 2. Direct match by storeName on order
  if (order.storeName) {
    const s = storesList.find(st => st.name?.toLowerCase().trim() === order.storeName?.toLowerCase().trim());
    if (s) return s;
  }

  // 3. Match by item.storeId on order items
  for (const item of order.items || []) {
    if (item.storeId) {
      const s = storesList.find(st => st.id === item.storeId);
      if (s) return s;
    }
  }

  return null;
};

const CourierPage: React.FC = () => {
  const navigate = useNavigate();
  const [session, setSession] = useState<CourierSession | null>(null);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [stores, setStores] = useState<StoreType[]>([]);
  const [courierLocation, setCourierLocation] = useState<{ lat: number; lng: number } | null>(null);
  
  // Navigation
  const [mainTab, setMainTab] = useState<'orders' | 'stores' | 'reports' | 'chat'>('orders');
  const [reportPeriod, setReportPeriod] = useState<'today' | 'yesterday' | '7days' | '30days' | 'all' | 'custom'>('today');
  const [selectedReportDateKey, setSelectedReportDateKey] = useState<string>(() => toDateKey(new Date()));
  const [adminSettings, setAdminSettings] = useState<AdminSettings | null>(null);
  const [courierSettlements, setCourierSettlements] = useState<CourierSettlement[]>([]);
  const [confirmingSettlementDate, setConfirmingSettlementDate] = useState<string | null>(null);
  const [orderFilter, setOrderFilter] = useState<'all' | 'yangi' | 'faol' | 'yetkazilgan' | 'bekor'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedStore, setSelectedStore] = useState<StoreType | null>(null);

  // Chat state
  const [showChat, setShowChat] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedChatFile, setSelectedChatFile] = useState<File | null>(null);
  const [chatPreviewUrl, setChatPreviewUrl] = useState<string | null>(null);
  const [chatUploading, setChatUploading] = useState(false);
  const chatFileInputRef = useRef<HTMLInputElement>(null);

  const prevUnreadCount = useRef(0);
  const orderMapRef = useRef<HTMLDivElement>(null);
  const chatMessagesEndRef = useRef<HTMLDivElement>(null);
  const ymapMain = useRef<YMap | null>(null);
  const mapLoaded = useRef(false);

  // Auto-request notification permission on mount
  useEffect(() => {
    requestNotificationPermission();
  }, []);

  // Location request
  const requestLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => {
          setCourierLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          toast.success("Joylashuv yangilandi 📍");
        },
        err => console.warn('Location error:', err),
        { enableHighAccuracy: true }
      );
    }
  };

  // Audio alert helper for 30-second new order notification
  const stopOrderAlert = () => {
    stopOrderNotificationSound();
  };

  const play30SecOrderAlert = () => {
    playOrderNotificationSound(30);
  };

  const [newOrderAlertId, setNewOrderAlertId] = useState<string | null>(null);
  const prevOrderIdsRef = useRef<Set<string> | null>(null);

  const selectedOrder = useMemo(
    () => (selectedOrderId ? allOrders.find(o => o.id === selectedOrderId) || null : null),
    [allOrders, selectedOrderId]
  );
  const newOrderAlert = useMemo(
    () => (newOrderAlertId ? allOrders.find(o => o.id === newOrderAlertId) || null : null),
    [allOrders, newOrderAlertId]
  );

  // Subscribe to Stores, AdminSettings & CourierSettlements in real time
  useEffect(() => {
    const unsubStores = subscribeStores(setStores);
    const unsubAdmin = subscribeAdminSettings(setAdminSettings);
    const unsubSettlements = subscribeCourierSettlements(setCourierSettlements);
    return () => {
      unsubStores();
      unsubAdmin();
      unsubSettlements();
    };
  }, []);

  // Check courier session & load base data
  useEffect(() => {
    const saved = localStorage.getItem('courierSession');
    if (!saved) {
      navigate('/');
      return;
    }
    const s: CourierSession = JSON.parse(saved);
    setSession(s);

    // Request GPS
    requestLocation();
  }, [navigate]);

  // Subscribe to courier profile updates (e.g. avatarUrl uploaded by Admin, transportType, isPro)
  useEffect(() => {
    if (!session?.id) return;
    const unsub = subscribeCourierUser(session.id, (courierData) => {
      if (courierData) {
        setSession(prev => {
          if (!prev) return prev;
          const updated: CourierSession = {
            ...prev,
            name: courierData.name || prev.name,
            username: courierData.username || prev.username,
            avatarUrl: courierData.avatarUrl,
            transportType: (courierData.transportType as TransportType) || prev.transportType || 'Moto',
            isPro: Boolean(courierData.isPro),
          };
          try {
            localStorage.setItem('courierSession', JSON.stringify(updated));
          } catch {
            // ignore storage errors
          }
          return updated;
        });
      }
    });
    return () => unsub();
  }, [session?.id]);

  // Subscribe to chat notifications
  useEffect(() => {
    if (!session) return;
    const unsubChats = subscribeToChats((chats) => {
      const myChat = chats.find(c => c.userId === session.id);
      if (myChat) {
        const currentUnread = myChat.unreadCountUser || 0;
        setUnreadCount(currentUnread);
        
        if (currentUnread > prevUnreadCount.current) {
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('Yangi xabar (Admin CHAT)', { body: 'Admindan yangi xabar keldi!' });
          }
        }
        prevUnreadCount.current = currentUnread;
      }
    });
    return () => unsubChats();
  }, [session]);

  // Subscribe to chat messages
  useEffect(() => {
    if (showChat && session) {
      markChatRead(session.id, 'user');
      const unsub = subscribeToMessages(session.id, (msgs) => setMessages(msgs));
      return () => unsub();
    }
  }, [showChat, session]);

  // Scroll chat to bottom
  useEffect(() => {
    if (showChat) {
      chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, showChat]);

  // Load Leaflet & Yandex Maps script
  useEffect(() => {
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }
    if (!document.getElementById('leaflet-js')) {
      const script = document.createElement('script');
      script.id = 'leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      document.head.appendChild(script);
    }

    if (!mapLoaded.current) {
      mapLoaded.current = true;
      const script = document.createElement('script');
      script.src = `https://api-maps.yandex.ru/v3/?apikey=${YANDEX_API_KEY}&lang=uz_UZ`;
      script.async = true;
      document.head.appendChild(script);
    }
  }, []);

  // Keep stores ref synced for notification callbacks
  const storesRef = useRef<StoreType[]>([]);
  useEffect(() => {
    storesRef.current = stores;
  }, [stores]);

  // Subscribe to all orders in real-time with 30-second alert on new orders
  useEffect(() => {
    if (!session) return;

    let active = true;
    let unsub: (() => void) | undefined;

    (async () => {
      await ensureAuth();
      if (!active) return;

      unsub = subscribeAllOrders(rawOrders => {
        // Exclude purged orders and card payment orders awaiting admin receipt approval
        const orders = rawOrders.filter(o => o.status !== 'purged' && o.status !== 'awaiting_payment');

        // Check if new orders arrived (after initial load)
        if (prevOrderIdsRef.current !== null) {
          const existing = prevOrderIdsRef.current;
          const brandNew = orders.filter(o => o.id && !existing.has(o.id));
          
          // Find if there is a new pending or assigned order matching this courier's transport type
          const courierTransport = (session.transportType as TransportType) || 'Moto';
          const courierHasActive = orders.some(
            ord => ord.courierId === session.id && (ord.status === 'accepted' || ord.status === 'picked_up')
          );
          const newCourierOrder = brandNew.find(o => {
            if (o.courierId === session.id) return true;
            if (o.status === 'pending') {
              if (!session.isPro && courierHasActive) return false;
              if (session.isPro) return true;
              const orderStore = getStoreForOrder(o, storesRef.current);
              return isCourierEligibleForStore(orderStore, courierTransport, Boolean(session.isPro));
            }
            return false;
          });

          if (newCourierOrder && newCourierOrder.id) {
            setNewOrderAlertId(newCourierOrder.id);
            play30SecOrderAlert();

            const orderNum = formatOrderId(newCourierOrder);
            const storeLabel = newCourierOrder.storeName || "Do'kon";
            const clientAddress = newCourierOrder.userLocation?.address || newCourierOrder.address || 'Manzil';
            const priceStr = (Number(newCourierOrder.totalPrice) || 0).toLocaleString('ru-RU');

            sendOrderSystemNotification({
              title: "🚴 Yangi buyurtma keldi!",
              body: `Buyurtma #${orderNum} | ${storeLabel} ➔ ${clientAddress} (${priceStr} so'm)`,
              orderId: newCourierOrder.id,
              url: '/courierpage',
              soundDuration: 30
            });
          }
        }

        prevOrderIdsRef.current = new Set(orders.map(o => o.id).filter((id): id is string => Boolean(id)));
        setAllOrders(orders);
      });
    })();

    return () => {
      active = false;
      if (typeof unsub === 'function') unsub();
    };
  }, [session]);

  // Render map inside selected order modal (Leaflet based for 100% reliable rendering)
  useEffect(() => {
    if (!selectedOrder) return;

    let timer: any = null;

    const initMap = () => {
      if (!orderMapRef.current) return;
      const L = (window as any).L;
      if (!L) {
        timer = setTimeout(initMap, 150);
        return;
      }

      if (ymapMain.current) {
        try {
          if (typeof ymapMain.current.remove === 'function') ymapMain.current.remove();
          else if (typeof ymapMain.current.destroy === 'function') ymapMain.current.destroy();
        } catch (err) { console.warn('Map cleanup:', err); }
        ymapMain.current = null;
      }

      const { lat, lng } = selectedOrder.userLocation || {};
      if (!lat || !lng) return;

      const map = L.map(orderMapRef.current).setView([lat, lng], 15);

      L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        attribution: '© Google Maps'
      }).addTo(map);

      const createCustomIcon = (emoji: string, bg: string = '#0284c7') => {
        return L.divIcon({
          className: 'custom-leaflet-marker',
          html: `<div style="
            background: ${bg};
            color: white;
            width: 36px;
            height: 36px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 20px;
            border: 2px solid white;
            box-shadow: 0 4px 12px rgba(0,0,0,0.4);
          ">${emoji}</div>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
          popupAnchor: [0, -18]
        });
      };

      // 1. Customer Marker (📍)
      const customerIcon = createCustomIcon('📍', '#ef4444');
      const customerMarker = L.marker([lat, lng], { icon: customerIcon }).addTo(map);
      customerMarker.bindPopup(`<b>📍 Mijoz: ${selectedOrder.userName}</b><br/>${selectedOrder.userLocation.address || 'Yetkazish manzili'}`).openPopup();

      // 2. Courier Marker (🚴) if available
      if (courierLocation) {
        const courierIcon = createCustomIcon('🚴', '#22c55e');
        const courierMarker = L.marker([courierLocation.lat, courierLocation.lng], { icon: courierIcon }).addTo(map);
        courierMarker.bindPopup(`<b>🚴 Sizning joylashuvingiz (Kuryer)</b>`);

        const bounds = L.latLngBounds([
          [lat, lng],
          [courierLocation.lat, courierLocation.lng]
        ]);
        map.fitBounds(bounds, { padding: [35, 35] });
      }

      // 3. Store Markers (🏪)
      stores.forEach(store => {
        if (store.location?.lat && store.location?.lng) {
          const storeIcon = createCustomIcon('🏪', '#0ea5e9');
          const storeMarker = L.marker([store.location.lat, store.location.lng], { icon: storeIcon }).addTo(map);
          storeMarker.bindPopup(`<b>🏪 Do'kon: ${store.name}</b><br/>${store.address}`);
        }
      });

      ymapMain.current = map;
    };

    timer = setTimeout(initMap, 100);

    return () => {
      if (timer) clearTimeout(timer);
      if (ymapMain.current) {
        try {
          if (typeof ymapMain.current.remove === 'function') ymapMain.current.remove();
          else if (typeof ymapMain.current.destroy === 'function') ymapMain.current.destroy();
        } catch (e) {
          console.debug(e);
        }
        ymapMain.current = null;
      }
    };
  }, [selectedOrder, stores, courierLocation]);

  const handleLogout = () => {
    localStorage.removeItem('courierSession');
    navigate('/');
    toast.success('Chiqildi');
  };

  const handleChatFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedChatFile(file);
      setChatPreviewUrl(URL.createObjectURL(file));
    }
  };

  const removeSelectedChatFile = () => {
    setSelectedChatFile(null);
    setChatPreviewUrl(null);
    if (chatFileInputRef.current) chatFileInputRef.current.value = '';
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!chatInput.trim() && !selectedChatFile) || !session || chatUploading) return;
    try {
      setChatUploading(true);
      let imgUrl = '';
      if (selectedChatFile) {
        imgUrl = await uploadChatImage(selectedChatFile);
      }
      await sendMessage(session.id, session.id, session.name || session.username, chatInput.trim(), 'user', imgUrl || undefined);
      setChatInput('');
      removeSelectedChatFile();
    } catch {
      toast.error('Xabar yuborishda xatolik');
    } finally {
      setChatUploading(false);
    }
  };

  // Check if courier has active order(s) currently in progress (accepted or picked_up)
  const activeOrders = allOrders.filter(
    o => o.courierId === session?.id && (o.status === 'accepted' || o.status === 'picked_up')
  );
  const hasActiveOrder = activeOrders.length > 0;
  const isProCourier = Boolean(session?.isPro);

  const handleAcceptOrder = async (order: Order) => {
    if (!session) return;

    if (hasActiveOrder && !isProCourier) {
      toast.error("Sizda allaqachon faol buyurtma mavjud! Avval joriy buyurtmani yakunlang.");
      return;
    }

    let estimatedTime = 30;
    if (courierLocation) {
      const dist = getDistance(
        courierLocation.lat, courierLocation.lng,
        order.userLocation.lat, order.userLocation.lng
      );
      estimatedTime = Math.round(dist * 3 + 10);
    }

    try {
      const paymentLabel = order.paymentMethod === 'card' ? 'Karta' : 'Naqd';
      const paymentNote = `To'lov: ${paymentLabel} — ${order.totalPrice.toLocaleString('ru-RU')} so'm`;
      const acceptedAt = new Date();

      await updateOrderStatus(order.id!, 'accepted', {
        courierId: session.id,
        courierName: session.name || session.username,
        courierUsername: session.username,
        estimatedTime,
        paymentNote,
        acceptedAt,
      });
      toast.success(`Buyurtma qabul qilindi! ~${estimatedTime} min 🚴`);
      
      setAllOrders(prev => prev.map(o => o.id === order.id ? {
        ...o,
        status: 'accepted',
        courierId: session.id,
        courierName: session.name || session.username,
        courierUsername: session.username,
        estimatedTime,
        paymentNote,
        acceptedAt,
      } : o));
    } catch {
      toast.error('Qabul qilishda xatolik');
    }
  };

  const handleArrivedAtStore = async (orderId: string) => {
    try {
      await updateOrderStatus(orderId, 'accepted', { arrivedAtStore: true });
      toast.success("Do'konga kelganingiz belgilandi! 🏪");
      setAllOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'accepted', arrivedAtStore: true } : o));
    } catch {
      toast.error('Xatolik yuz berdi');
    }
  };

  const handleCashReceived = async (orderId: string) => {
    try {
      await updateOrderStatus(orderId, 'picked_up', { cashReceived: true });
      toast.success("Naqd pul olindi! 💵");
      setAllOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'picked_up', cashReceived: true } : o));
    } catch {
      toast.error('Xatolik yuz berdi');
    }
  };

  const handleMarkPickedUp = async (orderId: string) => {
    try {
      await updateOrderStatus(orderId, 'picked_up');
      toast.success('Mahsulot olindi! Delivery boshlandi 🚴');
      setAllOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'picked_up' } : o));
    } catch {
      toast.error('Xatolik yuz berdi');
    }
  };

  const handleMarkDelivered = async (orderId: string) => {
    try {
      const deliveredAt = new Date();
      await updateOrderStatus(orderId, 'delivered', { deliveredAt });
      toast.success('Buyurtma muvaffaqiyatli yetkazildi! ✅');
      setAllOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'delivered', deliveredAt } : o));
    } catch {
      toast.error('Xatolik yuz berdi');
    }
  };

  // Helper for category label & badge style
  const getCategoryInfo = (order: Order) => {
    if (order.status === 'pending') {
      return {
        key: 'yangi',
        label: 'yangi',
        badgeBg: '#fef3c7',
        badgeColor: '#d97706',
        border: '#fde68a',
      };
    }
    if ((order.status === 'accepted' || order.status === 'picked_up') && order.courierId === session?.id) {
      return {
        key: 'faol',
        label: 'faol',
        badgeBg: '#e0f2fe',
        badgeColor: '#0284c7',
        border: '#bae6fd',
      };
    }
    if (order.status === 'delivered' && order.courierId === session?.id) {
      return {
        key: 'yetkazilgan',
        label: 'yetkazilgan',
        badgeBg: '#dcfce7',
        badgeColor: '#16a34a',
        border: '#bbf7d0',
      };
    }
    if (order.status === 'cancelled' && order.courierId === session?.id) {
      return {
        key: 'bekor',
        label: 'bekor qilingan',
        badgeBg: '#fee2e2',
        badgeColor: '#dc2626',
        border: '#fca5a5',
      };
    }
    return {
      key: 'other',
      label: 'boshqa',
      badgeBg: '#f1f5f9',
      badgeColor: '#64748b',
      border: '#cbd5e1',
    };
  };

  // Only keep orders relevant to this courier:
  // 1. If standard courier HAS an active order in progress: HIDE all 'pending' (yangi) unassigned orders!
  //    Prokuryer (isProCourier) can accept multiple orders simultaneously, so pending orders remain visible.
  // 2. Otherwise: show 'pending' unassigned orders that match this courier's transport type + orders assigned to this courier.
  const courierOrders = allOrders.filter(order => {
    if (hasActiveOrder && !isProCourier) {
      return order.courierId === session?.id;
    }
    if (order.status === 'pending') {
      if (isProCourier) return true;
      const courierTransport = (session?.transportType as TransportType) || 'Moto';
      const orderStore = getStoreForOrder(order, stores);
      return isCourierEligibleForStore(orderStore, courierTransport, isProCourier);
    }
    if (order.courierId === session?.id) return true;
    return false;
  });

  // Filtered orders list sorted so 'delivered' and 'cancelled' orders appear at the bottom
  const filteredOrders = courierOrders
    .filter(order => {
      const cat = getCategoryInfo(order).key;
      if (cat === 'other') return false;
      if (orderFilter !== 'all' && cat !== orderFilter) return false;
      
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const orderIdMatch = order.id?.toLowerCase().includes(q);
        const nameMatch = order.userName.toLowerCase().includes(q);
        const phoneMatch = order.userPhone.includes(q);
        const addressMatch = order.userLocation.address?.toLowerCase().includes(q);
        return orderIdMatch || nameMatch || phoneMatch || addressMatch;
      }
      return true;
    })
    .sort((a, b) => {
      // Sort priority in 'all' tab:
      // 1. Yangi (New) -> 2. Faol (Active) -> 3. Yetkazilgan (Delivered) -> 4. Bekor qilingan (Cancelled)
      const getPriority = (o: Order) => {
        const cat = getCategoryInfo(o).key;
        if (cat === 'yangi') return 1;
        if (cat === 'faol') return 2;
        if (cat === 'yetkazilgan') return 3;
        if (cat === 'bekor') return 4;
        return 5;
      };
      const pA = getPriority(a);
      const pB = getPriority(b);
      if (pA !== pB) return pA - pB;

      // Within same status, sort by newest first
      const getTime = (o: Order) => {
        if (!o.createdAt) return 0;
        if (o.createdAt instanceof Date) return o.createdAt.getTime();
        if (typeof (o.createdAt as any)?.toDate === 'function') return (o.createdAt as any).toDate().getTime();
        if (typeof (o.createdAt as any)?.seconds === 'number') return (o.createdAt as any).seconds * 1000;
        return new Date(o.createdAt).getTime() || 0;
      };
      return getTime(b) - getTime(a);
    });

  // Filtered stores list
  const filteredStores = stores.filter(store => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return store.name.toLowerCase().includes(q) || store.address.toLowerCase().includes(q);
  });

  // Report & Daily Settlement Calculations (synchronized with Admin Kirim/Chiqim)
  const defaultDeliveryFee = adminSettings?.deliveryFee ?? 15000;
  const defaultCourierCommission = adminSettings?.courierCommission ?? 0;

  const getOrderMetrics = (o: Order) => {
    const dFee = o.deliveryFee !== undefined ? Number(o.deliveryFee) : defaultDeliveryFee;
    const rate = o.courierCommissionPercent !== undefined
      ? Number(o.courierCommissionPercent)
      : Math.max(0, Math.min(100, defaultCourierCommission));
    const commAmount = o.courierCommissionAmount !== undefined
      ? Number(o.courierCommissionAmount)
      : Math.round((dFee * rate) / 100);
    const netEarned = o.courierNetSum !== undefined
      ? Number(o.courierNetSum)
      : Math.max(0, dFee - commAmount);
    return { dFee, rate, commAmount, netEarned };
  };

  const getOrderBucketDate = (o: Order): Date => {
    return resolveOrderCreatedAt(o, o.id) || toSafeDate(o.createdAt) || toSafeDate(o.deliveredAt) || new Date(0);
  };

  const now = new Date();
  const todayKey = toDateKey(now);
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = toDateKey(yesterdayDate);
  const sevenDaysStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const deliveredOrders = allOrders.filter(
    o =>
      o.status === 'delivered' &&
      (o.courierId === session?.id || (session?.username && o.courierUsername === session.username))
  );

  const mySettlementByDate = useMemo(() => {
    const map: Record<string, CourierSettlement> = {};
    if (!session) return map;
    courierSettlements.forEach((s) => {
      const matchesCourier =
        s.courierId === session.id ||
        (session.username && s.courierUsername && s.courierUsername.toLowerCase() === session.username.toLowerCase());
      if (matchesCourier && s.dateKey) {
        map[s.dateKey] = s;
      }
    });
    return map;
  }, [courierSettlements, session]);

  interface DailyCourierReport {
    dateKey: string;
    orderCount: number;
    totalOrderSum: number;
    deliverySum: number;
    adminCommissionAmount: number;
    courierEarnedSum: number;
    cashTotal: number;
    cardTotal: number;
    commissionRate: number;
    settlement: CourierSettlement | null;
    state: 'empty' | 'settled' | 'unsettled' | 'partial';
    remainingToConfirm: number;
    orders: Order[];
  }

  const dailyReportMap = useMemo(() => {
    const map: Record<string, DailyCourierReport> = {};
    deliveredOrders.forEach((o) => {
      const d = getOrderBucketDate(o);
      if (isNaN(d.getTime()) || d.getTime() === 0) return;
      const dKey = toDateKey(d);
      if (!map[dKey]) {
        map[dKey] = {
          dateKey: dKey,
          orderCount: 0,
          totalOrderSum: 0,
          deliverySum: 0,
          adminCommissionAmount: 0,
          courierEarnedSum: 0,
          cashTotal: 0,
          cardTotal: 0,
          commissionRate: Math.max(0, Math.min(100, defaultCourierCommission)),
          settlement: mySettlementByDate[dKey] || null,
          state: 'empty',
          remainingToConfirm: 0,
          orders: [],
        };
      }
      const { dFee, commAmount, netEarned } = getOrderMetrics(o);
      const total = Number(o.totalPrice) || 0;
      const bucket = map[dKey];
      bucket.orders.push(o);
      bucket.orderCount += 1;
      bucket.totalOrderSum += total;
      bucket.deliverySum += dFee;
      bucket.adminCommissionAmount += commAmount;
      bucket.courierEarnedSum += netEarned;
      if (o.paymentMethod === 'card') bucket.cardTotal += total;
      else bucket.cashTotal += total;
    });

    Object.values(map).forEach((b) => {
      if (b.orderCount === 0) {
        b.state = b.settlement?.status === 'settled' ? 'settled' : 'empty';
        b.remainingToConfirm = 0;
      } else if (b.settlement && b.settlement.status === 'settled') {
        const paid = Number(b.settlement.paidAmount) || 0;
        const diff = b.courierEarnedSum - paid;
        if (diff <= 0) {
          b.state = 'settled';
          b.remainingToConfirm = 0;
        } else {
          b.state = 'partial';
          b.remainingToConfirm = diff;
        }
      } else {
        b.state = 'unsettled';
        b.remainingToConfirm = b.courierEarnedSum;
      }
    });

    return map;
  }, [deliveredOrders, mySettlementByDate, defaultDeliveryFee, defaultCourierCommission]);

  const activeSingleDateKey =
    reportPeriod === 'today'
      ? todayKey
      : reportPeriod === 'yesterday'
        ? yesterdayKey
        : reportPeriod === 'custom'
          ? selectedReportDateKey
          : null;

  const activeSingleDayReport: DailyCourierReport | null = useMemo(() => {
    if (!activeSingleDateKey) return null;
    if (dailyReportMap[activeSingleDateKey]) return dailyReportMap[activeSingleDateKey];
    const st = mySettlementByDate[activeSingleDateKey] || null;
    return {
      dateKey: activeSingleDateKey,
      orderCount: 0,
      totalOrderSum: 0,
      deliverySum: 0,
      adminCommissionAmount: 0,
      courierEarnedSum: 0,
      cashTotal: 0,
      cardTotal: 0,
      commissionRate: Math.max(0, Math.min(100, defaultCourierCommission)),
      settlement: st,
      state: st?.status === 'settled' ? 'settled' : 'empty',
      remainingToConfirm: 0,
      orders: [],
    };
  }, [activeSingleDateKey, dailyReportMap, mySettlementByDate, defaultCourierCommission]);

  const filteredReportOrders = deliveredOrders.filter(o => {
    const d = getOrderBucketDate(o);
    const dKey = toDateKey(d);
    if (reportPeriod === 'today') return dKey === todayKey;
    if (reportPeriod === 'yesterday') return dKey === yesterdayKey;
    if (reportPeriod === 'custom') return dKey === selectedReportDateKey;
    if (reportPeriod === '7days') return d >= sevenDaysStart;
    if (reportPeriod === '30days') return d >= thirtyDaysStart;
    return true;
  });

  const periodDailyReports = useMemo(() => {
    return (Object.values(dailyReportMap) as DailyCourierReport[])
      .filter((day) => {
        if (reportPeriod === 'today') return day.dateKey === todayKey;
        if (reportPeriod === 'yesterday') return day.dateKey === yesterdayKey;
        if (reportPeriod === 'custom') return day.dateKey === selectedReportDateKey;
        const [y, m, d] = day.dateKey.split('-').map(Number);
        const dt = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);
        if (reportPeriod === '7days') return dt >= sevenDaysStart;
        if (reportPeriod === '30days') return dt >= thirtyDaysStart;
        return true;
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [dailyReportMap, reportPeriod, todayKey, yesterdayKey, selectedReportDateKey, sevenDaysStart, thirtyDaysStart]);

  const completedCount = filteredReportOrders.length;
  const totalDeliveryGross = filteredReportOrders.reduce((sum, o) => sum + getOrderMetrics(o).dFee, 0);
  const totalAdminCommission = filteredReportOrders.reduce((sum, o) => sum + getOrderMetrics(o).commAmount, 0);
  const totalEarned = filteredReportOrders.reduce((sum, o) => sum + getOrderMetrics(o).netEarned, 0);
  const totalOrderSum = filteredReportOrders.reduce((sum, o) => sum + (o.totalPrice || 0), 0);
  const cashCount = filteredReportOrders.filter(o => o.paymentMethod === 'cash').length;
  const cardCount = filteredReportOrders.filter(o => o.paymentMethod !== 'cash').length;

  const handleConfirmPulniOldim = async (dayReport: DailyCourierReport) => {
    if (!session || dayReport.orderCount === 0) {
      toast.error("Tasdiqlash uchun ushbu kunda yetkazilgan buyurtmalar yo'q");
      return;
    }
    setConfirmingSettlementDate(dayReport.dateKey);
    try {
      await confirmCourierSettlement({
        courierId: session.id,
        courierName: session.name || session.username,
        courierUsername: session.username,
        dateKey: dayReport.dateKey,
        status: 'settled',
        orderCount: dayReport.orderCount,
        totalOrderSum: dayReport.totalOrderSum,
        deliverySum: dayReport.deliverySum,
        commissionPercent: dayReport.commissionRate,
        adminCommissionAmount: dayReport.adminCommissionAmount,
        courierEarnedSum: dayReport.courierEarnedSum,
        paidAmount: dayReport.courierEarnedSum,
        cashTotal: dayReport.cashTotal,
        cardTotal: dayReport.cardTotal,
        settledBy: session.name || session.username,
      });
      toast.success(
        `${formatDateKeyDisplay(dayReport.dateKey)} uchun ${dayReport.courierEarnedSum.toLocaleString('ru-RU')} so'm "Pulni oldim" deb tasdiqlandi! ✅`
      );
    } catch (err) {
      console.error('Error confirming courier payout:', err);
      toast.error("Tasdiqlashda xatolik yuz berdi");
    } finally {
      setConfirmingSettlementDate(null);
    }
  };

  if (!session) return null;

  return (
    <div style={{ minHeight: '100dvh', background: '#f8fafc', color: '#0f172a', paddingBottom: 'calc(80px + env(safe-area-inset-bottom, 0px))', fontFamily: 'Outfit, sans-serif' }}>
      
      {/* 30-Second New Order Audio Alert Banner */}
      {newOrderAlert && (
        <div style={{
          position: 'fixed',
          top: 'calc(10px + env(safe-area-inset-top, 0px))',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'calc(100% - 20px)',
          maxWidth: 460,
          zIndex: 9999,
          background: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
          color: '#ffffff',
          borderRadius: 16,
          padding: '12px 14px',
          boxShadow: '0 10px 30px rgba(14, 165, 233, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          border: '2px solid #38bdf8',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ fontSize: 24 }}>🚨</div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Yangi Buyurtma Keldi!
              </div>
              <div style={{ fontSize: 11, color: '#e0f2fe', fontWeight: 600 }}>
                #{formatOrderId(newOrderAlert)} — 🔊 30s Ovozli bildirishnoma
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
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
                stopOrderAlert();
              }}
              style={{
                background: '#ffffff',
                color: '#0284c7',
                border: 'none',
                borderRadius: 8,
                padding: '6px 12px',
                fontSize: 11,
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Ko'rish
            </button>
            <button
              type="button"
              onClick={() => {
                setNewOrderAlertId(null);
                stopOrderAlert();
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

      {/* Smartphone Sticky Header */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 100,
        background: 'rgba(255, 255, 255, 0.95)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderBottom: '1px solid #e2e8f0',
        padding: 'calc(10px + env(safe-area-inset-top, 0px)) 14px 10px 14px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          
          {/* User Profile Info */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {session.avatarUrl ? (
              <img
                src={session.avatarUrl}
                alt={session.name || session.username}
                style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', border: '2px solid #0284c7', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}
              />
            ) : (
              <div style={{ width: 38, height: 38, borderRadius: '50%', background: '#e0f2fe', border: '2px solid #0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, color: '#0284c7', fontWeight: 800, flexShrink: 0 }}>
                🚴
              </div>
            )}
            <div>
              <div style={{ fontWeight: 800, fontSize: 14, color: '#0f172a', lineHeight: 1.2, display: 'flex', alignItems: 'center', gap: 5 }}>
                {isProCourier && (
                  <Star
                    size={15}
                    fill="#f59e0b"
                    color="#f59e0b"
                    style={{ flexShrink: 0 }}
                    aria-label="Prokuryer"
                  />
                )}
                <span>{session.name || session.username}</span>
                <span style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 6,
                  background: '#e0f2fe',
                  color: '#0284c7',
                  border: '1px solid #bae6fd',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3
                }}>
                  {getTransportIcon((session.transportType as TransportType) || 'Moto')} {session.transportType || 'Moto'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                <span style={{ fontSize: 11, color: '#0284c7', fontWeight: 700 }}>@{session.username}</span>
                <button
                  type="button"
                  onClick={requestLocation}
                  style={{ background: 'none', border: 'none', padding: 0, color: courierLocation ? '#059669' : '#d97706', fontSize: 10, display: 'flex', alignItems: 'center', gap: 3, cursor: 'pointer' }}
                  title="GPS yangilash"
                >
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: courierLocation ? '#059669' : '#d97706', display: 'inline-block' }} />
                  {courierLocation ? 'GPS Aktiv' : 'GPS izlanmoqda'}
                </button>
              </div>
            </div>
          </div>

          {/* Action Buttons: Chiqish */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              onClick={handleLogout}
              style={{
                background: '#fee2e2',
                color: '#dc2626',
                border: '1px solid #fca5a5',
                borderRadius: 8,
                padding: '6px 12px',
                fontSize: 11,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <LogOut size={13} /> Chiqish
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main style={{ padding: '10px 10px 20px 10px' }}>

        {/* Search Bar (Only shown for Orders & Stores) */}
        {(mainTab === 'orders' || mainTab === 'stores') && (
          <div style={{ position: 'relative', marginBottom: 12 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
            <input
              type="text"
              placeholder={mainTab === 'orders' ? "Buyurtma ID, ism yoki manzil bo'yicha qidirish..." : "Do'kon nomi yoki manzil bo'yicha qidirish..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: 12,
                padding: '10px 12px 10px 38px',
                color: '#0f172a',
                fontSize: 13,
                outline: 'none',
                boxShadow: '0 1px 2px rgba(0,0,0,0.02)',
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}

        {/* TAB 1: BUYURTMALAR */}
        {mainTab === 'orders' && (
          <div>
            {hasActiveOrder && !isProCourier && (
              <div style={{
                background: '#e0f2fe',
                border: '1px solid #bae6fd',
                borderRadius: 12,
                padding: '10px 12px',
                marginBottom: 10,
                fontSize: 12,
                color: '#0369a1',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                lineHeight: '1.4'
              }}>
                <span style={{ fontSize: 18 }}>🚴</span>
                <span>Sizda faol buyurtma bor! U topshirilib yopilmaguncha boshqa yangi buyurtmalar yashiriladi.</span>
              </div>
            )}
            {isProCourier && (
              <div style={{
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: 12,
                padding: '10px 12px',
                marginBottom: 10,
                fontSize: 12,
                color: '#92400e',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                lineHeight: '1.4'
              }}>
                <Star size={18} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />
                <span>
                  {hasActiveOrder
                    ? `Prokuryer rejimi: Sizda ${activeOrders.length} ta faol buyurtma bor — barcha transport turlari va qo'shimcha buyurtmalarni qabul qilishingiz mumkin.`
                    : `Prokuryer rejimi: Barcha transport turlariga tegishli buyurtmalarni ko'rishingiz va bir vaqtda bir nechta buyurtma qabul qilishingiz mumkin.`}
                </span>
              </div>
            )}

            {/* Category Filters Pills */}
            <div style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingBottom: 6, marginBottom: 8, scrollbarWidth: 'none' }}>
              {[
                { id: 'all', label: 'Barchasi', count: courierOrders.length },
                { id: 'yangi', label: 'yangi', count: courierOrders.filter(o => o.status === 'pending').length },
                { id: 'faol', label: 'faol', count: courierOrders.filter(o => (o.status === 'accepted' || o.status === 'picked_up') && o.courierId === session.id).length },
                { id: 'yetkazilgan', label: 'yetkazilgan', count: courierOrders.filter(o => o.status === 'delivered' && o.courierId === session.id).length },
                { id: 'bekor', label: 'bekor qilingan', count: courierOrders.filter(o => o.status === 'cancelled' && o.courierId === session.id).length },
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id as any)}
                  style={{
                    background: orderFilter === f.id ? '#0284c7' : '#ffffff',
                    color: orderFilter === f.id ? '#ffffff' : '#475569',
                    border: '1px solid',
                    borderColor: orderFilter === f.id ? '#0284c7' : '#cbd5e1',
                    padding: '4px 9px',
                    borderRadius: 16,
                    fontSize: 11,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {f.label} ({f.count})
                </button>
              ))}
            </div>

            {/* Orders List View */}
            {filteredOrders.length === 0 ? (
              <div style={{
                background: '#ffffff',
                borderRadius: 16,
                padding: '36px 20px',
                textAlign: 'center',
                border: '1px solid #e2e8f0',
                marginTop: 10,
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              }}>
                <div style={{ fontSize: 42, marginBottom: 10 }}>📦</div>
                <div style={{ fontWeight: 800, fontSize: 16, color: '#0f172a', marginBottom: 4 }}>
                  Buyurtmalar topilmadi
                </div>
                <div style={{ fontSize: 13, color: '#64748b' }}>
                  Tanlangan toifa bo'yicha buyurtmalar yo'q
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filteredOrders.map(order => {
                  const cat = getCategoryInfo(order);
                  const orderNum = `ID: ${formatOrderId(order)}`;
                  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
                  const orderStore = getStoreForOrder(order, stores);
                  const storeDisplayName = orderStore?.name || order.storeName || "Do'kon";
                  const deliveryFee = order.deliveryFee !== undefined ? Number(order.deliveryFee) : 15000;

                  return (
                    <div
                      key={order.id}
                      onClick={() => setSelectedOrderId(order.id || null)}
                      style={{
                        background: '#ffffff',
                        borderRadius: 12,
                        padding: '10px 12px',
                        border: `1px solid ${cat.border}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                        transition: 'transform 0.1s ease, background 0.15s ease',
                      }}
                    >
                      {/* Left info: Order number, Store, customer name, price */}
                      <div style={{ flex: 1, paddingRight: 8, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3, flexWrap: 'nowrap', overflow: 'hidden' }}>
                          <span style={{ fontWeight: 800, fontSize: 12, color: '#0284c7', whiteSpace: 'nowrap' }}>
                            {orderNum}
                          </span>
                          <span style={{ fontSize: 11, color: '#334155', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            • {order.userName}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#64748b', whiteSpace: 'nowrap', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, color: '#059669' }}>
                            {order.totalPrice > 0 ? `${order.totalPrice.toLocaleString('ru-RU')} so'm` : '—'}
                          </span>
                          <span style={{
                            background: '#e0f2fe',
                            color: '#0284c7',
                            padding: '1px 6px',
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}>
                            🚚 {deliveryFee.toLocaleString('ru-RU')} so'm
                          </span>
                          <span>•</span>
                          <span>{itemCount} ta</span>
                        </div>
                      </div>

                      {/* Right side: Category status badge at the end of the row */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                        <span style={{
                          background: cat.badgeBg,
                          color: cat.badgeColor,
                          border: `1px solid ${cat.border}`,
                          padding: '3px 7px',
                          borderRadius: 6,
                          fontSize: 10,
                          fontWeight: 800,
                          whiteSpace: 'nowrap',
                        }}>
                          {cat.label}
                        </span>
                        <ChevronRight size={14} style={{ color: '#94a3b8' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: DO'KONLAR */}
        {mainTab === 'stores' && (
          <div>
            {filteredStores.length === 0 ? (
              <div style={{
                background: '#ffffff',
                borderRadius: 16,
                padding: '36px 20px',
                textAlign: 'center',
                border: '1px solid #e2e8f0',
                marginTop: 10,
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              }}>
                <div style={{ fontSize: 42, marginBottom: 10 }}>🏪</div>
                <div style={{ fontWeight: 800, fontSize: 16, color: '#0f172a', marginBottom: 4 }}>
                  Do'konlar topilmadi
                </div>
                <div style={{ fontSize: 13, color: '#64748b' }}>
                  Qidiruv bo'yicha hech qanday do'kon mos kelmadi
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {filteredStores.map(store => {
                  return (
                    <div
                      key={store.id}
                      onClick={() => setSelectedStore(store)}
                      style={{
                        background: '#ffffff',
                        borderRadius: 16,
                        padding: '14px',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        {store.imageUrl ? (
                          <img src={store.imageUrl} alt={store.name} style={{ width: 48, height: 48, borderRadius: 12, objectFit: 'cover', border: '1px solid #e2e8f0' }} />
                        ) : (
                          <div style={{ width: 48, height: 48, borderRadius: 12, background: '#dcfce7', border: '1px solid #86efac', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>
                            🏪
                          </div>
                        )}

                        <div>
                          <div style={{ fontWeight: 800, fontSize: 16, color: '#0f172a', marginBottom: 2 }}>
                            {store.name}
                          </div>
                          <div style={{ fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <MapPin size={12} style={{ color: '#059669' }} />
                            <span>{store.address}</span>
                          </div>
                          {store.phone && (
                            <div style={{ fontSize: 11, color: '#0284c7', marginTop: 3, fontWeight: 700 }}>
                              {store.phone}
                            </div>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#64748b' }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: '#0284c7' }}>Batafsil</span>
                        <ChevronRight size={18} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: HISOBOTLAR */}
        {mainTab === 'reports' && (
          <div>
            {/* Header banner */}
            <div style={{
              background: 'linear-gradient(135deg, #0f172a, #1e293b)',
              borderRadius: 16,
              padding: '16px',
              color: '#ffffff',
              marginBottom: 14,
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.15)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    📊 Kuryer Statistikasi
                  </span>
                  <h2 style={{ fontSize: 18, fontWeight: 800, margin: '2px 0 0 0', color: '#ffffff' }}>
                    Hisobotlar va Daromad
                  </h2>
                </div>
                <div style={{ background: 'rgba(56, 189, 248, 0.15)', border: '1px solid rgba(56, 189, 248, 0.3)', width: 42, height: 42, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>
                  💰
                </div>
              </div>

              {/* Period Filter Selector + Date Picker */}
              <div style={{ display: 'flex', gap: 4, marginTop: 14, background: 'rgba(255,255,255,0.1)', padding: 4, borderRadius: 10, overflowX: 'auto' }}>
                {[
                  { id: 'today', label: 'Bugun' },
                  { id: 'yesterday', label: 'Kecha' },
                  { id: '7days', label: '7 kun' },
                  { id: '30days', label: '30 kun' },
                  { id: 'all', label: 'Barcha' },
                ].map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setReportPeriod(p.id as any);
                      if (p.id === 'today') setSelectedReportDateKey(todayKey);
                      if (p.id === 'yesterday') setSelectedReportDateKey(yesterdayKey);
                    }}
                    style={{
                      flex: 1,
                      padding: '7px 4px',
                      borderRadius: 8,
                      fontSize: 11,
                      fontWeight: 800,
                      border: 'none',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      background: reportPeriod === p.id ? '#38bdf8' : 'transparent',
                      color: reportPeriod === p.id ? '#0f172a' : '#94a3b8',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10 }}>
                <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Calendar size={13} color="#38bdf8" /> Kunni tanlash:
                </span>
                <input
                  type="date"
                  value={reportPeriod === 'today' ? todayKey : reportPeriod === 'yesterday' ? yesterdayKey : selectedReportDateKey}
                  onChange={(e) => {
                    if (e.target.value) {
                      setSelectedReportDateKey(e.target.value);
                      if (e.target.value === todayKey) setReportPeriod('today');
                      else if (e.target.value === yesterdayKey) setReportPeriod('yesterday');
                      else setReportPeriod('custom');
                    }
                  }}
                  style={{
                    background: 'rgba(15, 23, 42, 0.7)',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    borderRadius: 8,
                    padding: '4px 10px',
                    color: '#f8fafc',
                    fontSize: 12,
                    fontWeight: 700,
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            {/* Stat Cards Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
              {/* 1. Earned Money (Net Delivery Fees) */}
              <div style={{
                background: 'linear-gradient(135deg, #dcfce7, #f0fdf4)',
                border: '1px solid #86efac',
                borderRadius: 16,
                padding: 14,
                boxShadow: '0 2px 8px rgba(34, 197, 94, 0.08)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#166534', fontWeight: 800 }}>
                  <Wallet size={15} />
                  <span>Ishlangan xaqqi</span>
                </div>
                <div style={{ fontSize: 17, fontWeight: 900, color: '#15803d', marginTop: 6, lineHeight: 1.1 }}>
                  {totalEarned.toLocaleString('ru-RU')} <span style={{ fontSize: 10, fontWeight: 700 }}>so'm</span>
                </div>
                <div style={{ fontSize: 10, color: '#166534', marginTop: 4 }}>
                  {totalAdminCommission > 0
                    ? `Jami: ${totalDeliveryGross.toLocaleString('ru-RU')} - ${totalAdminCommission.toLocaleString('ru-RU')} komissiya`
                    : (reportPeriod === 'today' ? "Bugungi sof daromad" : "Tanlangan davr sof xaqqi")}
                </div>
              </div>

              {/* 2. Completed Orders Count */}
              <div style={{
                background: 'linear-gradient(135deg, #e0f2fe, #f0f9ff)',
                border: '1px solid #bae6fd',
                borderRadius: 16,
                padding: 14,
                boxShadow: '0 2px 8px rgba(2, 132, 199, 0.08)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#075985', fontWeight: 800 }}>
                  <Package size={15} />
                  <span>Bajarilgan soni</span>
                </div>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#0284c7', marginTop: 4, lineHeight: 1.1 }}>
                  {completedCount} <span style={{ fontSize: 11, fontWeight: 700 }}>ta buyurtma</span>
                </div>
                <div style={{ fontSize: 10, color: '#0369a1', marginTop: 4 }}>
                  Muvaffaqiyatli yetkazilgan
                </div>
              </div>
            </div>

            {/* Kunlik Hisob-Kitob va "Pulni oldim" Tasdiqlash Kartasi (Single-day view) */}
            {activeSingleDayReport && (
              <div style={{
                background: '#ffffff',
                border: `1.5px solid ${activeSingleDayReport.state === 'settled' ? '#22c55e' : activeSingleDayReport.orderCount > 0 ? '#0ea5e9' : '#e2e8f0'}`,
                borderRadius: 16,
                padding: 14,
                marginBottom: 14,
                boxShadow: '0 2px 10px rgba(15, 23, 42, 0.05)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>
                      💵 Kunlik hisob-kitob ({activeSingleDayReport.dateKey === todayKey ? 'Bugun' : activeSingleDayReport.dateKey === yesterdayKey ? 'Kecha' : formatDateKeyDisplay(activeSingleDayReport.dateKey)})
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      Yetkazilgan: <strong>{activeSingleDayReport.orderCount} ta</strong> • Sof xaqqi: <strong style={{ color: '#15803d' }}>{activeSingleDayReport.courierEarnedSum.toLocaleString('ru-RU')} so'm</strong>
                    </div>
                  </div>

                  <span style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '4px 9px',
                    borderRadius: 8,
                    background: activeSingleDayReport.state === 'settled'
                      ? '#dcfce7'
                      : activeSingleDayReport.orderCount > 0
                        ? '#e0f2fe'
                        : '#f1f5f9',
                    color: activeSingleDayReport.state === 'settled'
                      ? '#15803d'
                      : activeSingleDayReport.orderCount > 0
                        ? '#0284c7'
                        : '#64748b',
                    border: `1px solid ${activeSingleDayReport.state === 'settled' ? '#86efac' : activeSingleDayReport.orderCount > 0 ? '#bae6fd' : '#e2e8f0'}`,
                  }}>
                    {activeSingleDayReport.state === 'settled'
                      ? 'Pul olingan'
                      : activeSingleDayReport.orderCount > 0
                        ? 'Kutilmoqda'
                        : 'Buyurtma yo\'q'}
                  </span>
                </div>

                {activeSingleDayReport.orderCount > 0 && (
                  activeSingleDayReport.state === 'settled' ? (
                    <div style={{
                      background: '#f0fdf4',
                      border: '1px solid #86efac',
                      borderRadius: 12,
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}>
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#15803d', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <CheckCircle2 size={16} color="#16a34a" />
                        <span>Pulni oldim deb tasdiqlangan ({(activeSingleDayReport.settlement?.paidAmount ?? activeSingleDayReport.courierEarnedSum).toLocaleString('ru-RU')} so'm)</span>
                      </div>
                      {activeSingleDayReport.settlement?.settledAt && (
                        <span style={{ fontSize: 10, color: '#166534', fontWeight: 600 }}>
                          {new Date(activeSingleDayReport.settlement.settledAt).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleConfirmPulniOldim(activeSingleDayReport)}
                      disabled={confirmingSettlementDate === activeSingleDayReport.dateKey}
                      style={{
                        width: '100%',
                        background: confirmingSettlementDate === activeSingleDayReport.dateKey
                          ? '#94a3b8'
                          : 'linear-gradient(135deg, #22c55e, #16a34a)',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: 12,
                        padding: '11px 14px',
                        fontSize: 13,
                        fontWeight: 800,
                        cursor: confirmingSettlementDate === activeSingleDayReport.dateKey ? 'wait' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 7,
                        boxShadow: '0 4px 12px rgba(22, 163, 74, 0.25)',
                      }}
                    >
                      <Check size={17} />
                      {confirmingSettlementDate === activeSingleDayReport.dateKey
                        ? 'Tasdiqlanmoqda...'
                        : activeSingleDayReport.state === 'partial'
                          ? `Pulni oldim (+${activeSingleDayReport.remainingToConfirm.toLocaleString('ru-RU')} so'm)`
                          : `Pulni oldim (${activeSingleDayReport.courierEarnedSum.toLocaleString('ru-RU')} so'm)`}
                    </button>
                  )
                )}
              </div>
            )}

            {/* Multi-day Kunlik hisobotlar (7 kun / 30 kun / Barcha) */}
            {!activeSingleDayReport && periodDailyReports.length > 0 && (
              <div style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 16,
                padding: 14,
                marginBottom: 14,
                boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
              }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Calendar size={15} color="#0284c7" />
                  <span>Kunlik hisobotlar ({periodDailyReports.length} kun)</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {periodDailyReports.map((day) => {
                    const isSettled = day.state === 'settled';
                    return (
                      <div
                        key={day.dateKey}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '10px 12px',
                          borderRadius: 12,
                          background: isSettled ? '#f0fdf4' : '#f0f9ff',
                          border: `1px solid ${isSettled ? '#86efac' : '#bae6fd'}`,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>
                            {day.dateKey === todayKey ? 'Bugun' : day.dateKey === yesterdayKey ? 'Kecha' : formatDateKeyDisplay(day.dateKey)}
                          </div>
                          <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                            {day.orderCount} ta zakaz • <strong style={{ color: '#15803d' }}>+{day.courierEarnedSum.toLocaleString('ru-RU')} so'm</strong>
                          </div>
                        </div>

                        {isSettled ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '5px 10px',
                            borderRadius: 8,
                            background: '#dcfce7',
                            border: '1px solid #86efac',
                            color: '#15803d',
                            fontSize: 11,
                            fontWeight: 800,
                            flexShrink: 0,
                          }}>
                            <CheckCircle2 size={13} /> Pul olingan
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleConfirmPulniOldim(day)}
                            disabled={confirmingSettlementDate === day.dateKey}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '7px 12px',
                              borderRadius: 9,
                              border: 'none',
                              background: '#22c55e',
                              color: '#ffffff',
                              fontSize: 11,
                              fontWeight: 800,
                              cursor: confirmingSettlementDate === day.dateKey ? 'wait' : 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            <Check size={13} />
                            {confirmingSettlementDate === day.dateKey ? '...' : 'Pulni oldim'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Total Order Volume Card */}
            <div style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 16,
              padding: 14,
              marginBottom: 14,
              boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 12, background: '#fffbeb', border: '1px solid #fde68a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>
                  🛍️
                </div>
                <div>
                  <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>Jami mahsulotlar qiymati</div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: '#d97706', marginTop: 1 }}>
                    {totalOrderSum.toLocaleString('ru-RU')} so'm
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 10, color: '#16a34a', fontWeight: 700 }}>💵 Naqd: {cashCount} ta</div>
                <div style={{ fontSize: 10, color: '#2563eb', fontWeight: 700, marginTop: 2 }}>💳 Karta: {cardCount} ta</div>
              </div>
            </div>

            {/* List of Delivered Orders */}
            <div style={{ marginTop: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={16} style={{ color: '#16a34a' }} />
                  <span>Bajarilgan buyurtmalar ro'yxati ({filteredReportOrders.length})</span>
                </div>
              </div>

              {filteredReportOrders.length === 0 ? (
                <div style={{
                  background: '#ffffff',
                  borderRadius: 16,
                  padding: '32px 20px',
                  textAlign: 'center',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                }}>
                  <div style={{ fontSize: 36, marginBottom: 8 }}>📦</div>
                  <div style={{ fontWeight: 800, fontSize: 15, color: '#0f172a', marginBottom: 4 }}>
                    Ushbu davrda bajarilgan buyurtmalar yo'q
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    {reportPeriod === 'today' ? "Bugun hali hech qaysi buyurtma yetkazilmadi" : "Ushbu tanlangan davr uchun bajarilgan buyurtmalar topilmadi"}
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {filteredReportOrders.map(order => {
                    const { netEarned } = getOrderMetrics(order);
                    return (
                      <div
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id || null)}
                        style={{
                          background: '#ffffff',
                          borderRadius: 14,
                          padding: '12px 14px',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                          <div style={{ fontWeight: 800, fontSize: 13, color: '#0284c7' }}>
                            #{formatOrderId(order)}
                          </div>
                          <div style={{ fontSize: 10, color: '#16a34a', background: '#dcfce7', border: '1px solid #86efac', padding: '2px 8px', borderRadius: 6, fontWeight: 800 }}>
                            +{netEarned.toLocaleString('ru-RU')} so'm (Kuryer xaqqi)
                          </div>
                        </div>

                        <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                          🏪 {order.storeName || "Do'kon"}
                        </div>

                        <div style={{ fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>👤 {order.userName} ({order.userPhone})</span>
                        </div>

                        <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px dashed #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 }}>
                          <span style={{ color: '#64748b' }}>Sana: {formatShortDateTime(order.deliveredAt || order.createdAt)}</span>
                          <span style={{ fontWeight: 800, color: '#0f172a' }}>
                            Jami: {order.totalPrice.toLocaleString('ru-RU')} so'm ({order.paymentMethod === 'cash' ? '💵 Naqd' : '💳 Karta'})
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

      </main>

      {/* ORDER DETAILS MODAL / BOTTOM SHEET */}
      {selectedOrder && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1000,
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
        }}>
          <div style={{
            width: '100%', maxWidth: 480, maxHeight: '92vh',
            background: '#ffffff',
            borderTopLeftRadius: 24, borderTopRightRadius: 24,
            border: '1px solid #e2e8f0',
            display: 'flex', flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 -10px 40px rgba(0,0,0,0.15)',
            animation: 'slideUp 0.25s ease-out',
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '12px 16px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: '#f8fafc',
            }}>
              <div style={{ minWidth: 0, flex: 1, paddingRight: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#0284c7', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap', overflow: 'hidden' }}>
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    Buyurtma #{formatOrderId(selectedOrder)}
                  </span>
                  <span style={{
                    background: getCategoryInfo(selectedOrder).badgeBg,
                    color: getCategoryInfo(selectedOrder).badgeColor,
                    border: `1px solid ${getCategoryInfo(selectedOrder).border}`,
                    padding: '2px 6px', borderRadius: 6, fontSize: 10, fontWeight: 800, flexShrink: 0,
                  }}>
                    {getCategoryInfo(selectedOrder).label}
                  </span>
                </div>
                <div style={{ fontSize: 10, color: '#64748b', marginTop: 2, whiteSpace: 'nowrap' }}>
                  <span>Sana: {formatShortDateTime(selectedOrder.createdAt)}</span>
                </div>
              </div>

              <button
                onClick={() => setSelectedOrderId(null)}
                style={{ background: '#ffffff', border: '1px solid #cbd5e1', color: '#64748b', borderRadius: '50%', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(() => {
                const matchedStore = getStoreForOrder(selectedOrder, stores);
                const storeImage = matchedStore?.imageUrl || matchedStore?.images?.[0] || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80';
                const storeName = matchedStore?.name || selectedOrder.storeName || "Do'kon";
                const storeAddress = matchedStore?.address || matchedStore?.joyi || selectedOrder.address || "Manzil ko'rsatilmagan";
                const storeComment = matchedStore?.comment || matchedStore?.description;
                const storePhone = matchedStore?.phone;
                const storeLat = matchedStore?.location?.lat;
                const storeLng = matchedStore?.location?.lng;

                const distanceToStore = (courierLocation && storeLat && storeLng)
                  ? getDistance(courierLocation.lat, courierLocation.lng, storeLat, storeLng)
                  : null;

                const storeYandexUrl = (storeLat && storeLng)
                  ? (courierLocation
                      ? `https://yandex.uz/maps/?rtext=${courierLocation.lat},${courierLocation.lng}~${storeLat},${storeLng}&rtt=auto`
                      : `https://yandex.uz/maps/?rtext=~${storeLat},${storeLng}&rtt=auto`)
                  : `https://yandex.uz/maps/?text=${encodeURIComponent(storeAddress + " " + storeName)}`;

                const renderStoreCard = (options: { showRouteButton?: boolean; showStatusBadge?: boolean }) => (
                  <div style={{ background: '#ffffff', borderRadius: 14, overflow: 'hidden', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                    {/* Large Store Banner Image */}
                    <div style={{ position: 'relative', width: '100%', height: 130, background: '#f1f5f9' }}>
                      <img
                        src={storeImage}
                        alt={storeName}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                      <div style={{
                        position: 'absolute', inset: 0,
                        background: 'linear-gradient(to top, rgba(15, 23, 42, 0.85) 0%, rgba(15, 23, 42, 0.15) 60%, transparent 100%)',
                        display: 'flex', alignItems: 'flex-end', padding: '10px 12px'
                      }}>
                        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                          <div>
                            <span style={{ fontSize: 10, fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                              🏪 Do'kon
                            </span>
                            <h3 style={{ fontSize: 15, fontWeight: 800, color: '#ffffff', margin: 0 }}>
                              {storeName}
                            </h3>
                          </div>
                          {options.showStatusBadge && (
                            <div>
                              {selectedOrder.preparationStatus === 'ready' ? (
                                <span style={{
                                  background: '#22c55e', color: '#ffffff',
                                  padding: '4px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800,
                                  boxShadow: '0 2px 8px rgba(34, 197, 94, 0.3)'
                                }}>
                                  🟢 Olishga tayyor
                                </span>
                              ) : (
                                <span style={{
                                  background: '#f59e0b', color: '#ffffff',
                                  padding: '4px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800,
                                  boxShadow: '0 2px 8px rgba(245, 158, 11, 0.3)'
                                }}>
                                  ⏳ Yig'ilmoqda
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Store Info Details */}
                    <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontSize: 12, color: '#475569', display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                        <span style={{ color: '#64748b', fontWeight: 600, flexShrink: 0 }}>📍 Joyi:</span>
                        <span style={{ fontWeight: 600, color: '#0f172a' }}>{storeAddress}</span>
                      </div>

                      {storeComment && (
                        <div style={{ fontSize: 11, color: '#d97706', background: '#fffbeb', border: '1px solid #fde68a', padding: '6px 10px', borderRadius: 8 }}>
                          💬 <strong>Izoh:</strong> {storeComment}
                        </div>
                      )}

                      {storePhone && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc', padding: '6px 10px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                          <span style={{ fontSize: 11, color: '#334155' }}>📞 Tel: {storePhone}</span>
                          <a
                            href={`tel:${storePhone}`}
                            style={{ background: '#22c55e', color: '#fff', padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}
                          >
                            <Phone size={11} /> Qo'ng'iroq
                          </a>
                        </div>
                      )}

                      {distanceToStore !== null && (
                        <div style={{ fontSize: 11, color: '#0284c7', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Navigation size={12} /> ~{distanceToStore.toFixed(1)} km masofa (Do'kon nuqtasigacha)
                        </div>
                      )}

                      {options.showRouteButton && (
                        <a
                          href={storeYandexUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            marginTop: 4, width: '100%',
                            background: 'linear-gradient(135deg, #fc3f1d, #e12705)',
                            color: '#ffffff', padding: '10px', borderRadius: 10,
                            fontWeight: 800, fontSize: 12, textDecoration: 'none',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            gap: 6, boxSizing: 'border-box'
                          }}
                        >
                          <Navigation size={15} /> Yandex Marshrut (Do'kon nuqtasiga) <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                  </div>
                );

                const renderProductsList = () => (
                  <div style={{ background: '#ffffff', borderRadius: 12, padding: 12, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#059669', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6, textTransform: 'uppercase' }}>
                      <ShoppingBag size={14} /> Mahsulotlar ro'yxati
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {selectedOrder.items.map((item, idx) => {
                        const description = item.comment || (item as any).description;

                        return (
                          <div key={idx} style={{ background: '#f8fafc', padding: '8px 10px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <div>
                                <div style={{ fontWeight: 600, fontSize: 12, color: '#0f172a' }}>
                                  {item.name} <span style={{ color: '#0284c7', fontWeight: 700 }}>×{item.quantity}</span>
                                </div>
                                {description && (
                                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2, lineHeight: 1.3, fontWeight: 400 }}>
                                    💬 Izoh: {description}
                                  </div>
                                )}
                              </div>
                              <div style={{ fontWeight: 600, fontSize: 12, color: '#059669', whiteSpace: 'nowrap', marginLeft: 8 }}>
                                {(item.price * item.quantity).toLocaleString('ru-RU')} so'm
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {(() => {
                      const deliveryFee = selectedOrder.deliveryFee !== undefined ? Number(selectedOrder.deliveryFee) : 15000;
                      const storeItemsPrice = getOrderStoreItemsPrice(selectedOrder, selectedOrder.storeId);
                      const itemsTotal = storeItemsPrice > 0 ? storeItemsPrice : Math.max(0, (selectedOrder.totalPrice || 0) - deliveryFee);

                      return (
                        <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b' }}>
                            <span>Mahsulotlar narxi:</span>
                            <span style={{ fontWeight: 700, color: '#334155' }}>
                              {itemsTotal.toLocaleString('ru-RU')} so'm
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#0284c7' }}>
                            <span>🚚 Yetkazish narxi (Kuryer):</span>
                            <span style={{ fontWeight: 800 }}>
                              +{deliveryFee.toLocaleString('ru-RU')} so'm
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, marginTop: 2, borderTop: '1px dashed #e2e8f0' }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>Jami to'lov:</span>
                            <span style={{ fontSize: 15, fontWeight: 900, color: '#059669' }}>
                              {selectedOrder.totalPrice.toLocaleString('ru-RU')} so'm
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );

                // 1-HOLAT: Buyurtma qabul qilinmagan (pending / biriktirilmagan)
                if (selectedOrder.status === 'pending' || !selectedOrder.courierId) {
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {/* 1-blok. Do'kon haqida: Nomi, Katta Rasmi, Izoh, Joyi */}
                      {renderStoreCard({ showRouteButton: false })}

                      {/* 2-blok. Mahsulotlar ro'yxati */}
                      {renderProductsList()}

                      {/* 3-blok. [buyurtmani qabul qilish] tugmasi */}
                      <button
                        type="button"
                        onClick={() => handleAcceptOrder(selectedOrder)}
                        style={{
                          width: '100%', background: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
                          color: '#ffffff', border: 'none', padding: '12px', borderRadius: 12,
                          fontSize: 13, fontWeight: 800, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                          boxShadow: '0 4px 14px rgba(14, 165, 233, 0.3)',
                        }}
                      >
                        <CheckCircle size={16} /> Buyurtmani Qabul Qilish
                      </button>
                    </div>
                  );
                }

                // 2-HOLAT: Buyurtma qabul qilindi, kuryerga biriktirildi (arrivedAtStore !== true)
                if (selectedOrder.status === 'accepted' && !selectedOrder.arrivedAtStore) {
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {/* 1-blok. Do'kon haqida: Nomi, Katta Rasmi, [Yandex marshrut] tugmasi (Do'kon nuqtasiga) */}
                      {renderStoreCard({ showRouteButton: true })}

                      {/* 2-blok. [Men Do'konga keldim] suriladigan tugmasi */}
                      <SlideToConfirm
                        text="Men Do'konga keldim"
                        confirmedText="Yetib kelindi ✓"
                        themeColor="amber"
                        icon={<StoreIcon size={18} />}
                        onConfirm={() => handleArrivedAtStore(selectedOrder.id!)}
                      />
                    </div>
                  );
                }

                // 3-HOLAT: Kuryer do'konda, yetib kelgan, buyurtmani kutmoqda
                if (selectedOrder.status === 'accepted' && selectedOrder.arrivedAtStore) {
                  const isReady = selectedOrder.preparationStatus === 'ready';
                  const isCash = selectedOrder.paymentMethod === 'cash';
                  const totalOrderAmount = selectedOrder.totalPrice || 0;
                  const formattedTotalAmount = `${totalOrderAmount.toLocaleString('ru-RU')} so'm`;

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {/* 1-blok. Do'kon haqida: Nomi, Katta Rasmi, toifa: Yig'ilmoqda / Olishga tayyor */}
                      {renderStoreCard({ showRouteButton: false, showStatusBadge: true })}

                      {/* 2-blok. Mahsulotlar ro'yxati */}
                      {renderProductsList()}

                      {/* Naqd to'lov ogohlantirish xabari */}
                      {isCash && (
                        <div style={{
                          background: '#fffbeb',
                          border: '1.5px solid #f59e0b',
                          borderRadius: 12,
                          padding: '12px 14px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          boxShadow: '0 2px 8px rgba(245, 158, 11, 0.08)'
                        }}>
                          <div style={{ fontSize: 22, flexShrink: 0 }}>💵</div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#92400e', lineHeight: 1.45 }}>
                            Do'konga <strong>{formattedTotalAmount}</strong> to'lanishi kerak, va ushbu summani Siz mijozdan olasiz
                          </div>
                        </div>
                      )}

                      {/* 3-blok. [Buyurtmani Do'kondan oldim] suriladigan tugmasi */}
                      <SlideToConfirm
                        text={isReady ? "Buyurtmani Do'kondan oldim" : "Buyurtma tayyor bo'lishi kutilmoqda..."}
                        confirmedText="Mahsulot olindi ✓"
                        themeColor="blue"
                        disabled={!isReady}
                        icon={<ShoppingBag size={18} />}
                        onConfirm={() => handleMarkPickedUp(selectedOrder.id!)}
                      />
                    </div>
                  );
                }

                // 4-HOLAT: Kuryer buyurtmani do'kondan oldi va mijozga tomon harakat boshladi
                if (selectedOrder.status === 'picked_up') {
                  const isCash = selectedOrder.paymentMethod === 'cash';
                  const isCashPaid = !!selectedOrder.cashReceived;
                  const canDeliver = !isCash || isCashPaid;

                  const customerLat = selectedOrder.userLocation?.lat;
                  const customerLng = selectedOrder.userLocation?.lng;
                  const customerYandexUrl = (customerLat && customerLng)
                    ? `https://yandex.uz/maps/?rtext=~${customerLat},${customerLng}&rtt=auto`
                    : `https://yandex.uz/maps/?text=${encodeURIComponent(selectedOrder.userLocation?.address || '')}`;

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {/* 1-blok. Mijoz ma'lumotlari: Ism, tel1, tel2, Manzil, Izoh, [Yandex Marshrut] */}
                      <div style={{ background: '#ffffff', borderRadius: 12, padding: 12, border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ fontSize: 11, fontWeight: 800, color: '#0284c7', textTransform: 'uppercase' }}>
                          👤 Mijoz Ma'lumotlari
                        </div>

                        <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                          {selectedOrder.userName}
                        </div>

                        {/* Tel 1 */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc', padding: '6px 10px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                          <span style={{ fontSize: 11, color: '#334155' }}>📞 Tel 1: {selectedOrder.userPhone}</span>
                          <a
                            href={`tel:${selectedOrder.userPhone}`}
                            style={{ background: '#22c55e', color: '#fff', padding: '4px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}
                          >
                            <Phone size={12} /> Qo'ng'iroq
                          </a>
                        </div>

                        {/* Tel 2 (If available) */}
                        {selectedOrder.userPhone2 && (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc', padding: '6px 10px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                            <span style={{ fontSize: 11, color: '#334155' }}>📞 Tel 2: {selectedOrder.userPhone2}</span>
                            <a
                              href={`tel:${selectedOrder.userPhone2}`}
                              style={{ background: '#22c55e', color: '#fff', padding: '4px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}
                            >
                              <Phone size={12} /> Qo'ng'iroq
                            </a>
                          </div>
                        )}

                        {/* Manzil */}
                        <div style={{ fontSize: 11, color: '#334155', background: '#f8fafc', padding: '8px 10px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                          <span style={{ color: '#64748b', fontWeight: 600 }}>📍 Manzil: </span>
                          {selectedOrder.userLocation?.address || `${customerLat?.toFixed(4)}, ${customerLng?.toFixed(4)}`}
                        </div>

                        {/* Izoh */}
                        {selectedOrder.comment && (
                          <div style={{ fontSize: 11, color: '#d97706', background: '#fffbeb', border: '1px solid #fde68a', padding: '8px 10px', borderRadius: 8 }}>
                            💬 <strong>Izoh:</strong> {selectedOrder.comment}
                          </div>
                        )}

                        {/* Yandex Marshrut */}
                        <a
                          href={customerYandexUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            width: '100%',
                            background: 'linear-gradient(135deg, #fc3f1d, #e12705)',
                            color: '#ffffff',
                            padding: '10px',
                            borderRadius: 10,
                            fontWeight: 800,
                            fontSize: 12,
                            textDecoration: 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            boxSizing: 'border-box',
                            marginTop: 2,
                          }}
                        >
                          <Navigation size={15} /> Yandex Marshrut (Mijozga) <ExternalLink size={12} />
                        </a>
                      </div>

                      {/* 2-blok. Mahsulotlar ro'yxati */}
                      {renderProductsList()}

                      {/* 3-blok. Naqd pul olindi / Karta orqali to'langan */}
                      {isCash ? (
                        isCashPaid ? (
                          <div style={{
                            background: '#dcfce7',
                            border: '1.5px solid #86efac',
                            borderRadius: 12,
                            padding: '12px 14px',
                            textAlign: 'center',
                            color: '#15803d',
                            fontWeight: 800,
                            fontSize: 13,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6
                          }}>
                            ✅ Naqd pul olindi ({(selectedOrder.totalPrice || 0).toLocaleString('ru-RU')} so'm)
                          </div>
                        ) : (
                          <SlideToConfirm
                            text={`Naqd pul olindi (${(selectedOrder.totalPrice || 0).toLocaleString('ru-RU')} so'm)`}
                            confirmedText="Pul olindi ✓"
                            themeColor="emerald"
                            icon={<span style={{ fontSize: 18 }}>💵</span>}
                            onConfirm={() => handleCashReceived(selectedOrder.id!)}
                          />
                        )
                      ) : (
                        <div style={{
                          background: '#e0f2fe',
                          border: '1px solid #bae6fd',
                          borderRadius: 10, padding: '10px',
                          textAlign: 'center', color: '#0284c7', fontWeight: 800, fontSize: 12,
                        }}>
                          💳 Karta orqali to'langan
                        </div>
                      )}

                      {/* 4-blok. [Mijozga topshirdim] suriladigan tugmasi */}
                      <SlideToConfirm
                        text={canDeliver ? "Mijozga topshirdim" : (isCash && !isCashPaid ? "Avval naqd pulni tasdiqlang" : "Mijozga topshirdim")}
                        confirmedText="Yetkazildi ✓"
                        themeColor="emerald"
                        disabled={!canDeliver}
                        icon={<CheckCircle size={18} />}
                        onConfirm={() => handleMarkDelivered(selectedOrder.id!)}
                      />
                    </div>
                  );
                }

                // 5-HOLAT: Buyurtma mijozga berilgan, yetkazilgan, yopilgan
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* 1-blok. Mahsulotlar ro'yxati */}
                    {renderProductsList()}

                    {/* 2-blok. Bajarilish vaqtlari */}
                    <div style={{ background: '#ffffff', borderRadius: 12, padding: '10px 12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        ⏱️ Bajarilish Vaqtlari
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, borderBottom: '1px solid #f1f5f9', paddingBottom: 5 }}>
                        <span style={{ color: '#64748b' }}>1) Qabul qilindi:</span>
                        <span style={{ color: selectedOrder.acceptedAt ? '#0284c7' : '#94a3b8', fontWeight: 700 }}>
                          {selectedOrder.acceptedAt ? formatShortDateTime(selectedOrder.acceptedAt) : '—'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, paddingTop: 2 }}>
                        <span style={{ color: '#64748b' }}>2) Topshirildi:</span>
                        <span style={{ color: selectedOrder.deliveredAt ? '#059669' : '#94a3b8', fontWeight: 700 }}>
                          {selectedOrder.deliveredAt ? formatShortDateTime(selectedOrder.deliveredAt) : '—'}
                        </span>
                      </div>
                    </div>

                    {/* Hech qanday tugma yo'q */}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* STORE DETAILS MODAL */}
      {selectedStore && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1000,
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
        }}>
          <div style={{
            width: '100%', maxWidth: 540, maxHeight: '90vh',
            background: '#ffffff',
            borderTopLeftRadius: 24, borderTopRightRadius: 24,
            border: '1px solid #e2e8f0',
            display: 'flex', flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 -10px 40px rgba(0,0,0,0.15)',
          }}>
            {/* Header */}
            <div style={{
              padding: '14px 18px', borderBottom: '1px solid #e2e8f0',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: '#f8fafc',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 22 }}>🏪</span>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#15803d' }}>{selectedStore.name}</div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>Do'kon ma'lumotlari va joylashuvi</div>
                </div>
              </div>

              <button
                onClick={() => setSelectedStore(null)}
                style={{ background: '#ffffff', border: '1px solid #cbd5e1', color: '#64748b', borderRadius: '50%', width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
              
              {/* Store Card Info */}
              <div style={{ background: '#f8fafc', borderRadius: 16, padding: 14, border: '1px solid #e2e8f0' }}>
                {selectedStore.imageUrl && (
                  <img src={selectedStore.imageUrl} alt={selectedStore.name} style={{ width: '100%', height: 140, borderRadius: 12, objectFit: 'cover', marginBottom: 12 }} />
                )}

                <div style={{ fontWeight: 800, fontSize: 18, color: '#0f172a', marginBottom: 6 }}>
                  {selectedStore.name}
                </div>

                <div style={{ fontSize: 13, color: '#475569', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MapPin size={14} style={{ color: '#059669' }} />
                  <span>{selectedStore.address}</span>
                </div>

                {selectedStore.phone && (
                  <div style={{ fontSize: 13, color: '#0284c7', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Phone size={14} />
                    <a href={`tel:${selectedStore.phone}`} style={{ color: '#0284c7', textDecoration: 'none', fontWeight: 700 }}>
                      {selectedStore.phone}
                    </a>
                  </div>
                )}

                {selectedStore.comment && (
                  <div style={{ fontSize: 12, color: '#d97706', marginTop: 6, background: '#fffbeb', border: '1px solid #fde68a', padding: 8, borderRadius: 8 }}>
                    ℹ️ {selectedStore.comment}
                  </div>
                )}

                {/* 4:3 Format Embedded Map showing Store Location Pin */}
                {selectedStore.location?.lat && selectedStore.location?.lng ? (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <MapPin size={15} style={{ color: '#0284c7' }} /> Do'kon joylashuvi (Xarita)
                    </div>
                    <div style={{
                      width: '100%',
                      aspectRatio: '4 / 3',
                      borderRadius: 14,
                      overflow: 'hidden',
                      border: '1px solid #cbd5e1',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                      position: 'relative',
                    }}>
                      <iframe
                        title={`${selectedStore.name} xaritasi`}
                        width="100%"
                        height="100%"
                        frameBorder="0"
                        src={`https://yandex.uz/map-widget/v1/?ll=${selectedStore.location.lng},${selectedStore.location.lat}&z=16&pt=${selectedStore.location.lng},${selectedStore.location.lat},pm2rdm`}
                        style={{ border: 0, width: '100%', height: '100%' }}
                      />
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: '#f1f5f9', color: '#64748b', fontSize: 12, textAlign: 'center' }}>
                    📍 Xaritada joylashuv kiritilmagan
                  </div>
                )}

                {/* Do'kon rasmlari panorama slayderi (2 sekundda almashadi) */}
                <StorePanoramaCarousel store={selectedStore} />
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ADMIN CHAT MODAL */}
      {showChat && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1100,
          background: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
        }}>
          <div style={{
            width: '100%', maxWidth: 480, height: '85vh',
            background: '#ffffff',
            borderTopLeftRadius: 24, borderTopRightRadius: 24,
            border: '1px solid #e2e8f0',
            display: 'flex', flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 -10px 40px rgba(0,0,0,0.15)',
          }}>
            {/* Header */}
            <div style={{
              padding: '14px 18px', background: '#0284c7', color: '#ffffff',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MessageSquare size={20} />
                <span style={{ fontWeight: 900, fontSize: 16 }}>Admin CHAT</span>
              </div>
              <button onClick={() => setShowChat(false)} style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            {/* Messages */}
            <div style={{ flex: 1, padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, background: '#f8fafc' }}>
              {messages.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#64748b', marginTop: 40, fontSize: 13 }}>
                  Admin bilan suhbat boshlanmagan. Savol, taklif yoki skrinshot yuborishingiz mumkin!
                </div>
              ) : (
                messages.map(msg => {
                  const isMe = msg.sender === 'user';
                  return (
                    <div
                      key={msg.id}
                      style={{
                        alignSelf: isMe ? 'flex-end' : 'flex-start',
                        maxWidth: '80%',
                        background: isMe ? '#0284c7' : '#ffffff',
                        color: isMe ? '#ffffff' : '#0f172a',
                        border: isMe ? 'none' : '1px solid #cbd5e1',
                        padding: '10px 14px',
                        borderRadius: isMe ? '16px 16px 2px 16px' : '16px 16px 16px 2px',
                        fontSize: 13,
                        lineHeight: 1.4,
                        boxShadow: '0 2px 6px rgba(0,0,0,0.05)',
                      }}
                    >
                      {msg.imageUrl && (
                        <a href={msg.imageUrl} target="_blank" rel="noopener noreferrer" style={{ display: 'block', marginBottom: msg.text ? 6 : 0 }}>
                          <img src={msg.imageUrl} alt="Chat rasm" style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 10, objectFit: 'cover' }} />
                        </a>
                      )}
                      {msg.text && <div>{msg.text}</div>}
                      <div style={{ fontSize: 10, color: isMe ? 'rgba(255,255,255,0.8)' : '#64748b', textAlign: 'right', marginTop: 4 }}>
                        {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatMessagesEndRef} />
            </div>

            {/* Selected image preview */}
            {chatPreviewUrl && (
              <div style={{ padding: '8px 14px', background: '#f1f5f9', borderTop: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ position: 'relative' }}>
                  <img src={chatPreviewUrl} alt="Tanlangan rasm" style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover' }} />
                  <button type="button" onClick={removeSelectedChatFile} style={{ position: 'absolute', top: -6, right: -6, background: '#ef4444', color: 'white', borderRadius: '50%', border: 'none', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <X size={12} />
                  </button>
                </div>
                <div style={{ fontSize: 11, color: '#64748b', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedChatFile?.name}
                </div>
              </div>
            )}

            {/* Input form */}
            <form onSubmit={handleSendMessage} style={{ padding: 12, borderTop: '1px solid #e2e8f0', display: 'flex', gap: 8, background: '#ffffff', alignItems: 'center' }}>
              <input type="file" accept="image/*" ref={chatFileInputRef} style={{ display: 'none' }} onChange={handleChatFileChange} />
              <button
                type="button"
                onClick={() => chatFileInputRef.current?.click()}
                style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 12, width: 42, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: selectedChatFile ? '#0284c7' : '#64748b', flexShrink: 0 }}
                title="Rasm / Skrinshot yuborish"
              >
                <ImageIcon size={20} />
              </button>
              <input
                type="text"
                placeholder="Xabar yozing..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                style={{ flex: 1, background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 12, padding: '0 12px', height: 42, color: '#0f172a', fontSize: 13, outline: 'none' }}
              />
              <button
                type="submit"
                disabled={chatUploading || (!chatInput.trim() && !selectedChatFile)}
                style={{ background: '#0284c7', color: '#ffffff', border: 'none', borderRadius: 12, width: 44, height: 42, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
              >
                {chatUploading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* FIXED BOTTOM NAVIGATION BAR */}
      <nav style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        margin: '0 auto',
        width: '100%',
        maxWidth: 480,
        minHeight: 'calc(64px + env(safe-area-inset-bottom, 0px))',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        background: '#ffffff',
        borderTop: '1px solid #cbd5e1',
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        alignItems: 'center',
        zIndex: 1100,
        boxShadow: '0 -4px 16px rgba(0,0,0,0.06)',
        boxSizing: 'border-box',
      }}>
        {/* 1. Buyurtmalar */}
        <button
          type="button"
          onClick={() => {
            setMainTab('orders');
            setSelectedOrderId(null);
            setSelectedStore(null);
            setShowChat(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          style={{
            background: 'none',
            border: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            cursor: 'pointer',
            color: mainTab === 'orders' ? '#0284c7' : '#64748b',
            padding: '6px 0',
          }}
        >
          <Package size={20} style={{ color: mainTab === 'orders' ? '#0284c7' : '#64748b' }} />
          <span style={{ fontSize: 10, fontWeight: mainTab === 'orders' ? 800 : 600 }}>Buyurtmalar</span>
        </button>

        {/* 2. Do'konlar */}
        <button
          type="button"
          onClick={() => {
            setMainTab('stores');
            setSelectedOrderId(null);
            setSelectedStore(null);
            setShowChat(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          style={{
            background: 'none',
            border: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            cursor: 'pointer',
            color: mainTab === 'stores' ? '#059669' : '#64748b',
            padding: '6px 0',
          }}
        >
          <StoreIcon size={20} style={{ color: mainTab === 'stores' ? '#059669' : '#64748b' }} />
          <span style={{ fontSize: 10, fontWeight: mainTab === 'stores' ? 800 : 600 }}>Do'konlar</span>
        </button>

        {/* 3. Hisobotlar */}
        <button
          type="button"
          onClick={() => {
            setMainTab('reports');
            setSelectedOrderId(null);
            setSelectedStore(null);
            setShowChat(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          style={{
            background: 'none',
            border: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            cursor: 'pointer',
            color: mainTab === 'reports' ? '#0284c7' : '#64748b',
            padding: '6px 0',
          }}
        >
          <BarChart2 size={20} style={{ color: mainTab === 'reports' ? '#0284c7' : '#64748b' }} />
          <span style={{ fontSize: 10, fontWeight: mainTab === 'reports' ? 800 : 600 }}>Hisobotlar</span>
        </button>

        {/* 4. AdminChat */}
        <button
          type="button"
          onClick={() => setShowChat(true)}
          style={{
            background: 'none',
            border: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            cursor: 'pointer',
            color: showChat ? '#0284c7' : '#64748b',
            padding: '6px 0',
            position: 'relative',
          }}
        >
          <div style={{ position: 'relative' }}>
            <MessageSquare size={20} style={{ color: showChat ? '#0284c7' : '#64748b' }} />
            {unreadCount > 0 && (
              <span style={{
                position: 'absolute',
                top: -4,
                right: -8,
                background: '#ef4444',
                color: '#ffffff',
                fontSize: 9,
                fontWeight: 900,
                borderRadius: '50%',
                width: 16,
                height: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid #ffffff',
              }}>
                {unreadCount}
              </span>
            )}
          </div>
          <span style={{ fontSize: 10, fontWeight: showChat ? 800 : 600 }}>AdminChat</span>
        </button>
      </nav>

    </div>
  );
};

export default CourierPage;
