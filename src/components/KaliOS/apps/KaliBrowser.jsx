import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { HOME_DIR, getNode, writeFile } from '../core/virtualFs';
import { triggerBlobDownload } from '../core/zipExport';
import {
  DEFAULT_BOOKMARK_FOLDERS,
  DEFAULT_SHORTCUTS,
  GOOGLE_SERVICES,
  mergeInitialBookmarks,
  idbGetFirefoxState,
  idbSetFirefoxState,
} from '../core/firefoxData';
import './KaliBrowser.css';

const BOOKMARKS_KEY = 'kali_firefox_bookmarks_v3';
const FOLDERS_KEY = 'kali_firefox_folders_v3';
const SHORTCUTS_KEY = 'kali_firefox_shortcuts_v3';
const HISTORY_KEY = 'kali_firefox_history_v3';
const SETTINGS_KEY = 'kali_firefox_settings_v3';
const TABS_KEY = 'kali_firefox_tabs_v3';

const FRAME_BLOCKED_DOMAINS = [
  'google.com',
  'mail.google.com',
  'drive.google.com',
  'docs.google.com',
  'sheets.google.com',
  'slides.google.com',
  'maps.google.com',
  'calendar.google.com',
  'photos.google.com',
  'translate.google.com',
  'meet.google.com',
  'keep.google.com',
  'contacts.google.com',
  'news.google.com',
  'play.google.com',
  'youtube.com',
  'youtu.be',
  'github.com',
  'linkedin.com',
  'instagram.com',
  'stackoverflow.com',
  'npmjs.com',
  'reddit.com',
  'x.com',
  'twitter.com',
  'facebook.com',
  'gumroad.com',
  'kali.org',
  'developer.mozilla.org',
  'kaggle.com',
  'learn.microsoft.com',
  'credly.com',
  'hack2skill.com',
  'linktr.ee',
];

function isFrameBlockedHost(urlStr) {
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    return FRAME_BLOCKED_DOMAINS.some((d) => host === d || host.endsWith('.' + d));
  } catch {
    return false;
  }
}

function makeTab(url = 'about:home', isPrivate = false) {
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: url === 'about:home' ? (isPrivate ? 'Private Browsing' : 'New Tab') : url,
    history: [url],
    histIdx: 0,
    loading: false,
    reloadKey: 0,
    isPrivate,
    forceEmbed: false,
    externalOpened: false,
    popupBlocked: false,
  };
}

function loadStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return fallback;
}

function openExternalUrl(url) {
  try {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    return Boolean(win);
  } catch {
    return false;
  }
}

const FirefoxMark = ({ size = 18, isPrivate = false }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill={isPrivate ? '#7c3aed' : '#ff7139'} />
    <path
      d="M12 4a8 8 0 1 0 7.5 10.8A6.2 6.2 0 0 1 12 18a6 6 0 0 1-1.6-11.8c.5-.8 1-1.5 1.6-2.2z"
      fill={isPrivate ? '#4c1d95' : '#0c68b8'}
    />
    <circle cx="12" cy="12" r="4.2" fill={isPrivate ? '#a78bfa' : '#ffbd4f'} />
  </svg>
);

const GoogleLogoSvg = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24z" />
    <path fill="#FBBC05" d="M5.2 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4-3.1z" />
    <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3.1c.9-2.9 3.6-5 6.8-5z" />
  </svg>
);

const KaliBrowser = ({
  fsTree,
  setFsTree,
  onOpenHandbook,
  onOpenTools,
  onExitPortfolio,
  initialUrl,
}) => {
  const [tabs, setTabs] = useState(() => {
    if (initialUrl) return [makeTab(initialUrl, false)];
    const saved = loadStored(TABS_KEY, null);
    if (Array.isArray(saved) && saved.length > 0) return saved;
    return [makeTab('about:home', false)];
  });
  const [activeTabId, setActiveTabId] = useState(() => tabs[0].id);
  const [address, setAddress] = useState(initialUrl || 'about:home');

  const [bookmarks, setBookmarks] = useState(() =>
    mergeInitialBookmarks(loadStored(BOOKMARKS_KEY, []))
  );
  const [folders, setFolders] = useState(() => {
    const saved = loadStored(FOLDERS_KEY, DEFAULT_BOOKMARK_FOLDERS);
    return Array.from(new Set([...DEFAULT_BOOKMARK_FOLDERS, ...(Array.isArray(saved) ? saved : [])]));
  });
  const [shortcuts, setShortcuts] = useState(() => loadStored(SHORTCUTS_KEY, DEFAULT_SHORTCUTS));
  const [browsingHistory, setBrowsingHistory] = useState(() => loadStored(HISTORY_KEY, []));
  const [downloads, setDownloads] = useState([]);
  const [extensions, setExtensions] = useState([
    { id: 'ublock', name: 'uBlock Origin (Sim)', desc: 'Tracker protection active', enabled: true },
    { id: 'https-only', name: 'HTTPS-Only Mode', desc: 'Upgrade HTTP URLs when supported', enabled: true },
    { id: 'kali-vfs', name: 'Kali VFS Previewer', desc: 'Preview ~/Projects/WebProject', enabled: true },
  ]);
  const [browserSettings, setBrowserSettings] = useState(() =>
    loadStored(SETTINGS_KEY, {
      searchEngine: 'google',
      homepage: 'about:home',
      newTabWallpaper: 'kali-dark',
      novncUrl: '',
    })
  );

  const [zoom, setZoom] = useState(100);
  const [isBrowserFs, setIsBrowserFs] = useState(false);
  const [openPopover, setOpenPopover] = useState(null); // 'identity' | 'downloads' | 'extensions' | 'menu' | 'google-apps' | 'folder:<name>' | null
  const [contextMenu, setContextMenu] = useState(null);

  // Search UI state
  const [newTabSearch, setNewTabSearch] = useState('');
  const [searchMode, setSearchMode] = useState('all'); // 'all' | 'isch' | 'vid' | 'nws' | 'maps' | 'shop'
  const [suggestions, setSuggestions] = useState([]);
  const [listeningVoice, setListeningVoice] = useState(false);

  // Bookmarks Manager state
  const [bmSearch, setBmSearch] = useState('');
  const [bmFolderFilter, setBmFolderFilter] = useState('All');
  const [bmForm, setBmForm] = useState({ title: '', url: '', folder: "Krishna's Websites", pinned: false });
  const [editingBmId, setEditingBmId] = useState(null);
  const [newFolderInput, setNewFolderInput] = useState('');
  const bmImportRef = useRef(null);

  // Modals / Mock Lab
  const [dvwaInput, setDvwaInput] = useState('');
  const [dvwaResult, setDvwaResult] = useState('');
  const [downloadConfirm, setDownloadConfirm] = useState(null);
  const [shortcutModal, setShortcutModal] = useState(false);
  const [newScTitle, setNewScTitle] = useState('');
  const [newScUrl, setNewScUrl] = useState('');

  const addressInputRef = useRef(null);
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const currentUrl = activeTab.history[activeTab.histIdx];

  // Hydrate durable state from IndexedDB on mount
  useEffect(() => {
    let mounted = true;
    Promise.all([
      idbGetFirefoxState('bookmarks'),
      idbGetFirefoxState('folders'),
      idbGetFirefoxState('history'),
      idbGetFirefoxState('settings'),
      idbGetFirefoxState('shortcuts'),
    ]).then(([idbBm, idbFld, idbHist, idbSet, idbSc]) => {
      if (!mounted) return;
      if (Array.isArray(idbBm) && idbBm.length > 0) setBookmarks(mergeInitialBookmarks(idbBm));
      if (Array.isArray(idbFld) && idbFld.length > 0) {
        setFolders(Array.from(new Set([...DEFAULT_BOOKMARK_FOLDERS, ...idbFld])));
      }
      if (Array.isArray(idbHist) && idbHist.length > 0) setBrowsingHistory(idbHist);
      if (idbSet && typeof idbSet === 'object') setBrowserSettings((s) => ({ ...s, ...idbSet }));
      if (Array.isArray(idbSc) && idbSc.length > 0) setShortcuts(idbSc);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setAddress(currentUrl);
  }, [currentUrl, activeTabId]);

  const lastInitialUrlRef = useRef(initialUrl);
  useEffect(() => {
    if (initialUrl && initialUrl !== lastInitialUrlRef.current) {
      lastInitialUrlRef.current = initialUrl;
      const nt = makeTab(initialUrl, false);
      setTabs((prev) => [...prev, nt]);
      setActiveTabId(nt.id);
    }
  }, [initialUrl]);

  useEffect(() => {
    try { localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks)); } catch {}
    idbSetFirefoxState('bookmarks', bookmarks);
  }, [bookmarks]);

  useEffect(() => {
    try { localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders)); } catch {}
    idbSetFirefoxState('folders', folders);
  }, [folders]);

  useEffect(() => {
    try { localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(shortcuts)); } catch {}
    idbSetFirefoxState('shortcuts', shortcuts);
  }, [shortcuts]);

  useEffect(() => {
    const trimmed = browsingHistory.slice(0, 120);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed)); } catch {}
    idbSetFirefoxState('history', trimmed);
  }, [browsingHistory]);

  useEffect(() => {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(browserSettings)); } catch {}
    idbSetFirefoxState('settings', browserSettings);
  }, [browserSettings]);

  useEffect(() => {
    const nonPrivateTabs = tabs.filter((t) => !t.isPrivate);
    if (nonPrivateTabs.length > 0) {
      try { localStorage.setItem(TABS_KEY, JSON.stringify(nonPrivateTabs.slice(0, 10))); } catch {}
    }
  }, [tabs]);

  // Suggestions derived from bookmarks + history
  useEffect(() => {
    const q = newTabSearch.trim().toLowerCase();
    if (!q) {
      setSuggestions([]);
      return;
    }
    const pool = [
      ...bookmarks.map((b) => ({ label: b.title, url: b.url })),
      ...browsingHistory.map((h) => ({ label: h.title, url: h.url })),
    ];
    const seen = new Set();
    const hits = [];
    for (const item of pool) {
      if (seen.has(item.url)) continue;
      if (item.label.toLowerCase().includes(q) || item.url.toLowerCase().includes(q)) {
        seen.add(item.url);
        hits.push(item);
      }
      if (hits.length >= 6) break;
    }
    setSuggestions(hits);
  }, [newTabSearch, bookmarks, browsingHistory]);

  const updateTab = useCallback((id, updater) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? updater(t) : t)));
  }, []);

  const recordHistory = useCallback((url, title, isPrivate) => {
    if (isPrivate || !url || url.startsWith('about:')) return;
    setBrowsingHistory((prev) => [
      { id: `${Date.now()}-${Math.random()}`, url, title: title || url, visitedAt: new Date().toLocaleTimeString() },
      ...prev.slice(0, 119),
    ]);
  }, []);

  const buildSearchUrl = useCallback(
    (query, vertical = searchMode, lucky = false) => {
      const q = encodeURIComponent(query.trim());
      if (browserSettings.searchEngine === 'duckduckgo') {
        return `https://duckduckgo.com/?q=${q}`;
      }
      if (vertical === 'maps') return `https://maps.google.com/?q=${q}`;
      if (vertical === 'isch') return `https://www.google.com/search?tbm=isch&q=${q}`;
      if (vertical === 'vid') return `https://www.google.com/search?tbm=vid&q=${q}`;
      if (vertical === 'nws') return `https://www.google.com/search?tbm=nws&q=${q}`;
      if (vertical === 'shop') return `https://www.google.com/search?tbm=shop&q=${q}`;
      return `https://www.google.com/search?q=${q}${lucky ? '&btnI=I' : ''}`;
    },
    [browserSettings.searchEngine, searchMode]
  );

  const navigate = useCallback(
    (rawInput, opts = {}) => {
      const { targetTabId = activeTab.id, openExternalOnBlocked = true, forceEmbed = false, lucky = false, vertical = searchMode } = opts;
      let target = String(rawInput || '').trim();
      if (!target) return;
      setOpenPopover(null);
      setContextMenu(null);

      const isInternal =
        target.startsWith('about:') ||
        target.startsWith('kali://') ||
        target.startsWith('http://') ||
        target.startsWith('https://');

      if (!isInternal) {
        if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(target) && !target.includes(' ')) {
          target = 'https://' + target;
        } else {
          target = buildSearchUrl(target, vertical, lucky);
        }
      }

      const blocked = !forceEmbed && target.startsWith('http') && !target.includes('.local') && isFrameBlockedHost(target);
      let externalOpened = false;
      let popupBlocked = false;

      if (blocked && openExternalOnBlocked) {
        externalOpened = openExternalUrl(target);
        popupBlocked = !externalOpened;
      }

      const tabTitle =
        target === 'about:home'
          ? activeTab.isPrivate
            ? 'Private Browsing'
            : 'New Tab'
          : target.startsWith('about:')
          ? target.replace('about:', 'Firefox ')
          : target.startsWith('kali://')
          ? 'Local Preview'
          : target.replace(/^https?:\/\//, '').split('/')[0];

      updateTab(targetTabId, (t) => {
        const sliced = t.history.slice(0, t.histIdx + 1);
        const nextHist = [...sliced, target];
        return {
          ...t,
          title: tabTitle,
          history: nextHist,
          histIdx: nextHist.length - 1,
          loading: !blocked && target.startsWith('http') && !target.includes('.local'),
          forceEmbed,
          externalOpened,
          popupBlocked,
        };
      });
      setAddress(target);
      recordHistory(target, tabTitle, activeTab.isPrivate);
    },
    [activeTab.id, activeTab.isPrivate, buildSearchUrl, recordHistory, searchMode, updateTab]
  );

  const handleBack = useCallback(() => {
    if (activeTab.histIdx <= 0) return;
    updateTab(activeTab.id, (t) => ({ ...t, histIdx: t.histIdx - 1, loading: false, forceEmbed: false }));
  }, [activeTab.histIdx, activeTab.id, updateTab]);

  const handleForward = useCallback(() => {
    if (activeTab.histIdx >= activeTab.history.length - 1) return;
    updateTab(activeTab.id, (t) => ({ ...t, histIdx: t.histIdx + 1, loading: false, forceEmbed: false }));
  }, [activeTab.histIdx, activeTab.history.length, activeTab.id, updateTab]);

  const handleReload = useCallback(() => {
    updateTab(activeTab.id, (t) => ({
      ...t,
      reloadKey: t.reloadKey + 1,
      loading: currentUrl.startsWith('http') && !currentUrl.includes('.local') && !isFrameBlockedHost(currentUrl),
    }));
  }, [activeTab.id, currentUrl, updateTab]);

  const handleStop = useCallback(() => {
    updateTab(activeTab.id, (t) => ({ ...t, loading: false }));
  }, [activeTab.id, updateTab]);

  const handleAddTab = useCallback(
    (url = 'about:home', isPrivate = false) => {
      const nt = makeTab(url, isPrivate);
      if (url.startsWith('http') && !url.includes('.local') && isFrameBlockedHost(url)) {
        nt.externalOpened = openExternalUrl(url);
        nt.popupBlocked = !nt.externalOpened;
        nt.title = url.replace(/^https?:\/\//, '').split('/')[0];
      }
      setTabs((prev) => [...prev, nt]);
      setActiveTabId(nt.id);
      setOpenPopover(null);
      setContextMenu(null);
    },
    []
  );

  const handleCloseTab = useCallback(
    (e, id) => {
      if (e) e.stopPropagation();
      setTabs((prev) => {
        if (prev.length === 1) {
          const fresh = makeTab('about:home', false);
          setActiveTabId(fresh.id);
          return [fresh];
        }
        const next = prev.filter((t) => t.id !== id);
        if (activeTabId === id) setActiveTabId(next[next.length - 1].id);
        return next;
      });
    },
    [activeTabId]
  );

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 't') {
      e.preventDefault();
      handleAddTab('about:home', activeTab.isPrivate);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w') {
      e.preventDefault();
      handleCloseTab(null, activeTab.id);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      addressInputRef.current?.focus();
      addressInputRef.current?.select();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      handleReload();
    } else if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      handleBack();
    } else if (e.altKey && e.key === 'ArrowRight') {
      e.preventDefault();
      handleForward();
    }
  };

  const isBookmarked = bookmarks.some((b) => b.url === currentUrl);
  const toggleBookmark = () => {
    if (!currentUrl || currentUrl === 'about:home') return;
    if (isBookmarked) {
      setBookmarks((prev) => prev.filter((b) => b.url !== currentUrl));
    } else {
      setBookmarks((prev) => [
        ...prev,
        {
          id: `bm-${Date.now()}`,
          title: activeTab.title || currentUrl,
          url: currentUrl,
          folder: "Krishna's Websites",
          pinned: true,
        },
      ]);
    }
  };

  const handleVoiceSearch = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    setListeningVoice(true);
    rec.onresult = (evt) => {
      const transcript = evt.results?.[0]?.[0]?.transcript || '';
      setListeningVoice(false);
      if (transcript) {
        setNewTabSearch(transcript);
        navigate(transcript);
      }
    };
    rec.onerror = () => setListeningVoice(false);
    rec.onend = () => setListeningVoice(false);
    rec.start();
  };

  const handleSavePageToDownloads = () => {
    const filename = `${(activeTab.title || 'page').replace(/[^a-z0-9-_]/gi, '_').slice(0, 32)}.url.txt`;
    const content = `URL: ${currentUrl}\nTitle: ${activeTab.title}\nSaved from Mozilla Firefox at ${new Date().toISOString()}\n`;
    const vfsPath = `${HOME_DIR}/Downloads/${filename}`;
    if (setFsTree && fsTree) {
      const res = writeFile(fsTree, vfsPath, content, { ensureParents: true });
      if (res.ok) setFsTree(res.fs);
    }
    const item = {
      id: Date.now(),
      filename,
      vfsPath,
      url: currentUrl,
      size: content.length,
      time: new Date().toLocaleTimeString(),
      content,
    };
    setDownloads((prev) => [item, ...prev]);
    setOpenPopover('downloads');
  };

  const buildLocalPreviewDoc = (htmlPath) => {
    if (!fsTree) return '<h1>Virtual Filesystem unavailable</h1>';
    const node = getNode(fsTree, htmlPath);
    if (!node || node.type !== 'file') {
      return `<html><body style="background:#0f172a;color:#f87171;font-family:sans-serif;padding:24px;"><h2>File not found</h2><p>${htmlPath}</p></body></html>`;
    }
    const dir = htmlPath.slice(0, htmlPath.lastIndexOf('/')) || '/';
    let html = node.content;
    html = html.replace(/<link[^>]+href=["']([^"']+)["'][^>]*>/gi, (match, href) => {
      if (href.startsWith('http')) return match;
      const cssNode = getNode(fsTree, `${dir}/${href}`);
      return cssNode && cssNode.type === 'file' ? `<style>${cssNode.content}</style>` : match;
    });
    html = html.replace(/<script[^>]+src=["']([^"']+)["'][^>]*><\/script>/gi, (match, src) => {
      if (src.startsWith('http')) return match;
      const jsNode = getNode(fsTree, `${dir}/${src}`);
      return jsNode && jsNode.type === 'file' ? `<script>${jsNode.content}<\/script>` : match;
    });
    return html;
  };

  const pinnedBookmarks = useMemo(() => bookmarks.filter((b) => b.pinned), [bookmarks]);

  const filteredBookmarks = useMemo(() => {
    const q = bmSearch.trim().toLowerCase();
    return bookmarks.filter((b) => {
      const matchFolder = bmFolderFilter === 'All' || b.folder === bmFolderFilter;
      const matchQ = !q || b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q);
      return matchFolder && matchQ;
    });
  }, [bookmarks, bmSearch, bmFolderFilter]);

  const renderViewport = () => {
    // 1. Firefox + Google Search New Tab Page
    if (currentUrl === 'about:home' || currentUrl === 'kali://newtab') {
      return (
        <div className={`ff-newtab wp-${browserSettings.newTabWallpaper || 'kali-dark'} ${activeTab.isPrivate ? 'private' : ''}`}>
          <div className="ff-nt-top-links">
            <button type="button" onClick={() => navigate('https://mail.google.com/')}>Gmail</button>
            <button type="button" onClick={() => navigate('https://www.google.com/imghp')}>Images</button>
            <button type="button" onClick={() => navigate('https://drive.google.com/')}>Drive</button>
            <button type="button" className="ff-nt-apps-btn" onClick={(e) => { e.stopPropagation(); setOpenPopover((p) => (p === 'google-apps' ? null : 'google-apps')); }}>
              Google Apps
            </button>
          </div>

          <div className="ff-brand-hero">
            <FirefoxMark size={42} isPrivate={activeTab.isPrivate} />
            <div>
              <h1>{activeTab.isPrivate ? 'Firefox Private Browsing' : 'Firefox'}</h1>
              <p>{activeTab.isPrivate ? 'Private window — history is not recorded.' : 'Mozilla Firefox with Google Search'}</p>
            </div>
          </div>

          {/* Integrated Google Search Box */}
          <div className="ff-google-box-wrap">
            <div className="ff-google-verticals">
              {[
                { id: 'all', label: 'All' },
                { id: 'isch', label: 'Images' },
                { id: 'vid', label: 'Videos' },
                { id: 'nws', label: 'News' },
                { id: 'maps', label: 'Maps' },
                { id: 'shop', label: 'Shopping' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={searchMode === v.id ? 'active' : ''}
                  onClick={() => setSearchMode(v.id)}
                >
                  {v.label}
                </button>
              ))}
              <button type="button" onClick={() => navigate('https://www.google.com/advanced_search')}>
                Advanced Search
              </button>
            </div>

            <form
              className="ff-hero-search"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newTabSearch.trim()) return;
                navigate(newTabSearch);
              }}
            >
              <GoogleLogoSvg />
              <input
                type="text"
                placeholder="Search Google or type a URL..."
                value={newTabSearch}
                onChange={(e) => setNewTabSearch(e.target.value)}
              />
              {(window.SpeechRecognition || window.webkitSpeechRecognition) && (
                <button type="button" className="ff-mic-btn" onClick={handleVoiceSearch} title="Voice Search">
                  {listeningVoice ? 'Listening...' : 'Mic'}
                </button>
              )}
              <button type="submit">Google Search</button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  const q = newTabSearch.trim() || 'Kali Linux';
                  navigate(q, { lucky: true });
                }}
              >
                I&apos;m Feeling Lucky
              </button>
            </form>

            {suggestions.length > 0 && (
              <div className="ff-suggestions">
                {suggestions.map((s) => (
                  <button key={s.url} type="button" onClick={() => navigate(s.url)}>
                    <strong>{s.label}</strong>
                    <span>{s.url}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="ff-section-hdr">
            <span>Shortcuts &amp; Frequently Visited</span>
            <button type="button" onClick={() => setShortcutModal(true)}>+ Customize</button>
          </div>
          <div className="ff-shortcuts-grid">
            {shortcuts.map((sc) => (
              <div key={sc.url} className="ff-shortcut-wrap">
                <button type="button" className="ff-shortcut-tile" onClick={() => navigate(sc.url)}>
                  <span className="ff-shortcut-badge">{sc.tag || sc.title.slice(0, 2).toUpperCase()}</span>
                  <span className="ff-shortcut-title">{sc.title}</span>
                </button>
                <button
                  type="button"
                  className="ff-shortcut-del"
                  title="Remove shortcut"
                  onClick={() => setShortcuts((s) => s.filter((x) => x.url !== sc.url))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <div className="ff-section-hdr">
            <span>Personal Bookmarks</span>
            <button type="button" onClick={() => navigate('about:bookmarks')}>Manage All ({bookmarks.length})</button>
          </div>
          <div className="ff-recent-grid">
            {bookmarks.slice(0, 8).map((b) => (
              <button key={b.id} type="button" className="ff-recent-card" onClick={() => navigate(b.url)}>
                <strong>{b.title}</strong>
                <small>{b.url}</small>
              </button>
            ))}
          </div>

          {browsingHistory.length > 0 && (
            <>
              <div className="ff-section-hdr">
                <span>Recently Visited</span>
                <button type="button" onClick={() => navigate('about:history')}>View History</button>
              </div>
              <div className="ff-recent-grid">
                {browsingHistory.slice(0, 4).map((h) => (
                  <button key={h.id} type="button" className="ff-recent-card" onClick={() => navigate(h.url)}>
                    <strong>{h.title}</strong>
                    <small>{h.url}</small>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      );
    }

    // 2. Bookmarks Manager (Full CRUD + Folders + Import/Export + Search)
    if (currentUrl === 'about:bookmarks') {
      return (
        <div className="kb-page">
          <div className="kb-search-header">
            <h2>Firefox Bookmarks Manager ({bookmarks.length})</h2>
            <div className="kb-btn-row">
              <button type="button" className="kb-cta secondary" onClick={() => bmImportRef.current?.click()}>
                Import JSON
              </button>
              <input
                ref={bmImportRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const parsed = JSON.parse(await file.text());
                    if (Array.isArray(parsed)) setBookmarks((prev) => mergeInitialBookmarks([...prev, ...parsed]));
                  } catch {
                    // ignore invalid json
                  }
                }}
              />
              <button
                type="button"
                className="kb-cta secondary"
                onClick={() =>
                  triggerBlobDownload(
                    new Blob([JSON.stringify(bookmarks, null, 2)], { type: 'application/json' }),
                    'firefox-bookmarks.json'
                  )
                }
              >
                Export JSON
              </button>
            </div>
          </div>

          {/* Add / Edit Bookmark Form */}
          <form
            className="ff-bm-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!bmForm.title.trim() || !bmForm.url.trim()) return;
              const normalizedUrl =
                bmForm.url.startsWith('http') || bmForm.url.startsWith('kali://') || bmForm.url.startsWith('about:')
                  ? bmForm.url.trim()
                  : `https://${bmForm.url.trim()}`;
              if (editingBmId) {
                setBookmarks((prev) =>
                  prev.map((b) => (b.id === editingBmId ? { ...b, ...bmForm, url: normalizedUrl } : b))
                );
                setEditingBmId(null);
              } else {
                setBookmarks((prev) => [
                  ...prev,
                  { id: `bm-${Date.now()}`, title: bmForm.title.trim(), url: normalizedUrl, folder: bmForm.folder, pinned: bmForm.pinned },
                ]);
              }
              setBmForm({ title: '', url: '', folder: bmForm.folder, pinned: false });
            }}
          >
            <input
              type="text"
              placeholder="Bookmark name"
              value={bmForm.title}
              onChange={(e) => setBmForm((f) => ({ ...f, title: e.target.value }))}
            />
            <input
              type="text"
              placeholder="https://..."
              value={bmForm.url}
              onChange={(e) => setBmForm((f) => ({ ...f, url: e.target.value }))}
            />
            <select value={bmForm.folder} onChange={(e) => setBmForm((f) => ({ ...f, folder: e.target.value }))}>
              {folders.map((fld) => (
                <option key={fld} value={fld}>{fld}</option>
              ))}
            </select>
            <label className="ff-bm-pin-chk">
              <input type="checkbox" checked={bmForm.pinned} onChange={(e) => setBmForm((f) => ({ ...f, pinned: e.target.checked }))} />
              Toolbar
            </label>
            <button type="submit" className="kb-cta">{editingBmId ? 'Save Changes' : 'Add Bookmark'}</button>
          </form>

          {/* Search & Folder Management */}
          <div className="ff-bm-filters">
            <input
              type="text"
              placeholder="Search bookmarks..."
              value={bmSearch}
              onChange={(e) => setBmSearch(e.target.value)}
            />
            <select value={bmFolderFilter} onChange={(e) => setBmFolderFilter(e.target.value)}>
              <option value="All">All Folders</option>
              {folders.map((fld) => (
                <option key={fld} value={fld}>{fld}</option>
              ))}
            </select>
            <form
              style={{ display: 'flex', gap: '6px' }}
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newFolderInput.trim();
                if (!clean || folders.includes(clean)) return;
                setFolders((f) => [...f, clean]);
                setNewFolderInput('');
              }}
            >
              <input
                type="text"
                placeholder="New folder..."
                value={newFolderInput}
                onChange={(e) => setNewFolderInput(e.target.value)}
              />
              <button type="submit" className="kb-cta secondary">+ Folder</button>
            </form>
          </div>

          <div className="kb-list">
            {filteredBookmarks.map((b) => (
              <div key={b.id} className="kb-list-row">
                <button type="button" className="kb-link-btn" onClick={() => navigate(b.url)}>
                  <strong>{b.title} <small className="ff-folder-tag">{b.folder}</small></strong>
                  <span>{b.url}</span>
                </button>
                <div className="kb-btn-row">
                  <button type="button" className="kb-cta secondary" onClick={() => handleAddTab(b.url, activeTab.isPrivate)}>
                    New Tab
                  </button>
                  <button
                    type="button"
                    className="kb-cta secondary"
                    onClick={() => {
                      setEditingBmId(b.id);
                      setBmForm({ title: b.title, url: b.url, folder: b.folder, pinned: b.pinned });
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="kb-cta secondary"
                    onClick={() => setBookmarks((list) => list.filter((x) => x.id !== b.id))}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 3. History Manager
    if (currentUrl === 'about:history' || currentUrl === 'kali://history') {
      return (
        <div className="kb-page">
          <div className="kb-search-header">
            <h2>Firefox Library — History ({browsingHistory.length})</h2>
            <button type="button" className="kb-cta secondary" onClick={() => setBrowsingHistory([])}>
              Clear History
            </button>
          </div>
          <div className="kb-list">
            {browsingHistory.length === 0 && <p className="kb-note">No browsing history recorded yet.</p>}
            {browsingHistory.map((h) => (
              <div key={h.id} className="kb-list-row">
                <button type="button" className="kb-link-btn" onClick={() => navigate(h.url)}>
                  <strong>{h.title}</strong>
                  <span>{h.url}</span>
                </button>
                <small>{h.visitedAt}</small>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 4. Downloads Manager
    if (currentUrl === 'about:downloads' || currentUrl === 'kali://downloads') {
      return (
        <div className="kb-page">
          <div className="kb-search-header">
            <h2>Downloads ({downloads.length})</h2>
            <button type="button" className="kb-cta secondary" onClick={() => setDownloads([])}>Clear Downloads</button>
          </div>
          <div className="kb-list">
            {downloads.length === 0 && <p className="kb-note">No downloads yet. Saved snapshots appear in <code>~/Downloads</code>.</p>}
            {downloads.map((d) => (
              <div key={d.id} className="kb-list-row">
                <div>
                  <strong>{d.filename}</strong>
                  <div className="kb-note">{d.vfsPath} ({d.size} B) • {d.time}</div>
                </div>
                <button type="button" className="kb-cta secondary" onClick={() => setDownloadConfirm(d)}>
                  Export to Computer
                </button>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 5. Firefox Settings
    if (currentUrl === 'about:preferences' || currentUrl === 'kali://settings') {
      return (
        <div className="kb-page">
          <h2>Firefox Settings</h2>
          <div className="kb-settings-card">
            <label>
              <span>Default Search Engine</span>
              <select
                value={browserSettings.searchEngine}
                onChange={(e) => setBrowserSettings((s) => ({ ...s, searchEngine: e.target.value }))}
              >
                <option value="google">Google (Default)</option>
                <option value="duckduckgo">DuckDuckGo</option>
              </select>
            </label>
            <label>
              <span>Homepage and New Windows</span>
              <input
                type="text"
                value={browserSettings.homepage}
                onChange={(e) => setBrowserSettings((s) => ({ ...s, homepage: e.target.value }))}
              />
            </label>
            <label>
              <span>New Tab Wallpaper Style</span>
              <select
                value={browserSettings.newTabWallpaper || 'kali-dark'}
                onChange={(e) => setBrowserSettings((s) => ({ ...s, newTabWallpaper: e.target.value }))}
              >
                <option value="kali-dark">Firefox Dark (Kali Slate)</option>
                <option value="midnight">Midnight Blue</option>
                <option value="amoled">Pure Obsidian</option>
              </select>
            </label>
            <label>
              <span>Optional Remote Kali noVNC URL (for containerized real Linux Firefox)</span>
              <input
                type="text"
                placeholder="https://your-authenticated-novnc-host/vnc.html"
                value={browserSettings.novncUrl || ''}
                onChange={(e) => setBrowserSettings((s) => ({ ...s, novncUrl: e.target.value }))}
              />
            </label>
          </div>
          <div className="kb-policy-box">
            <strong>Security, Google Accounts &amp; Frame Policy</strong>
            <p>
              Official Google services (Gmail, Drive, Docs, YouTube, Calendar, Maps) and sites enforcing{' '}
              <code>X-Frame-Options</code> / <code>CSP</code> open directly in genuine browser tabs so your real Google
              account, OAuth, and cookies remain strictly protected by your browser — never intercepted or forged.
            </p>
          </div>
        </div>
      );
    }

    // 6. Local VFS Web Project Preview
    if (currentUrl.startsWith('kali://preview')) {
      const vfsPath = currentUrl.replace('kali://preview', '');
      const docHtml = buildLocalPreviewDoc(vfsPath);
      return (
        <div className="kb-iframe-wrap">
          <div className="kb-frame-banner info">
            <span>Local VFS Preview: <code>{vfsPath}</code></span>
            <button type="button" onClick={handleReload}>↻ Refresh</button>
          </div>
          <iframe
            key={`preview-${activeTab.reloadKey}-${vfsPath}`}
            title="Local Web Project Preview"
            className="kb-iframe"
            sandbox="allow-scripts allow-forms"
            srcDoc={docHtml}
            style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top left', width: `${10000 / zoom}%`, height: `${10000 / zoom}%` }}
          />
        </div>
      );
    }

    // 7. Remote noVNC Kali Session if user launched it
    if (currentUrl === 'kali://novnc' && browserSettings.novncUrl) {
      return (
        <div className="kb-iframe-wrap">
          <div className="kb-frame-banner info">
            <span>Connected to Remote Kali noVNC Session: <code>{browserSettings.novncUrl}</code></span>
            <a href={browserSettings.novncUrl} target="_blank" rel="noopener noreferrer" className="kb-ext-link">Open Fullscreen ↗</a>
          </div>
          <iframe title="Remote Kali noVNC" src={browserSettings.novncUrl} className="kb-iframe" allow="clipboard-read; clipboard-write" />
        </div>
      );
    }

    // 8. Mock Local Lab Pages
    if (currentUrl.includes('dvwa.local')) {
      return (
        <div className="kb-page">
          <div className="kb-badge">ISOLATED TRAINING LAB (MOCK)</div>
          <h2>Damn Vulnerable Web App — Safe Input Demo</h2>
          <form
            className="kb-dvwa-form"
            onSubmit={(e) => {
              e.preventDefault();
              const suspicious = /('|--|or\s+1=1|union)/i.test(dvwaInput);
              setDvwaResult(
                suspicious
                  ? 'Blocked by Parameterized Query! Input treated strictly as literal string data.'
                  : `Mock User Lookup Result: User ID "${dvwaInput || '1'}" -> student@kali.local`
              );
            }}
          >
            <input type="text" placeholder="Try user ID (e.g. 1 or ' OR 1=1 --)" value={dvwaInput} onChange={(e) => setDvwaInput(e.target.value)} />
            <button type="submit">Lookup User</button>
          </form>
          {dvwaResult && <div className="kb-dvwa-out">{dvwaResult}</div>}
        </div>
      );
    }

    if (currentUrl.includes('docs.kali.local')) {
      return (
        <div className="kb-page">
          <div className="kb-badge">DOCUMENTATION</div>
          <h2>Kali Linux Local Documentation Hub</h2>
          <div className="kb-btn-row">
            <button type="button" className="kb-cta" onClick={onOpenHandbook}>Open Command Handbook</button>
            <button type="button" className="kb-cta secondary" onClick={onOpenTools}>Open Kali Tools Center</button>
            <button type="button" className="kb-cta secondary" onClick={onExitPortfolio}>Return to Portfolio</button>
          </div>
        </div>
      );
    }

    // 9. Real External HTTP/HTTPS Websites
    const blocked = !activeTab.forceEmbed && isFrameBlockedHost(currentUrl);
    if (blocked) {
      return (
        <div className="kb-page ff-handoff-page">
          <div className="kb-badge">EXTERNAL BROWSER NAVIGATION (CSP / X-FRAME-OPTIONS PROTECTED)</div>
          <h2>{currentUrl}</h2>
          <p className="kb-note">
            {activeTab.externalOpened
              ? 'This official website was opened in a real browser tab because its security policy prohibits iframe embedding.'
              : activeTab.popupBlocked
              ? 'Your browser blocked the automatic popup tab. Click below to open the real website directly:'
              : 'This origin restricts iframe embedding. Open it directly in your browser:'}
          </p>
          <div className="kb-btn-row">
            <a href={currentUrl} target="_blank" rel="noopener noreferrer" className="kb-cta">
              Open in External Browser ↗
            </a>
            <button
              type="button"
              className="kb-cta secondary"
              onClick={() => updateTab(activeTab.id, (t) => ({ ...t, forceEmbed: true, loading: true }))}
            >
              Try Sandboxed Embed Anyway
            </button>
            <button type="button" className="kb-cta secondary" onClick={() => navigate('about:home')}>
              Back to Firefox Home
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="kb-iframe-wrap">
        <div className="kb-frame-banner info">
          <span>
            Live Sandboxed View: <code>{currentUrl}</code> — if the site displays blank due to frame headers, click Open in External Browser.
          </span>
          <a href={currentUrl} target="_blank" rel="noopener noreferrer" className="kb-ext-link">
            Open in External Browser ↗
          </a>
        </div>
        <iframe
          key={`${activeTab.id}-${activeTab.reloadKey}-${currentUrl}`}
          title={activeTab.title}
          src={currentUrl}
          className="kb-iframe"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
          referrerPolicy="no-referrer"
          onLoad={() => updateTab(activeTab.id, (t) => ({ ...t, loading: false }))}
          style={{
            transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
            transformOrigin: 'top left',
            width: zoom !== 100 ? `${10000 / zoom}%` : '100%',
            height: zoom !== 100 ? `${10000 / zoom}%` : '100%',
          }}
        />
      </div>
    );
  };

  const isHttps = currentUrl.startsWith('https://');
  const isInternal = currentUrl.startsWith('about:') || currentUrl.startsWith('kali://');

  return (
    <div
      className={`kali-browser ${activeTab.isPrivate ? 'ff-private-win' : ''} ${isBrowserFs ? 'kb-fullscreen' : ''}`}
      onKeyDown={handleKeyDown}
      onClick={() => {
        setOpenPopover(null);
        setContextMenu(null);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        setContextMenu({ x: Math.min(e.clientX, window.innerWidth - 200), y: Math.min(e.clientY, window.innerHeight - 220) });
      }}
      tabIndex={-1}
    >
      {/* Firefox Proton Tab Strip */}
      <div className="kb-tabbar">
        <div className="ff-app-mark" title="Mozilla Firefox">
          <FirefoxMark size={18} isPrivate={activeTab.isPrivate} />
        </div>
        <div className="kb-tabs">
          {tabs.map((t) => (
            <div
              key={t.id}
              className={`kb-tab ${t.id === activeTab.id ? 'active' : ''} ${t.isPrivate ? 'private' : ''}`}
              onClick={() => setActiveTabId(t.id)}
              role="tab"
              aria-selected={t.id === activeTab.id}
            >
              <span className={`kb-tab-dot ${t.loading ? 'spinning' : ''}`} />
              <span className="kb-tab-title">{t.title}</span>
              <button type="button" className="kb-tab-close" onClick={(e) => handleCloseTab(e, t.id)} aria-label="Close tab">×</button>
            </div>
          ))}
          <button type="button" className="kb-tab-add" onClick={() => handleAddTab('about:home', activeTab.isPrivate)} title="New Tab (Ctrl+T)">+</button>
        </div>
        {activeTab.isPrivate && <span className="ff-private-pill">Private Browsing</span>}
      </div>

      {/* Firefox Navigation Toolbar */}
      <div className="kb-toolbar" onClick={(e) => e.stopPropagation()}>
        <button type="button" disabled={activeTab.histIdx <= 0} onClick={handleBack} title="Back (Alt+Left)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <button type="button" disabled={activeTab.histIdx >= activeTab.history.length - 1} onClick={handleForward} title="Forward (Alt+Right)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><polyline points="9 18 15 12 9 6" /></svg>
        </button>
        {activeTab.loading ? (
          <button type="button" onClick={handleStop} title="Stop">✕</button>
        ) : (
          <button type="button" onClick={handleReload} title="Reload (Ctrl+R)">↻</button>
        )}
        <button type="button" onClick={() => navigate(browserSettings.homepage || 'about:home')} title="Home">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 10.5L12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></svg>
        </button>

        <form
          className="kb-address-form"
          onSubmit={(e) => {
            e.preventDefault();
            navigate(address);
          }}
        >
          <div className="ff-url-pill">
            <button
              type="button"
              className="ff-identity-btn"
              onClick={() => setOpenPopover((p) => (p === 'identity' ? null : 'identity'))}
              title="Site security & connection details"
            >
              {isInternal ? (
                <FirefoxMark size={14} isPrivate={activeTab.isPrivate} />
              ) : isHttps ? (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2.2"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
              ) : (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="2.2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
              )}
            </button>
            <input
              ref={addressInputRef}
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Search with Google or enter address"
              aria-label="Address and search bar"
            />
            <button
              type="button"
              className={`kb-star-btn ${isBookmarked ? 'bookmarked' : ''}`}
              onClick={toggleBookmark}
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
            >
              {isBookmarked ? '★' : '☆'}
            </button>
          </div>
          <button type="submit">Go</button>
        </form>

        {/* Google Apps 9-Dot Launcher Button */}
        <div className="ff-pop-wrap">
          <button
            type="button"
            className="ff-icon-btn"
            onClick={() => setOpenPopover((p) => (p === 'google-apps' ? null : 'google-apps'))}
            title="Google Apps"
            aria-label="Google Apps Launcher"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="5" r="2" /><circle cx="12" cy="5" r="2" /><circle cx="19" cy="5" r="2" />
              <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
              <circle cx="5" cy="19" r="2" /><circle cx="12" cy="19" r="2" /><circle cx="19" cy="19" r="2" />
            </svg>
          </button>
          {openPopover === 'google-apps' && (
            <div className="ff-popover right google-apps-pop">
              <div className="ff-pop-hdr">
                <strong>Google Services</strong>
                <a href="https://accounts.google.com/" target="_blank" rel="noopener noreferrer">Google Account ↗</a>
              </div>
              <div className="ff-google-grid">
                {GOOGLE_SERVICES.map((svc) => (
                  <button
                    key={svc.id}
                    type="button"
                    className="ff-google-tile"
                    onClick={() => navigate(svc.url)}
                    title={svc.url}
                  >
                    <span className="ff-google-icon" style={{ background: svc.color }}>
                      {svc.badge}
                    </span>
                    <span>{svc.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Downloads */}
        <div className="ff-pop-wrap">
          <button
            type="button"
            className="ff-icon-btn"
            onClick={() => setOpenPopover((p) => (p === 'downloads' ? null : 'downloads'))}
            title="Downloads"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
            {downloads.length > 0 ? <span className="ff-badge-dot">{downloads.length}</span> : null}
          </button>
          {openPopover === 'downloads' && (
            <div className="ff-popover right">
              <div className="ff-pop-hdr">
                <strong>Downloads</strong>
                <button type="button" onClick={() => navigate('about:downloads')}>Show All</button>
              </div>
              <button type="button" className="ff-pop-action" onClick={handleSavePageToDownloads}>
                Save Current Page Snapshot to ~/Downloads
              </button>
              {downloads.slice(0, 4).map((d) => (
                <div key={d.id} className="ff-pop-item">
                  <span>{d.filename}</span>
                  <small>{d.time}</small>
                </div>
              ))}
              {downloads.length === 0 && <div className="ff-pop-empty">No downloads in this session</div>}
            </div>
          )}
        </div>

        {/* Extensions */}
        <div className="ff-pop-wrap">
          <button
            type="button"
            className="ff-icon-btn"
            onClick={() => setOpenPopover((p) => (p === 'extensions' ? null : 'extensions'))}
            title="Extensions"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></svg>
          </button>
          {openPopover === 'extensions' && (
            <div className="ff-popover right">
              <div className="ff-pop-hdr"><strong>Extensions</strong></div>
              {extensions.map((ext) => (
                <div key={ext.id} className="ff-pop-item">
                  <div>
                    <strong>{ext.name}</strong>
                    <small>{ext.desc}</small>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExtensions((l) => l.map((x) => (x.id === ext.id ? { ...x, enabled: !x.enabled } : x)))}
                  >
                    {ext.enabled ? 'On' : 'Off'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Open current external URL directly */}
        {currentUrl.startsWith('http') && !currentUrl.includes('.local') && (
          <a href={currentUrl} target="_blank" rel="noopener noreferrer" className="ff-ext-toolbar-btn" title="Open in External Browser Tab">
            ↗
          </a>
        )}

        {/* Firefox Application Menu */}
        <div className="ff-pop-wrap">
          <button
            type="button"
            className="ff-icon-btn"
            onClick={() => setOpenPopover((p) => (p === 'menu' ? null : 'menu'))}
            title="Open Application Menu"
          >
            ☰
          </button>
          {openPopover === 'menu' && (
            <div className="ff-popover right menu">
              <button type="button" onClick={() => handleAddTab('about:home', false)}>New Tab (Ctrl+T)</button>
              <button type="button" onClick={() => handleAddTab('about:home', true)}>New Private Window</button>
              <div className="ff-pop-sep" />
              <div className="ff-zoom-row">
                <span>Zoom</span>
                <div>
                  <button type="button" onClick={() => setZoom((z) => Math.max(50, z - 10))}>-</button>
                  <span>{zoom}%</span>
                  <button type="button" onClick={() => setZoom((z) => Math.min(200, z + 10))}>+</button>
                </div>
              </div>
              <div className="ff-pop-sep" />
              <button type="button" onClick={() => navigate('about:bookmarks')}>Bookmarks Manager</button>
              <button type="button" onClick={() => navigate('about:history')}>History</button>
              <button type="button" onClick={() => navigate('about:downloads')}>Downloads</button>
              <button type="button" onClick={() => navigate('about:preferences')}>Settings</button>
              {browserSettings.novncUrl && (
                <button type="button" onClick={() => navigate('kali://novnc')}>Connect Remote noVNC Kali</button>
              )}
              <button type="button" onClick={() => { setOpenPopover(null); setIsBrowserFs((f) => !f); }}>
                {isBrowserFs ? 'Exit Fullscreen' : 'Fullscreen'}
              </button>
            </div>
          )}
        </div>

        {openPopover === 'identity' && (
          <div className="ff-popover left" style={{ top: '36px', left: '125px' }}>
            <div className="ff-pop-hdr"><strong>Site Information</strong></div>
            <div className="ff-pop-empty">
              {isInternal
                ? 'Mozilla Firefox internal/local page.'
                : isHttps
                ? 'HTTPS encrypted connection. Google accounts and external cookies stay strictly inside your real browser.'
                : 'Local HTTP connection.'}
            </div>
          </div>
        )}
      </div>

      {activeTab.loading && <div className="kb-loading-bar"><div className="kb-loading-fill" /></div>}

      {/* Bookmarks Toolbar with Organized Folders + Direct Pinned Bookmarks */}
      <div className="kb-bookmarks" onClick={(e) => e.stopPropagation()}>
        {folders.map((fld) => {
          const fldItems = bookmarks.filter((b) => b.folder === fld);
          const popKey = `folder:${fld}`;
          return (
            <div key={fld} className="ff-bm-folder-wrap">
              <button
                type="button"
                className={`ff-bm-folder-btn ${openPopover === popKey ? 'active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenPopover((p) => (p === popKey ? null : popKey));
                }}
              >
                ▾ {fld}
              </button>
              {openPopover === popKey && (
                <div className="ff-bm-folder-menu">
                  {fldItems.length === 0 && <div className="ff-pop-empty">Empty folder</div>}
                  {fldItems.map((b) => (
                    <div key={b.id} className="ff-bm-menu-row">
                      <button type="button" onClick={() => navigate(b.url)} title={b.url}>
                        {b.title}
                      </button>
                      <button
                        type="button"
                        className="ff-bm-newtab"
                        title="Open in new tab"
                        onClick={() => handleAddTab(b.url, activeTab.isPrivate)}
                      >
                        +
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <span className="ff-bm-sep" />

        {pinnedBookmarks.map((b) => (
          <button
            key={b.id}
            type="button"
            className="ff-bm-pin-btn"
            onClick={(e) => {
              e.stopPropagation();
              navigate(b.url);
            }}
            title={b.url}
          >
            ★ {b.title}
          </button>
        ))}

        <button
          type="button"
          className="ff-bm-mgr-btn"
          onClick={(e) => {
            e.stopPropagation();
            navigate('about:bookmarks');
          }}
        >
          All Bookmarks
        </button>
      </div>

      {/* Viewport */}
      <div className="kb-viewport">{renderViewport()}</div>

      {/* Firefox Context Menu */}
      {contextMenu && (
        <div
          className="ff-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" disabled={activeTab.histIdx <= 0} onClick={() => { setContextMenu(null); handleBack(); }}>Back</button>
          <button type="button" disabled={activeTab.histIdx >= activeTab.history.length - 1} onClick={() => { setContextMenu(null); handleForward(); }}>Forward</button>
          <button type="button" onClick={() => { setContextMenu(null); handleReload(); }}>Reload</button>
          <div className="ff-pop-sep" />
          <button type="button" onClick={() => { setContextMenu(null); toggleBookmark(); }}>{isBookmarked ? 'Remove Bookmark' : 'Bookmark This Page'}</button>
          <button type="button" onClick={() => { setContextMenu(null); handleAddTab('about:home', activeTab.isPrivate); }}>New Tab</button>
          <button type="button" onClick={() => { setContextMenu(null); navigate('about:bookmarks'); }}>Manage Bookmarks</button>
        </div>
      )}

      {/* Customize Shortcut Modal */}
      {shortcutModal && (
        <div className="kb-modal-bg" onClick={() => setShortcutModal(false)}>
          <form
            className="kb-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!newScTitle.trim() || !newScUrl.trim()) return;
              const u = newScUrl.startsWith('http') || newScUrl.startsWith('kali://') || newScUrl.startsWith('about:')
                ? newScUrl.trim()
                : `https://${newScUrl.trim()}`;
              setShortcuts((s) => [...s, { title: newScTitle.trim(), url: u, tag: newScTitle.trim().slice(0, 2).toUpperCase() }]);
              setNewScTitle('');
              setNewScUrl('');
              setShortcutModal(false);
            }}
          >
            <h4>Add Firefox Shortcut</h4>
            <input className="kds-input" placeholder="Title (e.g. MDN Docs)" value={newScTitle} onChange={(e) => setNewScTitle(e.target.value)} autoFocus />
            <input className="kds-input" placeholder="URL (https://...)" value={newScUrl} onChange={(e) => setNewScUrl(e.target.value)} />
            <div className="kb-modal-actions">
              <button type="button" onClick={() => setShortcutModal(false)}>Cancel</button>
              <button type="submit" className="primary">Add</button>
            </div>
          </form>
        </div>
      )}

      {/* Download Export Permission Modal */}
      {downloadConfirm && (
        <div className="kb-modal-bg" onClick={() => setDownloadConfirm(null)}>
          <div className="kb-modal" onClick={(e) => e.stopPropagation()}>
            <h4>Export File to Computer?</h4>
            <p>Allow Mozilla Firefox to export <code>{downloadConfirm.filename}</code> from <code>~/Downloads</code>?</p>
            <div className="kb-modal-actions">
              <button type="button" onClick={() => setDownloadConfirm(null)}>Cancel</button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  triggerBlobDownload(new Blob([downloadConfirm.content], { type: 'text/plain;charset=utf-8' }), downloadConfirm.filename);
                  setDownloadConfirm(null);
                }}
              >
                Allow Export
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KaliBrowser;
