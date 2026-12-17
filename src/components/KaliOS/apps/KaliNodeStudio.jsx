import React, { useState, useEffect, useCallback } from 'react';
import CodeEditorSurface from '../components/CodeEditorSurface';
import { HOME_DIR, flattenFiles, getNode, mkdir, writeFile } from '../core/virtualFs';
import { runNodeCode, stopNodeExecution, searchNpmRegistry, runNpmCommand } from '../core/nodeRuntime';
import './KaliDevStudio.css';

const NODE_DOCS = [
  { title: 'Supported Node APIs', body: 'console, process (sandboxed), Buffer, path, fs (synced to Kali VFS), os, events, crypto, assert, util, url' },
  { title: 'Sandbox Limitations', body: 'Executes in an isolated Web Worker. Native OS sockets (net/http server), child_process, and host env are unavailable.' },
  { title: 'npm Packages', body: 'Search registry.npmjs.org and add to package.json. Browser-compatible ESM packages can be imported via esm.sh.' },
];

const KaliNodeStudio = ({ fsTree, setFsTree, initialFilePath }) => {
  const defaultPath = initialFilePath || `${HOME_DIR}/Projects/NodeProject/index.js`;
  const [projectDir, setProjectDir] = useState(`${HOME_DIR}/Projects/NodeProject`);
  const [openTabs, setOpenTabs] = useState([defaultPath]);
  const [activePath, setActivePath] = useState(defaultPath);
  const [buffers, setBuffers] = useState({});
  const [dirtyMap, setDirtyMap] = useState({});
  const [sideTab, setSideTab] = useState('files'); // 'files' | 'npm' | 'projects' | 'docs'
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState([]);
  const [errorInfo, setErrorInfo] = useState({ line: null, msg: '' });
  const [npmQuery, setNpmQuery] = useState('');
  const [npmResults, setNpmResults] = useState([]);
  const [npmStatus, setNpmStatus] = useState('');
  const [newProjName, setNewProjName] = useState('');
  const [newFileName, setNewFileName] = useState('');
  const [showNewFile, setShowNewFile] = useState(false);

  const loadFileIntoTab = useCallback(
    (absPath) => {
      const node = getNode(fsTree, absPath);
      setOpenTabs((prev) => (prev.includes(absPath) ? prev : [...prev, absPath]));
      setActivePath(absPath);
      setBuffers((prev) => {
        if (prev[absPath] !== undefined) return prev;
        return { ...prev, [absPath]: node && node.type === 'file' ? node.content : '' };
      });
    },
    [fsTree]
  );

  useEffect(() => {
    if (initialFilePath) loadFileIntoTab(initialFilePath);
  }, [initialFilePath, loadFileIntoTab]);

  useEffect(() => {
    const node = getNode(fsTree, activePath);
    setBuffers((prev) => {
      if (prev[activePath] !== undefined) return prev;
      return { ...prev, [activePath]: node && node.type === 'file' ? node.content : '' };
    });
  }, [activePath, fsTree]);

  const currentCode = buffers[activePath] ?? '';

  const handleSave = () => {
    const res = writeFile(fsTree, activePath, currentCode, { ensureParents: true });
    if (res.ok) {
      setFsTree(res.fs);
      setDirtyMap((d) => ({ ...d, [activePath]: false }));
      setLogs((p) => [...p, { level: 'info', text: `[Saved] ${activePath}` }]);
    }
  };

  const handleRun = async () => {
    let workingFs = fsTree;
    const wr = writeFile(fsTree, activePath, currentCode, { ensureParents: true });
    if (wr.ok) {
      workingFs = wr.fs;
      setFsTree(wr.fs);
      setDirtyMap((d) => ({ ...d, [activePath]: false }));
    }

    setRunning(true);
    setErrorInfo({ line: null, msg: '' });
    setLogs([{ level: 'info', text: `$ node ${activePath} [Sandboxed Web Worker]` }]);

    const res = await runNodeCode({
      code: currentCode,
      filePath: activePath,
      cwd: projectDir,
      fsTree: workingFs,
    });

    if (res.nextFs) setFsTree(res.nextFs);
    setLogs((prev) => [
      ...prev,
      ...res.logs,
      { level: res.ok ? 'ok' : 'error', text: `--- Finished in ${res.durationMs}ms (${res.ok ? 'exit 0' : 'error'}) ---` },
    ]);
    if (!res.ok) {
      setErrorInfo({ line: res.errorLine, msg: res.error });
    }
    setRunning(false);
  };

  const handleCreateProject = (e) => {
    e.preventDefault();
    const clean = newProjName.trim().replace(/[^a-zA-Z0-9-_]/g, '-');
    if (!clean) return;
    const dir = `${HOME_DIR}/Projects/${clean}`;
    const mk = mkdir(fsTree, dir, true);
    let nextFs = mk.ok ? mk.fs : fsTree;
    const pkgRes = writeFile(
      nextFs,
      `${dir}/package.json`,
      JSON.stringify({ name: clean.toLowerCase(), version: '1.0.0', main: 'index.js', scripts: { start: 'node index.js' }, dependencies: {} }, null, 2) + '\n'
    );
    if (pkgRes.ok) nextFs = pkgRes.fs;
    const idxRes = writeFile(nextFs, `${dir}/index.js`, `console.log("Created project ${clean}!");\n`);
    if (idxRes.ok) nextFs = idxRes.fs;
    setFsTree(nextFs);
    setProjectDir(dir);
    setBuffers((b) => ({ ...b, [`${dir}/index.js`]: `console.log("Created project ${clean}!");\n` }));
    loadFileIntoTab(`${dir}/index.js`);
    setNewProjName('');
    setSideTab('files');
  };

  const handleCreateFile = (e) => {
    e.preventDefault();
    const clean = newFileName.trim();
    if (!clean) return;
    const target = `${projectDir}/${clean}`;
    const res = writeFile(fsTree, target, clean.endsWith('.json') ? '{}\n' : `// ${clean}\nconsole.log("${clean} loaded");\n`);
    if (res.ok) {
      setFsTree(res.fs);
      setBuffers((b) => ({ ...b, [target]: clean.endsWith('.json') ? '{}\n' : `// ${clean}\nconsole.log("${clean} loaded");\n` }));
      loadFileIntoTab(target);
    }
    setNewFileName('');
    setShowNewFile(false);
  };

  const files = flattenFiles(fsTree, projectDir, false);

  return (
    <div className="kds-app">
      <div className="kds-banner">
        <span className="kds-badge warn">Sandboxed Browser JS Runtime (Web Worker) — Not Full Native Node.js</span>
        <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>Project: {projectDir}</span>
      </div>

      <div className="kds-toolbar">
        <button type="button" className="kds-btn run" onClick={handleRun} disabled={running}>
          {running ? 'Running...' : '▶ Run Node.js'}
        </button>
        {running && (
          <button type="button" className="kds-btn danger" onClick={stopNodeExecution}>
            ■ Stop
          </button>
        )}
        <button type="button" className="kds-btn primary" onClick={handleSave}>
          Save {dirtyMap[activePath] ? '*' : ''}
        </button>
        <button type="button" className="kds-btn" onClick={() => setShowNewFile((v) => !v)}>+ New File</button>
        <button type="button" className="kds-btn" onClick={() => setLogs([])}>Clear Console</button>
      </div>

      {showNewFile && (
        <form onSubmit={handleCreateFile} className="kds-toolbar">
          <input
            className="kds-input"
            style={{ maxWidth: '220px' }}
            placeholder="app.js or utils.js"
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            autoFocus
          />
          <button type="submit" className="kds-btn primary">Create</button>
          <button type="button" className="kds-btn" onClick={() => setShowNewFile(false)}>Cancel</button>
        </form>
      )}

      <div className="kds-body">
        <aside className="kds-sidebar">
          <div className="kds-side-tabs">
            <button type="button" className={sideTab === 'files' ? 'active' : ''} onClick={() => setSideTab('files')}>Files</button>
            <button type="button" className={sideTab === 'npm' ? 'active' : ''} onClick={() => setSideTab('npm')}>npm</button>
            <button type="button" className={sideTab === 'projects' ? 'active' : ''} onClick={() => setSideTab('projects')}>New</button>
            <button type="button" className={sideTab === 'docs' ? 'active' : ''} onClick={() => setSideTab('docs')}>Docs</button>
          </div>

          <div className="kds-side-content">
            {sideTab === 'files' &&
              files.map((f) => (
                <button
                  key={f.absPath}
                  type="button"
                  className={`kds-file-btn ${activePath === f.absPath ? 'active' : ''}`}
                  onClick={() => loadFileIntoTab(f.absPath)}
                >
                  <span>{f.relPath.endsWith('.json') ? '📋' : '🟨'} {f.relPath}</span>
                </button>
              ))}

            {sideTab === 'npm' && (
              <>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setNpmStatus('Searching registry.npmjs.org...');
                    const res = await searchNpmRegistry(npmQuery);
                    setNpmResults(res.results);
                    setNpmStatus(res.ok ? `Found ${res.results.length} packages` : res.error);
                  }}
                  style={{ display: 'flex', gap: '4px' }}
                >
                  <input
                    className="kds-input"
                    placeholder="Search npm (e.g. lodash)"
                    value={npmQuery}
                    onChange={(e) => setNpmQuery(e.target.value)}
                  />
                  <button type="submit" className="kds-btn">Go</button>
                </form>
                {npmStatus && <small style={{ color: '#94a3b8' }}>{npmStatus}</small>}
                {npmResults.map((pkg) => (
                  <div key={pkg.name} className="kds-card">
                    <strong>{pkg.name}@{pkg.version}</strong>
                    <small style={{ color: '#94a3b8' }}>{pkg.description.slice(0, 80)}</small>
                    <button
                      type="button"
                      className="kds-btn primary"
                      onClick={async () => {
                        const res = await runNpmCommand(['install', pkg.name], { cwd: projectDir, fsTree });
                        if (res.nextFs) setFsTree(res.nextFs);
                        setLogs((p) => [...p, ...res.lines.map((l) => ({ level: res.ok ? 'ok' : 'error', text: l }))]);
                      }}
                    >
                      npm install
                    </button>
                  </div>
                ))}
              </>
            )}

            {sideTab === 'projects' && (
              <form onSubmit={handleCreateProject} className="kds-card">
                <strong>Create Node.js Project</strong>
                <input
                  className="kds-input"
                  placeholder="project-name"
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                />
                <button type="submit" className="kds-btn primary">Create Project</button>
              </form>
            )}

            {sideTab === 'docs' &&
              NODE_DOCS.map((d) => (
                <div key={d.title} className="kds-card">
                  <strong style={{ color: '#60a5fa' }}>{d.title}</strong>
                  <small style={{ color: '#94a3b8' }}>{d.body}</small>
                </div>
              ))}
          </div>
        </aside>

        <div className="kds-main">
          <div className="kds-tabs">
            {openTabs.map((p) => (
              <div
                key={p}
                className={`kds-tab ${p === activePath ? 'active' : ''}`}
                onClick={() => setActivePath(p)}
              >
                <span>{p.split('/').pop()}{dirtyMap[p] ? ' •' : ''}</span>
                {openTabs.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = openTabs.filter((x) => x !== p);
                      setOpenTabs(next);
                      if (activePath === p) setActivePath(next[0]);
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="kds-editor-pane">
            <CodeEditorSurface
              value={currentCode}
              language={activePath.endsWith('.json') ? 'json' : 'javascript'}
              errorLine={errorInfo.line}
              errorMessage={errorInfo.msg}
              onChange={(val) => {
                setBuffers((b) => ({ ...b, [activePath]: val }));
                setDirtyMap((d) => ({ ...d, [activePath]: true }));
              }}
              onSave={handleSave}
            />
          </div>

          <div className="kds-output-pane">
            <div className="kds-output-hdr">
              <span>NODE.JS SANDBOX CONSOLE</span>
              <span>{activePath}</span>
            </div>
            <div className="kds-output-log">
              {logs.length === 0 && (
                <div className="kds-line" style={{ color: '#64748b' }}>
                  Click &ldquo;▶ Run Node.js&rdquo; to execute JavaScript in an isolated Web Worker.
                </div>
              )}
              {logs.map((l, i) => (
                <div key={i} className={`kds-line ${l.level}`}>
                  {l.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default KaliNodeStudio;
