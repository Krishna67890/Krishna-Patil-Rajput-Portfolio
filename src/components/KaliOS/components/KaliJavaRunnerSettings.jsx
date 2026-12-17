import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  checkBackendHealth,
  loadBackendSession,
  loadBackendUrl,
  loginBackendSession,
  logoutBackendSession,
  resetBackendUrlToDefault,
  saveBackendUrl,
  subscribeBackendClient,
} from '../core/kaliBackendClient';
import { loadRunnerConfig, saveRunnerConfig } from '../core/javaRuntime';
import './KaliJavaRunnerSettings.css';

const KaliJavaRunnerSettings = ({ compact = false, onStatusChange }) => {
  const [runnerCfg, setRunnerCfg] = useState(() => loadRunnerConfig());
  const [backendUrlInput, setBackendUrlInput] = useState(() => loadBackendUrl());
  const [session, setSession] = useState(() => loadBackendSession());
  const [health, setHealth] = useState(null);
  const [testing, setTesting] = useState(false);
  const [urlError, setUrlError] = useState('');

  const [username, setUsername] = useState('krishna');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const lastCheckedKeyRef = useRef('');

  const runHealthCheck = useCallback(
    async (overrideUrl = '') => {
      const effectiveUrl = (overrideUrl || loadBackendUrl() || '').trim();
      const curTok = loadBackendSession()?.token || '';
      lastCheckedKeyRef.current = `${effectiveUrl}|${curTok}`;
      setTesting(true);
      const res = await checkBackendHealth(overrideUrl || effectiveUrl);
      setHealth(res);
      setSession(loadBackendSession());
      setTesting(false);
      onStatusChange?.(res);
      return res;
    },
    [onStatusChange]
  );

  useEffect(() => {
    runHealthCheck();
    return subscribeBackendClient((evt) => {
      const nextSess = evt?.session ?? loadBackendSession();
      const nextUrl = evt?.url ?? loadBackendUrl();
      setSession(nextSess);
      setBackendUrlInput(nextUrl);
      const nextKey = `${nextUrl}|${nextSess?.token || ''}`;
      if (nextKey !== lastCheckedKeyRef.current) {
        runHealthCheck(nextUrl);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveAndTest = async () => {
    const checked = saveBackendUrl(backendUrlInput);
    if (!checked.valid && backendUrlInput.trim()) {
      setUrlError(checked.reason);
      setHealth({ ok: false, reachability: 'unconfigured', error: checked.reason, javaAvailable: false, javacAvailable: false, authenticated: false });
      return;
    }
    setUrlError('');
    setRunnerCfg((prev) => saveRunnerConfig({ ...prev, backendUrl: checked.url }));
    await runHealthCheck(checked.url);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthMsg('');
    const checked = saveBackendUrl(backendUrlInput);
    if (!checked.valid) {
      setAuthMsg(checked.reason);
      return;
    }
    setSigningIn(true);
    const res = await loginBackendSession(username, password, checked.url);
    setSigningIn(false);
    if (!res.ok) {
      setAuthMsg(res.error || 'Authentication failed');
      return;
    }
    setPassword('');
    setAuthMsg(`Authenticated as ${res.session.username}`);
    await runHealthCheck(checked.url);
  };

  const handleLogout = async () => {
    await logoutBackendSession();
    setAuthMsg('Signed out.');
    await runHealthCheck();
  };

  const statusBadge = () => {
    if (testing) return { label: 'Checking...', cls: 'warn' };
    if (!health || health.reachability === 'unconfigured') return { label: 'Not Configured', cls: 'warn' };
    if (health.reachability === 'unreachable') return { label: 'Unreachable', cls: 'err' };
    if (health.reachability === 'auth_required') return { label: 'Sign-In Required', cls: 'warn' };
    if (health.ok && health.authenticated && health.javacAvailable) return { label: 'Connected & Authenticated', cls: 'ok' };
    if (health.ok && health.authenticated && !health.javacAvailable) return { label: 'Connected (JDK Missing)', cls: 'warn' };
    return { label: 'Error', cls: 'err' };
  };

  const badge = statusBadge();

  return (
    <div className={`kjrs-wrap ${compact ? 'compact' : ''}`}>
      <div className="kjrs-hdr">
        <strong>Java Runner &amp; Backend Connection</strong>
        <span className={`kjrs-pill ${badge.cls}`}>{badge.label}</span>
      </div>

      <label className="kjrs-field">
        <span>Runner Provider</span>
        <select
          value={runnerCfg.provider}
          onChange={(e) => {
            const next = saveRunnerConfig({ ...runnerCfg, provider: e.target.value });
            setRunnerCfg(next);
          }}
        >
          <option value="kali-backend">Kali / Local Windows JDK Backend (/api/java/run)</option>
          <option value="piston">External Piston v2 API</option>
          <option value="judge0">External Judge0 CE API</option>
        </select>
      </label>

      {runnerCfg.provider === 'kali-backend' ? (
        <>
          <label className="kjrs-field">
            <span>Backend Connection URL</span>
            <input
              type="text"
              placeholder="http://127.0.0.1:8080"
              value={backendUrlInput}
              onChange={(e) => setBackendUrlInput(e.target.value)}
            />
          </label>
          {urlError && <div className="kjrs-err">{urlError}</div>}

          <div className="kjrs-btn-row">
            <button type="button" className="primary" onClick={handleSaveAndTest} disabled={testing}>
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            <button type="button" onClick={() => runHealthCheck()} disabled={testing}>
              Reconnect
            </button>
            <button
              type="button"
              onClick={() => {
                const def = resetBackendUrlToDefault();
                setUrlError('');
                setBackendUrlInput(def);
                runHealthCheck(def);
              }}
              disabled={testing}
              title="Reset backend URL to default"
            >
              Reset URL
            </button>
          </div>

          {/* Genuine Diagnostics Box */}
          <div className="kjrs-diag">
            <div><span>Host OS:</span><strong>{health?.osPlatform || 'Unknown'}</strong></div>
            <div><span>Java Runtime:</span><strong>{health?.javaAvailable ? 'Installed' : 'Unavailable'}</strong></div>
            <div><span>JDK Compiler (javac):</span><strong>{health?.javacAvailable ? 'Available' : 'Unavailable'}</strong></div>
            <div><span>JShell REPL:</span><strong>{health?.jshellAvailable ? 'Available' : 'Unavailable'}</strong></div>
            <div><span>JAVA_HOME:</span><code>{health?.javaHome || 'Not detected'}</code></div>
            <div><span>javac -version:</span><code>{health?.javacVersion || 'Not available'}</code></div>
            <div><span>Session Auth:</span><strong>{session?.token && health?.authenticated ? `Signed in (${session.username})` : 'Unauthenticated'}</strong></div>
          </div>

          {health?.error && <div className="kjrs-err">{health.error}</div>}

          {/* Authenticated Session Login Form (never stores static permanent token in JS bundle) */}
          <div className="kjrs-auth-box">
            <div className="kjrs-auth-hdr">
              <span>Backend Session Authentication</span>
              {session?.token && (
                <button type="button" className="link-btn" onClick={handleLogout}>Sign Out</button>
              )}
            </div>

            {(!session?.token || !health?.authenticated) && (
              <form className="kjrs-login-form" onSubmit={handleLogin}>
                <input
                  type="text"
                  placeholder="Backend username (e.g. krishna)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
                <input
                  type="password"
                  placeholder="Backend password (from kali-backend/.env)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="submit" className="primary" disabled={signingIn}>
                  {signingIn ? 'Signing in...' : 'Sign In & Issue Session Token'}
                </button>
              </form>
            )}
            {authMsg && <div className="kjrs-note">{authMsg}</div>}
          </div>
        </>
      ) : (
        <label className="kjrs-field">
          <span>External {runnerCfg.provider.toUpperCase()} Endpoint URL</span>
          <input
            type="text"
            placeholder="https://your-runner-host/execute"
            value={runnerCfg.externalEndpoint || ''}
            onChange={(e) => setRunnerCfg((prev) => saveRunnerConfig({ ...prev, externalEndpoint: e.target.value }))}
          />
        </label>
      )}
    </div>
  );
};

export default KaliJavaRunnerSettings;
