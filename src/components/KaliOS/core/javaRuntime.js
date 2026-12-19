// Real isolated Java compiler & runtime adapter routed through kaliBackendClient (or optional Piston/Judge0).
// NEVER fakes compilation, never pretends JS is Java, and never embeds permanent secrets.

import {
  authorizedFetch,
  checkBackendHealth,
  getSeparateJavaUrl,
  loadBackendSession,
  loadBackendUrl,
  saveBackendUrl,
} from './kaliBackendClient';

const RUNNER_CFG_KEY = 'kali_sandbox_runner_cfg_v3';

const DEFAULT_CFG = {
  provider: 'kali-backend', // 'kali-backend' | 'piston' | 'judge0'
  externalEndpoint: getSeparateJavaUrl(),
};

export function loadRunnerConfig() {
  const backendUrl = loadBackendUrl();
  try {
    const raw = localStorage.getItem(RUNNER_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_CFG,
        ...parsed,
        backendUrl: parsed.backendUrl || backendUrl,
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_CFG, backendUrl };
}

export function saveRunnerConfig(patch) {
  const current = loadRunnerConfig();
  const next = { ...current, ...patch };
  if (patch.backendUrl !== undefined) {
    saveBackendUrl(patch.backendUrl);
  }
  try {
    localStorage.setItem(
      RUNNER_CFG_KEY,
      JSON.stringify({
        provider: next.provider,
        externalEndpoint: next.externalEndpoint || '',
      })
    );
  } catch {
    // ignore
  }
  return next;
}

const PISTON_LANG_MAP = {
  java: { language: 'java', version: '*' },
  c: { language: 'c', version: '*' },
  cpp: { language: 'c++', version: '*' },
  csharp: { language: 'csharp', version: '*' },
  go: { language: 'go', version: '*' },
  rust: { language: 'rust', version: '*' },
  kotlin: { language: 'kotlin', version: '*' },
  php: { language: 'php', version: '*' },
  ruby: { language: 'ruby', version: '*' },
  swift: { language: 'swift', version: '*' },
  dart: { language: 'dart', version: '*' },
};

const JUDGE0_LANG_IDS = {
  c: 50,
  cpp: 54,
  csharp: 51,
  dart: 90,
  go: 60,
  java: 91,
  kotlin: 78,
  php: 68,
  ruby: 72,
  rust: 73,
  swift: 83,
};

function parseJavaErrorLine(stderr = '') {
  const m = String(stderr).match(/\.java:(\d+):/);
  return m ? Number(m[1]) : null;
}

/**
 * Query real Java binary & JDK version from the shared Kali backend.
 */
export async function queryJavaBackendStatus() {
  const cfg = loadRunnerConfig();
  if (cfg.provider === 'kali-backend') {
    const h = await checkBackendHealth();
    if (h.reachability === 'unconfigured' || h.reachability === 'unreachable') {
      return { ok: false, error: h.error };
    }
    if (h.reachability === 'auth_required') {
      return { ok: false, authRequired: true, error: h.error };
    }
    return {
      ok: Boolean(h.javaAvailable && h.javacAvailable),
      provider: 'kali-backend',
      endpoint: h.backendUrl,
      javaHome: h.javaHome,
      java: { path: h.javaPath },
      javac: { path: h.javacPath },
      javaVersion: h.javaVersion,
      javacVersion: h.javacVersion,
      error: !h.javacAvailable ? 'javac not found on connected backend' : '',
    };
  }

  return {
    ok: Boolean(cfg.externalEndpoint),
    provider: cfg.provider,
    endpoint: cfg.externalEndpoint,
    javaVersion: `Configured external ${cfg.provider.toUpperCase()} endpoint: ${cfg.externalEndpoint}`,
    javacVersion: `Configured external ${cfg.provider.toUpperCase()} endpoint: ${cfg.externalEndpoint}`,
    error: cfg.externalEndpoint ? '' : `No external ${cfg.provider} endpoint URL configured.`,
  };
}

/**
 * Compile and execute Java (or another compiled language) via shared Kali backend / Piston / Judge0.
 */
export async function executeWithSandboxRunner({
  language = 'java',
  filename,
  files = [],
  args = [],
  stdin = '',
  compileOnly = false,
}) {
  const cfg = loadRunnerConfig();
  const normalizedFiles = files.length > 0 ? files : [{ name: filename || 'Main.java', content: '' }];
  const primary = normalizedFiles[0] || { name: filename || 'Main.java', content: '' };

  if (cfg.provider === 'kali-backend') {
    const separateJava = getSeparateJavaUrl();
    const base = loadBackendUrl();
    if (!base && !separateJava) {
      return {
        ok: false,
        configured: false,
        compiled: false,
        exitCode: 1,
        compileError: '',
        stdout: '',
        stderr:
          'Kali Backend URL is not configured.\n' +
          'Open Java Runner Settings to configure your Kali backend URL (e.g. http://127.0.0.1:8080 locally or your HTTPS backend) and sign in.',
        errorLine: null,
      };
    }

    let session = loadBackendSession();
    if (!session?.token) {
      try {
        const authBase = separateJava || base;
        const resp = await fetch(`${authBase}/api/auth/sandbox-token`, { method: 'POST' });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.ok && data.token) {
          session = { token: data.token, username: data.username || 'krishna', expiresAt: data.expiresAt };
          saveBackendSession(session);
        }
      } catch {}
    }
    if (!session?.token) {
      return {
        ok: false,
        configured: true,
        authRequired: true,
        compiled: false,
        exitCode: 401,
        compileError: '',
        stdout: '',
        stderr:
          'Authentication required (401): Please sign in via Java Runner Settings or the Terminal login bar to obtain a session token.',
        errorLine: null,
      };
    }

    try {
      const targetUrl = separateJava ? `${separateJava}/api/java/run` : null;
      const resp = targetUrl
        ? await fetch(targetUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.token}`,
            },
            body: JSON.stringify({
              filename: primary.name,
              code: primary.content,
              files: normalizedFiles,
              args,
              stdin,
              compileOnly,
            }),
          })
        : await authorizedFetch('/api/java/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: primary.name,
              code: primary.content,
              files: normalizedFiles,
              args,
              stdin,
              compileOnly,
            }),
          });

      const data = await resp.json().catch(() => ({}));
      if (resp.status === 401) {
        return {
          ok: false,
          configured: true,
          authRequired: true,
          compiled: false,
          exitCode: 401,
          compileError: '',
          stdout: '',
          stderr: data.error || 'Session expired or invalid (401). Please sign in again via Java Runner Settings.',
          errorLine: null,
        };
      }
      if (!resp.ok) {
        return {
          ok: false,
          configured: true,
          compiled: false,
          exitCode: resp.status,
          compileError: data.error || data.stderr || '',
          stdout: '',
          stderr: data.error || data.stderr || `Java backend returned HTTP ${resp.status}`,
          errorLine: parseJavaErrorLine(data.stderr || data.error),
        };
      }
      return {
        ok: Boolean(data.ok),
        configured: true,
        compiled: Boolean(data.compiled),
        exitCode: data.exitCode ?? (data.ok ? 0 : 1),
        compileError: data.compileError || (!data.compiled ? data.stderr : ''),
        stdout: data.stdout || '',
        stderr: data.stderr || '',
        durationMs: data.durationMs || 0,
        errorLine: data.ok ? null : parseJavaErrorLine(data.compileError || data.stderr),
      };
    } catch (err) {
      return {
        ok: false,
        configured: true,
        compiled: false,
        exitCode: 1,
        compileError: '',
        stdout: '',
        stderr: `Java backend connection failed (${separateJava || base}): ${err?.message || String(err)}\nVerify the backend server is running and CORS permits this origin.`,
        errorLine: null,
      };
    }
  }

  // Optional external Piston / Judge0 runner
  const extEndpoint = (cfg.externalEndpoint || '').trim();
  if (!extEndpoint) {
    return {
      ok: false,
      configured: false,
      compiled: false,
      exitCode: 1,
      compileError: '',
      stdout: '',
      stderr: `No external ${cfg.provider.toUpperCase()} endpoint URL configured in Runner Settings.`,
      errorLine: null,
    };
  }

  try {
    if (cfg.provider === 'judge0') {
      const langId = JUDGE0_LANG_IDS[language];
      if (!langId) {
        return { ok: false, configured: true, compiled: false, exitCode: 1, stdout: '', stderr: `Language "${language}" unsupported for Judge0`, errorLine: null };
      }
      const cleanUrl = extEndpoint.replace(/\/+$/, '');
      const url = cleanUrl.includes('/submissions') ? cleanUrl : `${cleanUrl}/submissions?base64_encoded=false&wait=true`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language_id: langId, source_code: primary.content, stdin }),
      });
      if (!resp.ok) throw new Error(`Judge0 endpoint returned HTTP ${resp.status}`);
      const data = await resp.json();
      const compileOut = data.compile_output || '';
      const stderr = data.stderr || '';
      const ok = data.status?.id === 3 && !compileOut;
      return {
        ok,
        configured: true,
        compiled: !compileOut,
        exitCode: ok ? 0 : 1,
        compileError: compileOut,
        stdout: data.stdout || '',
        stderr: [compileOut, stderr].filter(Boolean).join('\n'),
        errorLine: ok ? null : parseJavaErrorLine(compileOut || stderr),
      };
    }

    const mapped = PISTON_LANG_MAP[language];
    if (!mapped) {
      return { ok: false, configured: true, compiled: false, exitCode: 1, stdout: '', stderr: `Language "${language}" unsupported for Piston`, errorLine: null };
    }
    const resp = await fetch(extEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language: mapped.language,
        version: mapped.version,
        files: normalizedFiles.map((f) => ({ name: f.name, content: f.content })),
        args,
        stdin,
      }),
    });
    if (!resp.ok) throw new Error(`Runner returned HTTP ${resp.status}`);
    const data = await resp.json();
    const compileStderr = data.compile?.stderr || '';
    const compileCode = data.compile?.code ?? 0;
    const runStdout = data.run?.stdout || '';
    const runStderr = data.run?.stderr || '';
    const runCode = data.run?.code ?? 0;
    const ok = compileCode === 0 && runCode === 0;
    return {
      ok,
      configured: true,
      compiled: compileCode === 0,
      exitCode: compileCode !== 0 ? compileCode : runCode,
      compileError: compileStderr,
      stdout: runStdout,
      stderr: [compileStderr, runStderr].filter(Boolean).join('\n'),
      errorLine: ok ? null : parseJavaErrorLine(compileStderr || runStderr),
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      compiled: false,
      exitCode: 1,
      compileError: '',
      stdout: '',
      stderr: `Runner request failed (${extEndpoint}): ${err?.message || String(err)}`,
      errorLine: null,
    };
  }
}
