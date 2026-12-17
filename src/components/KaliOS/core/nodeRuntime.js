// Sandboxed browser JavaScript / Node-compatible runtime executing inside an isolated Web Worker.
// Does NOT claim full native Node.js compatibility: no native OS sockets, child_process, or host server access.

import { HOME_DIR, flattenFiles, getNode, resolvePath, syncFilesMapToFs, writeFile } from './virtualFs';

const WORKER_SOURCE = `
function createNodeSandbox(vfsMap, cwd, argv) {
  const logs = [];
  const timers = new Map();
  const writtenFiles = {};
  const moduleCache = {};

  const formatVal = (v) => {
    if (typeof v === 'string') return v;
    if (v instanceof Error) return v.stack || v.message;
    try {
      return JSON.stringify(v, null, 2);
    } catch {
      return String(v);
    }
  };

  const pushLog = (level, args) => {
    const text = args.map(formatVal).join(' ');
    logs.push({ level, text });
    self.postMessage({ type: 'log', level, text });
  };

  const sandboxConsole = {
    log: (...a) => pushLog('log', a),
    info: (...a) => pushLog('info', a),
    warn: (...a) => pushLog('warn', a),
    error: (...a) => pushLog('error', a),
    dir: (o) => pushLog('log', [o]),
    table: (rows) => pushLog('log', [rows]),
    time: (label = 'default') => timers.set(label, performance.now()),
    timeEnd: (label = 'default') => {
      const start = timers.get(label);
      if (start !== undefined) {
        pushLog('info', [label + ': ' + (performance.now() - start).toFixed(2) + 'ms']);
        timers.delete(label);
      }
    },
    clear: () => logs.push({ level: 'clear', text: '' }),
  };

  const normPath = (p) => {
    const parts = String(p || '').split('/').filter(Boolean);
    const stack = [];
    for (const part of parts) {
      if (part === '.') continue;
      if (part === '..') stack.pop();
      else stack.push(part);
    }
    return '/' + stack.join('/');
  };

  const resolveFrom = (baseDir, target) => {
    if (target.startsWith('/')) return normPath(target);
    return normPath((baseDir === '/' ? '' : baseDir) + '/' + target);
  };

  const pathMod = {
    sep: '/',
    join: (...parts) => normPath(parts.join('/')),
    resolve: (...parts) => {
      let curr = cwd || '/home/krishna';
      for (const p of parts) {
        if (p.startsWith('/')) curr = normPath(p);
        else curr = normPath(curr + '/' + p);
      }
      return curr;
    },
    dirname: (p) => {
      const n = normPath(p);
      const idx = n.lastIndexOf('/');
      return idx <= 0 ? '/' : n.slice(0, idx);
    },
    basename: (p, ext = '') => {
      const n = normPath(p);
      const base = n.slice(n.lastIndexOf('/') + 1);
      return ext && base.endsWith(ext) ? base.slice(0, -ext.length) : base;
    },
    extname: (p) => {
      const base = pathMod.basename(p);
      const idx = base.lastIndexOf('.');
      return idx > 0 ? base.slice(idx) : '';
    },
  };

  const fsMod = {
    existsSync: (p) => {
      const abs = resolveFrom(cwd, p);
      return Object.prototype.hasOwnProperty.call(vfsMap, abs);
    },
    readFileSync: (p, encoding) => {
      const abs = resolveFrom(cwd, p);
      if (!Object.prototype.hasOwnProperty.call(vfsMap, abs)) {
        const e = new Error("ENOENT: no such file or directory, open '" + abs + "'");
        e.code = 'ENOENT';
        throw e;
      }
      const content = vfsMap[abs];
      if (encoding) return content;
      return BufferShim.from(content);
    },
    writeFileSync: (p, data) => {
      const abs = resolveFrom(cwd, p);
      const str = typeof data === 'string' ? data : String(data);
      vfsMap[abs] = str;
      writtenFiles[abs] = str;
    },
    appendFileSync: (p, data) => {
      const abs = resolveFrom(cwd, p);
      const prev = vfsMap[abs] || '';
      const next = prev + String(data);
      vfsMap[abs] = next;
      writtenFiles[abs] = next;
    },
    readdirSync: (p) => {
      const abs = resolveFrom(cwd, p);
      const prefix = abs === '/' ? '/' : abs + '/';
      const names = new Set();
      for (const k of Object.keys(vfsMap)) {
        if (k.startsWith(prefix)) {
          const rest = k.slice(prefix.length);
          const first = rest.split('/')[0];
          if (first) names.add(first);
        }
      }
      return Array.from(names).sort();
    },
    promises: {
      readFile: async (p, enc) => fsMod.readFileSync(p, enc),
      writeFile: async (p, data) => fsMod.writeFileSync(p, data),
      readdir: async (p) => fsMod.readdirSync(p),
    },
  };

  class BufferShim extends Uint8Array {
    static from(input, enc = 'utf8') {
      if (typeof input === 'string') {
        return new BufferShim(new TextEncoder().encode(input));
      }
      if (Array.isArray(input) || input instanceof Uint8Array) {
        return new BufferShim(input);
      }
      return new BufferShim(0);
    }
    static alloc(size, fill = 0) {
      const b = new BufferShim(size);
      if (fill) b.fill(fill);
      return b;
    }
    toString(enc = 'utf8') {
      if (enc === 'hex') {
        return Array.from(this).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
      if (enc === 'base64') {
        let bin = '';
        for (const b of this) bin += String.fromCharCode(b);
        return btoa(bin);
      }
      return new TextDecoder().decode(this);
    }
  }

  class EventEmitter {
    constructor() { this._ev = {}; }
    on(evt, fn) { (this._ev[evt] = this._ev[evt] || []).push(fn); return this; }
    once(evt, fn) { const w = (...a) => { this.off(evt, w); fn(...a); }; return this.on(evt, w); }
    off(evt, fn) { this._ev[evt] = (this._ev[evt] || []).filter((f) => f !== fn); return this; }
    emit(evt, ...a) { (this._ev[evt] || []).forEach((f) => f(...a)); return Boolean(this._ev[evt]?.length); }
  }

  const osMod = {
    platform: () => 'linux',
    arch: () => 'x64',
    hostname: () => 'kali',
    homedir: () => '/home/krishna',
    tmpdir: () => '/tmp',
    type: () => 'Linux',
    release: () => '6.11.2-kali-browser-sandbox',
    cpus: () => [{ model: 'Virtual Browser Sandbox vCPU', speed: 3400 }],
    EOL: '\\n',
  };

  const cryptoMod = {
    randomUUID: () => (self.crypto && self.crypto.randomUUID ? self.crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    })),
    randomBytes: (size) => {
      const arr = BufferShim.alloc(size);
      if (self.crypto && self.crypto.getRandomValues) self.crypto.getRandomValues(arr);
      return arr;
    },
    subtle: self.crypto ? self.crypto.subtle : undefined,
  };

  const assertMod = (cond, msg) => {
    if (!cond) throw new Error(msg || 'AssertionError: false == true');
  };
  assertMod.strictEqual = (a, b, msg) => { if (a !== b) throw new Error(msg || 'AssertionError: ' + a + ' !== ' + b); };
  assertMod.deepStrictEqual = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(msg || 'AssertionError: objects not equal'); };

  const builtins = {
    path: pathMod,
    'node:path': pathMod,
    fs: fsMod,
    'node:fs': fsMod,
    os: osMod,
    'node:os': osMod,
    events: { EventEmitter },
    'node:events': { EventEmitter },
    crypto: cryptoMod,
    'node:crypto': cryptoMod,
    assert: assertMod,
    'node:assert': assertMod,
    url: { URL, URLSearchParams },
    'node:url': { URL, URLSearchParams },
    util: {
      format: (...a) => a.map(formatVal).join(' '),
      inspect: (o) => formatVal(o),
    },
  };

  const sandboxProcess = {
    version: 'v20.18.0-browser-sandbox',
    versions: { node: '20.18.0-sandbox', v8: 'browser-worker' },
    platform: 'linux',
    arch: 'x64',
    cwd: () => cwd || '/home/krishna',
    argv: ['node', ...(argv || [])],
    env: { USER: 'krishna', HOME: '/home/krishna', NODE_ENV: 'development', KALI_SANDBOX: 'browser-worker' },
    exit: (code = 0) => {
      throw new Error('__PROCESS_EXIT__:' + code);
    },
    hrtime: {
      bigint: () => BigInt(Math.round(performance.now() * 1e6)),
    },
  };

  function makeRequire(fromDir) {
    return function require(specifier) {
      if (builtins[specifier]) return builtins[specifier];
      if (specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('/')) {
        const candidates = [
          resolveFrom(fromDir, specifier),
          resolveFrom(fromDir, specifier + '.js'),
          resolveFrom(fromDir, specifier + '.json'),
          resolveFrom(fromDir, specifier + '/index.js'),
        ];
        const found = candidates.find((c) => Object.prototype.hasOwnProperty.call(vfsMap, c));
        if (!found) {
          throw new Error("Cannot find module '" + specifier + "' from '" + fromDir + "'");
        }
        if (moduleCache[found]) return moduleCache[found].exports;
        const mod = { exports: {} };
        moduleCache[found] = mod;
        if (found.endsWith('.json')) {
          mod.exports = JSON.parse(vfsMap[found]);
          return mod.exports;
        }
        const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', 'console', 'process', 'Buffer', vfsMap[found]);
        fn(makeRequire(pathMod.dirname(found)), mod, mod.exports, found, pathMod.dirname(found), sandboxConsole, sandboxProcess, BufferShim);
        return mod.exports;
      }
      throw new Error("Module '" + specifier + "' is not a built-in Node shim in this browser sandbox. Use 'await import(\\"https://esm.sh/" + specifier + "\\")' for browser-compatible ESM packages.");
    };
  }

  return { sandboxConsole, sandboxProcess, BufferShim, makeRequire, logs, writtenFiles };
}

self.onmessage = async (event) => {
  const { id, code, vfsMap, cwd, filePath, argv } = event.data;
  const started = performance.now();
  const { sandboxConsole, sandboxProcess, BufferShim, makeRequire, logs, writtenFiles } = createNodeSandbox(vfsMap || {}, cwd || '/home/krishna', argv);
  const mod = { exports: {} };
  const dir = filePath ? filePath.slice(0, filePath.lastIndexOf('/')) || '/' : (cwd || '/home/krishna');

  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const fn = new AsyncFunction(
      'require',
      'module',
      'exports',
      '__filename',
      '__dirname',
      'console',
      'process',
      'Buffer',
      code
    );
    await fn(
      makeRequire(dir),
      mod,
      mod.exports,
      filePath || (dir + '/index.js'),
      dir,
      sandboxConsole,
      sandboxProcess,
      BufferShim
    );
    self.postMessage({
      id,
      ok: true,
      logs,
      writtenFiles,
      durationMs: Math.round(performance.now() - started),
    });
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    if (msg.startsWith('__PROCESS_EXIT__:')) {
      const exitCode = Number(msg.split(':')[1] || 0);
      self.postMessage({
        id,
        ok: exitCode === 0,
        logs,
        writtenFiles,
        error: exitCode === 0 ? '' : 'Process exited with code ' + exitCode,
        durationMs: Math.round(performance.now() - started),
      });
      return;
    }
    const stack = err && err.stack ? err.stack : msg;
    logs.push({ level: 'error', text: stack });
    self.postMessage({
      id,
      ok: false,
      logs,
      error: stack,
      writtenFiles,
      durationMs: Math.round(performance.now() - started),
    });
  }
};
`;

let activeWorker = null;

export function stopNodeExecution() {
  if (activeWorker) {
    activeWorker.terminate();
    activeWorker = null;
  }
}

export function getNodeRuntimeInfo() {
  return {
    version: 'v20.18.0-browser-sandbox',
    npmVersion: '10.9.0-browser-adapter',
    runtimeLabel: 'Sandboxed Browser JS Runtime (Web Worker + Node-compatible API shims — not native Node.js)',
  };
}

function parseJsErrorLine(errText = '') {
  const m = String(errText).match(/<anonymous>:(\d+):(\d+)/);
  if (m) {
    // AsyncFunction adds 2 header lines
    return Math.max(1, Number(m[1]) - 2);
  }
  return null;
}

export async function runNodeCode({ code, filePath = '', cwd = `${HOME_DIR}/Projects/node-project`, fsTree, args = [], timeoutMs = 8000 }) {
  stopNodeExecution();
  const files = flattenFiles(fsTree, HOME_DIR, false);
  const vfsMap = {};
  for (const f of files) vfsMap[f.absPath] = f.content;

  const blob = new Blob([WORKER_SOURCE], { type: 'application/javascript' });
  const url = URL.createObjectURL(blob);
  const worker = new Worker(url);
  activeWorker = worker;

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      stopNodeExecution();
      URL.revokeObjectURL(url);
      resolve({
        ok: false,
        logs: [{ level: 'error', text: `Execution timed out after ${timeoutMs}ms (sandbox worker terminated).` }],
        error: `Execution timed out after ${timeoutMs}ms`,
        errorLine: null,
        nextFs: null,
        durationMs: timeoutMs,
      });
    }, timeoutMs);

    worker.onmessage = (e) => {
      const data = e.data;
      if (data.type === 'log') return;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      if (activeWorker === worker) activeWorker = null;
      worker.terminate();

      let nextFs = null;
      if (data.writtenFiles && Object.keys(data.writtenFiles).length > 0 && fsTree) {
        const merged = syncFilesMapToFs(fsTree, data.writtenFiles);
        if (merged !== fsTree) nextFs = merged;
      }

      resolve({
        ok: Boolean(data.ok),
        logs: data.logs || [],
        error: data.error || '',
        errorLine: data.ok ? null : parseJsErrorLine(data.error),
        nextFs,
        durationMs: data.durationMs || 0,
      });
    };

    worker.onerror = (err) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      if (activeWorker === worker) activeWorker = null;
      worker.terminate();
      const msg = err?.message || 'Worker execution error';
      resolve({
        ok: false,
        logs: [{ level: 'error', text: msg }],
        error: msg,
        errorLine: null,
        nextFs: null,
        durationMs: 0,
      });
    };

    worker.postMessage({
      id: 1,
      code,
      vfsMap,
      cwd,
      filePath,
      argv: args,
    });
  });
}

export async function searchNpmRegistry(query) {
  const q = String(query || '').trim();
  if (!q) return { ok: true, results: [] };
  try {
    const resp = await fetch(`https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(q)}&size=10`);
    if (!resp.ok) return { ok: false, error: `npm registry returned HTTP ${resp.status}`, results: [] };
    const data = await resp.json();
    const results = (data.objects || []).map((obj) => ({
      name: obj.package?.name,
      version: obj.package?.version,
      description: obj.package?.description || '',
      date: obj.package?.date || '',
      links: obj.package?.links || {},
    }));
    return { ok: true, results };
  } catch (err) {
    return { ok: false, error: err?.message || 'Failed to reach registry.npmjs.org', results: [] };
  }
}

export async function runNpmCommand(args = [], { cwd = `${HOME_DIR}/Projects/node-project`, fsTree }) {
  const sub = (args[0] || '').toLowerCase();
  if (sub === '--version' || sub === '-v') {
    return { ok: true, lines: ['10.9.0-browser-adapter'] };
  }

  if (!sub || sub === 'help') {
    return {
      ok: true,
      lines: [
        'npm (Browser-Compatible Package Adapter)',
        'Usage:',
        '  npm init -y              Create package.json in current directory',
        '  npm install <pkg>        Resolve package from registry.npmjs.org & add to package.json',
        '  npm list                 Show dependencies in package.json',
        '  npm run <script>         Execute script from package.json in sandboxed worker',
        '  npm search <query>       Search registry.npmjs.org',
      ],
    };
  }

  const pkgPath = resolvePath(cwd, 'package.json');
  const pkgNode = getNode(fsTree, pkgPath);

  if (sub === 'init') {
    const dirName = cwd.split('/').pop() || 'kali-node-app';
    const content =
      JSON.stringify(
        {
          name: dirName.toLowerCase().replace(/[^a-z0-9-_]/g, '-'),
          version: '1.0.0',
          main: 'index.js',
          scripts: { start: 'node index.js' },
          dependencies: {},
        },
        null,
        2
      ) + '\n';
    const wr = writeFile(fsTree, pkgPath, content);
    if (!wr.ok) return { ok: false, lines: [`npm ERR! ${wr.error}`] };
    return { ok: true, nextFs: wr.fs, lines: [`Wrote to ${pkgPath}`, content.trim()] };
  }

  if (sub === 'search' && args[1]) {
    const res = await searchNpmRegistry(args.slice(1).join(' '));
    if (!res.ok) return { ok: false, lines: [`npm ERR! ${res.error}`] };
    if (res.results.length === 0) return { ok: true, lines: ['No matches found.'] };
    return {
      ok: true,
      lines: res.results.map((r) => `${r.name.padEnd(26, ' ')} ${String(r.version).padEnd(10, ' ')} ${r.description.slice(0, 60)}`),
    };
  }

  if (sub === 'list' || sub === 'ls') {
    if (!pkgNode || pkgNode.type !== 'file') {
      return { ok: false, lines: [`npm ERR! No package.json found in ${cwd}`] };
    }
    try {
      const parsed = JSON.parse(pkgNode.content);
      const deps = Object.entries(parsed.dependencies || {});
      return {
        ok: true,
        lines: [
          `${parsed.name || 'project'}@${parsed.version || '1.0.0'} ${cwd}`,
          ...(deps.length ? deps.map(([k, v]) => `├── ${k}@${v} (browser ESM: https://esm.sh/${k})`) : ['└── (empty)']),
        ],
      };
    } catch {
      return { ok: false, lines: ['npm ERR! Invalid package.json'] };
    }
  }

  if (sub === 'install' || sub === 'i') {
    const pkgName = args.find((a, idx) => idx > 0 && !a.startsWith('-'));
    if (!pkgName) {
      return { ok: true, lines: ['up to date (checked package.json dependencies in browser workspace)'] };
    }
    try {
      const resp = await fetch(`https://registry.npmjs.org/${encodeURIComponent(pkgName)}`);
      if (!resp.ok) {
        return { ok: false, lines: [`npm ERR! 404 Not Found - GET https://registry.npmjs.org/${pkgName}`] };
      }
      const meta = await resp.json();
      const latest = meta['dist-tags']?.latest || '1.0.0';
      let parsed = {
        name: cwd.split('/').pop() || 'node-project',
        version: '1.0.0',
        main: 'index.js',
        scripts: { start: 'node index.js' },
        dependencies: {},
      };
      if (pkgNode && pkgNode.type === 'file') {
        try {
          parsed = JSON.parse(pkgNode.content);
        } catch {
          // keep default
        }
      }
      parsed.dependencies = { ...(parsed.dependencies || {}), [pkgName]: `^${latest}` };
      const wr = writeFile(fsTree, pkgPath, JSON.stringify(parsed, null, 2) + '\n');
      if (!wr.ok) return { ok: false, lines: [`npm ERR! ${wr.error}`] };
      return {
        ok: true,
        nextFs: wr.fs,
        lines: [
          `added ${pkgName}@${latest} from registry.npmjs.org`,
          `Updated ${pkgPath}`,
          `Browser ESM import URL: https://esm.sh/${pkgName}@${latest}`,
        ],
      };
    } catch (err) {
      return { ok: false, lines: [`npm ERR! Network error: ${err?.message || 'unable to reach registry'}`] };
    }
  }

  if (sub === 'run' && args[1]) {
    if (!pkgNode || pkgNode.type !== 'file') {
      return { ok: false, lines: [`npm ERR! Missing package.json in ${cwd}`] };
    }
    const parsed = JSON.parse(pkgNode.content);
    const scriptCmd = parsed.scripts?.[args[1]];
    if (!scriptCmd) {
      return { ok: false, lines: [`npm ERR! Missing script: "${args[1]}"`] };
    }
    const parts = scriptCmd.trim().split(/\s+/);
    if (parts[0] === 'node' && parts[1]) {
      const targetAbs = resolvePath(cwd, parts[1]);
      const targetNode = getNode(fsTree, targetAbs);
      if (!targetNode || targetNode.type !== 'file') {
        return { ok: false, lines: [`Error: Cannot find module '${targetAbs}'`] };
      }
      const runRes = await runNodeCode({ code: targetNode.content, filePath: targetAbs, cwd, fsTree });
      return {
        ok: runRes.ok,
        nextFs: runRes.nextFs,
        lines: [`> ${parsed.name}@${parsed.version} ${args[1]}`, `> ${scriptCmd}`, '', ...runRes.logs.map((l) => l.text)],
      };
    }
    return { ok: true, lines: [`> ${scriptCmd}`] };
  }

  return { ok: false, lines: [`npm ERR! Unknown command: "${sub}"`] };
}
