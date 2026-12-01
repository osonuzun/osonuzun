import React, { useState, useEffect } from 'react';
import { Clock, ArrowLeft, Store as StoreIcon, X } from 'lucide-react';
import { Store } from '../types';
import { isStoreOpen } from './StoresSection';

export interface SelectedStoreHeaderProps {
  store: Store;
  onBack: () => void;
}

const DEFAULT_HEADER_IMAGE = 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80';

export const SelectedStoreHeader: React.FC<SelectedStoreHeaderProps> = ({ store, onBack }) => {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const images = React.useMemo(() => {
    const raw = (store.images || []).filter((u) => typeof u === 'string' && u.trim().length > 0 && !failedUrls[u]);
    return raw.length > 0 ? raw : [DEFAULT_HEADER_IMAGE];
  }, [store.images, failedUrls]);

  const [currentImgIndex, setCurrentImgIndex] = useState(0);
  const [showFullStoreImg, setShowFullStoreImg] = useState(false);

  useEffect(() => {
    if (currentImgIndex >= images.length) {
      setCurrentImgIndex(0);
    }
  }, [images.length, currentImgIndex]);

  useEffect(() => {
    if (images.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentImgIndex(prev => (prev + 1) % images.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [images.length]);

  const { isOpen, hoursText } = isStoreOpen(store.hours, store.manualStatus);

  return (
    <div style={{
      position: 'relative',
      width: '100%',
      height: 220,
      borderRadius: 20,
      overflow: 'hidden',
      boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
      background: '#0f172a',
      cursor: 'pointer'
    }}
    onClick={() => setShowFullStoreImg(true)}
    title="To'liq ekranda ko'rish uchun bosing"
    >
      {/* 5-second Panorama Rotating Images */}
      {images.map((imgUrl, idx) => (
        <img
          key={`${store.id || store.name}-hdr-${idx}`}
          src={imgUrl}
          alt={store.name}
          onError={() => {
            if (imgUrl !== DEFAULT_HEADER_IMAGE) {
              setFailedUrls((prev) => (prev[imgUrl] ? prev : { ...prev, [imgUrl]: true }));
            }
          }}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: currentImgIndex === idx ? 1 : 0,
            transition: 'opacity 0.8s ease-in-out',
            zIndex: 1
          }}
        />
      ))}

      {/* Gradient Overlay */}
      <div style={{
        position: 'absolute',
        inset: 0,
        background: 'linear-gradient(to top, rgba(15, 23, 42, 0.9) 0%, rgba(15, 23, 42, 0.3) 50%, rgba(15, 23, 42, 0.6) 100%)',
        zIndex: 2
      }} />

      {/* Top Controls: Back Button & Working Hours */}
      <div style={{
        position: 'absolute',
        top: 14,
        left: 16,
        right: 16,
        zIndex: 3,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10
      }}>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onBack();
          }}
          style={{
            background: 'rgba(255, 255, 255, 0.2)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            border: '1px solid rgba(255, 255, 255, 0.35)',
            color: '#ffffff',
            padding: '8px 14px',
            borderRadius: 14,
            fontWeight: 700,
            fontSize: 13,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
            transition: 'all 0.2s ease'
          }}
        >
          <ArrowLeft size={16} /> Barcha do'konlarga qaytish
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{
            background: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            color: '#ffffff',
            padding: '5px 10px',
            borderRadius: 14,
            fontSize: 11,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 5
          }}>
            <Clock size={13} color="#38bdf8" /> {hoursText}
          </span>
          <span style={{
            background: isOpen ? 'rgba(16, 185, 129, 0.92)' : 'rgba(239, 68, 68, 0.92)',
            color: '#ffffff',
            padding: '5px 10px',
            borderRadius: 14,
            fontSize: 11,
            fontWeight: 800,
            boxShadow: '0 2px 8px rgba(0,0,0,0.3)'
          }}>
            {isOpen ? '🟢 Ochiq' : '🔒 Yopiq'}
          </span>
        </div>
      </div>

      {/* Bottom Store Title & Description */}
      <div style={{
        position: 'absolute',
        bottom: 14,
        left: 18,
        right: 18,
        zIndex: 3,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 12
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <StoreIcon size={24} color="#38bdf8" />
            <h2 style={{ fontSize: 22, fontWeight: 900, margin: 0, color: '#ffffff', textShadow: '0 2px 4px rgba(0,0,0,0.5)' }}>
              {store.name}
            </h2>
          </div>
          <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)', margin: 0, textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}>
            {store.description || store.address || "Do'kon mahsulotlari menyusi"}
          </p>
        </div>

        {/* 5-sec Rotation Panorama Indicators */}
        {images.length > 1 && (
          <div style={{ display: 'flex', gap: 5, marginBottom: 6, flexShrink: 0 }}>
            {images.map((_, idx) => (
              <div
                key={idx}
                style={{
                  width: currentImgIndex === idx ? 18 : 6,
                  height: 6,
                  borderRadius: 3,
                  background: currentImgIndex === idx ? '#38bdf8' : 'rgba(255,255,255,0.5)',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.4)',
                  transition: 'all 0.3s ease'
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Full-screen Store Banner Modal */}
      {showFullStoreImg && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 999999,
            background: 'rgba(5, 8, 15, 0.92)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px 16px',
            animation: 'fadeIn 0.25s ease-out'
          }}
          onClick={(e) => {
            e.stopPropagation();
            setShowFullStoreImg(false);
          }}
        >
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowFullStoreImg(false);
            }}
            style={{
              position: 'absolute',
              top: 20,
              right: 20,
              background: 'rgba(255, 255, 255, 0.15)',
              border: '1px solid rgba(255, 255, 255, 0.3)',
              color: '#ffffff',
              width: 44,
              height: 44,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              zIndex: 1000000
            }}
            title="Yopish"
          >
            <X size={24} />
          </button>

          <div
            style={{
              maxWidth: '92vw',
              maxHeight: '80vh',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={images[currentImgIndex]}
              alt={store.name}
              style={{
                maxWidth: '100%',
                maxHeight: '70vh',
                objectFit: 'contain',
                borderRadius: 18,
                boxShadow: '0 25px 60px rgba(0, 0, 0, 0.85)',
                border: '1px solid rgba(255, 255, 255, 0.15)'
              }}
            />
            <div
              style={{
                marginTop: 16,
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                borderRadius: 16,
                padding: '12px 20px',
                textAlign: 'center',
                color: '#ffffff',
                backdropFilter: 'blur(10px)'
              }}
            >
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{store.name}</h3>
              <p style={{ margin: '4px 0 0 0', fontSize: 13, color: '#cbd5e1' }}>{store.address}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default SelectedStoreHeader;
