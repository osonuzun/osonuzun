import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingCart, Minus, Plus, Trash2, MapPin, Phone,
  MessageSquare, ArrowLeft, CheckCircle, Store, Send, X, User,
  Navigation, FileText, Check, AlertCircle, ShoppingBag, Home,
  Copy, CheckCheck, CreditCard
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../App';
import { SupportChatModal } from '../components/SupportChatModal';
import {
  createOrder,
  validateAndRecalculateOrder,
  getUserOrders,
  subscribeToMessages,
  sendMessage,
  subscribeToChats,
  getAdminSettings,
  subscribeAdminSettings,
  getStores,
  subscribeStores,
  getUserProfiles,
  updateUserProfile,
  subscribeServiceBoundary,
  DEFAULT_SERVICE_BOUNDARY
} from '../firebase/firestore';
import { uploadReceiptImage } from '../firebase/storage';
import { formatUzPhone } from '../utils/validators';
import {
  generateCustomOrderId,
  getEffectiveMinOrderAmount,
  getEffectiveMaxOrderAmount
} from '../utils/orderUtils';
import { isPointInPolygon, getPolygonCenter, ServiceBoundaryConfig, LatLngPoint } from '../utils/geoUtils';
import { Message, Store as StoreType } from '../types';
import toast from 'react-hot-toast';

declare global {
  interface Window {
    L: any;
  }
}

const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { items, incrementItem, decrementItem, removeItem, clearCart, totalPrice } = useCart();

  // Delivery fee & commission rates loaded from admin settings
  const [standardDeliveryFee, setStandardDeliveryFee] = useState<number>(15000);
  const [standardStoreCommission, setStandardStoreCommission] = useState<number>(10);
  const [standardCourierCommission, setStandardCourierCommission] = useState<number>(0);
  const [standardMinOrderAmount, setStandardMinOrderAmount] = useState<number | null>(null);
  const [standardMaxOrderAmount, setStandardMaxOrderAmount] = useState<number | null>(null);
  const [standardServiceFee, setStandardServiceFee] = useState<number>(0);

  // User form details
  const [userName, setUserName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [phone2, setPhone2] = useState('+998 ');
  const [accountPhone, setAccountPhone] = useState('');
  const [comment, setComment] = useState('');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [activeOrdersCount, setActiveOrdersCount] = useState(0);
  const [copiedCard, setCopiedCard] = useState(false);

  // Always scroll to top when CartPage opens
  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  // Subscribe to user active orders for badge
  useEffect(() => {
    if (!user) return;
    const unsub = getUserOrders(user.uid, (orders) => {
      const active = orders.filter(
        o => o.status !== 'delivered' && o.status !== 'cancelled' && o.status !== 'purged'
      );
      setActiveOrdersCount(active.length);
    });
    return () => unsub();
  }, [user]);

  // Keep previously saved location only as initial map center; user must confirm pickup point for the order
  useEffect(() => {
    const savedLoc = localStorage.getItem('userSavedLocation');
    if (savedLoc) {
      try {
        const parsedLoc = JSON.parse(savedLoc);
        if (parsedLoc && typeof parsedLoc.lat === 'number' && typeof parsedLoc.lng === 'number') {
          savedFallbackLocationRef.current = parsedLoc;
        }
      } catch (e) {
        console.error(e);
      }
    }
  }, []);

  // Fetch registered user profile in background ONLY for accountPhone (used for custom Order ID)
  useEffect(() => {
    if (!user) return;
    const stored = localStorage.getItem('userProfile');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (parsed.phone) {
          setAccountPhone(parsed.phone);
        }
        if (parsed.location && !savedFallbackLocationRef.current) {
          savedFallbackLocationRef.current = parsed.location;
        }
      } catch (e) {
        console.error(e);
      }
    }

    getUserProfiles().then(allUsers => {
      const prof = allUsers.find(u => u.uid === user.uid || (user.email && u.email === user.email));
      if (prof) {
        if (prof.phone) setAccountPhone(prof.phone);
        if (prof.location && !savedFallbackLocationRef.current) {
          savedFallbackLocationRef.current = prof.location;
        }
      }
    }).catch(err => console.error('Failed to load user profiles in cart:', err));
    // eslint-disable-next-deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Confirmation modal state
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Payment flow state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | null>(null);
  const [allowCash, setAllowCash] = useState<boolean>(true);
  const [allowCard, setAllowCard] = useState<boolean>(true);
  const [cashOrderLimit, setCashOrderLimit] = useState<number | string | null>('-');
  const [storesList, setStoresList] = useState<StoreType[]>([]);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState('');

  // Admin Chat Widget State
  const [showChat, setShowChat] = useState(false);
  const [chatMessages, setChatMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatId, setChatId] = useState(user?.uid || 'guest');
  const [unreadCount, setUnreadCount] = useState(0);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<any>(null);
  const leafletMarkerRef = useRef<any>(null);

  const confirmMapRef = useRef<HTMLDivElement>(null);
  const confirmLeafletMapRef = useRef<any>(null);

  // Map Modal & Boundary Validation State (Always Google Hybrid)
  const [draftLocation, setDraftLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isDraftOutOfZone, setIsDraftOutOfZone] = useState<boolean>(false);
  const [isOutOfZone, setIsOutOfZone] = useState<boolean>(false);
  const [serviceBoundary, setServiceBoundary] = useState<ServiceBoundaryConfig>(DEFAULT_SERVICE_BOUNDARY);
  const serviceBoundaryRef = useRef<ServiceBoundaryConfig>(DEFAULT_SERVICE_BOUNDARY);
  const boundaryPolygonLayerRef = useRef<any>(null);
  const userManuallySetLocationRef = useRef<boolean>(false);
  const savedFallbackLocationRef = useRef<{ lat: number; lng: number } | null>(null);

  const checkPointInBoundary = (lat: number, lng: number, customBoundary?: ServiceBoundaryConfig): boolean => {
    const boundary = customBoundary || serviceBoundaryRef.current;
    if (boundary && boundary.enabled === false) {
      return true;
    }
    if (boundary && boundary.polygon && boundary.polygon.length >= 3) {
      return isPointInPolygon({ lat, lng }, boundary.polygon);
    }
    return true;
  };

  const validateBoundary = (lat: number, lng: number, customBoundary?: ServiceBoundaryConfig, showToast = true): boolean => {
    const isInside = checkPointInBoundary(lat, lng, customBoundary);
    const out = !isInside;
    setIsOutOfZone(out);
    if (out && showToast) {
      toast.error("🚫 Belgilangan nuqta xizmat ko'rsatish chegarasidan tashqarida! Iltimos, xaritadagi ko'k chegara maydoni ichidagi manzilni tanlang.", { id: 'out-of-zone-toast', duration: 4000 });
    }
    return !out;
  };

  // Subscribe to real-time Service Boundary from Firestore
  useEffect(() => {
    const unsubBoundary = subscribeServiceBoundary((boundary) => {
      setServiceBoundary(boundary);
      serviceBoundaryRef.current = boundary;

      const zoneCenter = boundary?.center && typeof boundary.center.lat === 'number'
        ? boundary.center
        : (boundary?.polygon && boundary.polygon.length >= 3 ? getPolygonCenter(boundary.polygon) : (DEFAULT_SERVICE_BOUNDARY.center || { lat: 38.3075, lng: 67.9250 }));
      const zoneZoom = boundary?.zoom || 13;

      // Update polygon on interactive map if modal is open
      const map = leafletMapRef.current;
      const L = window.L;
      if (map && L && boundary) {
        if (boundaryPolygonLayerRef.current) {
          boundaryPolygonLayerRef.current.remove();
          boundaryPolygonLayerRef.current = null;
        }

        if (boundary.enabled !== false && boundary.polygon && boundary.polygon.length >= 3) {
          const latLngs = boundary.polygon.map(p => [p.lat, p.lng]);
          const poly = L.polygon(latLngs, {
            color: '#0284c7',
            fillColor: '#38bdf8',
            fillOpacity: 0.14,
            weight: 2.5,
            dashArray: '6, 8'
          }).addTo(map);
          boundaryPolygonLayerRef.current = poly;
        }
      }

      // Only revalidate if user has already selected a location for this order
      if (userManuallySetLocationRef.current) {
        setLocation((prevLoc) => {
          if (prevLoc) {
            validateBoundary(prevLoc.lat, prevLoc.lng, boundary, false);
          }
          return prevLoc;
        });
      }
    });

    return () => {
      if (typeof unsubBoundary === 'function') unsubBoundary();
    };
  }, []);

  const GOOGLE_HYBRID_TILE_URL = 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';

  // Load Admin Settings & Stores with real-time sync
  useEffect(() => {
    const unsubAdmin = subscribeAdminSettings(settings => {
      if (settings) {
        if (settings.deliveryFee !== undefined) {
          setStandardDeliveryFee(Number(settings.deliveryFee));
        }
        if (settings.defaultStoreCommission !== undefined) {
          setStandardStoreCommission(Number(settings.defaultStoreCommission));
        }
        if (settings.defaultCourierCommission !== undefined) {
          setStandardCourierCommission(Number(settings.defaultCourierCommission));
        }
        if (settings.allowCash !== undefined) {
          setAllowCash(Boolean(settings.allowCash));
        }
        if (settings.allowCard !== undefined) {
          setAllowCard(Boolean(settings.allowCard));
        }
        if (settings.cashOrderLimit !== undefined) {
          setCashOrderLimit(settings.cashOrderLimit);
        }
        setStandardMinOrderAmount(
          settings.standardMinOrderAmount !== undefined && settings.standardMinOrderAmount !== null && Number(settings.standardMinOrderAmount) > 0
            ? Number(settings.standardMinOrderAmount)
            : null
        );
        setStandardMaxOrderAmount(
          settings.standardMaxOrderAmount !== undefined && settings.standardMaxOrderAmount !== null && Number(settings.standardMaxOrderAmount) > 0
            ? Number(settings.standardMaxOrderAmount)
            : null
        );
        setStandardServiceFee(
          settings.serviceFee !== undefined && settings.serviceFee !== null && Number(settings.serviceFee) > 0
            ? Number(settings.serviceFee)
            : 0
        );
      }
    });

    const unsubStores = subscribeStores((stores) => {
      setStoresList(stores);
    });

    return () => {
      if (typeof unsubAdmin === 'function') unsubAdmin();
      if (typeof unsubStores === 'function') unsubStores();
    };
  }, []);

  // Compute store-level payment permissions and delivery fee for items currently in cart
  const cartStoreIds = Array.from(new Set(items.map(item => item.storeId).filter(Boolean)));
  const cartStores = storesList.filter(s => s.id && cartStoreIds.includes(s.id));

  const storeAllowsCash = cartStores.length > 0 ? cartStores.every(s => s.allowCash !== false) : true;
  const storeAllowsCard = cartStores.length > 0 ? cartStores.every(s => s.allowCard !== false) : true;

  const effectiveAllowCash = allowCash && storeAllowsCash;
  const effectiveAllowCard = allowCard && storeAllowsCard;

  // Calculate dynamic delivery fee: if store has custom delivery fee, use it; otherwise use system standard fee
  const deliveryFee = useMemo(() => {
    if (items.length === 0) return 0;
    if (cartStores.length > 0) {
      const primaryStore = cartStores[0];
      if (primaryStore.useStandardDelivery === false && primaryStore.deliveryFee !== undefined && Number(primaryStore.deliveryFee) >= 0) {
        return Number(primaryStore.deliveryFee);
      }
    }
    return standardDeliveryFee;
  }, [items.length, cartStores, standardDeliveryFee]);

  const isCustomStoreDelivery = cartStores.length > 0 && cartStores[0]?.useStandardDelivery === false && cartStores[0]?.deliveryFee !== undefined;

  const effectiveServiceFee = items.length > 0 && standardServiceFee > 0 ? standardServiceFee : 0;

  const finalTotalPrice = totalPrice + (items.length > 0 ? deliveryFee : 0) + effectiveServiceFee;

  // Naqd pul limiti tekshiruvi
  const numericCashLimit = useMemo(() => {
    if (cashOrderLimit === '-' || cashOrderLimit === null || cashOrderLimit === undefined || cashOrderLimit === '' || cashOrderLimit === 'Cheksiz') {
      return null;
    }
    const parsed = typeof cashOrderLimit === 'number' ? cashOrderLimit : Number(String(cashOrderLimit).replace(/[^\d.-]/g, ''));
    return (!isNaN(parsed) && parsed > 0) ? parsed : null;
  }, [cashOrderLimit]);

  const isCashLimitExceeded = numericCashLimit !== null && finalTotalPrice > numericCashLimit;

  // Subscribe to Chat with Admin
  useEffect(() => {
    if (!user) return;
    const currentChatId = user.uid;
    setChatId(currentChatId);

    const unsubMsgs = subscribeToMessages(currentChatId, (msgs) => {
      setChatMessages(msgs);
    });

    const unsubChats = subscribeToChats((chats) => {
      const myChat = chats.find(c => c.userId === user.uid);
      if (myChat) {
        setUnreadCount(myChat.unreadCountUser || 0);
      }
    });

    return () => {
      unsubMsgs();
      unsubChats();
    };
  }, [user]);

  const ensureLeafletLoaded = async () => {
    if (window.L) return window.L;
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }
    await new Promise<void>((resolve, reject) => {
      if (window.L) {
        resolve();
        return;
      }
      const existing = document.getElementById('leaflet-js') as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', (e) => reject(e), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.id = 'leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = () => resolve();
      script.onerror = reject;
      document.head.appendChild(script);
    });
    return window.L;
  };

  const getZoneCenter = () => {
    const boundary = serviceBoundaryRef.current;
    return boundary?.center && typeof boundary.center.lat === 'number'
      ? boundary.center
      : (boundary?.polygon && boundary.polygon.length >= 3
        ? getPolygonCenter(boundary.polygon)
        : (DEFAULT_SERVICE_BOUNDARY.center || { lat: 38.3075, lng: 67.9250 }));
  };

  // Load Leaflet dynamically for Map Modal (always Google Hybrid)
  const initLeafletMap = async (customLat?: number, customLng?: number) => {
    if (!mapContainerRef.current) return;

    const L = await ensureLeafletLoaded();
    if (!L || !mapContainerRef.current) return;

    if (leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
    }

    const boundary = serviceBoundaryRef.current;
    const zoneCenter = getZoneCenter();
    const zoneZoom = boundary?.zoom || 14;

    const targetLat = customLat !== undefined ? customLat : (location?.lat ?? zoneCenter.lat);
    const targetLng = customLng !== undefined ? customLng : (location?.lng ?? zoneCenter.lng);

    const map = L.map(mapContainerRef.current).setView([targetLat, targetLng], zoneZoom);

    L.tileLayer(GOOGLE_HYBRID_TILE_URL, {
      maxZoom: 20,
      attribution: '© Google Maps (Gibrid)'
    }).addTo(map);

    // Render Service Boundary Polygon if defined and enabled
    if (boundary && boundary.enabled !== false && boundary.polygon && boundary.polygon.length >= 3) {
      const latLngs = boundary.polygon.map(p => [p.lat, p.lng]);
      const poly = L.polygon(latLngs, {
        color: '#0284c7',
        fillColor: '#38bdf8',
        fillOpacity: 0.14,
        weight: 2.5,
        dashArray: '6, 8'
      }).addTo(map);
      boundaryPolygonLayerRef.current = poly;
    }

    const marker = L.marker([targetLat, targetLng], { draggable: true }).addTo(map);

    const handleDraftLatLngChange = (newLat: number, newLng: number) => {
      setDraftLocation({ lat: newLat, lng: newLng });
      const inside = checkPointInBoundary(newLat, newLng);
      setIsDraftOutOfZone(!inside);
      if (!inside) {
        toast.error("🚫 Belgilangan nuqta xizmat ko'rsatish chegarasidan tashqarida! Iltimos, ko'k chegara ichidan tanlang.", { id: 'out-of-zone-toast', duration: 3500 });
      }
    };

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      handleDraftLatLngChange(pos.lat, pos.lng);
    });

    map.on('click', (e: any) => {
      const { lat: clickLat, lng: clickLng } = e.latlng;
      marker.setLatLng([clickLat, clickLng]);
      handleDraftLatLngChange(clickLat, clickLng);
    });

    setDraftLocation({ lat: targetLat, lng: targetLng });
    setIsDraftOutOfZone(!checkPointInBoundary(targetLat, targetLng));

    leafletMapRef.current = map;
    leafletMarkerRef.current = marker;

    setTimeout(() => {
      if (leafletMapRef.current) {
        leafletMapRef.current.invalidateSize();
        leafletMapRef.current.setView([targetLat, targetLng], zoneZoom);
      }
    }, 180);
  };

  // Initialize or destroy interactive map strictly when Map Modal opens/closes
  useEffect(() => {
    if (!showMap) {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        leafletMarkerRef.current = null;
        boundaryPolygonLayerRef.current = null;
      }
      return;
    }

    const timer = setTimeout(() => {
      const fallbackCenter = getZoneCenter();
      const targetLat = draftLocation?.lat ?? location?.lat ?? fallbackCenter.lat;
      const targetLng = draftLocation?.lng ?? location?.lng ?? fallbackCenter.lng;
      initLeafletMap(targetLat, targetLng);
    }, 80);

    return () => {
      clearTimeout(timer);
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        leafletMarkerRef.current = null;
        boundaryPolygonLayerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMap]);

  const openMapModal = () => {
    const fallbackCenter = getZoneCenter();
    const initial = location || savedFallbackLocationRef.current || fallbackCenter;
    setDraftLocation({ lat: initial.lat, lng: initial.lng });
    setIsDraftOutOfZone(!checkPointInBoundary(initial.lat, initial.lng));
    setShowMap(true);
  };

  // Read-only Gibrid map display in confirmation modal
  useEffect(() => {
    if (!showConfirmModal) {
      if (confirmLeafletMapRef.current) {
        confirmLeafletMapRef.current.remove();
        confirmLeafletMapRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!confirmMapRef.current) return;
      const L = await ensureLeafletLoaded().catch(() => null);
      if (!L || cancelled || !confirmMapRef.current) return;

      if (confirmLeafletMapRef.current) {
        confirmLeafletMapRef.current.remove();
        confirmLeafletMapRef.current = null;
      }

      const lat = location?.lat || 41.2995;
      const lng = location?.lng || 69.2401;

      // Map is read-only (clicking does NOT select a point), zoom is enabled, Gibrid satellite layer used
      const confirmMap = L.map(confirmMapRef.current, {
        zoomControl: true,
        scrollWheelZoom: true,
        doubleClickZoom: true,
        touchZoom: true,
        dragging: true,
      }).setView([lat, lng], 16);

      L.tileLayer(GOOGLE_HYBRID_TILE_URL, {
        maxZoom: 20,
        attribution: '© Google Maps (Gibrid)'
      }).addTo(confirmMap);

      // Render polygon boundary on confirmation map
      const boundary = serviceBoundaryRef.current;
      if (boundary && boundary.enabled !== false && boundary.polygon && boundary.polygon.length >= 3) {
        const latLngs = boundary.polygon.map(p => [p.lat, p.lng]);
        L.polygon(latLngs, {
          color: '#0284c7',
          fillColor: '#38bdf8',
          fillOpacity: 0.15,
          weight: 2.5,
          dashArray: '6, 8'
        }).addTo(confirmMap);
      }

      L.marker([lat, lng], { draggable: false }).addTo(confirmMap);

      confirmLeafletMapRef.current = confirmMap;
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (confirmLeafletMapRef.current) {
        confirmLeafletMapRef.current.remove();
        confirmLeafletMapRef.current = null;
      }
    };
  }, [showConfirmModal, location]);

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Brauzeringiz GPS xizmatini qo'llab-quvvatlamaydi");
      return;
    }
    setLocating(true);

    const onSuccess = (pos: GeolocationPosition) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      setDraftLocation({ lat, lng });
      const inside = checkPointInBoundary(lat, lng);
      setIsDraftOutOfZone(!inside);
      if (!inside) {
        toast.error("🚫 GPS aniqlagan nuqta xizmat ko'rsatish chegarasidan tashqarida! Xaritadan ko'k chegara ichidagi joyni tanlang.", { id: 'out-of-zone-toast', duration: 4000 });
      }

      if (leafletMapRef.current && leafletMarkerRef.current) {
        leafletMarkerRef.current.setLatLng([lat, lng]);
        leafletMapRef.current.setView([lat, lng], 16);
      } else if (showMap) {
        initLeafletMap(lat, lng);
      }

      setLocating(false);
      toast.success('Mijoz turgan nuqta GPS orqali aniqlandi! 📍');
    };

    const onError = (err: GeolocationPositionError) => {
      console.warn('GPS High Accuracy failed, trying standard accuracy:', err);
      navigator.geolocation.getCurrentPosition(
        onSuccess,
        (fallbackErr) => {
          setLocating(false);
          console.error('GPS error:', fallbackErr);
          toast.error("GPS orqali qabul qilish nuqtasini aniqlab bo'lmadi. Xaritadan o'z nuqtangizni belgilashingiz mumkin.");
        },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
      );
    };

    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 10000
    });
  };

  const handleSaveMapPoint = async () => {
    const selectedLoc = draftLocation || location || getZoneCenter();
    const isInside = validateBoundary(selectedLoc.lat, selectedLoc.lng, undefined, true);
    setIsDraftOutOfZone(!isInside);
    if (!isInside) {
      return;
    }

    userManuallySetLocationRef.current = true;
    setLocation(selectedLoc);
    localStorage.setItem('userSavedLocation', JSON.stringify(selectedLoc));

    // Only fill address from reverse geocoding if user hasn't typed an address yet
    if (!address.trim()) {
      fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${selectedLoc.lat}&lon=${selectedLoc.lng}`)
        .then(res => res.json())
        .then(data => {
          const addrText = data?.display_name || data?.address?.road || '';
          if (addrText) {
            setAddress(curr => curr.trim() ? curr : addrText);
          }
        })
        .catch(() => {});
    }

    if (user?.uid) {
      updateUserProfile(user.uid, {
        location: selectedLoc
      } as any).catch(err => console.error('Failed to update user profile location:', err));
    }

    setShowMap(false);
    toast.success('Qabul qilish nuqtasi saqlandi! 📍');
  };

  // Form validation before opening confirm modal
  const handleInitiateOrder = () => {
    if (items.length === 0) {
      toast.error("Savatingiz bo'sh");
      return;
    }
    const trimmedName = userName.trim();
    if (!trimmedName) {
      toast.error('Ismingizni kiriting');
      return;
    }
    if (trimmedName.length < 3) {
      toast.error("Ismingiz kamida 3 ta belgidan iborat bo'lishi kerak");
      return;
    }

    const cleanP1 = phone.replace(/\D/g, '');
    if (cleanP1.length < 12) {
      toast.error("1-telefon raqamingizni (asosiy raqam) to'liq kiriting (+998 ...)");
      return;
    }

    // Tel 2 ixtiyoriy: faqat kiritila boshlangan bo'lsa to'liq va takrorlanmasligini tekshiramiz
    const cleanP2 = phone2.replace(/\D/g, '');
    const hasTypedPhone2 = cleanP2.length > 3;
    if (hasTypedPhone2 && cleanP2.length < 12) {
      toast.error("2-telefon raqamingizni to'liq kiriting yoki bo'sh qoldiring (+998 ...)");
      return;
    }

    if (hasTypedPhone2 && cleanP1 === cleanP2) {
      toast.error("1-telefon va 2-telefon raqamlari bir xil bo'lmasligi kerak.");
      return;
    }

    const trimmedAddress = address.trim();
    if (!trimmedAddress) {
      toast.error('Manzilingizni kiriting');
      return;
    }
    if (trimmedAddress.length < 3) {
      toast.error("Manzil kamida 3 ta belgidan iborat bo'lishi kerak");
      return;
    }

    if (!location) {
      toast.error("Iltimos, qabul qilish nuqtasini tanlang!");
      return;
    }

    // Har bir do'kon bo'yicha Min va Max summa chegaralarini tekshirish (standart yoki alohida)
    for (const store of cartStores) {
      // Ushbu do'konga tegishli mahsulotlar summasi (yetkazib berish narxidan tashqari)
      const storeItemsTotal = items
        .filter(item => item.storeId === store.id)
        .reduce((sum, item) => sum + (item.price * item.quantity), 0);

      const effectiveMin = getEffectiveMinOrderAmount(store, standardMinOrderAmount);
      const effectiveMax = getEffectiveMaxOrderAmount(store, standardMaxOrderAmount);

      // 1. Min summa tekshiruvi
      if (effectiveMin !== null && effectiveMin > 0) {
        if (storeItemsTotal < effectiveMin) {
          toast.error(`Kechirasiz Hurmatli mijoz Ushbu do'kondan eng kamida ${effectiveMin.toLocaleString('ru-RU')} so'mlik mahsulot buyurtma berish mumkin!`, {
            duration: 6000
          });
          return;
        }
      }

      // 2. Max summa tekshiruvi
      if (effectiveMax !== null && effectiveMax > 0) {
        if (storeItemsTotal > effectiveMax) {
          toast.error(`Kechirasiz Hurmatli mijoz Ushbu do'kondan ko'pi bilan ${effectiveMax.toLocaleString('ru-RU')} so'mlik mahsulot buyurtma berish mumkin!`, {
            duration: 6000
          });
          return;
        }
      }
    }

    if (isOutOfZone) {
      toast.error("🚫 Belgilangan nuqta xizmat ko'rsatish chegarasidan tashqarida! Iltimos, xaritada ko'k chegara ichidagi joyni tanlang.");
      return;
    }

    setShowConfirmModal(true);
  };

  // When user clicks HA in confirm modal -> proceed to payment choice
  const handleConfirmYes = () => {
    if (isOutOfZone) {
      toast.error("🚫 Belgilangan nuqta xizmat ko'rsatish chegarasidan tashqarida!");
      return;
    }
    setShowConfirmModal(false);
    setPaymentMethod(null); // Nech biri tanlanmagan holatda ochiladi
    setReceiptFile(null);
    setReceiptPreview('');
    setShowPaymentModal(true);
  };

  // When user clicks YO'Q in confirm modal -> close modal
  const handleConfirmNo = () => {
    setShowConfirmModal(false);
    toast('Buyurtma tasdiqlanmadi', { icon: 'ℹ️' });
  };

  const finalizeOrder = async () => {
    if (!location) {
      toast.error("Iltimos, qabul qilish nuqtasini tanlang!");
      return;
    }
    if (isOutOfZone) {
      toast.error("🚫 Tanlangan manzil servis hududidan tashqarida! Buyurtma berish mumkin emas.");
      return;
    }

    if (paymentMethod === 'cash' && isCashLimitExceeded && numericCashLimit !== null) {
      toast.error(`Naqd shaklda buyurtma berish limiti hozirgi vaqtda ${numericCashLimit.toLocaleString('ru-RU')} so'm`, {
        duration: 6000
      });
      return;
    }

    // Har bir do'kon bo'yicha Min va Max summa chegaralarini tekshirish (standart yoki alohida)
    for (const store of cartStores) {
      const storeItemsTotal = items
        .filter(item => item.storeId === store.id)
        .reduce((sum, item) => sum + (item.price * item.quantity), 0);

      const effectiveMin = getEffectiveMinOrderAmount(store, standardMinOrderAmount);
      const effectiveMax = getEffectiveMaxOrderAmount(store, standardMaxOrderAmount);

      if (effectiveMin !== null && effectiveMin > 0) {
        if (storeItemsTotal < effectiveMin) {
          toast.error(`Kechirasiz Hurmatli mijoz Ushbu do'kondan eng kamida ${effectiveMin.toLocaleString('ru-RU')} so'mlik mahsulot buyurtma berish mumkin!`, {
            duration: 6000
          });
          return;
        }
      }

      if (effectiveMax !== null && effectiveMax > 0) {
        if (storeItemsTotal > effectiveMax) {
          toast.error(`Kechirasiz Hurmatli mijoz Ushbu do'kondan ko'pi bilan ${effectiveMax.toLocaleString('ru-RU')} so'mlik mahsulot buyurtma berish mumkin!`, {
            duration: 6000
          });
          return;
        }
      }
    }

    if (!paymentMethod) {
      toast.error("Iltimos, naqd pul yoki karta to'lov usulini tanlang");
      return;
    }

    if (paymentMethod === 'cash' && !allowCash) {
      toast.error("Hozirgi vaqtda faqat Karta orqali to'lov qilish mumkin");
      return;
    }

    if (paymentMethod === 'card' && !allowCard) {
      toast.error("Hozirgi vaqtda faqat Naqd to'lov qilish mumkin");
      return;
    }

    if (paymentMethod === 'card' && !receiptFile) {
      toast.error('Iltimos, chek rasmini yuklang');
      return;
    }

    setSubmitting(true);
    let receiptUrl = '';

    try {
      // Validate real prices and availability from Firestore database
      const validation = await validateAndRecalculateOrder(items);
      if (!validation.valid) {
        toast.error(validation.errorMsg || "Mahsulot narxi yoki mavjudligida xatolik aniqlandi");
        setSubmitting(false);
        return;
      }

      const validatedItems = validation.validatedItems;

      if (paymentMethod === 'card' && receiptFile) {
        toast.loading('Chek yuklanmoqda...', { id: 'receipt' });
        receiptUrl = await uploadReceiptImage(receiptFile);
        toast.dismiss('receipt');
      }

      const finalStatus = paymentMethod === 'card' ? 'awaiting_payment' : 'pending';

      // Always generate Order ID from registered account phone number
      const targetPhoneForId = accountPhone || phone || '';
      const customOrderId = generateCustomOrderId(targetPhoneForId, new Date());

      const orderStoreId = validatedItems.find(i => i.storeId)?.storeId || cartStoreIds[0] || null;
      const orderStoreName = validatedItems.find(i => i.storeName)?.storeName || null;

      // Determine immutable snapshot rates at the exact time of order placement
      let freshStandardCommission = standardStoreCommission;
      let freshCourierCommission = standardCourierCommission;
      let freshServiceFee = standardServiceFee;
      try {
        const freshSettings = await getAdminSettings();
        if (freshSettings) {
          if (freshSettings.defaultStoreCommission !== undefined) {
            freshStandardCommission = Number(freshSettings.defaultStoreCommission);
          }
          if (freshSettings.defaultCourierCommission !== undefined) {
            freshCourierCommission = Number(freshSettings.defaultCourierCommission);
          }
          freshServiceFee =
            freshSettings.serviceFee !== undefined && freshSettings.serviceFee !== null && Number(freshSettings.serviceFee) > 0
              ? Number(freshSettings.serviceFee)
              : 0;
        }
      } catch (e) {
        console.warn('Could not load fresh admin settings, using state:', e);
      }

      const effectiveSystemFee = validatedItems.length > 0 && freshServiceFee > 0 ? freshServiceFee : 0;
      const validatedFinalTotalPrice = validation.calculatedTotal + (validatedItems.length > 0 ? deliveryFee : 0) + effectiveSystemFee;

      const primaryStore = cartStores.find(s => s.id === orderStoreId) || storesList.find(s => s.id === orderStoreId);
      const uniqueStoreNames = Array.from(new Set([
        primaryStore?.name,
        ...cartStores.map(s => s.name),
        ...storesList.filter(s => cartStoreIds.includes(s.id || '')).map(s => s.name),
        ...validatedItems.map(i => i.storeName),
        orderStoreName
      ].filter(Boolean))) as string[];
      const finalStoreName = primaryStore?.name || (uniqueStoreNames.length > 0 ? uniqueStoreNames.join(', ') : null) || orderStoreName || "Do'kon";

      const effectiveStoreCommissionPercent = (primaryStore && primaryStore.useStandardPercent === false && primaryStore.storeCommissionPercent !== undefined)
        ? Number(primaryStore.storeCommissionPercent)
        : Number(freshStandardCommission ?? 10);

      const effectiveCourierCommissionPercent = Number(freshCourierCommission ?? 0);
      const effectiveDeliveryFee = Number(deliveryFee) || 0;

      const foodItemsSum = validatedItems.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);
      const storeCommissionAmount = Math.round((foodItemsSum * effectiveStoreCommissionPercent) / 100);
      const storeNetSum = Math.max(0, foodItemsSum - storeCommissionAmount);

      const courierCommissionAmount = Math.round((effectiveDeliveryFee * effectiveCourierCommissionPercent) / 100);
      const courierNetSum = Math.max(0, effectiveDeliveryFee - courierCommissionAmount);

      const cleanP2ForSave = phone2.replace(/\D/g, '');
      const validPhone2 = cleanP2ForSave.length >= 12 ? phone2 : '';

      const orderData: any = {
        id: customOrderId,
        userId: user?.uid || 'guest',
        userName,
        userPhone: phone,
        userPhone2: validPhone2,
        accountPhone: accountPhone,
        storeId: orderStoreId,
        storeName: finalStoreName,
        userLocation: {
          lat: location?.lat || 0,
          lng: location?.lng || 0,
          address
        },
        comment,
        items: validatedItems,
        deliveryFee: effectiveDeliveryFee,
        systemFee: effectiveSystemFee,
        totalPrice: validatedFinalTotalPrice,
        status: finalStatus,
        paymentMethod,
        // Frozen Financial Snapshot (avvalgi buyurtmalarga yangi o'zgarishlar ta'sir qilmaydi)
        storeCommissionPercent: effectiveStoreCommissionPercent,
        courierCommissionPercent: effectiveCourierCommissionPercent,
        storeCommissionAmount,
        courierCommissionAmount,
        storeNetSum,
        courierNetSum,
        pricingSnapshotDate: new Date().toISOString(),
      };

      if (receiptUrl) {
        orderData.receiptUrl = receiptUrl;
        orderData.receiptStatus = 'unread';
      }

      await createOrder(orderData);

      clearCart();
      setShowPaymentModal(false);
      setOrderPlaced(true);
      toast.success('Buyurtmangiz muvaffaqiyatli qabul qilindi! 🎉');
    } catch (err: any) {
      console.error('Order placement error details:', err);
      toast.dismiss('receipt');
      const errDetail = err?.message || 'Buyurtma berishda xatolik yuz berdi';
      toast.error(`Buyurtma berishda xatolik yuz berdi: ${errDetail}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !user) return;
    sendMessage(chatId, user.uid, userName || 'Mijoz', chatInput, 'user');
    setChatInput('');
  };

  if (orderPlaced) {
    return (
      <div style={{
        maxWidth: 480,
        margin: '0 auto',
        minHeight: '100vh',
        background: 'var(--bg-base)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: 24
      }}>
        <div style={{
          background: 'rgba(34, 197, 94, 0.1)',
          color: '#22c55e',
          width: 72,
          height: 72,
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 16
        }}>
          <CheckCircle size={40} />
        </div>
        <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 12, color: 'var(--text-primary)', lineHeight: 1.4 }}>
          Buyurtma tez orada tayyorlanib kuryerga topshiriladi. Batafsil [Buyurtmalar] bo'limida kuzatib boring!
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 24, maxWidth: 320, lineHeight: 1.5 }}>
          {paymentMethod === 'card' ? 'To\'lov cheki tekshirilmoqda... ⏳' : 'Kuryer tayyorlanmoqda... 🚴'}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
          <button className="btn btn-primary" style={{ width: '100%', borderRadius: 12, height: 46, fontWeight: 700 }} onClick={() => navigate('/')}>
            Asosiy menyuga qaytish
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      width: '100%',
      maxWidth: 480,
      margin: '0 auto',
      minHeight: '100dvh',
      background: 'var(--bg-base)',
      display: 'flex',
      flexDirection: 'column',
      position: 'relative',
      boxShadow: '0 0 30px rgba(0,0,0,0.06)',
      paddingBottom: 'calc(88px + env(safe-area-inset-bottom, 0px))',
      boxSizing: 'border-box'
    }}>
      {/* 1. ENG TUPADA SAVAT VA ADMIN BILAN CHAT */}
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        background: 'var(--bg-card)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        borderBottom: '1px solid var(--border-subtle)',
        padding: 'calc(12px + env(safe-area-inset-top, 0px)) 16px 12px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={() => navigate(-1)}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 10,
              width: 36,
              height: 36,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'var(--text-primary)'
            }}
          >
            <ArrowLeft size={18} />
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShoppingCart size={20} color="var(--primary)" />
            <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>
              Savat
            </span>
          </div>
        </div>

        {/* ADMIN BILAN CHAT BUTTON */}
        <button
          onClick={() => setShowChat(true)}
          className="btn btn-outline btn-sm"
          style={{
            borderRadius: 20,
            padding: '6px 14px',
            borderColor: 'var(--primary)',
            color: 'var(--primary)',
            fontSize: 13,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            position: 'relative'
          }}
        >
          <MessageSquare size={15} />
          Admin bilan chat
          {unreadCount > 0 && (
            <span
              style={{
                position: 'absolute',
                top: -4,
                right: -4,
                background: '#ef4444',
                color: '#fff',
                fontSize: 10,
                fontWeight: 800,
                borderRadius: '50%',
                width: 18,
                height: 18,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {unreadCount}
            </span>
          )}
        </button>
      </header>

      {/* BODY CONTENT */}
      <div style={{ padding: 16, flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {items.length === 0 ? (
          <div style={{
            padding: '48px 20px',
            background: 'var(--bg-card)',
            borderRadius: 16,
            border: '1px solid var(--border-subtle)',
            textAlign: 'center',
            margin: 'auto 0'
          }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>🛒</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6, color: 'var(--text-primary)' }}>
              Savatingiz hozircha bo'sh
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20 }}>
              Do'kondan kerakli mahsulotlarni savatga qo'shing!
            </p>
            <button
              className="btn btn-primary"
              style={{ width: '100%', borderRadius: 12, height: 44, fontWeight: 700 }}
              onClick={() => navigate('/')}
            >
              Menyuga o'tish
            </button>
          </div>
        ) : (
          <>
            {/* 2. MAHSULOTLAR RO'YXATI (KICHIKROQ FORMATDA QATORMA-QATOR) */}
            <div style={{
              background: 'var(--bg-card)',
              borderRadius: 16,
              border: '1px solid var(--border-subtle)',
              padding: '14px 16px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
            }}>
              <div style={{
                fontSize: 12,
                fontWeight: 800,
                color: 'var(--text-muted)',
                marginBottom: 12,
                textTransform: 'uppercase',
                letterSpacing: 0.5
              }}>
                Tanlangan mahsulotlar ({items.length})
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {items.map((item) => {
                  const itemPrice = typeof item.price === 'number' ? item.price : Number(item.price) || 0;
                  const itemTotal = itemPrice * item.quantity;

                  return (
                    <div
                      key={item.productId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        paddingBottom: 10,
                        borderBottom: '1px solid var(--border-subtle)'
                      }}
                    >
                      {/* Thumbnail & Info */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                            style={{
                              width: 42,
                              height: 42,
                              borderRadius: 8,
                              objectFit: 'cover',
                              flexShrink: 0,
                              background: '#f1f5f9'
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 42,
                              height: 42,
                              borderRadius: 8,
                              background: '#f1f5f9',
                              flexShrink: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 16
                            }}
                          >
                            🍽️
                          </div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{
                            fontSize: 13,
                            fontWeight: 700,
                            color: 'var(--text-primary)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}>
                            {item.name}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {itemPrice.toLocaleString('ru-RU')} so'm × {item.quantity} = <span style={{ fontWeight: 700, color: 'var(--primary)' }}>{itemTotal.toLocaleString('ru-RU')} so'm</span>
                          </div>
                        </div>
                      </div>

                      {/* Quantity & Delete */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          background: 'var(--bg-elevated)',
                          borderRadius: 8,
                          border: '1px solid var(--border-subtle)',
                          padding: 2
                        }}>
                          <button
                            onClick={() => decrementItem(item.productId)}
                            style={{
                              width: 26,
                              height: 26,
                              border: 'none',
                              background: 'transparent',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'var(--text-primary)'
                            }}
                          >
                            <Minus size={13} />
                          </button>
                          <span style={{ fontSize: 13, fontWeight: 700, padding: '0 8px' }}>
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => incrementItem(item.productId)}
                            style={{
                              width: 26,
                              height: 26,
                              border: 'none',
                              background: 'transparent',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'var(--text-primary)'
                            }}
                          >
                            <Plus size={13} />
                          </button>
                        </div>

                        <button
                          onClick={() => removeItem(item.productId)}
                          style={{
                            background: 'rgba(239, 68, 68, 0.1)',
                            border: 'none',
                            color: '#ef4444',
                            borderRadius: 8,
                            width: 30,
                            height: 30,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            marginLeft: 4
                          }}
                          title="O'chirish"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* YETKAZIB BERISH NARXI (OXIRIDA) */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  color: 'var(--text-secondary)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>🚴</span>
                    <span>Yetkazib berish narxi</span>
                    {isCustomStoreDelivery && (
                      <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: 'rgba(56, 189, 248, 0.15)', color: 'var(--primary)', fontWeight: 700 }}>
                        Do'kon tarifi
                      </span>
                    )}
                  </div>
                  <span style={{ color: 'var(--primary)', fontWeight: 800 }}>
                    {deliveryFee.toLocaleString('ru-RU')} so'm
                  </span>
                </div>

                {/* SERVIS SUMMASI (FAQAT 0 DAN KATTA BO'LSA KO'RSATILADI) */}
                {effectiveServiceFee > 0 && (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: 6,
                    fontSize: 13,
                    fontWeight: 700,
                    color: 'var(--text-secondary)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>🛡️</span>
                      <span>Servis summasi</span>
                    </div>
                    <span style={{ color: 'var(--primary)', fontWeight: 800 }}>
                      {effectiveServiceFee.toLocaleString('ru-RU')} so'm
                    </span>
                  </div>
                )}

                {/* DO'KON MIN / MAX SUMMA CHEGARASI ESLATMASI - FAQAT FALSE HOLATDA KO'RSATILADI */}
                {cartStores.map(cs => {
                  const sTotal = items.filter(it => it.storeId === cs.id).reduce((s, it) => s + (it.price * it.quantity), 0);
                  const effectiveMin = getEffectiveMinOrderAmount(cs, standardMinOrderAmount);
                  const effectiveMax = getEffectiveMaxOrderAmount(cs, standardMaxOrderAmount);
                  const hasMin = effectiveMin !== null && effectiveMin > 0;
                  const hasMax = effectiveMax !== null && effectiveMax > 0;
                  const isBelowMin = hasMin && sTotal < (effectiveMin || 0);
                  const isAboveMax = hasMax && sTotal > (effectiveMax || 0);

                  // Agar limitga to'g'ri kelsa (hech qanday xatolik bo'lmasa), ortiqcha xabar chiqarilmaydi
                  if (!isBelowMin && !isAboveMax) return null;

                  return (
                    <div
                      key={cs.id}
                      style={{
                        marginTop: 6,
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: 'rgba(239, 68, 68, 0.1)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        fontSize: 11.5,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 4
                      }}
                    >
                      <span style={{ fontWeight: 700, color: '#ef4444' }}>
                        {isBelowMin ? "⚠️ Do'konning eng kam buyurtma chegarasi:" : "⚠️ Do'konning eng yuqori buyurtma chegarasi:"}
                      </span>
                      <span style={{ fontWeight: 800, color: '#ef4444' }}>
                        {isBelowMin && effectiveMin ? `Kamida ${effectiveMin.toLocaleString('ru-RU')} so'm bo'lishi kerak (Hozir: ${sTotal.toLocaleString('ru-RU')} so'm)` : ''}
                        {isAboveMax && effectiveMax ? `Ko'pi bilan ${effectiveMax.toLocaleString('ru-RU')} so'm bo'lishi kerak (Hozir: ${sTotal.toLocaleString('ru-RU')} so'm)` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* 3. SAVATNI TOZALASH BUTTON (TAGIDA) */}
              <button
                onClick={() => {
                  clearCart();
                  toast.success('Savat tozalandi');
                }}
                style={{
                  marginTop: 14,
                  width: '100%',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px dashed rgba(239, 68, 68, 0.3)',
                  color: '#ef4444',
                  borderRadius: 10,
                  padding: '9px 12px',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={15} />
                Savatni tozalash
              </button>
            </div>

            {/* 4. QABUL QILUVCHI MA'LUMOTLARI */}
            <div style={{
              background: 'var(--bg-card)',
              borderRadius: 16,
              border: '1px solid var(--border-subtle)',
              padding: 16,
              boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
            }}>
              <div style={{
                fontSize: 15,
                fontWeight: 800,
                color: 'var(--text-primary)',
                marginBottom: 14,
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}>
                <User size={18} color="var(--primary)" />
                Qabul qiluvchi Ma'lumotlari
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Ismi */}
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Ismi <span style={{ color: 'var(--primary)' }}>*</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Ismingizni kiriting"
                      minLength={3}
                      value={userName}
                      onChange={e => {
                        const lettersOnly = e.target.value.replace(/[^a-zA-Zа-яА-ЯЎўҚқҒғҲҳ\sʻʼ'`-]/g, '');
                        setUserName(lettersOnly);
                      }}
                      style={{
                        fontSize: 13,
                        height: 42,
                        paddingLeft: 36,
                        borderColor: userName.trim().length > 0 && userName.trim().length < 3 ? '#ef4444' : undefined
                      }}
                    />
                    <User size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
                  </div>
                  {userName.trim().length > 0 && userName.trim().length < 3 && (
                    <div style={{ fontSize: 11, color: '#ef4444', marginTop: 4, fontWeight: 600 }}>
                      Kamida 3 ta belgi kiriting
                    </div>
                  )}
                </div>

                {/* Tel 1 (asosiy raqam) */}
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Tel 1 (asosiy raqam) <span style={{ color: 'var(--primary)' }}>*</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="tel"
                      className="form-input"
                      placeholder="+998 (90) 123-45-67"
                      value={phone}
                      onChange={e => setPhone(formatUzPhone(e.target.value))}
                      style={{ fontSize: 13, height: 42, paddingLeft: 36 }}
                    />
                    <Phone size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
                  </div>
                </div>

                {/* Tel 2 (ixtiyoriy) */}
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Tel 2 (ixtiyoriy — asosiy raqam ishlamay qolsa)
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="tel"
                      className="form-input"
                      placeholder="+998 (90) 987-65-43"
                      value={phone2}
                      onChange={e => setPhone2(formatUzPhone(e.target.value))}
                      style={{ fontSize: 13, height: 42, paddingLeft: 36 }}
                    />
                    <Phone size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
                  </div>
                </div>

                {/* Qabul qilish manzili (aniqroq batafsil yozing) */}
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Qabul qilish manzili (aniqroq batafsil yozing) <span style={{ color: 'var(--primary)' }}>*</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Ko'cha, uy raqami, xonadon..."
                      minLength={3}
                      value={address}
                      onChange={e => setAddress(e.target.value)}
                      style={{
                        fontSize: 13,
                        height: 42,
                        paddingLeft: 36,
                        borderColor: address.trim().length > 0 && address.trim().length < 3 ? '#ef4444' : undefined
                      }}
                    />
                    <MapPin size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
                  </div>
                  {address.trim().length > 0 && address.trim().length < 3 && (
                    <div style={{ fontSize: 11, color: '#ef4444', marginTop: 4, fontWeight: 600 }}>
                      Kamida 3 ta belgi kiriting
                    </div>
                  )}
                </div>

                {/* Izoh / Komentariya */}
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Izoh / Komentariya
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Masalan: Mo'ljal, eshik rangi yoki boshqa eslatmalar..."
                      value={comment}
                      onChange={e => setComment(e.target.value)}
                      style={{ fontSize: 13, height: 42, paddingLeft: 36 }}
                    />
                    <FileText size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: 13 }} />
                  </div>
                </div>

                {/* Izoh blokidan keyin: Qabul qilish nuqtasini tanlash tugmasi (Majburiy) */}
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={openMapModal}
                    className="btn btn-outline"
                    style={{
                      width: '100%',
                      height: 46,
                      borderRadius: 12,
                      border: isOutOfZone ? '1.5px solid #ef4444' : (location ? '1.5px solid #16a34a' : '1.5px solid var(--primary)'),
                      background: isOutOfZone ? 'rgba(239, 68, 68, 0.08)' : (location ? 'rgba(34, 197, 94, 0.08)' : 'rgba(14, 165, 233, 0.08)'),
                      color: isOutOfZone ? '#ef4444' : (location ? '#16a34a' : 'var(--primary)'),
                      fontSize: 14,
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      cursor: 'pointer'
                    }}
                  >
                    <MapPin size={18} />
                    <span>
                      {location ? 'Qabul qilish nuqtasi tanlandi' : 'Qabul qilish nuqtasini tanlash *'}
                    </span>
                  </button>

                  {location ? (
                    <div style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: isOutOfZone ? '#ef4444' : 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '0 4px'
                    }}>
                      <span>
                        ✅ {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                      </span>
                      {serviceBoundary?.name && (
                        <span style={{ fontSize: 11, color: '#0284c7', fontWeight: 700 }}>
                          {serviceBoundary.name}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '0 4px', fontWeight: 600 }}>
                      * Buyurtma berish uchun xaritadan nuqta tanlash majburiy
                    </div>
                  )}

                  {isOutOfZone && (
                    <div style={{
                      background: 'rgba(239, 68, 68, 0.12)',
                      border: '1px solid #ef4444',
                      borderRadius: 10,
                      padding: '8px 12px',
                      color: '#ef4444',
                      fontSize: 12,
                      fontWeight: 700,
                      lineHeight: 1.4
                    }}>
                      🚫 Tanlangan nuqta xizmat ko'rsatish chegarasidan tashqarida! Xarita oynasidan ko'k chegara ichidagi joyni tanlang.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 5. TAGIDA JAMI TO'LOV VA [BUYURTMA BERISH] TUGMASI */}
            <div style={{
              background: 'var(--bg-card)',
              borderRadius: 16,
              border: '2px solid var(--primary)',
              padding: 16,
              boxShadow: '0 4px 16px rgba(14, 165, 233, 0.12)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
                  <span>Mahsulotlar:</span>
                  <span>{totalPrice.toLocaleString('ru-RU')} so'm</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
                  <span>
                    Yetkazib berish {isCustomStoreDelivery ? <span style={{ color: 'var(--primary)', fontWeight: 600 }}>(Do'kon tarifi)</span> : ''}:
                  </span>
                  <span>{deliveryFee.toLocaleString('ru-RU')} so'm</span>
                </div>
                {effectiveServiceFee > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
                    <span>Servis summasi:</span>
                    <span>{effectiveServiceFee.toLocaleString('ru-RU')} so'm</span>
                  </div>
                )}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: 8,
                  marginTop: 4,
                  borderTop: '1px dashed var(--border-subtle)'
                }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>
                    Jami to'lov:
                  </span>
                  <span style={{ fontSize: 20, fontWeight: 900, color: 'var(--primary)' }}>
                    {finalTotalPrice.toLocaleString('ru-RU')} so'm
                  </span>
                </div>
              </div>

              {/* [BUYURTMA BERISH] TUGMASI */}
              <button
                onClick={handleInitiateOrder}
                className="btn btn-primary"
                style={{
                  height: 48,
                  borderRadius: 12,
                  fontSize: 16,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8
                }}
              >
                <CheckCircle size={20} />
                Buyurtma berish
              </button>
            </div>
          </>
        )}
      </div>

      {/* QABUL QILISH NUQTASINI TANLASH KATTA XARITA OYNASI (GIBRID) */}
      {showMap && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 12
        }}>
          <div style={{
            width: '100%',
            maxWidth: 460,
            height: '88vh',
            maxHeight: 760,
            background: 'var(--bg-card)',
            borderRadius: 20,
            overflow: 'hidden',
            boxShadow: '0 16px 48px rgba(0,0,0,0.35)',
            display: 'flex',
            flexDirection: 'column',
            border: '1px solid var(--border-subtle)'
          }}>
            {/* Yuqori qism: "Qabul qilish joyini tanlang!" + "Men turgan nuqta(GPS)" + yopish */}
            <div style={{
              padding: '12px 14px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              background: 'var(--bg-card)',
              flexShrink: 0
            }}>
              <h3 style={{
                margin: 0,
                fontSize: 15,
                fontWeight: 800,
                color: 'var(--text-primary)',
                lineHeight: 1.25
              }}>
                Qabul qilish joyini tanlang!
              </h3>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={handleGetLocation}
                  disabled={locating}
                  className="btn btn-outline"
                  style={{
                    height: 34,
                    padding: '0 10px',
                    borderRadius: 10,
                    borderColor: 'var(--primary)',
                    color: 'var(--primary)',
                    fontSize: 12,
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    whiteSpace: 'nowrap',
                    cursor: locating ? 'wait' : 'pointer'
                  }}
                >
                  <Navigation size={14} />
                  <span>{locating ? 'Aniqlanmoqda...' : 'Men turgan nuqta(GPS)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowMap(false)}
                  aria-label="Yopish"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Katta Gibrid Xarita maydoni */}
            <div style={{ position: 'relative', flex: 1, minHeight: 300, width: '100%' }}>
              <div
                ref={mapContainerRef}
                style={{
                  width: '100%',
                  height: '100%',
                  zIndex: 1
                }}
              />

              {isDraftOutOfZone && (
                <div style={{
                  position: 'absolute',
                  bottom: 10,
                  left: 10,
                  right: 10,
                  zIndex: 500,
                  background: 'rgba(239, 68, 68, 0.94)',
                  color: '#ffffff',
                  borderRadius: 10,
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  textAlign: 'center',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.25)'
                }}>
                  🚫 Tanlangan nuqta xizmat ko'rsatish chegarasidan tashqarida! Ko'k chegara ichidan tanlang.
                </div>
              )}
            </div>

            {/* Xarita oynasining tagi: Koordinatalar + Saqlash tugmasi */}
            <div style={{
              padding: '12px 14px',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--bg-card)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexShrink: 0
            }}>
              <div style={{
                fontSize: 12,
                fontWeight: 700,
                color: isDraftOutOfZone ? '#ef4444' : 'var(--text-primary)',
                background: isDraftOutOfZone ? 'rgba(239, 68, 68, 0.1)' : 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                padding: '8px 10px',
                borderRadius: 10,
                fontFamily: 'monospace',
                flex: 1,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}>
                {(draftLocation?.lat ?? location?.lat ?? getZoneCenter().lat).toFixed(5)}, {(draftLocation?.lng ?? location?.lng ?? getZoneCenter().lng).toFixed(5)}
              </div>

              <button
                type="button"
                onClick={handleSaveMapPoint}
                className="btn btn-primary"
                style={{
                  height: 40,
                  padding: '0 20px',
                  borderRadius: 10,
                  fontSize: 14,
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  flexShrink: 0,
                  cursor: 'pointer'
                }}
              >
                <Check size={17} />
                <span>Saqlash</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BUYURTMANI TASDIQLASH MODAL OYNASI (HA / YO'Q) */}
      {showConfirmModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16
        }}>
          <div style={{
            width: '100%',
            maxWidth: 380,
            maxHeight: '90vh',
            overflowY: 'auto',
            background: 'var(--bg-card)',
            borderRadius: 20,
            padding: 20,
            boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
            display: 'flex',
            flexDirection: 'column',
            gap: 16
          }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: 'rgba(14, 165, 233, 0.1)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px'
              }}>
                <AlertCircle size={30} />
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>
                Buyurtmani tasdiqlaysizmi?
              </h3>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Iltimos, ma'lumotlarni tekshirib oling:
              </p>
            </div>

            {/* Summary details */}
            <div style={{
              background: 'var(--bg-elevated)',
              borderRadius: 12,
              padding: 14,
              fontSize: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              border: '1px solid var(--border-subtle)'
            }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontWeight: 800, color: 'var(--text-secondary)', fontSize: 11.5, letterSpacing: 0.4 }}>
                  QABUL QILUVCHI:
                </div>
                <div><strong>Ismi:</strong> {userName}</div>
                <div><strong>Tel:</strong> {phone}{phone2 && phone2.replace(/\D/g, '').length >= 12 ? `, ${phone2}` : ''}</div>
                <div><strong>Manzil:</strong> {address}</div>
                {comment && <div><strong>Izoh:</strong> {comment}</div>}
              </div>

              {/* Tanlangan qabul qilish nuqtasi */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 2 }}>
                <div style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>
                  📍 Qabul qilish nuqtasi:
                </div>
                <div
                  ref={confirmMapRef}
                  style={{
                    width: '100%',
                    height: 180,
                    borderRadius: 10,
                    overflow: 'hidden',
                    border: '1px solid var(--border-subtle)',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                    zIndex: 1
                  }}
                />
              </div>

              {/* Qisqacha mahsulotlar ro'yxati (oddiy text formatda) */}
              <div style={{ paddingTop: 8, borderTop: '1px dashed var(--border-subtle)' }}>
                <div style={{ fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  Mahsulotlar:
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, color: 'var(--text-primary)' }}>
                  {items.map(item => (
                    <div key={item.productId} style={{ fontSize: 13, fontWeight: 600 }}>
                      {item.name} x{item.quantity}
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ paddingTop: 8, borderTop: '1px dashed var(--border-subtle)', fontWeight: 800, color: 'var(--primary)', fontSize: 14 }}>
                Jami to'lov {finalTotalPrice.toLocaleString('ru-RU')} so'm
              </div>
            </div>

            {/* HA / YO'Q BUTTONS */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                onClick={handleConfirmYes}
                className="btn btn-primary"
                style={{
                  height: 44,
                  borderRadius: 12,
                  fontSize: 14,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
              >
                <Check size={18} />
                HA
              </button>

              <button
                onClick={handleConfirmNo}
                className="btn btn-outline"
                style={{
                  height: 44,
                  borderRadius: 12,
                  fontSize: 14,
                  fontWeight: 700,
                  borderColor: '#ef4444',
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
              >
                <X size={18} />
                YO'Q
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TO'LOV TURI MODAL (HA BOSILGANDAN SO'NG) */}
      {showPaymentModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16
        }}>
          <div style={{
            width: '100%',
            maxWidth: 400,
            maxHeight: '88vh',
            overflowY: 'auto',
            background: 'var(--bg-card)',
            padding: 20,
            borderRadius: 20,
            boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
            position: 'relative'
          }}>
            <button
              onClick={() => setShowPaymentModal(false)}
              style={{
                position: 'absolute',
                top: 14,
                right: 14,
                background: 'var(--bg-elevated)',
                border: 'none',
                borderRadius: '50%',
                width: 32,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: 'var(--text-primary)'
              }}
            >
              <X size={16} />
            </button>

            <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 12, textAlign: 'center', color: 'var(--text-primary)' }}>
              To'lov usulini tanlang
            </h3>

            {/* Status messages based on store and admin settings */}
            {isCashLimitExceeded && numericCashLimit !== null && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1.5px solid rgba(239, 68, 68, 0.35)',
                color: '#ef4444',
                padding: '10px 14px',
                borderRadius: 12,
                fontSize: 13,
                marginBottom: 14,
                textAlign: 'center',
                fontWeight: 700,
                lineHeight: 1.4
              }}>
                ⚠️ Naqd shaklda buyurtma berish limiti hozirgi vaqtda {numericCashLimit.toLocaleString('ru-RU')} so'm
              </div>
            )}

            {effectiveAllowCash && !effectiveAllowCard && (
              <div style={{ background: 'rgba(234, 179, 8, 0.12)', border: '1px solid rgba(234, 179, 8, 0.3)', color: '#eab308', padding: '10px 14px', borderRadius: 12, fontSize: 13, marginBottom: 14, textAlign: 'center', fontWeight: 600 }}>
                ℹ️ Ushbu do'kon uchun faqat Naqd to'lov yoqilgan
              </div>
            )}
            {!effectiveAllowCash && effectiveAllowCard && (
              <div style={{ background: 'rgba(234, 179, 8, 0.12)', border: '1px solid rgba(234, 179, 8, 0.3)', color: '#eab308', padding: '10px 14px', borderRadius: 12, fontSize: 13, marginBottom: 14, textAlign: 'center', fontWeight: 600 }}>
                ℹ️ Ushbu do'kon uchun faqat Karta orqali to'lov yoqilgan
              </div>
            )}
            {!effectiveAllowCash && !effectiveAllowCard && (
              <div style={{ background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', padding: '10px 14px', borderRadius: 12, fontSize: 13, marginBottom: 14, textAlign: 'center', fontWeight: 600 }}>
                ⚠️ Hozirgi vaqtda to'lov usullari faol emas
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: (effectiveAllowCash && effectiveAllowCard) ? '1fr 1fr' : '1fr', gap: 10, marginBottom: 16 }}>
              {effectiveAllowCash && (
                <button
                  type="button"
                  disabled={isCashLimitExceeded}
                  className={`btn ${paymentMethod === 'cash' && !isCashLimitExceeded ? 'btn-primary' : 'btn-outline'}`}
                  style={{
                    height: 46,
                    borderRadius: 12,
                    fontSize: 14,
                    fontWeight: 700,
                    filter: isCashLimitExceeded ? 'grayscale(100%)' : 'none',
                    opacity: isCashLimitExceeded ? 0.45 : 1,
                    cursor: isCashLimitExceeded ? 'not-allowed' : 'pointer',
                    border: paymentMethod === 'cash' && !isCashLimitExceeded ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                    background: isCashLimitExceeded ? 'rgba(100, 116, 139, 0.15)' : undefined,
                    color: isCashLimitExceeded ? '#94a3b8' : undefined
                  }}
                  onClick={() => {
                    if (!isCashLimitExceeded) {
                      setPaymentMethod('cash');
                    } else if (numericCashLimit !== null) {
                      toast.error(`Naqd shaklda buyurtma berish limiti hozirgi vaqtda ${numericCashLimit.toLocaleString('ru-RU')} so'm`);
                    }
                  }}
                  title={isCashLimitExceeded && numericCashLimit !== null ? `Naqd pul limiti: ${numericCashLimit.toLocaleString('ru-RU')} so'm` : undefined}
                >
                  💵 Naqd pul
                </button>
              )}
              {effectiveAllowCard && (
                <button
                  type="button"
                  className={`btn ${paymentMethod === 'card' ? 'btn-primary' : 'btn-outline'}`}
                  style={{
                    height: 46,
                    borderRadius: 12,
                    fontSize: 14,
                    fontWeight: 700,
                    border: paymentMethod === 'card' ? '2px solid var(--primary)' : '1px solid var(--border-subtle)'
                  }}
                  onClick={() => setPaymentMethod('card')}
                >
                  💳 Karta orqali
                </button>
              )}
            </div>

            {paymentMethod === 'card' && (() => {
              const activeCartStore = cartStores.length > 0 ? cartStores[0] : null;
              const activeStoreCardNumber = (activeCartStore?.cardNumber && activeCartStore.cardNumber.trim()) ? activeCartStore.cardNumber.replace(/\s+/g, '') : '8600123456789012';
              const activeStoreCardHolder = activeCartStore?.cardHolderName || activeCartStore?.name || "Do'kon hisobi";
              const activeStoreName = activeCartStore?.name || items[0]?.storeName || "Do'kon";
              const formattedCardNumber = activeStoreCardNumber.replace(/(\d{4})(?=\d)/g, '$1 ');

              const handleCopyCard = (e: React.MouseEvent) => {
                e.preventDefault();
                e.stopPropagation();
                const rawNum = activeStoreCardNumber.replace(/\D/g, '');
                navigator.clipboard.writeText(rawNum);
                setCopiedCard(true);
                setTimeout(() => setCopiedCard(false), 2200);
                toast.success(`Karta raqami nusxalandi: ${rawNum}`, { icon: '📋' });
              };

              return (
                <div style={{
                  background: 'var(--bg-elevated)',
                  padding: 16,
                  borderRadius: 14,
                  marginBottom: 16,
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10
                }}>
                  {/* 1-qator: Do'kon nomi (oddiy text) */}
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Store size={15} color="var(--primary)" />
                    <span>Do'kon nomi: <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{activeStoreName}</span></span>
                  </div>

                  {/* 2-qator: Karta egasi Ismi (oddiy text) */}
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>👤</span>
                    <span>Karta egasi Ismi: <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{activeStoreCardHolder || "Do'kon hisobi"}</span></span>
                  </div>

                  {/* 3-qator: Karta raqami (Alohida yangi qatorda Ko'k rangda) va tagida "Nusxa olish" */}
                  <div style={{
                    background: 'var(--bg-card)',
                    padding: '14px 12px',
                    borderRadius: 12,
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    marginTop: 2
                  }}>
                    <div style={{ textAlign: 'center', width: '100%' }}>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                        <CreditCard size={14} color="#2563eb" />
                        <span>Karta raqami:</span>
                      </div>
                      <div style={{
                        fontSize: 18,
                        fontWeight: 900,
                        letterSpacing: 1.5,
                        color: '#2563eb', // Ko'k rangda
                        marginTop: 2,
                        fontFamily: 'monospace',
                        userSelect: 'all'
                      }}>
                        {formattedCardNumber}
                      </div>
                    </div>

                    {/* "Nusxa olish" tugmasi tagida */}
                    <button
                      type="button"
                      onClick={handleCopyCard}
                      className="btn"
                      style={{
                        width: '100%',
                        maxWidth: 240,
                        background: copiedCard ? 'rgba(34, 197, 94, 0.15)' : 'rgba(37, 99, 235, 0.12)',
                        color: copiedCard ? '#16a34a' : '#2563eb',
                        border: copiedCard ? '1.5px solid rgba(34, 197, 94, 0.4)' : '1.5px solid rgba(37, 99, 235, 0.35)',
                        borderRadius: 10,
                        padding: '8px 16px',
                        fontSize: 13,
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        cursor: 'pointer',
                        transition: 'all 0.2s ease'
                      }}
                      title="Karta raqamini nusxalash"
                    >
                      {copiedCard ? <CheckCheck size={16} /> : <Copy size={16} />}
                      <span>{copiedCard ? 'Nusxalandi ✅' : 'Nusxa olish'}</span>
                    </button>
                  </div>

                  <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 12, textAlign: 'center', color: 'var(--text-primary)' }}>
                    To'lov summasi: <span style={{ color: 'var(--primary)' }}>{finalTotalPrice.toLocaleString('ru-RU')} so'm</span>
                  </div>

                  <p style={{ color: 'var(--text-primary)', fontWeight: 700, fontSize: 12, marginBottom: 10, textAlign: 'center' }}>
                    To'lov cheki rasmini yuklang (Majburiy)
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    id="cart-receipt-upload"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setReceiptFile(file);
                        const reader = new FileReader();
                        reader.onload = ev => setReceiptPreview(ev.target?.result as string);
                        reader.readAsDataURL(file);
                      }
                    }}
                  />

                  {receiptPreview ? (
                    <div style={{ position: 'relative' }}>
                      <img
                        src={receiptPreview}
                        alt="Chek"
                        style={{ width: '100%', maxHeight: 160, objectFit: 'contain', borderRadius: 8 }}
                      />
                      <button
                        onClick={() => { setReceiptFile(null); setReceiptPreview(''); }}
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          background: '#ef4444',
                          color: 'white',
                          border: 'none',
                          borderRadius: '50%',
                          width: 24,
                          height: 24,
                          cursor: 'pointer'
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <label
                      htmlFor="cart-receipt-upload"
                      className="btn btn-outline"
                      style={{ width: '100%', cursor: 'pointer', height: 40, fontSize: 13, fontWeight: 700 }}
                    >
                      📸 Chek rasmini yuklash
                    </label>
                  )}
                </div>
              );
            })()}

            <button
              className={`btn btn-primary ${submitting ? 'btn-loading' : ''}`}
              style={{ width: '100%', height: 48, borderRadius: 12, fontSize: 15, fontWeight: 800 }}
              onClick={finalizeOrder}
              disabled={submitting || (paymentMethod === 'card' && !receiptFile)}
            >
              {submitting ? 'Yuborilmoqda...' : 'Buyurtmani yakunlash'}
            </button>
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
          onClick={() => navigate('/userpage')}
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
            fontWeight: 600,
            fontSize: 11,
            transition: 'all 0.15s ease'
          }}
        >
          <Home size={20} color="var(--text-secondary)" />
          <span>Asosiy</span>
        </button>

        {/* 2. Buyurtmalar */}
        <button
          onClick={() => navigate('/userpage?tab=orders')}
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
          <ShoppingBag size={20} color="var(--text-secondary)" />
          <span>Buyurtmalar</span>
          {activeOrdersCount > 0 && (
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
              {activeOrdersCount}
            </span>
          )}
        </button>

        {/* 3. Savat */}
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            background: 'rgba(14, 165, 233, 0.12)',
            border: 'none',
            borderRadius: 12,
            padding: '6px 2px',
            color: 'var(--primary)',
            cursor: 'pointer',
            position: 'relative',
            fontWeight: 800,
            fontSize: 11,
            transition: 'all 0.15s ease'
          }}
        >
          <ShoppingCart size={20} color="var(--primary)" />
          <span>Savat</span>
          {items.length > 0 && (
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
              {items.length}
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
        userId={user?.uid || ''}
        userName={userName}
        messages={chatMessages}
      />
    </div>
  );
};

export default CartPage;
