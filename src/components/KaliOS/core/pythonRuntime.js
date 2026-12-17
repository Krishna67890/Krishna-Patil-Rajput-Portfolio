// Browser-based Python 3 runtime powered by Pyodide WebAssembly inside an isolated Web Worker.
// Clearly distinct from native Kali Python: executes strictly inside browser WASM memory.

import { HOME_DIR, flattenFiles, syncFilesMapToFs } from './virtualFs';

const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/';

const WORKER_SOURCE = `
let pyodide = null;
let loadingPromise = null;

async function ensurePyodide(indexUrl) {
  if (pyodide) return pyodide;
  if (loadingPromise) return loadingPromise;
  loadingPromise = (async () => {
    self.postMessage({ type: 'status', phase: 'loading', message: 'Loading Pyodide WebAssembly Python 3 runtime...' });
    importScripts(indexUrl + 'pyodide.js');
    pyodide = await loadPyodide({ indexURL: indexUrl });
    self.postMessage({ type: 'status', phase: 'ready', version: pyodide.version });
    return pyodide;
  })();
  return loadingPromise;
}

function syncVfsToEmscripten(py, files, cwd) {
  const FS = py.FS;
  const ensureDir = (dirPath) => {
    const parts = dirPath.split('/').filter(Boolean);
    let curr = '';
    for (const p of parts) {
      curr += '/' + p;
      try {
        FS.mkdir(curr);
      } catch (e) {
        // exists
      }
    }
  };
  ensureDir('/home/krishna/Projects');
  ensureDir(cwd || '/home/krishna');

  for (const f of files) {
    const idx = f.absPath.lastIndexOf('/');
    const dir = idx > 0 ? f.absPath.slice(0, idx) : '/';
    ensureDir(dir);
    try {
      FS.writeFile(f.absPath, f.content || '', { encoding: 'utf8' });
    } catch (e) {
      // ignore binary/unwritable paths
    }
  }
  try {
    FS.chdir(cwd || '/home/krishna');
  } catch (e) {
    FS.chdir('/home/krishna');
  }
}

function collectWrittenFiles(py, baseDir) {
  const FS = py.FS;
  const out = {};
  const walk = (dir) => {
    let entries = [];
    try {
      entries = FS.readdir(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      if (name === '.' || name === '..' || name === '.git') continue;
      const full = dir === '/' ? '/' + name : dir + '/' + name;
      try {
        const stat = FS.stat(full);
        if (FS.isDir(stat.mode)) {
          walk(full);
        } else if (FS.isFile(stat.mode)) {
          out[full] = FS.readFile(full, { encoding: 'utf8' });
        }
      } catch {
        // ignore unreadable entries
      }
    }
  };
  walk(baseDir || '/home/krishna');
  return out;
}

self.onmessage = async (event) => {
  const msg = event.data;
  const { id, action, indexUrl } = msg;

  try {
    const py = await ensurePyodide(indexUrl);

    if (action === 'init') {
      self.postMessage({ id, ok: true, version: py.version });
      return;
    }

    if (action === 'run') {
      const { code, files, cwd, stdinText } = msg;
      syncVfsToEmscripten(py, files || [], cwd || '/home/krishna');

      let stdoutBuf = '';
      let stderrBuf = '';

      py.setStdout({
        batched: (s) => {
          stdoutBuf += s + '\\n';
          self.postMessage({ id, type: 'stdout', text: s });
        },
      });
      py.setStderr({
        batched: (s) => {
          stderrBuf += s + '\\n';
          self.postMessage({ id, type: 'stderr', text: s });
        },
      });

      if (typeof stdinText === 'string' && stdinText.length > 0) {
        const lines = stdinText.split('\\n');
        let lineIdx = 0;
        py.setStdin({
          stdin: () => {
            if (lineIdx >= lines.length) return null;
            return lines[lineIdx++] + '\\n';
          },
        });
      }

      try {
        await py.loadPackagesFromImports(code);
        await py.runPythonAsync(code);
        const updatedFiles = collectWrittenFiles(py, '/home/krishna');
        self.postMessage({
          id,
          ok: true,
          stdout: stdoutBuf,
          stderr: stderrBuf,
          updatedFiles,
          version: py.version,
        });
      } catch (err) {
        const errText = err && err.message ? err.message : String(err);
        const updatedFiles = collectWrittenFiles(py, '/home/krishna');
        self.postMessage({
          id,
          ok: false,
          stdout: stdoutBuf,
          stderr: stderrBuf + (stderrBuf && !stderrBuf.endsWith('\\n') ? '\\n' : '') + errText,
          error: errText,
          updatedFiles,
          version: py.version,
        });
      }
      return;
    }

    if (action === 'pip') {
      const { sub, pkg } = msg;
      await py.loadPackage('micropip');
      const micropip = py.pyimport('micropip');

      if (sub === 'install' && pkg) {
        await micropip.install(pkg);
        const frozen = py.runPython('import micropip; list(micropip.list().keys())');
        const list = frozen.toJs ? Array.from(frozen.toJs()) : [];
        self.postMessage({ id, ok: true, installed: list, message: 'Successfully installed ' + pkg + ' via micropip (browser Pyodide wheel).' });
        return;
      }

      if (sub === 'list') {
        const res = py.runPython(\`
import importlib.metadata as md
sorted([(d.metadata['Name'], d.version) for d in md.distributions()], key=lambda x: x[0].lower())
\`);
        const list = res.toJs ? Array.from(res.toJs()).map((p) => ({ name: p[0], version: p[1] })) : [];
        self.postMessage({ id, ok: true, packages: list });
        return;
      }
    }
  } catch (fatal) {
    self.postMessage({
      id,
      ok: false,
      error: fatal && fatal.message ? fatal.message : String(fatal),
    });
  }
};
`;

let workerInstance = null;
let workerReadyVersion = null;
let reqCounter = 0;
const pendingRequests = new Map();
const statusListeners = new Set();

function notifyStatus(status) {
  statusListeners.forEach((fn) => {
    try {
      fn(status);
    } catch {
      // ignore
    }
  });
}

export function subscribePythonStatus(fn) {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

function getWorker() {
  if (workerInstance) return workerInstance;
  const blob = new Blob([WORKER_SOURCE], { type: 'application/javascript' });
  const url = URL.createObjectURL(blob);
  workerInstance = new Worker(url);
  workerInstance.onmessage = (e) => {
    const data = e.data;
    if (data.type === 'status') {
      if (data.version) workerReadyVersion = data.version;
      notifyStatus(data);
      return;
    }
    const pending = pendingRequests.get(data.id);
    if (!pending) return;
    if (data.type === 'stdout' || data.type === 'stderr') {
      pending.onStream?.(data.type, data.text);
      return;
    }
    pendingRequests.delete(data.id);
    pending.resolve(data);
  };
  workerInstance.onerror = (err) => {
    const msg = err?.message || 'Python Web Worker failed to load Pyodide.';
    for (const [id, p] of pendingRequests.entries()) {
      p.resolve({ ok: false, error: msg, stderr: msg, stdout: '' });
      pendingRequests.delete(id);
    }
  };
  return workerInstance;
}

export function terminatePythonWorker() {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
    workerReadyVersion = null;
  }
  for (const [id, p] of pendingRequests.entries()) {
    p.resolve({ ok: false, error: 'Execution stopped by user.', stderr: 'KeyboardInterrupt (stopped)', stdout: '' });
    pendingRequests.delete(id);
  }
  notifyStatus({ phase: 'idle', message: 'Python worker terminated' });
}

export function getPythonRuntimeInfo() {
  return {
    ready: Boolean(workerReadyVersion),
    version: workerReadyVersion || '3.12 (Pyodide WASM)',
    runtimeLabel: 'Browser-based Python (Pyodide WebAssembly — not native Kali Python)',
  };
}

function parsePythonErrorLine(stderr = '') {
  const matches = [...String(stderr).matchAll(/File "<exec>", line (\d+)/g)];
  if (matches.length > 0) {
    return Number(matches[matches.length - 1][1]);
  }
  const alt = [...String(stderr).matchAll(/line (\d+)/g)];
  if (alt.length > 0) {
    return Number(alt[alt.length - 1][1]);
  }
  return null;
}

export async function runPythonCode({ code, fsTree, cwd = `${HOME_DIR}/Projects/python-project`, stdinText = '', onStream }) {
  const worker = getWorker();
  const id = ++reqCounter;
  const files = flattenFiles(fsTree, HOME_DIR, false);

  const res = await new Promise((resolve) => {
    pendingRequests.set(id, { resolve, onStream });
    worker.postMessage({
      id,
      action: 'run',
      indexUrl: PYODIDE_INDEX_URL,
      code,
      files,
      cwd,
      stdinText,
    });
  });

  let nextFs = null;
  if (res.updatedFiles && fsTree) {
    const merged = syncFilesMapToFs(fsTree, res.updatedFiles);
    if (merged !== fsTree) nextFs = merged;
  }

  return {
    ok: Boolean(res.ok),
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    error: res.error || '',
    errorLine: res.ok ? null : parsePythonErrorLine(res.stderr || res.error),
    nextFs,
    version: res.version || workerReadyVersion || '3.12',
  };
}

export async function runPipCommand(args = []) {
  const sub = (args[0] || '').toLowerCase();
  if (!sub || sub === '--help' || sub === '-h') {
    return {
      ok: true,
      lines: [
        'pip (Pyodide micropip browser adapter)',
        'Usage:',
        '  pip list                  List installed browser Python packages',
        '  pip install <package>     Install pure-Python package via micropip',
        '  pip show <package>        Inspect PyPI package metadata',
        'Note: Native C-extension wheels unsupported outside Pyodide repository.',
      ],
    };
  }

  if (sub === '--version' || sub === '-V') {
    return { ok: true, lines: ['pip 24.x (Pyodide micropip browser adapter)'] };
  }

  if (sub === 'show' && args[1]) {
    const info = await fetchPyPiPackage(args[1]);
    if (!info.ok) return { ok: false, lines: [`WARNING: Package(s) not found: ${args[1]}`] };
    return {
      ok: true,
      lines: [
        `Name: ${info.name}`,
        `Version: ${info.version}`,
        `Summary: ${info.summary}`,
        `Home-page: ${info.homePage || 'https://pypi.org/project/' + info.name}`,
        `License: ${info.license || 'See PyPI'}`,
      ],
    };
  }

  if (sub === 'install' || sub === 'list') {
    const pkg = args.find((a, i) => i > 0 && !a.startsWith('-'));
    if (sub === 'install' && !pkg) {
      return { ok: false, lines: ['ERROR: You must give at least one requirement to install (e.g. pip install requests)'] };
    }
    const worker = getWorker();
    const id = ++reqCounter;
    const res = await new Promise((resolve) => {
      pendingRequests.set(id, { resolve });
      worker.postMessage({
        id,
        action: 'pip',
        indexUrl: PYODIDE_INDEX_URL,
        sub,
        pkg,
      });
    });

    if (!res.ok) {
      return { ok: false, lines: [`ERROR: ${res.error || 'pip operation failed'}`] };
    }
    if (sub === 'list') {
      const rows = (res.packages || []).map((p) => `${String(p.name).padEnd(24, ' ')} ${p.version}`);
      return {
        ok: true,
        packages: res.packages || [],
        lines: ['Package                  Version', '------------------------ ------------', ...rows],
      };
    }
    return { ok: true, lines: [res.message || `Installed ${pkg}`], installed: res.installed };
  }

  return { ok: false, lines: [`ERROR: unknown command "${sub}"`] };
}

export async function fetchPyPiPackage(pkgName) {
  const clean = String(pkgName || '').trim();
  if (!clean) return { ok: false, error: 'Missing package name' };
  try {
    const resp = await fetch(`https://pypi.org/pypi/${encodeURIComponent(clean)}/json`);
    if (!resp.ok) {
      return { ok: false, error: `PyPI returned HTTP ${resp.status}` };
    }
    const data = await resp.json();
    return {
      ok: true,
      name: data.info?.name || clean,
      version: data.info?.version || 'unknown',
      summary: data.info?.summary || 'No summary provided.',
      author: data.info?.author || '',
      license: data.info?.license || '',
      homePage: data.info?.home_page || data.info?.project_url || '',
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Unable to reach PyPI' };
  }
}
