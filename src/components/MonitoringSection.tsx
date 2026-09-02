import React, { useState, useMemo } from 'react';
import {
  TrendingUp, BarChart3, Package, ShoppingBag, Store, Clock,
  Calendar, Award, Flame, Search, ArrowUpRight, ArrowUpDown,
  Filter, CheckCircle2, XCircle, DollarSign, PieChart,
  Percent, ChevronDown, Sparkles, AlertTriangle, Layers, Users
} from 'lucide-react';
import { Order, Product, Store as StoreType, CourierUser } from '../types';

interface MonitoringSectionProps {
  orders: Order[];
  products: Product[];
  stores: StoreType[];
  couriers: CourierUser[];
}

type TimeRange = 'today' | '7days' | '30days' | 'all';
type ProductSortBy = 'quantity' | 'revenue' | 'orders';

export const MonitoringSection: React.FC<MonitoringSectionProps> = ({
  orders,
  products,
  stores,
  couriers
}) => {
  const [timeRange, setTimeRange] = useState<TimeRange>('7days');
  const [selectedStoreId, setSelectedStoreId] = useState<string>('all');
  const [productSearch, setProductSearch] = useState<string>('');
  const [productSortBy, setProductSortBy] = useState<ProductSortBy>('quantity');
  const [topProductLimit, setTopProductLimit] = useState<number>(10);
  const [activeTab, setActiveTab] = useState<'products' | 'stores' | 'categories' | 'hourly'>('products');

  // Stores lookup map
  const storesMap = useMemo(() => {
    const map: Record<string, StoreType> = {};
    stores.forEach(s => {
      if (s.id) map[s.id] = s;
    });
    return map;
  }, [stores]);

  // Filtered orders by Date Range & Store
  const filteredOrders = useMemo(() => {
    const now = new Date();
    
    // Calendar boundaries
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const startOf7Days = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
    const startOf30Days = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0);

    return orders.filter(o => {
      // Exclude purged
      if (o.status === 'purged') return false;

      // Store filter
      if (selectedStoreId !== 'all') {
        const orderStoreId = o.storeId || o.items?.[0]?.storeId;
        if (orderStoreId !== selectedStoreId) return false;
      }

      // Time filter
      if (!o.createdAt) return timeRange === 'all';
      const orderDate = new Date(o.createdAt);
      if (isNaN(orderDate.getTime())) return timeRange === 'all';

      if (timeRange === 'today') {
        return orderDate >= startOfToday && orderDate <= endOfToday;
      } else if (timeRange === '7days') {
        return orderDate >= startOf7Days && orderDate <= endOfToday;
      } else if (timeRange === '30days') {
        return orderDate >= startOf30Days && orderDate <= endOfToday;
      }
      return true;
    });
  }, [orders, timeRange, selectedStoreId]);

  // Delivered orders only for product sales calculations
  const deliveredOrders = useMemo(() => {
    return filteredOrders.filter(o => o.status === 'delivered');
  }, [filteredOrders]);

  // Cancelled orders
  const cancelledOrders = useMemo(() => {
    return filteredOrders.filter(o => o.status === 'cancelled');
  }, [filteredOrders]);

  // High-level KPI Stats
  const kpiStats = useMemo(() => {
    const totalDeliveredCount = deliveredOrders.length;
    const totalCancelledCount = cancelledOrders.length;
    const totalAllCount = filteredOrders.length;

    let totalGMV = 0; // Total sales volume (items sum)
    let totalDeliverySum = 0;
    let totalItemsSold = 0;

    deliveredOrders.forEach(o => {
      const itemsSum = o.items?.reduce((sum, it) => sum + ((it.price || 0) * (it.quantity || 1)), 0) || 0;
      const dFee = typeof o.deliveryFee === 'number' ? o.deliveryFee : 0;
      totalGMV += itemsSum;
      totalDeliverySum += dFee;

      o.items?.forEach(it => {
        totalItemsSold += (it.quantity || 1);
      });
    });

    const averageOrderValue = totalDeliveredCount > 0 ? Math.round(totalGMV / totalDeliveredCount) : 0;
    const completionRate = (totalDeliveredCount + totalCancelledCount) > 0
      ? Math.round((totalDeliveredCount / (totalDeliveredCount + totalCancelledCount)) * 100)
      : 100;

    return {
      totalAllCount,
      totalDeliveredCount,
      totalCancelledCount,
      totalGMV,
      totalDeliverySum,
      totalTurnover: totalGMV + totalDeliverySum,
      totalItemsSold,
      averageOrderValue,
      completionRate
    };
  }, [filteredOrders, deliveredOrders, cancelledOrders]);

  // Aggregated Product Sales Analytics
  const productAnalytics = useMemo(() => {
    const map: Record<string, {
      id: string;
      name: string;
      imageUrl?: string;
      categoryName?: string;
      storeId?: string;
      storeName?: string;
      price: number;
      quantitySold: number;
      totalRevenue: number;
      orderAppearances: number;
    }> = {};

    deliveredOrders.forEach(o => {
      o.items?.forEach(it => {
        const key = it.id || `${it.name}_${it.price}`;
        if (!map[key]) {
          const storeObj = it.storeId ? storesMap[it.storeId] : (o.storeId ? storesMap[o.storeId] : undefined);
          map[key] = {
            id: key,
            name: it.name || 'Nomsiz tovar',
            imageUrl: it.imageUrl,
            categoryName: it.categoryName || it.type || 'Boshqa',
            storeId: it.storeId || o.storeId || '',
            storeName: it.storeName || o.storeName || storeObj?.name || "Noma'lum do'kon",
            price: it.price || 0,
            quantitySold: 0,
            totalRevenue: 0,
            orderAppearances: 0
          };
        }
        const qty = it.quantity || 1;
        map[key].quantitySold += qty;
        map[key].totalRevenue += ((it.price || 0) * qty);
        map[key].orderAppearances += 1;
      });
    });

    const list = Object.values(map);

    // Max quantity for bar progress
    const maxQuantity = list.reduce((m, p) => Math.max(m, p.quantitySold), 1);
    const maxRevenue = list.reduce((m, p) => Math.max(m, p.totalRevenue), 1);

    return { list, maxQuantity, maxRevenue };
  }, [deliveredOrders, storesMap]);

  // Filtered & Sorted Top Products
  const sortedProducts = useMemo(() => {
    let result = [...productAnalytics.list];

    if (productSearch.trim()) {
      const q = productSearch.toLowerCase().trim();
      result = result.filter(p =>
        p.name.toLowerCase().includes(q) ||
        (p.storeName && p.storeName.toLowerCase().includes(q)) ||
        (p.categoryName && p.categoryName.toLowerCase().includes(q))
      );
    }

    result.sort((a, b) => {
      if (productSortBy === 'quantity') return b.quantitySold - a.quantitySold;
      if (productSortBy === 'revenue') return b.totalRevenue - a.totalRevenue;
      if (productSortBy === 'orders') return b.orderAppearances - a.orderAppearances;
      return 0;
    });

    return result;
  }, [productAnalytics.list, productSearch, productSortBy]);

  // Category Breakdown
  const categoryAnalytics = useMemo(() => {
    const catMap: Record<string, {
      name: string;
      quantitySold: number;
      totalRevenue: number;
      productsCount: Set<string>;
    }> = {};

    deliveredOrders.forEach(o => {
      o.items?.forEach(it => {
        const cat = it.categoryName || it.type || 'Boshqa';
        if (!catMap[cat]) {
          catMap[cat] = {
            name: cat,
            quantitySold: 0,
            totalRevenue: 0,
            productsCount: new Set()
          };
        }
        const qty = it.quantity || 1;
        catMap[cat].quantitySold += qty;
        catMap[cat].totalRevenue += ((it.price || 0) * qty);
        catMap[cat].productsCount.add(it.name || it.id || '');
      });
    });

    const list = Object.values(catMap).map(c => ({
      ...c,
      uniqueProductsCount: c.productsCount.size
    }));

    list.sort((a, b) => b.totalRevenue - a.totalRevenue);
    return list;
  }, [deliveredOrders]);

  // Store Performance Leaderboard
  const storeLeaderboard = useMemo(() => {
    const map: Record<string, {
      storeId: string;
      storeName: string;
      storeOwner?: string;
      storeLogo?: string;
      deliveredOrdersCount: number;
      cancelledOrdersCount: number;
      totalItemsSold: number;
      totalGMV: number;
      topProduct: { name: string; qty: number } | null;
      productCountMap: Record<string, number>;
    }> = {};

    // Initialize stores
    stores.forEach(s => {
      if (s.id) {
        map[s.id] = {
          storeId: s.id,
          storeName: s.name,
          storeOwner: s.ownerUsername || s.phone,
          storeLogo: s.imageUrl,
          deliveredOrdersCount: 0,
          cancelledOrdersCount: 0,
          totalItemsSold: 0,
          totalGMV: 0,
          topProduct: null,
          productCountMap: {}
        };
      }
    });

    filteredOrders.forEach(o => {
      const sId = o.storeId || o.items?.[0]?.storeId;
      if (!sId) return;

      if (!map[sId]) {
        map[sId] = {
          storeId: sId,
          storeName: o.storeName || "Do'kon",
          deliveredOrdersCount: 0,
          cancelledOrdersCount: 0,
          totalItemsSold: 0,
          totalGMV: 0,
          topProduct: null,
          productCountMap: {}
        };
      }

      if (o.status === 'delivered') {
        map[sId].deliveredOrdersCount += 1;
        let orderItemsSum = 0;
        o.items?.forEach(it => {
          const qty = it.quantity || 1;
          orderItemsSum += ((it.price || 0) * qty);
          map[sId].totalItemsSold += qty;
          const pName = it.name || 'Tovar';
          map[sId].productCountMap[pName] = (map[sId].productCountMap[pName] || 0) + qty;
        });
        map[sId].totalGMV += orderItemsSum;
      } else if (o.status === 'cancelled') {
        map[sId].cancelledOrdersCount += 1;
      }
    });

    const list = Object.values(map).map(st => {
      let topP: { name: string; qty: number } | null = null;
      Object.entries(st.productCountMap).forEach(([pName, qty]) => {
        if (!topP || qty > topP.qty) {
          topP = { name: pName, qty };
        }
      });
      return {
        ...st,
        topProduct: topP,
        averageOrderValue: st.deliveredOrdersCount > 0 ? Math.round(st.totalGMV / st.deliveredOrdersCount) : 0,
        successRate: (st.deliveredOrdersCount + st.cancelledOrdersCount) > 0
          ? Math.round((st.deliveredOrdersCount / (st.deliveredOrdersCount + st.cancelledOrdersCount)) * 100)
          : 100
      };
    });

    list.sort((a, b) => b.totalGMV - a.totalGMV);
    return list;
  }, [filteredOrders, stores]);

  // Hourly Peak Heatmap (00:00 to 23:00)
  const hourlyActivity = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, i) => ({
      hour: i,
      label: `${i.toString().padStart(2, '0')}:00`,
      orderCount: 0,
      totalSum: 0
    }));

    deliveredOrders.forEach(o => {
      if (!o.createdAt) return;
      const d = new Date(o.createdAt);
      if (isNaN(d.getTime())) return;
      const h = d.getHours();
      hours[h].orderCount += 1;
      hours[h].totalSum += (o.totalPrice || 0);
    });

    const maxHourlyOrders = hours.reduce((m, h) => Math.max(m, h.orderCount), 1);
    return { hours, maxHourlyOrders };
  }, [deliveredOrders]);

  // Payment Breakdown
  const paymentBreakdown = useMemo(() => {
    let cashCount = 0;
    let cashSum = 0;
    let cardCount = 0;
    let cardSum = 0;

    deliveredOrders.forEach(o => {
      const total = o.totalPrice || 0;
      if (o.paymentMethod === 'card') {
        cardCount += 1;
        cardSum += total;
      } else {
        cashCount += 1;
        cashSum += total;
      }
    });

    const totalCount = cashCount + cardCount || 1;
    const totalSum = cashSum + cardSum || 1;

    return {
      cashCount,
      cashSum,
      cashPercent: Math.round((cashSum / totalSum) * 100),
      cardCount,
      cardSum,
      cardPercent: Math.round((cardSum / totalSum) * 100)
    };
  }, [deliveredOrders]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, paddingBottom: 40 }}>
      {/* Header Bar */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 16,
        background: 'linear-gradient(135deg, #0b1120 0%, #0f172a 100%)',
        padding: '20px 24px',
        borderRadius: 16,
        border: '1px solid #1e293b',
        boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              background: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
              color: '#fff',
              width: 38,
              height: 38,
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(56,189,248,0.3)'
            }}>
              <TrendingUp size={22} />
            </div>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc', margin: 0 }}>
                Tizim Monitoringi & Chuqur Analitika
              </h2>
              <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 2 }}>
                Eng ko'p sotilgan tovarlar, do'konlar reytingi, soatlik faollik va savdo tahlili
              </div>
            </div>
          </div>
        </div>

        {/* Global Controls: Time Filter & Store Filter */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {/* Time Filter Pills */}
          <div style={{
            display: 'flex',
            background: '#020617',
            padding: 3,
            borderRadius: 10,
            border: '1px solid #1e293b'
          }}>
            {[
              { id: 'today', label: 'Bugun' },
              { id: '7days', label: '7 kunlik' },
              { id: '30days', label: '30 kunlik' },
              { id: 'all', label: 'Barchasi' }
            ].map(t => (
              <button
                key={t.id}
                onClick={() => setTimeRange(t.id as TimeRange)}
                style={{
                  padding: '7px 14px',
                  borderRadius: 7,
                  border: 'none',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: timeRange === t.id ? '#0ea5e9' : 'transparent',
                  color: timeRange === t.id ? '#ffffff' : '#94a3b8',
                  transition: 'all 0.15s ease'
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Store Filter */}
          <select
            value={selectedStoreId}
            onChange={e => setSelectedStoreId(e.target.value)}
            style={{
              background: '#020617',
              color: '#f8fafc',
              border: '1px solid #1e293b',
              padding: '8px 14px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              outline: 'none'
            }}
          >
            <option value="all">🏬 Barcha do'konlar ({stores.length})</option>
            {stores.map(s => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 16
      }}>
        {/* Card 1: Total Items Sold */}
        <div style={{
          background: '#0b1120',
          border: '1px solid #1e293b',
          borderRadius: 14,
          padding: 18,
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{
            position: 'absolute',
            top: 0,
            right: 0,
            width: 80,
            height: 80,
            background: 'radial-gradient(circle, rgba(56,189,248,0.1) 0%, transparent 70%)'
          }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Sotilgan Mahsulotlar
              </div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#38bdf8', marginTop: 4, fontFamily: 'monospace' }}>
                {kpiStats.totalItemsSold.toLocaleString('ru-RU')} <span style={{ fontSize: 14, fontWeight: 600 }}>dona</span>
              </div>
            </div>
            <div style={{
              background: 'rgba(56,189,248,0.15)',
              color: '#38bdf8',
              padding: 8,
              borderRadius: 10
            }}>
              <Package size={20} />
            </div>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 10, display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>{deliveredOrders.length} ta yetkazilgan buyurtmada</span>
          </div>
        </div>

        {/* Card 2: Total GMV (Tovar aylanmasi) */}
        <div style={{
          background: '#0b1120',
          border: '1px solid #1e293b',
          borderRadius: 14,
          padding: 18,
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{
            position: 'absolute',
            top: 0,
            right: 0,
            width: 80,
            height: 80,
            background: 'radial-gradient(circle, rgba(34,197,94,0.1) 0%, transparent 70%)'
          }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Tovar Savdo Aylanmasi
              </div>
              <div style={{ fontSize: 22, fontWeight: 900, color: '#4ade80', marginTop: 4, fontFamily: 'monospace' }}>
                {kpiStats.totalGMV.toLocaleString('ru-RU')} <span style={{ fontSize: 13, fontWeight: 600 }}>so'm</span>
              </div>
            </div>
            <div style={{
              background: 'rgba(34,197,94,0.15)',
              color: '#4ade80',
              padding: 8,
              borderRadius: 10
            }}>
              <DollarSign size={20} />
            </div>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 10 }}>
            Yetkazish bilan jami: <b style={{ color: '#cbd5e1' }}>{kpiStats.totalTurnover.toLocaleString('ru-RU')} so'm</b>
          </div>
        </div>

        {/* Card 3: Average Order Value (AOV) */}
        <div style={{
          background: '#0b1120',
          border: '1px solid #1e293b',
          borderRadius: 14,
          padding: 18,
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                O'rtacha Buyurtma Cheki
              </div>
              <div style={{ fontSize: 22, fontWeight: 900, color: '#f8fafc', marginTop: 4, fontFamily: 'monospace' }}>
                {kpiStats.averageOrderValue.toLocaleString('ru-RU')} <span style={{ fontSize: 13, fontWeight: 600 }}>so'm</span>
              </div>
            </div>
            <div style={{
              background: 'rgba(168,85,247,0.15)',
              color: '#c084fc',
              padding: 8,
              borderRadius: 10
            }}>
              <ShoppingBag size={20} />
            </div>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 10 }}>
            1 ta buyurtmaga to'g'ri keluvchi tushum
          </div>
        </div>

        {/* Card 4: Success Rate */}
        <div style={{
          background: '#0b1120',
          border: '1px solid #1e293b',
          borderRadius: 14,
          padding: 18,
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Yetkazilish Ko'rsatkichi
              </div>
              <div style={{ fontSize: 24, fontWeight: 900, color: kpiStats.completionRate >= 90 ? '#22c55e' : '#f59e0b', marginTop: 4, fontFamily: 'monospace' }}>
                {kpiStats.completionRate}%
              </div>
            </div>
            <div style={{
              background: 'rgba(234,179,8,0.15)',
              color: '#facc15',
              padding: 8,
              borderRadius: 10
            }}>
              <CheckCircle2 size={20} />
            </div>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 10 }}>
            Yetkazildi: <span style={{ color: '#22c55e', fontWeight: 700 }}>{kpiStats.totalDeliveredCount}</span> | Bekor: <span style={{ color: '#ef4444', fontWeight: 700 }}>{kpiStats.totalCancelledCount}</span>
          </div>
        </div>
      </div>

      {/* Main Analytics Navigation Tabs */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 8,
        borderBottom: '1px solid #1e293b',
        paddingBottom: 12
      }}>
        {[
          { id: 'products', label: "Eng ko'p sotilgan tovarlar", icon: <Flame size={16} color="#f97316" />, count: sortedProducts.length },
          { id: 'stores', label: "Do'konlar monitoringi", icon: <Store size={16} color="#38bdf8" />, count: storeLeaderboard.length },
          { id: 'categories', label: 'Kategoriyalar tahlili', icon: <Layers size={16} color="#a855f7" />, count: categoryAnalytics.length },
          { id: 'hourly', label: 'Soatlik faollik (Peak Times)', icon: <Clock size={16} color="#eab308" /> }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 18px',
              borderRadius: 10,
              border: activeTab === tab.id ? '1px solid #0ea5e9' : '1px solid transparent',
              background: activeTab === tab.id ? 'rgba(14,165,233,0.15)' : '#0b1120',
              color: activeTab === tab.id ? '#38bdf8' : '#94a3b8',
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span style={{
                fontSize: 11,
                padding: '2px 7px',
                borderRadius: 20,
                background: activeTab === tab.id ? '#0ea5e9' : '#1e293b',
                color: activeTab === tab.id ? '#fff' : '#94a3b8',
                fontWeight: 800
              }}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: TOP PRODUCTS ANALYTICS */}
      {activeTab === 'products' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Controls Bar for Products */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            background: '#0b1120',
            padding: 14,
            borderRadius: 12,
            border: '1px solid #1e293b'
          }}>
            {/* Search Input */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#020617', padding: '8px 12px', borderRadius: 8, border: '1px solid #1e293b', flex: '1 1 240px', maxWidth: 360 }}>
              <Search size={16} color="#64748b" />
              <input
                type="text"
                placeholder="Tovar, do'kon yoki kategoriya qidirish..."
                value={productSearch}
                onChange={e => setProductSearch(e.target.value)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: '#f8fafc',
                  fontSize: 13,
                  width: '100%'
                }}
              />
              {productSearch && (
                <button
                  onClick={() => setProductSearch('')}
                  style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: 0 }}
                >
                  <XCircle size={14} />
                </button>
              )}
            </div>

            {/* Sort & Limit Buttons */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#94a3b8' }}>
                <span>Saralash:</span>
                <select
                  value={productSortBy}
                  onChange={e => setProductSortBy(e.target.value as ProductSortBy)}
                  style={{
                    background: '#020617',
                    color: '#f8fafc',
                    border: '1px solid #1e293b',
                    padding: '6px 12px',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <option value="quantity">🔥 Eng ko'p sotilgan miqdor (dona)</option>
                  <option value="revenue">💰 Eng ko'p tushum keltirgan (so'm)</option>
                  <option value="orders">📦 Buyurtmalarda uchrashi (marta)</option>
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#94a3b8' }}>
                <span>Ko'rsatish:</span>
                <select
                  value={topProductLimit}
                  onChange={e => setTopProductLimit(Number(e.target.value))}
                  style={{
                    background: '#020617',
                    color: '#f8fafc',
                    border: '1px solid #1e293b',
                    padding: '6px 10px',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <option value={10}>Top 10 ta</option>
                  <option value={25}>Top 25 ta</option>
                  <option value={50}>Top 50 ta</option>
                  <option value={9999}>Barchasi ({sortedProducts.length})</option>
                </select>
              </div>
            </div>
          </div>

          {/* Top Products Table */}
          <div style={{
            background: '#0b1120',
            border: '1px solid #1e293b',
            borderRadius: 14,
            overflow: 'hidden'
          }}>
            <div className="table-responsive">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th style={{ width: 50, textAlign: 'center' }}>Reyting</th>
                    <th>Tovar ma'lumotlari</th>
                    <th>Do'kon</th>
                    <th>Kategoriya</th>
                    <th style={{ textAlign: 'right' }}>Narxi</th>
                    <th style={{ textAlign: 'center', width: 180 }}>Sotilgan miqdori</th>
                    <th style={{ textAlign: 'right' }}>Jami tushum</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedProducts.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: 36, color: '#94a3b8' }}>
                        Ushbu davrda sotilgan tovarlar topilmadi
                      </td>
                    </tr>
                  ) : (
                    sortedProducts.slice(0, topProductLimit).map((p, idx) => {
                      const qtyPercentage = Math.round((p.quantitySold / productAnalytics.maxQuantity) * 100);
                      const isTop3 = idx < 3;

                      return (
                        <tr key={p.id}>
                          {/* Rank badge */}
                          <td style={{ textAlign: 'center' }}>
                            {idx === 0 ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, #f59e0b, #d97706)', color: '#fff', fontWeight: 900, fontSize: 13, boxShadow: '0 2px 8px rgba(245,158,11,0.4)' }}>
                                🥇
                              </span>
                            ) : idx === 1 ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, #94a3b8, #64748b)', color: '#fff', fontWeight: 900, fontSize: 13 }}>
                                🥈
                              </span>
                            ) : idx === 2 ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, #b45309, #78350f)', color: '#fff', fontWeight: 900, fontSize: 13 }}>
                                🥉
                              </span>
                            ) : (
                              <span style={{ color: '#64748b', fontWeight: 700, fontSize: 13 }}>
                                #{idx + 1}
                              </span>
                            )}
                          </td>

                          {/* Product Image & Name */}
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              {p.imageUrl ? (
                                <img
                                  src={p.imageUrl}
                                  alt={p.name}
                                  style={{
                                    width: 44,
                                    height: 44,
                                    borderRadius: 8,
                                    objectFit: 'cover',
                                    border: '1px solid #334155'
                                  }}
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = 'none';
                                  }}
                                />
                              ) : (
                                <div style={{
                                  width: 44,
                                  height: 44,
                                  borderRadius: 8,
                                  background: '#1e293b',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color: '#64748b'
                                }}>
                                  <Package size={20} />
                                </div>
                              )}
                              <div>
                                <div style={{ fontWeight: 800, color: '#f8fafc', fontSize: 14 }}>
                                  {p.name}
                                </div>
                                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                                  {p.orderAppearances} ta buyurtmada buyurtma qilingan
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Store */}
                          <td>
                            <div style={{ color: '#cbd5e1', fontWeight: 600, fontSize: 13 }}>
                              {p.storeName}
                            </div>
                          </td>

                          {/* Category */}
                          <td>
                            <span style={{
                              fontSize: 12,
                              fontWeight: 600,
                              padding: '3px 8px',
                              borderRadius: 6,
                              background: 'rgba(100,116,139,0.15)',
                              color: '#94a3b8',
                              border: '1px solid rgba(100,116,139,0.2)'
                            }}>
                              {p.categoryName}
                            </span>
                          </td>

                          {/* Unit Price */}
                          <td style={{ textAlign: 'right', color: '#cbd5e1', fontFamily: 'monospace', fontWeight: 600 }}>
                            {p.price.toLocaleString('ru-RU')} so'm
                          </td>

                          {/* Quantity Sold with Visual Progress Bar */}
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontWeight: 800, color: isTop3 ? '#38bdf8' : '#f8fafc', fontSize: 14, fontFamily: 'monospace' }}>
                                  {p.quantitySold} dona
                                </span>
                                <span style={{ fontSize: 11, color: '#64748b' }}>
                                  {qtyPercentage}%
                                </span>
                              </div>
                              <div style={{
                                width: '100%',
                                height: 6,
                                background: '#1e293b',
                                borderRadius: 3,
                                overflow: 'hidden'
                              }}>
                                <div style={{
                                  width: `${Math.max(qtyPercentage, 4)}%`,
                                  height: '100%',
                                  background: isTop3
                                    ? 'linear-gradient(90deg, #38bdf8, #0284c7)'
                                    : 'linear-gradient(90deg, #94a3b8, #64748b)',
                                  borderRadius: 3
                                }} />
                              </div>
                            </div>
                          </td>

                          {/* Total Revenue */}
                          <td style={{ textAlign: 'right', fontWeight: 800, color: '#4ade80', fontFamily: 'monospace', fontSize: 14 }}>
                            {p.totalRevenue.toLocaleString('ru-RU')} so'm
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>

                {sortedProducts.length > 0 && (
                  <tfoot>
                    <tr style={{ background: '#1e293b', fontWeight: 800 }}>
                      <td colSpan={5} style={{ color: '#f8fafc' }}>
                        JAMI KO'RSATILGAN TOVARLAR ({Math.min(topProductLimit, sortedProducts.length)} ta):
                      </td>
                      <td style={{ textAlign: 'center', color: '#38bdf8', fontFamily: 'monospace', fontSize: 14 }}>
                        {sortedProducts.slice(0, topProductLimit).reduce((s, p) => s + p.quantitySold, 0)} dona
                      </td>
                      <td style={{ textAlign: 'right', color: '#4ade80', fontFamily: 'monospace', fontSize: 14 }}>
                        {sortedProducts.slice(0, topProductLimit).reduce((s, p) => s + p.totalRevenue, 0).toLocaleString('ru-RU')} so'm
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STORE LEADERBOARD */}
      {activeTab === 'stores' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{
            background: '#0b1120',
            border: '1px solid #1e293b',
            borderRadius: 14,
            overflow: 'hidden'
          }}>
            <div className="table-responsive">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th style={{ width: 50, textAlign: 'center' }}>№</th>
                    <th>Do'kon nomi</th>
                    <th style={{ textAlign: 'center' }}>Yetkazilgan buyurtmalar</th>
                    <th style={{ textAlign: 'center' }}>Sotilgan tovarlar</th>
                    <th style={{ textAlign: 'right' }}>Savdo aylanmasi (GMV)</th>
                    <th style={{ textAlign: 'right' }}>O'rtacha chek</th>
                    <th style={{ textAlign: 'center' }}>Muvaffaqiyat %</th>
                    <th>Eng ko'p sotilgan mahsuloti</th>
                  </tr>
                </thead>
                <tbody>
                  {storeLeaderboard.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>
                        Do'konlar bo'yicha ma'lumot mavjud emas
                      </td>
                    </tr>
                  ) : (
                    storeLeaderboard.map((st, idx) => (
                      <tr key={st.storeId}>
                        <td style={{ textAlign: 'center', color: '#94a3b8' }}>{idx + 1}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            {st.storeLogo ? (
                              <img
                                src={st.storeLogo}
                                alt={st.storeName}
                                style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover', border: '1px solid #334155' }}
                                onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                              />
                            ) : (
                              <div style={{ width: 36, height: 36, borderRadius: 8, background: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8' }}>
                                <Store size={18} />
                              </div>
                            )}
                            <div>
                              <div style={{ fontWeight: 800, color: '#f8fafc', fontSize: 14 }}>
                                {st.storeName}
                              </div>
                              {st.storeOwner && (
                                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                                  @{st.storeOwner}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Delivered Orders */}
                        <td style={{ textAlign: 'center' }}>
                          <span style={{
                            fontWeight: 700,
                            padding: '3px 9px',
                            borderRadius: 6,
                            background: 'rgba(56,189,248,0.15)',
                            color: '#38bdf8',
                            fontSize: 12
                          }}>
                            {st.deliveredOrdersCount} ta
                          </span>
                        </td>

                        {/* Total items sold */}
                        <td style={{ textAlign: 'center', fontWeight: 700, color: '#f8fafc', fontFamily: 'monospace' }}>
                          {st.totalItemsSold} dona
                        </td>

                        {/* GMV */}
                        <td style={{ textAlign: 'right', fontWeight: 800, color: '#4ade80', fontFamily: 'monospace', fontSize: 14 }}>
                          {st.totalGMV.toLocaleString('ru-RU')} so'm
                        </td>

                        {/* AOV */}
                        <td style={{ textAlign: 'right', fontWeight: 700, color: '#cbd5e1', fontFamily: 'monospace' }}>
                          {st.averageOrderValue.toLocaleString('ru-RU')} so'm
                        </td>

                        {/* Success rate */}
                        <td style={{ textAlign: 'center' }}>
                          <span style={{
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontSize: 12,
                            background: st.successRate >= 90 ? 'rgba(34,197,94,0.15)' : 'rgba(234,179,8,0.15)',
                            color: st.successRate >= 90 ? '#4ade80' : '#facc15'
                          }}>
                            {st.successRate}%
                          </span>
                        </td>

                        {/* Top Product */}
                        <td>
                          {st.topProduct ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                              <span style={{ color: '#f8fafc', fontWeight: 600 }}>{st.topProduct.name}</span>
                              <span style={{ color: '#38bdf8', fontWeight: 700, fontFamily: 'monospace' }}>({st.topProduct.qty} dona)</span>
                            </div>
                          ) : (
                            <span style={{ color: '#64748b', fontSize: 12 }}>—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>

                {storeLeaderboard.length > 0 && (
                  <tfoot>
                    <tr style={{ background: '#1e293b', fontWeight: 800 }}>
                      <td colSpan={2} style={{ color: '#f8fafc' }}>
                        JAMI ({storeLeaderboard.length} ta do'kon):
                      </td>
                      <td style={{ textAlign: 'center', color: '#38bdf8' }}>
                        {storeLeaderboard.reduce((s, i) => s + i.deliveredOrdersCount, 0)} ta
                      </td>
                      <td style={{ textAlign: 'center', color: '#f8fafc', fontFamily: 'monospace' }}>
                        {storeLeaderboard.reduce((s, i) => s + i.totalItemsSold, 0)} dona
                      </td>
                      <td style={{ textAlign: 'right', color: '#4ade80', fontFamily: 'monospace', fontSize: 14 }}>
                        {storeLeaderboard.reduce((s, i) => s + i.totalGMV, 0).toLocaleString('ru-RU')} so'm
                      </td>
                      <td colSpan={3}></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CATEGORY ANALYTICS */}
      {activeTab === 'categories' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          {categoryAnalytics.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', background: '#0b1120', border: '1px solid #1e293b', borderRadius: 14, padding: 32, textAlign: 'center', color: '#94a3b8' }}>
              Kategoriya ma'lumotlari mavjud emas
            </div>
          ) : (
            categoryAnalytics.map((cat, idx) => {
              const totalRevenueAll = kpiStats.totalGMV || 1;
              const percent = Math.round((cat.totalRevenue / totalRevenueAll) * 100);

              return (
                <div
                  key={cat.name}
                  style={{
                    background: '#0b1120',
                    border: '1px solid #1e293b',
                    borderRadius: 14,
                    padding: 20,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 14
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: '#f8fafc' }}>
                        {cat.name}
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                        {cat.uniqueProductsCount} xil turdagi tovarlar
                      </div>
                    </div>
                    <span style={{
                      fontSize: 13,
                      fontWeight: 800,
                      padding: '4px 10px',
                      borderRadius: 8,
                      background: 'rgba(56,189,248,0.15)',
                      color: '#38bdf8'
                    }}>
                      {percent}% ulush
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div style={{ width: '100%', height: 8, background: '#1e293b', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{
                      width: `${Math.max(percent, 4)}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #38bdf8, #a855f7)',
                      borderRadius: 4
                    }} />
                  </div>

                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: 10,
                    borderTop: '1px solid #1e293b'
                  }}>
                    <div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>Sotilgan tovarlar</div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: '#f8fafc', fontFamily: 'monospace' }}>
                        {cat.quantitySold} dona
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>Jami tushum</div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: '#4ade80', fontFamily: 'monospace' }}>
                        {cat.totalRevenue.toLocaleString('ru-RU')} so'm
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 4: HOURLY PEAK TIMES */}
      {activeTab === 'hourly' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{
            background: '#0b1120',
            border: '1px solid #1e293b',
            borderRadius: 14,
            padding: 20
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: '#f8fafc', margin: 0 }}>
                  24 Soatlik Buyurtmalar Taqsimoti (Peak Hours Heatmap)
                </h3>
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
                  Kunning qaysi soatlarida eng ko'p buyurtma tushayotganini tahlil qilish
                </div>
              </div>
            </div>

            {/* Hourly Bars */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(24, 1fr)',
              gap: 6,
              alignItems: 'flex-end',
              height: 180,
              paddingBottom: 24,
              borderBottom: '1px solid #1e293b'
            }}>
              {hourlyActivity.hours.map(h => {
                const heightPercent = hourlyActivity.maxHourlyOrders > 0
                  ? Math.round((h.orderCount / hourlyActivity.maxHourlyOrders) * 100)
                  : 0;
                const isPeak = h.orderCount > 0 && h.orderCount === hourlyActivity.maxHourlyOrders;

                return (
                  <div
                    key={h.hour}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      height: '100%',
                      justifyContent: 'flex-end',
                      position: 'relative'
                    }}
                    title={`${h.label}: ${h.orderCount} ta buyurtma (${h.totalSum.toLocaleString('ru-RU')} so'm)`}
                  >
                    {/* Count tooltip on top of bar */}
                    {h.orderCount > 0 && (
                      <span style={{
                        fontSize: 10,
                        fontWeight: 800,
                        color: isPeak ? '#f59e0b' : '#38bdf8',
                        marginBottom: 4
                      }}>
                        {h.orderCount}
                      </span>
                    )}

                    {/* Bar */}
                    <div style={{
                      width: '100%',
                      minHeight: h.orderCount > 0 ? 8 : 2,
                      height: `${Math.max(heightPercent, 2)}%`,
                      background: isPeak
                        ? 'linear-gradient(180deg, #f59e0b 0%, #d97706 100%)'
                        : h.orderCount > 0
                        ? 'linear-gradient(180deg, #38bdf8 0%, #0284c7 100%)'
                        : '#1e293b',
                      borderRadius: '4px 4px 0 0',
                      transition: 'all 0.2s ease'
                    }} />

                    {/* Label below bar */}
                    <span style={{
                      fontSize: 10,
                      color: isPeak ? '#f59e0b' : '#64748b',
                      fontWeight: isPeak ? 800 : 500,
                      marginTop: 6,
                      whiteSpace: 'nowrap'
                    }}>
                      {h.hour}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Highlights */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 12,
              marginTop: 16
            }}>
              <div style={{ background: '#020617', padding: 12, borderRadius: 8, border: '1px solid #1e293b' }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>🌅 Ertalabki oraliq (08:00 - 11:00)</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc', marginTop: 2 }}>
                  {hourlyActivity.hours.slice(8, 11).reduce((s, h) => s + h.orderCount, 0)} ta buyurtma
                </div>
              </div>
              <div style={{ background: '#020617', padding: 12, borderRadius: 8, border: '1px solid #1e293b' }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>☀️ Tushlik oraliq (11:00 - 15:00)</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#38bdf8', marginTop: 2 }}>
                  {hourlyActivity.hours.slice(11, 15).reduce((s, h) => s + h.orderCount, 0)} ta buyurtma
                </div>
              </div>
              <div style={{ background: '#020617', padding: 12, borderRadius: 8, border: '1px solid #1e293b' }}>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>🌆 Kechki ovqat (17:00 - 22:00)</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#f59e0b', marginTop: 2 }}>
                  {hourlyActivity.hours.slice(17, 22).reduce((s, h) => s + h.orderCount, 0)} ta buyurtma
                </div>
              </div>
            </div>
          </div>

          {/* Payment breakdown */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: 16
          }}>
            <div style={{ background: '#0b1120', border: '1px solid #1e293b', borderRadius: 14, padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc', marginBottom: 12 }}>
                💵 Naqd Pul To'lovlari
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: '#fde047', fontFamily: 'monospace' }}>
                    {paymentBreakdown.cashSum.toLocaleString('ru-RU')} so'm
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                    {paymentBreakdown.cashCount} ta buyurtma
                  </div>
                </div>
                <span style={{ fontSize: 18, fontWeight: 900, color: '#fde047' }}>
                  {paymentBreakdown.cashPercent}%
                </span>
              </div>
            </div>

            <div style={{ background: '#0b1120', border: '1px solid #1e293b', borderRadius: 14, padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc', marginBottom: 12 }}>
                💳 Karta Orqali To'lovlar
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: '#c084fc', fontFamily: 'monospace' }}>
                    {paymentBreakdown.cardSum.toLocaleString('ru-RU')} so'm
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                    {paymentBreakdown.cardCount} ta buyurtma
                  </div>
                </div>
                <span style={{ fontSize: 18, fontWeight: 900, color: '#c084fc' }}>
                  {paymentBreakdown.cardPercent}%
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
