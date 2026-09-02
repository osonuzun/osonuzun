/**
 * Audio Alert Utility for new order and chat notifications
 * Ensures browser autoplay policy is unlocked on first user interaction
 * and plays crisp, multi-tone chime alerts reliably.
 */

let sharedAudioCtx: AudioContext | null = null;
let masterGainNode: GainNode | null = null;
let isAudioUnlocked = false;
let activeSoundInterval: any = null;
let activeSoundTimeout: any = null;

// Auto-unlock AudioContext on first user gesture anywhere on the page
export const setupAudioUnlockListener = () => {
  if (typeof window === 'undefined') return;

  const unlock = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        if (!sharedAudioCtx) {
          sharedAudioCtx = new AudioCtx();
        }
        if (sharedAudioCtx.state === 'suspended') {
          sharedAudioCtx.resume().then(() => {
            isAudioUnlocked = true;
          }).catch(() => {});
        } else {
          isAudioUnlocked = true;
        }
      }
    } catch (e) {
      console.warn('Audio unlock error:', e);
    }
  };

  const events = ['click', 'touchstart', 'keydown', 'pointerdown'];
  const handler = () => {
    unlock();
    events.forEach(evt => window.removeEventListener(evt, handler));
  };

  events.forEach(evt => window.addEventListener(evt, handler, { passive: true, once: false }));
};

// Initialize unlock listener immediately
if (typeof window !== 'undefined') {
  setupAudioUnlockListener();
}

/**
 * Stop any ongoing order notification sound immediately
 */
export const stopOrderNotificationSound = () => {
  if (activeSoundInterval) {
    clearInterval(activeSoundInterval);
    activeSoundInterval = null;
  }
  if (activeSoundTimeout) {
    clearTimeout(activeSoundTimeout);
    activeSoundTimeout = null;
  }
  try {
    if (masterGainNode && sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
      masterGainNode.gain.setValueAtTime(0, sharedAudioCtx.currentTime);
    }
    if (sharedAudioCtx && sharedAudioCtx.state === 'running') {
      sharedAudioCtx.suspend().catch(() => {});
    }
  } catch (e) {
    console.warn('Audio stop warning:', e);
  }
};

/**
 * Play a crisp, pleasant chime for new orders (Cash and Card)
 * Plays up to 30 seconds or until stopOrderNotificationSound is called.
 */
export const playOrderNotificationSound = (durationSeconds: number = 30) => {
  try {
    stopOrderNotificationSound();

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }

    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    // Create fresh master gain
    masterGainNode = ctx.createGain();
    masterGainNode.gain.setValueAtTime(1, ctx.currentTime);
    masterGainNode.connect(ctx.destination);

    const playChimeBurst = () => {
      if (!ctx || ctx.state === 'closed' || !masterGainNode) return;
      try {
        const t = ctx.currentTime;

        // Note 1: Bright Sine chime (880 Hz -> 1320 Hz)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(880, t);
        osc1.frequency.exponentialRampToValueAtTime(1320, t + 0.18);
        gain1.gain.setValueAtTime(0.4, t);
        gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc1.connect(gain1);
        gain1.connect(masterGainNode);
        osc1.start(t);
        osc1.stop(t + 0.35);

        // Note 2: Harmonic Triangle bell (1760 Hz / A6)
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(1760, t + 0.12);
        gain2.gain.setValueAtTime(0.35, t + 0.12);
        gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc2.connect(gain2);
        gain2.connect(masterGainNode);
        osc2.start(t + 0.12);
        osc2.stop(t + 0.55);

        // Note 3: Rich Warm Sub-bell (587 Hz / D5)
        const osc3 = ctx.createOscillator();
        const gain3 = ctx.createGain();
        osc3.type = 'sine';
        osc3.frequency.setValueAtTime(587.33, t + 0.22);
        gain3.gain.setValueAtTime(0.25, t + 0.22);
        gain3.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
        osc3.connect(gain3);
        gain3.connect(masterGainNode);
        osc3.start(t + 0.22);
        osc3.stop(t + 0.65);
      } catch (err) {
        console.warn('Burst audio error:', err);
      }
    };

    // Play first burst immediately
    playChimeBurst();

    // Repeat every 1.5 seconds if duration is longer than 2s
    if (durationSeconds > 2) {
      activeSoundInterval = setInterval(() => {
        playChimeBurst();
      }, 1500);

      activeSoundTimeout = setTimeout(() => {
        stopOrderNotificationSound();
      }, durationSeconds * 1000);
    }
  } catch (err) {
    console.error('Order notification audio playback error:', err);
  }
};
