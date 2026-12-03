import React, { useState, useMemo } from 'react';
import {
  TrendingUp, Wallet, Store, Truck, Percent, Calendar,
  ArrowUpRight, ArrowDownRight, CircleDollarSign, CheckCircle2,
  Clock, CreditCard, Banknote, Filter, RefreshCw, BarChart3, AlertCircle, Package, Star
} from 'lucide-react';
import { Order, Store as StoreType, CourierUser } from '../types';
import { formatOrderId } from '../utils/orderUtils';

interface FinanceReportsSectionProps {
  orders: Order[];
  stores: StoreType[];
  couriers: CourierUser[];
  defaultCommission: number;
  defaultDeliveryFee: number;
  defaultCourierCommission?: number;
  timeRange: 'today' | '7days' | '30days' | 'all';
  onTimeRangeChange: (range: 'today' | '7days' | '30days' | 'all') => void;
  onRefresh?: () => void;
}

export const FinanceReportsSection: React.FC<FinanceReportsSectionProps> = ({
  orders,
  stores,
  couriers,
  defaultCommission,
  defaultDeliveryFee,
  defaultCourierCommission = 0,
  timeRange,
  onTimeRangeChange,
  onRefresh,
}) => {
  const [activeReportTab, setActiveReportTab] = useState<'stores' | 'couriers' | 'orders'>('stores');
  const [searchQuery, setSearchQuery] = useState('');

  // 1. Filter orders based on delivered status and exact calendar date boundaries
  const deliveredOrders = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    let startDate: Date | null = null;
    let endDate: Date | null = endOfToday;

    if (timeRange === 'today') {
      // Bugun: Aynan bugungi sana 00:00:00 dan 23:59:59 gacha
      startDate = startOfToday;
    } else if (timeRange === '7days') {
      // 7 kunlik: Bugun + oldingi 6 kun (jami 7 kalendar kuni) 00:00:00 dan 23:59:59 gacha
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      d.setDate(d.getDate() - 6);
      startDate = d;
    } else if (timeRange === '30days') {
      // 30 kunlik: Bugun + oldingi 29 kun (jami 30 kalendar kuni) 00:00:00 dan 23:59:59 gacha
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      d.setDate(d.getDate() - 29);
      startDate = d;
    } else {
      // 'all'
      startDate = null;
      endDate = null;
    }

    return orders.filter(o => {
      if (o.status !== 'delivered') return false;
      if (!startDate) return true;

      // Check order date (createdAt or deliveredAt)
      const rawDate = o.createdAt || o.deliveredAt;
      const orderDate = rawDate instanceof Date ? rawDate : rawDate ? new Date(rawDate) : null;
      if (!orderDate || isNaN(orderDate.getTime())) return true;

      const t = orderDate.getTime();
      const afterStart = t >= startDate.getTime();
      const beforeEnd = endDate ? t <= endDate.getTime() : true;
      return afterStart && beforeEnd;
    });
  }, [orders, timeRange]);

  // 2. Aggregate calculations with strict historical snapshots
  const financialSummary = useMemo(() => {
    let totalGMV = 0; // Total order gross volume (items + delivery)
    let totalFoodSum = 0; // Product sum only
    let totalDeliverySum = 0; // Delivery fees collected
    let totalPlatformCommission = 0; // Platform profit from stores and couriers
    let totalStorePayable = 0; // What stores should receive
    let totalCourierPayable = 0; // What couriers should receive

    // Store breakdown map
    const storeMap: Record<string, {
      storeId: string;
      storeName: string;
      storeLogin: string;
      storeOwner?: string;
      storePhone?: string;
      currentCommissionRate: number;
      isStandardPercent: boolean;
      orderCount: number;
      totalFoodSum: number;
      totalCommission: number;
      netStoreEarnings: number;
      totalCourierDelivery: number;
      cashCollectedSum: number;
      cardPaidSum: number;
    }> = {};

    // Courier breakdown map
    const courierMap: Record<string, {
      courierId: string;
      courierName: string;
      courierPhone?: string;
      courierUsername?: string;
      isPro?: boolean;
      orderCount: number;
      totalOrderSum: number;
      totalDeliveryEarned: number;
      totalAdminCommission: number;
      cashCollectedFromClients: number;
    }> = {};

    // Orders detailed breakdown array with frozen snapshot metrics
    const ordersBreakdown: Array<{
      order: Order;
      formattedId: string;
      storeName: string;
      storeLogin: string;
      courierName: string;
      courierUsername: string;
      courierIsPro?: boolean;
      foodSum: number;
      deliveryFee: number;
      orderTotal: number;
      storeCommissionRate: number;
      storeCommissionAmount: number;
      storeNetSum: number;
      courierCommissionRate: number;
      courierCommissionAmount: number;
      courierNetSum: number;
      totalPlatformProfit: number;
      paymentMethod: 'cash' | 'card';
      createdAtFormatted: string;
    }> = [];

    // Initialize stores
    stores.forEach(s => {
      const sId = s.id || s.login;
      const commRate = (s.useStandardPercent !== false || s.storeCommissionPercent === undefined)
        ? defaultCommission
        : Number(s.storeCommissionPercent);

      storeMap[sId] = {
        storeId: sId,
        storeName: s.name,
        storeLogin: s.login,
        storeOwner: s.owner,
        storePhone: s.phone,
        currentCommissionRate: commRate,
        isStandardPercent: s.useStandardPercent !== false,
        orderCount: 0,
        totalFoodSum: 0,
        totalCommission: 0,
        netStoreEarnings: 0,
        totalCourierDelivery: 0,
        cashCollectedSum: 0,
        cardPaidSum: 0
      };
    });

    // Process delivered orders using their locked rates at creation time
    deliveredOrders.forEach(o => {
      // 1. Immutable Delivery Fee & System Fee
      const dFee = o.deliveryFee !== undefined ? Number(o.deliveryFee) : defaultDeliveryFee;
      const sFee = Number(o.systemFee) || 0;
      const orderTotal = Number(o.totalPrice) || 0;
      
      // Calculate food sum (total - delivery - systemFee)
      let foodSum = 0;
      if (o.items && o.items.length > 0) {
        foodSum = o.items.reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0);
      } else {
        foodSum = Math.max(0, orderTotal - dFee - sFee);
      }

      totalGMV += orderTotal;
      totalFoodSum += foodSum;
      totalDeliverySum += dFee;

      // Identify store
      const orderStoreId = o.storeId || '';
      const matchedStore = stores.find(s => s.id === orderStoreId || s.name === o.storeName || s.kodi === orderStoreId);
      const effectiveStoreId = matchedStore?.id || orderStoreId || 'other_store';
      const effectiveStoreName = matchedStore?.name || o.storeName || "Noma'lum do'kon";
      const effectiveStoreLogin = matchedStore?.login || '—';
      const currentStoreRate = (matchedStore?.useStandardPercent !== false || matchedStore?.storeCommissionPercent === undefined)
        ? defaultCommission
        : Number(matchedStore.storeCommissionPercent);

      if (!storeMap[effectiveStoreId]) {
        storeMap[effectiveStoreId] = {
          storeId: effectiveStoreId,
          storeName: effectiveStoreName,
          storeLogin: effectiveStoreLogin,
          storeOwner: matchedStore?.owner,
          storePhone: matchedStore?.phone,
          currentCommissionRate: currentStoreRate,
          isStandardPercent: matchedStore?.useStandardPercent !== false,
          orderCount: 0,
          totalFoodSum: 0,
          totalCommission: 0,
          netStoreEarnings: 0,
          totalCourierDelivery: 0,
          cashCollectedSum: 0,
          cardPaidSum: 0
        };
      }

      // 2. Immutable Store Commission (prioritizing order snapshot)
      const orderStoreCommRate = o.storeCommissionPercent !== undefined
        ? Number(o.storeCommissionPercent)
        : currentStoreRate;

      const storeCommissionAmount = o.storeCommissionAmount !== undefined
        ? Number(o.storeCommissionAmount)
        : Math.round((foodSum * orderStoreCommRate) / 100);

      const storeNet = o.storeNetSum !== undefined
        ? Number(o.storeNetSum)
        : Math.max(0, foodSum - storeCommissionAmount);

      storeMap[effectiveStoreId].orderCount += 1;
      storeMap[effectiveStoreId].totalFoodSum += foodSum;
      storeMap[effectiveStoreId].totalCommission += storeCommissionAmount;
      storeMap[effectiveStoreId].netStoreEarnings += storeNet;

      if (o.paymentMethod === 'cash') {
        storeMap[effectiveStoreId].cashCollectedSum += orderTotal;
      } else {
        storeMap[effectiveStoreId].cardPaidSum += orderTotal;
      }

      // 3. Immutable Courier Commission (prioritizing order snapshot)
      const orderCourierCommRate = o.courierCommissionPercent !== undefined
        ? Number(o.courierCommissionPercent)
        : Math.max(0, Math.min(100, defaultCourierCommission || 0));

      const courierCommissionAmount = o.courierCommissionAmount !== undefined
        ? Number(o.courierCommissionAmount)
        : Math.round((dFee * orderCourierCommRate) / 100);

      const courierNetEarned = o.courierNetSum !== undefined
        ? Number(o.courierNetSum)
        : Math.max(0, dFee - courierCommissionAmount);

      storeMap[effectiveStoreId].totalCourierDelivery += courierNetEarned;

      const orderPlatformProfit = storeCommissionAmount + courierCommissionAmount;
      totalPlatformCommission += orderPlatformProfit;
      totalStorePayable += storeNet;
      totalCourierPayable += courierNetEarned;

      // Courier attribution
      const cId = o.courierId || o.courierUsername || 'unassigned_courier';
      const matchedCourier = couriers.find(
        c => (o.courierId && c.id === o.courierId) ||
          (o.courierUsername && c.username === o.courierUsername) ||
          (o.courierName && (c.name === o.courierName || c.username === o.courierName))
      );
      const cName = o.courierName || o.courierUsername || 'Kuryer';
      const cIsPro = Boolean(matchedCourier?.isPro);
      if (!courierMap[cId]) {
        courierMap[cId] = {
          courierId: cId,
          courierName: cName,
          courierPhone: o.courierPhone || matchedCourier?.phone,
          courierUsername: o.courierUsername || matchedCourier?.username,
          isPro: cIsPro,
          orderCount: 0,
          totalOrderSum: 0,
          totalDeliveryEarned: 0,
          totalAdminCommission: 0,
          cashCollectedFromClients: 0
        };
      }

      courierMap[cId].orderCount += 1;
      courierMap[cId].totalOrderSum += orderTotal;
      courierMap[cId].totalDeliveryEarned += courierNetEarned;
      courierMap[cId].totalAdminCommission += courierCommissionAmount;
      if (o.paymentMethod === 'cash') {
        courierMap[cId].cashCollectedFromClients += orderTotal;
      }

      // Format date for orders table
      let dateStr = '—';
      if (o.createdAt) {
        try {
          const d = o.createdAt instanceof Date ? o.createdAt : (o.createdAt as any)?.toDate ? (o.createdAt as any).toDate() : new Date(o.createdAt);
          if (!isNaN(d.getTime())) {
            dateStr = d.toLocaleDateString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
          }
        } catch {
          dateStr = '—';
        }
      }

      ordersBreakdown.push({
        order: o,
        formattedId: formatOrderId(o),
        storeName: effectiveStoreName,
        storeLogin: effectiveStoreLogin,
        courierName: cName,
        courierUsername: o.courierUsername || matchedCourier?.username || '',
        courierIsPro: cIsPro,
        foodSum,
        deliveryFee: dFee,
        orderTotal,
        storeCommissionRate: orderStoreCommRate,
        storeCommissionAmount,
        storeNetSum: storeNet,
        courierCommissionRate: orderCourierCommRate,
        courierCommissionAmount,
        courierNetSum: courierNetEarned,
        totalPlatformProfit: orderPlatformProfit,
        paymentMethod: o.paymentMethod === 'card' ? 'card' : 'cash',
        createdAtFormatted: dateStr
      });
    });

    return {
      totalGMV,
      totalFoodSum,
      totalDeliverySum,
      totalPlatformCommission,
      totalStorePayable,
      totalCourierPayable,
      deliveredCount: deliveredOrders.length,
      storeStats: Object.values(storeMap).sort((a, b) => b.totalFoodSum - a.totalFoodSum),
      courierStats: Object.values(courierMap).sort((a, b) => b.totalDeliveryEarned - a.totalDeliveryEarned),
      ordersBreakdown
    };
  }, [deliveredOrders, stores, couriers, defaultCommission, defaultDeliveryFee, defaultCourierCommission]);

  const filteredStoreStats = useMemo(() => {
    if (!searchQuery.trim()) return financialSummary.storeStats;
    const q = searchQuery.toLowerCase();
    return financialSummary.storeStats.filter(s =>
      s.storeName.toLowerCase().includes(q) ||
      s.storeLogin.toLowerCase().includes(q) ||
      (s.storeOwner && s.storeOwner.toLowerCase().includes(q))
    );
  }, [financialSummary.storeStats, searchQuery]);

  const filteredCourierStats = useMemo(() => {
    if (!searchQuery.trim()) return financialSummary.courierStats;
    const q = searchQuery.toLowerCase();
    return financialSummary.courierStats.filter(c =>
      c.courierName.toLowerCase().includes(q) ||
      (c.courierPhone && c.courierPhone.toLowerCase().includes(q)) ||
      (c.courierUsername && c.courierUsername.toLowerCase().includes(q))
    );
  }, [financialSummary.courierStats, searchQuery]);

  const filteredOrdersBreakdown = useMemo(() => {
    if (!searchQuery.trim()) return financialSummary.ordersBreakdown;
    const q = searchQuery.toLowerCase();
    return financialSummary.ordersBreakdown.filter(item =>
      item.formattedId.toLowerCase().includes(q) ||
      item.storeName.toLowerCase().includes(q) ||
      item.storeLogin.toLowerCase().includes(q) ||
      item.courierName.toLowerCase().includes(q) ||
      item.courierUsername.toLowerCase().includes(q) ||
      (item.order.userPhone && item.order.userPhone.toLowerCase().includes(q)) ||
      (item.order.userName && item.order.userName.toLowerCase().includes(q))
    );
  }, [financialSummary.ordersBreakdown, searchQuery]);

  const timeRangeLabel = {
    today: 'Bugun',
    '7days': '7 kunlik',
    '30days': '30 kunlik',
    all: 'Barchasi (Arxiv)'
  }[timeRange];

  return (
    <div style={{ marginBottom: 28 }}>
      {/* Top Header with Title and Period Switcher */}
      <div style={{
        background: '#0f172a',
        border: '1px solid #1e293b',
        borderRadius: 16,
        padding: '20px 24px',
        marginBottom: 20,
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.25)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <div style={{
                background: 'linear-gradient(135deg, #0ea5e9 0%, #3b82f6 100%)',
                width: 38,
                height: 38,
                borderRadius: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                boxShadow: '0 4px 12px rgba(14, 165, 233, 0.3)'
              }}>
                <BarChart3 size={22} />
              </div>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc', margin: 0 }}>
                  Hisobotlar & Moliyaviy Tahlil
                </h2>
                <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 2 }}>
                  Do'konlar ulushi, kuryerlar hisob-kitobi va xizmat daromadi hisoboti ({timeRangeLabel})
                </div>
              </div>
            </div>
          </div>

          {/* Time Range Selector & Refresh */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{
              display: 'inline-flex',
              background: '#0b1322',
              padding: 4,
              borderRadius: 10,
              border: '1px solid #1e293b',
              gap: 4
            }}>
              {(['today', '7days', '30days', 'all'] as const).map((r) => {
                const label = r === 'today' ? 'Bugun' : r === '7days' ? '7 kunlik' : r === '30days' ? '30 kunlik' : 'Barchasi';
                const isActive = timeRange === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onTimeRangeChange(r)}
                    style={{
                      padding: '7px 14px',
                      fontSize: 13,
                      fontWeight: 700,
                      borderRadius: 8,
                      border: 'none',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      background: isActive ? '#0ea5e9' : 'transparent',
                      color: isActive ? '#ffffff' : '#94a3b8',
                      boxShadow: isActive ? '0 2px 8px rgba(14, 165, 233, 0.4)' : 'none'
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="btn btn-outline"
                style={{ padding: '8px 12px', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 6 }}
                title="Yangilash"
              >
                <RefreshCw size={15} />
              </button>
            )}
          </div>
        </div>

        {/* 4 Core Financial KPI Metric Cards */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 14,
          marginTop: 20
        }}>
          {/* Card 1: Jami Oborot (GMV) */}
          <div style={{
            background: 'linear-gradient(180deg, #1e293b 0%, #0f172a 100%)',
            border: '1px solid #334155',
            borderRadius: 12,
            padding: '16px 18px',
            position: 'relative',
            overflow: 'hidden'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Jami Savdo (GMV)
              </span>
              <div style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', padding: '4px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                {financialSummary.deliveredCount} ta yetkazilgan
              </div>
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#f8fafc', fontFamily: 'monospace' }}>
              {financialSummary.totalGMV.toLocaleString('ru-RU')} <span style={{ fontSize: 14, fontWeight: 600, color: '#94a3b8' }}>so'm</span>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              Buyurtma summasi: {financialSummary.totalFoodSum.toLocaleString('ru-RU')} so'm
            </div>
          </div>

          {/* Card 2: Platforma Daromadi (Komissiya) */}
          <div style={{
            background: 'linear-gradient(180deg, #1e293b 0%, #0f172a 100%)',
            border: '1px solid #059669',
            borderRadius: 12,
            padding: '16px 18px',
            position: 'relative',
            overflow: 'hidden'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#4ade80', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: 6 }}>
                <CircleDollarSign size={15} /> Xizmat Daromadi
              </span>
              <div style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#4ade80', padding: '4px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>
                Platforma ulushi
              </div>
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#4ade80', fontFamily: 'monospace' }}>
              +{financialSummary.totalPlatformCommission.toLocaleString('ru-RU')} <span style={{ fontSize: 14, fontWeight: 600, color: '#86efac' }}>so'm</span>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
              Do'kon va kuryerlardan olingan sof foyda
            </div>
          </div>

          {/* Card 3: Do'konlarga To'lanadigan */}
          <div style={{
            background: 'linear-gradient(180deg, #1e293b 0%, #0f172a 100%)',
            border: '1px solid #334155',
            borderRadius: 12,
            padding: '16px 18px',
            position: 'relative',
            overflow: 'hidden'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Store size={15} color="#f59e0b" /> Do'konlar Ulushi
              </span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#fbbf24', fontFamily: 'monospace' }}>
              {financialSummary.totalStorePayable.toLocaleString('ru-RU')} <span style={{ fontSize: 14, fontWeight: 600, color: '#94a3b8' }}>so'm</span>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              Komissiya ayirilgandan so'ng
            </div>
          </div>

          {/* Card 4: Kuryerlarga To'lanadigan */}
          <div style={{
            background: 'linear-gradient(180deg, #1e293b 0%, #0f172a 100%)',
            border: '1px solid #334155',
            borderRadius: 12,
            padding: '16px 18px',
            position: 'relative',
            overflow: 'hidden'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Truck size={15} color="#38bdf8" /> Kuryerlar Ulushi
              </span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace' }}>
              {financialSummary.totalCourierPayable.toLocaleString('ru-RU')} <span style={{ fontSize: 14, fontWeight: 600, color: '#94a3b8' }}>so'm</span>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              Jami yetkazish: {financialSummary.totalDeliverySum.toLocaleString('ru-RU')} so'm
            </div>
          </div>
        </div>
      </div>

      {/* Breakdown Tables Section */}
      <div style={{
        background: '#0f172a',
        border: '1px solid #1e293b',
        borderRadius: 16,
        padding: '20px',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.25)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          {/* Sub-tabs for Store vs Courier vs Order Breakdowns */}
          <div style={{ display: 'inline-flex', background: '#0b1322', padding: 4, borderRadius: 10, border: '1px solid #1e293b', gap: 6 }}>
            <button
              type="button"
              onClick={() => setActiveReportTab('stores')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 14px',
                fontSize: 13,
                fontWeight: 700,
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                background: activeReportTab === 'stores' ? '#0ea5e9' : 'transparent',
                color: activeReportTab === 'stores' ? '#ffffff' : '#94a3b8'
              }}
            >
              <Store size={15} /> Do'konlar hisoboti ({financialSummary.storeStats.filter(s => s.orderCount > 0).length})
            </button>
            <button
              type="button"
              onClick={() => setActiveReportTab('couriers')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 14px',
                fontSize: 13,
                fontWeight: 700,
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                background: activeReportTab === 'couriers' ? '#0ea5e9' : 'transparent',
                color: activeReportTab === 'couriers' ? '#ffffff' : '#94a3b8'
              }}
            >
              <Truck size={15} /> Kuryerlar hisoboti ({financialSummary.courierStats.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveReportTab('orders')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 14px',
                fontSize: 13,
                fontWeight: 700,
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                background: activeReportTab === 'orders' ? '#0ea5e9' : 'transparent',
                color: activeReportTab === 'orders' ? '#ffffff' : '#94a3b8'
              }}
            >
              <Package size={15} /> Buyurtmalar hisoboti ({financialSummary.ordersBreakdown.length})
            </button>
          </div>

          {/* Search box inside reports */}
          <div style={{ position: 'relative', width: 260 }}>
            <input
              type="text"
              placeholder="Qidirish (Nomi, login, ID...)"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="form-input"
              style={{
                paddingLeft: 12,
                paddingTop: 7,
                paddingBottom: 7,
                fontSize: 13,
                background: '#1e293b',
                borderColor: '#334155'
              }}
            />
          </div>
        </div>

        {/* 1. DO'KONLAR HISOBOTI JADVALI */}
        {activeReportTab === 'stores' && (
          <div style={{ overflowX: 'auto' }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>№</th>
                  <th>Do'kon Nomi</th>
                  <th>Login</th>
                  <th style={{ textAlign: 'center' }}>Buyurtmalar</th>
                  <th style={{ textAlign: 'right' }}>Buyurtma summasi</th>
                  <th style={{ textAlign: 'center' }}>Joriy Stavka</th>
                  <th style={{ textAlign: 'right' }}>Admin ulushi</th>
                  <th style={{ textAlign: 'right' }}>Do'kon ulushi</th>
                  <th style={{ textAlign: 'right' }}>Kuryer ulushi</th>
                </tr>
              </thead>
              <tbody>
                {filteredStoreStats.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>
                      Hech qanday ma'lumot topilmadi
                    </td>
                  </tr>
                ) : (
                  filteredStoreStats.map((st, idx) => (
                    <tr key={st.storeId || idx}>
                      <td style={{ color: '#94a3b8', width: 40 }}>{idx + 1}</td>
                      <td>
                        <div style={{ fontWeight: 700, color: '#f8fafc' }}>
                          {st.storeName}
                        </div>
                        {st.storeOwner && <div style={{ fontSize: 11, color: '#94a3b8' }}>{st.storeOwner}</div>}
                      </td>
                      <td>
                        <span style={{ fontFamily: 'monospace', color: '#38bdf8', fontSize: 13, background: 'rgba(56, 189, 248, 0.1)', padding: '2px 6px', borderRadius: 4 }}>
                          {st.storeLogin}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontSize: 12,
                          background: st.orderCount > 0 ? 'rgba(14, 165, 233, 0.15)' : '#1e293b',
                          color: st.orderCount > 0 ? '#38bdf8' : '#64748b'
                        }}>
                          {st.orderCount} ta
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: '#f8fafc', fontFamily: 'monospace' }}>
                        {st.totalFoodSum.toLocaleString('ru-RU')} so'm
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{
                          fontSize: 12,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: st.isStandardPercent ? 'rgba(34, 197, 94, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                          color: st.isStandardPercent ? '#4ade80' : '#fbbf24',
                          border: st.isStandardPercent ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)'
                        }}>
                          {st.currentCommissionRate}% {st.isStandardPercent ? '(STD)' : ''}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#22c55e', fontFamily: 'monospace' }}>
                        +{st.totalCommission.toLocaleString('ru-RU')} so'm
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#f59e0b', fontFamily: 'monospace' }}>
                        {st.netStoreEarnings.toLocaleString('ru-RU')} so'm
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace' }}>
                        {st.totalCourierDelivery.toLocaleString('ru-RU')} so'm
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredStoreStats.length > 0 && (
                <tfoot>
                  <tr style={{ background: '#1e293b', fontWeight: 800 }}>
                    <td colSpan={3} style={{ color: '#f8fafc' }}>JAMI XULOSA:</td>
                    <td style={{ textAlign: 'center', color: '#38bdf8' }}>
                      {filteredStoreStats.reduce((s, i) => s + i.orderCount, 0)} ta
                    </td>
                    <td style={{ textAlign: 'right', color: '#f8fafc', fontFamily: 'monospace' }}>
                      {filteredStoreStats.reduce((s, i) => s + i.totalFoodSum, 0).toLocaleString('ru-RU')} so'm
                    </td>
                    <td style={{ textAlign: 'center', color: '#94a3b8' }}>—</td>
                    <td style={{ textAlign: 'right', color: '#22c55e', fontFamily: 'monospace' }}>
                      +{filteredStoreStats.reduce((s, i) => s + i.totalCommission, 0).toLocaleString('ru-RU')} so'm
                    </td>
                    <td style={{ textAlign: 'right', color: '#f59e0b', fontFamily: 'monospace' }}>
                      {filteredStoreStats.reduce((s, i) => s + i.netStoreEarnings, 0).toLocaleString('ru-RU')} so'm
                    </td>
                    <td style={{ textAlign: 'right', color: '#38bdf8', fontFamily: 'monospace' }}>
                      {filteredStoreStats.reduce((s, i) => s + i.totalCourierDelivery, 0).toLocaleString('ru-RU')} so'm
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 2. KURYERLAR HISOBOTI JADVALI */}
        {activeReportTab === 'couriers' && (
          <div style={{ overflowX: 'auto' }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: 45, textAlign: 'center' }}>№</th>
                  <th>Ismi / Login</th>
                  <th style={{ textAlign: 'center' }}>
                    Jami yetkazilgan
                    <div style={{ fontSize: 10, fontWeight: 500, color: '#94a3b8' }}>(Tugallanmaganlar hisobga olinmaydi)</div>
                  </th>
                  <th style={{ textAlign: 'right' }}>
                    Jami summa
                    <div style={{ fontSize: 10, fontWeight: 500, color: '#94a3b8' }}>(Yetkazish narxi bilan)</div>
                  </th>
                  <th style={{ textAlign: 'right' }}>Kuryer ulushi</th>
                  <th style={{ textAlign: 'right' }}>Admin ulushi</th>
                </tr>
              </thead>
              <tbody>
                {filteredCourierStats.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>
                      Yetkazilgan buyurtmalar bo'yicha kuryerlar topilmadi
                    </td>
                  </tr>
                ) : (
                  filteredCourierStats.map((cr, idx) => (
                    <tr key={cr.courierId || idx}>
                      <td style={{ color: '#94a3b8', textAlign: 'center', width: 45 }}>{idx + 1}</td>
                      <td>
                        <div style={{ fontWeight: 700, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 5 }}>
                          {cr.isPro && <Star size={13} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />}
                          <span>{cr.courierName}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2, fontSize: 11 }}>
                          {cr.courierUsername && (
                            <span style={{ color: '#38bdf8', fontFamily: 'monospace' }}>
                              @{cr.courierUsername}
                            </span>
                          )}
                          {cr.courierPhone && (
                            <span style={{ color: '#94a3b8', fontFamily: 'monospace' }}>
                              {cr.courierPhone}
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{
                          fontWeight: 700,
                          padding: '3px 9px',
                          borderRadius: 6,
                          fontSize: 12,
                          background: 'rgba(56, 189, 248, 0.15)',
                          color: '#38bdf8',
                          border: '1px solid rgba(56, 189, 248, 0.25)'
                        }}>
                          {cr.orderCount} ta
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#f8fafc', fontFamily: 'monospace' }}>
                        {cr.totalOrderSum.toLocaleString('ru-RU')} so'm
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace' }}>
                        {cr.totalDeliveryEarned.toLocaleString('ru-RU')} so'm
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#22c55e', fontFamily: 'monospace' }}>
                        +{cr.totalAdminCommission.toLocaleString('ru-RU')} so'm
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredCourierStats.length > 0 && (
                <tfoot>
                  <tr style={{ background: '#1e293b', fontWeight: 800 }}>
                    <td colSpan={2} style={{ color: '#f8fafc' }}>
                      JAMI ({filteredCourierStats.length} ta kuryer):
                    </td>
                    <td style={{ textAlign: 'center', color: '#38bdf8' }}>
                      {filteredCourierStats.reduce((s, i) => s + i.orderCount, 0)} ta
                    </td>
                    <td style={{ textAlign: 'right', color: '#f8fafc', fontFamily: 'monospace' }}>
                      {filteredCourierStats.reduce((s, i) => s + i.totalOrderSum, 0).toLocaleString('ru-RU')} so'm
                    </td>
                    <td style={{ textAlign: 'right', color: '#38bdf8', fontFamily: 'monospace' }}>
                      {filteredCourierStats.reduce((s, i) => s + i.totalDeliveryEarned, 0).toLocaleString('ru-RU')} so'm
                    </td>
                    <td style={{ textAlign: 'right', color: '#22c55e', fontFamily: 'monospace' }}>
                      +{filteredCourierStats.reduce((s, i) => s + i.totalAdminCommission, 0).toLocaleString('ru-RU')} so'm
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* 3. BUYURTMALAR KESIMIDA TO'LIQ HISOBOT JADVALI */}
        {activeReportTab === 'orders' && (
          <div style={{ overflowX: 'auto' }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: 40, textAlign: 'center' }}>№</th>
                  <th>Buyurtma ID</th>
                  <th style={{ textAlign: 'right' }}>Jami summa</th>
                  <th style={{ textAlign: 'right' }}>Yetkazish narxi</th>
                  <th>Do'kon (login)</th>
                  <th style={{ textAlign: 'right' }}>Do'kon ulushi</th>
                  <th>Kuryer login</th>
                  <th style={{ textAlign: 'right' }}>Kuryer ulushi</th>
                  <th style={{ textAlign: 'right' }}>Admin ulushi</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrdersBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>
                      Yetkazilgan buyurtmalar mavjud emas
                    </td>
                  </tr>
                ) : (
                  filteredOrdersBreakdown.map((item, idx) => (
                    <tr key={item.order.id || idx}>
                      <td style={{ color: '#94a3b8', textAlign: 'center', width: 40 }}>{idx + 1}</td>
                      <td>
                        <div style={{ fontFamily: 'monospace', color: '#38bdf8', fontWeight: 700, fontSize: 13 }}>
                          #{item.formattedId}
                        </div>
                        <div style={{ color: '#64748b', fontSize: 11, whiteSpace: 'nowrap' }}>
                          {item.createdAtFormatted}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#f8fafc', fontFamily: 'monospace' }}>
                        {item.orderTotal.toLocaleString('ru-RU')} so'm
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: '#38bdf8', fontFamily: 'monospace' }}>
                        {item.deliveryFee.toLocaleString('ru-RU')} so'm
                      </td>
                      <td>
                        <div style={{ color: '#f8fafc', fontWeight: 600, fontSize: 13 }}>
                          {item.storeName}
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8', fontFamily: 'monospace', marginTop: 2 }}>
                          {item.storeLogin ? `@${item.storeLogin}` : '—'} <span style={{ color: '#4ade80', fontWeight: 600 }}>({item.storeCommissionRate}%)</span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: '#f8fafc', fontFamily: 'monospace' }}>
                        {item.storeNetSum.toLocaleString('ru-RU')} so'm
                      </td>
                      <td>
                        <div style={{ color: '#cbd5e1', fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 5 }}>
                          {item.courierIsPro && <Star size={12} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />}
                          <span>{item.courierName}</span>
                        </div>
                        <div style={{ fontSize: 11, color: '#38bdf8', fontFamily: 'monospace', marginTop: 2 }}>
                          {item.courierUsername ? `@${item.courierUsername}` : '—'} <span style={{ color: item.courierCommissionRate > 0 ? '#38bdf8' : '#94a3b8', fontWeight: 600 }}>({item.courierCommissionRate}%)</span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace' }}>
                        {item.courierNetSum.toLocaleString('ru-RU')} so'm
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, color: '#22c55e', fontFamily: 'monospace' }}>
                        +{item.totalPlatformProfit.toLocaleString('ru-RU')} so'm
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredOrdersBreakdown.length > 0 && (
                <tfoot>
                  <tr style={{ background: '#1e293b', fontWeight: 800 }}>
                    <td colSpan={2} style={{ color: '#f8fafc' }}>
                      JAMI ({filteredOrdersBreakdown.length} ta buyurtma):
                    </td>
                    <td style={{ textAlign: 'right', color: '#f8fafc', fontFamily: 'monospace' }}>
                      {filteredOrdersBreakdown.reduce((s, i) => s + i.orderTotal, 0).toLocaleString('ru-RU')} so'm
                    </td>
                    <td style={{ textAlign: 'right', color: '#38bdf8', fontFamily: 'monospace' }}>
                      {filteredOrdersBreakdown.reduce((s, i) => s + i.deliveryFee, 0).toLocaleString('ru-RU')} so'm
                    </td>
                    <td style={{ textAlign: 'center', color: '#64748b' }}>—</td>
                    <td style={{ textAlign: 'right', color: '#f8fafc', fontFamily: 'monospace' }}>
                      {filteredOrdersBreakdown.reduce((s, i) => s + i.storeNetSum, 0).toLocaleString('ru-RU')} so'm
                    </td>
                    <td style={{ textAlign: 'center', color: '#64748b' }}>—</td>
                    <td style={{ textAlign: 'right', color: '#38bdf8', fontFamily: 'monospace' }}>
                      {filteredOrdersBreakdown.reduce((s, i) => s + i.courierNetSum, 0).toLocaleString('ru-RU')} so'm
                    </td>
                    <td style={{ textAlign: 'right', color: '#22c55e', fontFamily: 'monospace' }}>
                      +{filteredOrdersBreakdown.reduce((s, i) => s + i.totalPlatformProfit, 0).toLocaleString('ru-RU')} so'm
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
