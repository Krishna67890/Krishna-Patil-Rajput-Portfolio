import React, { useState, useEffect, useCallback, useRef } from 'react';
import KaliBootScreen from './components/KaliBootScreen';
import KaliLoginScreen from './components/KaliLoginScreen';
import KaliDesktop from './components/KaliDesktop';
import KaliPowerScreen from './components/KaliPowerScreen';
import { checkBackendHealth } from './core/kaliBackendClient';
import './KaliOS.css';

const KaliOS = ({ onExit }) => {
  // stage: 'boot' | 'login' | 'desktop' | 'restarting' | 'shutting-down' | 'powered-off'
  const [stage, setStage] = useState('boot');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Kali Linux Desktop | Krishna Patil Rajput';

    // Pre-flight backend health check in background during boot phase (safe prefetch without mounting heavy desktop UI)
    checkBackendHealth().catch(() => {});

    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      document.title = prevTitle;
      document.removeEventListener('fullscreenchange', onFsChange);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      const target = rootRef.current || document.documentElement;
      if (target.requestFullscreen) {
        target.requestFullscreen().catch(() => {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const handleExitToPortfolio = useCallback(() => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    onExit();
  }, [onExit]);

  return (
    <div ref={rootRef} className="kali-os-root">
      {stage === 'boot' && (
        <KaliBootScreen
          onComplete={() => setStage('login')}
          onExitPortfolio={handleExitToPortfolio}
        />
      )}

      {stage === 'login' && (
        <KaliLoginScreen
          onLogin={() => setStage('desktop')}
          onRestart={() => setStage('restarting')}
          onShutdown={() => setStage('shutting-down')}
          onExitPortfolio={handleExitToPortfolio}
        />
      )}

      {stage === 'desktop' && (
        <KaliDesktop
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          onLock={() => setStage('login')}
          onLogout={() => setStage('login')}
          onRestart={() => setStage('restarting')}
          onShutdown={() => setStage('shutting-down')}
          onExitPortfolio={handleExitToPortfolio}
        />
      )}

      {(stage === 'restarting' || stage === 'shutting-down' || stage === 'powered-off') && (
        <KaliPowerScreen
          mode={stage}
          onRebootComplete={(nextStage) => setStage(nextStage || 'boot')}
          onBootAgain={() => setStage('boot')}
          onExitPortfolio={handleExitToPortfolio}
        />
      )}
    </div>
  );
};

export default KaliOS;
