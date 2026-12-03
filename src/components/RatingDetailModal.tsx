import React, { useState } from 'react';
import { X, ShoppingBag, User, Phone, Store, Truck, Calendar, MessageSquare, Star, Copy, Check, ShieldCheck } from 'lucide-react';
import { Order, Store as StoreType, CourierUser, UserProfile } from '../types';
import { formatOrderId } from '../utils/orderUtils';
import { formatUzPhone } from '../utils/validators';
import toast from 'react-hot-toast';

interface RatingDetailModalProps {
  isOpen: boolean;
  order: Order | null;
  stores: StoreType[];
  courierUsers: CourierUser[];
  customers: UserProfile[];
  onClose: () => void;
}

export const RatingDetailModal: React.FC<RatingDetailModalProps> = ({
  isOpen,
  order,
  stores,
  courierUsers,
  customers,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !order) return null;

  const orderIdFormatted = formatOrderId(order);

  // Customer Profile matching
  const customer = customers.find(
    c => c.uid === order.userId ||
      (c.cleanPhone && order.accountPhone && c.cleanPhone === order.accountPhone.replace(/\D/g, '')) ||
      (c.cleanPhone && order.userPhone && c.cleanPhone === order.userPhone.replace(/\D/g, ''))
  );
  const profileName = customer ? `${customer.firstName || ''} ${customer.lastName || ''}`.trim() : (order.userName || '—');
  const profilePhone = customer?.phone || customer?.cleanPhone || order.accountPhone || order.userPhone || '—';

  // Store matching
  const store = stores.find(s => s.id === order.storeId || (s.kodi && String(s.kodi) === String(order.storeId)));
  const storeLogin = store?.login || store?.name || order.storeName || '—';
  const storeName = store?.name || order.storeName || '—';

  // Courier matching
  const courier = courierUsers.find(
    c => c.id === order.courierId || (c.username && order.courierUsername && c.username === order.courierUsername)
  );
  const courierLogin = courier?.username || order.courierUsername || courier?.name || order.courierName || '—';
  const courierName = courier?.name || order.courierName || '—';

  // Phones
  const receiverPhone1 = order.userPhone ? formatUzPhone(order.userPhone) : '—';
  const receiverPhone2 = order.userPhone2
    ? formatUzPhone(order.userPhone2)
    : (order.accountPhone && order.accountPhone !== order.userPhone ? formatUzPhone(order.accountPhone) : '—');

  // Rating Date / Time
  const rawDate = order.ratedAt || order.deliveredAt || order.createdAt;
  let formattedDateTime = '—';
  if (rawDate) {
    const d = rawDate.toDate ? rawDate.toDate() : new Date(rawDate);
    if (!isNaN(d.getTime())) {
      formattedDateTime = d.toLocaleString('uz-UZ', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }

  const ratingValue = order.rating || 0;

  const handleCopyId = () => {
    navigator.clipboard.writeText(orderIdFormatted);
    setCopied(true);
    toast.success('Buyurtma ID nusxalandi! 📋');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      id="rating-detail-modal-overlay"
      className="modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.85)',
        backdropFilter: 'blur(6px)',
        zIndex: 2500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="rating-detail-modal-card"
        className="modal"
        style={{
          width: '100%',
          maxWidth: 580,
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: 20,
          padding: 24,
          color: '#f8fafc',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(56, 189, 248, 0.2)',
          maxHeight: '92vh',
          overflowY: 'auto',
          position: 'relative',
        }}
      >
        {/* Close Button */}
        <button
          id="rating-detail-close-btn"
          onClick={onClose}
          style={{
            position: 'absolute',
            top: 20,
            right: 20,
            background: 'rgba(51, 65, 85, 0.5)',
            border: '1px solid #334155',
            color: '#94a3b8',
            cursor: 'pointer',
            padding: 6,
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.2s',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.color = '#fff';
            e.currentTarget.style.background = '#334155';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.color = '#94a3b8';
            e.currentTarget.style.background = 'rgba(51, 65, 85, 0.5)';
          }}
        >
          <X size={20} />
        </button>

        {/* 1. ENG YUQORIDA: BUYURTMA ID */}
        <div style={{ marginBottom: 20, paddingBottom: 18, borderBottom: '1px solid #1e293b' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#38bdf8', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
            <ShoppingBag size={15} /> Buyurtma ID
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                id="rating-order-id-badge"
                style={{
                  fontSize: 22,
                  fontWeight: 900,
                  fontFamily: 'monospace',
                  letterSpacing: '0.5px',
                  color: '#38bdf8',
                  background: 'rgba(56, 189, 248, 0.12)',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  padding: '4px 14px',
                  borderRadius: 10,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                #{orderIdFormatted}
              </span>
              <button
                id="rating-order-id-copy-btn"
                type="button"
                onClick={handleCopyId}
                title="ID nusxalash"
                style={{
                  background: '#1e293b',
                  border: '1px solid #334155',
                  color: copied ? '#22c55e' : '#94a3b8',
                  cursor: 'pointer',
                  padding: '6px 10px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  transition: 'all 0.2s',
                }}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? 'Nusxalandi' : 'Nusxa'}</span>
              </button>
            </div>

            <div style={{ fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Calendar size={13} />
              <span>{formattedDateTime}</span>
            </div>
          </div>
        </div>

        {/* 2. QABUL QILUVCHI MA'LUMOTLARI */}
        <div style={{ background: '#131e32', border: '1px solid #1e293b', borderRadius: 14, padding: 16, marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <User size={15} color="#38bdf8" /> Qabul qiluvchi ma'lumotlari
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {/* Qabul qiluvchi Ism */}
            <div style={{ gridColumn: 'span 2' }}>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Qabul qiluvchi Ism</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#f1f5f9', marginTop: 2 }}>
                {order.userName || '—'}
              </div>
            </div>

            {/* Qabul qiluvchi Tel1 */}
            <div>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Qabul qiluvchi Tel1</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#38bdf8', fontFamily: 'monospace', marginTop: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Phone size={13} />
                <a href={`tel:${order.userPhone}`} style={{ color: '#38bdf8', textDecoration: 'none' }}>
                  {receiverPhone1}
                </a>
              </div>
            </div>

            {/* Qabul qiluvchi Tel2 */}
            <div>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Qabul qiluvchi Tel2</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: receiverPhone2 !== '—' ? '#38bdf8' : '#64748b', fontFamily: 'monospace', marginTop: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Phone size={13} />
                {receiverPhone2 !== '—' ? (
                  <a href={`tel:${order.userPhone2 || order.accountPhone}`} style={{ color: '#38bdf8', textDecoration: 'none' }}>
                    {receiverPhone2}
                  </a>
                ) : (
                  <span>—</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Profil ma'lumoti */}
        <div style={{ background: 'rgba(30, 41, 59, 0.4)', border: '1px dashed #334155', borderRadius: 12, padding: '10px 14px', marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <div style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Profil egasi (Akkount)</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#cbd5e1' }}>{profileName}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Profil Tel</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#cbd5e1', fontFamily: 'monospace' }}>
              {formatUzPhone(profilePhone)}
            </div>
          </div>
        </div>

        {/* 3. DO'KON VA KURYER LOGIN */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
          {/* Do'kon login */}
          <div style={{ background: '#131e32', border: '1px solid #1e293b', borderRadius: 14, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Store size={14} color="#0ea5e9" /> Do'kon login
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace' }}>
              @{storeLogin}
            </div>
            {storeName && storeName !== storeLogin && (
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
                🏪 {storeName}
              </div>
            )}
          </div>

          {/* Kuryer login */}
          <div style={{ background: '#131e32', border: '1px solid #1e293b', borderRadius: 14, padding: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Truck size={14} color="#a855f7" /> Kuryer login
            </div>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#c084fc', fontFamily: 'monospace', display: 'flex', alignItems: 'center', gap: 5 }}>
              {courier?.isPro && <Star size={14} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />}
              <span>@{courierLogin}</span>
            </div>
            {courierName && courierName !== courierLogin && (
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                <span>🛵</span>
                {courier?.isPro && <Star size={12} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} />}
                <span>{courierName}</span>
              </div>
            )}
          </div>
        </div>

        {/* 4. BAHO + IZOH + SANA/VAQT */}
        <div style={{ background: 'linear-gradient(145deg, #1e293b, #0f172a)', border: '1px solid #334155', borderRadius: 16, padding: 18, marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#f59e0b', fontWeight: 800, fontSize: 14 }}>
              <Star size={18} fill="#f59e0b" color="#f59e0b" />
              <span>Baho: {ratingValue} / 5</span>
            </div>

            {/* Stars rendering */}
            <div style={{ display: 'flex', gap: 4 }}>
              {[1, 2, 3, 4, 5].map(starNum => (
                <Star
                  key={starNum}
                  size={18}
                  fill={starNum <= ratingValue ? '#f59e0b' : 'transparent'}
                  color={starNum <= ratingValue ? '#f59e0b' : '#475569'}
                />
              ))}
            </div>
          </div>

          {/* Izoh */}
          <div style={{ marginTop: 10, background: '#090d16', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
              <MessageSquare size={13} color="#94a3b8" /> Mijoz izohi:
            </div>
            <p style={{ color: order.ratingComment ? '#f1f5f9' : '#64748b', fontSize: 14, fontStyle: order.ratingComment ? 'normal' : 'italic', margin: 0, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {order.ratingComment ? `"${order.ratingComment}"` : 'Izoh qoldirilmagan'}
            </p>
          </div>

          {/* Izoh qoldirilgan sana/vaqt */}
          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, fontSize: 12, color: '#94a3b8' }}>
            <Calendar size={13} />
            <span>Izoh qoldirilgan vaqt: <strong style={{ color: '#e2e8f0' }}>{formattedDateTime}</strong></span>
          </div>
        </div>

        {/* Modal Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #1e293b', paddingTop: 16 }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            style={{
              padding: '8px 24px',
              borderRadius: 10,
              background: '#1e293b',
              color: '#f8fafc',
              border: '1px solid #334155',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            Yopish
          </button>
        </div>
      </div>
    </div>
  );
};

export default RatingDetailModal;
