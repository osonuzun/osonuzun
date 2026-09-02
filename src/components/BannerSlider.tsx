import React, { useState, useEffect, useRef } from 'react';
import { Tag, Megaphone, X, ExternalLink, Eye } from 'lucide-react';
import { BannerItem } from '../types';
import { subscribeToBanners, incrementBannerViews } from '../firebase/firestore';

interface BannerRowProps {
  title: string;
  icon: React.ReactNode;
  items: BannerItem[];
  autoSlideInterval?: number;
  onBannerClick: (item: BannerItem) => void;
}

const BannerRow: React.FC<BannerRowProps> = ({ title, icon, items, autoSlideInterval = 4000, onBannerClick }) => {
  const [virtualIndex, setVirtualIndex] = useState(0);
  const [enableTransition, setEnableTransition] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  // Swipe / Drag gesture state
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchEndX, setTouchEndX] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const N = items.length;
  const isStatic = N < 4; // Static if 3 or fewer items (<= 3)

  // Initial virtual index set to N (middle set) if N >= 4
  useEffect(() => {
    if (N >= 4) {
      setVirtualIndex(N);
      setEnableTransition(false);
    } else {
      setVirtualIndex(0);
    }
  }, [N]);

  // Extended array for infinite loop: 3 copies of items ONLY if N >= 4
  const displayItems = isStatic ? items : [...items, ...items, ...items];

  const handleNext = () => {
    if (isStatic || N <= 0) return;
    setEnableTransition(true);
    setVirtualIndex((prev) => prev + 1);
  };

  const handlePrev = () => {
    if (isStatic || N <= 0) return;
    setEnableTransition(true);
    setVirtualIndex((prev) => prev - 1);
  };

  // Handle transition end for seamless infinite loop reset (only when N >= 4)
  const handleTransitionEnd = () => {
    if (isStatic || N <= 0) return;
    if (virtualIndex >= N * 2) {
      setEnableTransition(false);
      setVirtualIndex((prev) => prev - N);
    } else if (virtualIndex < N) {
      setEnableTransition(false);
      setVirtualIndex((prev) => prev + N);
    }
  };

  // Auto-slide timer: ONLY active if N >= 4 and not paused
  useEffect(() => {
    if (isStatic || isPaused || N < 4) return;
    const interval = setInterval(() => {
      handleNext();
    }, autoSlideInterval);
    return () => clearInterval(interval);
  }, [isPaused, N, autoSlideInterval, virtualIndex, isStatic]);

  // Touch gesture handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (isStatic) return;
    setIsPaused(true);
    setTouchStartX(e.targetTouches[0].clientX);
    setTouchEndX(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (isStatic) return;
    setTouchEndX(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = () => {
    if (isStatic) return;
    setIsPaused(false);
    if (touchStartX !== null && touchEndX !== null) {
      const diff = touchStartX - touchEndX;
      if (diff > 40) {
        handleNext();
      } else if (diff < -40) {
        handlePrev();
      }
    }
    setTouchStartX(null);
    setTouchEndX(null);
  };

  // Mouse drag handlers for desktop swipe
  const handleMouseDown = (e: React.MouseEvent) => {
    if (isStatic) return;
    setIsPaused(true);
    setIsDragging(true);
    setTouchStartX(e.clientX);
    setTouchEndX(e.clientX);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isStatic || !isDragging) return;
    setTouchEndX(e.clientX);
  };

  const handleMouseUp = () => {
    if (isStatic) return;
    if (isDragging) {
      setIsPaused(false);
      setIsDragging(false);
      if (touchStartX !== null && touchEndX !== null) {
        const diff = touchStartX - touchEndX;
        if (diff > 40) {
          handleNext();
        } else if (diff < -40) {
          handlePrev();
        }
      }
      setTouchStartX(null);
      setTouchEndX(null);
    }
  };

  if (N === 0) return null;

  // Active item index for indicator counter
  const activeRealIndex = isStatic ? 0 : (((virtualIndex % N) + N) % N);

  return (
    <div className="banner-row-block">
      <div className="banner-row-header">
        <div className="banner-row-title">
          {icon}
          <span>{title}</span>
        </div>
        <div className="banner-row-counter">
          {isStatic ? `${N} ta` : `${activeRealIndex + 1} / ${N}`}
        </div>
      </div>

      <div
        className="banner-carousel-container"
        style={{ userSelect: 'none', touchAction: 'pan-y' }}
        onMouseEnter={() => !isStatic && setIsPaused(true)}
        onMouseLeave={() => {
          if (!isStatic) {
            setIsPaused(false);
            if (isDragging) handleMouseUp();
          }
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <div
          className="banner-slides-track"
          onTransitionEnd={handleTransitionEnd}
          style={
            isStatic
              ? {
                  display: 'flex',
                  gap: '8px',
                  width: '100%',
                  justifyContent: N < 3 ? 'center' : 'flex-start',
                  transform: 'none',
                  transition: 'none',
                }
              : {
                  display: 'flex',
                  gap: '8px',
                  width: '100%',
                  transform: `translateX(calc(-${virtualIndex} * ((100% + 8px) / 3)))`,
                  transition: enableTransition ? 'transform 0.45s cubic-bezier(0.25, 1, 0.5, 1)' : 'none',
                }
          }
        >
          {displayItems.map((item, idx) => (
            <div
              key={`${item.id || idx}-${idx}`}
              className="banner-slide-item"
              onClick={() => {
                if (!isDragging || Math.abs((touchStartX || 0) - (touchEndX || 0)) < 10) {
                  onBannerClick(item);
                }
              }}
              style={{
                cursor: 'pointer',
                flex: '0 0 calc((100% - 16px) / 3)',
                width: 'calc((100% - 16px) / 3)',
              }}
              title="Batafsil ma'lumotni ko'rish uchun bosing"
            >
              <div className="banner-aspect-row">
                <img
                  src={item.image}
                  alt={item.title}
                  className="banner-image"
                  loading="lazy"
                  draggable={false}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Indicators Dots - ONLY shown when N >= 4 */}
        {!isStatic && (
          <div className="banner-indicators">
            {items.map((_, idx) => (
              <button
                key={idx}
                className={`banner-dot ${idx === activeRealIndex ? 'active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setEnableTransition(true);
                  setVirtualIndex(N + idx);
                }}
                aria-label={`Slide ${idx + 1}`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const BannerSlider: React.FC = () => {
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [selectedBanner, setSelectedBanner] = useState<BannerItem | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToBanners((data) => {
      setBanners(data);
    });
    return () => unsubscribe();
  }, []);

  const reklamaItems = banners.filter((b) => b.type === 'reklama');
  const aksiyaItems = banners.filter((b) => b.type === 'aksiya');

  const handleBannerClick = (item: BannerItem) => {
    const currentCount = item.viewsCount || 0;
    setSelectedBanner({ ...item, viewsCount: currentCount + 1 });
    if (item.id) {
      incrementBannerViews(item.id);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedBanner(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="banner-slider-wrapper two-rows">
      {/* 1-qator: Reklamalar */}
      {reklamaItems.length > 0 && (
        <BannerRow
          title="Reklamalar"
          icon={<Megaphone size={18} className="banner-header-icon reklama" />}
          items={reklamaItems}
          autoSlideInterval={4500}
          onBannerClick={handleBannerClick}
        />
      )}

      {/* 2-qator: Aksiyalar */}
      {aksiyaItems.length > 0 && (
        <BannerRow
          title="Aksiyalar"
          icon={<Tag size={18} className="banner-header-icon aksiya" />}
          items={aksiyaItems}
          autoSlideInterval={5000}
          onBannerClick={handleBannerClick}
        />
      )}

      {/* Full-screen / Detail Banner Modal (Rasm 2 va Batafsil ma'lumotlar) */}
      {selectedBanner && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 999999,
            background: 'rgba(5, 8, 15, 0.94)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            animation: 'fadeIn 0.25s ease-out'
          }}
          onClick={() => setSelectedBanner(null)}
        >
          {/* Main Modal Card with full image background */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: 480,
              height: '82vh',
              maxHeight: '88vh',
              borderRadius: 24,
              overflow: 'hidden',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.95)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              background: '#090d16',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Full Cover Image - Crisp and Clear */}
            <img
              src={selectedBanner.detailImage || selectedBanner.image}
              alt={selectedBanner.title}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'center'
              }}
            />

            {/* Subtle Gradient overlay only at top and bottom edges for minimal contrast */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(to bottom, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0) 20%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.7) 100%)',
                pointerEvents: 'none'
              }}
            />

            {/* Top Bar: Badges on left, Views Counter + Close Button on right */}
            <div
              style={{
                position: 'relative',
                zIndex: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  className={`banner-badge ${selectedBanner.type}`}
                  style={{ fontSize: 13, padding: '6px 14px', fontWeight: 800, boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}
                >
                  {selectedBanner.tag || (selectedBanner.type === 'reklama' ? 'Reklama' : 'Aksiya')}
                </span>
                {selectedBanner.discount && (
                  <span
                    className="banner-discount-badge"
                    style={{ fontSize: 13, padding: '6px 14px', fontWeight: 800, boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}
                  >
                    {selectedBanner.discount}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {/* Views Indicator counter (controlled by showViewsCounter, default true) */}
                {selectedBanner.showViewsCounter !== false && (
                  <div
                    style={{
                      background: 'rgba(0, 0, 0, 0.55)',
                      backdropFilter: 'blur(8px)',
                      WebkitBackdropFilter: 'blur(8px)',
                      border: '1px solid rgba(255, 255, 255, 0.25)',
                      color: '#ffffff',
                      padding: '6px 12px',
                      borderRadius: 20,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 13,
                      fontWeight: 700,
                      boxShadow: '0 4px 12px rgba(0,0,0,0.6)'
                    }}
                    title="Ko'rishlar soni"
                  >
                    <Eye size={16} style={{ color: '#38bdf8' }} />
                    <span>{(selectedBanner.viewsCount || 0).toLocaleString()}</span>
                  </div>
                )}

                {/* Close Button [X] */}
                <button
                  onClick={() => setSelectedBanner(null)}
                  style={{
                    background: 'rgba(0, 0, 0, 0.55)',
                    backdropFilter: 'blur(8px)',
                    WebkitBackdropFilter: 'blur(8px)',
                    border: '1px solid rgba(255, 255, 255, 0.3)',
                    color: '#ffffff',
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.6)'
                  }}
                  title="Yopish (Esc)"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Text Information directly over the image (NO text-shadow, clean text) */}
            <div
              style={{
                position: 'relative',
                zIndex: 2,
                padding: '20px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8
              }}
            >
              <h3
                style={{
                  margin: 0,
                  fontSize: 22,
                  fontWeight: 800,
                  color: '#ffffff',
                  lineHeight: 1.3
                }}
              >
                {selectedBanner.title}
              </h3>

              {selectedBanner.caption && (
                <p
                  style={{
                    margin: 0,
                    fontSize: 14,
                    color: '#f1f5f9',
                    lineHeight: 1.5,
                    whiteSpace: 'pre-line',
                    maxHeight: '160px',
                    overflowY: 'auto'
                  }}
                >
                  {selectedBanner.caption}
                </p>
              )}

              {/* URL / Link button directly on image if provided */}
              {selectedBanner.url && (
                <a
                  href={selectedBanner.url.startsWith('http') ? selectedBanner.url : `https://${selectedBanner.url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    marginTop: 8,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    background: 'linear-gradient(135deg, #fc4c02 0%, #e03e00 100%)',
                    color: '#ffffff',
                    padding: '10px 22px',
                    borderRadius: 14,
                    fontWeight: 700,
                    fontSize: 14,
                    textDecoration: 'none',
                    boxShadow: '0 6px 20px rgba(252, 76, 2, 0.5)',
                    transition: 'transform 0.2s ease'
                  }}
                >
                  Batafsil ma'lumot <ExternalLink size={16} />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BannerSlider;
