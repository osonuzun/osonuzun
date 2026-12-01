import React, { useState, useEffect, useRef } from 'react';
import {
  MapPin, Navigation, Save, Trash2, RotateCcw, CheckCircle2,
  AlertTriangle, Search, Compass, Eye, ShieldCheck, Map as MapIcon,
  Plus, Move, Check, HelpCircle, Layers, ZoomIn, Crosshair, Target
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  LatLngPoint,
  ServiceBoundaryConfig,
  isPointInPolygon,
  getPolygonCenter,
  UZBEKISTAN_CITY_PRESETS,
  CityPreset
} from '../utils/geoUtils';
import { getServiceBoundaryDetailed, updateServiceBoundary, DEFAULT_SERVICE_BOUNDARY } from '../firebase/firestore';

interface ServiceSystemMapProps {
  onSaved?: () => void;
}

export const ServiceSystemMap: React.FC<ServiceSystemMapProps> = ({ onSaved }) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<any>(null);
  const leafletTileLayerRef = useRef<any>(null);
  const polygonLayerRef = useRef<any>(null);
  const markerLayersRef = useRef<any[]>([]);
  const centerMarkerRef = useRef<any>(null);
  const testMarkerRef = useRef<any>(null);

  // Configuration State
  const [boundaryConfig, setBoundaryConfig] = useState<ServiceBoundaryConfig>(DEFAULT_SERVICE_BOUNDARY);
  const [points, setPoints] = useState<LatLngPoint[]>(DEFAULT_SERVICE_BOUNDARY.polygon);
  const [centerPoint, setCenterPoint] = useState<LatLngPoint>(DEFAULT_SERVICE_BOUNDARY.center || { lat: 38.3075, lng: 67.9250 });
  const [zoomLevel, setZoomLevel] = useState<number>(DEFAULT_SERVICE_BOUNDARY.zoom || 13);
  const [boundaryName, setBoundaryName] = useState(DEFAULT_SERVICE_BOUNDARY.name);
  const [selectedCity, setSelectedCity] = useState(DEFAULT_SERVICE_BOUNDARY.city || 'Uzun tumani');
  const [isEnabled, setIsEnabled] = useState(DEFAULT_SERVICE_BOUNDARY.enabled);
  const [notes, setNotes] = useState(DEFAULT_SERVICE_BOUNDARY.notes || '');
  const [boundaryStatus, setBoundaryStatus] = useState<{ loaded: boolean; exists: boolean; fromServer: boolean; error?: string }>({
    loaded: false,
    exists: true,
    fromServer: true
  });
  const [pendingConfirm, setPendingConfirm] = useState<{ message: string; onConfirm: () => void } | null>(null);
  
  // Interactive tool states (default to 'view' so inspecting the map never adds accidental points)
  const [toolMode, setToolMode] = useState<'view' | 'draw' | 'edit' | 'center' | 'test'>('view');
  const [mapProvider, setMapProvider] = useState<'google_hybrid' | 'google_streets' | 'yandex' | 'osm'>('google_hybrid');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [testResult, setTestResult] = useState<{ point: LatLngPoint; inside: boolean } | null>(null);

  // Tile layer configs
  const tileProviders: Record<string, { url: string; maxZoom: number; attr: string }> = {
    google_hybrid: {
      url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
      maxZoom: 20,
      attr: '© Google Maps (Gibrid + Sputnik)'
    },
    google_streets: {
      url: 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
      maxZoom: 20,
      attr: '© Google Maps'
    },
    yandex: {
      url: 'https://core-renderer-tiles.maps.yandex.net/tiles?l=map&x={x}&y={y}&z={z}&scale=1&lang=ru_RU',
      maxZoom: 19,
      attr: '© Yandex Maps'
    },
    osm: {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      maxZoom: 19,
      attr: '© OpenStreetMap'
    }
  };

  // Load existing service boundary from Firestore (server-first)
  useEffect(() => {
    let isMounted = true;
    getServiceBoundaryDetailed()
      .then((res) => {
        if (!isMounted) return;
        const cfg = res.config;
        setBoundaryStatus({
          loaded: true,
          exists: res.exists,
          fromServer: res.fromServer,
          error: res.error
        });
        setBoundaryConfig(cfg);
        setPoints(cfg.polygon || []);
        if (cfg.center && typeof cfg.center.lat === 'number') {
          setCenterPoint(cfg.center);
        } else if (cfg.polygon && cfg.polygon.length >= 3) {
          setCenterPoint(getPolygonCenter(cfg.polygon));
        }
        if (cfg.zoom) {
          setZoomLevel(cfg.zoom);
        }
        setBoundaryName(cfg.name || 'Xizmat ko\'rsatish hududi');
        setSelectedCity(cfg.city || DEFAULT_SERVICE_BOUNDARY.city || 'Uzun tumani');
        setIsEnabled(cfg.enabled !== false);
        setNotes(cfg.notes || '');
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load service boundary:', err);
        if (!isMounted) return;
        setBoundaryStatus({
          loaded: true,
          exists: false,
          fromServer: false,
          error: err?.message || 'Yuklashda xatolik'
        });
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Ensure Leaflet JS/CSS is loaded
  const ensureLeafletLoaded = async (): Promise<any> => {
    if ((window as any).L) return (window as any).L;

    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    return new Promise((resolve, reject) => {
      if (document.getElementById('leaflet-js')) {
        const checkInterval = setInterval(() => {
          if ((window as any).L) {
            clearInterval(checkInterval);
            resolve((window as any).L);
          }
        }, 50);
        return;
      }
      const script = document.createElement('script');
      script.id = 'leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = () => resolve((window as any).L);
      script.onerror = reject;
      document.head.appendChild(script);
    });
  };

  // Keep refs in sync for event handlers
  const toolModeRef = useRef(toolMode);
  toolModeRef.current = toolMode;
  const pointsRef = useRef(points);
  pointsRef.current = points;
  const centerPointRef = useRef(centerPoint);
  centerPointRef.current = centerPoint;

  // Initialize Map
  useEffect(() => {
    if (loading || !mapContainerRef.current) return;

    let mapInstance: any = null;

    ensureLeafletLoaded().then((L) => {
      if (!mapContainerRef.current) return;

      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }

      const initialCenter = centerPointRef.current || boundaryConfig.center || { lat: 39.6542, lng: 66.9597 };
      const initialZoom = zoomLevel || boundaryConfig.zoom || 13;

      const map = L.map(mapContainerRef.current, {
        zoomControl: true,
        doubleClickZoom: false // Allow double click for custom interactions
      }).setView([initialCenter.lat, initialCenter.lng], initialZoom);

      const activeProvider = tileProviders[mapProvider] || tileProviders.google_hybrid;
      const tileLayer = L.tileLayer(activeProvider.url, {
        maxZoom: activeProvider.maxZoom,
        attribution: activeProvider.attr
      }).addTo(map);

      leafletTileLayerRef.current = tileLayer;
      leafletMapRef.current = map;
      mapInstance = map;

      map.on('zoomend', () => {
        setZoomLevel(map.getZoom());
      });

      // Handle map clicks based on current tool mode
      map.on('click', (e: any) => {
        const { lat, lng } = e.latlng;

        if (toolModeRef.current === 'draw') {
          // Add a new point to the polygon
          const newPt = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
          setPoints((prev) => [...prev, newPt]);
          toast.success(`Nuqta qo'shildi: [${newPt.lat.toFixed(4)}, ${newPt.lng.toFixed(4)}]`, { id: 'pt-add', duration: 1500 });
        } else if (toolModeRef.current === 'center') {
          // Admin clicked map to place the Zone Center
          const newCenter = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
          setCenterPoint(newCenter);
          toast.success(`🎯 Yangi zona markazi belgilandi: [${newCenter.lat.toFixed(4)}, ${newCenter.lng.toFixed(4)}]`, { id: 'center-set', duration: 2000 });
        } else if (toolModeRef.current === 'test') {
          // Test point in polygon
          const testPt = { lat, lng };
          const inside = isPointInPolygon(testPt, pointsRef.current);
          setTestResult({ point: testPt, inside });

          if (testMarkerRef.current) {
            testMarkerRef.current.remove();
          }

          const iconHtml = inside
            ? `<div style="background:#22c55e;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;border:2px solid #fff;box-shadow:0 0 10px rgba(34,197,94,0.8);font-size:16px;">✓</div>`
            : `<div style="background:#ef4444;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;border:2px solid #fff;box-shadow:0 0 10px rgba(239,68,68,0.8);font-size:16px;">✕</div>`;

          const customIcon = L.divIcon({
            html: iconHtml,
            className: 'test-result-icon',
            iconSize: [28, 28],
            iconAnchor: [14, 14]
          });

          const testMarker = L.marker([lat, lng], { icon: customIcon }).addTo(map);
          testMarker.bindPopup(`
            <div style="font-family:sans-serif;padding:4px;text-align:center;">
              <strong style="color:${inside ? '#15803d' : '#b91c1c'};font-size:14px;">
                ${inside ? '✅ Xizmat hududi ichida' : '❌ Xizmat hududidan tashqarida'}
              </strong>
              <div style="font-size:11px;color:#64748b;margin-top:4px;">
                Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}
              </div>
              <div style="font-size:11px;color:#0f172a;margin-top:2px;">
                ${inside ? 'Mijoz bu nuqtadan buyurtma bera oladi.' : 'Mijozga boshqa nuqta tanlash talab qilinadi.'}
              </div>
            </div>
          `).openPopup();

          testMarkerRef.current = testMarker;
        }
      });
    });

    return () => {
      if (mapInstance) {
        mapInstance.remove();
        leafletMapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  // Redraw Polygon & Vertex Markers when `points` or `toolMode` changes
  useEffect(() => {
    const map = leafletMapRef.current;
    const L = (window as any).L;
    if (!map || !L) return;

    const container = map.getContainer?.();
    if (container) {
      container.style.cursor = (toolMode === 'draw' || toolMode === 'center' || toolMode === 'test') ? 'crosshair' : 'grab';
    }

    // Clear old polygon
    if (polygonLayerRef.current) {
      polygonLayerRef.current.remove();
      polygonLayerRef.current = null;
    }

    // Clear old vertex markers
    markerLayersRef.current.forEach((m) => m.remove());
    markerLayersRef.current = [];

    // Draw Polygon if at least 2 points exist
    if (points.length >= 2) {
      const latLngs = points.map((p) => [p.lat, p.lng]);

      const poly = L.polygon(latLngs, {
        color: isEnabled ? '#0284c7' : '#94a3b8',
        weight: 3,
        opacity: 0.9,
        dashArray: isEnabled ? '6, 6' : undefined,
        fillColor: isEnabled ? '#38bdf8' : '#cbd5e1',
        fillOpacity: isEnabled ? 0.22 : 0.1
      }).addTo(map);

      polygonLayerRef.current = poly;
    }

    // Render vertex markers
    points.forEach((pt, index) => {
      const isDraggable = toolMode === 'edit';
      const markerHtml = `
        <div style="
          background: ${toolMode === 'edit' ? '#f59e0b' : '#0284c7'};
          color: #ffffff;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 11px;
          border: 2px solid #ffffff;
          box-shadow: 0 2px 6px rgba(0,0,0,0.4);
          cursor: ${isDraggable ? 'move' : 'pointer'};
          user-select: none;
        ">
          ${index + 1}
        </div>
      `;

      const customIcon = L.divIcon({
        html: markerHtml,
        className: 'vertex-marker-icon',
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      const marker = L.marker([pt.lat, pt.lng], {
        icon: customIcon,
        draggable: isDraggable
      }).addTo(map);

      // Drag listener to update vertex coordinate
      marker.on('dragend', () => {
        const newPos = marker.getLatLng();
        setPoints((prev) => {
          const next = [...prev];
          next[index] = {
            lat: Number(newPos.lat.toFixed(6)),
            lng: Number(newPos.lng.toFixed(6))
          };
          return next;
        });
      });

      // Click to remove vertex in edit mode (inline confirm)
      marker.on('click', (e: any) => {
        L.DomEvent.stopPropagation(e);
        if (toolMode === 'edit') {
          setPendingConfirm({
            message: `Nuqta #${index + 1} ni o'chirishni istaysizmi?`,
            onConfirm: () => {
              setPoints((prev) => prev.filter((_, i) => i !== index));
              toast.success(`Nuqta #${index + 1} o'chirildi`);
            }
          });
        }
      });

      markerLayersRef.current.push(marker);
    });
  }, [points, toolMode, isEnabled]);

  // Render & Sync the Dedicated Zone Center Marker on the Map
  useEffect(() => {
    const map = leafletMapRef.current;
    const L = (window as any).L;
    if (!map || !L || !centerPoint || typeof centerPoint.lat !== 'number') return;

    if (centerMarkerRef.current) {
      centerMarkerRef.current.remove();
      centerMarkerRef.current = null;
    }

    const centerMarkerHtml = `
      <div style="
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <div style="
          background: linear-gradient(135deg, #ef4444, #b91c1c);
          color: #ffffff;
          width: 36px;
          height: 36px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 20px;
          border: 3px solid #ffffff;
          box-shadow: 0 0 16px rgba(239, 68, 68, 0.9), 0 4px 10px rgba(0,0,0,0.5);
          cursor: move;
          animation: pulse 2s infinite;
        ">
          🎯
        </div>
        <div style="
          position: absolute;
          bottom: -20px;
          white-space: nowrap;
          background: rgba(15, 23, 42, 0.9);
          color: #f87171;
          font-size: 10px;
          font-weight: 800;
          padding: 2px 6px;
          border-radius: 4px;
          border: 1px solid rgba(239, 68, 68, 0.4);
          pointer-events: none;
        ">
          Zona Markazi
        </div>
      </div>
    `;

    const centerIcon = L.divIcon({
      html: centerMarkerHtml,
      className: 'zone-center-marker-icon',
      iconSize: [36, 36],
      iconAnchor: [18, 18]
    });

    const canDragCenter = toolMode === 'center' || toolMode === 'edit';
    const marker = L.marker([centerPoint.lat, centerPoint.lng], {
      icon: centerIcon,
      draggable: canDragCenter,
      zIndexOffset: 1000
    }).addTo(map);

    marker.bindPopup(`
      <div style="font-family:sans-serif;padding:6px;text-align:center;min-width:180px;">
        <div style="color:#ef4444;font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:4px;">
          🎯 Asosiy Zona Markazi
        </div>
        <div style="font-size:11px;color:#64748b;margin-top:4px;">
          Lat: ${centerPoint.lat.toFixed(5)}, Lng: ${centerPoint.lng.toFixed(5)}
        </div>
        <div style="font-size:11px;color:#0f172a;margin-top:4px;background:#f1f5f9;padding:4px 6px;border-radius:4px;">
          Mijoz savat ochganda xarita shu nuqtada markazlashadi.
        </div>
        <div style="font-size:10px;color:#d97706;margin-top:4px;font-weight:700;">
          💡 Markazni o'zgartirish uchun "Markaz belgilash" rejimiga o'ting.
        </div>
      </div>
    `);

    marker.on('dragend', () => {
      const newPos = marker.getLatLng();
      const updatedCenter = {
        lat: Number(newPos.lat.toFixed(6)),
        lng: Number(newPos.lng.toFixed(6))
      };
      setCenterPoint(updatedCenter);
      toast.success(`🎯 Zona markazi surildi: [${updatedCenter.lat.toFixed(4)}, ${updatedCenter.lng.toFixed(4)}]`, { id: 'center-drag', duration: 2000 });
    });

    centerMarkerRef.current = marker;
  }, [centerPoint, toolMode]);

  // Provider changer
  const changeMapProvider = (providerKey: 'google_hybrid' | 'google_streets' | 'yandex' | 'osm') => {
    setMapProvider(providerKey);
    const map = leafletMapRef.current;
    const L = (window as any).L;
    if (!map || !L) return;

    if (leafletTileLayerRef.current) {
      map.removeLayer(leafletTileLayerRef.current);
    }

    const p = tileProviders[providerKey] || tileProviders.google_hybrid;
    const newTileLayer = L.tileLayer(p.url, {
      maxZoom: p.maxZoom,
      attribution: p.attr
    }).addTo(map);

    leafletTileLayerRef.current = newTileLayer;
  };

  // Search address or city
  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearching(true);
    try {
      const query = encodeURIComponent(searchQuery.trim() + ', O\'zbekiston');
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${query}&limit=1`);
      const data = await res.json();
      if (data && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lon = parseFloat(data[0].lon);
        if (leafletMapRef.current) {
          leafletMapRef.current.setView([lat, lon], 14, { animate: true });
        }
        toast.success(`Xarita "${data[0].display_name.split(',')[0]}" hududiga o'tkazildi`);
      } else {
        toast.error('Joy topilmadi, iltimos boshqacha yozib ko\'ring');
      }
    } catch {
      toast.error('Qidiruvda xatolik yuz berdi');
    } finally {
      setSearching(false);
    }
  };

  // Apply City Preset Template
  const applyPreset = (preset: CityPreset) => {
    setSelectedCity(preset.name);
    setBoundaryName(`${preset.name} xizmat ko'rsatish hududi`);
    setPoints(preset.starterPolygon);
    setCenterPoint(preset.center);
    setZoomLevel(preset.defaultZoom);
    setTestResult(null);
    if (testMarkerRef.current) {
      testMarkerRef.current.remove();
      testMarkerRef.current = null;
    }

    if (leafletMapRef.current) {
      leafletMapRef.current.setView([preset.center.lat, preset.center.lng], preset.defaultZoom, { animate: true });
    }
    toast.success(`"${preset.name}" hududi, markazi va chegara shabloni o'rnatildi! Saqlash tugmasini bosishni unutmang.`);
  };

  const handleSelectCityPreset = (cityId: string) => {
    const preset = UZBEKISTAN_CITY_PRESETS.find((p) => p.id === cityId);
    if (!preset) return;

    if (points.length > 0) {
      setPendingConfirm({
        message: `"${preset.name}" shabloniga o'tishni istaysizmi? Mavjud chizilgan nuqtalar almashtiriladi.`,
        onConfirm: () => applyPreset(preset)
      });
      return;
    }

    applyPreset(preset);
  };

  // Set Zone Center from current map view
  const handleSetCenterFromCurrentView = () => {
    const map = leafletMapRef.current;
    if (!map) return;
    const mapCenter = map.getCenter();
    const mapZoom = map.getZoom();
    const newCenter = {
      lat: Number(mapCenter.lat.toFixed(6)),
      lng: Number(mapCenter.lng.toFixed(6))
    };
    setCenterPoint(newCenter);
    setZoomLevel(mapZoom);
    toast.success(`🎯 Xaritadagi joriy ko'rinish zona markazi qilib belgilandi! [${newCenter.lat.toFixed(4)}, ${newCenter.lng.toFixed(4)}]`, { duration: 2500 });
  };

  // Set Zone Center from Polygon Centroid
  const handleSetCenterFromPolygonCentroid = () => {
    if (points.length < 3) {
      toast.error("Ko'pburchak markazini hisoblash uchun kamida 3 ta nuqta kerak");
      return;
    }
    const centroid = getPolygonCenter(points);
    const newCenter = {
      lat: Number(centroid.lat.toFixed(6)),
      lng: Number(centroid.lng.toFixed(6))
    };
    setCenterPoint(newCenter);
    if (leafletMapRef.current) {
      leafletMapRef.current.panTo([newCenter.lat, newCenter.lng], { animate: true });
    }
    toast.success(`🎯 Chegara ko'pburchagining geometrik markazi o'rnatildi!`);
  };

  // Pan map to current Zone Center
  const handlePanToCenter = () => {
    const map = leafletMapRef.current;
    if (!map || !centerPoint || !Number.isFinite(centerPoint.lat) || !Number.isFinite(centerPoint.lng)) {
      toast.error('Zona markazi koordinatalari noto\'g\'ri');
      return;
    }
    map.setView([centerPoint.lat, centerPoint.lng], zoomLevel, { animate: true });
    toast.success(`🎯 Xarita zona markaziga qaratildi!`);
  };

  // Zoom to Fit Polygon
  const handleFitBounds = () => {
    const map = leafletMapRef.current;
    const L = (window as any).L;
    if (!map || !L || points.length === 0) {
      toast.error('Xaritada nuqtalar yo\'q');
      return;
    }
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 15, { animate: true });
      return;
    }
    const latLngs = points.map((p) => [p.lat, p.lng]);
    const bounds = L.latLngBounds(latLngs);
    map.fitBounds(bounds, { padding: [40, 40], animate: true });
  };

  // Current GPS
  const handleCurrentGPS = () => {
    if (!navigator.geolocation) {
      toast.error('GPS qo\'llab-quvvatlanmaydi');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (leafletMapRef.current) {
          leafletMapRef.current.setView([lat, lng], 15, { animate: true });
        }
        setLocating(false);
        toast.success('Hozirgi turgan joyingizga o\'tildi! 📍');
      },
      (err) => {
        setLocating(false);
        if (err?.code === 1) {
          toast.error('Brauzerda GPS joylashuv ruxsati berilmagan');
        } else {
          toast.error('GPS joylashuvni aniqlab bo\'lmadi');
        }
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Undo last point
  const handleUndoPoint = () => {
    if (points.length === 0) return;
    setPoints((prev) => prev.slice(0, prev.length - 1));
    toast.success('Oxirgi nuqta bekor qilindi');
  };

  // Clear all points
  const handleClearAll = () => {
    if (points.length === 0) return;
    setPendingConfirm({
      message: 'Barcha chegara nuqtalarini tozalashni tasdiqlaysizmi?',
      onConfirm: () => {
        setPoints([]);
        setTestResult(null);
        if (testMarkerRef.current) {
          testMarkerRef.current.remove();
          testMarkerRef.current = null;
        }
        setToolMode('draw');
        toast.success('Xarita tozalandi! Endi xaritaga bosib 0 dan yangi nuqtalar belgilashingiz mumkin.');
      }
    });
  };

  // Save Service Boundary to Firestore
  const handleSaveBoundary = async () => {
    if (points.length < 3) {
      toast.error('Xizmat hududi chegarasi uchun kamida 3 ta nuqta birlashtirilishi shart!');
      return;
    }

    if (!boundaryName.trim()) {
      toast.error('Iltimos, servis hududi nomini kiriting!');
      return;
    }

    setSaving(true);
    try {
      const zoom = leafletMapRef.current ? leafletMapRef.current.getZoom() : (zoomLevel || 13);

      const newConfig: ServiceBoundaryConfig = {
        name: boundaryName.trim(),
        city: selectedCity,
        enabled: isEnabled,
        polygon: points,
        center: centerPoint,
        zoom,
        notes: notes.trim(),
        updatedAt: new Date(),
        updatedBy: 'Admin'
      };

      await updateServiceBoundary(newConfig);
      setBoundaryConfig(newConfig);
      setBoundaryStatus({ loaded: true, exists: true, fromServer: true });
      toast.success('Servis xaritasi va xizmat chegarasi serverga muvaffaqiyatli saqlandi! 🎉');
      if (onSaved) onSaved();
    } catch (err: any) {
      console.error('Error saving boundary:', err);
      toast.error(`Chegarani saqlashda xatolik: ${err?.message || 'Ruxsat yoki tarmoq xatosi'}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header Info Card */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.12), rgba(15, 23, 42, 0.8))',
        border: '1px solid rgba(14, 165, 233, 0.3)',
        borderRadius: 16,
        padding: 18,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 14
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            background: 'rgba(2, 132, 199, 0.25)',
            color: '#38bdf8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <MapIcon size={24} />
          </div>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: '#f8fafc', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              Servis Xaritasi va Chegara Boshqaruvi
              {isEnabled ? (
                <span style={{ fontSize: 11, background: 'rgba(34, 197, 94, 0.2)', color: '#4ade80', padding: '2px 8px', borderRadius: 12, border: '1px solid rgba(34, 197, 94, 0.4)' }}>
                  Faol
                </span>
              ) : (
                <span style={{ fontSize: 11, background: 'rgba(239, 68, 68, 0.2)', color: '#f87171', padding: '2px 8px', borderRadius: 12, border: '1px solid rgba(239, 68, 68, 0.4)' }}>
                  Nofaol (Cheklovsiz)
                </span>
              )}
            </h2>
            <p style={{ fontSize: 12, color: '#94a3b8', margin: '3px 0 0 0' }}>
              Istalgan shahar yoki tuman bo'yicha egri chiziqli ko'pburchak maydon chizing va zona markazini aniq belgilang.
            </p>
          </div>
        </div>

        {/* Save Button */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleSaveBoundary}
            disabled={saving || points.length < 3}
            style={{
              background: points.length >= 3 ? 'linear-gradient(135deg, #0284c7, #2563eb)' : '#334155',
              color: '#ffffff',
              border: 'none',
              borderRadius: 10,
              padding: '10px 20px',
              fontWeight: 800,
              fontSize: 13,
              cursor: points.length >= 3 ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: points.length >= 3 ? '0 4px 14px rgba(2, 132, 199, 0.35)' : 'none'
            }}
          >
            {saving ? <span className="spinner" /> : <Save size={16} />}
            {saving ? 'Saqlanmoqda...' : 'Chegara va Markazni Saqlash'}
          </button>
        </div>
      </div>

      {/* Warning Banner when DB has no saved boundary or load error */}
      {boundaryStatus.loaded && (!boundaryStatus.exists || boundaryStatus.error) && (
        <div style={{
          background: boundaryStatus.error ? 'rgba(239, 68, 68, 0.14)' : 'rgba(245, 158, 11, 0.14)',
          border: boundaryStatus.error ? '1px solid rgba(239, 68, 68, 0.45)' : '1px solid rgba(245, 158, 11, 0.45)',
          borderRadius: 12,
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          color: boundaryStatus.error ? '#fecaca' : '#fde68a',
          fontSize: 12,
          lineHeight: 1.5
        }}>
          <AlertTriangle size={20} style={{ flexShrink: 0 }} />
          <div>
            {boundaryStatus.error ? (
              <>
                <strong>Serverdan o'qishda xatolik:</strong> {boundaryStatus.error}. Hozircha faqat standart namuna ko'rsatilmoqda — saqlashdan oldin internet va ulanishni tekshiring.
              </>
            ) : (
              <>
                <strong>Diqqat:</strong> Joriy ma'lumotlar bazasida (<code>settings/service_boundary</code>) hali xizmat hududi saqlanmagan! Hozir xaritada standart namuna (<code>{DEFAULT_SERVICE_BOUNDARY.city}</code>) ko'rsatilmoqda. O'zingizning shahar hududingizni belgilab <strong>"Chegara va Markazni Saqlash"</strong> tugmasini bosing.
              </>
            )}
          </div>
        </div>
      )}

      {/* Centered Confirmation Modal (replaces window.confirm and stays visible regardless of scroll) */}
      {pendingConfirm && (
        <div
          onClick={() => setPendingConfirm(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 420,
              background: '#0f172a',
              border: '1.5px solid #f59e0b',
              borderRadius: 16,
              padding: 20,
              boxShadow: '0 20px 45px rgba(0, 0, 0, 0.7)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
              <AlertTriangle size={22} color="#f59e0b" style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc', lineHeight: 1.5 }}>
                {pendingConfirm.message}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                style={{
                  background: '#334155',
                  color: '#e2e8f0',
                  border: 'none',
                  borderRadius: 8,
                  padding: '8px 16px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Bekor qilish
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = pendingConfirm.onConfirm;
                  setPendingConfirm(null);
                  fn();
                }}
                style={{
                  background: '#d97706',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '8px 16px',
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Ha, tasdiqlayman
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Grid: Left Controls & Right Map */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 360px) 1fr', gap: 16 }}>
        
        {/* LEFT COLUMN: SETTINGS & TOOLS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          
          {/* 1. General Config Box */}
          <div style={{
            background: '#111827',
            border: '1px solid #1f2937',
            borderRadius: 14,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}>
            <h3 style={{ fontSize: 13, fontWeight: 800, color: '#38bdf8', margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
              ⚙️ Xizmat Hududi Sozlamalari
            </h3>

            {/* Toggle Active Check */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: '#1e293b',
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid #334155'
            }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#f8fafc' }}>Chegara nazorati</div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Chegaradan tashqaridagi buyurtmalarni cheklash</div>
              </div>
              <button
                type="button"
                onClick={() => setIsEnabled(!isEnabled)}
                style={{
                  background: isEnabled ? '#22c55e' : '#475569',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 20,
                  padding: '4px 12px',
                  fontWeight: 800,
                  fontSize: 12,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                {isEnabled ? '✓ Faol' : 'O\'chiq'}
              </button>
            </div>

            {/* Service Zone Name */}
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#cbd5e1', display: 'block', marginBottom: 4 }}>
                Hudud / Zona nomi *
              </label>
              <input
                type="text"
                value={boundaryName}
                onChange={(e) => setBoundaryName(e.target.value)}
                placeholder="Masalan: Samarqand shahri xizmat hududi"
                style={{
                  width: '100%',
                  background: '#1e293b',
                  color: '#f8fafc',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 600
                }}
              />
            </div>

            {/* Quick City Presets Dropdown */}
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#cbd5e1', display: 'block', marginBottom: 4 }}>
                🏛️ Shahar shablonlari (Tezkor o'tish)
              </label>
              <select
                onChange={(e) => handleSelectCityPreset(e.target.value)}
                value=""
                style={{
                  width: '100%',
                  background: '#1e293b',
                  color: '#f8fafc',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 600
                }}
              >
                <option value="" disabled>Shahar tanlang (Samarqand, Buxoro, Andijon...)</option>
                {UZBEKISTAN_CITY_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    📍 {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Notes / Izoh */}
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: '#cbd5e1', display: 'block', marginBottom: 4 }}>
                Qo'shimcha izoh
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Masalan: Faqat Katta halqa yo'li ichidagi ko'chalar"
                style={{
                  width: '100%',
                  background: '#1e293b',
                  color: '#f8fafc',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '8px 12px',
                  fontSize: 12
                }}
              />
            </div>
          </div>

          {/* 2. ADMIN ZONE CENTER CONTROL BOX */}
          <div style={{
            background: '#111827',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: 14,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: 13, fontWeight: 800, color: '#f87171', margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                🎯 Zona Markazi (Admin Sozlamasi)
              </h3>
              <span style={{ fontSize: 10, background: 'rgba(239, 68, 68, 0.15)', color: '#fca5a5', padding: '2px 6px', borderRadius: 6, fontWeight: 700 }}>
                Asosiy Nuqta
              </span>
            </div>

            <p style={{ fontSize: 11, color: '#94a3b8', margin: 0, lineHeight: 1.4 }}>
              Mijoz savat ochganda xarita avtomatik aynan shu nuqtada markazlashadi. Bu nuqtani xaritada surishingiz yoki quyidagi tugmalar orqali belgilashingiz mumkin:
            </p>

            {/* Lat & Lng & Zoom Input Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 70px', gap: 6 }}>
              <div>
                <label style={{ fontSize: 10, fontWeight: 700, color: '#cbd5e1', display: 'block', marginBottom: 2 }}>
                  Kenglik (Lat)
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={centerPoint.lat}
                  onChange={(e) => setCenterPoint((prev) => ({ ...prev, lat: parseFloat(e.target.value) || 0 }))}
                  style={{
                    width: '100%',
                    background: '#1e293b',
                    color: '#f8fafc',
                    border: '1px solid #334155',
                    borderRadius: 6,
                    padding: '6px 8px',
                    fontSize: 11,
                    fontFamily: 'monospace',
                    fontWeight: 700
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: 10, fontWeight: 700, color: '#cbd5e1', display: 'block', marginBottom: 2 }}>
                  Uzunlik (Lng)
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={centerPoint.lng}
                  onChange={(e) => setCenterPoint((prev) => ({ ...prev, lng: parseFloat(e.target.value) || 0 }))}
                  style={{
                    width: '100%',
                    background: '#1e293b',
                    color: '#f8fafc',
                    border: '1px solid #334155',
                    borderRadius: 6,
                    padding: '6px 8px',
                    fontSize: 11,
                    fontFamily: 'monospace',
                    fontWeight: 700
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: 10, fontWeight: 700, color: '#cbd5e1', display: 'block', marginBottom: 2 }}>
                  Zoom
                </label>
                <input
                  type="number"
                  min="8"
                  max="19"
                  value={zoomLevel}
                  onChange={(e) => setZoomLevel(parseInt(e.target.value, 10) || 13)}
                  style={{
                    width: '100%',
                    background: '#1e293b',
                    color: '#f8fafc',
                    border: '1px solid #334155',
                    borderRadius: 6,
                    padding: '6px 8px',
                    fontSize: 11,
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    textAlign: 'center'
                  }}
                />
              </div>
            </div>

            {/* Quick Action Center Buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button
                type="button"
                onClick={handleSetCenterFromCurrentView}
                style={{
                  background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.2), rgba(220, 38, 38, 0.35))',
                  color: '#fecaca',
                  border: '1px solid rgba(239, 68, 68, 0.5)',
                  borderRadius: 8,
                  padding: '7px 10px',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
                title="Xaritadagi hozirgi ko'rinayotgan markazni zona markazi qilib belgilaydi"
              >
                <Crosshair size={14} /> Xaritadagi joriy ko'rinishni markaz qilish
              </button>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => {
                    setToolMode('center');
                    toast.success('🎯 Markaz belgilash rejimi: xaritaning istalgan joyiga bosing', { duration: 3000 });
                  }}
                  style={{
                    background: toolMode === 'center' ? '#dc2626' : '#1e293b',
                    color: toolMode === 'center' ? '#ffffff' : '#fca5a5',
                    border: toolMode === 'center' ? '1.5px solid #ef4444' : '1px solid #334155',
                    borderRadius: 8,
                    padding: '6px 8px',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5
                  }}
                  title="Xaritada bosish orqali markazni joylashtirish"
                >
                  <Target size={13} /> Xaritadan tanlash
                </button>

                <button
                  type="button"
                  onClick={handlePanToCenter}
                  style={{
                    background: '#1e293b',
                    color: '#38bdf8',
                    border: '1px solid #334155',
                    borderRadius: 8,
                    padding: '6px 8px',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5
                  }}
                  title="Xaritani belgilangan zona markaziga ko'chirish"
                >
                  <Eye size={13} /> Markazga o'tish
                </button>
              </div>

              {points.length >= 3 && (
                <button
                  type="button"
                  onClick={handleSetCenterFromPolygonCentroid}
                  style={{
                    background: '#1e293b',
                    color: '#cbd5e1',
                    border: '1px solid #334155',
                    borderRadius: 6,
                    padding: '5px 8px',
                    fontSize: 10,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4
                  }}
                  title="Ko'pburchak chegaraning geometrik o'rtasiga hisoblash"
                >
                  📐 Chegara ko'pburchak o'rtasiga hisoblash
                </button>
              )}
            </div>
          </div>

          {/* 3. Drawing Mode & Tools Box */}
          <div style={{
            background: '#111827',
            border: '1px solid #1f2937',
            borderRadius: 14,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}>
            <h3 style={{ fontSize: 13, fontWeight: 800, color: '#38bdf8', margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
              🛠️ Xarita Asboblari
            </h3>

            {/* Mode Switch Buttons */}
            <button
              type="button"
              onClick={() => setToolMode('view')}
              style={{
                background: toolMode === 'view' ? '#0f766e' : '#1e293b',
                color: toolMode === 'view' ? '#ffffff' : '#94a3b8',
                border: toolMode === 'view' ? '1.5px solid #2dd4bf' : '1px solid #334155',
                borderRadius: 8,
                padding: '8px 10px',
                fontSize: 11,
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6
              }}
              title="Xaritani xavfsiz ko'rish va surish (tasodifiy nuqta qo'shilmaydi)"
            >
              <Eye size={15} />
              <span>Ko'rish / Surish (Xavfsiz)</span>
            </button>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                type="button"
                onClick={() => setToolMode('draw')}
                style={{
                  background: toolMode === 'draw' ? '#0284c7' : '#1e293b',
                  color: toolMode === 'draw' ? '#ffffff' : '#94a3b8',
                  border: toolMode === 'draw' ? '1.5px solid #38bdf8' : '1px solid #334155',
                  borderRadius: 8,
                  padding: '8px 4px',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
                title="Xaritaga bosib yangi chegara nuqtalarini chizing"
              >
                <Plus size={15} />
                <span>Nuqta chizish</span>
              </button>

              <button
                type="button"
                onClick={() => setToolMode('edit')}
                style={{
                  background: toolMode === 'edit' ? '#d97706' : '#1e293b',
                  color: toolMode === 'edit' ? '#ffffff' : '#94a3b8',
                  border: toolMode === 'edit' ? '1.5px solid #fbbf24' : '1px solid #334155',
                  borderRadius: 8,
                  padding: '8px 4px',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
                title="Nuqtalarni sichqoncha bilan surib tahrirlang"
              >
                <Move size={15} />
                <span>Surib to'g'rilash</span>
              </button>

              <button
                type="button"
                onClick={() => setToolMode('center')}
                style={{
                  background: toolMode === 'center' ? '#dc2626' : '#1e293b',
                  color: toolMode === 'center' ? '#ffffff' : '#fca5a5',
                  border: toolMode === 'center' ? '1.5px solid #ef4444' : '1px solid #334155',
                  borderRadius: 8,
                  padding: '8px 4px',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
                title="Xaritada bosish orqali zona markazi nuqtasini belgilang"
              >
                <Target size={15} />
                <span>Markaz belgilash</span>
              </button>

              <button
                type="button"
                onClick={() => setToolMode('test')}
                style={{
                  background: toolMode === 'test' ? '#16a34a' : '#1e293b',
                  color: toolMode === 'test' ? '#ffffff' : '#94a3b8',
                  border: toolMode === 'test' ? '1.5px solid #4ade80' : '1px solid #334155',
                  borderRadius: 8,
                  padding: '8px 4px',
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
                title="Xaritada istalgan joyni bosib hudud tekshiruvini sinab ko'ring"
              >
                <CheckCircle2 size={15} />
                <span>Sinov (Test)</span>
              </button>
            </div>

            {/* Tool Mode Description */}
            <div style={{
              background: '#0f172a',
              border: '1px solid #1e293b',
              borderRadius: 8,
              padding: '8px 10px',
              fontSize: 11,
              color: '#cbd5e1',
              lineHeight: 1.4
            }}>
              {toolMode === 'view' && (
                <span>👁️ <strong>Ko'rish rejimi:</strong> Xaritani bemalol suring va kattalashtiring — tasodifiy bosishlar chegarani o'zgartirmaydi.</span>
              )}
              {toolMode === 'draw' && (
                <span>📍 <strong>Nuqta chizish:</strong> Xaritaning istalgan joyiga bosib yangi nuqta qo'shing. Nuqtalar avtomatik birlashib egri maydon hosil qiladi.</span>
              )}
              {toolMode === 'edit' && (
                <span>✋ <strong>Surib to'g'rilash:</strong> Raqamlangan sariq nuqtalarni ko'cha yoki chegara bo'ylab suring. Nuqtani o'chirish uchun ustiga bosing.</span>
              )}
              {toolMode === 'center' && (
                <span>🎯 <strong>Markaz belgilash:</strong> Xaritaning istalgan joyiga bosing — shu joy asosiy zona markazi qilib o'rnatiladi. Shuningdek, xaritadagi qizil 🎯 nishonni bevosita surib ham qo'yishingiz mumkin.</span>
              )}
              {toolMode === 'test' && (
                <span>🧪 <strong>Sinov rejimi:</strong> Xaritaning istalgan manziliga bosing. Tizim bu manzil yetkazib berish chegarasi ichida ekanini aniqlaydi.</span>
              )}
            </div>

            {/* Quick Action buttons */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                type="button"
                onClick={handleUndoPoint}
                disabled={points.length === 0}
                style={{
                  background: '#1e293b',
                  color: points.length > 0 ? '#cbd5e1' : '#64748b',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '7px 8px',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: points.length > 0 ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
              >
                <RotateCcw size={13} /> Oxirgi nuqtani bekor
              </button>

              <button
                type="button"
                onClick={handleFitBounds}
                disabled={points.length < 2}
                style={{
                  background: '#1e293b',
                  color: points.length >= 2 ? '#38bdf8' : '#64748b',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '7px 8px',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: points.length >= 2 ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6
                }}
              >
                <ZoomIn size={13} /> Maydonni markazlash
              </button>
            </div>

            <button
              type="button"
              onClick={handleClearAll}
              disabled={points.length === 0}
              title={points.length === 0 ? "Tozalash uchun nuqtalar mavjud emas" : "Barcha chegara nuqtalarini o'chirib 0 dan chizish"}
              style={{
                background: 'rgba(239, 68, 68, 0.1)',
                color: points.length > 0 ? '#ef4444' : '#64748b',
                border: '1px dashed rgba(239, 68, 68, 0.4)',
                borderRadius: 8,
                padding: '7px 8px',
                fontSize: 11,
                fontWeight: 700,
                cursor: points.length > 0 ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6
              }}
            >
              <Trash2 size={13} /> Barchasini tozalash (0 dan chizish)
            </button>
          </div>

          {/* 4. Points Coordinate List (Collapsed/Scrollable) */}
          <div style={{
            background: '#111827',
            border: '1px solid #1f2937',
            borderRadius: 14,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            maxHeight: 220,
            overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: '#cbd5e1' }}>
                📍 Chegara Nuqtalari ({points.length} ta)
              </span>
              <span style={{ fontSize: 11, color: points.length >= 3 ? '#22c55e' : '#f59e0b', fontWeight: 700 }}>
                {points.length >= 3 ? '✓ Maydon yopiq' : 'Kamida 3 ta kerak'}
              </span>
            </div>

            {points.length === 0 ? (
              <div style={{ fontSize: 11, color: '#64748b', textAlign: 'center', padding: '12px 0' }}>
                Hali nuqtalar belgilanmagan. O'ngdagi xaritani bosing.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {points.map((pt, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: '#1e293b',
                      padding: '4px 8px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontFamily: 'monospace',
                      color: '#cbd5e1'
                    }}
                  >
                    <span style={{ color: '#38bdf8', fontWeight: 800 }}>#{idx + 1}</span>
                    <span>{pt.lat.toFixed(5)}, {pt.lng.toFixed(5)}</span>
                    <button
                      type="button"
                      onClick={() => setPoints((prev) => prev.filter((_, i) => i !== idx))}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#ef4444',
                        cursor: 'pointer',
                        padding: '2px 4px'
                      }}
                      title="Nuqtani o'chirish"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* RIGHT COLUMN: MAP CONTAINER */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          
          {/* Top Map Bar: Search & Layer Provider & GPS */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            
            {/* Search form */}
            <form onSubmit={handleSearch} style={{ display: 'flex', gap: 6, flex: 1, minWidth: 240, maxWidth: 420 }}>
              <div style={{ position: 'relative', width: '100%' }}>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Shahar, tuman yoki manzil qidirish..."
                  style={{
                    width: '100%',
                    background: '#1e293b',
                    color: '#f8fafc',
                    border: '1px solid #334155',
                    borderRadius: 8,
                    padding: '7px 10px 7px 32px',
                    fontSize: 12
                  }}
                />
                <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: 10, top: 10 }} />
              </div>
              <button
                type="submit"
                disabled={searching}
                style={{
                  background: '#0284c7',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '0 14px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                {searching ? '...' : 'Qidirish'}
              </button>
            </form>

            {/* GPS & Layer Buttons */}
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleCurrentGPS}
                disabled={locating}
                style={{
                  background: '#1e293b',
                  color: '#38bdf8',
                  border: '1px solid #0284c7',
                  borderRadius: 8,
                  padding: '7px 10px',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
                title="GPS orqali hozirgi turgan joyingizga o'tish"
              >
                <Navigation size={13} />
                {locating ? 'Qidirilmoqda...' : 'GPS Joyim'}
              </button>

              {/* Map Layer Switcher */}
              <div style={{ display: 'flex', background: '#1e293b', border: '1px solid #334155', borderRadius: 8, overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => changeMapProvider('google_hybrid')}
                  style={{
                    padding: '6px 8px',
                    border: 'none',
                    background: mapProvider === 'google_hybrid' ? '#0284c7' : 'transparent',
                    color: mapProvider === 'google_hybrid' ? '#fff' : '#94a3b8',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  🛰️ Gibrid
                </button>
                <button
                  type="button"
                  onClick={() => changeMapProvider('google_streets')}
                  style={{
                    padding: '6px 8px',
                    border: 'none',
                    background: mapProvider === 'google_streets' ? '#0284c7' : 'transparent',
                    color: mapProvider === 'google_streets' ? '#fff' : '#94a3b8',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  🗺️ Google
                </button>
                <button
                  type="button"
                  onClick={() => changeMapProvider('yandex')}
                  style={{
                    padding: '6px 8px',
                    border: 'none',
                    background: mapProvider === 'yandex' ? '#0284c7' : 'transparent',
                    color: mapProvider === 'yandex' ? '#fff' : '#94a3b8',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  🟡 Yandex
                </button>
                <button
                  type="button"
                  onClick={() => changeMapProvider('osm')}
                  style={{
                    padding: '6px 8px',
                    border: 'none',
                    background: mapProvider === 'osm' ? '#0284c7' : 'transparent',
                    color: mapProvider === 'osm' ? '#fff' : '#94a3b8',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  🌐 OSM
                </button>
              </div>
            </div>

          </div>

          {/* Interactive Map View */}
          <div style={{ position: 'relative', width: '100%', height: 560, borderRadius: 16, overflow: 'hidden', border: '1.5px solid #334155', boxShadow: '0 8px 30px rgba(0,0,0,0.5)' }}>
            <div
              ref={mapContainerRef}
              style={{ width: '100%', height: '100%', zIndex: 1 }}
            />

            {/* Test result floating toast */}
            {testResult && (
              <div style={{
                position: 'absolute',
                top: 14,
                right: 14,
                zIndex: 1000,
                background: testResult.inside ? 'rgba(21, 128, 61, 0.95)' : 'rgba(185, 28, 28, 0.95)',
                backdropFilter: 'blur(6px)',
                color: '#ffffff',
                padding: '10px 16px',
                borderRadius: 12,
                boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
                border: '1px solid rgba(255,255,255,0.2)',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 12,
                fontWeight: 700
              }}>
                <span style={{ fontSize: 18 }}>{testResult.inside ? '✅' : '❌'}</span>
                <div>
                  <div>{testResult.inside ? 'Tanlangan nuqta xizmat hududi ichida!' : 'Tanlangan nuqta xizmat hududidan tashqarida!'}</div>
                  <div style={{ fontSize: 11, opacity: 0.9, marginTop: 2 }}>
                    [{testResult.point.lat.toFixed(4)}, {testResult.point.lng.toFixed(4)}]
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTestResult(null)}
                  style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', marginLeft: 8, padding: 2 }}
                >
                  ✕
                </button>
              </div>
            )}

            {/* Bottom floating hint */}
            <div style={{
              position: 'absolute',
              bottom: 14,
              left: 14,
              zIndex: 1000,
              background: 'rgba(15, 23, 42, 0.88)',
              backdropFilter: 'blur(4px)',
              color: '#cbd5e1',
              padding: '6px 12px',
              borderRadius: 20,
              fontSize: 11,
              fontWeight: 600,
              border: '1px solid rgba(255,255,255,0.1)',
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}>
              <span>💡</span>
              <span>Rejim: <strong>{toolMode === 'view' ? "Ko'rish (Xavfsiz)" : toolMode === 'draw' ? "Nuqta qo'shish (bosish)" : toolMode === 'edit' ? 'Surib tahrirlash' : toolMode === 'center' ? 'Markaz belgilash' : 'Sinov'}</strong>. Jami {points.length} ta nuqta.</span>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
};
export default ServiceSystemMap;
