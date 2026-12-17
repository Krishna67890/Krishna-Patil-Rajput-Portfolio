import React, { useState, useEffect, useRef } from 'react';
import { saveCustomWallpaper } from '../core/virtualFs';
import KaliJavaRunnerSettings from '../components/KaliJavaRunnerSettings';
import './KaliSettings.css';

const CATEGORIES = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'desktop', label: 'Desktop' },
  { id: 'display', label: 'Display' },
  { id: 'panel', label: 'Panel' },
  { id: 'keyboard', label: 'Keyboard' },
  { id: 'mouse', label: 'Mouse & Touchpad' },
  { id: 'wm', label: 'Window Manager' },
  { id: 'session', label: 'Session & Startup' },
  { id: 'network', label: 'Network' },
  { id: 'sound', label: 'Sound' },
  { id: 'power', label: 'Power Manager' },
  { id: 'java', label: 'Java & Backend' },
];

const WALLPAPER_PRESETS = [
  { id: 'kali-gif', label: 'Kali Dragon GIF (Animated)', preview: 'linear-gradient(135deg, #07111e 0%, #0f2c4c 55%, #1d64dc 100%)' },
  { id: 'kali-layers', label: 'Kali Layers Blue', preview: 'linear-gradient(135deg, #0b1420 0%, #163d66 60%, #2474b5 100%)' },
  { id: 'kali-cubes', label: 'Kali Cubes Dark', preview: 'linear-gradient(135deg, #0b0f17 0%, #1e3552 100%)' },
  { id: 'kali-metal', label: 'Kali Metal Slate', preview: 'linear-gradient(135deg, #121417 0%, #2b323d 100%)' },
  { id: 'kali-noir', label: 'Kali Noir Minimal', preview: 'linear-gradient(135deg, #06080b 0%, #141e2c 100%)' },
];

const KaliSettings = ({
  settings,
  onUpdateSettings,
  onResetFs,
  initialTab,
  customWallpaperUrl = '',
  onCustomWallpaperChange,
}) => {
  const [activeCat, setActiveCat] = useState(initialTab || 'appearance');
  const [resetDone, setResetDone] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const wallpaperInputRef = useRef(null);

  const handleWallpaperUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid PNG, JPG, WebP, or GIF image.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setUploadError('Image exceeds 12 MB limit. Please choose a smaller wallpaper.');
      return;
    }
    setUploadError('');
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      await saveCustomWallpaper(dataUrl);
      if (onCustomWallpaperChange) onCustomWallpaperChange(dataUrl);
      onUpdateSettings({ wallpaper: 'custom' });
    };
    reader.readAsDataURL(file);
  };

  const handleClearCustomWallpaper = async () => {
    await saveCustomWallpaper('');
    if (onCustomWallpaperChange) onCustomWallpaperChange('');
    onUpdateSettings({ wallpaper: 'kali-gif' });
  };

  useEffect(() => {
    if (initialTab) setActiveCat(initialTab);
  }, [initialTab]);

  const handleReset = () => {
    onResetFs();
    setResetDone(true);
    setTimeout(() => setResetDone(false), 2200);
  };

  return (
    <div className="kali-settings-mgr">
      <aside className="ks-sidebar" aria-label="Settings Categories">
        <div className="ks-side-hdr">XFCE Settings</div>
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            className={activeCat === c.id ? 'active' : ''}
            onClick={() => setActiveCat(c.id)}
          >
            {c.label}
          </button>
        ))}
      </aside>

      <div className="ks-content">
        {activeCat === 'appearance' && (
          <div className="ks-section">
            <h3>Appearance</h3>
            <div className="ks-grid-2">
              <label className="ks-control">
                <span>GTK Theme</span>
                <select value={settings.theme} onChange={(e) => onUpdateSettings({ theme: e.target.value })}>
                  <option value="Kali-Dark">Kali-Dark (Default)</option>
                  <option value="Kali-Light">Kali-Light</option>
                  <option value="Kali-Blue">Kali-Blue Slate</option>
                  <option value="Kali-Green">Kali-Green Matrix</option>
                </select>
              </label>

              <label className="ks-control">
                <span>Icon Theme</span>
                <select value={settings.iconTheme || 'Flat-Remix-Blue-Dark'} onChange={(e) => onUpdateSettings({ iconTheme: e.target.value })}>
                  <option value="Flat-Remix-Blue-Dark">Flat-Remix-Blue-Dark (Kali)</option>
                  <option value="Tango">Tango XFCE</option>
                  <option value="Adwaita">Adwaita</option>
                </select>
              </label>

              <label className="ks-control">
                <span>Cursor Theme</span>
                <select value={settings.pointerTheme || 'default'} onChange={(e) => onUpdateSettings({ pointerTheme: e.target.value })}>
                  <option value="default">Kali-Dark Default</option>
                  <option value="crosshair">Precision Crosshair</option>
                  <option value="pointer">Classic Pointer</option>
                </select>
              </label>

              <label className="ks-control">
                <span>System Font</span>
                <select value={settings.fontFamily || 'Cantarell'} onChange={(e) => onUpdateSettings({ fontFamily: e.target.value })}>
                  <option value="Cantarell">Cantarell (Kali Default)</option>
                  <option value="Noto Sans">Noto Sans</option>
                  <option value="Inter">Inter</option>
                </select>
              </label>

              <label className="ks-control">
                <span>Terminal Font Size ({settings.terminalFontSize}px)</span>
                <input
                  type="range"
                  min="11"
                  max="18"
                  value={settings.terminalFontSize}
                  onChange={(e) => onUpdateSettings({ terminalFontSize: Number(e.target.value) })}
                />
              </label>
            </div>
          </div>
        )}

        {activeCat === 'desktop' && (
          <div className="ks-section">
            <h3>Desktop Screen &amp; Icons</h3>
            <p className="ks-note">Switch between Kali desktop wallpapers or upload your own PNG/JPG/GIF background (persisted in IndexedDB).</p>

            <div className="ks-wallpaper-block">
              <div className="ks-wallpaper-grid">
                {WALLPAPER_PRESETS.map((wp) => {
                  const selected = (settings.wallpaper || 'kali-gif') === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      className={`ks-wp-card ${selected ? 'active' : ''}`}
                      onClick={() => onUpdateSettings({ wallpaper: wp.id })}
                    >
                      <span className="ks-wp-thumb" style={{ background: wp.preview }}>
                        {wp.id === 'kali-gif' && <small>GIF</small>}
                      </span>
                      <span className="ks-wp-label">{wp.label}</span>
                    </button>
                  );
                })}

                {customWallpaperUrl && (
                  <button
                    type="button"
                    className={`ks-wp-card ${settings.wallpaper === 'custom' ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ wallpaper: 'custom' })}
                  >
                    <span
                      className="ks-wp-thumb"
                      style={{
                        backgroundImage: `url(${customWallpaperUrl})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                      }}
                    />
                    <span className="ks-wp-label">Custom Uploaded Screen</span>
                  </button>
                )}
              </div>

              <div className="ks-wp-actions">
                <input
                  ref={wallpaperInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleWallpaperUpload}
                />
                <button
                  type="button"
                  className="ks-wp-upload-btn"
                  onClick={() => wallpaperInputRef.current?.click()}
                >
                  Upload Desktop Screen (Image / GIF)
                </button>
                {customWallpaperUrl && (
                  <button type="button" className="ks-wp-reset-btn" onClick={handleClearCustomWallpaper}>
                    Reset to Default kali.gif
                  </button>
                )}
              </div>
              {uploadError && <p className="ks-upload-err">{uploadError}</p>}
            </div>

            <div className="ks-grid-2">
              <label className="ks-control">
                <span>Desktop Icon Size</span>
                <select value={settings.iconSize} onChange={(e) => onUpdateSettings({ iconSize: e.target.value })}>
                  <option value="compact">Compact</option>
                  <option value="normal">Normal (Default)</option>
                  <option value="large">Large</option>
                </select>
              </label>

              <label className="ks-control">
                <span>Icon Arrangement</span>
                <select value={settings.iconArrangement || 'vertical'} onChange={(e) => onUpdateSettings({ iconArrangement: e.target.value })}>
                  <option value="vertical">Vertical Columns (Left Edge)</option>
                  <option value="horizontal">Horizontal Rows</option>
                </select>
              </label>

              <label className="ks-control">
                <span>Number of Workspaces</span>
                <select value={settings.workspaceCount || 4} onChange={(e) => onUpdateSettings({ workspaceCount: Number(e.target.value) })}>
                  <option value={2}>2 Workspaces</option>
                  <option value={4}>4 Workspaces (Default)</option>
                  <option value={6}>6 Workspaces</option>
                </select>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.showDesktopIcons !== false}
                  onChange={(e) => onUpdateSettings({ showDesktopIcons: e.target.checked })}
                />
                <span>Show Desktop Shortcuts &amp; Files</span>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.enableDesktopContextMenu !== false}
                  onChange={(e) => onUpdateSettings({ enableDesktopContextMenu: e.target.checked })}
                />
                <span>Enable Desktop Right-Click Context Menu</span>
              </label>
            </div>
          </div>
        )}

        {activeCat === 'display' && (
          <div className="ks-section">
            <h3>Display</h3>
            <div className="ks-grid-2">
              <label className="ks-control">
                <span>Resolution Preset (Sim)</span>
                <select value={settings.resolution || '1920x1080'} onChange={(e) => onUpdateSettings({ resolution: e.target.value })}>
                  <option value="1920x1080">1920×1080 (Full HD)</option>
                  <option value="1600x900">1600×900 (HD+)</option>
                  <option value="2560x1440">2560×1440 (QHD)</option>
                </select>
              </label>

              <label className="ks-control">
                <span>Display Scale</span>
                <select value={settings.displayScale || '100%'} onChange={(e) => onUpdateSettings({ displayScale: e.target.value })}>
                  <option value="95%">95% (Compact)</option>
                  <option value="100%">100% (Native)</option>
                  <option value="110%">110% (Large UI)</option>
                </select>
              </label>

              <label className="ks-control">
                <span>Orientation</span>
                <select value={settings.orientation || 'normal'} onChange={(e) => onUpdateSettings({ orientation: e.target.value })}>
                  <option value="normal">Landscape (Normal)</option>
                  <option value="portrait">Portrait (Rotated Info)</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {activeCat === 'panel' && (
          <div className="ks-section">
            <h3>XFCE Panel Configuration</h3>
            <div className="ks-grid-2">
              <label className="ks-control">
                <span>Panel Height ({settings.panelSize || 38}px)</span>
                <input
                  type="range"
                  min="32"
                  max="46"
                  step="2"
                  value={settings.panelSize || 38}
                  onChange={(e) => onUpdateSettings({ panelSize: Number(e.target.value) })}
                />
              </label>

              <label className="ks-control">
                <span>Panel Position</span>
                <select value={settings.panelPosition || 'top'} onChange={(e) => onUpdateSettings({ panelPosition: e.target.value })}>
                  <option value="top">Top (Kali Default)</option>
                  <option value="bottom">Bottom</option>
                </select>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.panelShowLaunchers !== false}
                  onChange={(e) => onUpdateSettings({ panelShowLaunchers: e.target.checked })}
                />
                <span>Show Quick App Launchers</span>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.panelShowWifi !== false}
                  onChange={(e) => onUpdateSettings({ panelShowWifi: e.target.checked })}
                />
                <span>Show Network / Wi-Fi Icon</span>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.panelShowBluetooth !== false}
                  onChange={(e) => onUpdateSettings({ panelShowBluetooth: e.target.checked })}
                />
                <span>Show Bluetooth Indicator</span>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.panelShowClipboard !== false}
                  onChange={(e) => onUpdateSettings({ panelShowClipboard: e.target.checked })}
                />
                <span>Show Clipboard Manager</span>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.panelShowBattery !== false}
                  onChange={(e) => onUpdateSettings({ panelShowBattery: e.target.checked })}
                />
                <span>Show Battery Indicator</span>
              </label>
            </div>
          </div>
        )}

        {activeCat === 'keyboard' && (
          <div className="ks-section">
            <h3>Keyboard Shortcuts</h3>
            <div className="ks-kv-list">
              <div><span>Open Terminal</span><code>Alt+T / Ctrl+Alt+T</code></div>
              <div><span>Applications Menu</span><code>Alt+F1</code></div>
              <div><span>Switch Windows</span><code>Alt+Tab</code></div>
              <div><span>Close Active Window</span><code>Alt+F4</code></div>
              <div><span>Toggle Fullscreen</span><code>F11</code></div>
            </div>
            <label className="ks-control checkbox" style={{ marginTop: '10px' }}>
              <input
                type="checkbox"
                checked={settings.enableAltTab !== false}
                onChange={(e) => onUpdateSettings({ enableAltTab: e.target.checked })}
              />
              <span>Enable Alt+Tab Application Switcher</span>
            </label>
          </div>
        )}

        {activeCat === 'mouse' && (
          <div className="ks-section">
            <h3>Mouse and Touchpad</h3>
            <div className="ks-grid-2">
              <label className="ks-control">
                <span>Pointer Speed ({settings.pointerSpeed || 5})</span>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={settings.pointerSpeed || 5}
                  onChange={(e) => onUpdateSettings({ pointerSpeed: Number(e.target.value) })}
                />
              </label>

              <label className="ks-control">
                <span>Pointer Cursor</span>
                <select value={settings.pointerTheme || 'default'} onChange={(e) => onUpdateSettings({ pointerTheme: e.target.value })}>
                  <option value="default">Standard Arrow</option>
                  <option value="crosshair">Crosshair</option>
                  <option value="pointer">Hand Pointer</option>
                </select>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(settings.naturalScroll)}
                  onChange={(e) => onUpdateSettings({ naturalScroll: e.target.checked })}
                />
                <span>Reverse / Natural Scroll Direction</span>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.tapToClick !== false}
                  onChange={(e) => onUpdateSettings({ tapToClick: e.target.checked })}
                />
                <span>Enable Touchpad Tap-to-Click</span>
              </label>
            </div>
          </div>
        )}

        {activeCat === 'wm' && (
          <div className="ks-section">
            <h3>Window Manager (xfwm4)</h3>
            <div className="ks-grid-2">
              <label className="ks-control">
                <span>Titlebar Button Alignment</span>
                <select value={settings.windowButtonLayout || 'right'} onChange={(e) => onUpdateSettings({ windowButtonLayout: e.target.value })}>
                  <option value="right">Right (Kali XFCE Default)</option>
                  <option value="left">Left</option>
                </select>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(settings.focusFollowsMouse)}
                  onChange={(e) => onUpdateSettings({ focusFollowsMouse: e.target.checked })}
                />
                <span>Focus Follows Mouse Hover</span>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.windowSnap !== false}
                  onChange={(e) => onUpdateSettings({ windowSnap: e.target.checked })}
                />
                <span>Snap Windows to Screen Edges</span>
              </label>
            </div>
          </div>
        )}

        {activeCat === 'session' && (
          <div className="ks-section">
            <h3>Session and Startup</h3>
            <div className="ks-grid-2">
              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.autoStartTerminal !== false}
                  onChange={(e) => onUpdateSettings({ autoStartTerminal: e.target.checked })}
                />
                <span>Launch QTerminal automatically on login</span>
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={settings.confirmOnLogout !== false}
                  onChange={(e) => onUpdateSettings({ confirmOnLogout: e.target.checked })}
                />
                <span>Prompt confirmation on Log Out / Restart / Shut Down</span>
              </label>
            </div>
            <div className="ks-danger-box">
              <strong>Virtual Storage Maintenance</strong>
              <p>Reset `/home/krishna` back to default Kali directories and starter projects.</p>
              <button type="button" className="ks-reset-btn" onClick={handleReset}>
                {resetDone ? 'Virtual Filesystem Reset!' : 'Reset Virtual Filesystem'}
              </button>
            </div>
          </div>
        )}

        {activeCat === 'network' && (
          <div className="ks-section">
            <h3>Network (Simulated Virtual Interfaces)</h3>
            <div className="ks-kv-list">
              <div><span>eth0 (NAT)</span><code>10.0.2.15 / 24 (UP)</code></div>
              <div><span>wlan0 (Wi-Fi)</span><code>Kali-Lab-5G (Connected)</code></div>
              <div><span>lo (Loopback)</span><code>127.0.0.1 / 8</code></div>
              <div><span>DNS Resolver</span><code>127.0.0.53</code></div>
            </div>
          </div>
        )}

        {activeCat === 'sound' && (
          <div className="ks-section">
            <h3>Sound (PulseAudio)</h3>
            <div className="ks-grid-2">
              <label className="ks-control">
                <span>Output Volume ({settings.soundMuted ? 'Muted' : `${settings.soundVolume ?? 74}%`})</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={settings.soundMuted ? 0 : settings.soundVolume ?? 74}
                  onChange={(e) => onUpdateSettings({ soundMuted: false, soundVolume: Number(e.target.value) })}
                />
              </label>

              <label className="ks-control">
                <span>Input Microphone Gain ({settings.micVolume ?? 60}%)</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={settings.micVolume ?? 60}
                  onChange={(e) => onUpdateSettings({ micVolume: Number(e.target.value) })}
                />
              </label>

              <label className="ks-control checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(settings.soundMuted)}
                  onChange={(e) => onUpdateSettings({ soundMuted: e.target.checked })}
                />
                <span>Mute Master Output</span>
              </label>
            </div>
          </div>
        )}

        {activeCat === 'power' && (
          <div className="ks-section">
            <h3>Power Manager</h3>
            <div className="ks-grid-2">
              <label className="ks-control">
                <span>Power Profile</span>
                <select value={settings.powerMode || 'Performance'} onChange={(e) => onUpdateSettings({ powerMode: e.target.value })}>
                  <option value="Performance">Performance</option>
                  <option value="Balanced">Balanced</option>
                  <option value="Power Saver">Power Saver</option>
                </select>
              </label>

              <label className="ks-control">
                <span>Display Blank Timeout</span>
                <select value={settings.screenTimeout || '15 min'} onChange={(e) => onUpdateSettings({ screenTimeout: e.target.value })}>
                  <option value="5 min">5 minutes</option>
                  <option value="15 min">15 minutes</option>
                  <option value="Never">Never</option>
                </select>
              </label>

              <label className="ks-control">
                <span>Battery Status (Sim)</span>
                <code>94% — On AC Power</code>
              </label>
            </div>
          </div>
        )}

        {activeCat === 'java' && (
          <div className="ks-section">
            <h3>Java Runner &amp; Kali Backend Authentication</h3>
            <KaliJavaRunnerSettings />
          </div>
        )}
      </div>
    </div>
  );
};

export default KaliSettings;
