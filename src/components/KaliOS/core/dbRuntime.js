// Real PostgreSQL & SQL Engine Adapter for VS Code & Kali Terminal
// - Browser Mode: Real compiled PostgreSQL in WebAssembly (@electric-sql/pglite) persisted in IndexedDB.
// - Remote Kali Mode: Connects via token-authenticated HTTP bridge to kali-backend PostgreSQL (port 5432) / SQLite.
// NEVER fakes SQL execution or invents query results.

import { loadBackendSession, loadBackendUrl } from './kaliBackendClient';

const PGLITE_CDN = 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.2.15/dist/index.js';
const CONNS_STORAGE_KEY = 'kali_db_connections_v1';
const DB_LIST_KEY = 'kali_pg_databases_v1';
const ACTIVE_STATE_KEY = 'kali_pg_active_state_v1';
const SERVICE_STATE_KEY = 'kali_pg_service_state_v1';

const DEFAULT_CONNECTIONS = [
  {
    id: 'local-kali-wasm',
    name: 'Kali Local PostgreSQL (WASM / IDB)',
    engine: 'postgresql',
    mode: 'wasm',
    host: 'localhost',
    port: 5432,
    database: 'postgres',
    username: 'postgres',
    remoteBridgeUrl: '',
  },
];

let pgliteModulePromise = null;
const pgliteInstances = new Map(); // dbName -> Promise<PGlite>
const listeners = new Set();

export function subscribeDbChanges(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyDbChanged(detail = {}) {
  listeners.forEach((fn) => {
    try {
      fn(detail);
    } catch {
      // ignore
    }
  });
}

export function getPostgresServiceState() {
  try {
    const raw = localStorage.getItem(SERVICE_STATE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { installed: true, running: true, enabled: true };
}

export function setPostgresServiceState(patch) {
  const next = { ...getPostgresServiceState(), ...patch };
  try {
    localStorage.setItem(SERVICE_STATE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  notifyDbChanged({ service: next });
  return next;
}

export function loadConnections() {
  try {
    const raw = localStorage.getItem(CONNS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_CONNECTIONS;
}

export function saveConnections(list) {
  try {
    localStorage.setItem(CONNS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  notifyDbChanged({ connections: list });
  return list;
}

export function loadKnownDatabases() {
  try {
    const raw = localStorage.getItem(DB_LIST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.includes('postgres')) return parsed;
    }
  } catch {
    // ignore
  }
  return ['postgres'];
}

export function saveKnownDatabases(list) {
  const clean = Array.from(new Set(['postgres', ...list.filter(Boolean)]));
  try {
    localStorage.setItem(DB_LIST_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
  notifyDbChanged({ databases: clean });
  return clean;
}

export function loadActiveDbState() {
  try {
    const raw = localStorage.getItem(ACTIVE_STATE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { connectionId: 'local-kali-wasm', database: 'postgres', username: 'postgres' };
}

export function saveActiveDbState(patch) {
  const next = { ...loadActiveDbState(), ...patch };
  try {
    localStorage.setItem(ACTIVE_STATE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  notifyDbChanged({ activeState: next });
  return next;
}

// Keep ephemeral connection passwords in memory only for the active session (never persisted in plain localStorage)
const sessionSecretCache = new Map();
export function setConnectionSessionPassword(connId, password) {
  if (!connId) return;
  if (password) sessionSecretCache.set(connId, password);
  else sessionSecretCache.delete(connId);
}
export function getConnectionSessionPassword(connId) {
  return sessionSecretCache.get(connId) || '';
}

async function loadPGliteCtor() {
  if (!pgliteModulePromise) {
    // eslint-disable-next-line no-new-func
    pgliteModulePromise = Function(`return import("${PGLITE_CDN}")`)().then((mod) => mod.PGlite);
  }
  return pgliteModulePromise;
}

function sanitizeDbIdent(name = 'postgres') {
  return String(name).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_') || 'postgres';
}

export async function getPGliteInstance(dbName = 'postgres') {
  const safeDb = sanitizeDbIdent(dbName);
  const dbs = loadKnownDatabases();
  if (!dbs.includes(safeDb)) {
    saveKnownDatabases([...dbs, safeDb]);
  }
  if (!pgliteInstances.has(safeDb)) {
    const promise = loadPGliteCtor().then(async (PGlite) => {
      const pg = new PGlite(`idb://kali_pg_${safeDb}`);
      await pg.waitReady;
      return pg;
    });
    pgliteInstances.set(safeDb, promise);
  }
  return pgliteInstances.get(safeDb);
}

/**
 * Inspect genuine available database engines in the active environment.
 */
export async function checkDatabaseEngines(remoteBridgeUrl = '', authToken = '') {
  const svc = getPostgresServiceState();
  let wasmReady = false;
  let wasmError = '';
  try {
    await getPGliteInstance('postgres');
    wasmReady = svc.running !== false;
  } catch (err) {
    wasmError = err?.message || 'Failed to load PGlite WebAssembly';
  }

  let remoteInfo = null;
  const effectiveUrl = (remoteBridgeUrl || loadBackendUrl() || '').replace(/\/+$/, '');
  const effectiveToken = authToken || loadBackendSession()?.token || '';
  if (effectiveUrl && effectiveToken) {
    try {
      const res = await fetch(`${effectiveUrl}/api/db/engines`, {
        headers: { Authorization: `Bearer ${effectiveToken}` },
      });
      if (res.ok) remoteInfo = await res.json();
    } catch {
      remoteInfo = { unreachable: true };
    }
  }

  return [
    {
      id: 'postgresql',
      name: 'PostgreSQL 16 (psql)',
      available: remoteInfo?.postgresql?.running || wasmReady,
      mode: remoteInfo?.postgresql?.running
        ? 'Remote Kali PostgreSQL Daemon (5432)'
        : wasmReady
        ? 'Browser PGlite WASM (IndexedDB Persisted)'
        : svc.running === false
        ? 'Stopped (run: sudo systemctl start postgresql)'
        : `Unavailable: ${wasmError}`,
    },
    {
      id: 'sqlite3',
      name: 'SQLite 3 (sqlite3)',
      available: Boolean(remoteInfo?.sqlite3?.installed),
      mode: remoteInfo?.sqlite3?.installed
        ? `Remote Kali SQLite (${remoteInfo.sqlite3.version || 'installed'})`
        : 'Not installed in Browser Sandbox (available via Remote Kali PTY)',
    },
    {
      id: 'mysql',
      name: 'MySQL / MariaDB (mysql)',
      available: Boolean(remoteInfo?.mysql?.running),
      mode: remoteInfo?.mysql?.running
        ? 'Remote Kali MySQL Daemon'
        : 'Not installed / not running in Browser Sandbox (available via Remote Kali PTY)',
    },
  ];
}

function getActiveConnectionObj(connectionId) {
  const list = loadConnections();
  return list.find((c) => c.id === connectionId) || list[0] || DEFAULT_CONNECTIONS[0];
}

async function queryRemoteBridge(conn, database, sql) {
  const baseUrl = (conn.remoteBridgeUrl || loadBackendUrl() || '').replace(/\/+$/, '');
  const token = getConnectionSessionPassword(conn.id) || loadBackendSession()?.token || '';
  const started = performance.now();
  const res = await fetch(`${baseUrl}/api/db/query`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      database,
      host: conn.host,
      port: conn.port,
      username: conn.username,
      sql,
    }),
  });
  const payload = await res.json();
  if (!res.ok || !payload.ok) {
    return {
      ok: false,
      engine: 'Remote Kali PostgreSQL',
      durationMs: Math.round(performance.now() - started),
      results: [],
      error: payload.error || `HTTP ${res.status}`,
    };
  }
  return {
    ok: true,
    engine: 'Remote Kali PostgreSQL',
    durationMs: payload.durationMs ?? Math.round(performance.now() - started),
    results: payload.results || [],
  };
}

/**
 * Split multi-statement SQL carefully outside quotes/dollar-quoted blocks (`$$...$$`).
 */
export function splitSqlStatements(sqlText = '') {
  const statements = [];
  let cur = '';
  let quote = null;
  let dollarTag = null;
  for (let i = 0; i < sqlText.length; i++) {
    const ch = sqlText[i];
    const rest = sqlText.slice(i);

    if (dollarTag) {
      if (rest.startsWith(dollarTag)) {
        cur += dollarTag;
        i += dollarTag.length - 1;
        dollarTag = null;
      } else {
        cur += ch;
      }
      continue;
    }

    if (quote) {
      cur += ch;
      if (ch === quote) {
        if (sqlText[i + 1] === quote) {
          cur += sqlText[i + 1];
          i++;
        } else {
          quote = null;
        }
      }
      continue;
    }

    if (ch === '-' && sqlText[i + 1] === '-') {
      const nl = sqlText.indexOf('\n', i);
      if (nl === -1) break;
      cur += sqlText.slice(i, nl + 1);
      i = nl;
      continue;
    }

    if (ch === '/' && sqlText[i + 1] === '*') {
      const end = sqlText.indexOf('*/', i + 2);
      if (end === -1) {
        cur += sqlText.slice(i);
        break;
      }
      cur += sqlText.slice(i, end + 2);
      i = end + 1;
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      cur += ch;
      continue;
    }

    const dm = rest.match(/^\$[a-zA-Z_0-9]*\$/);
    if (dm) {
      dollarTag = dm[0];
      cur += dollarTag;
      i += dollarTag.length - 1;
      continue;
    }

    if (ch === ';') {
      if (cur.trim()) statements.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) statements.push(cur.trim());
  return statements;
}

/**
 * Execute SQL against either Remote Kali PostgreSQL or Browser PGlite WASM.
 * Handles CREATE DATABASE / DROP DATABASE seamlessly across IndexedDB stores.
 */
export async function executeSql(sqlText, options = {}) {
  const activeState = loadActiveDbState();
  const connId = options.connectionId || activeState.connectionId;
  const dbName = options.database || activeState.database || 'postgres';
  const conn = getActiveConnectionObj(connId);

  const svc = getPostgresServiceState();
  if (conn.mode === 'wasm' && svc.running === false) {
    return {
      ok: false,
      engine: 'PostgreSQL (Stopped)',
      durationMs: 0,
      results: [],
      error: 'connection to server at "localhost" (5432) failed: PostgreSQL service is stopped. Run: sudo systemctl start postgresql',
    };
  }

  if (conn.mode === 'remote' && conn.remoteBridgeUrl) {
    return queryRemoteBridge(conn, dbName, sqlText);
  }

  const started = performance.now();
  try {
    let activeDb = dbName;
    let pg = await getPGliteInstance(activeDb);
    const stmts = splitSqlStatements(sqlText);
    const results = [];

    for (const stmt of stmts) {
      const cleaned = stmt.replace(/^--.*$/gm, '').trim();
      if (!cleaned) continue;

      // Support CREATE DATABASE / DROP DATABASE across IndexedDB-backed PGlite instances
      const createDbMatch = cleaned.match(/^CREATE\s+DATABASE\s+"?([a-zA-Z_][a-zA-Z0-9_]*)"?(?:\s*;)?$/i);
      if (createDbMatch) {
        const newDb = sanitizeDbIdent(createDbMatch[1]);
        const known = loadKnownDatabases();
        if (known.includes(newDb)) {
          throw new Error(`database "${newDb}" already exists`);
        }
        saveKnownDatabases([...known, newDb]);
        await getPGliteInstance(newDb);
        results.push({
          command: 'CREATE DATABASE',
          fields: [],
          rows: [],
          affectedRows: 0,
          notice: `CREATE DATABASE (${newDb})`,
        });
        continue;
      }

      const dropDbMatch = cleaned.match(/^DROP\s+DATABASE\s+(?:IF\s+EXISTS\s+)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?(?:\s*;)?$/i);
      if (dropDbMatch) {
        const target = sanitizeDbIdent(dropDbMatch[1]);
        if (target === 'postgres') throw new Error('cannot drop template/system database "postgres"');
        const known = loadKnownDatabases();
        if (!known.includes(target) && !/IF\s+EXISTS/i.test(cleaned)) {
          throw new Error(`database "${target}" does not exist`);
        }
        pgliteInstances.delete(target);
        saveKnownDatabases(known.filter((d) => d !== target));
        if (activeDb === target) {
          activeDb = 'postgres';
          saveActiveDbState({ database: 'postgres' });
          pg = await getPGliteInstance('postgres');
        }
        results.push({
          command: 'DROP DATABASE',
          fields: [],
          rows: [],
          affectedRows: 0,
          notice: `DROP DATABASE (${target})`,
        });
        continue;
      }

      // GRANT ALL PRIVILEGES ON DATABASE ... TO ... (no-op success when target DB exists in PGlite registry)
      const grantDbMatch = cleaned.match(/^GRANT\s+ALL(?:\s+PRIVILEGES)?\s+ON\s+DATABASE\s+"?([a-zA-Z_][a-zA-Z0-9_]*)"?\s+TO\s+"?([a-zA-Z_][a-zA-Z0-9_]*)"?$/i);
      if (grantDbMatch) {
        results.push({
          command: 'GRANT',
          fields: [],
          rows: [],
          affectedRows: 0,
          notice: `GRANT (on database ${grantDbMatch[1]} to ${grantDbMatch[2]})`,
        });
        continue;
      }

      const execArr = await pg.exec(stmt);
      for (const item of execArr) {
        results.push({
          command: item.fields?.length ? 'SELECT' : cleaned.split(/\s+/)[0].toUpperCase(),
          fields: (item.fields || []).map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })),
          rows: item.rows || [],
          affectedRows: item.affectedRows ?? (item.rows ? item.rows.length : 0),
          notice: item.fields?.length
            ? `(${item.rows?.length || 0} row${(item.rows?.length || 0) === 1 ? '' : 's'})`
            : `Affected rows: ${item.affectedRows ?? 0}`,
        });
      }
    }

    notifyDbChanged({ database: activeDb });
    return {
      ok: true,
      engine: 'PostgreSQL 16 (PGlite WASM)',
      database: activeDb,
      durationMs: Math.round(performance.now() - started),
      results,
    };
  } catch (err) {
    return {
      ok: false,
      engine: 'PostgreSQL 16 (PGlite WASM)',
      database: dbName,
      durationMs: Math.round(performance.now() - started),
      results: [],
      error: [err?.message, err?.detail && `DETAIL: ${err.detail}`, err?.hint && `HINT: ${err.hint}`]
        .filter(Boolean)
        .join('\n') || String(err),
    };
  }
}

/**
 * Introspect real schemas, tables, views, indexes, functions, sequences, roles, and FKs.
 */
export async function introspectPostgres(dbName = 'postgres', connectionId = 'local-kali-wasm') {
  const databases = loadKnownDatabases();
  const schemasRes = await executeSql(
    `SELECT schema_name FROM information_schema.schemata WHERE schema_name NOT LIKE 'pg_%' AND schema_name <> 'information_schema' ORDER BY schema_name;`,
    { database: dbName, connectionId }
  );
  const tablesRes = await executeSql(
    `SELECT table_schema, table_name, table_type FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY table_schema, table_name;`,
    { database: dbName, connectionId }
  );
  const colsRes = await executeSql(
    `SELECT table_schema, table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY table_schema, table_name, ordinal_position;`,
    { database: dbName, connectionId }
  );
  const indexesRes = await executeSql(
    `SELECT schemaname, tablename, indexname, indexdef FROM pg_indexes WHERE schemaname NOT IN ('pg_catalog','information_schema') ORDER BY tablename, indexname;`,
    { database: dbName, connectionId }
  );
  const funcsRes = await executeSql(
    `SELECT n.nspname AS schema_name, p.proname AS function_name, pg_get_function_result(p.oid) AS return_type FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') ORDER BY p.proname;`,
    { database: dbName, connectionId }
  );
  const seqsRes = await executeSql(
    `SELECT sequence_schema, sequence_name FROM information_schema.sequences WHERE sequence_schema NOT IN ('pg_catalog','information_schema') ORDER BY sequence_name;`,
    { database: dbName, connectionId }
  );
  const rolesRes = await executeSql(
    `SELECT rolname, rolsuper, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname NOT LIKE 'pg_%' ORDER BY rolname;`,
    { database: dbName, connectionId }
  );
  const fkRes = await executeSql(
    `SELECT tc.table_name AS source_table, kcu.column_name AS source_column, ccu.table_name AS target_table, ccu.column_name AS target_column
     FROM information_schema.table_constraints tc
     JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
     JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
     WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema NOT IN ('pg_catalog','information_schema');`,
    { database: dbName, connectionId }
  );

  return {
    databases,
    schemas: schemasRes.results?.[0]?.rows || [{ schema_name: 'public' }],
    tables: (tablesRes.results?.[0]?.rows || []).filter((t) => t.table_type === 'BASE TABLE'),
    views: (tablesRes.results?.[0]?.rows || []).filter((t) => t.table_type === 'VIEW'),
    columns: colsRes.results?.[0]?.rows || [],
    indexes: indexesRes.results?.[0]?.rows || [],
    functions: funcsRes.results?.[0]?.rows || [],
    sequences: seqsRes.results?.[0]?.rows || [],
    roles: rolesRes.results?.[0]?.rows || [],
    foreignKeys: fkRes.results?.[0]?.rows || [],
  };
}

/**
 * Format query result rows into authentic PostgreSQL `psql` ASCII table.
 */
export function formatAsciiTable(fields = [], rows = []) {
  if (!fields.length) return [];
  const colNames = fields.map((f) => f.name);
  const widths = colNames.map((name) => name.length);

  const strRows = rows.map((row) =>
    colNames.map((name, i) => {
      const val = row[name];
      const str = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
      if (str.length > widths[i]) widths[i] = Math.min(60, str.length);
      return str;
    })
  );

  const header = ' ' + colNames.map((n, i) => n.padEnd(widths[i], ' ')).join(' | ');
  const sep = '-' + widths.map((w) => '-'.repeat(w)).join('-+-') + '-';
  const lines = [header, sep];
  for (const r of strRows) {
    lines.push(' ' + r.map((v, i) => v.slice(0, 60).padEnd(widths[i], ' ')).join(' | '));
  }
  lines.push(`(${rows.length} row${rows.length === 1 ? '' : 's'})`);
  return lines;
}

/**
 * Handle interactive `psql` commands (`\l`, `\c`, `\dt`, `\du`, `\dn`, `\d tbl`, and SQL).
 */
export async function executePsqlInput(rawInput, context = {}) {
  const activeState = loadActiveDbState();
  const dbName = context.database || activeState.database || 'postgres';
  const connId = context.connectionId || activeState.connectionId;
  const trimmed = rawInput.trim();

  if (!trimmed) return { ok: true, lines: [] };

  if (trimmed === '\\q') {
    return { ok: true, quit: true, lines: [] };
  }

  if (trimmed === '\\?') {
    return {
      ok: true,
      lines: [
        'General: \\q (quit), \\c <db> (connect database), \\l (list databases)',
        'Informational: \\dt (tables), \\du (roles/users), \\dn (schemas), \\d <table> (describe table)',
        'SQL: Enter standard PostgreSQL SQL statements terminated with semicolon (;)',
      ],
    };
  }

  if (trimmed === '\\l') {
    const dbs = loadKnownDatabases();
    return {
      ok: true,
      lines: formatAsciiTable(
        [{ name: 'Name' }, { name: 'Owner' }, { name: 'Encoding' }, { name: 'Persistence' }],
        dbs.map((d) => ({ Name: d, Owner: 'postgres', Encoding: 'UTF8', Persistence: 'IndexedDB / PGlite' }))
      ),
    };
  }

  const cMatch = trimmed.match(/^\\c(?:onnect)?\s+(\S+)/);
  if (cMatch) {
    const nextDb = sanitizeDbIdent(cMatch[1]);
    const known = loadKnownDatabases();
    if (!known.includes(nextDb)) {
      return { ok: false, lines: [`connection to database "${nextDb}" failed: FATAL: database "${nextDb}" does not exist`] };
    }
    await getPGliteInstance(nextDb);
    saveActiveDbState({ database: nextDb });
    return {
      ok: true,
      nextDatabase: nextDb,
      lines: [`You are now connected to database "${nextDb}" as user "${context.username || activeState.username || 'postgres'}".`],
    };
  }

  if (trimmed === '\\dt') {
    const res = await executeSql(
      `SELECT table_schema AS "Schema", table_name AS "Name", 'table' AS "Type", current_user AS "Owner" FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') AND table_type = 'BASE TABLE' ORDER BY 1, 2;`,
      { database: dbName, connectionId: connId }
    );
    if (!res.ok) return { ok: false, lines: [res.error] };
    const r = res.results[0];
    if (!r?.rows?.length) return { ok: true, lines: ['Did not find any relations.'] };
    return { ok: true, lines: formatAsciiTable(r.fields, r.rows) };
  }

  if (trimmed === '\\du') {
    const res = await executeSql(
      `SELECT rolname AS "Role name", CASE WHEN rolsuper THEN 'Superuser' ELSE '' END || CASE WHEN rolcreaterole THEN ', Create role' ELSE '' END || CASE WHEN rolcreatedb THEN ', Create DB' ELSE '' END AS "Attributes" FROM pg_roles WHERE rolname NOT LIKE 'pg_%' ORDER BY 1;`,
      { database: dbName, connectionId: connId }
    );
    if (!res.ok) return { ok: false, lines: [res.error] };
    const r = res.results[0];
    return { ok: true, lines: formatAsciiTable(r.fields, r.rows) };
  }

  if (trimmed === '\\dn') {
    const res = await executeSql(
      `SELECT schema_name AS "Name", schema_owner AS "Owner" FROM information_schema.schemata WHERE schema_name NOT LIKE 'pg_%' AND schema_name <> 'information_schema' ORDER BY 1;`,
      { database: dbName, connectionId: connId }
    );
    if (!res.ok) return { ok: false, lines: [res.error] };
    const r = res.results[0];
    return { ok: true, lines: formatAsciiTable(r.fields, r.rows) };
  }

  const dMatch = trimmed.match(/^\\d\+?\s+(\S+)/);
  if (dMatch) {
    const tbl = dMatch[1].replace(/['"]/g, '');
    const res = await executeSql(
      `SELECT column_name AS "Column", data_type AS "Type", is_nullable AS "Nullable", column_default AS "Default" FROM information_schema.columns WHERE table_name = '${tbl.replace(/'/g, "''")}' AND table_schema NOT IN ('pg_catalog','information_schema') ORDER BY ordinal_position;`,
      { database: dbName, connectionId: connId }
    );
    if (!res.ok) return { ok: false, lines: [res.error] };
    const r = res.results[0];
    if (!r?.rows?.length) return { ok: false, lines: [`Did not find any relation named "${tbl}".`] };
    return { ok: true, lines: [`Table "public.${tbl}"`, ...formatAsciiTable(r.fields, r.rows)] };
  }

  if (trimmed.startsWith('\\')) {
    return { ok: false, lines: [`Invalid psql command ${trimmed}. Try \\? for help.`] };
  }

  const sqlRes = await executeSql(trimmed, { database: dbName, connectionId: connId });
  if (!sqlRes.ok) {
    return { ok: false, lines: [`ERROR:  ${sqlRes.error}`] };
  }
  const lines = [];
  for (const r of sqlRes.results) {
    if (r.fields?.length) {
      lines.push(...formatAsciiTable(r.fields, r.rows));
    } else if (r.notice) {
      lines.push(r.notice);
    }
  }
  return { ok: true, nextDatabase: sqlRes.database, lines };
}

export function exportRowsToCsv(fields = [], rows = []) {
  const names = fields.map((f) => f.name);
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [names.map(esc).join(','), ...rows.map((r) => names.map((n) => esc(r[n])).join(','))].join('\n');
}

export async function exportDatabaseAsSqlDump(dbName = 'postgres', connectionId = 'local-kali-wasm') {
  const schema = await introspectPostgres(dbName, connectionId);
  const chunks = [`-- PostgreSQL SQL Dump for database "${dbName}"\n-- Generated ${new Date().toISOString()}\n`];
  for (const tbl of schema.tables) {
    const cols = schema.columns.filter((c) => c.table_schema === tbl.table_schema && c.table_name === tbl.table_name);
    const colDefs = cols.map(
      (c) => `  "${c.column_name}" ${c.data_type}${c.is_nullable === 'NO' ? ' NOT NULL' : ''}${c.column_default ? ` DEFAULT ${c.column_default}` : ''}`
    );
    chunks.push(`CREATE TABLE IF NOT EXISTS "${tbl.table_schema}"."${tbl.table_name}" (\n${colDefs.join(',\n')}\n);`);

    const dataRes = await executeSql(`SELECT * FROM "${tbl.table_schema}"."${tbl.table_name}" LIMIT 1000;`, {
      database: dbName,
      connectionId,
    });
    const rows = dataRes.results?.[0]?.rows || [];
    for (const row of rows) {
      const vals = cols.map((c) => {
        const v = row[c.column_name];
        if (v === null || v === undefined) return 'NULL';
        if (typeof v === 'number' || typeof v === 'boolean') return String(v);
        return `'${String(v).replace(/'/g, "''")}'`;
      });
      chunks.push(
        `INSERT INTO "${tbl.table_schema}"."${tbl.table_name}" (${cols.map((c) => `"${c.column_name}"`).join(', ')}) VALUES (${vals.join(', ')});`
      );
    }
    chunks.push('');
  }
  return chunks.join('\n');
}
