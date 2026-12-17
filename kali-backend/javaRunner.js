// Real isolated Java compilation & execution service using child_process.spawn (shell: false).
// Supports local Windows JDK (e.g. F:\java 17\bin) and isolated Linux OpenJDK 21 containers.
// Never concatenates user input into shell strings and always cleans temporary workspaces.

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const MAX_OUTPUT_BYTES = 256 * 1024;
const COMPILE_TIMEOUT_MS = 10000;
const RUN_TIMEOUT_MS = 10000;

function getEffectiveJavaHome() {
  const candidates = [];
  const isWin = process.platform === 'win32';
  if (process.env.JAVA_HOME) {
    const jh = process.env.JAVA_HOME.trim();
    if (isWin || (!jh.includes('\\') && !/^[a-zA-Z]:/.test(jh))) {
      candidates.push(jh);
    }
  }
  if (isWin) {
    candidates.push('F:\\java 17');
  } else {
    candidates.push(
      '/usr/lib/jvm/java-21-openjdk-amd64',
      '/usr/lib/jvm/java-17-openjdk-amd64',
      '/usr/lib/jvm/java-11-openjdk-amd64',
      '/usr/lib/jvm/default-java',
      '/opt/java-21',
      '/opt/java-17',
      '/usr'
    );
    try {
      const whichJavac = execFileSync('which', ['javac'], { encoding: 'utf8', timeout: 1000 }).trim();
      if (whichJavac) {
        const real = fs.realpathSync(whichJavac);
        const dir = path.dirname(path.dirname(real));
        if (fs.existsSync(path.join(dir, 'bin', 'javac'))) {
          candidates.push(dir);
        }
      }
    } catch {
      // ignore
    }
    try {
      const whichJava = execFileSync('which', ['java'], { encoding: 'utf8', timeout: 1000 }).trim();
      if (whichJava) {
        const real = fs.realpathSync(whichJava);
        const dir = path.dirname(path.dirname(real));
        if (fs.existsSync(path.join(dir, 'bin', 'java'))) {
          candidates.push(dir);
        }
      }
    } catch {
      // ignore
    }
  }
  const ext = isWin ? '.exe' : '';
  for (const dir of candidates) {
    if (!dir) continue;
    const javacCandidate = path.join(dir, 'bin', `javac${ext}`);
    const javaCandidate = path.join(dir, 'bin', `java${ext}`);
    if (fs.existsSync(javacCandidate) && fs.existsSync(javaCandidate)) {
      return dir;
    }
  }
  return '';
}

function resolveJavaBin(tool) {
  const ext = process.platform === 'win32' ? '.exe' : '';
  const javaHome = getEffectiveJavaHome();
  if (javaHome) {
    const candidate = path.join(javaHome, 'bin', `${tool}${ext}`);
    if (fs.existsSync(candidate)) return candidate;
  }
  return `${tool}${ext}`;
}

function getNonRootIds() {
  if (process.platform !== 'linux' || typeof process.getuid !== 'function' || process.getuid() !== 0) {
    return null;
  }
  try {
    const uid = Number(execFileSync('id', ['-u', 'krishna'], { encoding: 'utf8' }).trim());
    const gid = Number(execFileSync('id', ['-g', 'krishna'], { encoding: 'utf8' }).trim());
    if (Number.isFinite(uid) && Number.isFinite(gid)) {
      return { uid, gid };
    }
  } catch {
    // ignore if user krishna is absent
  }
  return null;
}

function runProcess(bin, args, opts = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = '';
    let stderr = '';
    let killedByTimeout = false;

    let child;
    try {
      child = spawn(bin, args, {
        cwd: opts.cwd,
        env: opts.env,
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        ...(opts.uid !== undefined ? { uid: opts.uid, gid: opts.gid } : {}),
      });
    } catch (err) {
      resolve({ exitCode: 1, stdout: '', stderr: err.message, durationMs: 0, timedOut: false });
      return;
    }

    const timer = setTimeout(() => {
      killedByTimeout = true;
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
    }, opts.timeoutMs || 10000);

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_OUTPUT_BYTES) {
        stdout += chunk.toString('utf8');
      }
    });

    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_OUTPUT_BYTES) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        exitCode: 1,
        stdout,
        stderr: [stderr, err.message].filter(Boolean).join('\n'),
        durationMs: Date.now() - started,
        timedOut: false,
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        exitCode: killedByTimeout ? 124 : code ?? 1,
        stdout: stdout.slice(0, MAX_OUTPUT_BYTES),
        stderr: (killedByTimeout ? `${stderr}\nExecution timed out after ${(opts.timeoutMs || 10000) / 1000}s` : stderr).slice(0, MAX_OUTPUT_BYTES),
        durationMs: Date.now() - started,
        timedOut: killedByTimeout,
      });
    });

    if (opts.stdin !== undefined && opts.stdin !== null) {
      try {
        child.stdin.write(String(opts.stdin));
      } catch {
        // ignore broken pipe
      }
    }
    try {
      child.stdin.end();
    } catch {
      // ignore
    }
  });
}

function sanitizeRelPath(rawPath) {
  const normalized = String(rawPath || 'Main.java').replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!normalized || normalized.includes('..') || normalized.includes('\0') || path.isAbsolute(normalized)) {
    throw new Error(`Invalid Java file path: ${rawPath}`);
  }
  const parts = normalized.split('/').filter(Boolean);
  for (const seg of parts) {
    if (!/^[a-zA-Z0-9._-]+$/.test(seg)) {
      throw new Error(`Unsafe filename character in "${seg}"`);
    }
  }
  if (!normalized.endsWith('.java')) {
    throw new Error(`Only .java source files are permitted (got "${normalized}")`);
  }
  return parts.join('/');
}

function detectQualifiedMainClass(relPath, code) {
  const classBase = path.basename(relPath, '.java');
  const pkgMatch = String(code || '').match(/^\s*package\s+([a-zA-Z_][a-zA-Z0-9_.]*)\s*;/m);
  return pkgMatch ? `${pkgMatch[1]}.${classBase}` : classBase;
}

function normalizeSourceRelPath(relPath, code) {
  if (relPath.includes('/')) return relPath;
  const pkgMatch = String(code || '').match(/^\s*package\s+([a-zA-Z_][a-zA-Z0-9_.]*)\s*;/m);
  if (!pkgMatch) return relPath;
  return `${pkgMatch[1].replace(/\./g, '/')}/${relPath}`;
}

async function getJavaVersionInfo() {
  const javaHome = getEffectiveJavaHome();
  const javaBin = resolveJavaBin('java');
  const javacBin = resolveJavaBin('javac');
  const jshellBin = resolveJavaBin('jshell');

  const javaVer = await runProcess(javaBin, ['-version'], { timeoutMs: 4000 });
  const javacVer = await runProcess(javacBin, ['-version'], { timeoutMs: 4000 });

  const resolveWhere = (binPath, toolName) => {
    if (path.isAbsolute(binPath) && fs.existsSync(binPath)) {
      return { path: binPath, resolved: binPath };
    }
    try {
      const cmd = process.platform === 'win32' ? 'where' : 'which';
      const p = execFileSync(cmd, [toolName], { encoding: 'utf8', timeout: 2000, windowsHide: true }).split(/\r?\n/)[0].trim();
      const resolved = process.platform === 'linux' ? fs.realpathSync(p) : p;
      return { path: p, resolved };
    } catch {
      return { path: '', resolved: '' };
    }
  };

  const javaLoc = resolveWhere(javaBin, 'java');
  const javacLoc = resolveWhere(javacBin, 'javac');
  const jshellLoc = resolveWhere(jshellBin, 'jshell');

  return {
    ok: javaVer.exitCode === 0 && javacVer.exitCode === 0,
    osPlatform: process.platform,
    javaHome,
    javaAvailable: javaVer.exitCode === 0,
    javacAvailable: javacVer.exitCode === 0,
    jshellAvailable: Boolean(jshellLoc.path),
    java: javaLoc,
    javac: javacLoc,
    jshell: jshellLoc,
    javaVersion: [javaVer.stderr, javaVer.stdout].filter(Boolean).join('\n').trim(),
    javacVersion: [javacVer.stdout, javacVer.stderr].filter(Boolean).join('\n').trim(),
  };
}

/**
 * Compile and run single- or multi-file Java sources safely in an isolated temporary directory.
 */
async function compileAndRunJava(payload = {}) {
  const filename = payload.filename || 'Main.java';
  const code = typeof payload.code === 'string' ? payload.code : '';
  const inputFiles = Array.isArray(payload.files) && payload.files.length > 0
    ? payload.files
    : [{ name: filename, content: code }];
  const args = Array.isArray(payload.args) ? payload.args.map((a) => String(a)) : [];
  const stdin = typeof payload.stdin === 'string' ? payload.stdin : '';
  const compileOnly = Boolean(payload.compileOnly);

  if (inputFiles.length > 40) {
    throw new Error('Too many files in single Java compilation request (max 40).');
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), `kali-java-${crypto.randomUUID()}-`));
  const srcDir = path.join(tmpRoot, 'src');
  const classesDir = path.join(tmpRoot, 'classes');
  fs.mkdirSync(srcDir, { recursive: true });
  fs.mkdirSync(classesDir, { recursive: true });

  try {
    const nonRoot = getNonRootIds();
    const writtenRelPaths = [];
    let primaryRel = null;
    let primaryCode = code;

    for (let i = 0; i < inputFiles.length; i++) {
      const f = inputFiles[i];
      if (!f || typeof f.content !== 'string') continue;
      if (f.content.length > 256 * 1024) {
        throw new Error(`File ${f.name} exceeds 256 KB source limit.`);
      }
      const safeRel = sanitizeRelPath(f.name || filename);
      const placementRel = normalizeSourceRelPath(safeRel, f.content);
      const absTarget = path.join(srcDir, placementRel);
      fs.mkdirSync(path.dirname(absTarget), { recursive: true });
      fs.writeFileSync(absTarget, f.content, 'utf8');
      writtenRelPaths.push(placementRel);
      if (i === 0 || path.basename(safeRel) === path.basename(filename)) {
        primaryRel = placementRel;
        primaryCode = f.content;
      }
    }

    if (writtenRelPaths.length === 0) {
      throw new Error('No valid .java source files supplied.');
    }

    if (nonRoot) {
      fs.chmodSync(tmpRoot, 0o755);
      fs.chownSync(classesDir, nonRoot.uid, nonRoot.gid);
    }

    const javaHome = getEffectiveJavaHome();
    const javacBin = resolveJavaBin('javac');
    const javaBin = resolveJavaBin('java');
    const spawnEnv = {
      ...process.env,
      JAVA_HOME: javaHome,
      PATH: javaHome ? `${path.join(javaHome, 'bin')}${path.delimiter}${process.env.PATH || ''}` : process.env.PATH || '',
    };

    const compileRes = await runProcess(
      javacBin,
      ['-encoding', 'UTF-8', '-d', classesDir, ...writtenRelPaths.map((r) => path.join(srcDir, r))],
      {
        cwd: srcDir,
        timeoutMs: COMPILE_TIMEOUT_MS,
        env: spawnEnv,
      }
    );

    if (compileRes.exitCode !== 0) {
      return {
        ok: false,
        compiled: false,
        compileOnly,
        exitCode: compileRes.exitCode,
        stdout: compileRes.stdout,
        stderr: compileRes.stderr,
        compileError: compileRes.stderr,
        durationMs: compileRes.durationMs,
      };
    }

    if (compileOnly) {
      return {
        ok: true,
        compiled: true,
        compileOnly: true,
        exitCode: 0,
        stdout: compileRes.stdout,
        stderr: compileRes.stderr,
        compileError: '',
        durationMs: compileRes.durationMs,
      };
    }

    const mainClass = detectQualifiedMainClass(primaryRel || writtenRelPaths[0], primaryCode);
    const runRes = await runProcess(
      javaBin,
      ['-Xmx256m', '-Dfile.encoding=UTF-8', '-cp', classesDir, mainClass, ...args],
      {
        cwd: tmpRoot,
        stdin,
        timeoutMs: RUN_TIMEOUT_MS,
        uid: nonRoot?.uid,
        gid: nonRoot?.gid,
        env: spawnEnv,
      }
    );

    return {
      ok: runRes.exitCode === 0,
      compiled: true,
      compileOnly: false,
      mainClass,
      exitCode: runRes.exitCode,
      stdout: runRes.stdout,
      stderr: runRes.stderr,
      compileError: '',
      durationMs: compileRes.durationMs + runRes.durationMs,
    };
  } finally {
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    } catch {
      // ignore cleanup failure
    }
  }
}

module.exports = {
  compileAndRunJava,
  getJavaVersionInfo,
  getEffectiveJavaHome,
  resolveJavaBin,
};
