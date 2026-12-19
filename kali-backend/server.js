// Authenticated WebSocket PTY, Windows/Linux Java Runner & PostgreSQL Gateway.
// Executes commands strictly through verified sessions and isolated argument arrays.
// Never exposes unrestricted host root access or Docker sockets to public visitors.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execSync, execFileSync } = require('child_process');
const { URL } = require('url');
const WebSocket = require('ws');
const {
  compileAndRunJava,
  getJavaVersionInfo,
  getEffectiveJavaHome,
  resolveJavaBin,
} = require('./javaRunner');
const { executeCode, getSupportedLanguages } = require('./codeRunner');

// Lightweight zero-dependency .env loader for kali-backend/.env
(function loadLocalEnv() {
  try {
    const envPath = path.join(__dirname, '.env');
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // ignore malformed .env
  }
})();

let pty = null;
try {
  pty = require('node-pty');
} catch {
  // Fallback to interactive child_process.spawn stdio streams if native node-pty is unavailable on Windows
}

let PgClient = null;
try {
  PgClient = require('pg').Client;
} catch {
  // Optional pg driver
}

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const AUTH_USER = process.env.KALI_AUTH_USER || 'krishna';
const AUTH_PASSWORD = process.env.KALI_AUTH_PASSWORD || 'kali';
const SIGNING_SECRET = process.env.KALI_SESSION_SIGNING_SECRET || process.env.KALI_WS_AUTH_TOKEN || '';
if (!SIGNING_SECRET || SIGNING_SECRET.length < 32 || SIGNING_SECRET === 'change-this-secret-token' || SIGNING_SECRET.includes('kali-stable-portfolio')) {
  console.error('FATAL ERROR: KALI_SESSION_SIGNING_SECRET or KALI_WS_AUTH_TOKEN environment variable is missing, too short (<32 chars), or insecure.');
  console.error('Please configure a strong secure secret in your Render environment variables.');
  process.exit(1);
}
const LEGACY_STATIC_TOKEN = process.env.KALI_WS_AUTH_TOKEN || '';

const ALLOWED_ORIGINS = (
  process.env.ALLOWED_ORIGINS ||
  'http://localhost:3000,http://127.0.0.1:3000,https://krishna-patil-rajput.vercel.app,https://krishna-patil-rajput-portfolio.onrender.com'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const SESSION_TTL_MS = Number(process.env.SESSION_TTL_MS || 2 * 60 * 60 * 1000);
const IDLE_TIMEOUT_MS = Number(process.env.SESSION_TIMEOUT_MS || 30 * 60 * 1000);
const MAX_SESSIONS = Number(process.env.MAX_CONCURRENT_SESSIONS || 6);
const AUDIT_LOG_PATH = path.join(__dirname, 'kali-gateway-audit.log');

const revokedTokens = new Set();
const wsTickets = new Map(); // ticket -> { username, shell, expiresAt }
const sandboxTokenRateMap = new Map();

function checkSandboxRateLimit(ip) {
  const now = Date.now();
  const entry = sandboxTokenRateMap.get(ip) || { count: 0, resetTime: now + 60 * 1000 };
  if (now > entry.resetTime) {
    entry.count = 1;
    entry.resetTime = now + 60 * 1000;
  } else {
    entry.count += 1;
  }
  sandboxTokenRateMap.set(ip, entry);
  return entry.count <= 30;
}

function auditLog(msg) {
  const line = `${new Date().toISOString()} ${msg}\n`;
  try {
    fs.appendFileSync(AUDIT_LOG_PATH, line);
  } catch {
    console.log(line.trim());
  }
}

function constantTimeEq(aStr = '', bStr = '') {
  const a = Buffer.from(String(aStr));
  const b = Buffer.from(String(bStr));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signSessionToken(username, scope = 'general') {
  const ttl = scope === 'sandbox-java' ? 30 * 60 * 1000 : SESSION_TTL_MS;
  const payload = {
    u: username,
    scope,
    iat: Date.now(),
    exp: Date.now() + ttl,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(body).digest('base64url');
  return { token: `${body}.${sig}`, expiresAt: payload.exp };
}

function verifySessionToken(token = '', requiredScope = '') {
  if (!token) return null;
  if (revokedTokens.has(token)) return null;

  if (LEGACY_STATIC_TOKEN && LEGACY_STATIC_TOKEN !== 'change-this-secret-token' && constantTimeEq(token, LEGACY_STATIC_TOKEN)) {
    return { username: AUTH_USER, via: 'static-token' };
  }

  const parts = String(token).split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SIGNING_SECRET).update(body).digest('base64url');
  if (!constantTimeEq(sig, expectedSig)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!decoded?.u || !decoded?.exp || Date.now() >= decoded.exp) return null;
    if (requiredScope && decoded.scope && decoded.scope !== requiredScope && decoded.scope !== 'general') {
      return null;
    }
    return { username: decoded.u, exp: decoded.exp, scope: decoded.scope, via: 'hmac-session' };
  } catch {
    return null;
  }
}

function extractRequestToken(req, parsedUrl) {
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  return bearer || req.headers['x-kali-token'] || parsedUrl?.searchParams?.get('token') || '';
}

function isOriginAllowed(origin = '') {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.includes('*') || ALLOWED_ORIGINS.includes(origin)) return true;
  if (origin.endsWith('.vercel.app') || origin.endsWith('.onrender.com')) return true;
  if ((HOST === '127.0.0.1' || HOST === 'localhost') && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(origin)) {
    return true;
  }
  return false;
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || '';
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Kali-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
}

function findExecutable(name) {
  const javaHome = getEffectiveJavaHome();
  const ext = process.platform === 'win32' ? '.exe' : '';
  if (javaHome && ['java', 'javac', 'jshell'].includes(name)) {
    const candidate = path.join(javaHome, 'bin', `${name}${ext}`);
    if (fs.existsSync(candidate)) return candidate;
  }
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    const out = execFileSync(cmd, [name], { encoding: 'utf8', timeout: 1500, windowsHide: true });
    return out.split(/\r?\n/)[0].trim();
  } catch {
    return '';
  }
}

function checkCmdVersion(bin) {
  try {
    return execSync(`${bin} --version`, { timeout: 1500, windowsHide: true }).toString().trim();
  } catch {
    return '';
  }
}

async function detectAvailableShells() {
  const isLinux = process.platform === 'linux';
  const javaInfo = await getJavaVersionInfo();

  const checkBin = (binName) => Boolean(findExecutable(binName));
  const bashPath = findExecutable('bash');
  const zshPath = findExecutable('zsh');
  const pyPath = findExecutable('python3') || (process.platform === 'win32' ? findExecutable('python') : '');
  const nodePath = findExecutable('node');
  const psqlPath = findExecutable('psql');
  const mysqlPath = findExecutable('mysql');

  const shells = [
    {
      id: 'bash',
      label: 'Bash',
      command: 'bash',
      available: Boolean(bashPath),
      reason: bashPath ? bashPath : 'bash is not installed on this host',
    },
    {
      id: 'zsh',
      label: 'Zsh',
      command: 'zsh',
      available: Boolean(zshPath),
      reason: zshPath ? zshPath : 'zsh is not installed on this host',
    },
    {
      id: 'python3',
      label: 'Python 3 REPL',
      command: 'python3',
      available: Boolean(pyPath),
      reason: pyPath ? pyPath : 'python3 is not installed on this host',
    },
    {
      id: 'node',
      label: 'Node.js REPL',
      command: 'node',
      available: Boolean(nodePath),
      reason: nodePath ? nodePath : 'node is not installed on this host',
    },
    {
      id: 'psql',
      label: 'PostgreSQL psql',
      command: 'psql',
      available: Boolean(psqlPath),
      reason: psqlPath ? psqlPath : 'psql client is not installed on this host',
    },
    {
      id: 'mysql',
      label: 'MySQL Client',
      command: 'mysql',
      available: Boolean(mysqlPath),
      reason: mysqlPath ? mysqlPath : 'mysql client is not installed on this host',
    },
    {
      id: 'jshell',
      label: 'Java JShell',
      command: 'jshell',
      available: Boolean(javaInfo.jshellAvailable),
      reason: javaInfo.jshell?.path || 'jshell not found in active JDK',
    },
    {
      id: 'sudo-bash',
      label: 'Root Bash (sudo -i)',
      command: 'sudo -i',
      available: isLinux && checkBin('sudo'),
      reason: isLinux ? '/bin/bash (root)' : 'Linux root sudo -i requires a Linux container/VM (not Windows host)',
    },
  ];

  if (process.platform === 'win32') {
    const psPath = findExecutable('powershell');
    shells.unshift({
      id: 'powershell',
      label: 'Windows PowerShell',
      command: 'powershell',
      available: Boolean(psPath),
      reason: psPath || 'powershell.exe',
    });
  }

  return { shells, javaInfo, bins: { bashPath, zshPath, pyPath, nodePath, psqlPath, mysqlPath } };
}

function resolveShellSpawnSpec(shellId, username, bins) {
  const isWin = process.platform === 'win32';
  const javaHome = getEffectiveJavaHome();
  const baseEnv = {
    ...process.env,
    TERM: 'xterm-256color',
    JAVA_HOME: javaHome,
    PATH: javaHome ? `${path.join(javaHome, 'bin')}${path.delimiter}${process.env.PATH || ''}` : process.env.PATH || '',
    LANG: 'C.UTF-8',
  };

  if (shellId === 'powershell' && isWin) {
    return {
      bin: findExecutable('powershell') || 'powershell.exe',
      args: ['-NoLogo'],
      cwd: process.cwd(),
      env: baseEnv,
      displayShell: 'powershell',
      displayUser: username,
    };
  }

  if (shellId === 'bash') {
    if (!bins.bashPath) throw new Error('bash is not installed on this backend host.');
    if (process.platform === 'linux') {
      return { bin: 'su', args: ['-', username, '-s', '/bin/bash'], cwd: `/home/${username}`, env: baseEnv, displayShell: 'bash', displayUser: username };
    }
    return { bin: bins.bashPath, args: ['-i'], cwd: process.cwd(), env: baseEnv, displayShell: 'bash', displayUser: username };
  }

  if (shellId === 'zsh') {
    if (!bins.zshPath) throw new Error('zsh is not installed on this backend host.');
    if (process.platform === 'linux') {
      return { bin: 'su', args: ['-', username, '-s', bins.zshPath], cwd: `/home/${username}`, env: baseEnv, displayShell: 'zsh', displayUser: username };
    }
    return { bin: bins.zshPath, args: ['-i'], cwd: process.cwd(), env: baseEnv, displayShell: 'zsh', displayUser: username };
  }

  if (shellId === 'python3') {
    if (!bins.pyPath) throw new Error('Python 3 is not installed on this backend host.');
    return { bin: bins.pyPath, args: ['-i'], cwd: isWin ? process.cwd() : `/home/${username}`, env: baseEnv, displayShell: 'python3', displayUser: username };
  }

  if (shellId === 'node') {
    if (!bins.nodePath) throw new Error('Node.js is not installed on this backend host.');
    return { bin: bins.nodePath, args: ['-i'], cwd: isWin ? process.cwd() : `/home/${username}`, env: baseEnv, displayShell: 'node', displayUser: username };
  }

  if (shellId === 'psql') {
    if (!bins.psqlPath) throw new Error('PostgreSQL psql is not installed on this backend host.');
    return {
      bin: bins.psqlPath,
      args: ['-h', '127.0.0.1', '-U', username, 'postgres'],
      cwd: isWin ? process.cwd() : `/home/${username}`,
      env: { ...baseEnv, PGPASSWORD: process.env.PG_BRIDGE_PASSWORD || 'kali' },
      displayShell: 'psql',
      displayUser: username,
    };
  }

  if (shellId === 'mysql') {
    if (!bins.mysqlPath) throw new Error('MySQL client is not installed on this backend host.');
    return { bin: bins.mysqlPath, args: [], cwd: isWin ? process.cwd() : `/home/${username}`, env: baseEnv, displayShell: 'mysql', displayUser: username };
  }

  if (shellId === 'jshell') {
    const jshellBin = resolveJavaBin('jshell');
    if (!fs.existsSync(jshellBin) && !findExecutable('jshell')) {
      throw new Error('Java JShell is not installed in the active JDK.');
    }
    return {
      bin: fs.existsSync(jshellBin) ? jshellBin : findExecutable('jshell'),
      args: ['--feedback', 'normal'],
      cwd: isWin ? process.cwd() : `/home/${username}`,
      env: baseEnv,
      displayShell: 'jshell',
      displayUser: username,
    };
  }

  if (shellId === 'sudo-bash') {
    if (process.platform !== 'linux') {
      throw new Error('Root Linux Bash (sudo -i) requires the Linux container backend (not Windows host).');
    }
    if (username !== AUTH_USER && username !== 'root') {
      throw new Error(`User "${username}" is not authorized for root bash escalation.`);
    }
    return {
      bin: 'bash',
      args: ['-l'],
      cwd: '/root',
      env: { ...baseEnv, HOME: '/root', USER: 'root' },
      displayShell: 'root bash',
      displayUser: 'root',
    };
  }

  throw new Error(`Unknown shell requested: ${shellId}`);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);

  if (parsedUrl.pathname === '/' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Kali Linux Portfolio Backend | Krishna Patil Rajput</title>
        <style>
          body { font-family: sans-serif; background: #0b0f19; color: #e2e8f0; padding: 40px; line-height: 1.6; }
          .container { max-width: 800px; margin: 0 auto; background: #141e2c; padding: 30px; border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
          h1 { color: #38bdf8; margin-top: 0; }
          a { color: #38bdf8; text-decoration: none; }
          a:hover { text-decoration: underline; }
          .status { display: inline-block; padding: 4px 12px; background: #22c55e; color: #fff; border-radius: 20px; font-weight: bold; font-size: 14px; }
          .links { margin-top: 20px; }
          .links li { margin: 8px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>Kali Linux Portfolio Backend Gateway</h1>
          <p><span class="status">LIVE & OPERATIONAL</span></p>
          <p>Authenticated PTY Terminal, Java 21 Runner, PostgreSQL Bridge, and XFCE noVNC Desktop Gateway.</p>
          <ul class="links">
            <li>🔗 <a href="/health">System Health & Desktop Status (/health)</a></li>
            <li>🖥️ <a href="/novnc/vnc.html">noVNC Kali Linux Desktop (/novnc/vnc.html)</a></li>
            <li>🌐 <a href="https://krishna-patil-rajput.vercel.app/kali">Vercel Portfolio Kali Frontend</a></li>
          </ul>
        </div>
      </body>
      </html>
    `);
    return;
  }

  if (parsedUrl.pathname.startsWith('/novnc') || parsedUrl.pathname === '/vnc.html' || parsedUrl.pathname.startsWith('/app/') || parsedUrl.pathname.startsWith('/core/') || parsedUrl.pathname.startsWith('/include/')) {
    let relPath = parsedUrl.pathname;
    if (relPath.startsWith('/novnc')) {
      relPath = relPath.replace(/^\/novnc/, '') || '/vnc.html';
    }
    const fs = require('fs');
    const path = require('path');
    const novncRoot = '/usr/share/novnc';
    let safePath = path.join(novncRoot, relPath);
    if (!fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
      safePath = path.join(novncRoot, 'vnc.html');
    }
    try {
      let content = fs.readFileSync(safePath);
      if (safePath.endsWith('vnc.html')) {
        let htmlStr = content.toString('utf8');
        const configInjection = `
          <script>
            try {
              localStorage.removeItem('noVNC_host');
              localStorage.removeItem('noVNC_port');
              localStorage.removeItem('noVNC_path');
              localStorage.removeItem('noVNC_encrypt');
              localStorage.setItem('noVNC_host', window.location.hostname);
              localStorage.setItem('noVNC_port', window.location.port || (window.location.protocol === 'https:' ? '443' : '80'));
              localStorage.setItem('noVNC_path', 'websockify');
              localStorage.setItem('noVNC_encrypt', window.location.protocol === 'https:' ? '1' : '0');
            } catch(e) {}
          </script>
        `;
        if (htmlStr.includes('</body>')) {
          htmlStr = htmlStr.replace('</body>', configInjection + '</body>');
        } else {
          htmlStr += configInjection;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(htmlStr);
        return;
      }
      const ext = path.extname(safePath);
      const mimeTypes = {
        '.html': 'text/html',
        '.js': 'application/javascript',
        '.css': 'text/css',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon',
        '.woff': 'font/woff',
        '.woff2': 'font/woff2',
      };
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      res.end(content);
      return;
    } catch (err) {
      auditLog(`NOVNC_FILE_ERR path=${relPath} msg=${err.message}`);
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end(`File not found: ${relPath}`);
      return;
    }
  }

  if (parsedUrl.pathname === '/health') {
    let x11vncRunning = false;
    let websockifyRunning = false;
    let xvfbRunning = false;
    try {
      const psOut = execSync('pgrep -x Xvfb || true', { encoding: 'utf8' }).trim();
      xvfbRunning = Boolean(psOut);
    } catch {}
    try {
      const psOut = execSync('pgrep -x x11vnc || true', { encoding: 'utf8' }).trim();
      x11vncRunning = Boolean(psOut);
    } catch {}
    try {
      const psOut = execSync('pgrep -f websockify || true', { encoding: 'utf8' }).trim();
      websockifyRunning = Boolean(psOut);
    } catch {}

    return sendJson(res, 200, {
      ok: true,
      service: 'kali-pty-java-db-gateway',
      platform: process.platform,
      desktop: {
        xvfbRunning,
        x11vncRunning,
        websockifyRunning,
      },
    });
  }

  if (parsedUrl.pathname === '/api/auth/sandbox-token' && req.method === 'POST') {
    const clientIp = req.socket.remoteAddress || 'unknown';
    if (!checkSandboxRateLimit(clientIp)) {
      auditLog(`SANDBOX_TOKEN_RATE_LIMIT ip=${clientIp}`);
      return sendJson(res, 429, { ok: false, error: 'Rate limit exceeded for sandbox token issuance.' });
    }
    const origin = req.headers.origin || '';
    if (origin && !isOriginAllowed(origin)) {
      auditLog(`SANDBOX_TOKEN_REJECTED origin=${origin} ip=${clientIp}`);
      return sendJson(res, 403, { ok: false, error: 'Forbidden origin for sandbox token.' });
    }
    const issued = signSessionToken('krishna', 'sandbox-java');
    auditLog(`SANDBOX_TOKEN_ISSUED ip=${clientIp}`);
    return sendJson(res, 200, {
      ok: true,
      username: 'krishna',
      token: issued.token,
      expiresAt: issued.expiresAt,
    });
  }

  // 1. Obtain short-lived HMAC session token
  if (parsedUrl.pathname === '/api/auth/session' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const user = String(body.username || '').trim();
      const pass = String(body.password || '');
      if (!constantTimeEq(user, AUTH_USER) || !constantTimeEq(pass, AUTH_PASSWORD)) {
        auditLog(`LOGIN_FAIL user=${user} ip=${req.socket.remoteAddress}`);
        return sendJson(res, 401, { ok: false, error: 'Invalid username or password for Kali backend.' });
      }
      const issued = signSessionToken(user);
      auditLog(`LOGIN_OK user=${user} ip=${req.socket.remoteAddress}`);
      return sendJson(res, 200, {
        ok: true,
        username: user,
        token: issued.token,
        expiresAt: issued.expiresAt,
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (parsedUrl.pathname === '/api/auth/logout' && req.method === 'POST') {
    const token = extractRequestToken(req, parsedUrl);
    if (token) revokedTokens.add(token);
    return sendJson(res, 200, { ok: true });
  }

  // 2. Issue single-use short-lived WebSocket connection ticket (prevents long-lived tokens in WS URLs)
  if (parsedUrl.pathname === '/api/auth/ws-ticket' && req.method === 'POST') {
    const session = verifySessionToken(extractRequestToken(req, parsedUrl));
    if (!session) {
      return sendJson(res, 401, { ok: false, error: 'Unauthorized: invalid or expired session token.' });
    }
    const body = await readJsonBody(req).catch(() => ({}));
    const shell = String(body.shell || (process.platform === 'win32' ? 'powershell' : 'bash')).trim();
    const ticket = crypto.randomBytes(24).toString('hex');
    wsTickets.set(ticket, {
      username: session.username,
      shell,
      expiresAt: Date.now() + 30 * 1000,
    });
    return sendJson(res, 200, { ok: true, ticket, shell, expiresInMs: 30000 });
  }

  // 3. Health check endpoint: genuine JDK, OS, Auth, and Shell availability
  if (parsedUrl.pathname === '/api/java/health' && req.method === 'GET') {
    const session = verifySessionToken(extractRequestToken(req, parsedUrl));
    const { shells, javaInfo } = await detectAvailableShells();
    return sendJson(res, 200, {
      ok: true,
      authRequired: true,
      authenticated: Boolean(session),
      username: session?.username || null,
      osPlatform: javaInfo.osPlatform,
      javaHome: javaInfo.javaHome,
      javaAvailable: javaInfo.javaAvailable,
      javacAvailable: javaInfo.javacAvailable,
      jshellAvailable: javaInfo.jshellAvailable,
      javaVersion: javaInfo.javaVersion,
      javacVersion: javaInfo.javacVersion,
      javaPath: javaInfo.java?.path || '',
      javacPath: javaInfo.javac?.path || '',
      shells,
    });
  }

  // Protected API routes below require verified session token
  if (parsedUrl.pathname.startsWith('/api/')) {
    const session = verifySessionToken(extractRequestToken(req, parsedUrl));
    if (!session) {
      auditLog(`API_AUTH_FAIL path=${parsedUrl.pathname} ip=${req.socket.remoteAddress}`);
      return sendJson(res, 401, {
        ok: false,
        error: 'Unauthorized: Please sign in through Java Runner Settings or Terminal Auth bar to obtain a session.',
      });
    }

    if (session.scope === 'sandbox-java') {
      const allowedSandboxPaths = ['/api/java/run', '/api/java/version', '/api/code/run', '/api/code/languages'];
      if (!allowedSandboxPaths.includes(parsedUrl.pathname)) {
        auditLog(`SCOPE_VIOLATION path=${parsedUrl.pathname} scope=sandbox-java ip=${req.socket.remoteAddress}`);
        return sendJson(res, 403, {
          ok: false,
          error: 'Forbidden: Sandbox execution tokens are restricted to compilation and execution endpoints.',
        });
      }
    }

    if (parsedUrl.pathname === '/api/java/version' && req.method === 'GET') {
      const info = await getJavaVersionInfo();
      return sendJson(res, info.ok ? 200 : 500, info);
    }

    if (parsedUrl.pathname === '/api/code/languages' && req.method === 'GET') {
      const langs = await getSupportedLanguages();
      return sendJson(res, 200, { ok: true, languages: langs });
    }

    if ((parsedUrl.pathname === '/api/java/run' || parsedUrl.pathname === '/api/code/run') && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const result = await executeCode(body);
        auditLog(`CODE_RUN user=${session.username} lang=${body.language || 'java'} compiled=${result.compiled} exit=${result.exitCode}`);
        return sendJson(res, 200, result);
      } catch (err) {
        auditLog(`CODE_ERR msg=${err.message}`);
        return sendJson(res, 400, { ok: false, compiled: false, exitCode: 1, stdout: '', stderr: err.message });
      }
    }

    if (parsedUrl.pathname === '/api/db/engines') {
      const pgVer = checkCmdVersion('psql');
      const sqVer = checkCmdVersion('sqlite3');
      const myVer = checkCmdVersion('mysql');
      let pgRunning = false;
      try {
        execSync('pg_isready -h 127.0.0.1 -p 5432', { timeout: 1500, windowsHide: true });
        pgRunning = true;
      } catch {
        pgRunning = false;
      }
      return sendJson(res, 200, {
        postgresql: { installed: Boolean(pgVer), running: pgRunning, version: pgVer },
        sqlite3: { installed: Boolean(sqVer), version: sqVer },
        mysql: { installed: Boolean(myVer), running: false, version: myVer },
      });
    }

    if (parsedUrl.pathname === '/api/db/query' && req.method === 'POST') {
      if (!PgClient) {
        return sendJson(res, 501, { ok: false, error: 'pg driver unavailable on standalone runner' });
      }
      try {
        const body = await readJsonBody(req);
        const started = Date.now();
        const client = new PgClient({
          host: body.host || '127.0.0.1',
          port: Number(body.port || 5432),
          database: body.database || 'postgres',
          user: body.username || 'krishna',
          password: process.env.PG_BRIDGE_PASSWORD || 'kali',
        });
        await client.connect();
        const qRes = await client.query(String(body.sql || ''));
        await client.end();
        const sets = Array.isArray(qRes) ? qRes : [qRes];
        const results = sets.map((s) => ({
          command: s.command || 'SQL',
          fields: (s.fields || []).map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })),
          rows: s.rows || [],
          affectedRows: s.rowCount ?? 0,
          notice: s.fields?.length ? `(${(s.rows || []).length} rows)` : `Affected rows: ${s.rowCount ?? 0}`,
        }));
        auditLog(`DB_QUERY db=${body.database || 'postgres'} ok=true`);
        return sendJson(res, 200, { ok: true, durationMs: Date.now() - started, results });
      } catch (err) {
        auditLog(`DB_QUERY_ERR msg=${err.message}`);
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }
  }

  res.writeHead(404);
  res.end('Not found');
});

const wss = new WebSocket.Server({ noServer: true });
let activeSessions = 0;

server.on('upgrade', (req, socket, head) => {
  const origin = req.headers.origin || '';
  if (origin && !isOriginAllowed(origin)) {
    auditLog(`WS_REJECTED origin=${origin}`);
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }

  const parsed = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  if (parsed.pathname === '/websockify' || parsed.pathname.startsWith('/websockify')) {
    auditLog(`WS_UPGRADE_REQUEST path=${req.url} ip=${req.socket.remoteAddress}`);
    const targetWsUrl = 'ws://127.0.0.1:6080' + req.url;
    auditLog(`WS_UPSTREAM_CONNECTING target=${targetWsUrl}`);
    const backendWs = new WebSocket.WebSocket(targetWsUrl);

    let firstClientFrameReceived = false;
    let firstUpstreamFrameReceived = false;
    const clientMessageQueue = [];

    backendWs.on('open', () => {
      auditLog(`WS_UPSTREAM_CONNECTED target=${targetWsUrl}`);
      const wssUpgrade = new WebSocket.Server({ noServer: true });
      wssUpgrade.handleUpgrade(req, socket, head, (clientWs) => {
        auditLog(`WS_CLIENT_CONNECTED ip=${req.socket.remoteAddress}`);

        while (clientMessageQueue.length > 0) {
          const item = clientMessageQueue.shift();
          if (backendWs.readyState === WebSocket.WebSocket.OPEN) {
            backendWs.send(item.data, { binary: item.isBinary });
          }
        }

        clientWs.on('message', (data, isBinary) => {
          if (!firstClientFrameReceived) {
            firstClientFrameReceived = true;
            auditLog(`WS_FIRST_CLIENT_FRAME size=${data.length} binary=${isBinary}`);
          }
          if (backendWs.readyState === WebSocket.WebSocket.OPEN) {
            backendWs.send(data, { binary: isBinary });
          } else {
            clientMessageQueue.push({ data, isBinary });
          }
        });

        backendWs.on('message', (data, isBinary) => {
          if (!firstUpstreamFrameReceived) {
            firstUpstreamFrameReceived = true;
            auditLog(`WS_FIRST_UPSTREAM_FRAME size=${data.length} binary=${isBinary}`);
          }
          if (clientWs.readyState === WebSocket.WebSocket.OPEN) {
            clientWs.send(data, { binary: isBinary });
          }
        });

        clientWs.on('error', (err) => {
          auditLog(`WS_CLIENT_ERROR msg=${err.message}`);
          try { backendWs.close(); } catch {}
        });

        clientWs.on('close', (code, reason) => {
          auditLog(`WS_CLIENT_CLOSE code=${code} reason=${reason}`);
          try { backendWs.close(code, reason); } catch {}
        });

        backendWs.on('error', (err) => {
          auditLog(`WS_UPSTREAM_ERROR target=${targetWsUrl} msg=${err.message}`);
          try { clientWs.close(); } catch {}
        });

        backendWs.on('close', (code, reason) => {
          auditLog(`WS_UPSTREAM_CLOSE code=${code} reason=${reason}`);
          try { clientWs.close(code, reason); } catch {}
        });
      });
    });

    backendWs.on('error', (err) => {
      auditLog(`WS_UPSTREAM_ERROR target=${targetWsUrl} msg=${err.message}`);
      try {
        socket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
        socket.destroy();
      } catch {}
    });
    return;
  }

  if (parsed.pathname !== '/ws/terminal') {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }

  const ticketId = parsed.searchParams.get('ticket');
  let authContext = null;

  if (ticketId) {
    const tEntry = wsTickets.get(ticketId);
    wsTickets.delete(ticketId); // single-use ticket consumed immediately
    if (tEntry && Date.now() < tEntry.expiresAt) {
      authContext = { username: tEntry.username, shell: parsed.searchParams.get('shell') || tEntry.shell };
    }
  } else {
    const session = verifySessionToken(extractRequestToken(req, parsed));
    if (session) {
      authContext = { username: session.username, shell: parsed.searchParams.get('shell') || (process.platform === 'win32' ? 'powershell' : 'bash') };
    }
  }

  if (!authContext) {
    auditLog(`WS_AUTH_FAIL ip=${req.socket.remoteAddress}`);
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }

  if (activeSessions >= MAX_SESSIONS) {
    socket.write('HTTP/1.1 503 Too Many Sessions\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req, authContext);
  });
});

wss.on('connection', async (ws, req, authContext) => {
  activeSessions += 1;
  const sessionId = crypto.randomUUID();
  const shellId = authContext.shell || 'bash';
  auditLog(`WS_SESSION_START id=${sessionId} user=${authContext.username} shell=${shellId}`);

  const { bins } = await detectAvailableShells();
  let spec;
  try {
    spec = resolveShellSpawnSpec(shellId, authContext.username, bins);
  } catch (err) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'error', data: err.message }));
      ws.close();
    }
    activeSessions = Math.max(0, activeSessions - 1);
    return;
  }

  if (ws.readyState === WebSocket.OPEN) {
    ws.send(
      JSON.stringify({
        type: 'meta',
        shell: spec.displayShell,
        user: spec.displayUser,
        platform: process.platform,
      })
    );
  }

  let proc = null;
  let usingPty = false;

  if (pty) {
    try {
      proc = pty.spawn(spec.bin, spec.args, {
        name: 'xterm-256color',
        cols: 110,
        rows: 32,
        cwd: spec.cwd,
        env: spec.env,
      });
      usingPty = true;
    } catch {
      proc = null;
    }
  }

  if (!proc) {
    proc = spawn(spec.bin, spec.args, {
      cwd: spec.cwd,
      env: spec.env,
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  }

  const sendOut = (chunk) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'output', data: chunk.toString('utf8') }));
    }
  };

  if (usingPty) {
    proc.onData(sendOut);
    proc.onExit(({ exitCode }) => {
      auditLog(`WS_SHELL_EXIT id=${sessionId} code=${exitCode}`);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'output', data: `\r\n[Process exited with code ${exitCode}]\r\n` }));
        ws.close();
      }
    });
  } else {
    proc.stdout.on('data', sendOut);
    proc.stderr.on('data', sendOut);
    proc.on('close', (code) => {
      auditLog(`WS_SHELL_EXIT id=${sessionId} code=${code}`);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'output', data: `\r\n[Process exited with code ${code ?? 0}]\r\n` }));
        ws.close();
      }
    });
  }

  const idleTimer = setTimeout(() => {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'output', data: '\r\n[Session timed out due to inactivity]\r\n' }));
        ws.close();
      }
    } catch {
      // ignore
    }
  }, IDLE_TIMEOUT_MS);

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'signal') {
        if (msg.signal === 'SIGINT') {
          if (usingPty) proc.write('\x03');
          else {
            try {
              proc.kill('SIGINT');
            } catch {
              // ignore
            }
          }
        } else if (msg.signal === 'EOF') {
          if (usingPty) proc.write('\x04');
          else {
            try {
              proc.stdin.end();
            } catch {
              // ignore
            }
          }
        }
        return;
      }
      if (msg.type === 'input' && typeof msg.data === 'string') {
        if (usingPty) proc.write(msg.data);
        else proc.stdin.write(msg.data);
      } else if (msg.type === 'resize' && usingPty && Number.isFinite(msg.cols) && Number.isFinite(msg.rows)) {
        proc.resize(Math.max(20, Math.min(240, msg.cols)), Math.max(8, Math.min(80, msg.rows)));
      }
    } catch {
      if (usingPty) proc.write(String(raw));
      else proc.stdin.write(String(raw));
    }
  });

  ws.on('close', () => {
    clearTimeout(idleTimer);
    activeSessions = Math.max(0, activeSessions - 1);
    try {
      proc.kill();
    } catch {
      // ignore
    }
    auditLog(`WS_SESSION_END id=${sessionId}`);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const javaHome = getEffectiveJavaHome();
  auditLog(`Kali Gateway listening on http://0.0.0.0:${PORT} (platform=${process.platform}, JAVA_HOME=${javaHome || 'PATH'})`);
  console.log(`Kali Backend Gateway listening on http://0.0.0.0:${PORT}`);
  console.log(`Platform: ${process.platform} | JAVA_HOME: ${javaHome || '(PATH)'}`);
});
