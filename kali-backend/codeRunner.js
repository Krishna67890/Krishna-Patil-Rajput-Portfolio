// Multi-language isolated compilation & execution service using child_process.spawn (shell: false).
// Supports Java, C, C++, Python 3, JavaScript, TypeScript, Go, Rust, PHP, Ruby, and Bash.
// Enforces non-root execution, temporary workspaces, and hard execution timeouts.

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');
const { compileAndRunJava, getJavaVersionInfo } = require('./javaRunner');

const MAX_OUTPUT_BYTES = 256 * 1024;
const TIMEOUT_MS = 10000;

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
      } catch {}
    }, opts.timeoutMs || TIMEOUT_MS);

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_OUTPUT_BYTES) stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_OUTPUT_BYTES) stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ exitCode: 1, stdout, stderr: [stderr, err.message].filter(Boolean).join('\n'), durationMs: Date.now() - started, timedOut: false });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        exitCode: killedByTimeout ? 124 : code ?? 1,
        stdout: stdout.slice(0, MAX_OUTPUT_BYTES),
        stderr: (killedByTimeout ? `${stderr}\nExecution timed out after ${(opts.timeoutMs || TIMEOUT_MS) / 1000}s` : stderr).slice(0, MAX_OUTPUT_BYTES),
        durationMs: Date.now() - started,
        timedOut: killedByTimeout,
      });
    });

    if (opts.stdin) {
      try { child.stdin.write(String(opts.stdin)); } catch {}
    }
    try { child.stdin.end(); } catch {}
  });
}

function getNonRootIds() {
  if (process.platform !== 'linux' || typeof process.getuid !== 'function' || process.getuid() !== 0) {
    return null;
  }
  try {
    const uid = Number(execFileSync('id', ['-u', 'krishna'], { encoding: 'utf8' }).trim());
    const gid = Number(execFileSync('id', ['-g', 'krishna'], { encoding: 'utf8' }).trim());
    if (Number.isFinite(uid) && Number.isFinite(gid)) return { uid, gid };
  } catch {}
  return null;
}

function checkToolVersion(bin, arg = '--version') {
  try {
    const out = execFileSync(bin, [arg], { encoding: 'utf8', timeout: 2000, windowsHide: true });
    return out.split(/\r?\n/)[0].trim();
  } catch {
    try {
      const out = execFileSync(bin, ['-v'], { encoding: 'utf8', timeout: 2000, windowsHide: true });
      return out.split(/\r?\n/)[0].trim();
    } catch {
      return '';
    }
  }
}

async function getSupportedLanguages() {
  const javaInfo = await getJavaVersionInfo();
  return [
    { id: 'java', label: 'Java 21', version: javaInfo.javaVersion || 'OpenJDK 21', compiled: true, multiFile: true, available: javaInfo.ok },
    { id: 'python', label: 'Python 3', version: checkToolVersion('python3'), compiled: false, multiFile: true, available: Boolean(checkToolVersion('python3')) },
    { id: 'javascript', label: 'JavaScript (Node.js)', version: checkToolVersion('node'), compiled: false, multiFile: true, available: Boolean(checkToolVersion('node')) },
    { id: 'typescript', label: 'TypeScript', version: checkToolVersion('npx', '--version'), compiled: true, multiFile: true, available: true },
    { id: 'c', label: 'C (GCC)', version: checkToolVersion('gcc'), compiled: true, multiFile: false, available: Boolean(checkToolVersion('gcc')) },
    { id: 'cpp', label: 'C++ (G++)', version: checkToolVersion('g++'), compiled: true, multiFile: false, available: Boolean(checkToolVersion('g++')) },
    { id: 'go', label: 'Go', version: checkToolVersion('go'), compiled: true, multiFile: true, available: Boolean(checkToolVersion('go')) },
    { id: 'rust', label: 'Rust', version: checkToolVersion('rustc'), compiled: true, multiFile: false, available: Boolean(checkToolVersion('rustc')) },
    { id: 'php', label: 'PHP', version: checkToolVersion('php'), compiled: false, multiFile: false, available: Boolean(checkToolVersion('php')) },
    { id: 'ruby', label: 'Ruby', version: checkToolVersion('ruby'), compiled: false, multiFile: false, available: Boolean(checkToolVersion('ruby')) },
    { id: 'bash', label: 'Bash Script', version: checkToolVersion('bash'), compiled: false, multiFile: false, available: true },
  ];
}

async function executeCode(payload = {}) {
  const lang = String(payload.language || payload.lang || 'java').toLowerCase();
  const filename = payload.filename || 'Main.java';
  const code = typeof payload.code === 'string' ? payload.code : '';
  const files = Array.isArray(payload.files) ? payload.files : [];
  const args = Array.isArray(payload.args) ? payload.args.map(String) : [];
  const stdin = typeof payload.stdin === 'string' ? payload.stdin : '';

  if (lang === 'java' || filename.endsWith('.java')) {
    return compileAndRunJava(payload);
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), `kali-code-${crypto.randomUUID()}-`));
  const nonRoot = getNonRootIds();

  try {
    if (files.length === 0) {
      files.push({ name: filename, content: code });
    }

    const primary = files[0];
    const primaryName = primary.name || filename;

    for (const f of files) {
      const rel = (f.name || 'main').replace(/^\/+/, '');
      const abs = path.join(tmpRoot, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, f.content || '', 'utf8');
    }

    if (nonRoot) {
      fs.chmodSync(tmpRoot, 0o755);
    }

    const primaryAbs = path.join(tmpRoot, primaryName);

    if (lang === 'python') {
      const res = await runProcess('python3', [primaryAbs, ...args], { cwd: tmpRoot, stdin, uid: nonRoot?.uid, gid: nonRoot?.gid });
      return { ok: res.exitCode === 0, compiled: true, exitCode: res.exitCode, stdout: res.stdout, stderr: res.stderr, compileError: '', durationMs: res.durationMs };
    }

    if (lang === 'javascript') {
      const res = await runProcess('node', [primaryAbs, ...args], { cwd: tmpRoot, stdin, uid: nonRoot?.uid, gid: nonRoot?.gid });
      return { ok: res.exitCode === 0, compiled: true, exitCode: res.exitCode, stdout: res.stdout, stderr: res.stderr, compileError: '', durationMs: res.durationMs };
    }

    if (lang === 'typescript') {
      const res = await runProcess('npx', ['tsx', primaryAbs, ...args], { cwd: tmpRoot, stdin, uid: nonRoot?.uid, gid: nonRoot?.gid });
      return { ok: res.exitCode === 0, compiled: true, exitCode: res.exitCode, stdout: res.stdout, stderr: res.stderr, compileError: '', durationMs: res.durationMs };
    }

    if (lang === 'c') {
      const outBin = path.join(tmpRoot, 'program');
      const compRes = await runProcess('gcc', [primaryAbs, '-o', outBin], { cwd: tmpRoot, timeoutMs: 10000 });
      if (compRes.exitCode !== 0) {
        return { ok: false, compiled: false, exitCode: compRes.exitCode, stdout: '', stderr: compRes.stderr, compileError: compRes.stderr, durationMs: compRes.durationMs };
      }
      const runRes = await runProcess(outBin, args, { cwd: tmpRoot, stdin, uid: nonRoot?.uid, gid: nonRoot?.gid });
      return { ok: runRes.exitCode === 0, compiled: true, exitCode: runRes.exitCode, stdout: runRes.stdout, stderr: runRes.stderr, compileError: '', durationMs: compRes.durationMs + compRes.durationMs };
    }

    if (lang === 'cpp' || lang === 'c++') {
      const outBin = path.join(tmpRoot, 'program');
      const compRes = await runProcess('g++', [primaryAbs, '-o', outBin], { cwd: tmpRoot, timeoutMs: 10000 });
      if (compRes.exitCode !== 0) {
        return { ok: false, compiled: false, exitCode: compRes.exitCode, stdout: '', stderr: compRes.stderr, compileError: compRes.stderr, durationMs: compRes.durationMs };
      }
      const runRes = await runProcess(outBin, args, { cwd: tmpRoot, stdin, uid: nonRoot?.uid, gid: nonRoot?.gid });
      return { ok: runRes.exitCode === 0, compiled: true, exitCode: runRes.exitCode, stdout: runRes.stdout, stderr: runRes.stderr, compileError: '', durationMs: compRes.durationMs + compRes.durationMs };
    }

    if (lang === 'go') {
      const res = await runProcess('go', ['run', primaryAbs, ...args], { cwd: tmpRoot, stdin, uid: nonRoot?.uid, gid: nonRoot?.gid });
      return { ok: res.exitCode === 0, compiled: true, exitCode: res.exitCode, stdout: res.stdout, stderr: res.stderr, compileError: '', durationMs: res.durationMs };
    }

    if (lang === 'rust') {
      const outBin = path.join(tmpRoot, 'program');
      const compRes = await runProcess('rustc', [primaryAbs, '-o', outBin], { cwd: tmpRoot, timeoutMs: 10000 });
      if (compRes.exitCode !== 0) {
        return { ok: false, compiled: false, exitCode: compRes.exitCode, stdout: '', stderr: compRes.stderr, compileError: compRes.stderr, durationMs: compRes.durationMs };
      }
      const runRes = await runProcess(outBin, args, { cwd: tmpRoot, stdin, uid: nonRoot?.uid, gid: nonRoot?.gid });
      return { ok: runRes.exitCode === 0, compiled: true, exitCode: runRes.exitCode, stdout: res.stdout, stderr: res.stderr, compileError: '', durationMs: compRes.durationMs + compRes.durationMs };
    }

    if (lang === 'php') {
      const res = await runProcess('php', [primaryAbs, ...args], { cwd: tmpRoot, stdin, uid: nonRoot?.uid, gid: nonRoot?.gid });
      return { ok: res.exitCode === 0, compiled: true, exitCode: res.exitCode, stdout: res.stdout, stderr: res.stderr, compileError: '', durationMs: res.durationMs };
    }

    if (lang === 'ruby') {
      const res = await runProcess('ruby', [primaryAbs, ...args], { cwd: tmpRoot, stdin, uid: nonRoot?.uid, gid: nonRoot?.gid });
      return { ok: res.exitCode === 0, compiled: true, exitCode: res.exitCode, stdout: res.stdout, stderr: res.stderr, compileError: '', durationMs: res.durationMs };
    }

    if (lang === 'bash') {
      const res = await runProcess('bash', [primaryAbs, ...args], { cwd: tmpRoot, stdin, uid: nonRoot?.uid, gid: nonRoot?.gid });
      return { ok: res.exitCode === 0, compiled: true, exitCode: res.exitCode, stdout: res.stdout, stderr: res.stderr, compileError: '', durationMs: res.durationMs };
    }

    return { ok: false, compiled: false, exitCode: 1, stdout: '', stderr: `Unsupported language: ${lang}`, compileError: `Unsupported language: ${lang}`, durationMs: 0 };
  } finally {
    try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
  }
}

module.exports = {
  executeCode,
  getSupportedLanguages,
};
