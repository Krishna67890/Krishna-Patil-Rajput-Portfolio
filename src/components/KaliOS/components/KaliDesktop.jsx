import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import kaliWallpaperGif from '../../../assets/kali.gif';
import KaliTopPanel from './KaliTopPanel';
import KaliAppLauncher from './KaliAppLauncher';
import KaliWindow from './KaliWindow';
import {
  KaliWallpaperSvg,
  KaliTerminalIcon,
  KaliFolderIcon,
  KaliBrowserIcon,
  KaliMonitorIcon,
  KaliSettingsIcon,
  KaliEditorIcon,
  KaliHandbookIcon,
  KaliNetworkIcon,
  KaliToolsIcon,
  KaliTrashIcon,
  KaliCodeStudioIcon,
  KaliPythonIcon,
  KaliNodeIcon,
  KaliGitIcon,
  KaliJavaIcon,
  KaliCertificatesIcon,
  KaliKrishnaStoresIcon,
} from './KaliLogo';
import KaliTerminal from '../apps/KaliTerminal';
import KaliFileManager from '../apps/KaliFileManager';
import KaliSettings from '../apps/KaliSettings';
import KaliSystemMonitor from '../apps/KaliSystemMonitor';
import KaliTextEditor from '../apps/KaliTextEditor';
import KaliToolsCenter from '../apps/KaliToolsCenter';
import KaliHandbookApp from '../apps/KaliHandbookApp';
import KaliNetworkAnalyzer from '../apps/KaliNetworkAnalyzer';
import { HOME_DIR, loadFs, loadFsAsync, resetFs, mkdir, writeFile, loadCustomWallpaper } from '../core/virtualFs';
import { logoutBackendSession } from '../core/kaliBackendClient';
import { generateKaliTxt } from '../data/kaliHandbookData';
import './KaliDesktop.css';

const KaliBrowser = lazy(() => import('../apps/KaliBrowser'));
const KaliCodeStudio = lazy(() => import('../apps/KaliCodeStudio'));
const KaliPythonIDE = lazy(() => import('../apps/KaliPythonIDE'));
const KaliJavaIDE = lazy(() => import('../apps/KaliJavaIDE'));
const KaliNodeStudio = lazy(() => import('../apps/KaliNodeStudio'));
const KaliGitManager = lazy(() => import('../apps/KaliGitManager'));
const KaliCertificatesApp = lazy(() => import('../apps/KaliCertificatesApp'));

const SETTINGS_KEY = 'kali_sim_settings_v2';

const DEFAULT_SETTINGS = {
  wallpaper: 'kali-gif',
  theme: 'Kali-Dark',
  iconTheme: 'Flat-Remix-Blue-Dark',
  pointerTheme: 'default',
  fontFamily: 'Cantarell',
  terminalFontSize: 13,
  iconSize: 'normal',
  iconArrangement: 'vertical',
  showDesktopIcons: true,
  enableDesktopContextMenu: true,
  workspaceCount: 4,
  resolution: '1920x1080',
  displayScale: '100%',
  orientation: 'normal',
  panelSize: 38,
  panelPosition: 'top',
  panelShowLaunchers: true,
  panelShowWifi: true,
  panelShowBluetooth: true,
  panelShowClipboard: true,
  panelShowBattery: true,
  enableAltTab: true,
  pointerSpeed: 5,
  naturalScroll: false,
  tapToClick: true,
  windowButtonLayout: 'right',
  focusFollowsMouse: false,
  windowSnap: true,
  autoStartTerminal: true,
  confirmOnLogout: true,
  soundVolume: 74,
  soundMuted: false,
  micVolume: 60,
  powerMode: 'Performance',
  screenTimeout: '15 min',
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (e) {
    // ignore
  }
  return DEFAULT_SETTINGS;
}

const KRISHNASTORES_URL = 'https://krishnastores.vercel.app/';

const DESKTOP_ICONS = [
  { id: 'files', label: 'Home', icon: <KaliFolderIcon size={38} /> },
  { id: 'filesystem', label: 'File System', icon: <KaliFolderIcon size={38} /> },
  { id: 'trash', label: 'Trash', icon: <KaliTrashIcon size={36} /> },
  { id: 'terminal', label: 'Terminal', icon: <KaliTerminalIcon size={38} /> },
  { id: 'browser', label: 'Mozilla Firefox', icon: <KaliBrowserIcon size={38} /> },
  { id: 'vscode', label: 'Visual Studio Code', icon: <KaliCodeStudioIcon size={38} /> },
  { id: 'tools', label: 'Kali Tools', icon: <KaliToolsIcon size={38} /> },
  { id: 'handbook', label: 'Command Handbook', icon: <KaliHandbookIcon size={38} /> },
  { id: 'kali-txt', label: 'kali.txt', icon: <KaliEditorIcon size={38} /> },
  { id: 'certificates', label: 'Certificates', icon: <KaliCertificatesIcon size={38} /> },
  { id: 'krishnastores', label: 'KrishnaStores', icon: <KaliKrishnaStoresIcon size={38} /> },
];

const APP_META = {
  terminal: { title: 'krishna@kali: ~', width: 760, height: 465, icon: <KaliTerminalIcon size={14} /> },
  files: { title: 'krishna - File Manager', width: 780, height: 480, icon: <KaliFolderIcon size={14} /> },
  browser: { title: 'Mozilla Firefox', width: 960, height: 580, icon: <KaliBrowserIcon size={14} /> },
  vscode: { title: 'Visual Studio Code', width: 1040, height: 620, icon: <KaliCodeStudioIcon size={14} /> },
  python: { title: 'Python IDE (Pyodide WASM)', width: 860, height: 540, icon: <KaliPythonIcon size={14} /> },
  java: { title: 'Java Development', width: 860, height: 540, icon: <KaliJavaIcon size={14} /> },
  node: { title: 'Node.js Studio (Web Worker)', width: 860, height: 540, icon: <KaliNodeIcon size={14} /> },
  git: { title: 'Git Manager (isomorphic-git)', width: 860, height: 540, icon: <KaliGitIcon size={14} /> },
  certificates: { title: 'Certificates', width: 880, height: 560, icon: <KaliCertificatesIcon size={14} /> },
  settings: { title: 'Settings', width: 650, height: 460, icon: <KaliSettingsIcon size={14} /> },
  monitor: { title: 'Task Manager', width: 690, height: 455, icon: <KaliMonitorIcon size={14} /> },
  editor: { title: 'Mousepad', width: 670, height: 445, icon: <KaliEditorIcon size={14} /> },
  tools: { title: 'Kali Tools', width: 820, height: 520, icon: <KaliToolsIcon size={14} /> },
  handbook: { title: 'Kali Command Handbook (kali.txt)', width: 840, height: 520, icon: <KaliHandbookIcon size={14} /> },
  network: { title: 'Network Analyzer', width: 740, height: 465, icon: <KaliNetworkIcon size={14} /> },
};

const KaliDesktop = ({
  isFullscreen,
  onToggleFullscreen,
  onLock,
  onLogout,
  onRestart,
  onShutdown,
  onExitPortfolio,
}) => {
  const [fsTree, setFsTree] = useState(() => loadFs());
  const [settings, setSettings] = useState(() => loadSettings());
  const [windows, setWindows] = useState([]);
  const [activeWindowId, setActiveWindowId] = useState(null);
  const [workspace, setWorkspace] = useState(1);
  const [isLauncherOpen, setIsLauncherOpen] = useState(false);
  const [selectedIcon, setSelectedIcon] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [desktopModal, setDesktopModal] = useState(null);
  const [desktopInput, setDesktopInput] = useState('');
  const [altTabState, setAltTabState] = useState(null); // { ids: [], idx: number } | null
  const [powerConfirm, setPowerConfirm] = useState(null); // 'logout' | 'switch' | 'restart' | 'shutdown' | null
  const [recentAppIds, setRecentAppIds] = useState(['terminal', 'browser', 'vscode']);
  const [notifications, setNotifications] = useState([
    'XFCE Session started for krishna@kali',
    'NetworkManager: eth0 connected (10.0.2.15)',
  ]);
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState('');
  const zCounterRef = useRef(100);
  const initialTerminalOpenedRef = useRef(false);
  const fsMutatedRef = useRef(false);

  const setFsTreeSynced = useCallback((updater) => {
    fsMutatedRef.current = true;
    setFsTree(updater);
  }, []);

  useEffect(() => {
    let active = true;
    loadFsAsync().then((idbTree) => {
      if (active && !fsMutatedRef.current && idbTree) {
        setFsTree(idbTree);
      }
    });
    loadCustomWallpaper().then((dataUrl) => {
      if (active && dataUrl) setCustomWallpaperUrl(dataUrl);
    });
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch (e) {
        // ignore
      }
      return next;
    });
  }, []);

  const handleDownloadKaliTxt = useCallback(() => {
    const content = generateKaliTxt();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kali.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setNotifications((prev) => [...prev, 'Saved kali.txt to Downloads']);
  }, []);

  const openApp = useCallback(
    (appId, options = {}) => {
      if (appId === 'portfolio') {
        onExitPortfolio();
        return;
      }

      let resolvedAppId = appId;
      let resolvedOptions = { ...options };

      if (appId === 'krishnastores') {
        resolvedAppId = 'browser';
        resolvedOptions = { initialUrl: KRISHNASTORES_URL, ...options };
      } else if (appId === 'kali-txt') {
        resolvedAppId = 'editor';
        resolvedOptions = { filePath: `${HOME_DIR}/kali.txt`, ...options };
      } else if (appId === 'filesystem') {
        resolvedAppId = 'files';
        resolvedOptions = { path: '/', ...options };
      } else if (appId === 'trash') {
        resolvedAppId = 'files';
        resolvedOptions = { path: '/tmp', ...options };
      }

      const meta = APP_META[resolvedAppId];
      if (!meta) return;

      setRecentAppIds((prev) => [resolvedAppId, ...prev.filter((id) => id !== resolvedAppId)].slice(0, 8));

      zCounterRef.current += 1;
      const nextZ = zCounterRef.current;

      if (resolvedAppId !== 'terminal') {
        const existing = windows.find((w) => w.appId === resolvedAppId && w.workspace === workspace);
        if (existing) {
          setWindows((prev) =>
            prev.map((w) =>
              w.id === existing.id
                ? { ...w, minimized: false, zIndex: nextZ, options: { ...w.options, ...resolvedOptions } }
                : w
            )
          );
          setActiveWindowId(existing.id);
          return;
        }
      }

      const offset = (windows.length % 6) * 24;
      const maxW = Math.min(meta.width, window.innerWidth - 24);
      const maxH = Math.min(meta.height, window.innerHeight - 54);
      const winId = `${resolvedAppId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

      const newWin = {
        id: winId,
        appId: resolvedAppId,
        title: meta.title,
        icon: meta.icon,
        x: Math.max(12, Math.min(window.innerWidth - maxW - 12, 115 + offset)),
        y: Math.max(36, Math.min(window.innerHeight - maxH - 12, 48 + offset)),
        width: maxW,
        height: maxH,
        minimized: false,
        maximized: false,
        zIndex: nextZ,
        workspace,
        options: resolvedOptions,
      };

      setWindows((prev) => [...prev, newWin]);
      setActiveWindowId(winId);
    },
    [windows, workspace, onExitPortfolio]
  );

  useEffect(() => {
    if (!initialTerminalOpenedRef.current) {
      initialTerminalOpenedRef.current = true;
      if (settings.autoStartTerminal !== false) {
        openApp('terminal', { initialCommand: 'neofetch' });
      }
    }
  }, [openApp, settings.autoStartTerminal]);

  const focusWindow = useCallback((id) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, zIndex: nextZ, minimized: false } : w)));
    setActiveWindowId(id);
  }, []);

  const closeWindow = useCallback((id) => {
    setWindows((prev) => prev.filter((w) => w.id !== id));
    setActiveWindowId((curr) => (curr === id ? null : curr));
  }, []);

  const minimizeWindow = useCallback((id) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, minimized: true } : w)));
  }, []);

  const toggleMaximizeWindow = useCallback((id) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, maximized: !w.maximized } : w)));
  }, []);

  const updateWindowBounds = useCallback((id, bounds) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, ...bounds } : w)));
  }, []);

  const handleFocusOrToggle = useCallback(
    (id) => {
      const target = windows.find((w) => w.id === id);
      if (!target) return;
      if (target.minimized || activeWindowId !== id) {
        focusWindow(id);
      } else {
        minimizeWindow(id);
      }
    },
    [windows, activeWindowId, focusWindow, minimizeWindow]
  );

  const workspaceWindows = windows.filter((w) => w.workspace === workspace);

  // Global XFCE Shortcuts (Alt+T, Alt+F1, Alt+F4, Alt+Tab, F11, Esc)
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey && e.altKey && e.key.toLowerCase() === 't') || (e.altKey && e.key.toLowerCase() === 't')) {
        e.preventDefault();
        openApp('terminal');
      } else if (e.altKey && e.key === 'F1') {
        e.preventDefault();
        setIsLauncherOpen((o) => !o);
      } else if (e.altKey && e.key === 'F4' && activeWindowId) {
        e.preventDefault();
        closeWindow(activeWindowId);
      } else if (e.altKey && e.key === 'Tab' && settings.enableAltTab !== false) {
        e.preventDefault();
        const wsWins = windows.filter((w) => w.workspace === workspace);
        if (wsWins.length === 0) return;
        setAltTabState((prev) => {
          if (!prev) {
            const ids = wsWins.map((w) => w.id);
            const curIdx = ids.indexOf(activeWindowId);
            const nextIdx = (curIdx + 1) % ids.length;
            return { ids, idx: nextIdx };
          }
          return { ...prev, idx: (prev.idx + 1) % prev.ids.length };
        });
      } else if (e.key === 'F11') {
        e.preventDefault();
        onToggleFullscreen();
      } else if (e.key === 'Escape') {
        setContextMenu(null);
        setIsLauncherOpen(false);
        setAltTabState(null);
      }
    };

    const onKeyUp = (e) => {
      if (e.key === 'Alt' && altTabState) {
        const chosenId = altTabState.ids[altTabState.idx];
        setAltTabState(null);
        if (chosenId) focusWindow(chosenId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [openApp, activeWindowId, closeWindow, onToggleFullscreen, windows, workspace, altTabState, focusWindow, settings.enableAltTab]);

  const handleRequestPowerAction = useCallback(
    (action) => {
      if (action === 'lock') {
        onLock();
        return;
      }
      if (settings.confirmOnLogout === false) {
        logoutBackendSession().catch(() => {});
        if (action === 'logout' || action === 'switch') onLogout();
        else if (action === 'restart') onRestart();
        else if (action === 'shutdown') onShutdown();
        return;
      }
      setPowerConfirm(action);
    },
    [onLock, onLogout, onRestart, onShutdown, settings.confirmOnLogout]
  );

  const executePowerAction = useCallback(() => {
    const act = powerConfirm;
    setPowerConfirm(null);
    logoutBackendSession().catch(() => {});
    if (act === 'logout' || act === 'switch') onLogout();
    else if (act === 'restart') onRestart();
    else if (act === 'shutdown') onShutdown();
  }, [powerConfirm, onLogout, onRestart, onShutdown]);

  const handleContextMenu = (e) => {
    if (settings.enableDesktopContextMenu === false) return;
    if (e.target.closest('.xfwm-window') || e.target.closest('.xfce-panel') || e.target.closest('.whisker-menu')) return;
    e.preventDefault();
    const x = Math.min(e.clientX, window.innerWidth - 215);
    const y = Math.min(e.clientY, window.innerHeight - 250);
    setContextMenu({ x, y });
  };

  const handleCreateDesktopItem = (e) => {
    e.preventDefault();
    const clean = desktopInput.trim();
    if (!clean) return;
    const path = `${HOME_DIR}/Desktop/${clean}`;
    const res = desktopModal === 'folder' ? mkdir(fsTree, path, true) : writeFile(fsTree, path, '');
    if (res.ok) {
      setFsTreeSynced(res.fs);
    }
    setDesktopModal(null);
    setDesktopInput('');
  };

  const lazyFallback = (label) => (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#11151d', color: '#93c5fd', fontFamily: 'monospace', fontSize: '13px' }}>
      Loading {label}...
    </div>
  );

  const renderAppBody = (win) => {
    switch (win.appId) {
      case 'terminal':
        return (
          <KaliTerminal
            fsTree={fsTree}
            setFsTree={setFsTreeSynced}
            terminalFontSize={settings.terminalFontSize}
            openApp={openApp}
            initialCommand={win.options?.initialCommand || ''}
            onCloseWindow={() => closeWindow(win.id)}
          />
        );
      case 'files':
        return (
          <KaliFileManager
            fsTree={fsTree}
            setFsTree={setFsTreeSynced}
            initialPath={win.options?.path}
            onOpenFileInEditor={(filePath) => openApp('editor', { filePath })}
            onOpenInCodeStudio={(filePath) => openApp('vscode', { filePath })}
            onDownloadKaliTxt={handleDownloadKaliTxt}
          />
        );
      case 'browser':
        return (
          <Suspense fallback={lazyFallback('Firefox ESR Browser')}>
            <KaliBrowser
              fsTree={fsTree}
              setFsTree={setFsTreeSynced}
              initialUrl={win.options?.initialUrl}
              onOpenHandbook={() => openApp('handbook')}
              onOpenTools={() => openApp('tools')}
              onExitPortfolio={onExitPortfolio}
            />
          </Suspense>
        );
      case 'vscode':
        return (
          <Suspense fallback={lazyFallback('Kali Code Studio')}>
            <KaliCodeStudio
              fsTree={fsTree}
              setFsTree={setFsTreeSynced}
              openApp={openApp}
              initialFilePath={win.options?.filePath}
            />
          </Suspense>
        );
      case 'python':
        return (
          <Suspense fallback={lazyFallback('Python IDE')}>
            <KaliPythonIDE
              fsTree={fsTree}
              setFsTree={setFsTreeSynced}
              initialFilePath={win.options?.filePath}
            />
          </Suspense>
        );
      case 'java':
        return (
          <Suspense fallback={lazyFallback('Java Development')}>
            <KaliJavaIDE
              fsTree={fsTree}
              setFsTree={setFsTreeSynced}
              initialFilePath={win.options?.filePath}
            />
          </Suspense>
        );
      case 'node':
        return (
          <Suspense fallback={lazyFallback('Node.js Studio')}>
            <KaliNodeStudio
              fsTree={fsTree}
              setFsTree={setFsTreeSynced}
              initialFilePath={win.options?.filePath}
            />
          </Suspense>
        );
      case 'git':
        return (
          <Suspense fallback={lazyFallback('Git Manager')}>
            <KaliGitManager
              fsTree={fsTree}
              setFsTree={setFsTreeSynced}
            />
          </Suspense>
        );
      case 'certificates':
        return (
          <Suspense fallback={lazyFallback('Certificates')}>
            <KaliCertificatesApp />
          </Suspense>
        );
      case 'settings':
        return (
          <KaliSettings
            settings={settings}
            onUpdateSettings={updateSettings}
            onResetFs={() => setFsTreeSynced(resetFs())}
            initialTab={win.options?.initialTab}
            customWallpaperUrl={customWallpaperUrl}
            onCustomWallpaperChange={setCustomWallpaperUrl}
          />
        );
      case 'monitor':
        return <KaliSystemMonitor />;
      case 'editor':
        return (
          <KaliTextEditor
            fsTree={fsTree}
            setFsTree={setFsTreeSynced}
            initialFilePath={win.options?.filePath}
          />
        );
      case 'tools':
        return (
          <KaliToolsCenter
            initialToolId={win.options?.toolId}
            onRunInTerminal={(cmd) => openApp('terminal', { initialCommand: cmd })}
          />
        );
      case 'handbook':
        return (
          <KaliHandbookApp
            onDownloadKaliTxt={handleDownloadKaliTxt}
            onRunInTerminal={(cmd) => openApp('terminal', { initialCommand: cmd })}
          />
        );
      case 'network':
        return <KaliNetworkAnalyzer />;
      default:
        return null;
    }
  };

  const desktopFiles = Object.values(fsTree.children?.home?.children?.krishna?.children?.Desktop?.children || {});

  const panelHeight = settings.panelSize || 38;
  const panelPosition = settings.panelPosition || 'top';

  return (
    <div
      className={`xfce-desktop icon-size-${settings.iconSize} theme-${(settings.theme || 'Kali-Dark').toLowerCase()} icons-${settings.iconArrangement || 'vertical'}`}
      style={{
        cursor: settings.pointerTheme === 'crosshair' ? 'crosshair' : settings.pointerTheme === 'pointer' ? 'pointer' : 'default',
        fontFamily: settings.fontFamily ? `'${settings.fontFamily}', 'Noto Sans', sans-serif` : undefined,
      }}
      onContextMenu={handleContextMenu}
      onClick={() => {
        setContextMenu(null);
        setSelectedIcon(null);
      }}
    >
      {/* Active Desktop Screen / Wallpaper */}
      {settings.wallpaper === 'custom' && customWallpaperUrl ? (
        <img
          src={customWallpaperUrl}
          alt=""
          className="kali-animated-wallpaper"
          aria-hidden="true"
          draggable={false}
        />
      ) : settings.wallpaper &&
        settings.wallpaper !== 'kali-gif' &&
        ['kali-layers', 'kali-cubes', 'kali-metal', 'kali-noir'].includes(settings.wallpaper) ? (
        <KaliWallpaperSvg variant={settings.wallpaper} />
      ) : (
        <img
          src={kaliWallpaperGif}
          alt=""
          className="kali-animated-wallpaper"
          aria-hidden="true"
          draggable={false}
        />
      )}

      {/* XFCE Panel */}
      <KaliTopPanel
        windows={workspaceWindows}
        activeWindowId={activeWindowId}
        isLauncherOpen={isLauncherOpen}
        onToggleLauncher={() => setIsLauncherOpen((o) => !o)}
        onOpenApp={openApp}
        onOpenFile={(filePath) => openApp('editor', { filePath })}
        onFocusOrToggleWindow={handleFocusOrToggle}
        workspace={workspace}
        workspaceCount={settings.workspaceCount || 4}
        onChangeWorkspace={setWorkspace}
        isFullscreen={isFullscreen}
        onToggleFullscreen={onToggleFullscreen}
        onRequestPowerAction={handleRequestPowerAction}
        onExitPortfolio={onExitPortfolio}
        notifications={notifications}
        onClearNotifications={() => setNotifications([])}
        settings={settings}
        onUpdateSettings={updateSettings}
      />

      {/* Whisker Applications Menu */}
      <KaliAppLauncher
        isOpen={isLauncherOpen}
        onClose={() => setIsLauncherOpen(false)}
        onOpenApp={openApp}
        recentAppIds={recentAppIds}
        onDownloadKaliTxt={handleDownloadKaliTxt}
        onExitPortfolio={onExitPortfolio}
        onRequestPowerAction={handleRequestPowerAction}
        panelHeight={panelHeight}
        panelPosition={panelPosition}
      />

      {/* XFCE Desktop Icons */}
      {settings.showDesktopIcons !== false && (
        <div
          className="xfce-desktop-icons"
          style={panelPosition === 'top' ? { top: `${panelHeight + 8}px`, bottom: '8px' } : { top: '8px', bottom: `${panelHeight + 8}px` }}
          onClick={(e) => e.stopPropagation()}
        >
        {DESKTOP_ICONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`xfce-desktop-icon ${selectedIcon === item.id ? 'selected' : ''}`}
            onClick={() => {
              setSelectedIcon(item.id);
              if (window.innerWidth <= 768) {
                openApp(item.id);
              }
            }}
            onDoubleClick={() => openApp(item.id)}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setSelectedIcon(item.id);
              const x = Math.min(e.clientX, window.innerWidth - 215);
              const y = Math.min(e.clientY, window.innerHeight - 160);
              setContextMenu({ x, y, iconId: item.id, label: item.label });
            }}
          >
            <span className="xfce-dicon-img">{item.icon}</span>
            <span className="xfce-dicon-label">{item.label}</span>
          </button>
        ))}

        {desktopFiles
          .filter((f) => !['README.txt', 'lab-notes.md', 'kali.txt'].includes(f.name))
          .map((f) => (
            <button
              key={`vfs-${f.name}`}
              type="button"
              className={`xfce-desktop-icon ${selectedIcon === f.name ? 'selected' : ''}`}
              onClick={() => {
                setSelectedIcon(f.name);
                if (window.innerWidth <= 768) {
                  f.type === 'dir'
                    ? openApp('files', { path: `${HOME_DIR}/Desktop/${f.name}` })
                    : openApp('editor', { filePath: `${HOME_DIR}/Desktop/${f.name}` });
                }
              }}
              onDoubleClick={() =>
                f.type === 'dir'
                  ? openApp('files', { path: `${HOME_DIR}/Desktop/${f.name}` })
                  : openApp('editor', { filePath: `${HOME_DIR}/Desktop/${f.name}` })
              }
            >
              <span className="xfce-dicon-img">
                {f.type === 'dir' ? <KaliFolderIcon size={38} /> : <KaliEditorIcon size={38} />}
              </span>
              <span className="xfce-dicon-label">{f.name}</span>
            </button>
          ))}
      </div>
      )}

      {/* Active Workspace Windows */}
      {workspaceWindows.map((win) => (
        <KaliWindow
          key={win.id}
          win={win}
          isActive={activeWindowId === win.id}
          onFocus={focusWindow}
          onClose={closeWindow}
          onMinimize={minimizeWindow}
          onToggleMaximize={toggleMaximizeWindow}
          onUpdateBounds={updateWindowBounds}
          panelHeight={panelHeight}
          panelPosition={panelPosition}
          buttonLayout={settings.windowButtonLayout || 'right'}
          focusFollowsMouse={Boolean(settings.focusFollowsMouse)}
          windowSnap={settings.windowSnap !== false}
        >
          {renderAppBody(win)}
        </KaliWindow>
      ))}

      {/* Alt+Tab Application Switcher Overlay */}
      {altTabState && (
        <div className="xfwm-alttab-overlay" role="dialog" aria-label="Application Switcher">
          <div className="xfwm-alttab-list">
            {altTabState.ids.map((id, i) => {
              const w = windows.find((x) => x.id === id);
              if (!w) return null;
              return (
                <div key={id} className={`xfwm-alttab-item ${i === altTabState.idx ? 'selected' : ''}`}>
                  <span className="xfwm-alttab-icon">{w.icon}</span>
                  <span>{w.title}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Traditional XFCE Right-Click Desktop / Shortcut Menu */}
      {contextMenu && (
        <div
          className="xfce-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.iconId ? (
            <>
              <button type="button" onClick={() => { const id = contextMenu.iconId; setContextMenu(null); openApp(id); }}>
                Open {contextMenu.label}
              </button>
              {contextMenu.iconId === 'krishnastores' && (
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    window.open(KRISHNASTORES_URL, '_blank', 'noopener,noreferrer');
                  }}
                >
                  Open in New Browser Tab ↗
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" onClick={() => { setContextMenu(null); openApp('terminal'); }}>
                Open Terminal Here
              </button>
              <button type="button" onClick={() => { setContextMenu(null); setDesktopModal('folder'); setDesktopInput(''); }}>
                Create Folder...
              </button>
              <button type="button" onClick={() => { setContextMenu(null); setDesktopModal('file'); setDesktopInput(''); }}>
                Create Document → Empty File...
              </button>
              <div className="xfce-ctx-sep" />
              <button type="button" onClick={() => { setContextMenu(null); openApp('files'); }}>
                Open in File Manager
              </button>
              <button type="button" onClick={() => { setContextMenu(null); setIsLauncherOpen(true); }}>
                Applications
              </button>
              <button type="button" onClick={() => { setContextMenu(null); openApp('settings'); }}>
                Desktop Settings...
              </button>
              <div className="xfce-ctx-sep" />
              <button type="button" onClick={() => { setContextMenu(null); onToggleFullscreen(); }}>
                {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              </button>
              <button type="button" className="accent" onClick={() => { setContextMenu(null); onExitPortfolio(); }}>
                Exit to Portfolio
              </button>
            </>
          )}
        </div>
      )}

      {/* Create Folder / Empty File Modal */}
      {desktopModal && (
        <div className="xfce-modal-bg" onClick={() => setDesktopModal(null)}>
          <form className="xfce-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateDesktopItem}>
            <div className="xfce-modal-title">
              {desktopModal === 'folder' ? 'Create New Folder' : 'Create New File'}
            </div>
            <input
              type="text"
              placeholder={desktopModal === 'folder' ? 'New Folder' : 'untitled.txt'}
              value={desktopInput}
              onChange={(e) => setDesktopInput(e.target.value)}
              autoFocus
            />
            <div className="xfce-modal-actions">
              <button type="button" onClick={() => setDesktopModal(null)}>Cancel</button>
              <button type="submit" className="primary">Create</button>
            </div>
          </form>
        </div>
      )}

      {/* XFCE Session Confirmation Dialog (Log Out / Switch User / Restart / Shut Down) */}
      {powerConfirm && (
        <div className="xfce-modal-bg" onClick={() => setPowerConfirm(null)}>
          <div className="xfce-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Session Confirmation">
            <div className="xfce-modal-title">
              {powerConfirm === 'logout'
                ? 'Log Out krishna@kali?'
                : powerConfirm === 'switch'
                ? 'Switch User Session?'
                : powerConfirm === 'restart'
                ? 'Restart Kali Linux?'
                : 'Shut Down Kali Linux?'}
            </div>
            <p style={{ fontSize: '12px', color: '#cbd5e1', margin: 0, lineHeight: 1.45 }}>
              {windows.length > 0
                ? `${windows.length} open application window(s) will close. Any unsaved editor buffers should be saved first; saved VFS files and settings persist in IndexedDB.`
                : 'Close the active XFCE desktop session? Saved files and preferences remain persisted.'}
            </p>
            <div className="xfce-modal-actions">
              <button type="button" onClick={() => setPowerConfirm(null)}>Cancel</button>
              <button type="button" className="primary" onClick={executePowerAction}>
                {powerConfirm === 'logout'
                  ? 'Log Out'
                  : powerConfirm === 'switch'
                  ? 'Switch User'
                  : powerConfirm === 'restart'
                  ? 'Restart'
                  : 'Shut Down'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KaliDesktop;
