import React, { useState, useEffect, useCallback } from 'react';
import {
  checkDatabaseEngines,
  executeSql,
  introspectPostgres,
  loadConnections,
  saveConnections,
  loadActiveDbState,
  saveActiveDbState,
  getConnectionSessionPassword,
  setConnectionSessionPassword,
  exportDatabaseAsSqlDump,
  exportRowsToCsv,
  subscribeDbChanges,
} from '../core/dbRuntime';
import { triggerBlobDownload } from '../core/zipExport';
import { loadBackendUrl } from '../core/kaliBackendClient';
import './KaliDatabasePanel.css';

export const KaliDatabaseSidebar = ({ onOpenSqlFile, onOpenTableView, onOpenSchemaView, onSqlResult }) => {
  const [connections, setConnections] = useState(() => loadConnections());
  const [activeState, setActiveState] = useState(() => loadActiveDbState());
  const [engines, setEngines] = useState([]);
  const [schema, setSchema] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dbError, setDbError] = useState('');
  const [connModal, setConnModal] = useState(null); // null | { mode: 'new'|'edit', data }
  const [expanded, setExpanded] = useState({ schemas: true, tables: true, views: false, indexes: false, functions: false, sequences: false });

  const activeConn = connections.find((c) => c.id === activeState.connectionId) || connections[0];

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setDbError('');
    try {
      const eng = await checkDatabaseEngines(
        activeConn?.remoteBridgeUrl,
        getConnectionSessionPassword(activeConn?.id)
      );
      setEngines(eng);
      const data = await introspectPostgres(activeState.database, activeState.connectionId);
      setSchema(data);
    } catch (err) {
      setDbError(err?.message || String(err));
    } finally {
      setLoading(false);
    }
  }, [activeConn?.id, activeConn?.remoteBridgeUrl, activeState.connectionId, activeState.database]);

  useEffect(() => {
    refreshAll();
    const unsub = subscribeDbChanges(() => {
      setActiveState(loadActiveDbState());
      setConnections(loadConnections());
      refreshAll();
    });
    return unsub;
  }, [refreshAll]);

  const handleSaveConnection = (e) => {
    e.preventDefault();
    if (!connModal) return;
    const d = connModal.data;
    const id = connModal.mode === 'edit' ? d.id : `pg-${Date.now()}`;
    const entry = {
      id,
      name: d.name.trim() || `${d.host}:${d.port}/${d.database}`,
      engine: 'postgresql',
      mode: d.mode,
      host: d.host.trim() || 'localhost',
      port: Number(d.port) || 5432,
      database: d.database.trim() || 'postgres',
      username: d.username.trim() || 'postgres',
      remoteBridgeUrl: d.remoteBridgeUrl.trim(),
    };
    if (d.password) setConnectionSessionPassword(id, d.password);

    const nextList =
      connModal.mode === 'edit'
        ? connections.map((c) => (c.id === id ? entry : c))
        : [...connections, entry];
    saveConnections(nextList);
    setConnections(nextList);
    saveActiveDbState({ connectionId: id, database: entry.database, username: entry.username });
    setConnModal(null);
  };

  const handleDeleteConnection = (id) => {
    if (connections.length <= 1) return;
    const next = connections.filter((c) => c.id !== id);
    saveConnections(next);
    setConnections(next);
    if (activeState.connectionId === id) {
      saveActiveDbState({ connectionId: next[0].id, database: next[0].database, username: next[0].username });
    }
  };

  const handleExportSql = async () => {
    const sqlDump = await exportDatabaseAsSqlDump(activeState.database, activeState.connectionId);
    triggerBlobDownload(new Blob([sqlDump], { type: 'text/sql;charset=utf-8' }), `${activeState.database}_dump.sql`);
    onSqlResult?.({
      ok: true,
      engine: 'PostgreSQL Export',
      durationMs: 0,
      results: [{ command: 'PG_DUMP', fields: [], rows: [], notice: `Exported ${activeState.database}_dump.sql` }],
    });
  };

  return (
    <div className="kdb-sidebar">
      <div className="kcs-side-hdr">
        <span>DATABASE EXPLORER</span>
        <div className="kcs-side-hdr-btns">
          <button type="button" onClick={refreshAll} title="Refresh Schemas">↻</button>
          <button
            type="button"
            onClick={() =>
              setConnModal({
                mode: 'new',
                data: {
                  name: 'Remote Kali PostgreSQL',
                  mode: 'remote',
                  host: 'localhost',
                  port: 5432,
                  database: 'postgres',
                  username: 'krishna',
                  password: '',
                  remoteBridgeUrl: loadBackendUrl() || '',
                },
              })
            }
            title="New Connection"
          >
            +Conn
          </button>
        </div>
      </div>

      {/* Installed Engine Availability */}
      <div className="kdb-engines">
        {engines.map((e) => (
          <div key={e.id} className={`kdb-engine-row ${e.available ? 'on' : 'off'}`} title={e.mode}>
            <span className="kdb-dot" />
            <div>
              <strong>{e.name}</strong>
              <small>{e.mode}</small>
            </div>
          </div>
        ))}
      </div>

      {/* Connections */}
      <div className="kdb-block">
        <div className="kdb-subhdr">CONNECTIONS</div>
        {connections.map((c) => (
          <div key={c.id} className={`kdb-conn-row ${c.id === activeState.connectionId ? 'active' : ''}`}>
            <button
              type="button"
              className="kdb-conn-main"
              onClick={() =>
                saveActiveDbState({ connectionId: c.id, database: c.database || 'postgres', username: c.username || 'postgres' })
              }
            >
              <strong>{c.name}</strong>
              <small>{c.username}@{c.host}:{c.port}/{activeState.connectionId === c.id ? activeState.database : c.database}</small>
            </button>
            <div className="kdb-conn-btns">
              <button
                type="button"
                title="Edit connection"
                onClick={() => setConnModal({ mode: 'edit', data: { ...c, password: '' } })}
              >
                ✎
              </button>
              {connections.length > 1 && (
                <button type="button" title="Delete connection" onClick={() => handleDeleteConnection(c.id)}>
                  ×
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="kdb-actions-row">
        <button type="button" onClick={onOpenSqlFile}>+ SQL Tab</button>
        <button type="button" onClick={onOpenSchemaView}>Schema Map</button>
        <button type="button" onClick={handleExportSql}>Export .sql</button>
      </div>

      {dbError && <div className="kdb-err-box">{dbError}</div>}
      {loading && <div className="kdb-muted">Introspecting catalog...</div>}

      {/* Databases & Objects */}
      {schema && (
        <div className="kdb-tree">
          <div className="kdb-subhdr">DATABASES ({schema.databases.length})</div>
          <div className="kdb-db-pills">
            {schema.databases.map((db) => (
              <button
                key={db}
                type="button"
                className={activeState.database === db ? 'active' : ''}
                onClick={() => saveActiveDbState({ database: db })}
              >
                {db}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="kdb-tree-toggle"
            onClick={() => setExpanded((p) => ({ ...p, tables: !p.tables }))}
          >
            {expanded.tables ? '▾' : '▸'} Tables ({schema.tables.length})
          </button>
          {expanded.tables &&
            schema.tables.map((t) => (
              <button
                key={`${t.table_schema}.${t.table_name}`}
                type="button"
                className="kdb-tree-item"
                onClick={() => onOpenTableView(t.table_schema, t.table_name)}
              >
                <span>⊞ {t.table_schema}.{t.table_name}</span>
              </button>
            ))}

          <button
            type="button"
            className="kdb-tree-toggle"
            onClick={() => setExpanded((p) => ({ ...p, views: !p.views }))}
          >
            {expanded.views ? '▾' : '▸'} Views ({schema.views.length})
          </button>
          {expanded.views &&
            schema.views.map((v) => (
              <button
                key={`${v.table_schema}.${v.table_name}`}
                type="button"
                className="kdb-tree-item"
                onClick={() => onOpenTableView(v.table_schema, v.table_name)}
              >
                <span>◈ {v.table_schema}.{v.table_name}</span>
              </button>
            ))}

          <button
            type="button"
            className="kdb-tree-toggle"
            onClick={() => setExpanded((p) => ({ ...p, indexes: !p.indexes }))}
          >
            {expanded.indexes ? '▾' : '▸'} Indexes ({schema.indexes.length})
          </button>
          {expanded.indexes &&
            schema.indexes.map((ix) => (
              <div key={ix.indexname} className="kdb-tree-leaf" title={ix.indexdef}>
                ⚿ {ix.indexname} ({ix.tablename})
              </div>
            ))}

          <button
            type="button"
            className="kdb-tree-toggle"
            onClick={() => setExpanded((p) => ({ ...p, functions: !p.functions }))}
          >
            {expanded.functions ? '▾' : '▸'} Functions ({schema.functions.length})
          </button>
          {expanded.functions &&
            schema.functions.map((fn, idx) => (
              <div key={`${fn.function_name}-${idx}`} className="kdb-tree-leaf">
                ƒ {fn.function_name}() → {fn.return_type}
              </div>
            ))}

          <button
            type="button"
            className="kdb-tree-toggle"
            onClick={() => setExpanded((p) => ({ ...p, sequences: !p.sequences }))}
          >
            {expanded.sequences ? '▾' : '▸'} Sequences ({schema.sequences.length})
          </button>
          {expanded.sequences &&
            schema.sequences.map((s) => (
              <div key={s.sequence_name} className="kdb-tree-leaf">
                # {s.sequence_name}
              </div>
            ))}
        </div>
      )}

      {connModal && (
        <div className="xfce-modal-bg" onClick={() => setConnModal(null)}>
          <form className="xfce-modal kdb-conn-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveConnection}>
            <div className="xfce-modal-title">
              {connModal.mode === 'edit' ? 'Edit PostgreSQL Connection' : 'New PostgreSQL Connection'}
            </div>
            <label>
              Connection Name
              <input
                value={connModal.data.name}
                onChange={(e) => setConnModal((m) => ({ ...m, data: { ...m.data, name: e.target.value } }))}
              />
            </label>
            <label>
              Execution Mode
              <select
                value={connModal.data.mode}
                onChange={(e) => setConnModal((m) => ({ ...m, data: { ...m.data, mode: e.target.value } }))}
              >
                <option value="wasm">Local Browser PGlite (WASM IndexedDB)</option>
                <option value="remote">Remote Kali PostgreSQL Bridge (HTTP + Token)</option>
              </select>
            </label>
            <div className="kdb-form-row">
              <label>
                Host
                <input
                  value={connModal.data.host}
                  onChange={(e) => setConnModal((m) => ({ ...m, data: { ...m.data, host: e.target.value } }))}
                />
              </label>
              <label>
                Port
                <input
                  type="number"
                  value={connModal.data.port}
                  onChange={(e) => setConnModal((m) => ({ ...m, data: { ...m.data, port: e.target.value } }))}
                />
              </label>
            </div>
            <div className="kdb-form-row">
              <label>
                Database
                <input
                  value={connModal.data.database}
                  onChange={(e) => setConnModal((m) => ({ ...m, data: { ...m.data, database: e.target.value } }))}
                />
              </label>
              <label>
                Username
                <input
                  value={connModal.data.username}
                  onChange={(e) => setConnModal((m) => ({ ...m, data: { ...m.data, username: e.target.value } }))}
                />
              </label>
            </div>
            <label>
              {connModal.data.mode === 'remote' ? 'Bridge Auth Token / Password (Session Only)' : 'Session Password (Optional)'}
              <input
                type="password"
                placeholder="Stored in memory for this session only"
                value={connModal.data.password || ''}
                onChange={(e) => setConnModal((m) => ({ ...m, data: { ...m.data, password: e.target.value } }))}
              />
            </label>
            {connModal.data.mode === 'remote' && (
              <label>
                Kali Backend Bridge URL
                <input
                  placeholder="http://localhost:8080"
                  value={connModal.data.remoteBridgeUrl}
                  onChange={(e) => setConnModal((m) => ({ ...m, data: { ...m.data, remoteBridgeUrl: e.target.value } }))}
                />
              </label>
            )}
            <div className="xfce-modal-actions">
              <button type="button" onClick={() => setConnModal(null)}>Cancel</button>
              <button type="submit" className="primary">Save Connection</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export const KaliTableDataGrid = ({ tableRef, onClose }) => {
  const [rows, setRows] = useState([]);
  const [fields, setFields] = useState([]);
  const [page, setPage] = useState(0);
  const [sortCol, setSortCol] = useState('');
  const [sortAsc, setSortAsc] = useState(true);
  const [filterText, setFilterText] = useState('');
  const [error, setError] = useState('');
  const [newRowJson, setNewRowJson] = useState('{}');
  const [insertOpen, setInsertOpen] = useState(false);
  const pageSize = 25;

  const active = loadActiveDbState();

  const loadRows = useCallback(async () => {
    if (!tableRef) return;
    setError('');
    const orderSql = sortCol ? ` ORDER BY "${sortCol.replace(/"/g, '')}" ${sortAsc ? 'ASC' : 'DESC'}` : '';
    const sql = `SELECT ctid::text AS _ctid, * FROM "${tableRef.schema}"."${tableRef.table}"${orderSql} LIMIT ${pageSize} OFFSET ${page * pageSize};`;
    const res = await executeSql(sql, { database: active.database, connectionId: active.connectionId });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const r = res.results?.[0];
    setFields((r?.fields || []).filter((f) => f.name !== '_ctid'));
    setRows(r?.rows || []);
  }, [active.connectionId, active.database, page, sortAsc, sortCol, tableRef]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const handleDeleteRow = async (ctid) => {
    const res = await executeSql(
      `DELETE FROM "${tableRef.schema}"."${tableRef.table}" WHERE ctid = '${String(ctid).replace(/'/g, '')}'::tid;`,
      { database: active.database, connectionId: active.connectionId }
    );
    if (!res.ok) setError(res.error);
    else loadRows();
  };

  const handleUpdateCell = async (ctid, colName, currentVal) => {
    const nextVal = window.prompt(`Update "${colName}" value:`, currentVal === null ? '' : String(currentVal));
    if (nextVal === null) return;
    const escaped = `'${nextVal.replace(/'/g, "''")}'`;
    const res = await executeSql(
      `UPDATE "${tableRef.schema}"."${tableRef.table}" SET "${colName}" = ${escaped} WHERE ctid = '${String(ctid).replace(/'/g, '')}'::tid;`,
      { database: active.database, connectionId: active.connectionId }
    );
    if (!res.ok) setError(res.error);
    else loadRows();
  };

  const handleInsertRow = async (e) => {
    e.preventDefault();
    try {
      const obj = JSON.parse(newRowJson);
      const cols = Object.keys(obj);
      if (cols.length === 0) return;
      const vals = cols.map((c) => {
        const v = obj[c];
        if (v === null || v === undefined) return 'NULL';
        if (typeof v === 'number' || typeof v === 'boolean') return String(v);
        return `'${String(v).replace(/'/g, "''")}'`;
      });
      const sql = `INSERT INTO "${tableRef.schema}"."${tableRef.table}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')});`;
      const res = await executeSql(sql, { database: active.database, connectionId: active.connectionId });
      if (!res.ok) {
        setError(res.error);
      } else {
        setInsertOpen(false);
        loadRows();
      }
    } catch (err) {
      setError(`JSON Parse Error: ${err.message}`);
    }
  };

  const filteredRows = rows.filter((row) => {
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return Object.entries(row).some(([k, v]) => k !== '_ctid' && String(v ?? '').toLowerCase().includes(q));
  });

  return (
    <div className="kdb-grid-pane">
      <div className="kdb-grid-bar">
        <strong>{active.database} › {tableRef.schema}.{tableRef.table}</strong>
        <input
          type="text"
          placeholder="Filter current page..."
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
        />
        <button type="button" onClick={() => setInsertOpen((v) => !v)}>+ Insert Row</button>
        <button type="button" onClick={() => triggerBlobDownload(new Blob([exportRowsToCsv(fields, filteredRows)], { type: 'text/csv' }), `${tableRef.table}.csv`)}>
          Export CSV
        </button>
        <button type="button" onClick={loadRows}>↻ Refresh</button>
        <button type="button" onClick={onClose}>Close Grid</button>
      </div>

      {insertOpen && (
        <form className="kdb-insert-bar" onSubmit={handleInsertRow}>
          <input
            value={newRowJson}
            onChange={(e) => setNewRowJson(e.target.value)}
            placeholder='{"name": "Krishna", "email": "k@example.com", "age": 22}'
          />
          <button type="submit">Execute INSERT</button>
        </form>
      )}

      {error && <div className="kdb-err-box">{error}</div>}

      <div className="kdb-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Actions</th>
              {fields.map((f) => (
                <th
                  key={f.name}
                  onClick={() => {
                    if (sortCol === f.name) setSortAsc((a) => !a);
                    else {
                      setSortCol(f.name);
                      setSortAsc(true);
                    }
                  }}
                >
                  {f.name} {sortCol === f.name ? (sortAsc ? '▲' : '▼') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((row, rIdx) => (
              <tr key={row._ctid || rIdx}>
                <td>
                  <button type="button" className="kdb-del-row" onClick={() => handleDeleteRow(row._ctid)}>
                    Delete
                  </button>
                </td>
                {fields.map((f) => (
                  <td
                    key={f.name}
                    title="Double-click to edit value"
                    onDoubleClick={() => handleUpdateCell(row._ctid, f.name, row[f.name])}
                  >
                    {row[f.name] === null ? <span className="kdb-null">NULL</span> : String(row[f.name])}
                  </td>
                ))}
              </tr>
            ))}
            {filteredRows.length === 0 && (
              <tr>
                <td colSpan={fields.length + 1} className="kdb-empty-cell">No records found on this page.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="kdb-grid-pager">
        <button type="button" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>◀ Prev</button>
        <span>Page {page + 1} ({filteredRows.length} shown)</span>
        <button type="button" disabled={rows.length < pageSize} onClick={() => setPage((p) => p + 1)}>Next ▶</button>
      </div>
    </div>
  );
};

export const KaliSchemaVisualizer = ({ onClose }) => {
  const [schema, setSchema] = useState(null);
  const active = loadActiveDbState();

  useEffect(() => {
    introspectPostgres(active.database, active.connectionId).then(setSchema).catch(() => {});
  }, [active.connectionId, active.database]);

  return (
    <div className="kdb-schema-pane">
      <div className="kdb-grid-bar">
        <strong>Schema &amp; Relationships Visualizer ({active.database})</strong>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <div className="kdb-schema-canvas">
        {!schema ? (
          <div className="kdb-muted">Loading schema graph...</div>
        ) : (
          <>
            <div className="kdb-schema-cards">
              {schema.tables.map((t) => {
                const cols = schema.columns.filter((c) => c.table_schema === t.table_schema && c.table_name === t.table_name);
                return (
                  <div key={`${t.table_schema}.${t.table_name}`} className="kdb-schema-card">
                    <div className="kdb-sc-title">{t.table_schema}.{t.table_name}</div>
                    {cols.map((c) => (
                      <div key={c.column_name} className="kdb-sc-col">
                        <span>{c.column_name}</span>
                        <small>{c.data_type}</small>
                      </div>
                    ))}
                  </div>
                );
              })}
              {schema.tables.length === 0 && <div className="kdb-muted">No tables yet in {active.database}. Run CREATE TABLE first.</div>}
            </div>

            {schema.foreignKeys.length > 0 && (
              <div className="kdb-fk-list">
                <strong>Foreign Key Relationships:</strong>
                {schema.foreignKeys.map((fk, idx) => (
                  <div key={idx}>
                    {fk.source_table}.{fk.source_column} ──▶ {fk.target_table}.{fk.target_column}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
