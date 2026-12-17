// Verified Portfolio Bookmarks, Google Services, and IndexedDB persistence for Mozilla Firefox

const IDB_NAME = 'kali_workstation_db';
const IDB_VERSION = 2;
const STORE_VFS = 'vfs';
const STORE_FIREFOX = 'firefox';

export const DEFAULT_BOOKMARK_FOLDERS = [
  'Google Services',
  "Krishna's Websites",
  'Developer Profiles',
  'My Projects',
  'Learning Resources',
];

export const INITIAL_BOOKMARKS = [
  // Krishna's Websites (Pinned to toolbar)
  { id: 'kw-portfolio', title: 'Portfolio', url: 'https://krishna-patil-rajput.vercel.app/', folder: "Krishna's Websites", pinned: true },
  { id: 'kw-stores', title: 'KrishnaStores', url: 'https://krishnastores.vercel.app/', folder: "Krishna's Websites", pinned: true },
  { id: 'kw-blog', title: 'Blog', url: 'https://krishnablogy.blogspot.com/', folder: "Krishna's Websites", pinned: true },
  { id: 'kw-reels', title: 'Reels', url: 'https://krishna-ajaysing-patil.vercel.app/', folder: "Krishna's Websites", pinned: true },
  { id: 'kw-gumroad', title: 'Gumroad', url: 'https://krishnapatilrajput.gumroad.com/', folder: "Krishna's Websites", pinned: true },
  { id: 'kw-linktree', title: 'Linktree', url: 'https://linktr.ee/KRISHNACODERS', folder: "Krishna's Websites", pinned: false },

  // Developer Profiles
  { id: 'dp-github', title: 'GitHub', url: 'https://github.com/Krishna67890', folder: 'Developer Profiles', pinned: true },
  { id: 'dp-linkedin', title: 'LinkedIn', url: 'https://www.linkedin.com/in/krishna-patil-rajput-b66b03340', folder: 'Developer Profiles', pinned: true },
  { id: 'dp-kaggle', title: 'Kaggle', url: 'https://www.kaggle.com/krishnapatilrajput', folder: 'Developer Profiles', pinned: false },
  { id: 'dp-mslearn', title: 'Microsoft Learn', url: 'https://learn.microsoft.com/en-us/users/krishnapatilrajput-1391/', folder: 'Developer Profiles', pinned: false },
  { id: 'dp-credly', title: 'Credly', url: 'https://www.credly.com/users/krishna-patil-rajput/', folder: 'Developer Profiles', pinned: false },
  { id: 'dp-h2s', title: 'Hack2Skills', url: 'https://hack2skill.com/dashboard/user_public_profile/?userId=6985d138d9155d4c3659a9e1&utm_source=hack2skill&utm_medium=homepage', folder: 'Developer Profiles', pinned: false },

  // Google Services
  { id: 'gs-search', title: 'Google Search', url: 'https://www.google.com/', folder: 'Google Services', pinned: true },
  { id: 'gs-gmail', title: 'Gmail', url: 'https://mail.google.com/', folder: 'Google Services', pinned: false },
  { id: 'gs-drive', title: 'Drive', url: 'https://drive.google.com/', folder: 'Google Services', pinned: false },
  { id: 'gs-docs', title: 'Docs', url: 'https://docs.google.com/', folder: 'Google Services', pinned: false },
  { id: 'gs-sheets', title: 'Sheets', url: 'https://sheets.google.com/', folder: 'Google Services', pinned: false },
  { id: 'gs-youtube', title: 'YouTube', url: 'https://www.youtube.com/', folder: 'Google Services', pinned: true },
  { id: 'gs-maps', title: 'Maps', url: 'https://maps.google.com/', folder: 'Google Services', pinned: false },
  { id: 'gs-cal', title: 'Calendar', url: 'https://calendar.google.com/', folder: 'Google Services', pinned: false },
  { id: 'gs-translate', title: 'Translate', url: 'https://translate.google.com/', folder: 'Google Services', pinned: false },

  // My Projects (Discovered from src/components/Projects/Projects.jsx)
  { id: 'mp-smart', title: 'Smart Community AI', url: 'https://krishnablogy.blogspot.com/2026/07/smart-community-ai.html', folder: 'My Projects', pinned: false },
  { id: 'mp-logimind', title: 'Logimind AI', url: 'https://krishnablogy.blogspot.com/2026/04/logimind-ai-by-solution-challenge-2026.html', folder: 'My Projects', pinned: false },
  { id: 'mp-eventpulse', title: 'EventPulse AI', url: 'https://krishnablogy.blogspot.com/2026/04/event-pulse-ai-by-hack2skills-hackathon.html', folder: 'My Projects', pinned: false },
  { id: 'mp-autoflow', title: 'AutoFlow AI', url: 'https://krishnablogy.blogspot.com/2026/04/autoflow-ai-let-ai-do-your-work.html', folder: 'My Projects', pinned: false },
  { id: 'mp-velocity', title: 'Velocity Motors', url: 'https://krishnablogy.blogspot.com/2026/02/velociymotors.html', folder: 'My Projects', pinned: false },
  { id: 'mp-samadhan', title: 'Samadhan Shoe Mart', url: 'https://krishnablogy.blogspot.com/2026/04/new-samadhan-shoes-mart.html', folder: 'My Projects', pinned: false },

  // Learning Resources
  { id: 'lr-kali', title: 'Kali Linux Docs', url: 'https://www.kali.org/docs/', folder: 'Learning Resources', pinned: false },
  { id: 'lr-mdn', title: 'MDN Web Docs', url: 'https://developer.mozilla.org/', folder: 'Learning Resources', pinned: false },
  { id: 'lr-wiki', title: 'Wikipedia (Kali)', url: 'https://en.wikipedia.org/wiki/Kali_Linux', folder: 'Learning Resources', pinned: true },
  { id: 'lr-webproj', title: 'WebProject Live', url: 'kali://preview/home/krishna/Projects/WebProject/index.html', folder: 'Learning Resources', pinned: true },
];

export const GOOGLE_SERVICES = [
  { id: 'search', name: 'Search', url: 'https://www.google.com/', color: '#4285F4', badge: 'G' },
  { id: 'gmail', name: 'Gmail', url: 'https://mail.google.com/', color: '#EA4335', badge: 'M' },
  { id: 'drive', name: 'Drive', url: 'https://drive.google.com/', color: '#0F9D58', badge: '▲' },
  { id: 'docs', name: 'Docs', url: 'https://docs.google.com/', color: '#4285F4', badge: '≡' },
  { id: 'sheets', name: 'Sheets', url: 'https://sheets.google.com/', color: '#0F9D58', badge: '⊞' },
  { id: 'slides', name: 'Slides', url: 'https://slides.google.com/', color: '#F4B400', badge: '▣' },
  { id: 'maps', name: 'Maps', url: 'https://maps.google.com/', color: '#34A853', badge: '⌖' },
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/', color: '#FF0000', badge: '▶' },
  { id: 'calendar', name: 'Calendar', url: 'https://calendar.google.com/', color: '#4285F4', badge: '31' },
  { id: 'photos', name: 'Photos', url: 'https://photos.google.com/', color: '#EA4335', badge: '✿' },
  { id: 'translate', name: 'Translate', url: 'https://translate.google.com/', color: '#4285F4', badge: '文' },
  { id: 'meet', name: 'Meet', url: 'https://meet.google.com/', color: '#00897B', badge: '◩' },
  { id: 'keep', name: 'Keep', url: 'https://keep.google.com/', color: '#FBBC04', badge: '✦' },
  { id: 'contacts', name: 'Contacts', url: 'https://contacts.google.com/', color: '#1A73E8', badge: '☺' },
  { id: 'news', name: 'News', url: 'https://news.google.com/', color: '#34A853', badge: '▤' },
  { id: 'play', name: 'Play Store', url: 'https://play.google.com/', color: '#00A86B', badge: '▷' },
];

export const DEFAULT_SHORTCUTS = [
  { title: 'Google', url: 'https://www.google.com/', tag: 'G' },
  { title: 'Gmail', url: 'https://mail.google.com/', tag: 'GM' },
  { title: 'YouTube', url: 'https://www.youtube.com/', tag: 'YT' },
  { title: 'GitHub', url: 'https://github.com/Krishna67890', tag: 'GH' },
  { title: 'LinkedIn', url: 'https://www.linkedin.com/in/krishna-patil-rajput-b66b03340', tag: 'IN' },
  { title: 'Portfolio', url: 'https://krishna-patil-rajput.vercel.app/', tag: 'KP' },
  { title: 'KrishnaStores', url: 'https://krishnastores.vercel.app/', tag: 'KS' },
  { title: 'Blog', url: 'https://krishnablogy.blogspot.com/', tag: 'BL' },
];

/**
 * Deduplicate bookmarks by normalized URL while ensuring every initial bookmark is present.
 */
export function mergeInitialBookmarks(savedList = []) {
  const seen = new Set();
  const merged = [];

  for (const item of savedList) {
    if (!item || !item.url) continue;
    const norm = item.url.trim();
    if (seen.has(norm)) continue;
    seen.add(norm);
    merged.push({
      id: item.id || `bm-${merged.length}-${Date.now()}`,
      title: item.title || norm,
      url: norm,
      folder: item.folder || "Krishna's Websites",
      pinned: Boolean(item.pinned),
    });
  }

  for (const def of INITIAL_BOOKMARKS) {
    if (!seen.has(def.url)) {
      seen.add(def.url);
      merged.push(def);
    }
  }

  return merged;
}

function openFirefoxIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_VFS)) db.createObjectStore(STORE_VFS);
      if (!db.objectStoreNames.contains(STORE_FIREFOX)) db.createObjectStore(STORE_FIREFOX);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
  });
}

export async function idbGetFirefoxState(key) {
  try {
    const db = await openFirefoxIdb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_FIREFOX, 'readonly');
      const req = tx.objectStore(STORE_FIREFOX).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function idbSetFirefoxState(key, value) {
  try {
    const db = await openFirefoxIdb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_FIREFOX, 'readwrite');
      tx.objectStore(STORE_FIREFOX).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}
