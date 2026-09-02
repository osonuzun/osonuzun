import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronRight, Check } from 'lucide-react';

interface SlideToConfirmProps {
  onConfirm: () => Promise<void> | void;
  text: string;
  icon?: React.ReactNode;
  confirmedText?: string;
  disabled?: boolean;
  themeColor?: 'amber' | 'blue' | 'emerald' | 'purple' | 'red';
  className?: string;
}

const THEME_STYLES = {
  amber: {
    trackBg: 'linear-gradient(135deg, #fef3c7, #fde68a)',
    trackBorder: '#f59e0b',
    fillBg: 'linear-gradient(90deg, #f59e0b, #d97706)',
    knobBg: 'linear-gradient(135deg, #f59e0b, #d97706)',
    knobColor: '#ffffff',
    knobShadow: '0 4px 12px rgba(245, 158, 11, 0.45)',
    textColor: '#92400e',
    glowColor: 'rgba(245, 158, 11, 0.25)',
  },
  blue: {
    trackBg: 'linear-gradient(135deg, #e0f2fe, #bae6fd)',
    trackBorder: '#0284c7',
    fillBg: 'linear-gradient(90deg, #0284c7, #2563eb)',
    knobBg: 'linear-gradient(135deg, #0284c7, #2563eb)',
    knobColor: '#ffffff',
    knobShadow: '0 4px 12px rgba(2, 132, 199, 0.45)',
    textColor: '#0369a1',
    glowColor: 'rgba(2, 132, 199, 0.25)',
  },
  emerald: {
    trackBg: 'linear-gradient(135deg, #dcfce7, #bbf7d0)',
    trackBorder: '#16a34a',
    fillBg: 'linear-gradient(90deg, #16a34a, #15803d)',
    knobBg: 'linear-gradient(135deg, #16a34a, #15803d)',
    knobColor: '#ffffff',
    knobShadow: '0 4px 12px rgba(22, 163, 74, 0.45)',
    textColor: '#166534',
    glowColor: 'rgba(22, 163, 74, 0.25)',
  },
  purple: {
    trackBg: 'linear-gradient(135deg, #f3e8ff, #e9d5ff)',
    trackBorder: '#9333ea',
    fillBg: 'linear-gradient(90deg, #9333ea, #7e22ce)',
    knobBg: 'linear-gradient(135deg, #9333ea, #7e22ce)',
    knobColor: '#ffffff',
    knobShadow: '0 4px 12px rgba(147, 51, 234, 0.45)',
    textColor: '#6b21a8',
    glowColor: 'rgba(147, 51, 234, 0.25)',
  },
  red: {
    trackBg: 'linear-gradient(135deg, #fee2e2, #fecaca)',
    trackBorder: '#ef4444',
    fillBg: 'linear-gradient(90deg, #ef4444, #dc2626)',
    knobBg: 'linear-gradient(135deg, #ef4444, #dc2626)',
    knobColor: '#ffffff',
    knobShadow: '0 4px 12px rgba(239, 68, 68, 0.45)',
    textColor: '#991b1b',
    glowColor: 'rgba(239, 68, 68, 0.25)',
  },
};

export const SlideToConfirm: React.FC<SlideToConfirmProps> = ({
  onConfirm,
  text,
  icon,
  confirmedText = 'Tasdiqlandi ✓',
  disabled = false,
  themeColor = 'emerald',
  className = '',
}) => {
  const [dragProgress, setDragProgress] = useState(0); // 0 to 1
  const [isDragging, setIsDragging] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef<number>(0);
  const knobWidth = 48;

  const theme = THEME_STYLES[themeColor] || THEME_STYLES.emerald;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || isConfirmed || isLoading) return;
    setIsDragging(true);
    startXRef.current = e.clientX;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || disabled || isConfirmed || isLoading) return;
    if (!trackRef.current) return;

    const trackWidth = trackRef.current.clientWidth;
    const maxSlide = trackWidth - knobWidth;
    if (maxSlide <= 0) return;

    const deltaX = e.clientX - startXRef.current;
    const clampedDelta = Math.max(0, Math.min(deltaX, maxSlide));
    const progress = clampedDelta / maxSlide;
    setDragProgress(progress);
  };

  const finalizeConfirm = useCallback(async () => {
    setIsConfirmed(true);
    setIsLoading(true);
    setDragProgress(1);

    // Haptic feedback if available on device
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(60);
      }
    } catch {
      // Ignore vibration error
    }

    try {
      await onConfirm();
    } finally {
      setIsLoading(false);
      // Reset after a brief completion display
      setTimeout(() => {
        setIsConfirmed(false);
        setDragProgress(0);
      }, 1000);
    }
  }, [onConfirm]);

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    // Trigger threshold (75%)
    if (dragProgress >= 0.75) {
      finalizeConfirm();
    } else {
      // Snap back smoothly
      setDragProgress(0);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    setDragProgress(0);
  };

  const trackWidth = trackRef.current?.clientWidth || 280;
  const maxSlide = Math.max(0, trackWidth - knobWidth);
  const currentOffset = dragProgress * maxSlide;

  return (
    <div
      ref={trackRef}
      className={className}
      style={{
        position: 'relative',
        width: '100%',
        height: 52,
        borderRadius: 14,
        background: disabled ? '#f1f5f9' : theme.trackBg,
        border: disabled ? '1.5px solid #cbd5e1' : `1.5px solid ${theme.trackBorder}`,
        boxShadow: disabled ? 'none' : `0 3px 12px ${theme.glowColor}`,
        overflow: 'hidden',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        touchAction: 'none',
        display: 'flex',
        alignItems: 'center',
        opacity: disabled ? 0.6 : 1,
        transition: isDragging ? 'none' : 'background 0.2s ease, border-color 0.2s ease',
      }}
    >
      {/* Dynamic Fill bar behind thumb */}
      {!disabled && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: currentOffset + knobWidth,
            background: theme.fillBg,
            opacity: isConfirmed ? 1 : 0.85,
            transition: isDragging ? 'none' : 'width 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)',
            zIndex: 1,
          }}
        />
      )}

      {/* Background Center Label */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingLeft: knobWidth + 4,
          paddingRight: 14,
          zIndex: 2,
          pointerEvents: 'none',
          textAlign: 'center',
        }}
      >
        <span
          style={{
            fontSize: 12.5,
            fontWeight: 800,
            color: isConfirmed || dragProgress > 0.45 ? '#ffffff' : disabled ? '#94a3b8' : theme.textColor,
            letterSpacing: '0.2px',
            lineHeight: 1.25,
            transition: 'color 0.15s ease',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          {isConfirmed ? (
            <>
              <Check size={16} /> {confirmedText}
            </>
          ) : (
            <>
              <span>{text}</span>
              {!disabled && (
                <span
                  style={{
                    opacity: 0.75,
                    fontSize: 11,
                    fontWeight: 700,
                    animation: isDragging ? 'none' : 'pulse 1.5s infinite',
                  }}
                >
                  ➔
                </span>
              )}
            </>
          )}
        </span>
      </div>

      {/* Draggable Knob */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        style={{
          position: 'absolute',
          left: 2,
          top: 2,
          bottom: 2,
          width: knobWidth - 4,
          borderRadius: 12,
          background: disabled ? '#cbd5e1' : isConfirmed ? '#ffffff' : theme.knobBg,
          color: disabled ? '#94a3b8' : isConfirmed ? theme.textColor : theme.knobColor,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: disabled ? 'not-allowed' : isDragging ? 'grabbing' : 'grab',
          boxShadow: disabled ? 'none' : theme.knobShadow,
          transform: `translateX(${currentOffset}px)`,
          transition: isDragging ? 'none' : 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), background 0.2s ease',
          zIndex: 3,
          touchAction: 'none',
        }}
      >
        {isConfirmed ? (
          <Check size={20} />
        ) : icon ? (
          icon
        ) : (
          <ChevronRight size={22} strokeWidth={2.8} />
        )}
      </div>
    </div>
  );
};
