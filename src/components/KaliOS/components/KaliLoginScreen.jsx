import React, { useState, useEffect } from 'react';
import { KaliDragonIcon, KaliWallpaperSvg } from './KaliLogo';
import { syncGreeterSession } from '../core/kaliBackendClient';
import './KaliLoginScreen.css';

const KaliLoginScreen = ({ onLogin, onRestart, onShutdown, onExitPortfolio }) => {
  const [username, setUsername] = useState('krishna');
  const [password, setPassword] = useState('kali');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [loggingIn, setLoggingIn] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser) {
      setError('Invalid user name');
      return;
    }
    setError('');
    setLoggingIn(true);
    const syncRes = await syncGreeterSession(cleanUser, password);
    if (!syncRes.ok) {
      const isLocalDemoPass =
        password === 'kali' || password === 'krishna' || password === 'toor' || password === '';
      if ((syncRes.reachable && syncRes.status === 401 && !isLocalDemoPass) || (!syncRes.reachable && !isLocalDemoPass)) {
        setLoggingIn(false);
        setError(syncRes.error || 'Incorrect password, please try again (demo password: kali)');
        return;
      }
    }
    setTimeout(() => {
      onLogin(cleanUser);
    }, 250);
  };

  const formattedTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const formattedDate = now.toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short' });

  return (
    <div className={`kali-lightdm-screen ${loggingIn ? 'fade-out' : ''}`}>
      <KaliWallpaperSvg variant="kali-layers" />

      {/* LightDM GTK+ Greeter Top Panel */}
      <div className="kali-lightdm-panel">
        <div className="kali-lightdm-host">
          <KaliDragonIcon size={14} color="#3296cf" />
          <span>kali</span>
          <span className="kali-lightdm-session">Xfce Session</span>
        </div>

        <div className="kali-lightdm-clock">
          {formattedDate}  {formattedTime}
        </div>

        <div className="kali-lightdm-actions">
          <button type="button" onClick={onRestart} title="Restart">Restart</button>
          <button type="button" onClick={onShutdown} title="Shut Down">Shut Down</button>
          <button type="button" onClick={onExitPortfolio} className="portfolio-exit">Portfolio</button>
        </div>
      </div>

      {/* LightDM GTK+ Greeter Centered Login Dialog */}
      <div className="kali-lightdm-dialog" role="dialog" aria-label="Kali Linux Login">
        <div className="kali-lightdm-avatar">
          <KaliDragonIcon size={44} color="#e2e8f0" />
        </div>

        <form onSubmit={handleSubmit} className="kali-lightdm-form">
          <div className="kali-lightdm-field">
            <label htmlFor="kali-user">Username</label>
            <input
              id="kali-user"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
            />
          </div>

          <div className="kali-lightdm-field">
            <label htmlFor="kali-pass">Password</label>
            <div className="kali-lightdm-passwrap">
              <input
                id="kali-pass"
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (kali)"
                autoFocus
                autoComplete="current-password"
              />
              <button
                type="button"
                className="kali-lightdm-eye"
                onClick={() => setShowPass((p) => !p)}
                title="Toggle password visibility"
              >
                {showPass ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {error && <div className="kali-lightdm-error">{error}</div>}

          <div className="kali-lightdm-footer">
            <span className="kali-lightdm-hint">Demo: krishna / kali</span>
            <button type="submit" className="kali-lightdm-login-btn" disabled={loggingIn}>
              {loggingIn ? 'Logging in...' : 'Log In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default KaliLoginScreen;
