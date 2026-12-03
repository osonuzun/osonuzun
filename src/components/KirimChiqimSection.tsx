import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeftRight, Calendar, ChevronLeft, ChevronRight, CheckCircle2,
  Clock, Store as StoreIcon, Search, X, Check, RotateCcw,
  Package, Truck, Cpu, Percent, Wallet, Banknote, CreditCard,
  AlertCircle, RefreshCw, ChevronRight as ArrowRightIcon, Star, User
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Order, Store as StoreType, CourierUser, StoreSettlement, CourierSettlement } from '../types';
import {
  subscribeAllOrders,
  subscribeStoreSettlements,
  confirmStoreSettlement,
  reopenStoreSettlement,
  subscribeCourierSettlements,
  toSafeDate,
  resolveOrderCreatedAt,
} from '../firebase/firestore';
import { formatOrderId } from '../utils/orderUtils';

interface KirimChiqimSectionProps {
  stores: StoreType[];
  couriers: CourierUser[];
  defaultCommission: number;
  defaultDeliveryFee: number;
  defaultCourierCommission?: number;
  adminName?: string;
}

interface OrderComputed {
  order: Order;
  formattedId: string;
  storeName: string;
  courierId: string;
  courierName: string;
  courierUsername: string;
  foodSum: number;
  deliveryFee: number;
  systemFee: number;
  totalCollected: number;
  commissionRate: number;
  commissionAmount: number;
  toReturn: number;
  storeNet: number;
  courierCommissionRate: number;
  courierCommissionAmount: number;
  courierNet: number;
  paymentMethod: 'cash' | 'card';
  timeStr: string;
}

interface StoreDayStats {
  storeId: string;
  storeName: string;
  storeLogin: string;
  storeOwner?: string;
  storePhone?: string;
  storeCommissionRate: number;
  orderCount: number;
  activePendingCount: number;
  cashCount: number;
  cardCount: number;
  cashTotal: number;
  cardTotal: number;
  foodSum: number;
  deliverySum: number;
  systemFeeSum: number;
  totalCollected: number;
  commissionAmount: number;
  totalToReturn: number;
  storeNetSum: number;
  orders: OrderComputed[];
  settlement: StoreSettlement | null;
  settlementState: 'empty' | 'settled' | 'unsettled' | 'partial';
  remainingToReturn: number;
}

interface DailyStoreBucket {
  storeId: string;
  storeName: string;
  storeLogin: string;
  matchedStore?: StoreType;
  orders: OrderComputed[];
  activePendingCount: number;
}

interface CourierDayStats {
  courierId: string;
  courierName: string;
  courierUsername: string;
  courierPhone?: string;
  transportType?: string;
  isPro?: boolean;
  courierCommissionRate: number;
  orderCount: number;
  activePendingCount: number;
  cashCount: number;
  cardCount: number;
  cashTotal: number;
  cardTotal: number;
  totalOrderSum: number;
  deliverySum: number;
  adminCommissionAmount: number;
  courierEarnedSum: number;
  orders: OrderComputed[];
  settlement: CourierSettlement | null;
  settlementState: 'empty' | 'settled' | 'unsettled' | 'partial';
  remainingToPay: number;
}

interface DailyCourierBucket {
  courierId: string;
  courierName: string;
  courierUsername: string;
  matchedCourier?: CourierUser;
  orders: OrderComputed[];
  activePendingCount: number;
}

const UZ_MONTHS = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'
];

const UZ_WEEKDAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

const toDateKey = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const parseDateKeyLocal = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
};

const formatDisplayDate = (dateKey: string): string => {
  const d = parseDateKeyLocal(dateKey);
  if (isNaN(d.getTime())) return dateKey;
  return `${d.getDate()}-${UZ_MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
};

const formatSum = (n: number): string => Math.round(n).toLocaleString('ru-RU');

export const KirimChiqimSection: React.FC<KirimChiqimSectionProps> = ({
  stores,
  couriers,
  defaultCommission,
  defaultDeliveryFee,
  defaultCourierCommission = 0,
  adminName = 'Admin',
}) => {
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [entityMode, setEntityMode] = useState<'stores' | 'couriers'>('stores');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState<boolean>(true);
  const [storeSettlements, setStoreSettlements] = useState<StoreSettlement[]>([]);
  const [courierSettlements, setCourierSettlements] = useState<CourierSettlement[]>([]);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unsettled' | 'settled'>('all');
  const [includeInProgressOrders, setIncludeInProgressOrders] = useState<boolean>(false);

  // Selected store / courier for modal window
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [selectedCourierId, setSelectedCourierId] = useState<string | null>(null);
  const [modalCalendarMonth, setModalCalendarMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [settlementNote, setSettlementNote] = useState<string>('');
  const [submittingSettlement, setSubmittingSettlement] = useState<boolean>(false);

  useEffect(() => {
    setOrdersLoading(true);
    const unsubOrders = subscribeAllOrders((data) => {
      setAllOrders(data);
      setOrdersLoading(false);
    });
    const unsubStoreSettlements = subscribeStoreSettlements((data) => {
      setStoreSettlements(data);
    });
    const unsubCourierSettlements = subscribeCourierSettlements((data) => {
      setCourierSettlements(data);
    });
    return () => {
      unsubOrders();
      unsubStoreSettlements();
      unsubCourierSettlements();
    };
  }, []);

  useEffect(() => {
    const d = parseDateKeyLocal(selectedDateKey);
    if (!isNaN(d.getTime())) {
      setCalendarMonth(new Date(d.getFullYear(), d.getMonth(), 1));
      setModalCalendarMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    }
  }, [selectedDateKey]);

  const resolveOrderStore = (o: Order): { storeId: string; storeName: string; storeLogin: string; matchedStore?: StoreType } => {
    const orderStoreId = o.storeId || (o.items && o.items[0]?.storeId) || '';
    const matchedStore = stores.find(
      s =>
        (orderStoreId && s.id === orderStoreId) ||
        (orderStoreId && s.kodi && String(s.kodi) === String(orderStoreId)) ||
        (o.storeName && s.name && s.name.trim().toLowerCase() === o.storeName.trim().toLowerCase())
    );
    return {
      storeId: matchedStore?.id || orderStoreId || 'other_store',
      storeName: matchedStore?.name || o.storeName || "Noma'lum do'kon",
      storeLogin: matchedStore?.login || '—',
      matchedStore,
    };
  };

  const resolveOrderCourier = (o: Order): { courierId: string; courierName: string; courierUsername: string; matchedCourier?: CourierUser } => {
    const matchedCourier = couriers.find(
      c =>
        (o.courierId && c.id === o.courierId) ||
        (o.courierUsername && c.username && c.username.toLowerCase() === o.courierUsername.toLowerCase()) ||
        (o.courierName && (c.name === o.courierName || c.username === o.courierName))
    );
    const cId = matchedCourier?.id || o.courierId || o.courierUsername || 'unassigned_courier';
    const cName = matchedCourier?.name || o.courierName || o.courierUsername || 'Biriktirilmagan kuryer';
    const cUsername = matchedCourier?.username || o.courierUsername || '';
    return {
      courierId: cId,
      courierName: cName,
      courierUsername: cUsername,
      matchedCourier,
    };
  };

  const computeOrder = (
    o: Order,
    storeInfo: { storeName: string; matchedStore?: StoreType },
    courierInfo: { courierId: string; courierName: string; courierUsername: string }
  ): OrderComputed => {
    const dFee = o.deliveryFee !== undefined ? Number(o.deliveryFee) : defaultDeliveryFee;
    const sFee = Number(o.systemFee) || 0;
    const orderTotal = Number(o.totalPrice) || 0;

    let foodSum = 0;
    if (o.items && o.items.length > 0) {
      foodSum = o.items.reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0);
    } else {
      foodSum = Math.max(0, orderTotal - dFee - sFee);
    }

    const totalCollected = orderTotal > 0 ? orderTotal : (foodSum + dFee + sFee);

    const currentStoreRate =
      storeInfo.matchedStore && storeInfo.matchedStore.useStandardPercent === false && storeInfo.matchedStore.storeCommissionPercent !== undefined
        ? Number(storeInfo.matchedStore.storeCommissionPercent)
        : defaultCommission;

    const commissionRate =
      o.storeCommissionPercent !== undefined ? Number(o.storeCommissionPercent) : currentStoreRate;

    const commissionAmount =
      o.storeCommissionAmount !== undefined
        ? Number(o.storeCommissionAmount)
        : Math.round((foodSum * commissionRate) / 100);

    const storeNet = Math.max(0, foodSum - commissionAmount);
    const toReturn = commissionAmount + dFee + sFee;

    const courierCommissionRate =
      o.courierCommissionPercent !== undefined
        ? Number(o.courierCommissionPercent)
        : Math.max(0, Math.min(100, defaultCourierCommission || 0));

    const courierCommissionAmount =
      o.courierCommissionAmount !== undefined
        ? Number(o.courierCommissionAmount)
        : Math.round((dFee * courierCommissionRate) / 100);

    const courierNet =
      o.courierNetSum !== undefined
        ? Number(o.courierNetSum)
        : Math.max(0, dFee - courierCommissionAmount);

    const createdDate = resolveOrderCreatedAt(o, o.id) || toSafeDate(o.createdAt);
    const timeStr = createdDate
      ? createdDate.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })
      : '—';

    return {
      order: o,
      formattedId: formatOrderId(o),
      storeName: storeInfo.storeName,
      courierId: courierInfo.courierId,
      courierName: courierInfo.courierName,
      courierUsername: courierInfo.courierUsername,
      foodSum,
      deliveryFee: dFee,
      systemFee: sFee,
      totalCollected,
      commissionRate,
      commissionAmount,
      toReturn,
      storeNet,
      courierCommissionRate,
      courierCommissionAmount,
      courierNet,
      paymentMethod: o.paymentMethod === 'card' ? 'card' : 'cash',
      timeStr,
    };
  };

  // Settlement maps
  const storeSettlementMap = useMemo(() => {
    const map: Record<string, StoreSettlement> = {};
    storeSettlements.forEach((s) => {
      if (s.storeId && s.dateKey) {
        map[`${s.storeId}__${s.dateKey}`] = s;
      }
    });
    return map;
  }, [storeSettlements]);

  const courierSettlementMap = useMemo(() => {
    const map: Record<string, CourierSettlement> = {};
    courierSettlements.forEach((s) => {
      if (s.courierId && s.dateKey) {
        map[`${s.courierId}__${s.dateKey}`] = s;
      }
    });
    return map;
  }, [courierSettlements]);

  // Group all valid orders by dateKey -> storeId AND dateKey -> courierId
  const { dailyStoreBreakdownMap, dailyCourierBreakdownMap } = useMemo(() => {
    const byStoreDate: Record<string, Record<string, DailyStoreBucket>> = {};
    const byCourierDate: Record<string, Record<string, DailyCourierBucket>> = {};

    allOrders.forEach((o) => {
      if (o.status === 'cancelled' || o.status === 'purged' || o.status === 'awaiting_payment') {
        return;
      }
      const orderDate = resolveOrderCreatedAt(o, o.id) || toSafeDate(o.createdAt);
      if (!orderDate || isNaN(orderDate.getTime())) return;
      const dKey = toDateKey(orderDate);

      const storeInfo = resolveOrderStore(o);
      const courierInfo = resolveOrderCourier(o);
      const computed = computeOrder(o, storeInfo, courierInfo);
      const isDelivered = o.status === 'delivered';

      // Store bucket
      if (!byStoreDate[dKey]) byStoreDate[dKey] = {};
      if (!byStoreDate[dKey][storeInfo.storeId]) {
        byStoreDate[dKey][storeInfo.storeId] = {
          storeId: storeInfo.storeId,
          storeName: storeInfo.storeName,
          storeLogin: storeInfo.storeLogin,
          matchedStore: storeInfo.matchedStore,
          orders: [],
          activePendingCount: 0,
        };
      }
      if (!isDelivered) {
        byStoreDate[dKey][storeInfo.storeId].activePendingCount += 1;
        if (includeInProgressOrders) {
          byStoreDate[dKey][storeInfo.storeId].orders.push(computed);
        }
      } else {
        byStoreDate[dKey][storeInfo.storeId].orders.push(computed);
      }

      // Courier bucket (only attribute if courier assigned or delivered)
      const hasCourier = Boolean(o.courierId || o.courierUsername || o.courierName || courierInfo.matchedCourier);
      if (hasCourier) {
        if (!byCourierDate[dKey]) byCourierDate[dKey] = {};
        if (!byCourierDate[dKey][courierInfo.courierId]) {
          byCourierDate[dKey][courierInfo.courierId] = {
            courierId: courierInfo.courierId,
            courierName: courierInfo.courierName,
            courierUsername: courierInfo.courierUsername,
            matchedCourier: courierInfo.matchedCourier,
            orders: [],
            activePendingCount: 0,
          };
        }
        if (!isDelivered) {
          byCourierDate[dKey][courierInfo.courierId].activePendingCount += 1;
          if (includeInProgressOrders) {
            byCourierDate[dKey][courierInfo.courierId].orders.push(computed);
          }
        } else {
          byCourierDate[dKey][courierInfo.courierId].orders.push(computed);
        }
      }
    });

    return { dailyStoreBreakdownMap: byStoreDate, dailyCourierBreakdownMap: byCourierDate };
  }, [allOrders, stores, couriers, defaultCommission, defaultDeliveryFee, defaultCourierCommission, includeInProgressOrders]);

  // Build StoreDayStats list for selected date
  const selectedDayStoreStats = useMemo((): StoreDayStats[] => {
    const dateBuckets = dailyStoreBreakdownMap[selectedDateKey] || {};
    const resultMap: Record<string, StoreDayStats> = {};

    stores.forEach((s) => {
      const sId = s.id || s.login || s.name;
      const rate =
        s.useStandardPercent === false && s.storeCommissionPercent !== undefined
          ? Number(s.storeCommissionPercent)
          : defaultCommission;

      resultMap[sId] = {
        storeId: sId,
        storeName: s.name,
        storeLogin: s.login || '—',
        storeOwner: s.owner,
        storePhone: s.phone,
        storeCommissionRate: rate,
        orderCount: 0,
        activePendingCount: 0,
        cashCount: 0,
        cardCount: 0,
        cashTotal: 0,
        cardTotal: 0,
        foodSum: 0,
        deliverySum: 0,
        systemFeeSum: 0,
        totalCollected: 0,
        commissionAmount: 0,
        totalToReturn: 0,
        storeNetSum: 0,
        orders: [],
        settlement: storeSettlementMap[`${sId}__${selectedDateKey}`] || null,
        settlementState: 'empty',
        remainingToReturn: 0,
      };
    });

    (Object.values(dateBuckets) as DailyStoreBucket[]).forEach((bucket) => {
      const sId = bucket.storeId;
      if (!resultMap[sId]) {
        const rate =
          bucket.matchedStore && bucket.matchedStore.useStandardPercent === false && bucket.matchedStore.storeCommissionPercent !== undefined
            ? Number(bucket.matchedStore.storeCommissionPercent)
            : defaultCommission;

        resultMap[sId] = {
          storeId: sId,
          storeName: bucket.storeName,
          storeLogin: bucket.storeLogin,
          storeOwner: bucket.matchedStore?.owner,
          storePhone: bucket.matchedStore?.phone,
          storeCommissionRate: rate,
          orderCount: 0,
          activePendingCount: 0,
          cashCount: 0,
          cardCount: 0,
          cashTotal: 0,
          cardTotal: 0,
          foodSum: 0,
          deliverySum: 0,
          systemFeeSum: 0,
          totalCollected: 0,
          commissionAmount: 0,
          totalToReturn: 0,
          storeNetSum: 0,
          orders: [],
          settlement: storeSettlementMap[`${sId}__${selectedDateKey}`] || null,
          settlementState: 'empty',
          remainingToReturn: 0,
        };
      }

      const target = resultMap[sId];
      target.activePendingCount = bucket.activePendingCount;
      target.orders = bucket.orders.sort((a, b) => {
        const tA = resolveOrderCreatedAt(a.order, a.order.id)?.getTime() || 0;
        const tB = resolveOrderCreatedAt(b.order, b.order.id)?.getTime() || 0;
        return tB - tA;
      });
      target.orderCount = bucket.orders.length;

      bucket.orders.forEach((item) => {
        target.foodSum += item.foodSum;
        target.deliverySum += item.deliveryFee;
        target.systemFeeSum += item.systemFee;
        target.totalCollected += item.totalCollected;
        target.commissionAmount += item.commissionAmount;
        target.totalToReturn += item.toReturn;
        target.storeNetSum += item.storeNet;
        if (item.paymentMethod === 'card') {
          target.cardCount += 1;
          target.cardTotal += item.totalCollected;
        } else {
          target.cashCount += 1;
          target.cashTotal += item.totalCollected;
        }
      });
    });

    Object.values(resultMap).forEach((st) => {
      if (st.orderCount === 0) {
        st.settlementState = st.settlement?.status === 'settled' ? 'settled' : 'empty';
        st.remainingToReturn = 0;
      } else if (st.settlement && st.settlement.status === 'settled') {
        const alreadyReceived = Number(st.settlement.receivedAmount) || 0;
        const diff = st.totalToReturn - alreadyReceived;
        if (diff <= 0) {
          st.settlementState = 'settled';
          st.remainingToReturn = 0;
        } else {
          st.settlementState = 'partial';
          st.remainingToReturn = diff;
        }
      } else {
        st.settlementState = 'unsettled';
        st.remainingToReturn = st.totalToReturn;
      }
    });

    return Object.values(resultMap).sort((a, b) => {
      const priority = (s: StoreDayStats) => {
        if (s.settlementState === 'unsettled' || s.settlementState === 'partial') return 0;
        if (s.settlementState === 'settled' && s.orderCount > 0) return 1;
        if (s.activePendingCount > 0) return 2;
        return 3;
      };
      const pDiff = priority(a) - priority(b);
      if (pDiff !== 0) return pDiff;
      return b.totalToReturn - a.totalToReturn;
    });
  }, [selectedDateKey, dailyStoreBreakdownMap, stores, storeSettlementMap, defaultCommission]);

  // Build CourierDayStats list for selected date
  const selectedDayCourierStats = useMemo((): CourierDayStats[] => {
    const dateBuckets = dailyCourierBreakdownMap[selectedDateKey] || {};
    const resultMap: Record<string, CourierDayStats> = {};

    couriers.forEach((c) => {
      const cId = c.id || c.username;
      resultMap[cId] = {
        courierId: cId,
        courierName: c.name || c.username,
        courierUsername: c.username,
        courierPhone: c.phone,
        transportType: c.transportType,
        isPro: Boolean(c.isPro),
        courierCommissionRate: Math.max(0, Math.min(100, defaultCourierCommission || 0)),
        orderCount: 0,
        activePendingCount: 0,
        cashCount: 0,
        cardCount: 0,
        cashTotal: 0,
        cardTotal: 0,
        totalOrderSum: 0,
        deliverySum: 0,
        adminCommissionAmount: 0,
        courierEarnedSum: 0,
        orders: [],
        settlement: courierSettlementMap[`${cId}__${selectedDateKey}`] || null,
        settlementState: 'empty',
        remainingToPay: 0,
      };
    });

    (Object.values(dateBuckets) as DailyCourierBucket[]).forEach((bucket) => {
      const cId = bucket.courierId;
      if (!resultMap[cId]) {
        resultMap[cId] = {
          courierId: cId,
          courierName: bucket.courierName,
          courierUsername: bucket.courierUsername || '—',
          courierPhone: bucket.matchedCourier?.phone,
          transportType: bucket.matchedCourier?.transportType,
          isPro: Boolean(bucket.matchedCourier?.isPro),
          courierCommissionRate: Math.max(0, Math.min(100, defaultCourierCommission || 0)),
          orderCount: 0,
          activePendingCount: 0,
          cashCount: 0,
          cardCount: 0,
          cashTotal: 0,
          cardTotal: 0,
          totalOrderSum: 0,
          deliverySum: 0,
          adminCommissionAmount: 0,
          courierEarnedSum: 0,
          orders: [],
          settlement: courierSettlementMap[`${cId}__${selectedDateKey}`] || null,
          settlementState: 'empty',
          remainingToPay: 0,
        };
      }

      const target = resultMap[cId];
      target.activePendingCount = bucket.activePendingCount;
      target.orders = bucket.orders.sort((a, b) => {
        const tA = resolveOrderCreatedAt(a.order, a.order.id)?.getTime() || 0;
        const tB = resolveOrderCreatedAt(b.order, b.order.id)?.getTime() || 0;
        return tB - tA;
      });
      target.orderCount = bucket.orders.length;

      bucket.orders.forEach((item) => {
        target.totalOrderSum += item.totalCollected;
        target.deliverySum += item.deliveryFee;
        target.adminCommissionAmount += item.courierCommissionAmount;
        target.courierEarnedSum += item.courierNet;
        if (item.paymentMethod === 'card') {
          target.cardCount += 1;
          target.cardTotal += item.totalCollected;
        } else {
          target.cashCount += 1;
          target.cashTotal += item.totalCollected;
        }
      });
    });

    Object.values(resultMap).forEach((cr) => {
      if (cr.orderCount === 0) {
        cr.settlementState = cr.settlement?.status === 'settled' ? 'settled' : 'empty';
        cr.remainingToPay = 0;
      } else if (cr.settlement && cr.settlement.status === 'settled') {
        const alreadyPaid = Number(cr.settlement.paidAmount) || 0;
        const diff = cr.courierEarnedSum - alreadyPaid;
        if (diff <= 0) {
          cr.settlementState = 'settled';
          cr.remainingToPay = 0;
        } else {
          cr.settlementState = 'partial';
          cr.remainingToPay = diff;
        }
      } else {
        cr.settlementState = 'unsettled';
        cr.remainingToPay = cr.courierEarnedSum;
      }
    });

    return Object.values(resultMap).sort((a, b) => {
      const priority = (c: CourierDayStats) => {
        if (c.settlementState === 'unsettled' || c.settlementState === 'partial') return 0;
        if (c.settlementState === 'settled' && c.orderCount > 0) return 1;
        if (c.activePendingCount > 0) return 2;
        return 3;
      };
      const pDiff = priority(a) - priority(b);
      if (pDiff !== 0) return pDiff;
      return b.courierEarnedSum - a.courierEarnedSum;
    });
  }, [selectedDateKey, dailyCourierBreakdownMap, couriers, courierSettlementMap, defaultCourierCommission]);

  // Day-level calendar status for main calendar (switches based on entityMode!)
  const dayCalendarSummaryMap = useMemo(() => {
    const summary: Record<string, {
      orderCount: number;
      status: 'empty' | 'settled' | 'unsettled';
    }> = {};

    if (entityMode === 'stores') {
      Object.entries(dailyStoreBreakdownMap).forEach(([dKey, storeBuckets]) => {
        const bucketList = (Object.values(storeBuckets) as DailyStoreBucket[]).filter(b => b.orders.length > 0);
        if (bucketList.length === 0) return;

        let orderCount = 0;
        let unsettledCount = 0;

        bucketList.forEach((b) => {
          orderCount += b.orders.length;
          const expectedReturn = b.orders.reduce((s, it) => s + it.toReturn, 0);
          const stDoc = storeSettlementMap[`${b.storeId}__${dKey}`];
          if (!(stDoc && stDoc.status === 'settled' && (Number(stDoc.receivedAmount) || 0) >= expectedReturn)) {
            unsettledCount += 1;
          }
        });

        summary[dKey] = {
          orderCount,
          status: unsettledCount === 0 ? 'settled' : 'unsettled',
        };
      });
    } else {
      Object.entries(dailyCourierBreakdownMap).forEach(([dKey, courierBuckets]) => {
        const bucketList = (Object.values(courierBuckets) as DailyCourierBucket[]).filter(b => b.orders.length > 0);
        if (bucketList.length === 0) return;

        let orderCount = 0;
        let unsettledCount = 0;

        bucketList.forEach((b) => {
          orderCount += b.orders.length;
          const expectedEarn = b.orders.reduce((s, it) => s + it.courierNet, 0);
          const crDoc = courierSettlementMap[`${b.courierId}__${dKey}`];
          if (!(crDoc && crDoc.status === 'settled' && (Number(crDoc.paidAmount) || 0) >= expectedEarn)) {
            unsettledCount += 1;
          }
        });

        summary[dKey] = {
          orderCount,
          status: unsettledCount === 0 ? 'settled' : 'unsettled',
        };
      });
    }

    return summary;
  }, [entityMode, dailyStoreBreakdownMap, dailyCourierBreakdownMap, storeSettlementMap, courierSettlementMap]);

  // Mini calendar maps inside modals
  const selectedStoreCalendarMap = useMemo(() => {
    if (!selectedStoreId) return {};
    const map: Record<string, { orderCount: number; amount: number; status: 'empty' | 'settled' | 'unsettled' }> = {};
    Object.entries(dailyStoreBreakdownMap).forEach(([dKey, storeBuckets]) => {
      const bucket = storeBuckets[selectedStoreId];
      if (!bucket || bucket.orders.length === 0) return;
      const totalToReturn = bucket.orders.reduce((s, it) => s + it.toReturn, 0);
      const stDoc = storeSettlementMap[`${selectedStoreId}__${dKey}`];
      const isSettled = Boolean(stDoc && stDoc.status === 'settled' && (Number(stDoc.receivedAmount) || 0) >= totalToReturn);
      map[dKey] = { orderCount: bucket.orders.length, amount: totalToReturn, status: isSettled ? 'settled' : 'unsettled' };
    });
    return map;
  }, [selectedStoreId, dailyStoreBreakdownMap, storeSettlementMap]);

  const selectedCourierCalendarMap = useMemo(() => {
    if (!selectedCourierId) return {};
    const map: Record<string, { orderCount: number; amount: number; status: 'empty' | 'settled' | 'unsettled' }> = {};
    Object.entries(dailyCourierBreakdownMap).forEach(([dKey, courierBuckets]) => {
      const bucket = courierBuckets[selectedCourierId];
      if (!bucket || bucket.orders.length === 0) return;
      const totalEarned = bucket.orders.reduce((s, it) => s + it.courierNet, 0);
      const crDoc = courierSettlementMap[`${selectedCourierId}__${dKey}`];
      const isSettled = Boolean(crDoc && crDoc.status === 'settled' && (Number(crDoc.paidAmount) || 0) >= totalEarned);
      map[dKey] = { orderCount: bucket.orders.length, amount: totalEarned, status: isSettled ? 'settled' : 'unsettled' };
    });
    return map;
  }, [selectedCourierId, dailyCourierBreakdownMap, courierSettlementMap]);

  // Day totals for Store mode
  const storeDayTotals = useMemo(() => {
    let totalOrders = 0;
    let totalCollected = 0;
    let totalDelivery = 0;
    let totalSystem = 0;
    let totalToReturn = 0;
    let totalAlreadyReceived = 0;
    let unsettledStoresCount = 0;
    let settledStoresCount = 0;

    selectedDayStoreStats.forEach((s) => {
      totalOrders += s.orderCount;
      totalCollected += s.totalCollected;
      totalDelivery += s.deliverySum;
      totalSystem += s.systemFeeSum;
      totalToReturn += s.totalToReturn;
      if (s.settlementState === 'settled' && s.orderCount > 0) {
        settledStoresCount += 1;
        totalAlreadyReceived += s.settlement?.receivedAmount ?? s.totalToReturn;
      } else if (s.settlementState === 'partial') {
        unsettledStoresCount += 1;
        totalAlreadyReceived += s.settlement?.receivedAmount ?? 0;
      } else if (s.settlementState === 'unsettled') {
        unsettledStoresCount += 1;
      }
    });

    return {
      totalOrders,
      totalCollected,
      totalDelivery,
      totalSystem,
      totalToReturn,
      totalAlreadyReceived,
      remainingToCollect: Math.max(0, totalToReturn - totalAlreadyReceived),
      unsettledStoresCount,
      settledStoresCount,
    };
  }, [selectedDayStoreStats]);

  // Day totals for Courier mode
  const courierDayTotals = useMemo(() => {
    let totalOrders = 0;
    let totalOrderSum = 0;
    let totalDelivery = 0;
    let totalAdminCommission = 0;
    let totalCourierEarned = 0;
    let totalAlreadyPaid = 0;
    let unsettledCouriersCount = 0;
    let settledCouriersCount = 0;

    selectedDayCourierStats.forEach((c) => {
      totalOrders += c.orderCount;
      totalOrderSum += c.totalOrderSum;
      totalDelivery += c.deliverySum;
      totalAdminCommission += c.adminCommissionAmount;
      totalCourierEarned += c.courierEarnedSum;
      if (c.settlementState === 'settled' && c.orderCount > 0) {
        settledCouriersCount += 1;
        totalAlreadyPaid += c.settlement?.paidAmount ?? c.courierEarnedSum;
      } else if (c.settlementState === 'partial') {
        unsettledCouriersCount += 1;
        totalAlreadyPaid += c.settlement?.paidAmount ?? 0;
      } else if (c.settlementState === 'unsettled') {
        unsettledCouriersCount += 1;
      }
    });

    return {
      totalOrders,
      totalOrderSum,
      totalDelivery,
      totalAdminCommission,
      totalCourierEarned,
      totalAlreadyPaid,
      remainingToPay: Math.max(0, totalCourierEarned - totalAlreadyPaid),
      unsettledCouriersCount,
      settledCouriersCount,
    };
  }, [selectedDayCourierStats]);

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return selectedDayStoreStats.filter((s) => {
      if (statusFilter === 'unsettled' && s.settlementState !== 'unsettled' && s.settlementState !== 'partial') return false;
      if (statusFilter === 'settled' && s.settlementState !== 'settled') return false;
      if (!q) return true;
      return (
        s.storeName.toLowerCase().includes(q) ||
        s.storeLogin.toLowerCase().includes(q) ||
        (s.storeOwner && s.storeOwner.toLowerCase().includes(q))
      );
    });
  }, [selectedDayStoreStats, statusFilter, searchQuery]);

  const filteredCouriers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return selectedDayCourierStats.filter((c) => {
      if (statusFilter === 'unsettled' && c.settlementState !== 'unsettled' && c.settlementState !== 'partial') return false;
      if (statusFilter === 'settled' && c.settlementState !== 'settled') return false;
      if (!q) return true;
      return (
        c.courierName.toLowerCase().includes(q) ||
        c.courierUsername.toLowerCase().includes(q) ||
        (c.courierPhone && c.courierPhone.toLowerCase().includes(q))
      );
    });
  }, [selectedDayCourierStats, statusFilter, searchQuery]);

  const activeModalStoreStats = useMemo(() => {
    if (!selectedStoreId) return null;
    return selectedDayStoreStats.find((s) => s.storeId === selectedStoreId) || null;
  }, [selectedStoreId, selectedDayStoreStats]);

  const activeModalCourierStats = useMemo(() => {
    if (!selectedCourierId) return null;
    return selectedDayCourierStats.find((c) => c.courierId === selectedCourierId) || null;
  }, [selectedCourierId, selectedDayCourierStats]);

  const buildMonthCells = (monthDate: Date) => {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: Array<{ dateKey: string; day: number } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({ dateKey: toDateKey(new Date(year, month, day)), day });
    }
    return cells;
  };

  const mainCalendarCells = useMemo(() => buildMonthCells(calendarMonth), [calendarMonth]);
  const modalCalendarCells = useMemo(() => buildMonthCells(modalCalendarMonth), [modalCalendarMonth]);

  const shiftSelectedDay = (deltaDays: number) => {
    const d = parseDateKeyLocal(selectedDateKey);
    d.setDate(d.getDate() + deltaDays);
    setSelectedDateKey(toDateKey(d));
  };

  // Store Settlement Actions
  const handleConfirmPulOlindi = async (storeStats: StoreDayStats) => {
    if (storeStats.orderCount === 0) {
      toast.error("Ushbu kunda tasdiqlash uchun yetkazilgan buyurtmalar yo'q");
      return;
    }
    setSubmittingSettlement(true);
    try {
      await confirmStoreSettlement({
        storeId: storeStats.storeId,
        storeName: storeStats.storeName,
        storeLogin: storeStats.storeLogin,
        dateKey: selectedDateKey,
        status: 'settled',
        orderCount: storeStats.orderCount,
        foodSum: storeStats.foodSum,
        deliverySum: storeStats.deliverySum,
        systemFeeSum: storeStats.systemFeeSum,
        totalCollected: storeStats.totalCollected,
        commissionPercent: storeStats.storeCommissionRate,
        commissionAmount: storeStats.commissionAmount,
        totalToReturn: storeStats.totalToReturn,
        receivedAmount: storeStats.totalToReturn,
        cashTotal: storeStats.cashTotal,
        cardTotal: storeStats.cardTotal,
        note: settlementNote.trim() || undefined,
        settledBy: adminName,
      });
      toast.success(
        `${storeStats.storeName} (${formatDisplayDate(selectedDateKey)}) — ${formatSum(storeStats.totalToReturn)} so'm pul olindi deb tasdiqlandi! ✅`
      );
      setSettlementNote('');
    } catch (err) {
      console.error('Error confirming store settlement:', err);
      toast.error("Tasdiqlashda xatolik yuz berdi");
    } finally {
      setSubmittingSettlement(false);
    }
  };

  const handleReopenStore = async (storeStats: StoreDayStats) => {
    setSubmittingSettlement(true);
    try {
      await reopenStoreSettlement(storeStats.storeId, selectedDateKey);
      toast.success(`${storeStats.storeName} — hisob-kitob qayta ochildi`);
    } catch (err) {
      console.error('Error reopening store settlement:', err);
      toast.error("Qayta ochishda xatolik yuz berdi");
    } finally {
      setSubmittingSettlement(false);
    }
  };

  return (
    <div>
      {/* div:nth-of-type(1) -> Header + Entity Switcher + Date Quick Controls */}
      <div className="admin-header" style={{ marginBottom: 18, paddingBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <h1 className="admin-header-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ArrowLeftRight size={26} color="#0ea5e9" /> Kirim / Chiqim
            </h1>
            <p className="admin-header-subtitle">
              Kun yakunida do'konlar va kuryerlar bo'yicha pul kirim-chiqimini hisoblash hamda tasdiqlash
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {/* Mode Switcher: Do'konlar / Kuryerlar */}
            <div style={{
              display: 'inline-flex',
              background: '#0f172a',
              padding: 4,
              borderRadius: 11,
              border: '1px solid #334155',
              gap: 4,
            }}>
              <button
                type="button"
                onClick={() => {
                  setEntityMode('stores');
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 14px',
                  borderRadius: 8,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 700,
                  background: entityMode === 'stores' ? '#0ea5e9' : 'transparent',
                  color: entityMode === 'stores' ? '#ffffff' : '#94a3b8',
                }}
              >
                <StoreIcon size={15} /> Do'konlar ({stores.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntityMode('couriers');
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 14px',
                  borderRadius: 8,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 700,
                  background: entityMode === 'couriers' ? '#0ea5e9' : 'transparent',
                  color: entityMode === 'couriers' ? '#ffffff' : '#94a3b8',
                }}
              >
                <Truck size={15} /> Kuryerlar ({couriers.length})
              </button>
            </div>

            {/* Date Quick Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                onClick={() => shiftSelectedDay(-1)}
                className="btn btn-outline"
                style={{ padding: '7px 10px', borderRadius: 10 }}
                title="Oldingi kun"
              >
                <ChevronLeft size={16} />
              </button>

              <input
                type="date"
                value={selectedDateKey}
                onChange={(e) => { if (e.target.value) setSelectedDateKey(e.target.value); }}
                className="form-input"
                style={{
                  width: 'auto',
                  padding: '6px 10px',
                  borderRadius: 10,
                  background: '#0f172a',
                  border: '1px solid #334155',
                  color: '#f8fafc',
                  fontWeight: 700,
                  fontSize: 13,
                }}
              />

              <button
                type="button"
                onClick={() => shiftSelectedDay(1)}
                className="btn btn-outline"
                style={{ padding: '7px 10px', borderRadius: 10 }}
                title="Keyingi kun"
              >
                <ChevronRight size={16} />
              </button>

              {selectedDateKey !== todayKey && (
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(todayKey)}
                  className="btn btn-primary"
                  style={{ padding: '7px 12px', borderRadius: 10, fontSize: 12, fontWeight: 700 }}
                >
                  Bugun
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* div:nth-of-type(2) -> Top KPI Summary Cards */}
      {entityMode === 'stores' ? (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 12,
          marginBottom: 18,
        }}>
          <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '13px 16px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 4 }}>
              Tanlangan Kun ({selectedDateKey === todayKey ? 'Bugun' : formatDisplayDate(selectedDateKey)})
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc', fontFamily: 'monospace' }}>
              {storeDayTotals.totalOrders} ta buyurtma
            </div>
            <div style={{ fontSize: 12, color: '#38bdf8', marginTop: 3, fontWeight: 600 }}>
              Jami tushum: {formatSum(storeDayTotals.totalCollected)} so'm
            </div>
          </div>

          <div style={{ background: '#0f172a', border: '1px solid #0ea5e9', borderRadius: 12, padding: '13px 16px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={14} /> Olinishi Kerak
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace' }}>
              {formatSum(storeDayTotals.remainingToCollect)} <span style={{ fontSize: 12, fontWeight: 600 }}>so'm</span>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
              Pul olinmagan do'konlar: <strong style={{ color: '#38bdf8' }}>{storeDayTotals.unsettledStoresCount} ta</strong>
            </div>
          </div>

          <div style={{ background: '#0f172a', border: '1px solid #22c55e', borderRadius: 12, padding: '13px 16px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#4ade80', textTransform: 'uppercase', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={14} /> Pul Olindi
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#4ade80', fontFamily: 'monospace' }}>
              {formatSum(storeDayTotals.totalAlreadyReceived)} <span style={{ fontSize: 12, fontWeight: 600 }}>so'm</span>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
              Tasdiqlangan do'konlar: <strong style={{ color: '#4ade80' }}>{storeDayTotals.settledStoresCount} ta</strong>
            </div>
          </div>

          <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '13px 16px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 4 }}>
              Yetkazish va Tizim Summasi
            </div>
            <div style={{ fontSize: 17, fontWeight: 800, color: '#f8fafc', fontFamily: 'monospace' }}>
              Yetkazish: {formatSum(storeDayTotals.totalDelivery)} so'm
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
              Tizim summasi: <strong style={{ color: '#cbd5e1' }}>{formatSum(storeDayTotals.totalSystem)} so'm</strong>
            </div>
          </div>
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 12,
          marginBottom: 18,
        }}>
          <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '13px 16px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 4 }}>
              Kuryerlar ({selectedDateKey === todayKey ? 'Bugun' : formatDisplayDate(selectedDateKey)})
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc', fontFamily: 'monospace' }}>
              {courierDayTotals.totalOrders} ta yetkazilgan
            </div>
            <div style={{ fontSize: 12, color: '#38bdf8', marginTop: 3, fontWeight: 600 }}>
              Buyurtmalar oboroti: {formatSum(courierDayTotals.totalOrderSum)} so'm
            </div>
          </div>

          <div style={{ background: '#0f172a', border: '1px solid #0ea5e9', borderRadius: 12, padding: '13px 16px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={14} /> Kutilmoqda (Tasdiqlanmagan)
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace' }}>
              {formatSum(courierDayTotals.remainingToPay)} <span style={{ fontSize: 12, fontWeight: 600 }}>so'm</span>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
              Tasdiqlashi kutilayotgan kuryerlar: <strong style={{ color: '#38bdf8' }}>{courierDayTotals.unsettledCouriersCount} ta</strong>
            </div>
          </div>

          <div style={{ background: '#0f172a', border: '1px solid #22c55e', borderRadius: 12, padding: '13px 16px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#4ade80', textTransform: 'uppercase', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={14} /> Pul Olingan (Tasdiqlangan)
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#4ade80', fontFamily: 'monospace' }}>
              {formatSum(courierDayTotals.totalAlreadyPaid)} <span style={{ fontSize: 12, fontWeight: 600 }}>so'm</span>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
              Tasdiqlagan kuryerlar: <strong style={{ color: '#4ade80' }}>{courierDayTotals.settledCouriersCount} ta</strong>
            </div>
          </div>

          <div style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 12, padding: '13px 16px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 4 }}>
              Jami Yetkazish va Admin Ulushi
            </div>
            <div style={{ fontSize: 17, fontWeight: 800, color: '#f8fafc', fontFamily: 'monospace' }}>
              Ishlagan: {formatSum(courierDayTotals.totalCourierEarned)} so'm
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
              Admin komissiyasi: <strong style={{ color: '#4ade80' }}>{formatSum(courierDayTotals.totalAdminCommission)} so'm</strong>
            </div>
          </div>
        </div>
      )}

      {/* div:nth-of-type(3) -> Main Split: Calendar (div:nth-of-type(1)) + Compact List Panel (div:nth-of-type(2)) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(285px, 330px) 1fr', gap: 18, alignItems: 'start' }}>
        {/* div:nth-of-type(1) -> LEFT: Monthly Calendar */}
        <div style={{
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: 16,
          padding: 16,
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.25)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14, color: '#f8fafc' }}>
              <Calendar size={17} color="#0ea5e9" />
              <span>{UZ_MONTHS[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}</span>
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              <button
                type="button"
                onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}
                style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', borderRadius: 7, padding: '4px 7px', cursor: 'pointer' }}
                title="Oldingi oy"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}
                style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', borderRadius: 7, padding: '4px 7px', cursor: 'pointer' }}
                title="Keyingi oy"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            padding: '7px 9px',
            background: '#0b1322',
            borderRadius: 9,
            border: '1px solid #1e293b',
            marginBottom: 10,
            fontSize: 11,
            fontWeight: 700,
          }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#38bdf8' }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: '#0ea5e9', display: 'inline-block' }} />
              Ko'k — {entityMode === 'stores' ? 'Pul olinmagan' : 'Kutilmoqda'}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#4ade80' }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: '#22c55e', display: 'inline-block' }} />
              Yashil — Pul olingan
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5, marginBottom: 5 }}>
            {UZ_WEEKDAYS.map((wd) => (
              <div key={wd} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#64748b', padding: '2px 0' }}>
                {wd}
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5 }}>
            {mainCalendarCells.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} />;
              const info = dayCalendarSummaryMap[cell.dateKey];
              const isSelected = cell.dateKey === selectedDateKey;
              const isToday = cell.dateKey === todayKey;

              let bg = '#1e293b';
              let border = '1px solid #334155';
              let color = '#94a3b8';

              if (info?.status === 'settled') {
                bg = 'rgba(34, 197, 94, 0.22)';
                border = '1px solid #22c55e';
                color = '#4ade80';
              } else if (info?.status === 'unsettled') {
                bg = 'rgba(14, 165, 233, 0.22)';
                border = '1px solid #0ea5e9';
                color = '#38bdf8';
              }

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  style={{
                    height: 40,
                    borderRadius: 8,
                    background: bg,
                    border: isSelected ? '2px solid #f8fafc' : border,
                    color,
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    boxShadow: isSelected ? '0 0 0 2px rgba(14, 165, 233, 0.5)' : 'none',
                    fontWeight: 800,
                    fontSize: 12,
                    padding: 0,
                  }}
                >
                  <span>{cell.day}</span>
                  {info && (
                    <span style={{ fontSize: 9, fontWeight: 700, opacity: 0.9, lineHeight: 1 }}>
                      {info.orderCount}
                    </span>
                  )}
                  {isToday && (
                    <span style={{
                      position: 'absolute',
                      top: 2,
                      right: 2,
                      width: 5,
                      height: 5,
                      borderRadius: '50%',
                      background: '#f59e0b',
                    }} />
                  )}
                </button>
              );
            })}
          </div>

          <div style={{
            marginTop: 12,
            paddingTop: 10,
            borderTop: '1px solid #1e293b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>
              Jarayondagi buyurtmalar:
            </span>
            <button
              type="button"
              onClick={() => setIncludeInProgressOrders((prev) => !prev)}
              style={{
                padding: '4px 9px',
                borderRadius: 7,
                border: `1px solid ${includeInProgressOrders ? '#0ea5e9' : '#334155'}`,
                background: includeInProgressOrders ? 'rgba(14, 165, 233, 0.2)' : '#1e293b',
                color: includeInProgressOrders ? '#38bdf8' : '#94a3b8',
                fontSize: 10,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {includeInProgressOrders ? 'YOQILGAN' : 'FAQAT YETKAZILGAN'}
            </button>
          </div>
        </div>

        {/* div:nth-of-type(2) -> RIGHT: Compact Stores / Couriers List Panel */}
        <div style={{
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: 16,
          padding: '14px 16px',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.25)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 8 }}>
                {entityMode === 'stores' ? <StoreIcon size={18} color="#0ea5e9" /> : <Truck size={18} color="#0ea5e9" />}
                {entityMode === 'stores'
                  ? `Do'konlar (${formatDisplayDate(selectedDateKey)})`
                  : `Kuryerlar (${formatDisplayDate(selectedDateKey)})`}
              </h2>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                {entityMode === 'stores'
                  ? "Do'konni tanlang — batafsil hisobot va \"Pul olindi\" oynasi ochiladi"
                  : "Kuryerni tanlang — kunlik yetkazilgan buyurtmalar va ishlagan summasi ochiladi"}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ display: 'inline-flex', background: '#0b1322', padding: 3, borderRadius: 9, border: '1px solid #1e293b', gap: 3 }}>
                {([
                  { id: 'all', label: 'Barchasi' },
                  { id: 'unsettled', label: entityMode === 'stores' ? 'Olinmagan' : 'Kutilmoqda' },
                  { id: 'settled', label: entityMode === 'stores' ? 'Olingan' : 'Pul olingan' },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    style={{
                      padding: '5px 9px',
                      borderRadius: 7,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 11,
                      fontWeight: 700,
                      background: statusFilter === f.id ? (f.id === 'settled' ? '#22c55e' : '#0ea5e9') : 'transparent',
                      color: statusFilter === f.id ? '#ffffff' : '#94a3b8',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div style={{ position: 'relative', width: 180 }}>
                <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                <input
                  type="text"
                  placeholder={entityMode === 'stores' ? "Do'kon qidirish..." : 'Kuryer qidirish...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="form-input"
                  style={{
                    paddingLeft: 28,
                    paddingTop: 5,
                    paddingBottom: 5,
                    fontSize: 12,
                    background: '#1e293b',
                    borderColor: '#334155',
                  }}
                />
              </div>
            </div>
          </div>

          {ordersLoading ? (
            <div style={{ padding: 32, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
              <RefreshCw size={22} style={{ margin: '0 auto 8px', animation: 'spin 1s linear infinite' }} />
              <div>Buyurtmalar yuklanmoqda...</div>
            </div>
          ) : entityMode === 'stores' ? (
            filteredStores.length === 0 ? (
              <div style={{ padding: 30, textAlign: 'center', color: '#94a3b8', background: '#0b1322', borderRadius: 10, fontSize: 13 }}>
                Tanlangan mezonlar bo'yicha do'kon topilmadi
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))',
                gap: 8,
              }}>
                {filteredStores.map((st) => {
                  const isSettled = st.settlementState === 'settled';
                  const isUnsettled = st.settlementState === 'unsettled' || st.settlementState === 'partial';

                  const cardBorder = isSettled
                    ? '1px solid rgba(34, 197, 94, 0.55)'
                    : isUnsettled
                      ? '1px solid rgba(14, 165, 233, 0.55)'
                      : '1px solid #1e293b';

                  const cardBg = isSettled
                    ? 'rgba(34, 197, 94, 0.08)'
                    : isUnsettled
                      ? 'rgba(14, 165, 233, 0.08)'
                      : '#0b1322';

                  return (
                    <div
                      key={st.storeId}
                      onClick={() => {
                        setSettlementNote('');
                        setSelectedStoreId(st.storeId);
                      }}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 6,
                        padding: '9px 11px',
                        borderRadius: 10,
                        background: cardBg,
                        border: cardBorder,
                        cursor: 'pointer',
                        transition: 'border-color 0.15s ease',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <div style={{
                            width: 28,
                            height: 28,
                            borderRadius: 7,
                            background: isSettled
                              ? 'rgba(34, 197, 94, 0.2)'
                              : isUnsettled
                                ? 'rgba(14, 165, 233, 0.2)'
                                : '#1e293b',
                            color: isSettled ? '#4ade80' : isUnsettled ? '#38bdf8' : '#64748b',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}>
                            <StoreIcon size={14} />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{
                              fontSize: 13,
                              fontWeight: 800,
                              color: '#f8fafc',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}>
                              {st.storeName}
                            </div>
                            <div style={{ fontSize: 10, color: '#94a3b8', fontFamily: 'monospace' }}>
                              @{st.storeLogin} • {st.orderCount} ta
                              {st.activePendingCount > 0 ? ` (+${st.activePendingCount})` : ''}
                            </div>
                          </div>
                        </div>

                        {isSettled ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: 'rgba(34, 197, 94, 0.2)',
                            border: '1px solid #22c55e',
                            color: '#4ade80',
                            fontSize: 10,
                            fontWeight: 800,
                            flexShrink: 0,
                          }}>
                            <CheckCircle2 size={11} /> Olingan
                          </span>
                        ) : isUnsettled ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: 'rgba(14, 165, 233, 0.2)',
                            border: '1px solid #0ea5e9',
                            color: '#38bdf8',
                            fontSize: 10,
                            fontWeight: 800,
                            flexShrink: 0,
                          }}>
                            <Clock size={11} /> {st.settlementState === 'partial' ? formatSum(st.remainingToReturn) : 'Olinmagan'}
                          </span>
                        ) : (
                          <span style={{
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: '#1e293b',
                            color: '#64748b',
                            fontSize: 10,
                            fontWeight: 700,
                            flexShrink: 0,
                          }}>
                            0 ta
                          </span>
                        )}
                      </div>

                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 11,
                        borderTop: '1px solid rgba(255,255,255,0.06)',
                        paddingTop: 5,
                      }}>
                        <span style={{ color: '#94a3b8' }}>
                          Tushum: <strong style={{ color: '#cbd5e1', fontFamily: 'monospace' }}>{formatSum(st.totalCollected)}</strong>
                        </span>
                        <span style={{
                          fontWeight: 800,
                          fontFamily: 'monospace',
                          color: isSettled ? '#4ade80' : isUnsettled ? '#38bdf8' : '#64748b',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                        }}>
                          {formatSum(st.totalToReturn)} so'm
                          <ArrowRightIcon size={13} color="#64748b" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            /* COURIERS COMPACT GRID */
            filteredCouriers.length === 0 ? (
              <div style={{ padding: 30, textAlign: 'center', color: '#94a3b8', background: '#0b1322', borderRadius: 10, fontSize: 13 }}>
                Tanlangan mezonlar bo'yicha kuryer topilmadi
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))',
                gap: 8,
              }}>
                {filteredCouriers.map((cr) => {
                  const isSettled = cr.settlementState === 'settled';
                  const isUnsettled = cr.settlementState === 'unsettled' || cr.settlementState === 'partial';

                  const cardBorder = isSettled
                    ? '1px solid rgba(34, 197, 94, 0.55)'
                    : isUnsettled
                      ? '1px solid rgba(14, 165, 233, 0.55)'
                      : '1px solid #1e293b';

                  const cardBg = isSettled
                    ? 'rgba(34, 197, 94, 0.08)'
                    : isUnsettled
                      ? 'rgba(14, 165, 233, 0.08)'
                      : '#0b1322';

                  return (
                    <div
                      key={cr.courierId}
                      onClick={() => {
                        setSettlementNote('');
                        setSelectedCourierId(cr.courierId);
                      }}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 6,
                        padding: '9px 11px',
                        borderRadius: 10,
                        background: cardBg,
                        border: cardBorder,
                        cursor: 'pointer',
                        transition: 'border-color 0.15s ease',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <div style={{
                            width: 28,
                            height: 28,
                            borderRadius: 7,
                            background: isSettled
                              ? 'rgba(34, 197, 94, 0.2)'
                              : isUnsettled
                                ? 'rgba(14, 165, 233, 0.2)'
                                : '#1e293b',
                            color: isSettled ? '#4ade80' : isUnsettled ? '#38bdf8' : '#64748b',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}>
                            <Truck size={14} />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{
                              fontSize: 13,
                              fontWeight: 800,
                              color: '#f8fafc',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}>
                              {cr.isPro && <Star size={11} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />}
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{cr.courierName}</span>
                            </div>
                            <div style={{ fontSize: 10, color: '#94a3b8', fontFamily: 'monospace' }}>
                              @{cr.courierUsername || '—'} • {cr.orderCount} ta
                              {cr.activePendingCount > 0 ? ` (+${cr.activePendingCount})` : ''}
                            </div>
                          </div>
                        </div>

                        {isSettled ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: 'rgba(34, 197, 94, 0.2)',
                            border: '1px solid #22c55e',
                            color: '#4ade80',
                            fontSize: 10,
                            fontWeight: 800,
                            flexShrink: 0,
                          }}>
                            <CheckCircle2 size={11} /> Pul olingan
                          </span>
                        ) : isUnsettled ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: 'rgba(14, 165, 233, 0.2)',
                            border: '1px solid #0ea5e9',
                            color: '#38bdf8',
                            fontSize: 10,
                            fontWeight: 800,
                            flexShrink: 0,
                          }}>
                            <Clock size={11} /> {cr.settlementState === 'partial' ? formatSum(cr.remainingToPay) : 'Kutilmoqda'}
                          </span>
                        ) : (
                          <span style={{
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: '#1e293b',
                            color: '#64748b',
                            fontSize: 10,
                            fontWeight: 700,
                            flexShrink: 0,
                          }}>
                            0 ta
                          </span>
                        )}
                      </div>

                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 11,
                        borderTop: '1px solid rgba(255,255,255,0.06)',
                        paddingTop: 5,
                      }}>
                        <span style={{ color: '#94a3b8' }}>
                          Oborot: <strong style={{ color: '#cbd5e1', fontFamily: 'monospace' }}>{formatSum(cr.totalOrderSum)}</strong>
                        </span>
                        <span style={{
                          fontWeight: 800,
                          fontFamily: 'monospace',
                          color: isSettled ? '#4ade80' : isUnsettled ? '#38bdf8' : '#64748b',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                        }}>
                          +{formatSum(cr.courierEarnedSum)} so'm
                          <ArrowRightIcon size={13} color="#64748b" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}
        </div>
      </div>

      {/* STORE DETAIL MODAL */}
      {selectedStoreId && activeModalStoreStats && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedStoreId(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.85)',
            zIndex: 2500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 960,
              maxHeight: '92vh',
              overflowY: 'auto',
              background: '#0b1120',
              border: `1px solid ${activeModalStoreStats.settlementState === 'settled' ? '#22c55e' : '#0ea5e9'}`,
              borderRadius: 18,
              padding: 24,
              color: '#f8fafc',
              boxShadow: '0 25px 60px rgba(0,0,0,0.9)',
            }}
          >
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              paddingBottom: 16,
              marginBottom: 18,
              borderBottom: '1px solid #1e293b',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 46,
                  height: 46,
                  borderRadius: 12,
                  background: activeModalStoreStats.settlementState === 'settled'
                    ? 'rgba(34, 197, 94, 0.2)'
                    : 'rgba(14, 165, 233, 0.2)',
                  color: activeModalStoreStats.settlementState === 'settled' ? '#4ade80' : '#38bdf8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <StoreIcon size={24} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#f8fafc' }}>
                      {activeModalStoreStats.storeName}
                    </h2>
                    <span style={{ fontSize: 12, fontFamily: 'monospace', color: '#38bdf8', background: 'rgba(56,189,248,0.1)', padding: '2px 8px', borderRadius: 6 }}>
                      @{activeModalStoreStats.storeLogin}
                    </span>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '3px 9px',
                      borderRadius: 6,
                      background: activeModalStoreStats.settlementState === 'settled'
                        ? 'rgba(34, 197, 94, 0.2)'
                        : activeModalStoreStats.settlementState === 'unsettled' || activeModalStoreStats.settlementState === 'partial'
                          ? 'rgba(14, 165, 233, 0.2)'
                          : '#1e293b',
                      color: activeModalStoreStats.settlementState === 'settled'
                        ? '#4ade80'
                        : activeModalStoreStats.settlementState === 'unsettled' || activeModalStoreStats.settlementState === 'partial'
                          ? '#38bdf8'
                          : '#94a3b8',
                    }}>
                      {activeModalStoreStats.settlementState === 'settled'
                        ? '🟢 Pul olingan'
                        : activeModalStoreStats.settlementState === 'unsettled'
                          ? '🔵 Pul olinmagan'
                          : activeModalStoreStats.settlementState === 'partial'
                            ? '🔵 Qisman olingan (Yangi buyurtma bor)'
                            : 'Buyurtma yo\'q'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
                    Sana: <strong style={{ color: '#f8fafc' }}>{formatDisplayDate(selectedDateKey)}</strong>
                    {selectedDateKey === todayKey ? ' (Bugun)' : ''}
                    {activeModalStoreStats.storePhone ? ` • Tel: ${activeModalStoreStats.storePhone}` : ''}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button type="button" onClick={() => shiftSelectedDay(-1)} style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', borderRadius: 8, padding: '6px 9px', cursor: 'pointer' }}>
                  <ChevronLeft size={16} />
                </button>
                <input
                  type="date"
                  value={selectedDateKey}
                  onChange={(e) => { if (e.target.value) setSelectedDateKey(e.target.value); }}
                  className="form-input"
                  style={{ width: 'auto', padding: '5px 10px', fontSize: 12, background: '#1e293b', borderColor: '#334155' }}
                />
                <button type="button" onClick={() => shiftSelectedDay(1)} style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', borderRadius: 8, padding: '6px 9px', cursor: 'pointer' }}>
                  <ChevronRight size={16} />
                </button>
                <button type="button" onClick={() => setSelectedStoreId(null)} style={{ background: '#1e293b', border: '1px solid #334155', color: '#94a3b8', borderRadius: 8, padding: 6, cursor: 'pointer', marginLeft: 4 }}>
                  <X size={18} />
                </button>
              </div>
            </div>

            {activeModalStoreStats.activePendingCount > 0 && !includeInProgressOrders && (
              <div style={{
                background: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                borderRadius: 10,
                padding: '10px 14px',
                marginBottom: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#fbbf24', fontWeight: 600 }}>
                  <AlertCircle size={16} />
                  <span>Ushbu kunda hali yakunlanmagan (yetkazilmagan) {activeModalStoreStats.activePendingCount} ta buyurtma mavjud.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIncludeInProgressOrders(true)}
                  style={{ background: '#f59e0b', color: '#000', border: 'none', borderRadius: 7, padding: '5px 12px', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                >
                  Ularni ham qo'shib ko'rish
                </button>
              </div>
            )}

            {/* 4 Key Metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginBottom: 18 }}>
              <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Package size={14} color="#38bdf8" /> BUYURTMALAR SONI
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#f8fafc', marginTop: 6, fontFamily: 'monospace' }}>
                  {activeModalStoreStats.orderCount} ta
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4, display: 'flex', gap: 8 }}>
                  <span>💵 Naqd: {activeModalStoreStats.cashCount}</span>
                  <span>💳 Karta: {activeModalStoreStats.cardCount}</span>
                </div>
              </div>

              <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Wallet size={14} color="#22c55e" /> TUSHGAN JAMI PUL
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#f8fafc', marginTop: 6, fontFamily: 'monospace' }}>
                  {formatSum(activeModalStoreStats.totalCollected)} <span style={{ fontSize: 12, color: '#94a3b8' }}>so'm</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                  Mahsulotlar: {formatSum(activeModalStoreStats.foodSum)} so'm
                </div>
              </div>

              <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Truck size={14} color="#38bdf8" /> YETKAZISH SUMMASI
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#38bdf8', marginTop: 6, fontFamily: 'monospace' }}>
                  {formatSum(activeModalStoreStats.deliverySum)} <span style={{ fontSize: 12, color: '#94a3b8' }}>so'm</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                  Barcha buyurtmalar yetkazish haqi
                </div>
              </div>

              <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Cpu size={14} color="#a855f7" /> TIZIM SUMMASI
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#c084fc', marginTop: 6, fontFamily: 'monospace' }}>
                  {formatSum(activeModalStoreStats.systemFeeSum)} <span style={{ fontSize: 12, color: '#94a3b8' }}>so'm</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                  Platforma tizim yig'imi
                </div>
              </div>
            </div>

            {/* Breakdown + Store Mini Calendar */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr minmax(260px, 310px)', gap: 16, marginBottom: 20 }}>
              <div style={{
                background: activeModalStoreStats.settlementState === 'settled' ? 'rgba(34, 197, 94, 0.08)' : 'rgba(14, 165, 233, 0.08)',
                border: `1px solid ${activeModalStoreStats.settlementState === 'settled' ? '#22c55e' : '#0ea5e9'}`,
                borderRadius: 14,
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 14,
              }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Percent size={17} color="#f59e0b" />
                    Do'kondan Adminga Qaytarilishi Kerak Bo'lgan Pul
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', background: 'rgba(15, 23, 42, 0.7)', borderRadius: 8 }}>
                      <span style={{ color: '#cbd5e1' }}>1. Sotuvdan {activeModalStoreStats.storeCommissionRate}% ({formatSum(activeModalStoreStats.foodSum)} so'mdan):</span>
                      <strong style={{ color: '#fbbf24', fontFamily: 'monospace', fontSize: 14 }}>{formatSum(activeModalStoreStats.commissionAmount)} so'm</strong>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', background: 'rgba(15, 23, 42, 0.7)', borderRadius: 8 }}>
                      <span style={{ color: '#cbd5e1' }}>2. Yetkazish summasi:</span>
                      <strong style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: 14 }}>{formatSum(activeModalStoreStats.deliverySum)} so'm</strong>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', background: 'rgba(15, 23, 42, 0.7)', borderRadius: 8 }}>
                      <span style={{ color: '#cbd5e1' }}>3. Tizim summasi:</span>
                      <strong style={{ color: '#c084fc', fontFamily: 'monospace', fontSize: 14 }}>{formatSum(activeModalStoreStats.systemFeeSum)} so'm</strong>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: '#0f172a', borderRadius: 10, border: '1px solid #334155', marginTop: 4 }}>
                      <div>
                        <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 700 }}>JAMI ADMINGA QAYTARILADI:</div>
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                          Do'kon sof foydasi: {formatSum(activeModalStoreStats.storeNetSum)} so'm
                        </div>
                      </div>
                      <div style={{ fontSize: 22, fontWeight: 900, color: '#4ade80', fontFamily: 'monospace' }}>
                        {formatSum(activeModalStoreStats.totalToReturn)} so'm
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 10, fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Banknote size={13} color="#22c55e" /> Naqd: <strong style={{ color: '#e2e8f0' }}>{formatSum(activeModalStoreStats.cashTotal)} so'm</strong>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <CreditCard size={13} color="#a855f7" /> Karta: <strong style={{ color: '#e2e8f0' }}>{formatSum(activeModalStoreStats.cardTotal)} so'm</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 12 }}>
                  {activeModalStoreStats.settlementState === 'settled' && activeModalStoreStats.orderCount > 0 ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div style={{ fontSize: 12, color: '#4ade80', fontWeight: 700 }}>
                        ✅ Pul olingan ({formatSum(activeModalStoreStats.settlement?.receivedAmount ?? activeModalStoreStats.totalToReturn)} so'm)
                        {activeModalStoreStats.settlement?.settledAt && (
                          <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 500, marginTop: 2 }}>
                            Tasdiqlandi: {new Date(activeModalStoreStats.settlement.settledAt).toLocaleString('uz-UZ')}
                            {activeModalStoreStats.settlement.note ? ` • Izoh: ${activeModalStoreStats.settlement.note}` : ''}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleReopenStore(activeModalStoreStats)}
                        disabled={submittingSettlement}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 8, background: '#1e293b', border: '1px solid #334155', color: '#cbd5e1', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                      >
                        <RotateCcw size={13} /> Qayta ochish
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        placeholder="Izoh (ixtiyoriy, masalan: naqd olindi)"
                        value={settlementNote}
                        onChange={(e) => setSettlementNote(e.target.value)}
                        className="form-input"
                        style={{ flex: 1, minWidth: 160, padding: '8px 12px', fontSize: 12, background: '#0f172a', borderColor: '#334155' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleConfirmPulOlindi(activeModalStoreStats)}
                        disabled={submittingSettlement || activeModalStoreStats.orderCount === 0}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 7,
                          padding: '10px 18px',
                          borderRadius: 10,
                          border: 'none',
                          background: activeModalStoreStats.orderCount === 0 ? '#334155' : '#22c55e',
                          color: '#ffffff',
                          fontSize: 13,
                          fontWeight: 800,
                          cursor: activeModalStoreStats.orderCount === 0 ? 'not-allowed' : 'pointer',
                          boxShadow: activeModalStoreStats.orderCount > 0 ? '0 4px 14px rgba(34, 197, 94, 0.4)' : 'none',
                        }}
                      >
                        <Check size={16} />
                        {submittingSettlement
                          ? 'Saqlanmoqda...'
                          : activeModalStoreStats.settlementState === 'partial'
                            ? `Pul olindi (+${formatSum(activeModalStoreStats.remainingToReturn)} so'm)`
                            : 'Pul olindi'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Mini Calendar */}
              <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 14, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#f8fafc' }}>
                    {UZ_MONTHS[modalCalendarMonth.getMonth()]} {modalCalendarMonth.getFullYear()}
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" onClick={() => setModalCalendarMonth(new Date(modalCalendarMonth.getFullYear(), modalCalendarMonth.getMonth() - 1, 1))} style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', borderRadius: 6, padding: '3px 6px', cursor: 'pointer' }}>
                      <ChevronLeft size={14} />
                    </button>
                    <button type="button" onClick={() => setModalCalendarMonth(new Date(modalCalendarMonth.getFullYear(), modalCalendarMonth.getMonth() + 1, 1))} style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', borderRadius: 6, padding: '3px 6px', cursor: 'pointer' }}>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 10, fontSize: 10, fontWeight: 700, marginBottom: 8 }}>
                  <span style={{ color: '#38bdf8' }}>🔵 Olinmagan</span>
                  <span style={{ color: '#4ade80' }}>🟢 Olingan</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 4 }}>
                  {UZ_WEEKDAYS.map((wd) => (
                    <div key={wd} style={{ textAlign: 'center', fontSize: 10, fontWeight: 700, color: '#64748b' }}>{wd}</div>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
                  {modalCalendarCells.map((cell, idx) => {
                    if (!cell) return <div key={`ms-empty-${idx}`} />;
                    const stDay = selectedStoreCalendarMap[cell.dateKey];
                    const isSelected = cell.dateKey === selectedDateKey;
                    let bg = '#1e293b', border = '1px solid #334155', color = '#64748b';
                    if (stDay?.status === 'settled') {
                      bg = 'rgba(34, 197, 94, 0.25)'; border = '1px solid #22c55e'; color = '#4ade80';
                    } else if (stDay?.status === 'unsettled') {
                      bg = 'rgba(14, 165, 233, 0.25)'; border = '1px solid #0ea5e9'; color = '#38bdf8';
                    }
                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        onClick={() => setSelectedDateKey(cell.dateKey)}
                        style={{
                          height: 32,
                          borderRadius: 7,
                          background: bg,
                          border: isSelected ? '2px solid #ffffff' : border,
                          color,
                          fontSize: 11,
                          fontWeight: 800,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                        title={stDay ? `${stDay.orderCount} ta buyurtma (${formatSum(stDay.amount)} so'm)` : 'Buyurtma yo\'q'}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Store Orders Table */}
            <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 14, padding: 16 }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: 14, fontWeight: 800, color: '#f8fafc' }}>
                {formatDisplayDate(selectedDateKey)} kungi buyurtmalar ({activeModalStoreStats.orders.length} ta)
              </h4>

              {activeModalStoreStats.orders.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
                  Bu kunda ushbu do'kon uchun yakunlangan buyurtmalar mavjud emas
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>To'lov</th>
                        <th style={{ textAlign: 'right' }}>Mahsulot</th>
                        <th style={{ textAlign: 'right' }}>Yetkazish</th>
                        <th style={{ textAlign: 'right' }}>Tizim</th>
                        <th style={{ textAlign: 'right' }}>Jami tushum</th>
                        <th style={{ textAlign: 'right' }}>Sotuvdan %</th>
                        <th style={{ textAlign: 'right' }}>Adminga qaytariladi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeModalStoreStats.orders.map((item, idx) => (
                        <tr key={item.order.id || idx}>
                          <td>
                            <div style={{ fontFamily: 'monospace', fontWeight: 800, color: '#38bdf8' }}>..{item.formattedId.slice(-4)}</div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>#{item.formattedId} • {item.timeStr}</div>
                          </td>
                          <td>
                            <span style={{
                              fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6,
                              background: item.paymentMethod === 'card' ? 'rgba(168,85,247,0.15)' : 'rgba(34,197,94,0.15)',
                              color: item.paymentMethod === 'card' ? '#c084fc' : '#4ade80',
                            }}>
                              {item.paymentMethod === 'card' ? '💳 Karta' : '💵 Naqd'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>{formatSum(item.foodSum)} so'm</td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', color: '#38bdf8', fontWeight: 700 }}>{formatSum(item.deliveryFee)} so'm</td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', color: '#c084fc', fontWeight: 700 }}>{formatSum(item.systemFee)} so'm</td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 800, color: '#f8fafc' }}>{formatSum(item.totalCollected)} so'm</td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', color: '#fbbf24', fontWeight: 700 }}>{formatSum(item.commissionAmount)} so'm ({item.commissionRate}%)</td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', color: '#4ade80', fontWeight: 800 }}>{formatSum(item.toReturn)} so'm</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* COURIER DETAIL MODAL */}
      {selectedCourierId && activeModalCourierStats && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedCourierId(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.85)',
            zIndex: 2500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 960,
              maxHeight: '92vh',
              overflowY: 'auto',
              background: '#0b1120',
              border: `1px solid ${activeModalCourierStats.settlementState === 'settled' ? '#22c55e' : '#0ea5e9'}`,
              borderRadius: 18,
              padding: 24,
              color: '#f8fafc',
              boxShadow: '0 25px 60px rgba(0,0,0,0.9)',
            }}
          >
            {/* Modal Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              paddingBottom: 16,
              marginBottom: 18,
              borderBottom: '1px solid #1e293b',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 46,
                  height: 46,
                  borderRadius: 12,
                  background: activeModalCourierStats.settlementState === 'settled'
                    ? 'rgba(34, 197, 94, 0.2)'
                    : 'rgba(14, 165, 233, 0.2)',
                  color: activeModalCourierStats.settlementState === 'settled' ? '#4ade80' : '#38bdf8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Truck size={24} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 6 }}>
                      {activeModalCourierStats.isPro && <Star size={16} fill="#f59e0b" color="#f59e0b" />}
                      {activeModalCourierStats.courierName}
                    </h2>
                    {activeModalCourierStats.courierUsername && (
                      <span style={{ fontSize: 12, fontFamily: 'monospace', color: '#38bdf8', background: 'rgba(56,189,248,0.1)', padding: '2px 8px', borderRadius: 6 }}>
                        @{activeModalCourierStats.courierUsername}
                      </span>
                    )}
                    <span style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: '3px 9px',
                      borderRadius: 6,
                      background: activeModalCourierStats.settlementState === 'settled'
                        ? 'rgba(34, 197, 94, 0.2)'
                        : activeModalCourierStats.settlementState === 'unsettled' || activeModalCourierStats.settlementState === 'partial'
                          ? 'rgba(14, 165, 233, 0.2)'
                          : '#1e293b',
                      color: activeModalCourierStats.settlementState === 'settled'
                        ? '#4ade80'
                        : activeModalCourierStats.settlementState === 'unsettled' || activeModalCourierStats.settlementState === 'partial'
                          ? '#38bdf8'
                          : '#94a3b8',
                    }}>
                      {activeModalCourierStats.settlementState === 'settled'
                        ? '🟢 Pul olingan'
                        : activeModalCourierStats.settlementState === 'unsettled'
                          ? '🔵 Kutilmoqda'
                          : activeModalCourierStats.settlementState === 'partial'
                            ? '🔵 Qisman olingan (Yangi buyurtma bor)'
                            : 'Buyurtma yo\'q'}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
                    Sana: <strong style={{ color: '#f8fafc' }}>{formatDisplayDate(selectedDateKey)}</strong>
                    {selectedDateKey === todayKey ? ' (Bugun)' : ''}
                    {activeModalCourierStats.courierPhone ? ` • Tel: ${activeModalCourierStats.courierPhone}` : ''}
                    {activeModalCourierStats.transportType ? ` • Transport: ${activeModalCourierStats.transportType}` : ''}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button type="button" onClick={() => shiftSelectedDay(-1)} style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', borderRadius: 8, padding: '6px 9px', cursor: 'pointer' }}>
                  <ChevronLeft size={16} />
                </button>
                <input
                  type="date"
                  value={selectedDateKey}
                  onChange={(e) => { if (e.target.value) setSelectedDateKey(e.target.value); }}
                  className="form-input"
                  style={{ width: 'auto', padding: '5px 10px', fontSize: 12, background: '#1e293b', borderColor: '#334155' }}
                />
                <button type="button" onClick={() => shiftSelectedDay(1)} style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', borderRadius: 8, padding: '6px 9px', cursor: 'pointer' }}>
                  <ChevronRight size={16} />
                </button>
                <button type="button" onClick={() => setSelectedCourierId(null)} style={{ background: '#1e293b', border: '1px solid #334155', color: '#94a3b8', borderRadius: 8, padding: 6, cursor: 'pointer', marginLeft: 4 }}>
                  <X size={18} />
                </button>
              </div>
            </div>

            {activeModalCourierStats.activePendingCount > 0 && !includeInProgressOrders && (
              <div style={{
                background: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                borderRadius: 10,
                padding: '10px 14px',
                marginBottom: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#fbbf24', fontWeight: 600 }}>
                  <AlertCircle size={16} />
                  <span>Ushbu kunda hali yakunlanmagan (yetkazilmagan) {activeModalCourierStats.activePendingCount} ta buyurtma mavjud.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIncludeInProgressOrders(true)}
                  style={{ background: '#f59e0b', color: '#000', border: 'none', borderRadius: 7, padding: '5px 12px', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                >
                  Ularni ham qo'shib ko'rish
                </button>
              </div>
            )}

            {/* 4 Key Metrics for Courier */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginBottom: 18 }}>
              <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Package size={14} color="#38bdf8" /> YETKAZILGAN BUYURTMALAR
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#f8fafc', marginTop: 6, fontFamily: 'monospace' }}>
                  {activeModalCourierStats.orderCount} ta
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4, display: 'flex', gap: 8 }}>
                  <span>💵 Naqd: {activeModalCourierStats.cashCount}</span>
                  <span>💳 Karta: {activeModalCourierStats.cardCount}</span>
                </div>
              </div>

              <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Wallet size={14} color="#38bdf8" /> JAMI BUYURTMALAR SUMMASI
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#f8fafc', marginTop: 6, fontFamily: 'monospace' }}>
                  {formatSum(activeModalCourierStats.totalOrderSum)} <span style={{ fontSize: 12, color: '#94a3b8' }}>so'm</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                  Yetkazish jami: {formatSum(activeModalCourierStats.deliverySum)} so'm
                </div>
              </div>

              <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Truck size={14} color="#22c55e" /> KURYER ISHLAGAN SUMMA
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#4ade80', marginTop: 6, fontFamily: 'monospace' }}>
                  +{formatSum(activeModalCourierStats.courierEarnedSum)} <span style={{ fontSize: 12, color: '#94a3b8' }}>so'm</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                  Sof daromadi (komissiyadan keyin)
                </div>
              </div>

              <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Percent size={14} color="#a855f7" /> ADMIN ULUSHI ({activeModalCourierStats.courierCommissionRate}%)
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#c084fc', marginTop: 6, fontFamily: 'monospace' }}>
                  {formatSum(activeModalCourierStats.adminCommissionAmount)} <span style={{ fontSize: 12, color: '#94a3b8' }}>so'm</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                  Yetkazish haqidan platforma foizi
                </div>
              </div>
            </div>

            {/* Courier Settlement Card + Mini Calendar */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr minmax(260px, 310px)', gap: 16, marginBottom: 20 }}>
              <div style={{
                background: activeModalCourierStats.settlementState === 'settled' ? 'rgba(34, 197, 94, 0.08)' : 'rgba(14, 165, 233, 0.08)',
                border: `1px solid ${activeModalCourierStats.settlementState === 'settled' ? '#22c55e' : '#0ea5e9'}`,
                borderRadius: 14,
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 14,
              }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <User size={17} color="#38bdf8" />
                    Kuryer Kunlik Hisob-Kitobi
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', background: 'rgba(15, 23, 42, 0.7)', borderRadius: 8 }}>
                      <span style={{ color: '#cbd5e1' }}>1. Jami yetkazish haqlari ({activeModalCourierStats.orderCount} ta zakaz):</span>
                      <strong style={{ color: '#38bdf8', fontFamily: 'monospace', fontSize: 14 }}>{formatSum(activeModalCourierStats.deliverySum)} so'm</strong>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', background: 'rgba(15, 23, 42, 0.7)', borderRadius: 8 }}>
                      <span style={{ color: '#cbd5e1' }}>2. Admin komissiyasi ({activeModalCourierStats.courierCommissionRate}%):</span>
                      <strong style={{ color: '#c084fc', fontFamily: 'monospace', fontSize: 14 }}>-{formatSum(activeModalCourierStats.adminCommissionAmount)} so'm</strong>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: '#0f172a', borderRadius: 10, border: '1px solid #334155', marginTop: 4 }}>
                      <div>
                        <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 700 }}>KURYERGA BERILADI (SOF ISHLAGANI):</div>
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                          Jami tashilgan oborot: {formatSum(activeModalCourierStats.totalOrderSum)} so'm
                        </div>
                      </div>
                      <div style={{ fontSize: 22, fontWeight: 900, color: '#4ade80', fontFamily: 'monospace' }}>
                        {formatSum(activeModalCourierStats.courierEarnedSum)} so'm
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 10, fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Banknote size={13} color="#22c55e" /> Naqd zakazlar: <strong style={{ color: '#e2e8f0' }}>{formatSum(activeModalCourierStats.cashTotal)} so'm</strong>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <CreditCard size={13} color="#a855f7" /> Karta zakazlar: <strong style={{ color: '#e2e8f0' }}>{formatSum(activeModalCourierStats.cardTotal)} so'm</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{
                      fontSize: 12,
                      color: activeModalCourierStats.settlementState === 'settled' && activeModalCourierStats.orderCount > 0 ? '#4ade80' : '#94a3b8',
                      fontWeight: 600,
                    }}>
                      {activeModalCourierStats.settlementState === 'settled' && activeModalCourierStats.orderCount > 0 ? (
                        <>
                          <div>
                            ✅ Kuryer tasdiqlagan ({formatSum(activeModalCourierStats.settlement?.paidAmount ?? activeModalCourierStats.courierEarnedSum)} so'm)
                          </div>
                          {activeModalCourierStats.settlement?.settledAt && (
                            <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 500, marginTop: 2 }}>
                              Tasdiqlandi: {new Date(activeModalCourierStats.settlement.settledAt).toLocaleString('uz-UZ')}
                            </div>
                          )}
                        </>
                      ) : activeModalCourierStats.settlementState === 'partial' ? (
                        <div>
                          🔵 Qisman tasdiqlangan ({formatSum(activeModalCourierStats.settlement?.paidAmount || 0)} so'm). Yangi buyurtmalar uchun kuryer tasdiqlashi kutilmoqda.
                        </div>
                      ) : (
                        <div>
                          ℹ️ Kuryer o'z profilidagi kunlik hisobotda "Pulni oldim" tugmasi bilan tasdiqlaydi
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 7,
                        padding: '9px 16px',
                        borderRadius: 10,
                        border: activeModalCourierStats.settlementState === 'settled' && activeModalCourierStats.orderCount > 0
                          ? '1px solid #22c55e'
                          : '1px solid #0ea5e9',
                        background: activeModalCourierStats.settlementState === 'settled' && activeModalCourierStats.orderCount > 0
                          ? 'rgba(34, 197, 94, 0.16)'
                          : 'rgba(14, 165, 233, 0.16)',
                        color: activeModalCourierStats.settlementState === 'settled' && activeModalCourierStats.orderCount > 0
                          ? '#4ade80'
                          : '#38bdf8',
                        fontSize: 13,
                        fontWeight: 800,
                        cursor: 'default',
                        opacity: 1,
                      }}
                    >
                      {activeModalCourierStats.settlementState === 'settled' && activeModalCourierStats.orderCount > 0 ? (
                        <>
                          <CheckCircle2 size={16} /> Pul olingan
                        </>
                      ) : (
                        <>
                          <Clock size={16} /> Kutilmoqda
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Courier Mini Calendar */}
              <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 14, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#f8fafc' }}>
                    {UZ_MONTHS[modalCalendarMonth.getMonth()]} {modalCalendarMonth.getFullYear()}
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" onClick={() => setModalCalendarMonth(new Date(modalCalendarMonth.getFullYear(), modalCalendarMonth.getMonth() - 1, 1))} style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', borderRadius: 6, padding: '3px 6px', cursor: 'pointer' }}>
                      <ChevronLeft size={14} />
                    </button>
                    <button type="button" onClick={() => setModalCalendarMonth(new Date(modalCalendarMonth.getFullYear(), modalCalendarMonth.getMonth() + 1, 1))} style={{ background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0', borderRadius: 6, padding: '3px 6px', cursor: 'pointer' }}>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 10, fontSize: 10, fontWeight: 700, marginBottom: 8 }}>
                  <span style={{ color: '#38bdf8' }}>🔵 Kutilmoqda</span>
                  <span style={{ color: '#4ade80' }}>🟢 Pul olingan</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 4 }}>
                  {UZ_WEEKDAYS.map((wd) => (
                    <div key={wd} style={{ textAlign: 'center', fontSize: 10, fontWeight: 700, color: '#64748b' }}>{wd}</div>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
                  {modalCalendarCells.map((cell, idx) => {
                    if (!cell) return <div key={`mc-empty-${idx}`} />;
                    const crDay = selectedCourierCalendarMap[cell.dateKey];
                    const isSelected = cell.dateKey === selectedDateKey;
                    let bg = '#1e293b', border = '1px solid #334155', color = '#64748b';
                    if (crDay?.status === 'settled') {
                      bg = 'rgba(34, 197, 94, 0.25)'; border = '1px solid #22c55e'; color = '#4ade80';
                    } else if (crDay?.status === 'unsettled') {
                      bg = 'rgba(14, 165, 233, 0.25)'; border = '1px solid #0ea5e9'; color = '#38bdf8';
                    }
                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        onClick={() => setSelectedDateKey(cell.dateKey)}
                        style={{
                          height: 32,
                          borderRadius: 7,
                          background: bg,
                          border: isSelected ? '2px solid #ffffff' : border,
                          color,
                          fontSize: 11,
                          fontWeight: 800,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                        title={crDay ? `${crDay.orderCount} ta buyurtma (+${formatSum(crDay.amount)} so'm)` : 'Buyurtma yo\'q'}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Courier Orders Table */}
            <div style={{ background: '#151d2a', border: '1px solid #1e293b', borderRadius: 14, padding: 16 }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: 14, fontWeight: 800, color: '#f8fafc' }}>
                {formatDisplayDate(selectedDateKey)} kungi yetkazilgan buyurtmalar ({activeModalCourierStats.orders.length} ta)
              </h4>

              {activeModalCourierStats.orders.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
                  Bu kunda ushbu kuryer uchun yakunlangan buyurtmalar mavjud emas
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Do'kon</th>
                        <th>To'lov</th>
                        <th style={{ textAlign: 'right' }}>Buyurtma summasi</th>
                        <th style={{ textAlign: 'right' }}>Yetkazish</th>
                        <th style={{ textAlign: 'right' }}>Admin %</th>
                        <th style={{ textAlign: 'right' }}>Kuryer ishladi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeModalCourierStats.orders.map((item, idx) => (
                        <tr key={item.order.id || idx}>
                          <td>
                            <div style={{ fontFamily: 'monospace', fontWeight: 800, color: '#38bdf8' }}>..{item.formattedId.slice(-4)}</div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>#{item.formattedId} • {item.timeStr}</div>
                          </td>
                          <td style={{ fontWeight: 700, color: '#f8fafc' }}>{item.storeName}</td>
                          <td>
                            <span style={{
                              fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6,
                              background: item.paymentMethod === 'card' ? 'rgba(168,85,247,0.15)' : 'rgba(34,197,94,0.15)',
                              color: item.paymentMethod === 'card' ? '#c084fc' : '#4ade80',
                            }}>
                              {item.paymentMethod === 'card' ? '💳 Karta' : '💵 Naqd'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 700 }}>{formatSum(item.totalCollected)} so'm</td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', color: '#38bdf8', fontWeight: 700 }}>{formatSum(item.deliveryFee)} so'm</td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', color: '#c084fc', fontWeight: 700 }}>
                            {formatSum(item.courierCommissionAmount)} so'm ({item.courierCommissionRate}%)
                          </td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', color: '#4ade80', fontWeight: 800 }}>
                            +{formatSum(item.courierNet)} so'm
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
