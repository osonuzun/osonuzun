import React, { useState, useEffect, useRef } from 'react';
import { Download, X, Smartphone, Share2, PlusSquare } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWAInstallPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showIOSModal, setShowIOSModal] = useState(false);

  // Swipe-to-dismiss states
  const touchStartX = useRef<number | null>(null);
  const touchCurrentX = useRef<number | null>(null);
  const [swipeOffset, setSwipeOffset] = useState(0);

  useEffect(() => {
    // 1. Check if already installed & running standalone
    const isStandaloneMode =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsStandalone(isStandaloneMode);
    if (isStandaloneMode) return;

    // 2. Check if user dismissed prompt recently (within 3 days)
    const lastDismissed = localStorage.getItem('uzunshop_install_dismissed');
    if (lastDismissed) {
      const daysSince = (Date.now() - parseInt(lastDismissed, 10)) / (1000 * 60 * 60 * 24);
      if (daysSince < 3) return;
    }

    // 3. Detect iOS device
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent) && !(window as unknown as { MSStream?: unknown }).MSStream;
    setIsIOS(isIosDevice);

    // 4. Handle Android / Desktop Chrome install event
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Sayt ravon ochilib bo'lgandan keyin (3 soniya o'tgach) muloyim xabarnoma ko'rsatish
      setTimeout(() => setShowPrompt(true), 3000);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // If iOS and not standalone, show prompt after 3.5 seconds
    if (isIosDevice && !isStandaloneMode) {
      const timer = setTimeout(() => setShowPrompt(true), 3500);
      return () => clearTimeout(timer);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (isIOS) {
      setShowIOSModal(true);
      return;
    }

    if (!deferredPrompt) {
      // Fallback for non-supported browsers
      alert("Ilovani brauzeringizning '...' (menyusi) orqali 'Bosh ekranga o'rnatish' tugmasi bilan o'rnatishingiz mumkin.");
      handleDismiss();
      return;
    }

    try {
      await deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;
      if (choiceResult.outcome === 'accepted') {
        setShowPrompt(false);
        setDeferredPrompt(null);
      } else {
        handleDismiss();
      }
    } catch (err) {
      console.warn('Install prompt error:', err);
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    localStorage.setItem('uzunshop_install_dismissed', Date.now().toString());
  };

  // Touch Swipe Handlers for mobile swipe-to-dismiss
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchCurrentX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    touchCurrentX.current = e.touches[0].clientX;
    const diff = touchCurrentX.current - touchStartX.current;
    // Allow dragging right or left
    setSwipeOffset(diff);
  };

  const handleTouchEnd = () => {
    if (Math.abs(swipeOffset) > 100) {
      // Swiped far enough -> dismiss
      handleDismiss();
    }
    setSwipeOffset(0);
    touchStartX.current = null;
    touchCurrentX.current = null;
  };

  if (isStandalone || (!showPrompt && !showIOSModal)) {
    return null;
  }

  return (
    <>
      {/* Soddalashtirilgan, ravon va ixcham ilova o'rnatish xabarnomasi */}
      {showPrompt && (
        <div
          id="pwa-install-notification"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          style={{
            position: 'fixed',
            top: 'calc(16px + env(safe-area-inset-top, 0px))',
            left: '50%',
            transform: `translateX(calc(-50% + ${swipeOffset}px))`,
            opacity: Math.max(0, 1 - Math.abs(swipeOffset) / 200),
            transition: swipeOffset === 0 ? 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
            zIndex: 99999,
            width: 'calc(100% - 24px)',
            maxWidth: '420px',
            pointerEvents: 'auto',
          }}
        >
          <div
            style={{
              background: '#0f172a',
              color: '#ffffff',
              borderRadius: '16px',
              padding: '12px 14px',
              boxShadow: '0 12px 36px -6px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(56, 189, 248, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
            }}
          >
            {/* Matn va ikonka */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'rgba(2, 132, 199, 0.25)',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  color: '#38bdf8',
                }}
              >
                <Smartphone size={20} strokeWidth={2.2} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#f8fafc', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Ilovani o'rnatasizmi?
                </div>
                <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Tezkor va qulay foydalanish uchun
                </div>
              </div>
            </div>

            {/* Tugmalar: HA (O'rnatish) va YO'Q */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
              <button
                id="btn-install-pwa-yes"
                onClick={handleInstallClick}
                style={{
                  background: 'linear-gradient(135deg, #0284c7 0%, #0ea5e9 100%)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '7px 12px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  boxShadow: '0 2px 8px rgba(2, 132, 199, 0.4)',
                  whiteSpace: 'nowrap',
                }}
              >
                <Download size={14} strokeWidth={2.5} />
                <span>O'rnatish</span>
              </button>

              <button
                id="btn-install-pwa-no"
                onClick={handleDismiss}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: '#94a3b8',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '10px',
                  padding: '7px 9px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title="Yo'q"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iOS Safari uchun ixcham 2-qadamli o'rnatish oynasi */}
      {showIOSModal && (
        <div
          id="pwa-ios-modal"
          onClick={() => setShowIOSModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100000,
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#0f172a',
              border: '1px solid #1e293b',
              borderRadius: '24px',
              padding: '20px',
              maxWidth: '340px',
              width: '100%',
              color: '#ffffff',
              boxShadow: '0 20px 40px rgba(0,0,0,0.5)',
              position: 'relative',
            }}
          >
            <button
              onClick={() => setShowIOSModal(false)}
              style={{
                position: 'absolute',
                top: '14px',
                right: '14px',
                background: 'rgba(255,255,255,0.1)',
                border: 'none',
                color: '#94a3b8',
                borderRadius: '50%',
                width: '28px',
                height: '28px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>

            <div style={{ fontWeight: 800, fontSize: '16px', color: '#f8fafc', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Smartphone size={20} color="#38bdf8" />
              <span>Ilovani o'rnatish (iPhone)</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px', color: '#cbd5e1' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: '#1e293b', padding: '10px 12px', borderRadius: '12px' }}>
                <div style={{ background: '#0284c7', color: '#fff', width: '22px', height: '22px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 800, flexShrink: 0 }}>
                  1
                </div>
                <div>
                  Brauzer pastidagi <b style={{ color: '#38bdf8' }}>Ulashish (Share)</b> <Share2 size={13} style={{ display: 'inline', verticalAlign: 'middle' }} /> tugmasini bosing
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: '#1e293b', padding: '10px 12px', borderRadius: '12px' }}>
                <div style={{ background: '#0284c7', color: '#fff', width: '22px', height: '22px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 800, flexShrink: 0 }}>
                  2
                </div>
                <div>
                  Menyudan <b style={{ color: '#38bdf8' }}>"Bosh ekranga qo'shish"</b> <PlusSquare size={13} style={{ display: 'inline', verticalAlign: 'middle' }} /> ni tanlang
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowIOSModal(false)}
              style={{
                width: '100%',
                marginTop: '16px',
                background: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '12px',
                padding: '10px',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Tushundim
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default PWAInstallPrompt;
