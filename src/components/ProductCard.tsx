import React from 'react';
import { ImageIcon, Plus, Minus, X } from 'lucide-react';
import { Product } from '../types';
import { isInitialAdmin } from '../firebase/firestore';
import { useCart } from '../context/CartContext';
import { useAuth } from '../App';
import toast from 'react-hot-toast';

interface ProductCardProps {
  product: Product;
  index?: number;
  onClick?: (product: Product) => void;
  storeId?: string;
}

const ProductCard: React.FC<ProductCardProps> = ({ product, index = 0, onClick, storeId }) => {
  const { user } = useAuth();
  const { items, addItem, incrementItem, decrementItem } = useCart();
  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    setImgError(false);
  }, [product.imageUrl]);

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'ovqat': return '🍽️ Ovqat';
      case 'ichimlik': return '🥤 Ichimlik';
      case 'desert': return '🍰 Desert';
      default: return type;
    }
  };

  const formatProductId = (rawId?: string | number): string => {
    if (!rawId) return '00000';
    const str = String(rawId).trim();
    if (/^\d+$/.test(str)) {
      const num = parseInt(str, 10);
      return String(num % 100000).padStart(5, '0');
    }
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) % 100000;
    }
    return String(Math.abs(hash)).padStart(5, '0');
  };

  const cartItem = items.find(i => i.productId === product.id);
  const quantity = cartItem?.quantity || 0;

  const numericPrice = typeof product.price === 'number'
    ? product.price
    : (product.price && product.price !== 'Nothing' ? Number(product.price) : 0);

  const displayPrice = numericPrice > 0
    ? `${numericPrice.toLocaleString('ru-RU').replace(/\s/g, ' ')} so'm`
    : 'Nothing';

  const isAvailable = product.isAvailable !== false;

  const handleAdd = () => {
    if (!isAvailable) {
      toast.error('Ushbu mahsulot vaqtincha tugagan va savatga qo\'shib bo\'lmaydi! ❌');
      return;
    }
    if (!user) {
      toast('Savatga qo\'shish uchun avval kiring!', { icon: '🔐' });
      return;
    }
    if (isInitialAdmin(user.email) || localStorage.getItem('subAdminSession')) {
      toast('Admin sifatida buyurtma berish mumkin emas', { icon: '⚠️' });
      return;
    }
    addItem({
      productId: product.id!,
      name: product.name,
      price: numericPrice,
      imageUrl: product.imageUrl,
      type: product.type,
      storeId: product.storeId || storeId,
    });
    toast.success(`${product.name} savatga qo'shildi! 🛒`);
  };

  const handleIncrement = () => incrementItem(product.id!);
  const handleDecrement = () => decrementItem(product.id!);

  return (
    <div
      className="product-card card-enter"
      style={{ animationDelay: `${index * 60}ms`, cursor: onClick ? 'pointer' : 'default' }}
      id={`product-card-${product.id}`}
      onClick={(e) => {
        // Prevent click if clicking on cart controls
        if ((e.target as HTMLElement).closest('.cart-controls') || (e.target as HTMLElement).closest('.add-btn-large')) {
          return;
        }
        if (onClick) onClick(product);
      }}
    >
      {/* Image */}
      <div className="product-card-image" style={{ opacity: isAvailable ? 1 : 0.85 }}>
        {product.imageUrl && !imgError ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="product-card-image-placeholder">
            <ImageIcon size={40} />
            <span>Rasm yo'q</span>
          </div>
        )}

        {!isAvailable && (
          <div style={{
            position: 'absolute',
            top: 8,
            left: 8,
            background: '#ef4444',
            color: '#ffffff',
            fontSize: 10,
            fontWeight: 800,
            padding: '2px 8px',
            borderRadius: 6,
            boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
            letterSpacing: '0.5px'
          }}>
            Tugagan
          </div>
        )}

        {/* Narx rasmning pastki chap burchagiga yopishadi (fonsiz, #0ea5e9 rangida, oq soya bilan) */}
        <div
          className="product-card-price"
          style={{
            position: 'absolute',
            bottom: 8,
            left: 8,
            background: 'transparent',
            color: '#0ea5e9',
            fontSize: 13,
            fontWeight: 800,
            padding: 0,
            boxShadow: 'none',
            textShadow: '0 1px 3px rgba(255, 255, 255, 0.95), 0 0 6px rgba(255, 255, 255, 0.85)',
            letterSpacing: '0.2px',
            zIndex: 4,
            whiteSpace: 'nowrap',
            lineHeight: 1.2
          }}
        >
          {displayPrice}
        </div>

        {/* Savatga solish button / boshqaruvi rasm ustida o'ng pastki burchakda */}
        <div className="product-card-actions">
          {!isAvailable ? (
            <button
              id={`add-to-cart-${product.id}`}
              className="product-card-add-btn"
              onClick={handleAdd}
              title="Vaqtincha tugagan"
              style={{ background: '#64748b', cursor: 'not-allowed', opacity: 0.8 }}
            >
              <X size={16} />
            </button>
          ) : quantity > 0 ? (
            <div className="cart-controls">
              <button
                id={`decrement-${product.id}`}
                className="cart-ctrl-btn cart-ctrl-minus"
                onClick={handleDecrement}
              >
                <Minus size={14} />
              </button>
              <span className="cart-ctrl-count">{quantity}</span>
              <button
                id={`increment-${product.id}`}
                className="cart-ctrl-btn cart-ctrl-plus"
                onClick={handleIncrement}
              >
                <Plus size={14} />
              </button>
            </div>
          ) : (
            <button
              id={`add-to-cart-${product.id}`}
              className="product-card-add-btn"
              onClick={handleAdd}
              title="Savatga qo'shish"
            >
              <Plus size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="product-card-body">
        {/* ID va Kategoriya bir qatorga joylashadi, papka icon olib tashlangan */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
          <span style={{ fontSize: 10, fontWeight: 800, color: '#38bdf8', background: 'rgba(56, 189, 248, 0.15)', padding: '1px 6px', borderRadius: 4, fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
            ID: #{product.productCode || formatProductId(product.id)}
          </span>
          {(product.categoryName || (product.type && product.type !== 'ovqat' && product.type !== 'ichimlik' && product.type !== 'desert')) && (
            <span style={{ fontSize: 10, fontWeight: 700, color: '#c084fc', background: 'rgba(192, 132, 252, 0.15)', padding: '1px 6px', borderRadius: 4, whiteSpace: 'nowrap' }}>
              {product.categoryName || product.type}
            </span>
          )}
        </div>

        {/* Mahsulot nomi: shrifti sal kichiklashgan (12.5px), to'liq chiqarilgan */}
        <div className="product-card-line1" style={{ display: 'block', width: '100%' }}>
          <div
            className="product-card-name"
            style={{
              margin: 0,
              width: '100%',
              display: 'block',
              overflow: 'visible',
              wordBreak: 'break-word',
              whiteSpace: 'normal',
              lineHeight: 1.35,
              fontSize: 12.5,
              fontWeight: 700,
            }}
          >
            {product.name || 'Noma\'lum'}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductCard;
