import React, { useState, useEffect, useRef } from 'react';
import { Store, Clock, MapPin, ArrowRight, Search, Lock, AlertCircle, X, LogIn, UserPlus, ShieldAlert } from 'lucide-react';
import { Store as StoreType } from '../types';
import { defaultStoresList, getProducts, subscribeUserProfiles } from '../firebase/firestore';
import { useAuth } from '../App';
import LoginModal from './LoginModal';
import RegisterModal from './RegisterModal';

export { defaultStoresList };

// Helper to format working hours into strict HH:MM - HH:MM or 24/7
export function formatHoursString(hoursStr?: string): string {
  if (!hoursStr || !hoursStr.trim()) return '08:00 - 23:00';
  const str = hoursStr.trim();
  if (str.toLowerCase().includes('24/7') || str.toLowerCase().includes('24 soat')) {
    return '24/7';
  }

  const norm = str.replace(/[–—~]/g, '-');
  const match = norm.match(/(\d{1,2})[:.]?(\d{2})?\s*[-–—~\s]+\s*(\d{1,2})[:.]?(\d{2})?/);

  if (match) {
    let startH = parseInt(match[1], 10);
    let startM = match[2] ? parseInt(match[2], 10) : 0;
    let endH = parseInt(match[3], 10);
    let endM = match[4] ? parseInt(match[4], 10) : 0;

    if (!isNaN(startH) && !isNaN(endH)) {
      startH = Math.min(Math.max(startH, 0), 23);
      startM = Math.min(Math.max(startM, 0), 59);
      endH = Math.min(Math.max(endH, 0), 23);
      endM = Math.min(Math.max(endM, 0), 59);

      const sH = startH.toString().padStart(2, '0');
      const sM = startM.toString().padStart(2, '0');
      const eH = endH.toString().padStart(2, '0');
      const eM = endM.toString().padStart(2, '0');

      return `${sH}:${sM} - ${eH}:${eM}`;
    }
  }

  return str;
}

export interface StoreTimingInfo {
  isOpen: boolean;
  isScheduledOpen: boolean;
  canEarlyOpen: boolean;
  canEarlyClose: boolean;
  hoursText: string;
  minsUntilOpen: number;
  minsUntilClose: number;
}

export function getStoreTimingDetails(hoursStr?: string, manualStatus?: 'open' | 'closed' | 'auto' | string): StoreTimingInfo {
  const hoursText = formatHoursString(hoursStr);

  const defaultResult: StoreTimingInfo = {
    isOpen: manualStatus === 'closed' ? false : true,
    isScheduledOpen: true,
    canEarlyOpen: false,
    canEarlyClose: false,
    hoursText: hoursText || '24/7',
    minsUntilOpen: 0,
    minsUntilClose: 0
  };

  if (hoursText === '24/7' || !hoursText) {
    return defaultResult;
  }

  const matches = hoursText.match(/(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})/);
  if (!matches) {
    return defaultResult;
  }

  const startH = parseInt(matches[1], 10);
  const startM = parseInt(matches[2], 10);
  const endH = parseInt(matches[3], 10);
  const endM = parseInt(matches[4], 10);

  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  let isScheduledOpen = false;
  if (endMinutes <= startMinutes) {
    // Overnight, e.g. 20:00 - 02:00
    isScheduledOpen = currentMinutes >= startMinutes || currentMinutes < endMinutes;
  } else {
    // Normal same-day, e.g. 12:30 - 16:00
    isScheduledOpen = currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }

  // Calculate minutes until scheduled opening
  let minsUntilOpen = 0;
  if (!isScheduledOpen) {
    minsUntilOpen = (startMinutes - currentMinutes + 1440) % 1440;
  }

  // Calculate minutes until scheduled closing
  let minsUntilClose = 0;
  if (isScheduledOpen) {
    minsUntilClose = (endMinutes - currentMinutes + 1440) % 1440;
  }

  // Actual store open status considering overrides & automatic schedule transitions
  let isOpen = isScheduledOpen;

  if (manualStatus === 'open') {
    // Opened early: stays open during pre-opening window (minsUntilOpen <= 60) and scheduled hours.
    // Automatically closes when scheduled closing time passes (minsUntilOpen > 60 and not in scheduled hours).
    if (isScheduledOpen || (minsUntilOpen > 0 && minsUntilOpen <= 60)) {
      isOpen = true;
    } else {
      isOpen = false;
    }
  } else if (manualStatus === 'closed') {
    if (isScheduledOpen) {
      isOpen = false; // Closed early during shift
    } else {
      isOpen = false; // Closed by schedule
    }
  }

  // 1. "Oldinroq ochish" is active ONLY when store is NOT open AND minsUntilOpen > 0 AND minsUntilOpen <= 60 (<= 1 hour before start time)
  const canEarlyOpen = !isOpen && minsUntilOpen > 0 && minsUntilOpen <= 60;

  // 2. "Oldinroq yopish" is active ONLY when store IS open AND minsUntilClose > 0 AND minsUntilClose <= 60 (<= 1 hour before end time)
  const canEarlyClose = isOpen && minsUntilClose > 0 && minsUntilClose <= 60;

  return {
    isOpen,
    isScheduledOpen,
    canEarlyOpen,
    canEarlyClose,
    hoursText,
    minsUntilOpen,
    minsUntilClose
  };
}

// Helper to check working hours status
export function isStoreOpen(hoursStr?: string, manualStatus?: 'open' | 'closed' | 'auto' | string): { isOpen: boolean; hoursText: string } {
  const details = getStoreTimingDetails(hoursStr, manualStatus);
  return { isOpen: details.isOpen, hoursText: details.hoursText };
}

interface PanoramaStoreCardProps {
  store: StoreType;
  index?: number;
  onSelectStore: (store: StoreType) => void;
}

const DEFAULT_STORE_IMAGE = 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80';

// Panorama Rotating Store Card with slow auto-slide and comfortable manual swipe (zero black-flash)
export const PanoramaStoreCard: React.FC<PanoramaStoreCardProps> = ({ store, index, onSelectStore }) => {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const validImages = React.useMemo(() => {
    const raw = (store.images || []).filter((u) => typeof u === 'string' && u.trim().length > 0 && !failedUrls[u]);
    return raw.length > 0 ? raw : [DEFAULT_STORE_IMAGE];
  }, [store.images, failedUrls]);

  const [currentImgIndex, setCurrentImgIndex] = useState(0);
  const [prevImgIndex, setPrevImgIndex] = useState<number | null>(null);
  const [slideInfo, setSlideInfo] = useState<{
    fromPrev: string;
    toPrev: string;
    fromCurr: string;
    toCurr: string;
    durationMs: number;
    easing: string;
  } | null>(null);
  const [snapBackState, setSnapBackState] = useState<{ fromOffset: number; neighborIdx: number; neighborStart: string; neighborEnd: string } | null>(null);

  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [manualInteractionTick, setManualInteractionTick] = useState(0);

  const dragStartXRef = useRef<number | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const isHorizontalSwipeRef = useRef<boolean | null>(null);
  const dragOffsetRef = useRef(0);
  const didSwipeRef = useRef(false);
  const lastTouchTimeRef = useRef(0);
  const animTimerRef = useRef<number | null>(null);
  const snapTimerRef = useRef<number | null>(null);

  const len = validImages.length;

  useEffect(() => {
    if (currentImgIndex >= len) {
      setCurrentImgIndex(0);
      setPrevImgIndex(null);
      setSlideInfo(null);
    }
  }, [len, currentImgIndex]);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
      if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
    };
  }, []);

  const triggerSlideTransition = (
    nextIdx: number,
    prevIdx: number,
    direction: 'next' | 'prev',
    startOffsetPx = 0,
    durationMs = 1200
  ) => {
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
    setSnapBackState(null);

    const isAuto = startOffsetPx === 0 && durationMs >= 1000;
    const easing = isAuto ? 'cubic-bezier(0.25, 1, 0.5, 1)' : 'cubic-bezier(0.22, 1, 0.36, 1)';

    if (direction === 'next') {
      setSlideInfo({
        fromPrev: `${startOffsetPx}px`,
        toPrev: '-100%',
        fromCurr: startOffsetPx !== 0 ? `calc(100% + ${startOffsetPx}px)` : '100%',
        toCurr: '0%',
        durationMs,
        easing
      });
    } else {
      setSlideInfo({
        fromPrev: `${startOffsetPx}px`,
        toPrev: '100%',
        fromCurr: startOffsetPx !== 0 ? `calc(-100% + ${startOffsetPx}px)` : '-100%',
        toCurr: '0%',
        durationMs,
        easing
      });
    }

    setPrevImgIndex(prevIdx);
    setCurrentImgIndex(nextIdx);

    animTimerRef.current = window.setTimeout(() => {
      setPrevImgIndex(null);
      setSlideInfo(null);
    }, durationMs);
  };

  // Auto-slide every 5s when not hovered/dragging
  useEffect(() => {
    if (len <= 1 || isHovered || isDragging) return;
    const interval = window.setInterval(() => {
      setCurrentImgIndex((prev) => {
        const next = (prev + 1) % len;
        if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
        if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
        setSnapBackState(null);
        setSlideInfo({
          fromPrev: '0%',
          toPrev: '-100%',
          fromCurr: '100%',
          toCurr: '0%',
          durationMs: 1200,
          easing: 'cubic-bezier(0.25, 1, 0.5, 1)'
        });
        setPrevImgIndex(prev);
        animTimerRef.current = window.setTimeout(() => {
          setPrevImgIndex(null);
          setSlideInfo(null);
        }, 1200);
        return next;
      });
    }, 5000);
    return () => window.clearInterval(interval);
  }, [len, isHovered, isDragging, manualInteractionTick]);

  const finishDrag = () => {
    const offset = dragOffsetRef.current;
    dragStartXRef.current = null;
    dragStartYRef.current = null;
    isHorizontalSwipeRef.current = null;
    dragOffsetRef.current = 0;
    setIsDragging(false);
    setDragOffset(0);

    if (len <= 1 || offset === 0) return;

    const threshold = 32;
    if (Math.abs(offset) >= threshold) {
      didSwipeRef.current = true;
      window.setTimeout(() => {
        didSwipeRef.current = false;
      }, 250);

      if (offset < 0) {
        const nextIdx = (currentImgIndex + 1) % len;
        triggerSlideTransition(nextIdx, currentImgIndex, 'next', offset, 380);
      } else {
        const prevIdx = (currentImgIndex - 1 + len) % len;
        triggerSlideTransition(prevIdx, currentImgIndex, 'prev', offset, 380);
      }
      setManualInteractionTick((t) => t + 1);
    } else {
      if (Math.abs(offset) > 6) {
        didSwipeRef.current = true;
        window.setTimeout(() => {
          didSwipeRef.current = false;
        }, 200);
      }
      const neighborIdx = offset < 0 ? (currentImgIndex + 1) % len : (currentImgIndex - 1 + len) % len;
      setSnapBackState({
        fromOffset: offset,
        neighborIdx,
        neighborStart: offset < 0 ? `calc(100% + ${offset}px)` : `calc(-100% + ${offset}px)`,
        neighborEnd: offset < 0 ? '100%' : '-100%'
      });
      if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = window.setTimeout(() => {
        setSnapBackState(null);
      }, 260);
    }
  };

  // Touch handlers (mobile comfortable swipe)
  const handleTouchStart = (e: React.TouchEvent) => {
    lastTouchTimeRef.current = Date.now();
    if (len <= 1) return;
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
    setPrevImgIndex(null);
    setSlideInfo(null);
    setSnapBackState(null);

    dragStartXRef.current = e.touches[0].clientX;
    dragStartYRef.current = e.touches[0].clientY;
    isHorizontalSwipeRef.current = null;
    dragOffsetRef.current = 0;
    setDragOffset(0);
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    lastTouchTimeRef.current = Date.now();
    if (len <= 1 || dragStartXRef.current === null || dragStartYRef.current === null) return;
    const dx = e.touches[0].clientX - dragStartXRef.current;
    const dy = e.touches[0].clientY - dragStartYRef.current;

    if (isHorizontalSwipeRef.current === null) {
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        if (Math.abs(dx) >= Math.abs(dy)) {
          isHorizontalSwipeRef.current = true;
        } else {
          isHorizontalSwipeRef.current = false;
          setIsDragging(false);
          setDragOffset(0);
          dragOffsetRef.current = 0;
          return;
        }
      } else {
        return;
      }
    }

    if (isHorizontalSwipeRef.current) {
      dragOffsetRef.current = dx;
      setDragOffset(dx);
      if (Math.abs(dx) > 8) {
        didSwipeRef.current = true;
      }
    }
  };

  const handleTouchEnd = () => {
    lastTouchTimeRef.current = Date.now();
    setIsHovered(false);
    if (isDragging) {
      finishDrag();
    }
  };

  // Mouse drag handlers (desktop comfortable drag)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (len <= 1 || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    if (snapTimerRef.current) window.clearTimeout(snapTimerRef.current);
    setPrevImgIndex(null);
    setSlideInfo(null);
    setSnapBackState(null);

    dragStartXRef.current = e.clientX;
    dragStartYRef.current = e.clientY;
    isHorizontalSwipeRef.current = true;
    dragOffsetRef.current = 0;
    setDragOffset(0);
    setIsDragging(true);

    const onWindowMouseMove = (ev: MouseEvent) => {
      if (dragStartXRef.current === null) return;
      const dx = ev.clientX - dragStartXRef.current;
      dragOffsetRef.current = dx;
      setDragOffset(dx);
      if (Math.abs(dx) > 6) {
        didSwipeRef.current = true;
      }
    };

    const onWindowMouseUp = () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      finishDrag();
    };

    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
  };

  const { isOpen, hoursText } = isStoreOpen(store.hours, store.manualStatus);

  return (
    <div
      onClick={() => {
        if (didSwipeRef.current) {
          didSwipeRef.current = false;
          return;
        }
        onSelectStore(store);
      }}
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: 14,
        overflow: 'hidden',
        cursor: 'pointer',
        transition: 'all 0.25s ease',
        boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        position: 'relative'
      }}
      className="store-panorama-card hover-card"
    >
      {/* Panorama Image Carousel Box (16:9 Format) with manual swipe & slow auto-slide */}
      <div
        onMouseEnter={() => {
          if (Date.now() - lastTouchTimeRef.current > 500) setIsHovered(true);
        }}
        onMouseLeave={() => setIsHovered(false)}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onMouseDown={handleMouseDown}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 9',
          background: '#e2e8f0',
          overflow: 'hidden',
          userSelect: 'none',
          touchAction: 'pan-y',
          cursor: len > 1 ? (isDragging ? 'grabbing' : 'grab') : 'pointer'
        }}
      >
        {/* Keep all images mounted so base64/decoded images never flash black during slide */}
        {validImages.map((imgUrl, idx) => {
          const isCurrent = idx === currentImgIndex;
          const isPrev = idx === prevImgIndex && prevImgIndex !== currentImgIndex;
          const nextNeighborIdx = (currentImgIndex + 1) % len;
          const prevNeighborIdx = (currentImgIndex - 1 + len) % len;

          let transform = 'translateX(100%)';
          let zIndex = 0;
          let opacity = 0;
          let animation: string | undefined = undefined;
          const cssVars: Record<string, string> = {};

          if (isDragging && dragOffset !== 0) {
            if (isCurrent) {
              zIndex = 2;
              opacity = 1;
              transform = `translateX(${dragOffset}px)`;
            } else if (dragOffset < 0 && idx === nextNeighborIdx) {
              zIndex = 2;
              opacity = 1;
              transform = `translateX(calc(100% + ${dragOffset}px))`;
            } else if (dragOffset > 0 && idx === prevNeighborIdx) {
              zIndex = 2;
              opacity = 1;
              transform = `translateX(calc(-100% + ${dragOffset}px))`;
            }
          } else if (snapBackState) {
            if (isCurrent) {
              zIndex = 2;
              opacity = 1;
              transform = 'translateX(0%)';
              cssVars['--slide-from'] = `${snapBackState.fromOffset}px`;
              cssVars['--slide-to'] = '0%';
              animation = 'storeImgSlideCustom 250ms cubic-bezier(0.22, 1, 0.36, 1) forwards';
            } else if (idx === snapBackState.neighborIdx) {
              zIndex = 1;
              opacity = 1;
              transform = `translateX(${snapBackState.neighborEnd})`;
              cssVars['--slide-from'] = snapBackState.neighborStart;
              cssVars['--slide-to'] = snapBackState.neighborEnd;
              animation = 'storeImgSlideCustom 250ms cubic-bezier(0.22, 1, 0.36, 1) forwards';
            }
          } else if (isCurrent) {
            zIndex = 2;
            opacity = 1;
            transform = 'translateX(0%)';
            if (isPrev === false && prevImgIndex !== null && prevImgIndex !== currentImgIndex && slideInfo) {
              cssVars['--slide-from'] = slideInfo.fromCurr;
              cssVars['--slide-to'] = slideInfo.toCurr;
              animation = `storeImgSlideCustom ${slideInfo.durationMs}ms ${slideInfo.easing} forwards`;
            }
          } else if (isPrev && slideInfo) {
            zIndex = 1;
            opacity = 1;
            transform = `translateX(${slideInfo.toPrev})`;
            cssVars['--slide-from'] = slideInfo.fromPrev;
            cssVars['--slide-to'] = slideInfo.toPrev;
            animation = `storeImgSlideCustom ${slideInfo.durationMs}ms ${slideInfo.easing} forwards`;
          }

          return (
            <img
              key={`${store.id || store.name}-img-${idx}`}
              src={imgUrl}
              alt={store.name}
              decoding="async"
              draggable={false}
              onError={() => {
                if (imgUrl !== DEFAULT_STORE_IMAGE) {
                  setFailedUrls((prev) => (prev[imgUrl] ? prev : { ...prev, [imgUrl]: true }));
                }
              }}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                filter: isOpen ? 'none' : 'grayscale(60%) brightness(80%)',
                transform,
                opacity,
                animation,
                willChange: 'transform',
                zIndex,
                pointerEvents: 'none',
                ...cssVars
              } as React.CSSProperties}
            />
          );
        })}

        {/* Top-Left Sequence Number Badge */}
        {index !== undefined && (
          <div
            style={{
              position: 'absolute',
              top: 6,
              left: 6,
              background: 'rgba(15, 23, 42, 0.85)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: 11,
              minWidth: 22,
              height: 22,
              padding: '0 6px',
              borderRadius: 6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              zIndex: 5
            }}
          >
            {index}
          </div>
        )}

        {/* Corner Badges: Working hours & status */}
        <div style={{ position: 'absolute', top: 6, right: 6, display: 'flex', alignItems: 'center', gap: 4, zIndex: 5 }}>
          <span style={{
            background: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(4px)',
            color: '#ffffff',
            padding: '2px 6px',
            borderRadius: 10,
            fontSize: 10,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 3
          }}>
            <Clock size={11} color="#38bdf8" /> {hoursText}
          </span>
          <span style={{
            background: isOpen ? 'rgba(16, 185, 129, 0.92)' : 'rgba(239, 68, 68, 0.92)',
            color: '#ffffff',
            padding: '2px 6px',
            borderRadius: 10,
            fontSize: 10,
            fontWeight: 800,
            boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: 2
          }}>
            {isOpen ? '🟢 Ochiq' : '🔒 Yopiq'}
          </span>
        </div>

        {/* Bottom-Left Overlay: Store Name directly on image (no dark backdrop gradient, soft text shadow only) */}
        <div style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          padding: '8px 10px',
          background: 'transparent',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          zIndex: 6,
          pointerEvents: 'none'
        }}>
          <h3 style={{
            fontSize: 18,
            fontWeight: 800,
            color: '#ffffff',
            margin: 0,
            textShadow: '0 2px 8px rgba(0,0,0,0.6), 0 1px 2px rgba(0,0,0,0.45)',
            maxWidth: '85%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            lineHeight: 1.25,
            letterSpacing: '-0.01em'
          }}>
            {store.name}
          </h3>
        </div>

        {/* Rotation indicator dots at bottom-right (clickable) */}
        {len > 1 && (
          <div style={{ position: 'absolute', bottom: 8, right: 8, display: 'flex', gap: 4, zIndex: 10 }}>
            {validImages.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Rasm ${idx + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (idx === currentImgIndex) return;
                  const dir = idx > currentImgIndex ? 'next' : 'prev';
                  triggerSlideTransition(idx, currentImgIndex, dir, 0, 420);
                  setManualInteractionTick((t) => t + 1);
                }}
                style={{
                  width: currentImgIndex === idx ? 14 : 6,
                  height: 6,
                  padding: 0,
                  border: 'none',
                  borderRadius: 3,
                  background: currentImgIndex === idx ? '#38bdf8' : 'rgba(255,255,255,0.8)',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.45)',
                  transition: 'all 0.3s ease',
                  cursor: 'pointer'
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Info Body (Light Theme - Store Description) */}
      <div style={{ padding: '6px 10px 8px 10px', background: '#ffffff' }}>
        <p style={{ fontSize: 11, color: '#64748b', margin: 0, display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.3 }}>
          {store.description || "Do'konlar va mahsulotlar servisi"}
        </p>
      </div>
    </div>
  );
};

interface StoresSectionProps {
  dbStores: StoreType[];
  selectedStoreId: string | null;
  onSelectStore: (storeId: string | null) => void;
}

export const StoresSection: React.FC<StoresSectionProps> = ({
  dbStores,
  onSelectStore,
}) => {
  const { user } = useAuth();
  const [storeSearchQuery, setStoreSearchQuery] = useState('');
  const [closedStoreModal, setClosedStoreModal] = useState<StoreType | null>(null);
  const [authRequiredModal, setAuthRequiredModal] = useState<StoreType | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [indicatorCounts, setIndicatorCounts] = useState<{ products: number; users: number }>({ products: 0, users: 0 });
  const [, setTimeTick] = useState(Date.now());

  // Re-evaluate schedule every 10 seconds in real-time
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeTick(Date.now());
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user) {
      // Load products count
      getProducts().then(prods => {
        setIndicatorCounts(prev => ({
          ...prev,
          products: prods ? prods.length : 0
        }));
      }).catch(err => console.error("Error loading products count:", err));

      // Real-time user profiles count
      const unsub = subscribeUserProfiles((users) => {
        setIndicatorCounts(prev => ({
          ...prev,
          users: users ? users.length : 0
        }));
      });

      return () => {
        if (unsub) unsub();
      };
    }
  }, [user]);

  // Combine loaded dbStores with defaultStoresList ensuring unique IDs
  const combinedStores = [...dbStores];
  defaultStoresList.forEach(ds => {
    if (!combinedStores.some(s => s.id === ds.id || s.name.toLowerCase() === ds.name.toLowerCase())) {
      combinedStores.push(ds);
    }
  });

  // Sort stores by sortOrder set by Admin (ascending 1, 2, 3...)
  combinedStores.sort((a, b) => {
    const orderA = a.sortOrder !== undefined ? a.sortOrder : 999;
    const orderB = b.sortOrder !== undefined ? b.sortOrder : 999;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name);
  });

  const filteredStores = combinedStores.filter(store => {
    // Agar do'kon majburlab yopilgan bo'lsa mijozlarga (login/nologin) mutlaqo ko'rinmaydi
    if (store.isForceClosed) return false;
    if (storeSearchQuery.trim()) {
      const q = storeSearchQuery.toLowerCase();
      return store.name.toLowerCase().includes(q) || (store.address || '').toLowerCase().includes(q);
    }
    return true;
  });

  const handleCardClick = (store: StoreType) => {
    if (!user) {
      // User is NOT logged in -> Show Auth Required Announcement Modal
      setAuthRequiredModal(store);
      return;
    }

    const { isOpen } = isStoreOpen(store.hours, store.manualStatus);
    if (!isOpen) {
      // Store is closed right now -> Show closed store alert modal
      setClosedStoreModal(store);
    } else {
      if (store.id) {
        onSelectStore(store.id);
      }
    }
  };

  return (
    <div style={{ padding: '8px 0 6px 0', background: '#ffffff', color: '#0f172a' }}>
      <div className="container">
        {/* Stat Indicators (Shown ONLY for No-Login / Guest View) */}
        {!user && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 6,
            marginBottom: 8
          }}>
            <div style={{
              background: '#f0f9ff',
              border: '1px solid #bae6fd',
              borderRadius: 10,
              padding: '6px 4px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#0369a1' }}>Do'konlar soni</span>
              <span style={{ fontSize: 14, fontWeight: 800, color: '#0284c7', marginTop: 1 }}>{combinedStores.length} ta</span>
            </div>

            <div style={{
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: 10,
              padding: '6px 4px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#15803d' }}>Mahsulotlar soni</span>
              <span style={{ fontSize: 14, fontWeight: 800, color: '#16a34a', marginTop: 1 }}>{indicatorCounts.products} ta</span>
            </div>

            <div style={{
              background: '#faf5ff',
              border: '1px solid #e9d5ff',
              borderRadius: 10,
              padding: '6px 4px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#6b21a8' }}>Ro'yxatdan o'tganlar</span>
              <span style={{ fontSize: 14, fontWeight: 800, color: '#9333ea', marginTop: 1 }}>{indicatorCounts.users} ta</span>
            </div>
          </div>
        )}

        {/* Simplified Single-Row Search Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 8
        }}>
          <div style={{ position: 'relative', width: '100%' }}>
            <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Restoran yoki do'kon nomi..."
              value={storeSearchQuery}
              onChange={e => setStoreSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 12px 6px 32px',
                borderRadius: 8,
                background: '#f8fafc',
                border: '1.5px solid #cbd5e1',
                color: '#0f172a',
                fontSize: 12,
                fontWeight: 600,
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
          </div>
        </div>

        {/* Panorama Stores Grid (Light Theme) */}
        {filteredStores.length === 0 ? (
          <div style={{ background: '#f8fafc', border: '2px dashed #cbd5e1', borderRadius: 16, padding: '30px 16px', textAlign: 'center', color: '#64748b' }}>
            <Store size={36} style={{ opacity: 0.4, marginBottom: 8 }} />
            <div style={{ fontSize: 14, fontWeight: 700 }}>Hech qanday do'kon topilmadi</div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
            {filteredStores.map((store, idx) => (
              <PanoramaStoreCard
                key={store.id}
                store={store}
                index={idx + 1}
                onSelectStore={handleCardClick}
              />
            ))}
          </div>
        )}

      </div>

      {/* TEMPORARILY CLOSED ANNOUNCEMENT POPUP MODAL */}
      {closedStoreModal && (
        <div className="modal-overlay" style={{ zIndex: 9999, background: 'rgba(15,23,42,0.7)', backdropFilter: 'blur(6px)' }}>
          <div className="modal" style={{ maxWidth: 440, width: '90%', padding: 28, borderRadius: 24, background: '#ffffff', textAlign: 'center', boxShadow: '0 20px 50px rgba(0,0,0,0.3)', border: '1px solid #e2e8f0' }}>
            
            <button
              onClick={() => setClosedStoreModal(null)}
              style={{ position: 'absolute', top: 16, right: 16, background: '#f1f5f9', border: 'none', width: 32, height: 32, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#64748b' }}
            >
              <X size={18} />
            </button>

            {/* Icon */}
            <div style={{ width: 72, height: 72, borderRadius: 36, background: '#fee2e2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto' }}>
              <Lock size={36} />
            </div>

            <h3 style={{ fontSize: 22, fontWeight: 900, color: '#0f172a', margin: '0 0 8px 0' }}>
              Vaqtincha Yopiq!
            </h3>

            <p style={{ fontSize: 16, fontWeight: 700, color: '#ef4444', margin: '0 0 12px 0' }}>
              "{closedStoreModal.name}" hozirda ishlamaydi
            </p>

            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 16, padding: 14, marginBottom: 20 }}>
              <div style={{ fontSize: 13, color: '#64748b', marginBottom: 4 }}>Ushbu do'konning ish vaqti:</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <Clock size={18} /> {closedStoreModal.hours || '08:00 - 23:00'}
              </div>
            </div>

            <p style={{ fontSize: 13, color: '#64748b', marginBottom: 24, lineHeight: 1.5 }}>
              Hozirgi vaqt do'konning ish vaqtiga mos kelmaydi. Ish vaqti boshlangach ushbu do'kondan buyurtma berishingiz mumkin.
            </p>

            <button
              onClick={() => setClosedStoreModal(null)}
              style={{
                width: '100%',
                padding: '14px',
                borderRadius: 14,
                background: '#0f172a',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: 15,
                border: 'none',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(15,23,42,0.2)'
              }}
            >
              Tushundim
            </button>

          </div>
        </div>
      )}

      {/* AUTH REQUIRED ANNOUNCEMENT POPUP MODAL */}
      {authRequiredModal && (
        <div className="modal-overlay" style={{ zIndex: 9999, background: 'rgba(15,23,42,0.75)', backdropFilter: 'blur(8px)' }}>
          <div className="modal" style={{ maxWidth: 460, width: '90%', padding: 32, borderRadius: 24, background: '#ffffff', textAlign: 'center', boxShadow: '0 25px 60px rgba(0,0,0,0.3)', border: '1px solid #e2e8f0', position: 'relative' }}>
            
            <button
              onClick={() => setAuthRequiredModal(null)}
              style={{ position: 'absolute', top: 16, right: 16, background: '#f1f5f9', border: 'none', width: 32, height: 32, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#64748b' }}
            >
              <X size={18} />
            </button>

            {/* Icon */}
            <div style={{ width: 68, height: 68, borderRadius: 34, background: 'linear-gradient(135deg, #0284c7, #2563eb)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '8px auto 20px auto', boxShadow: '0 8px 20px rgba(2,132,199,0.25)' }}>
              <Store size={34} />
            </div>

            <p style={{ fontSize: 18, fontWeight: 700, color: '#0f172a', lineHeight: 1.5, margin: '0 0 24px 0' }}>
              Mahsulotlarni ko'rish va buyurtma berish uchun, profilga kiring, agar sizda profil bo'lmasa Ro'yxatdan o'ting!
            </p>

            {/* Action Buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button
                onClick={() => {
                  setAuthRequiredModal(null);
                  setShowLoginModal(true);
                }}
                style={{
                  width: '100%',
                  padding: '14px',
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: 15,
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  boxShadow: '0 4px 14px rgba(2,132,199,0.3)'
                }}
              >
                <LogIn size={18} /> Kirish (Login)
              </button>

              <button
                onClick={() => {
                  setAuthRequiredModal(null);
                  setShowRegisterModal(true);
                }}
                style={{
                  width: '100%',
                  padding: '14px',
                  borderRadius: 14,
                  background: '#f1f5f9',
                  color: '#0f172a',
                  fontWeight: 800,
                  fontSize: 15,
                  border: '1px solid #cbd5e1',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8
                }}
              >
                <UserPlus size={18} /> Ro'yxatdan o'tish (Sign Up)
              </button>
            </div>

          </div>
        </div>
      )}

      {/* LOGIN MODAL */}
      {showLoginModal && (
        <LoginModal
          onClose={() => setShowLoginModal(false)}
          onOpenRegister={() => {
            setShowLoginModal(false);
            setShowRegisterModal(true);
          }}
        />
      )}

      {/* REGISTER MODAL */}
      {showRegisterModal && (
        <RegisterModal
          onClose={() => setShowRegisterModal(false)}
          onOpenLogin={() => {
            setShowRegisterModal(false);
            setShowLoginModal(true);
          }}
        />
      )}

    </div>
  );
};

export default StoresSection;

