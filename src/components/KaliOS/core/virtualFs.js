import { generateKaliTxt } from '../data/kaliHandbookData';

const LEGACY_STORAGE_KEY = 'kali_sim_vfs_v1';
const IDB_NAME = 'kali_workstation_db';
const IDB_VERSION = 2;
const IDB_STORE = 'vfs';
const IDB_ROOT_KEY = 'root_tree';

export const HOME_DIR = '/home/krishna';

function nowTimestamp() {
  const d = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${months[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')} ${hh}:${mm}`;
}

function makeFile(name, content, perms = '-rw-r--r--', owner = 'krishna') {
  return {
    type: 'file',
    name,
    permissions: perms,
    owner,
    group: owner,
    size: typeof content === 'string' ? content.length : 0,
    modified: nowTimestamp(),
    content: String(content ?? ''),
  };
}

function makeDir(name, children = {}, perms = 'drwxr-xr-x', owner = 'krishna') {
  return {
    type: 'dir',
    name,
    permissions: perms,
    owner,
    group: owner,
    modified: nowTimestamp(),
    children,
  };
}

export function createStarterProjects() {
  return {
    JavaProject: makeDir('JavaProject', {
      'Main.java': makeFile(
        'Main.java',
        `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello Krishna!");\n        System.out.println("Java is running inside Kali!");\n    }\n}\n`
      ),
      'Greeter.java': makeFile(
        'Greeter.java',
        `public class Greeter {\n    public static String greet(String name) {\n        return "Welcome to Kali Java Development, " + name + "!";\n    }\n}\n`
      ),
    }),
    PythonProject: makeDir('PythonProject', {
      'main.py': makeFile(
        'main.py',
        `print("Hello Krishna!")\nfor i in range(5):\n    print("Kali Linux Python:", i)\n`
      ),
      'security_hash.py': makeFile(
        'security_hash.py',
        `import hashlib\nimport json\n\ndata = {"user": "krishna", "os": "Kali Linux", "runtime": "Pyodide"}\ndigest = hashlib.sha256(json.dumps(data).encode()).hexdigest()\nprint("Payload:", data)\nprint("SHA-256:", digest)\n`
      ),
    }),
    WebProject: makeDir('WebProject', {
      'index.html': makeFile(
        'index.html',
        `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>Kali Web Project</title>\n  <link rel="stylesheet" href="style.css" />\n</head>\n<body>\n  <main class="card">\n    <span class="badge">KALI WORKSTATION</span>\n    <h1>Hello from /home/krishna/Projects/WebProject</h1>\n    <p>Edit index.html, style.css, or script.js in Visual Studio Code and click Run for Live Preview.</p>\n    <button id="ping-btn">Run Local Check</button>\n    <pre id="output"></pre>\n  </main>\n  <script src="script.js"></script>\n</body>\n</html>\n`
      ),
      'style.css': makeFile(
        'style.css',
        `body {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  background: #0b1420;\n  color: #e2e8f0;\n  font-family: system-ui, sans-serif;\n}\n.card {\n  max-width: 520px;\n  padding: 28px;\n  background: #131e2e;\n  border: 1px solid #263b57;\n  border-radius: 8px;\n}\n.badge {\n  font-size: 11px;\n  color: #60a5fa;\n  letter-spacing: 0.08em;\n}\nbutton {\n  background: #367bf0;\n  color: #fff;\n  border: none;\n  padding: 9px 14px;\n  border-radius: 4px;\n  cursor: pointer;\n}\n`
      ),
      'script.js': makeFile(
        'script.js',
        `console.log("WebProject script.js initialized");\ndocument.getElementById('ping-btn')?.addEventListener('click', () => {\n  const out = document.getElementById('output');\n  const msg = 'Web project active at ' + new Date().toLocaleTimeString();\n  if (out) out.textContent = msg;\n  console.log(msg);\n});\n`
      ),
    }),
    NodeProject: makeDir('NodeProject', {
      'package.json': makeFile(
        'package.json',
        JSON.stringify(
          {
            name: 'kali-node-workspace',
            version: '1.0.0',
            description: 'Kali Linux browser-sandboxed Node.js project',
            main: 'index.js',
            scripts: {
              start: 'node index.js',
            },
            dependencies: {},
          },
          null,
          2
        ) + '\n'
      ),
      'index.js': makeFile(
        'index.js',
        `console.log("Welcome to Kali Linux");\nconsole.log("Node.js is working!");\n\nconst os = require("os");\nconst path = require("path");\nconsole.log("Platform:", os.platform(), "| Host:", os.hostname());\nconsole.log("Resolved entry:", path.join("/home/krishna/Projects/NodeProject", "index.js"));\n`
      ),
    }),
    SqlProject: makeDir('SqlProject', {
      'query.sql': makeFile(
        'query.sql',
        `-- Kali PostgreSQL Sample Schema & Queries\nCREATE TABLE IF NOT EXISTS students (\n    id SERIAL PRIMARY KEY,\n    name VARCHAR(100) NOT NULL,\n    email VARCHAR(150) UNIQUE,\n    age INT\n);\n\nINSERT INTO students (name, email, age)\nVALUES ('Krishna', 'krishna@example.com', 21)\nON CONFLICT (email) DO NOTHING;\n\nSELECT * FROM students ORDER BY id;\n`
      ),
    }),
  };
}

export function createInitialFs() {
  const handbookText = generateKaliTxt();

  return makeDir('/', {
    home: makeDir('home', {
      krishna: makeDir('krishna', {
        Desktop: makeDir('Desktop', {
          'README.txt': makeFile(
            'README.txt',
            `Welcome to Krishna Patil Rajput's Kali Linux Workstation!\n\n` +
              `Tips:\n` +
              `  - Type "kali-help" in Terminal for all supported commands.\n` +
              `  - Open Kali Code Studio for VS Code-style editing across Python, JS, TS, HTML, C++, and more.\n` +
              `  - Run real browser-based Python (Pyodide), sandboxed Node.js, and Git (isomorphic-git).\n` +
              `  - All files under /home/krishna are persisted in IndexedDB.\n`
          ),
          'lab-notes.md': makeFile(
            'lab-notes.md',
            `# Authorized Local Lab Checklist\n\n` +
              `- [x] 127.0.0.1 (Loopback Lab)\n` +
              `- [x] dvwa.local (Mock Vulnerable Web App)\n` +
              `- [x] juice-shop.local (Mock OWASP Lab)\n` +
              `- [ ] Review Section 17 & 31 in kali.txt\n`
          ),
          'kali.txt': makeFile('kali.txt', handbookText),
        }),
        Documents: makeDir('Documents', {
          'pentest-methodology.md': makeFile(
            'pentest-methodology.md',
            `# Ethical Hacking Methodology\n\n` +
              `1. Pre-Engagement & Written Authorization (RoE)\n` +
              `2. Passive OSINT & Scoping\n` +
              `3. Authorized Service Enumeration\n` +
              `4. Vulnerability Validation (No False Positives)\n` +
              `5. Remediation Guidance & Final Reporting\n`
          ),
          'safe-lab-targets.txt': makeFile(
            'safe-lab-targets.txt',
            `127.0.0.1        localhost (Local Simulation)\n` +
              `10.0.2.15        kali.local (Simulated VM Interface)\n` +
              `127.0.0.2        dvwa.local (Mock DVWA Lab)\n` +
              `127.0.0.3        juice-shop.local (Mock OWASP Juice Shop)\n` +
              `127.0.0.4        metasploitable.local (Mock Training VM)\n`
          ),
          'resume-summary.txt': makeFile(
            'resume-summary.txt',
            `Krishna Patil Rajput\n` +
              `3rd Year IT Engineering @ Matoshri College of Engineering, Nashik\n` +
              `Focus: Full-Stack Web (React/Node), AI Agents, Android (Java), Game Dev & Security\n` +
              `GitHub: https://github.com/krishna67890\n`
          ),
        }),
        Downloads: makeDir('Downloads', {
          'kali.txt': makeFile('kali.txt', handbookText),
          'sample_lab.cap': makeFile(
            'sample_lab.cap',
            `[Simulated 802.11 Training Capture Metadata]\nBSSID=02:00:00:AA:BB:CC\nESSID=Kali-Lab-WiFi\nEAPOL_HANDSHAKE=1\n`
          ),
        }),
        Projects: makeDir('Projects', {
          ...createStarterProjects(),
          'samadhan-shoe-mart.md': makeFile(
            'samadhan-shoe-mart.md',
            `# Samadhan Shoe Mart\nE-commerce storefront with seamless WhatsApp ordering workflow.\n`
          ),
          'velocity-motors.md': makeFile(
            'velocity-motors.md',
            `# Velocity Motors\nFull-stack automotive showroom platform built with React and Node.js.\n`
          ),
          'jarvis-ai.md': makeFile(
            'jarvis-ai.md',
            `# Jarvis AI\nVoice-driven personal assistant powered by Python & NLP.\n`
          ),
          'language-master.md': makeFile(
            'language-master.md',
            `# Language Master\nAdaptive gamified language learning experience.\n`
          ),
        }),
        Scripts: makeDir('Scripts', {
          'recon_demo.sh': makeFile(
            'recon_demo.sh',
            `#!/usr/bin/env bash\nset -euo pipefail\necho "[SIMULATED] Checking local lab target 127.0.0.1..."\nnmap -F 127.0.0.1\n`,
            '-rwxr-xr-x'
          ),
          'hash_check.py': makeFile(
            'hash_check.py',
            `import hashlib\nsample = b"KaliLabDemo2026"\nprint("SHA-256:", hashlib.sha256(sample).hexdigest())\n`,
            '-rwxr-xr-x'
          ),
          'demo_words.txt': makeFile(
            'demo_words.txt',
            `admin\npassword123\nlabpass123\nkali\nLabDemoPass2026\n`
          ),
          'lab_hashes.txt': makeFile(
            'lab_hashes.txt',
            `demo_user1:ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f\ntest_account:9d61b1d7f84e3d21a8e4a8f1f41a2b1c\n`
          ),
        }),
        'kali.txt': makeFile('kali.txt', handbookText),
        '.bashrc': makeFile(
          '.bashrc',
          `# ~/.bashrc: executed by bash(1) for non-login shells.\nexport PS1="┌──(krishna㉿kali)-[\\w]\\n└─\\$ "\nalias ll="ls -la"\n`
        ),
        '.bash_history': makeFile('.bash_history', 'whoami\nneofetch\nkali-help\n'),
      }),
    }),
    etc: makeDir(
      'etc',
      {
        hostname: makeFile('hostname', 'kali\n', '-rw-r--r--', 'root'),
        'os-release': makeFile(
          'os-release',
          `PRETTY_NAME="Kali GNU/Linux Rolling"\nNAME="Kali GNU/Linux"\nVERSION="2026.1"\nVERSION_ID="2026.1"\nID=kali\nID_LIKE=debian\nHOME_URL="https://www.kali.org/"\n`,
          '-rw-r--r--',
          'root'
        ),
        hosts: makeFile(
          'hosts',
          `127.0.0.1\tlocalhost\n127.0.1.1\tkali\n10.0.2.15\tkali.local\n127.0.0.2\tdvwa.local\n127.0.0.3\tjuice-shop.local\n`,
          '-rw-r--r--',
          'root'
        ),
        'resolv.conf': makeFile('resolv.conf', 'nameserver 127.0.0.53\nsearch localdomain\n', '-rw-r--r--', 'root'),
        passwd: makeFile(
          'passwd',
          `root:x:0:0:root:/root:/usr/bin/zsh\nkrishna:x:1000:1000:Krishna Patil Rajput:/home/krishna:/usr/bin/zsh\n`,
          '-rw-r--r--',
          'root'
        ),
        group: makeFile(
          'group',
          `root:x:0:\nsudo:x:27:krishna\nwireshark:x:132:krishna\nkrishna:x:1000:\n`,
          '-rw-r--r--',
          'root'
        ),
        sudoers: makeFile(
          'sudoers',
          `# /etc/sudoers (Simulated Browser Virtual Policy)\nroot\tALL=(ALL:ALL) ALL\n%sudo\tALL=(ALL:ALL) ALL\n`,
          '-r--r-----',
          'root'
        ),
      },
      'drwxr-xr-x',
      'root'
    ),
    root: makeDir(
      'root',
      {
        '.bashrc': makeFile('.bashrc', '# ~/.bashrc for root\nexport PS1="┌──(root㉿kali)-[\\w]\\n└─# "\n', '-rw-r--r--', 'root'),
      },
      'drwx------',
      'root'
    ),
    var: makeDir(
      'var',
      {
        log: makeDir(
          'log',
          {
            syslog: makeFile(
              'syslog',
              `Dec 17 18:01:02 kali systemd[1]: Started Network Manager.\n` +
                `Dec 17 18:01:03 kali systemd[1]: Started LightDM Display Manager.\n` +
                `Dec 17 18:01:05 kali kernel: [SIMULATED] eth0: Link is Up - 1Gbps/Full\n` +
                `Dec 17 18:10:12 kali sshd[812]: Server listening on 127.0.0.1 port 22 (Simulated)\n`,
              '-rw-r-----',
              'root'
            ),
            'auth.log': makeFile(
              'auth.log',
              `Dec 17 18:01:10 kali lightdm: pam_unix(lightdm:session): session opened for user krishna\n` +
                `Dec 17 18:05:44 kali sudo: krishna : TTY=pts/0 ; PWD=/home/krishna ; COMMAND=/usr/bin/apt update\n`,
              '-rw-r-----',
              'root'
            ),
          },
          'drwxr-xr-x',
          'root'
        ),
      },
      'drwxr-xr-x',
      'root'
    ),
    usr: makeDir(
      'usr',
      {
        share: makeDir(
          'share',
          {
            doc: makeDir(
              'doc',
              {
                'kali-handbook': makeDir(
                  'kali-handbook',
                  {
                    'kali.txt': makeFile('kali.txt', handbookText, '-rw-r--r--', 'root'),
                  },
                  'drwxr-xr-x',
                  'root'
                ),
              },
              'drwxr-xr-x',
              'root'
            ),
            wordlists: makeDir(
              'wordlists',
              {
                dirb: makeDir(
                  'dirb',
                  {
                    'common.txt': makeFile(
                      'common.txt',
                      `admin\napi\nassets\nbackup\ndocs\nindex.html\nlogin.php\nrobots.txt\n`,
                      '-rw-r--r--',
                      'root'
                    ),
                  },
                  'drwxr-xr-x',
                  'root'
                ),
              },
              'drwxr-xr-x',
              'root'
            ),
          },
          'drwxr-xr-x',
          'root'
        ),
      },
      'drwxr-xr-x',
      'root'
    ),
    tmp: makeDir('tmp', {}, 'drwxrwxrwt', 'root'),
  });
}

export function ensureDefaultProjects(fsTree) {
  if (!fsTree || fsTree.type !== 'dir') return createInitialFs();
  const projects = fsTree.children?.home?.children?.krishna?.children?.Projects;
  if (!projects || projects.type !== 'dir') return fsTree;
  const starters = createStarterProjects();
  let changed = false;
  const next = cloneFs(fsTree);
  const nextProjects = next.children.home.children.krishna.children.Projects;
  for (const [dirName, dirObj] of Object.entries(starters)) {
    if (!nextProjects.children[dirName]) {
      nextProjects.children[dirName] = dirObj;
      changed = true;
    }
  }
  return changed ? next : fsTree;
}

function openIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
      if (!db.objectStoreNames.contains('firefox')) {
        db.createObjectStore('firefox');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function idbReadFs() {
  try {
    const db = await openIdb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const getReq = store.get(IDB_ROOT_KEY);
      getReq.onsuccess = () => resolve(getReq.result || null);
      getReq.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function idbWriteFs(fsTree) {
  try {
    const db = await openIdb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(fsTree, IDB_ROOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

const CUSTOM_WALLPAPER_IDB_KEY = 'custom_desktop_wallpaper';
const CUSTOM_WALLPAPER_LS_KEY = 'kali_custom_wallpaper_v1';

export async function saveCustomWallpaper(dataUrl) {
  try {
    const db = await openIdb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl || '', CUSTOM_WALLPAPER_IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  try {
    if (!dataUrl) {
      localStorage.removeItem(CUSTOM_WALLPAPER_LS_KEY);
    } else if (dataUrl.length < 2_500_000) {
      localStorage.setItem(CUSTOM_WALLPAPER_LS_KEY, dataUrl);
    }
  } catch {
    // ignore quota error for large images
  }
}

export async function loadCustomWallpaper() {
  try {
    const db = await openIdb();
    const res = await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const getReq = tx.objectStore(IDB_STORE).get(CUSTOM_WALLPAPER_IDB_KEY);
      getReq.onsuccess = () => resolve(getReq.result || '');
      getReq.onerror = () => resolve('');
    });
    if (res) return res;
  } catch {
    // ignore
  }
  try {
    return localStorage.getItem(CUSTOM_WALLPAPER_LS_KEY) || '';
  } catch {
    return '';
  }
}

export async function loadFsAsync() {
  const fromIdb = await idbReadFs();
  if (fromIdb && fromIdb.type === 'dir' && fromIdb.children) {
    const upgraded = ensureDefaultProjects(fromIdb);
    if (upgraded !== fromIdb) {
      await idbWriteFs(upgraded);
    }
    return upgraded;
  }
  const syncFs = loadFs();
  await idbWriteFs(syncFs);
  return syncFs;
}

export function loadFs() {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.type === 'dir' && parsed.children) {
        return ensureDefaultProjects(parsed);
      }
    }
  } catch (e) {
    // Fallback to clean FS
  }
  const initial = createInitialFs();
  saveFs(initial);
  return initial;
}

export function saveFs(fsTree) {
  idbWriteFs(fsTree).catch(() => {});
  try {
    const serialized = JSON.stringify(fsTree);
    if (serialized.length < 3_500_000) {
      localStorage.setItem(LEGACY_STORAGE_KEY, serialized);
    }
  } catch (e) {
    // Ignore localStorage quota errors gracefully; IndexedDB is primary
  }
}

export function resetFs() {
  const fresh = createInitialFs();
  saveFs(fresh);
  return fresh;
}

export function resolvePath(cwd, target = '') {
  if (!target || target === '~') return HOME_DIR;
  let working = target;
  if (working.startsWith('~/')) {
    working = HOME_DIR + '/' + working.slice(2);
  } else if (!working.startsWith('/')) {
    working = (cwd === '/' ? '' : cwd) + '/' + working;
  }
  const parts = working.split('/').filter(Boolean);
  const stack = [];
  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return '/' + stack.join('/');
}

export function toDisplayPath(absPath) {
  if (absPath === HOME_DIR) return '~';
  if (absPath.startsWith(HOME_DIR + '/')) {
    return '~' + absPath.slice(HOME_DIR.length);
  }
  return absPath || '/';
}

export function splitParent(absPath) {
  if (absPath === '/') return { parentPath: '/', name: '' };
  const parts = absPath.split('/').filter(Boolean);
  const name = parts.pop();
  const parentPath = '/' + parts.join('/');
  return { parentPath, name };
}

export function getNode(fsTree, absPath) {
  if (absPath === '/' || absPath === '') return fsTree;
  const parts = absPath.split('/').filter(Boolean);
  let curr = fsTree;
  for (const part of parts) {
    if (!curr || curr.type !== 'dir' || !curr.children[part]) {
      return null;
    }
    curr = curr.children[part];
  }
  return curr;
}

export function cloneFs(fsTree) {
  return JSON.parse(JSON.stringify(fsTree));
}

export function writeFile(fsTree, absPath, content, options = {}) {
  const { parentPath, name } = splitParent(absPath);
  if (!name) return { ok: false, error: 'Invalid file path' };
  const next = cloneFs(fsTree);
  if (options.ensureParents) {
    const parts = parentPath.split('/').filter(Boolean);
    let curr = next;
    for (const part of parts) {
      if (!curr.children[part]) {
        curr.children[part] = makeDir(part, {}, 'drwxr-xr-x', options.owner || 'krishna');
      } else if (curr.children[part].type !== 'dir') {
        return { ok: false, error: `${parentPath}: Not a directory` };
      }
      curr = curr.children[part];
    }
  }
  const parent = getNode(next, parentPath);
  if (!parent || parent.type !== 'dir') {
    return { ok: false, error: `No such directory: ${parentPath}` };
  }
  const existing = parent.children[name];
  if (existing && existing.type === 'dir') {
    return { ok: false, error: `${absPath}: Is a directory` };
  }
  const text = String(content ?? '');
  const activeOwner = options.owner || 'krishna';
  parent.children[name] = {
    type: 'file',
    name,
    permissions: existing ? existing.permissions : options.permissions || '-rw-r--r--',
    owner: existing ? existing.owner : activeOwner,
    group: existing ? existing.group : activeOwner,
    size: text.length,
    modified: nowTimestamp(),
    content: text,
  };
  saveFs(next);
  return { ok: true, fs: next };
}

export function mkdir(fsTree, absPath, recursive = false, owner = 'krishna') {
  if (absPath === '/') return { ok: false, error: 'Cannot create root directory' };
  const next = cloneFs(fsTree);
  const parts = absPath.split('/').filter(Boolean);
  let curr = next;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const isLast = i === parts.length - 1;
    if (!curr.children[part]) {
      if (!isLast && !recursive) {
        return { ok: false, error: `mkdir: cannot create directory '${absPath}': No such file or directory` };
      }
      curr.children[part] = makeDir(part, {}, 'drwxr-xr-x', owner);
    } else if (curr.children[part].type !== 'dir') {
      return { ok: false, error: `mkdir: cannot create directory '${absPath}': File exists` };
    } else if (isLast && !recursive) {
      return { ok: false, error: `mkdir: cannot create directory '${absPath}': File exists` };
    }
    curr = curr.children[part];
  }
  saveFs(next);
  return { ok: true, fs: next };
}

export function removeNode(fsTree, absPath, recursive = false) {
  if (absPath === '/' || absPath === HOME_DIR) {
    return { ok: false, error: `rm: refusing to remove protected directory '${absPath}'` };
  }
  const { parentPath, name } = splitParent(absPath);
  const next = cloneFs(fsTree);
  const parent = getNode(next, parentPath);
  if (!parent || !parent.children[name]) {
    return { ok: false, error: `rm: cannot remove '${absPath}': No such file or directory` };
  }
  if (parent.children[name].type === 'dir' && !recursive) {
    return { ok: false, error: `rm: cannot remove '${absPath}': Is a directory (use -r)` };
  }
  delete parent.children[name];
  saveFs(next);
  return { ok: true, fs: next };
}

export function copyNode(fsTree, srcPath, destPath, recursive = false) {
  const srcNode = getNode(fsTree, srcPath);
  if (!srcNode) return { ok: false, error: `cp: cannot stat '${srcPath}': No such file or directory` };
  if (srcNode.type === 'dir' && !recursive) {
    return { ok: false, error: `cp: -r not specified; omitting directory '${srcPath}'` };
  }
  const next = cloneFs(fsTree);
  const destNode = getNode(next, destPath);
  let targetParent;
  let targetName;
  if (destNode && destNode.type === 'dir') {
    targetParent = destNode;
    targetName = srcNode.name;
  } else {
    const { parentPath, name } = splitParent(destPath);
    targetParent = getNode(next, parentPath);
    targetName = name;
  }
  if (!targetParent || targetParent.type !== 'dir') {
    return { ok: false, error: `cp: cannot create '${destPath}': No such file or directory` };
  }
  const cloned = cloneFs(srcNode);
  cloned.name = targetName;
  cloned.modified = nowTimestamp();
  targetParent.children[targetName] = cloned;
  saveFs(next);
  return { ok: true, fs: next };
}

export function moveNode(fsTree, srcPath, destPath) {
  if (srcPath === '/' || srcPath === HOME_DIR) {
    return { ok: false, error: `mv: cannot move protected path '${srcPath}'` };
  }
  const cpRes = copyNode(fsTree, srcPath, destPath, true);
  if (!cpRes.ok) return { ok: false, error: cpRes.error.replace(/^cp:/, 'mv:') };
  const rmRes = removeNode(cpRes.fs, srcPath, true);
  if (!rmRes.ok) return rmRes;
  return { ok: true, fs: rmRes.fs };
}

export function chmodNode(fsTree, absPath, mode) {
  const next = cloneFs(fsTree);
  const node = getNode(next, absPath);
  if (!node) return { ok: false, error: `chmod: cannot access '${absPath}': No such file or directory` };
  if (mode === '+x') {
    const prefix = node.type === 'dir' ? 'd' : '-';
    node.permissions = prefix + 'rwxr-xr-x';
  } else if (/^[0-7]{3}$/.test(mode)) {
    const map = ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx'];
    const prefix = node.type === 'dir' ? 'd' : '-';
    node.permissions = prefix + map[Number(mode[0])] + map[Number(mode[1])] + map[Number(mode[2])];
  }
  saveFs(next);
  return { ok: true, fs: next };
}

export function chownNode(fsTree, absPath, ownerSpec) {
  const next = cloneFs(fsTree);
  const node = getNode(next, absPath);
  if (!node) return { ok: false, error: `chown: cannot access '${absPath}': No such file or directory` };
  const [owner, group] = String(ownerSpec || 'krishna').split(':');
  if (owner) node.owner = owner;
  if (group) node.group = group;
  saveFs(next);
  return { ok: true, fs: next };
}

export function flattenFiles(fsTree, basePath = HOME_DIR, includeHidden = false) {
  const startNode = getNode(fsTree, basePath);
  if (!startNode) return [];
  if (startNode.type === 'file') {
    return [{ absPath: basePath, relPath: startNode.name, content: startNode.content }];
  }
  const results = [];
  const walk = (node, currAbs, currRel) => {
    if (!node || node.type !== 'dir') return;
    for (const key of Object.keys(node.children).sort()) {
      if (!includeHidden && key.startsWith('.')) continue;
      const child = node.children[key];
      const nextAbs = currAbs === '/' ? `/${key}` : `${currAbs}/${key}`;
      const nextRel = currRel ? `${currRel}/${key}` : key;
      if (child.type === 'file') {
        results.push({ absPath: nextAbs, relPath: nextRel, content: child.content });
      } else {
        walk(child, nextAbs, nextRel);
      }
    }
  };
  walk(startNode, basePath, '');
  return results;
}

export function syncFilesMapToFs(fsTree, fileMap) {
  let next = cloneFs(fsTree);
  let changed = false;
  for (const [absPath, content] of Object.entries(fileMap)) {
    const existing = getNode(next, absPath);
    if (!existing || existing.type !== 'file' || existing.content !== content) {
      const res = writeFile(next, absPath, content, { ensureParents: true });
      if (res.ok) {
        next = res.fs;
        changed = true;
      }
    }
  }
  return changed ? next : fsTree;
}
