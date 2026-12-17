import React, { useState, useEffect, useRef } from 'react';
import {
  KaliDragonIcon,
  KaliTerminalIcon,
  KaliFolderIcon,
  KaliBrowserIcon,
  KaliCodeStudioIcon,
} from './KaliLogo';
import { HOME_DIR } from '../core/virtualFs';
import './KaliTopPanel.css';

const KaliTopPanel = ({
  windows,
  activeWindowId,
  isLauncherOpen,
  onToggleLauncher,
  onOpenApp,
  onOpenFile,
  onFocusOrToggleWindow,
  workspace,
  workspaceCount = 4,
  onChangeWorkspace,
  isFullscreen,
  onToggleFullscreen,
  onRequestPowerAction,
  onExitPortfolio,
  notifications = [],
  onClearNotifications,
  settings = {},
  onUpdateSettings,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [openMenu, setOpenMenu] = useState(null);
  const [clipboardItems, setClipboardItems] = useState([
    'https://krishna-patil-rajput.vercel.app/',
    'https://krishnastores.vercel.app/',
  ]);
  const [bluetoothOn, setBluetoothOn] = useState(true);
  const [wifiConnected, setWifiConnected] = useState(true);
  const panelRef = useRef(null);

  const volume = settings.soundVolume ?? 74;
  const muted = settings.soundMuted ?? false;
  const panelHeight = settings.panelSize || 38;
  const panelPosition = settings.panelPosition || 'top';
  const showLaunchers = settings.panelShowLaunchers !== false;
  const showWifi = settings.panelShowWifi !== false;
  const showBluetooth = settings.panelShowBluetooth !== false;
  const showClipboard = settings.panelShowClipboard !== false;
  const showBattery = settings.panelShowBattery !== false;

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, []);

  const toggleMenu = (name) => {
    setOpenMenu((prev) => (prev === name ? null : name));
  };

  const triggerPowerAction = (action) => {
    setOpenMenu(null);
    if (typeof onRequestPowerAction === 'function') {
      onRequestPowerAction(action);
    } else if (typeof onExitPortfolio === 'function') {
      onExitPortfolio();
    }
  };

  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: '2-digit' });

  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = now.getDate();

  const activeWindow = windows.find((w) => w.id === activeWindowId && !w.minimized);
  const dropDir = panelPosition === 'bottom' ? 'drop-up' : 'drop-down';

  return (
    <header
      className={`xfce-panel pos-${panelPosition} ${dropDir}`}
      style={{ height: `${panelHeight}px` }}
      ref={panelRef}
      aria-label="XFCE Panel"
    >
      {/* LEFT: Kali Dragon Launcher + Applications + Places + System + Quick Launchers */}
      <div className="xfce-panel-left">
        <button
          type="button"
          className={`xfce-kali-btn ${isLauncherOpen ? 'active' : ''}`}
          onClick={() => {
            setOpenMenu(null);
            onToggleLauncher();
          }}
          title="Kali Applications Menu (Alt+F1)"
        >
          <KaliDragonIcon size={20} color="#3296cf" />
        </button>

        <button
          type="button"
          className={`xfce-menubar-btn ${isLauncherOpen ? 'active' : ''}`}
          onClick={() => {
            setOpenMenu(null);
            onToggleLauncher();
          }}
        >
          Applications
        </button>

        <div className="xfce-menu-wrap">
          <button
            type="button"
            className={`xfce-menubar-btn ${openMenu === 'places' ? 'active' : ''}`}
            onClick={() => toggleMenu('places')}
          >
            Places
          </button>
          {openMenu === 'places' && (
            <div className="xfce-dropdown left">
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('files', { path: HOME_DIR }); }}>Home (krishna)</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('files', { path: `${HOME_DIR}/Desktop` }); }}>Desktop</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('files', { path: `${HOME_DIR}/Documents` }); }}>Documents</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('files', { path: `${HOME_DIR}/Downloads` }); }}>Downloads</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('files', { path: `${HOME_DIR}/Projects` }); }}>Projects</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('files', { path: `${HOME_DIR}/Scripts` }); }}>Scripts</button>
              <div className="xfce-menu-sep" />
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('files', { path: '/' }); }}>File System (/)</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenFile(`${HOME_DIR}/kali.txt`); }}>kali.txt (Handbook)</button>
            </div>
          )}
        </div>

        <div className="xfce-menu-wrap">
          <button
            type="button"
            className={`xfce-menubar-btn ${openMenu === 'system' ? 'active' : ''}`}
            onClick={() => toggleMenu('system')}
          >
            System
          </button>
          {openMenu === 'system' && (
            <div className="xfce-dropdown left">
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('settings'); }}>Kali Settings Manager</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('settings', { initialTab: 'panel' }); }}>Panel Preferences...</button>
              <div className="xfce-menu-sep" />
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('terminal'); }}>Terminal</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('vscode'); }}>Visual Studio Code</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('browser'); }}>Mozilla Firefox</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('files'); }}>File Manager</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('certificates'); }}>Certificates</button>
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('monitor'); }}>System Monitor</button>
              <div className="xfce-menu-sep" />
              <button type="button" onClick={() => triggerPowerAction('logout')}>Log Out...</button>
              <button type="button" className="accent" onClick={() => { setOpenMenu(null); onExitPortfolio(); }}>Return to Portfolio</button>
            </div>
          )}
        </div>

        {showLaunchers && (
          <>
            <span className="xfce-sep" />
            <div className="xfce-launchers">
              <button type="button" onClick={() => onOpenApp('terminal')} title="Terminal (Alt+T)">
                <KaliTerminalIcon size={18} />
              </button>
              <button type="button" onClick={() => onOpenApp('files')} title="File Manager (Thunar)">
                <KaliFolderIcon size={18} />
              </button>
              <button type="button" onClick={() => onOpenApp('browser')} title="Mozilla Firefox">
                <KaliBrowserIcon size={18} />
              </button>
              <button type="button" onClick={() => onOpenApp('vscode')} title="Visual Studio Code">
                <KaliCodeStudioIcon size={18} />
              </button>
            </div>
          </>
        )}
      </div>

      {/* CENTER: Running Application Window Buttons + Active Title + Workspace Switcher */}
      <div className="xfce-panel-center">
        <div className="xfce-tasklist" role="tablist" aria-label="Window Buttons">
          {windows.map((w) => {
            const focused = w.id === activeWindowId && !w.minimized;
            return (
              <button
                key={w.id}
                type="button"
                className={`xfce-task-btn ${focused ? 'active' : ''} ${w.minimized ? 'minimized' : ''}`}
                onClick={() => onFocusOrToggleWindow(w.id)}
                title={w.title}
              >
                <span className="xfce-task-icon">{w.icon}</span>
                <span className="xfce-task-label">{w.minimized ? `[${w.title}]` : w.title}</span>
              </button>
            );
          })}
          {windows.length === 0 && activeWindow === undefined && (
            <span className="xfce-empty-task">Kali XFCE Desktop</span>
          )}
        </div>

        {activeWindow && (
          <div className="xfce-active-indicator" title={`Focused: ${activeWindow.title}`}>
            {activeWindow.title}
          </div>
        )}

        <div className="xfce-pager" title="Workspace Switcher">
          {Array.from({ length: workspaceCount }).map((_, idx) => {
            const ws = idx + 1;
            return (
              <button
                key={ws}
                type="button"
                className={`xfce-pager-btn ${workspace === ws ? 'active' : ''}`}
                onClick={() => onChangeWorkspace(ws)}
                aria-label={`Workspace ${ws}`}
              >
                {ws}
              </button>
            );
          })}
        </div>
      </div>

      {/* RIGHT: Network, Wi-Fi, Bluetooth, Audio, Battery, Clipboard, Notifications, Clock/Calendar, Power */}
      <div className="xfce-panel-right">
        <span className="xfce-sep" />

        {/* Network Manager (Wired + Wi-Fi) */}
        {showWifi && (
          <div className="xfce-menu-wrap">
            <button type="button" className="xfce-tray-btn" onClick={() => toggleMenu('net')} title="Network Manager / Wi-Fi">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={wifiConnected ? '#e5e7eb' : '#9ca3af'} strokeWidth="2">
                <path d="M5 12.55a11 11 0 0 1 14.08 0" />
                <path d="M1.42 9a16 16 0 0 1 21.16 0" />
                <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
                <circle cx="12" cy="20" r="1.2" fill={wifiConnected ? '#3296cf' : '#ef4444'} />
              </svg>
            </button>
            {openMenu === 'net' && (
              <div className="xfce-dropdown right wide">
                <div className="xfce-pop-hdr">
                  <span>Network Manager</span>
                  <button type="button" className="xfce-inline-btn" onClick={() => setWifiConnected((w) => !w)}>
                    {wifiConnected ? 'Disconnect' : 'Connect'}
                  </button>
                </div>
                <div className="xfce-pop-kv"><span>eth0 (Wired)</span><strong>10.0.2.15/24</strong></div>
                <div className="xfce-pop-kv"><span>wlan0 (Wi-Fi)</span><strong>{wifiConnected ? 'Kali-Lab-5G' : 'Disconnected'}</strong></div>
                <div className="xfce-pop-kv"><span>lo</span><strong>127.0.0.1</strong></div>
                <div className="xfce-menu-sep" />
                <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('network'); }}>Connection Information...</button>
                <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('settings', { initialTab: 'network' }); }}>Network Settings...</button>
              </div>
            )}
          </div>
        )}

        {/* Bluetooth */}
        {showBluetooth && (
          <div className="xfce-menu-wrap">
            <button type="button" className="xfce-tray-btn" onClick={() => toggleMenu('bt')} title="Bluetooth">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={bluetoothOn ? '#60a5fa' : '#6b7280'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6.5 6.5 17.5 17.5 12 23 12 1 17.5 6.5 6.5 17.5" />
              </svg>
            </button>
            {openMenu === 'bt' && (
              <div className="xfce-dropdown right wide">
                <div className="xfce-pop-hdr">
                  <span>Bluetooth</span>
                  <button type="button" className="xfce-inline-btn" onClick={() => setBluetoothOn((b) => !b)}>
                    {bluetoothOn ? 'Turn Off' : 'Turn On'}
                  </button>
                </div>
                <div className="xfce-pop-empty">
                  {bluetoothOn ? 'Adapter hci0 active (No paired devices)' : 'Bluetooth adapter disabled'}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Audio Volume */}
        <div className="xfce-menu-wrap">
          <button type="button" className="xfce-tray-btn" onClick={() => toggleMenu('sound')} title="Audio Mixer">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={muted ? '#ef4444' : '#e5e7eb'} strokeWidth="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {!muted && <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />}
            </svg>
          </button>
          {openMenu === 'sound' && (
            <div className="xfce-dropdown right wide">
              <div className="xfce-pop-hdr">PulseAudio Mixer ({muted ? 'Muted' : `${volume}%`})</div>
              <div className="xfce-pop-kv">
                <span>Built-in Audio</span>
                <button
                  type="button"
                  className="xfce-inline-btn"
                  onClick={() => onUpdateSettings && onUpdateSettings({ soundMuted: !muted })}
                >
                  {muted ? 'Unmute' : 'Mute'}
                </button>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={muted ? 0 : volume}
                onChange={(e) => {
                  onUpdateSettings && onUpdateSettings({ soundMuted: false, soundVolume: Number(e.target.value) });
                }}
              />
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('settings', { initialTab: 'sound' }); }}>Audio Mixer...</button>
            </div>
          )}
        </div>

        {/* Battery */}
        {showBattery && (
          <div className="xfce-menu-wrap">
            <button type="button" className="xfce-tray-btn" onClick={() => toggleMenu('battery')} title="Power Manager">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#e5e7eb" strokeWidth="1.9">
                <rect x="2" y="7" width="17" height="10" rx="1.5" />
                <line x1="21" y1="10" x2="21" y2="14" />
                <rect x="4" y="9" width="12" height="6" fill="#22c55e" stroke="none" />
              </svg>
            </button>
            {openMenu === 'battery' && (
              <div className="xfce-dropdown right wide">
                <div className="xfce-pop-hdr">XFCE Power Manager</div>
                <div className="xfce-pop-kv"><span>Battery</span><strong>94% (AC Power)</strong></div>
                <div className="xfce-pop-kv"><span>Profile</span><strong>{settings.powerMode || 'Performance'}</strong></div>
                <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('settings', { initialTab: 'power' }); }}>Power Settings...</button>
              </div>
            )}
          </div>
        )}

        {/* Clipboard Manager */}
        {showClipboard && (
          <div className="xfce-menu-wrap">
            <button type="button" className="xfce-tray-btn" onClick={() => toggleMenu('clip')} title="Clipman Clipboard">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#e5e7eb" strokeWidth="1.9">
                <rect x="6" y="4" width="12" height="17" rx="2" />
                <path d="M9 4V2h6v2" />
                <line x1="9" y1="10" x2="15" y2="10" />
                <line x1="9" y1="14" x2="13" y2="14" />
              </svg>
            </button>
            {openMenu === 'clip' && (
              <div className="xfce-dropdown right wide">
                <div className="xfce-pop-hdr">
                  <span>Clipboard</span>
                  <button type="button" className="xfce-inline-btn" onClick={() => setClipboardItems([])}>Clear</button>
                </div>
                {clipboardItems.length === 0 ? (
                  <div className="xfce-pop-empty">Clipboard history empty</div>
                ) : (
                  clipboardItems.map((c, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="xfce-notify-item"
                      onClick={() => {
                        navigator.clipboard?.writeText(c).catch(() => {});
                        setOpenMenu(null);
                      }}
                    >
                      {c}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* Notifications */}
        <div className="xfce-menu-wrap">
          <button type="button" className="xfce-tray-btn" onClick={() => toggleMenu('notify')} title="Notifications">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#e5e7eb" strokeWidth="2">
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {notifications.length > 0 && <span className="xfce-notify-dot" />}
          </button>
          {openMenu === 'notify' && (
            <div className="xfce-dropdown right wide">
              <div className="xfce-pop-hdr">
                <span>Notifications</span>
                {notifications.length > 0 && (
                  <button type="button" className="xfce-inline-btn" onClick={onClearNotifications}>Clear</button>
                )}
              </div>
              {notifications.length === 0 ? (
                <div className="xfce-pop-empty">No new notifications</div>
              ) : (
                notifications.slice(-5).map((n, i) => (
                  <div key={i} className="xfce-notify-item">{n}</div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Clock & Calendar */}
        <div className="xfce-menu-wrap">
          <button type="button" className="xfce-clock-btn" onClick={() => toggleMenu('clock')} title="Clock & Calendar">
            <span className="xfce-clock-date">{dateStr}, </span>
            <span>{timeStr}</span>
          </button>
          {openMenu === 'clock' && (
            <div className="xfce-dropdown right calendar-pop">
              <div className="xfce-pop-hdr">
                {now.toLocaleDateString([], { month: 'long', year: 'numeric' })}
              </div>
              <div className="xfce-cal-grid">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                  <span key={i} className="cal-day-hdr">{d}</span>
                ))}
                {Array.from({ length: firstDay }).map((_, i) => (
                  <span key={`empty-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const day = idx + 1;
                  return (
                    <span key={day} className={`cal-day ${day === today ? 'today' : ''}`}>
                      {day}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Fullscreen */}
        <button
          type="button"
          className="xfce-tray-btn"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen (F11)'}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#e5e7eb" strokeWidth="2">
            {isFullscreen ? (
              <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
            ) : (
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            )}
          </svg>
        </button>

        {/* Session & Power Menu */}
        <div className="xfce-menu-wrap">
          <button type="button" className="xfce-power-btn" onClick={() => toggleMenu('power')} title="Session & Power Menu">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2.1" strokeLinecap="round">
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
              <line x1="12" y1="2" x2="12" y2="12" />
            </svg>
          </button>
          {openMenu === 'power' && (
            <div className="xfce-dropdown right">
              <div className="xfce-pop-hdr">Session: krishna@kali</div>
              <button type="button" onClick={() => triggerPowerAction('lock')}>Lock Screen</button>
              <button type="button" onClick={() => triggerPowerAction('switch')}>Switch User</button>
              <button type="button" onClick={() => triggerPowerAction('logout')}>Log Out...</button>
              <button type="button" onClick={() => triggerPowerAction('restart')}>Restart...</button>
              <button type="button" className="danger" onClick={() => triggerPowerAction('shutdown')}>Shut Down...</button>
              <div className="xfce-menu-sep" />
              <button type="button" onClick={() => { setOpenMenu(null); onOpenApp('settings', { initialTab: 'panel' }); }}>Panel Preferences...</button>
              <button type="button" className="accent" onClick={() => { setOpenMenu(null); onExitPortfolio(); }}>Return to Portfolio</button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default KaliTopPanel;
