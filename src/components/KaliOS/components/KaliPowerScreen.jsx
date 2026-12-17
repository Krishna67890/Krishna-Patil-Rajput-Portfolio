import React, { useEffect, useState } from 'react';
import { KaliDragonIcon } from './KaliLogo';
import './KaliPowerScreen.css';

const SHUTDOWN_LINES = [
  'Stopping XFCE Desktop Session...',
  'Saving Virtual Filesystem state to IndexedDB...',
  'Stopping Network Manager...',
  'Unmounting simulated filesystems...',
  'Reached target Power-Off.',
];

const KaliPowerScreen = ({ mode, onRebootComplete, onBootAgain, onExitPortfolio }) => {
  // mode: 'restarting' | 'shutting-down' | 'powered-off'
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (mode === 'powered-off') return;
    setStep(0);
    const interval = setInterval(() => {
      setStep((s) => Math.min(SHUTDOWN_LINES.length, s + 1));
    }, 320);

    const timer = setTimeout(() => {
      if (mode === 'restarting') {
        onRebootComplete();
      } else if (mode === 'shutting-down') {
        onRebootComplete('powered-off');
      }
    }, 1900);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [mode, onRebootComplete]);

  if (mode === 'powered-off') {
    return (
      <div className="kali-power-screen powered-off">
        <div className="kali-poweroff-card">
          <KaliDragonIcon size={64} color="#367bf0" />
          <h2>Kali Linux Session Powered Off</h2>
          <p>Your virtual files and settings remain safely saved in browser storage.</p>
          <div className="kali-poweroff-buttons">
            <button type="button" className="kali-power-primary" onClick={onBootAgain}>
              ⏻ Power On (Boot Kali)
            </button>
            <button type="button" className="kali-power-secondary" onClick={onExitPortfolio}>
              ← Return to Portfolio
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="kali-power-screen">
      <div className="kali-power-box">
        <KaliDragonIcon size={54} color="#367bf0" />
        <h3>{mode === 'restarting' ? 'Restarting Kali Linux...' : 'Shutting Down Kali Linux...'}</h3>
        <div className="kali-power-logs">
          {SHUTDOWN_LINES.slice(0, step).map((line, i) => (
            <div key={i} className="kali-power-line">
              <span className="tag">[ OK ]</span> {line}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default KaliPowerScreen;
