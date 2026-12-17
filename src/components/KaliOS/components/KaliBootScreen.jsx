import React, { useEffect, useState, useRef, useCallback } from 'react';
import kaliBootGif from '../../../assets/kali.gif';
import { getGifCycleDuration } from '../core/gifDuration';
import { KaliDragonIcon } from './KaliLogo';
import './KaliBootScreen.css';

const BOOT_LOGS = [
  { status: 'OK', text: 'Started udev Kernel Device Manager.' },
  { status: 'OK', text: 'Mounted /proc, /sys, and virtual root filesystem.' },
  { status: 'OK', text: 'Started D-Bus System Message Bus.' },
  { status: 'OK', text: 'Started NetworkManager (eth0: 10.0.2.15/24).' },
  { status: 'OK', text: 'Started Kali Security & Developer Environment.' },
  { status: 'OK', text: 'Reached target Graphical Interface.' },
  { status: 'OK', text: 'Started Light Display Manager (lightdm).' },
];

const FALLBACK_BOOT_MS = 5500;
const HARD_MAX_BOOT_MS = 25000;

const KaliBootScreen = ({ onComplete, onExitPortfolio }) => {
  const [progress, setProgress] = useState(0);
  const [visibleLogs, setVisibleLogs] = useState(1);
  const [gifLoaded, setGifLoaded] = useState(false);
  const [gifFailed, setGifFailed] = useState(false);
  const [cycleDurationMs, setCycleDurationMs] = useState(null);
  const [fadingOut, setFadingOut] = useState(false);

  const completedRef = useRef(false);
  const startTimeRef = useRef(null);

  const finishBoot = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setProgress(100);
    setVisibleLogs(BOOT_LOGS.length);
    setFadingOut(true);
    setTimeout(() => {
      onComplete();
    }, 380);
  }, [onComplete]);

  // Parse exact single-cycle duration of local kali.gif
  useEffect(() => {
    let active = true;
    getGifCycleDuration(kaliBootGif).then((ms) => {
      if (active) setCycleDurationMs(ms);
    });
    return () => {
      active = false;
    };
  }, []);

  // Keyboard skip + safety hard cap so boot can never hang forever
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        finishBoot();
      }
    };
    window.addEventListener('keydown', handleKey);

    const safetyTimeout = setTimeout(() => {
      finishBoot();
    }, HARD_MAX_BOOT_MS);

    return () => {
      window.removeEventListener('keydown', handleKey);
      clearTimeout(safetyTimeout);
    };
  }, [finishBoot]);

  // Start controlled single-cycle completion timer once GIF has loaded & duration is known
  useEffect(() => {
    if (!gifLoaded && !gifFailed) return undefined;

    const totalMs = cycleDurationMs || FALLBACK_BOOT_MS;
    if (!startTimeRef.current) {
      startTimeRef.current = performance.now();
    }

    const tickInterval = setInterval(() => {
      const elapsed = performance.now() - startTimeRef.current;
      const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
      setProgress(pct);
      const logCount = Math.min(
        BOOT_LOGS.length,
        Math.max(1, Math.ceil((elapsed / totalMs) * BOOT_LOGS.length))
      );
      setVisibleLogs(logCount);

      if (elapsed >= totalMs) {
        clearInterval(tickInterval);
        finishBoot();
      }
    }, 60);

    return () => clearInterval(tickInterval);
  }, [gifLoaded, gifFailed, cycleDurationMs, finishBoot]);

  return (
    <div className={`kali-boot-screen ${fadingOut ? 'fade-out' : ''}`} role="region" aria-label="Kali Linux Boot">
      <div className="kali-plymouth-stage">
        <div className="kali-boot-gif-stage">
          {!gifFailed ? (
            <img
              src={kaliBootGif}
              alt="Kali Linux Boot Animation"
              className="kali-boot-gif-img"
              onLoad={() => setGifLoaded(true)}
              onError={() => setGifFailed(true)}
            />
          ) : (
            <div className="kali-boot-fallback" aria-hidden="true">
              <div className="kali-boot-pulse-ring" />
              <KaliDragonIcon size={120} color="#e2e8f0" className="kali-boot-dragon" />
            </div>
          )}
        </div>

        <div className="kali-boot-wordmark">Kali Linux — Starting XFCE Desktop</div>

        <div className="kali-progress-track" aria-label="Boot progress">
          <div className="kali-progress-fill" style={{ width: `${progress}%` }} />
        </div>

        <div className="kali-systemd-logs">
          {BOOT_LOGS.slice(0, visibleLogs).map((item, idx) => (
            <div key={idx} className="kali-systemd-line">
              <span className="kali-ok-tag">[  {item.status}  ]</span>
              <span>{item.text}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="kali-boot-corner">
        <button type="button" onClick={finishBoot}>Skip [Esc]</button>
        <span>|</span>
        <button type="button" onClick={onExitPortfolio}>Exit to Portfolio</button>
      </div>
    </div>
  );
};

export default KaliBootScreen;
