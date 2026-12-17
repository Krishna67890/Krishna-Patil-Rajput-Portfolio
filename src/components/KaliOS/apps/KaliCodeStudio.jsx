import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import CodeEditorSurface from '../components/CodeEditorSurface';
import KaliTerminal from './KaliTerminal';
import KaliJavaRunnerSettings from '../components/KaliJavaRunnerSettings';
import { KaliDatabaseSidebar, KaliTableDataGrid, KaliSchemaVisualizer } from '../components/KaliDatabasePanel';
import { executeSql, exportRowsToCsv, loadActiveDbState } from '../core/dbRuntime';
import {
  HOME_DIR,
  flattenFiles,
  getNode,
  mkdir,
  moveNode,
  removeNode,
  writeFile,
} from '../core/virtualFs';
import {
  SUPPORTED_LANGUAGES,
  LANGUAGE_TEMPLATES,
  CODE_SNIPPETS,
  detectLanguageFromPath,
  getLanguageMeta,
} from '../core/monacoLoader';
import { runPythonCode } from '../core/pythonRuntime';
import { runNodeCode } from '../core/nodeRuntime';
import { executeWithSandboxRunner } from '../core/javaRuntime';
import { isGitRepo, gitInit, gitStatus, gitAdd, gitCommit } from '../core/gitAdapter';
import { buildZipBlob, triggerBlobDownload } from '../core/zipExport';
import { KaliFolderIcon, KaliEditorIcon, KaliGitIcon, KaliCodeStudioIcon } from '../components/KaliLogo';
import './KaliCodeStudio.css';

const EXTENSIONS_LIST = [
  { id: 'ms-python', name: 'Python (Pyodide WASM)', publisher: 'ms-python', desc: 'Execute .py files via isolated browser WebAssembly Python 3', version: '2026.1.0', enabled: true },
  { id: 'redhat-java', name: 'Language Support for Java', publisher: 'redhat', desc: 'Multi-class Java editing + external sandbox javac/java integration', version: '1.35.0', enabled: true },
  { id: 'node-sandbox', name: 'JavaScript / Node.js Runner', publisher: 'kali-dev', desc: 'Isolated Web Worker JS runtime + Live HTML/CSS/JS preview', version: '1.4.0', enabled: true },
  { id: 'eamodio-gitlens', name: 'Git Source Control', publisher: 'isomorphic-git', desc: 'Real .git status, staging, commits, and branches in VFS', version: '1.27.2', enabled: true },
  { id: 'cweijan-postgresql', name: 'PostgreSQL & SQL Workbench', publisher: 'kali-db', desc: 'Database Explorer, SQL IntelliSense, Table Grid, Schema Map & PGlite/Remote PG', version: '2.0.0', enabled: true },
  { id: 'polyglot-24', name: '24-Language Syntax Pack', publisher: 'vscode-langs', desc: 'HTML, CSS, JS, TS, Python, Java, C/C++/C#, PHP, Ruby, Go, Rust, Kotlin, Swift, SQL, Bash, JSON, XML, MD, YAML, Dart, JSX, TSX', version: '1.0.0', enabled: true },
];

const THEMES = [
  { id: 'kali-vscode-dark', label: 'Dark Modern (Default)' },
  { id: 'vs-dark', label: 'Dark+ (Visual Studio)' },
  { id: 'vs', label: 'Light+ (Visual Studio)' },
  { id: 'kali-matrix', label: 'Kali Matrix Dark' },
];

const KaliCodeStudio = ({ fsTree, setFsTree, openApp, initialFilePath }) => {
  const defaultFile = initialFilePath || `${HOME_DIR}/Projects/PythonProject/main.py`;
  const [workspaceRoot, setWorkspaceRoot] = useState(`${HOME_DIR}/Projects`);
  const [expandedDirs, setExpandedDirs] = useState({
    [`${HOME_DIR}/Projects`]: true,
    [`${HOME_DIR}/Projects/JavaProject`]: true,
    [`${HOME_DIR}/Projects/PythonProject`]: true,
    [`${HOME_DIR}/Projects/WebProject`]: true,
    [`${HOME_DIR}/Projects/NodeProject`]: true,
  });

  const [openTabs, setOpenTabs] = useState([defaultFile]);
  const [activePath, setActivePath] = useState(defaultFile);
  const [buffers, setBuffers] = useState({});
  const [dirtyMap, setDirtyMap] = useState({});
  const [languageOverrides, setLanguageOverrides] = useState({});

  const [openTopMenu, setOpenTopMenu] = useState(null);
  const [activity, setActivity] = useState('explorer'); // 'explorer' | 'search' | 'git' | 'debug' | 'extensions' | 'settings'
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [bottomOpen, setBottomOpen] = useState(true);
  const [bottomTab, setBottomTab] = useState('output'); // 'problems' | 'output' | 'debug' | 'terminal'

  const [theme, setTheme] = useState('kali-vscode-dark');
  const [fontSize, setFontSize] = useState(13);
  const [cursorPos, setCursorPos] = useState({ lineNumber: 1, column: 1 });

  const [outputLines, setOutputLines] = useState([]);
  const [debugLines, setDebugLines] = useState([]);
  const [problems, setProblems] = useState([]);
  const [running, setRunning] = useState(false);

  // SQL & Database state
  const [centerDbView, setCenterDbView] = useState(null); // null | { type: 'table', schema, table } | { type: 'schema' }
  const [sqlResult, setSqlResult] = useState(null);
  const [inTx, setInTx] = useState(false);

  // Live Web Preview split pane
  const [previewState, setPreviewState] = useState({ open: false, htmlPath: '', srcDoc: '', rev: 0 });

  const [searchQuery, setSearchQuery] = useState('');
  const [extensions, setExtensions] = useState(EXTENSIONS_LIST);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');

  // Java runtime args/stdin & integrated terminal feed
  const [javaArgs, setJavaArgs] = useState('');
  const [javaStdin, setJavaStdin] = useState('');
  const [terminalFeed, setTerminalFeed] = useState(null);

  // Explorer CRUD modals
  const [createModal, setCreateModal] = useState(null);
  const [createInput, setCreateInput] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);
  const importInputRef = useRef(null);

  // Source Control state
  const [gitRepoPath, setGitRepoPath] = useState(`${HOME_DIR}/Projects/PythonProject`);
  const [gitReady, setGitReady] = useState(false);
  const [gitBranch, setGitBranch] = useState('');
  const [gitFiles, setGitFiles] = useState([]);
  const [gitMsg, setGitMsg] = useState('');

  const editorRef = useRef(null);

  const openFile = useCallback(
    (absPath) => {
      const node = getNode(fsTree, absPath);
      setCenterDbView(null);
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
    if (initialFilePath) openFile(initialFilePath);
  }, [initialFilePath, openFile]);

  useEffect(() => {
    const node = getNode(fsTree, activePath);
    setBuffers((prev) => {
      if (prev[activePath] !== undefined) return prev;
      return { ...prev, [activePath]: node && node.type === 'file' ? node.content : '' };
    });
  }, [activePath, fsTree]);

  // Listen for console messages from Live Web Preview iframe
  useEffect(() => {
    const onMessage = (e) => {
      if (e.data && e.data.__kaliPreviewLog) {
        const { level, text } = e.data;
        setDebugLines((prev) => [...prev, { level: level === 'error' ? 'error' : 'ok', text: `[Web Preview] ${text}` }]);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const currentContent = buffers[activePath] ?? '';
  const activeLanguage = languageOverrides[activePath] || detectLanguageFromPath(activePath);
  const activeLangMeta = getLanguageMeta(activeLanguage);

  // Live JSON validation for Problems panel
  useEffect(() => {
    if (activeLanguage === 'json') {
      try {
        JSON.parse(currentContent);
        setProblems((prev) => prev.filter((p) => p.source !== 'json' || p.file !== activePath));
      } catch (err) {
        setProblems((prev) => [
          ...prev.filter((p) => p.source !== 'json' || p.file !== activePath),
          { file: activePath, line: 1, message: err.message, source: 'json', severity: 'error' },
        ]);
      }
    }
  }, [activeLanguage, activePath, currentContent]);

  const refreshGitState = useCallback(async () => {
    const hasGit = await isGitRepo(fsTree, gitRepoPath);
    setGitReady(hasGit);
    if (!hasGit) {
      setGitBranch('');
      setGitFiles([]);
      return;
    }
    try {
      const st = await gitStatus(fsTree, gitRepoPath);
      setGitBranch(st.branch);
      setGitFiles(st.files);
    } catch {
      // ignore
    }
  }, [fsTree, gitRepoPath]);

  useEffect(() => {
    refreshGitState();
  }, [refreshGitState]);

  const handleSave = useCallback(() => {
    if (!activePath) return;
    const res = writeFile(fsTree, activePath, currentContent, { ensureParents: true });
    if (res.ok) {
      setFsTree(res.fs);
      setDirtyMap((d) => ({ ...d, [activePath]: false }));
      setOutputLines((p) => [...p, { level: 'info', text: `[Saved] ${activePath}` }]);
    }
  }, [activePath, currentContent, fsTree, setFsTree]);

  const buildWebPreviewHtml = useCallback(
    (htmlFilePath, workingFs) => {
      const dir = htmlFilePath.slice(0, htmlFilePath.lastIndexOf('/')) || '/';
      const htmlNode = getNode(workingFs, htmlFilePath);
      const rawHtml =
        buffers[htmlFilePath] !== undefined
          ? buffers[htmlFilePath]
          : htmlNode && htmlNode.type === 'file'
          ? htmlNode.content
          : '<h1>index.html not found</h1>';

      const consoleHook = `<script>
(function(){
  const send = (level, args) => {
    try { parent.postMessage({ __kaliPreviewLog: true, level, text: Array.from(args).map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ') }, '*'); } catch(e){}
  };
  const origLog = console.log, origErr = console.error, origWarn = console.warn;
  console.log = function(){ send('log', arguments); origLog.apply(console, arguments); };
  console.warn = function(){ send('warn', arguments); origWarn.apply(console, arguments); };
  console.error = function(){ send('error', arguments); origErr.apply(console, arguments); };
  window.onerror = function(msg, src, line){ send('error', [msg + ' (line ' + line + ')']); };
})();
</script>`;

      let doc = rawHtml.replace(/<link[^>]+href=["']([^"']+)["'][^>]*>/gi, (m, href) => {
        if (href.startsWith('http')) return m;
        const cssPath = `${dir}/${href}`;
        const cssNode = getNode(workingFs, cssPath);
        const cssContent = buffers[cssPath] !== undefined ? buffers[cssPath] : cssNode?.content;
        return cssContent !== undefined ? `<style>${cssContent}</style>` : m;
      });
      doc = doc.replace(/<script[^>]+src=["']([^"']+)["'][^>]*><\/script>/gi, (m, src) => {
        if (src.startsWith('http')) return m;
        const jsPath = `${dir}/${src}`;
        const jsNode = getNode(workingFs, jsPath);
        const jsContent = buffers[jsPath] !== undefined ? buffers[jsPath] : jsNode?.content;
        return jsContent !== undefined ? `<script>${jsContent}</script>` : m;
      });
      return doc.includes('<head>') ? doc.replace('<head>', `<head>${consoleHook}`) : `${consoleHook}${doc}`;
    },
    [buffers]
  );

  const openOrRefreshWebPreview = useCallback(
    (htmlFilePath, workingFs) => {
      const srcDoc = buildWebPreviewHtml(htmlFilePath, workingFs);
      setPreviewState((prev) => ({
        open: true,
        htmlPath: htmlFilePath,
        srcDoc,
        rev: prev.rev + 1,
      }));
      setBottomOpen(true);
      setBottomTab('debug');
      setDebugLines((p) => [...p, { level: 'info', text: `Live Preview loaded: ${htmlFilePath}` }]);
    },
    [buildWebPreviewHtml]
  );

  const handleRunActiveFile = useCallback(async () => {
    if (!activePath) return;
    const wr = writeFile(fsTree, activePath, currentContent, { ensureParents: true });
    const workingFs = wr.ok ? wr.fs : fsTree;
    if (wr.ok) {
      setFsTree(wr.fs);
      setDirtyMap((d) => ({ ...d, [activePath]: false }));
    }

    setBottomOpen(true);
    setBottomTab('output');

    // 1. HTML / CSS Web Project Live Preview
    if (activeLanguage === 'html' || activeLanguage === 'css') {
      const dir = activePath.slice(0, activePath.lastIndexOf('/')) || '/';
      const candidateHtml = activeLanguage === 'html' ? activePath : `${dir}/index.html`;
      if (getNode(workingFs, candidateHtml)) {
        openOrRefreshWebPreview(candidateHtml, workingFs);
        setOutputLines((p) => [...p, { level: 'ok', text: `Live Preview refreshed for ${candidateHtml}` }]);
        return;
      }
    }

    // 2. Python (Pyodide WASM)
    if (activeLanguage === 'python') {
      setRunning(true);
      setOutputLines([{ level: 'info', text: `▶ [Pyodide WASM Python] Running ${activePath}...` }]);
      const cwd = activePath.slice(0, activePath.lastIndexOf('/')) || HOME_DIR;
      const res = await runPythonCode({
        code: currentContent,
        fsTree: workingFs,
        cwd,
        onStream: (stream, text) => {
          setOutputLines((p) => [...p, { level: stream === 'stderr' ? 'error' : 'ok', text }]);
        },
      });
      if (res.nextFs) setFsTree(res.nextFs);
      if (!res.ok) {
        setProblems([{ file: activePath, line: res.errorLine || 1, message: res.error || res.stderr, source: 'python', severity: 'error' }]);
        setOutputLines((p) => [...p, { level: 'error', text: res.stderr || res.error }]);
      } else {
        setProblems((p) => p.filter((x) => x.file !== activePath));
      }
      setRunning(false);
      return;
    }

    // 3. JavaScript (Sandboxed Web Worker or WebProject preview)
    if (activeLanguage === 'javascript') {
      const dir = activePath.slice(0, activePath.lastIndexOf('/')) || '/';
      if (getNode(workingFs, `${dir}/index.html`) && currentContent.includes('document.')) {
        openOrRefreshWebPreview(`${dir}/index.html`, workingFs);
        return;
      }
      setRunning(true);
      setOutputLines([{ level: 'info', text: `▶ [Sandboxed JS / Node Worker] Running ${activePath}...` }]);
      const res = await runNodeCode({ code: currentContent, filePath: activePath, cwd: dir, fsTree: workingFs });
      if (res.nextFs) setFsTree(res.nextFs);
      setOutputLines((p) => [...p, ...res.logs, { level: res.ok ? 'ok' : 'error', text: `Finished (${res.durationMs}ms)` }]);
      if (!res.ok) {
        setProblems([{ file: activePath, line: res.errorLine || 1, message: res.error, source: 'javascript', severity: 'error' }]);
      } else {
        setProblems((p) => p.filter((x) => x.file !== activePath));
      }
      setRunning(false);
      return;
    }

    // 3b. SQL / PostgreSQL execution (Selected text or Full Script)
    if (activeLanguage === 'sql') {
      setRunning(true);
      const sel = editorRef.current?.getSelection?.();
      const model = editorRef.current?.getModel?.();
      const selectedSql = sel && !sel.isEmpty() && model ? model.getValueInRange(sel) : '';
      const sqlToRun = (selectedSql || currentContent).trim();
      const activeDb = loadActiveDbState();
      setBottomTab('sql');
      setOutputLines([{ level: 'info', text: `▶ [PostgreSQL] Executing on ${activeDb.database}...` }]);

      const res = await executeSql(sqlToRun, { database: activeDb.database, connectionId: activeDb.connectionId });
      setSqlResult(res);
      if (/\bBEGIN\b/i.test(sqlToRun) && res.ok) setInTx(true);
      if (/\b(COMMIT|ROLLBACK)\b/i.test(sqlToRun)) setInTx(false);

      if (!res.ok) {
        setProblems([{ file: activePath, line: 1, message: res.error, source: 'postgresql', severity: 'error' }]);
        setOutputLines((p) => [...p, { level: 'error', text: res.error }]);
      } else {
        setProblems((p) => p.filter((x) => x.source !== 'postgresql' || x.file !== activePath));
        setOutputLines((p) => [
          ...p,
          { level: 'ok', text: `✓ ${res.engine} [${res.database}] completed in ${res.durationMs}ms (${res.results.length} result set(s))` },
        ]);
      }
      setRunning(false);
      return;
    }

    // 4. Java and other compiled sandbox-service languages
    if (activeLangMeta.execution === 'sandbox-service') {
      setRunning(true);
      const dir = activePath.slice(0, activePath.lastIndexOf('/')) || '/';
      // Detect project root cleanly even inside package subdirs (e.g., Projects/JavaProject/com/kali/Main.java)
      const pkgMatch = currentContent.match(/^\s*package\s+([a-zA-Z_][a-zA-Z0-9_.]*)\s*;/m);
      let projectDir = dir;
      if (pkgMatch) {
        const pkgSuffix = '/' + pkgMatch[1].replace(/\./g, '/');
        if (dir.endsWith(pkgSuffix)) {
          projectDir = dir.slice(0, dir.length - pkgSuffix.length) || '/';
        }
      }

      const files =
        activeLanguage === 'java'
          ? flattenFiles(workingFs, projectDir, false)
              .filter((f) => f.relPath.endsWith('.java'))
              .map((f) => ({ name: f.relPath, content: buffers[f.absPath] !== undefined ? buffers[f.absPath] : f.content }))
          : [{ name: activePath.split('/').pop(), content: currentContent }];

      const primaryName =
        activeLanguage === 'java' && activePath.startsWith(`${projectDir}/`)
          ? activePath.slice(projectDir.length + 1)
          : activePath.split('/').pop();
      files.sort((a, b) => (a.name === primaryName ? -1 : b.name === primaryName ? 1 : 0));

      const parsedArgs = javaArgs.trim()
        ? javaArgs.trim().match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)?.map((s) => s.replace(/^["']|["']$/g, '')) || []
        : [];
      const cmdBanner = `$ javac ${files.map((f) => f.name).join(' ')} && java ${primaryName.replace(/\.java$/, '').replace(/\//g, '.')}${parsedArgs.length ? ' ' + parsedArgs.join(' ') : ''}`;

      setOutputLines([{ level: 'info', text: cmdBanner }]);
      const res = await executeWithSandboxRunner({
        language: activeLanguage,
        filename: primaryName,
        files,
        args: parsedArgs,
        stdin: javaStdin,
      });

      const termLines = [{ type: 'output', text: cmdBanner, color: 'cyan' }];
      if (res.stdout) {
        res.stdout.trimEnd().split('\n').forEach((l) => {
          setOutputLines((p) => [...p, { level: 'ok', text: l }]);
          termLines.push({ type: 'output', text: l, color: 'green' });
        });
      }
      if (res.stderr) {
        setProblems([{ file: activePath, line: res.errorLine || 1, message: res.stderr, source: activeLanguage, severity: 'error' }]);
        res.stderr.trimEnd().split('\n').forEach((l) => {
          setOutputLines((p) => [...p, { level: 'error', text: l }]);
          termLines.push({ type: 'output', text: l, color: 'red' });
        });
      } else {
        setProblems((p) => p.filter((x) => x.file !== activePath));
      }
      if (!res.ok) {
        termLines.push({ type: 'output', text: `[Process exited with code ${res.exitCode ?? 1}]`, color: 'yellow' });
      } else if (!res.stdout && !res.stderr) {
        termLines.push({ type: 'output', text: '(exited with code 0, no output)', color: 'muted' });
      }

      setTerminalFeed({ key: `${Date.now()}`, lines: termLines });
      if (activeLanguage === 'java') {
        if (res.authRequired) {
          setActivity('settings');
          setSidebarOpen(true);
        }
        setBottomTab(res.ok ? 'terminal' : 'problems');
      }
      setRunning(false);
      return;
    }

    setOutputLines([
      {
        level: 'warn',
        text: `${activeLangMeta.label} is currently in Edit-Only mode (${activeLangMeta.runtimeDesc}). No execution was faked.`,
      },
    ]);
  }, [activeLangMeta, activeLanguage, activePath, buffers, currentContent, fsTree, javaArgs, javaStdin, openOrRefreshWebPreview, setFsTree]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const files = flattenFiles(fsTree, workspaceRoot, false);
    const hits = [];
    for (const f of files) {
      if (f.absPath.includes('/.git/')) continue;
      const lines = (f.content || '').split('\n');
      lines.forEach((lineText, idx) => {
        if (lineText.toLowerCase().includes(q)) {
          hits.push({ absPath: f.absPath, relPath: f.relPath, line: idx + 1, preview: lineText.trim().slice(0, 70) });
        }
      });
    }
    return hits.slice(0, 80);
  }, [fsTree, searchQuery, workspaceRoot]);

  const handleExplorerCrud = (e) => {
    e.preventDefault();
    const clean = createInput.trim();
    if (!clean || !createModal) return;
    if (createModal.kind === 'file') {
      const target = `${createModal.parentPath}/${clean}`;
      const res = writeFile(fsTree, target, '');
      if (res.ok) {
        setFsTree(res.fs);
        setBuffers((b) => ({ ...b, [target]: '' }));
        openFile(target);
      }
    } else if (createModal.kind === 'dir') {
      const target = `${createModal.parentPath}/${clean}`;
      const res = mkdir(fsTree, target, true);
      if (res.ok) {
        setFsTree(res.fs);
        setExpandedDirs((ex) => ({ ...ex, [target]: true }));
      }
    } else if (createModal.kind === 'rename') {
      const parent = createModal.oldPath.slice(0, createModal.oldPath.lastIndexOf('/')) || '/';
      const nextPath = `${parent}/${clean}`;
      const res = moveNode(fsTree, createModal.oldPath, nextPath);
      if (res.ok) {
        setFsTree(res.fs);
        setOpenTabs((tabs) => tabs.map((t) => (t === createModal.oldPath ? nextPath : t)));
        if (activePath === createModal.oldPath) setActivePath(nextPath);
      }
    }
    setCreateModal(null);
    setCreateInput('');
  };

  const handleImportFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    let nextFs = fsTree;
    let firstImported = '';
    for (const f of files) {
      const text = await f.text();
      const target = `${workspaceRoot}/${f.name}`;
      const res = writeFile(nextFs, target, text, { ensureParents: true });
      if (res.ok) {
        nextFs = res.fs;
        if (!firstImported) firstImported = target;
        setBuffers((b) => ({ ...b, [target]: text }));
      }
    }
    setFsTree(nextFs);
    if (firstImported) openFile(firstImported);
  };

  const renderTree = (dirPath, depth = 0) => {
    const node = getNode(fsTree, dirPath);
    if (!node || node.type !== 'dir') return null;
    const entries = Object.values(node.children)
      .filter((c) => c.name !== '.git')
      .sort((a, b) => (a.type !== b.type ? (a.type === 'dir' ? -1 : 1) : a.name.localeCompare(b.name)));

    return entries.map((entry) => {
      const full = dirPath === '/' ? `/${entry.name}` : `${dirPath}/${entry.name}`;
      if (entry.type === 'dir') {
        const isOpen = Boolean(expandedDirs[full]);
        return (
          <div key={full}>
            <div className="kcs-tree-row" style={{ paddingLeft: `${8 + depth * 12}px` }}>
              <button
                type="button"
                className="kcs-tree-btn"
                onClick={() => setExpandedDirs((ex) => ({ ...ex, [full]: !isOpen }))}
              >
                <span>{isOpen ? '▾' : '▸'}</span>
                <KaliFolderIcon size={14} />
                <span>{entry.name}</span>
              </button>
              <div className="kcs-tree-actions">
                <button type="button" title="New File" onClick={() => { setCreateModal({ kind: 'file', parentPath: full }); setCreateInput(''); }}>+</button>
                <button type="button" title="Delete Folder" onClick={() => setConfirmAction({ type: 'delete', path: full, label: entry.name })}>×</button>
              </div>
            </div>
            {isOpen && renderTree(full, depth + 1)}
          </div>
        );
      }
      return (
        <div
          key={full}
          className={`kcs-tree-row ${activePath === full ? 'active' : ''}`}
          style={{ paddingLeft: `${18 + depth * 12}px` }}
        >
          <button type="button" className="kcs-tree-btn" onClick={() => openFile(full)}>
            <KaliEditorIcon size={13} />
            <span>{entry.name}</span>
          </button>
          <div className="kcs-tree-actions">
            <button type="button" title="Rename" onClick={() => { setCreateModal({ kind: 'rename', oldPath: full }); setCreateInput(entry.name); }}>✎</button>
            <button type="button" title="Delete" onClick={() => setConfirmAction({ type: 'delete', path: full, label: entry.name })}>×</button>
          </div>
        </div>
      );
    });
  };

  const triggerMonacoAction = (actionId) => {
    const ed = editorRef.current;
    if (ed) {
      ed.focus();
      ed.trigger('vscode-menu', actionId, null);
    }
  };

  const topMenus = {
    File: [
      { label: 'New File...', action: () => { setCreateModal({ kind: 'file', parentPath: workspaceRoot }); setCreateInput(''); } },
      { label: 'New Folder...', action: () => { setCreateModal({ kind: 'dir', parentPath: workspaceRoot }); setCreateInput(''); } },
      { label: 'Import Files...', action: () => importInputRef.current?.click() },
      { label: 'Save (Ctrl+S)', action: handleSave },
      { label: 'Export Project as ZIP...', action: () => setConfirmAction({ type: 'zip', path: workspaceRoot, label: 'kali-vscode-project.zip' }) },
    ],
    Edit: [
      { label: 'Undo', action: () => triggerMonacoAction('undo') },
      { label: 'Redo', action: () => triggerMonacoAction('redo') },
      { label: 'Find', action: () => triggerMonacoAction('actions.find') },
      { label: 'Replace', action: () => triggerMonacoAction('editor.action.startFindReplaceAction') },
    ],
    Selection: [
      { label: 'Select All', action: () => triggerMonacoAction('editor.action.selectAll') },
      { label: 'Add Cursor Above', action: () => triggerMonacoAction('editor.action.insertCursorAbove') },
      { label: 'Add Cursor Below', action: () => triggerMonacoAction('editor.action.insertCursorBelow') },
    ],
    View: [
      { label: 'Command Palette... (Ctrl+Shift+P)', action: () => setPaletteOpen(true) },
      { label: 'Explorer', action: () => { setActivity('explorer'); setSidebarOpen(true); } },
      { label: 'Search', action: () => { setActivity('search'); setSidebarOpen(true); } },
      { label: 'Source Control', action: () => { setActivity('git'); setSidebarOpen(true); } },
      { label: 'Toggle Bottom Panel', action: () => setBottomOpen((o) => !o) },
    ],
    Go: [
      { label: 'Go to Line...', action: () => triggerMonacoAction('editor.action.gotoLine') },
      { label: 'Next Problem', action: () => { setBottomOpen(true); setBottomTab('problems'); } },
    ],
    Run: [
      { label: 'Run Active File', action: handleRunActiveFile },
      { label: 'Execute SQL / Selected SQL', action: handleRunActiveFile },
      { label: 'Open Live Web Preview', action: () => openOrRefreshWebPreview(`${HOME_DIR}/Projects/WebProject/index.html`, fsTree) },
    ],
    Terminal: [
      { label: 'New Integrated Terminal', action: () => { setBottomOpen(true); setBottomTab('terminal'); } },
      { label: 'Open Kali QTerminal Window', action: () => openApp && openApp('terminal') },
    ],
    Help: [
      { label: '24 Supported Languages Guide', action: () => { setActivity('debug'); setSidebarOpen(true); } },
      { label: 'Command Palette', action: () => setPaletteOpen(true) },
    ],
  };

  const paletteCommands = [
    { label: 'File: Save Active File (Ctrl+S)', run: handleSave },
    { label: 'Run: Execute Active File (Python / JS / SQL / Web / Sandbox)', run: handleRunActiveFile },
    { label: 'Database: Open Database Explorer', run: () => { setActivity('database'); setSidebarOpen(true); } },
    { label: 'Database: Open Schema Relationships Map', run: () => setCenterDbView({ type: 'schema' }) },
    { label: 'View: Open Live Preview (WebProject/index.html)', run: () => openOrRefreshWebPreview(`${HOME_DIR}/Projects/WebProject/index.html`, fsTree) },
    { label: 'File: New File in Workspace', run: () => { setCreateModal({ kind: 'file', parentPath: workspaceRoot }); setCreateInput(''); } },
    { label: 'View: Toggle Integrated Terminal', run: () => { setBottomOpen(true); setBottomTab('terminal'); } },
    { label: 'Project: Export Workspace as ZIP', run: () => setConfirmAction({ type: 'zip', path: workspaceRoot, label: 'kali-vscode-project.zip' }) },
    { label: 'Git: Initialize Repository (git init)', run: async () => { const r = await gitInit(fsTree, gitRepoPath); setFsTree(r.nextFs); } },
    ...THEMES.map((t) => ({ label: `Preferences: Color Theme -> ${t.label}`, run: () => setTheme(t.id) })),
    { label: 'Preferences: Increase Font Size', run: () => setFontSize((s) => Math.min(22, s + 1)) },
    { label: 'Preferences: Decrease Font Size', run: () => setFontSize((s) => Math.max(10, s - 1)) },
  ].filter((c) => !paletteQuery.trim() || c.label.toLowerCase().includes(paletteQuery.toLowerCase()));

  const activeErrorLine = problems.find((p) => p.file === activePath)?.line || null;
  const activeErrorMsg = problems.find((p) => p.file === activePath)?.message || '';
  const breadcrumbs = activePath ? activePath.replace(`${HOME_DIR}/`, '~/').split('/').filter(Boolean) : [];
  const isLightTheme = theme === 'vs';

  return (
    <div
      className={`kcs-root ${isLightTheme ? 'kcs-light' : ''}`}
      onClick={() => setOpenTopMenu(null)}
      onKeyDown={(e) => {
        if (e.key === 'F1' || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p')) {
          e.preventDefault();
          setPaletteOpen((o) => !o);
        }
      }}
      tabIndex={-1}
    >
      <input ref={importInputRef} type="file" multiple onChange={handleImportFiles} style={{ display: 'none' }} />

      {/* Authentic VS Code Top Title & Menu Bar */}
      <div className="kcs-topbar" onClick={(e) => e.stopPropagation()}>
        <div className="kcs-menubar-left">
          <KaliCodeStudioIcon size={16} />
          <div className="kcs-menus">
            {Object.keys(topMenus).map((menuName) => (
              <div key={menuName} className="kcs-menu-wrap">
                <button
                  type="button"
                  className={openTopMenu === menuName ? 'active' : ''}
                  onClick={() => setOpenTopMenu((m) => (m === menuName ? null : menuName))}
                >
                  {menuName}
                </button>
                {openTopMenu === menuName && (
                  <div className="kcs-dropdown">
                    {topMenus[menuName].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setOpenTopMenu(null);
                          item.action();
                        }}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <button type="button" className="kcs-cmd-pill" onClick={() => setPaletteOpen(true)} title="Command Palette (Ctrl+Shift+P)">
          <span>{activePath ? activePath.split('/').pop() : 'Visual Studio Code'} — Search or run command</span>
        </button>

        <div className="kcs-top-actions">
          <button type="button" onClick={handleRunActiveFile} className="run" disabled={running}>
            {running ? 'Running...' : '▶ Run'}
          </button>
          <button type="button" onClick={handleSave}>Save {dirtyMap[activePath] ? '*' : ''}</button>
        </div>
      </div>

      {/* Main Workbench */}
      <div className="kcs-workbench">
        {/* VS Code Activity Bar */}
        <div className="kcs-activity-bar">
          {[
            {
              id: 'explorer',
              title: 'Explorer',
              icon: (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
              ),
            },
            {
              id: 'search',
              title: 'Search',
              icon: (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <circle cx="11" cy="11" r="7" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              ),
            },
            {
              id: 'git',
              title: 'Source Control',
              badge: gitFiles.length || null,
              icon: <KaliGitIcon size={20} />,
            },
            {
              id: 'database',
              title: 'Database Explorer (PostgreSQL / SQL)',
              icon: (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <ellipse cx="12" cy="5" rx="8" ry="3" />
                  <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
                  <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
                </svg>
              ),
            },
            {
              id: 'debug',
              title: 'Run and Debug',
              icon: (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <polygon points="6 4 20 12 6 20 6 4" />
                </svg>
              ),
            },
            {
              id: 'extensions',
              title: 'Extensions',
              icon: (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <rect x="3" y="3" width="8" height="8" rx="1" />
                  <rect x="13" y="3" width="8" height="8" rx="1" />
                  <rect x="3" y="13" width="8" height="8" rx="1" />
                  <rect x="13" y="13" width="8" height="8" rx="1" />
                </svg>
              ),
            },
            {
              id: 'settings',
              title: 'Settings',
              icon: (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              ),
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={`kcs-act-btn ${activity === item.id && sidebarOpen ? 'active' : ''}`}
              title={item.title}
              onClick={() => {
                if (activity === item.id) setSidebarOpen((o) => !o);
                else {
                  setActivity(item.id);
                  setSidebarOpen(true);
                }
              }}
            >
              {item.icon}
              {item.badge && <span className="kcs-act-badge">{item.badge}</span>}
            </button>
          ))}
        </div>

        {/* Side Panel */}
        {sidebarOpen && (
          <aside className="kcs-sidebar">
            {activity === 'explorer' && (
              <>
                <div className="kcs-side-hdr">
                  <span>EXPLORER</span>
                  <div className="kcs-side-hdr-btns">
                    <button type="button" onClick={() => { setCreateModal({ kind: 'file', parentPath: workspaceRoot }); setCreateInput(''); }} title="New File">+File</button>
                    <button type="button" onClick={() => { setCreateModal({ kind: 'dir', parentPath: workspaceRoot }); setCreateInput(''); }} title="New Folder">+Dir</button>
                  </div>
                </div>
                <div className="kcs-ws-select">
                  <select value={workspaceRoot} onChange={(e) => setWorkspaceRoot(e.target.value)}>
                    <option value={`${HOME_DIR}/Projects`}>PROJECTS</option>
                    <option value={HOME_DIR}>HOME (~)</option>
                  </select>
                </div>
                <div className="kcs-tree-scroll">{renderTree(workspaceRoot)}</div>
              </>
            )}

            {activity === 'search' && (
              <>
                <div className="kcs-side-hdr"><span>SEARCH</span></div>
                <div className="kcs-side-pad">
                  <input
                    className="kcs-input"
                    placeholder="Search across workspace..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    autoFocus
                  />
                  <div className="kcs-search-list">
                    {searchMatches.map((m, idx) => (
                      <button key={idx} type="button" className="kcs-search-hit" onClick={() => openFile(m.absPath)}>
                        <strong>{m.relPath}:{m.line}</strong>
                        <small>{m.preview}</small>
                      </button>
                    ))}
                    {searchQuery && searchMatches.length === 0 && <small className="kcs-muted">No results found.</small>}
                  </div>
                </div>
              </>
            )}

            {activity === 'git' && (
              <>
                <div className="kcs-side-hdr"><span>SOURCE CONTROL</span></div>
                <div className="kcs-side-pad">
                  <select className="kcs-input" value={gitRepoPath} onChange={(e) => setGitRepoPath(e.target.value)}>
                    {Object.values(getNode(fsTree, `${HOME_DIR}/Projects`)?.children || {})
                      .filter((n) => n.type === 'dir')
                      .map((n) => (
                        <option key={n.name} value={`${HOME_DIR}/Projects/${n.name}`}>{n.name}</option>
                      ))}
                  </select>

                  {!gitReady ? (
                    <button
                      type="button"
                      className="kcs-primary-btn"
                      onClick={async () => {
                        const r = await gitInit(fsTree, gitRepoPath);
                        setFsTree(r.nextFs);
                      }}
                    >
                      Initialize Repository
                    </button>
                  ) : (
                    <>
                      <div className="kcs-muted">Branch: {gitBranch || 'main'} • {gitFiles.length} changes</div>
                      <input
                        className="kcs-input"
                        placeholder="Message (Ctrl+Enter to commit)"
                        value={gitMsg}
                        onChange={(e) => setGitMsg(e.target.value)}
                      />
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button
                          type="button"
                          className="kcs-sec-btn"
                          onClick={async () => {
                            const r = await gitAdd(fsTree, gitRepoPath, '.');
                            setFsTree(r.nextFs);
                          }}
                        >
                          Stage All
                        </button>
                        <button
                          type="button"
                          className="kcs-primary-btn"
                          onClick={async () => {
                            if (!gitMsg.trim()) return;
                            const r = await gitCommit(fsTree, gitRepoPath, gitMsg.trim());
                            setFsTree(r.nextFs);
                            setGitMsg('');
                          }}
                        >
                          Commit
                        </button>
                      </div>
                      <div className="kcs-search-list">
                        {gitFiles.map((f) => (
                          <div key={f.filepath} className="kcs-git-row">
                            <span>{f.filepath}</span>
                            <small>{f.state}</small>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </>
            )}

            {activity === 'debug' && (
              <>
                <div className="kcs-side-hdr"><span>RUN AND DEBUG</span></div>
                <div className="kcs-side-pad">
                  <button type="button" className="kcs-primary-btn" onClick={handleRunActiveFile}>
                    ▶ Run Active File ({activeLangMeta.label})
                  </button>
                  <div className="kcs-ext-card">
                    <strong>Runtime Status</strong>
                    <p>{activeLangMeta.runtimeDesc}</p>
                    <small style={{ color: activeLangMeta.execution === 'browser' ? '#4ade80' : '#fbbf24' }}>
                      Mode: {activeLangMeta.execution}
                    </small>
                  </div>

                  {activeLanguage === 'java' && (
                    <div className="kcs-ext-card">
                      <strong>Java 21 Args &amp; Scanner Input</strong>
                      <input
                        className="kcs-input"
                        placeholder="CLI arguments (e.g. Krishna 21)"
                        value={javaArgs}
                        onChange={(e) => setJavaArgs(e.target.value)}
                      />
                      <textarea
                        className="kcs-input"
                        rows={3}
                        placeholder="Stdin for Scanner(System.in)..."
                        value={javaStdin}
                        onChange={(e) => setJavaStdin(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="kcs-ext-card">
                    <strong>New From Template</strong>
                    <select
                      className="kcs-input"
                      defaultValue=""
                      onChange={(e) => {
                        const lang = e.target.value;
                        if (!lang || !LANGUAGE_TEMPLATES[lang]) return;
                        const tpl = LANGUAGE_TEMPLATES[lang];
                        const target = `${workspaceRoot}/${tpl.filename}`;
                        const res = writeFile(fsTree, target, tpl.code, { ensureParents: true });
                        if (res.ok) {
                          setFsTree(res.fs);
                          setBuffers((b) => ({ ...b, [target]: tpl.code }));
                          openFile(target);
                        }
                        e.target.value = '';
                      }}
                    >
                      <option value="">Create template file...</option>
                      {Object.keys(LANGUAGE_TEMPLATES).map((k) => (
                        <option key={k} value={k}>{getLanguageMeta(k).label} ({LANGUAGE_TEMPLATES[k].filename})</option>
                      ))}
                    </select>
                  </div>

                  {(CODE_SNIPPETS[activeLanguage] || []).map((snip) => (
                    <button
                      key={snip.label}
                      type="button"
                      className="kcs-sec-btn"
                      onClick={() => {
                        const next = currentContent + (currentContent.endsWith('\n') || !currentContent ? '' : '\n') + snip.code;
                        setBuffers((b) => ({ ...b, [activePath]: next }));
                        setDirtyMap((d) => ({ ...d, [activePath]: true }));
                      }}
                    >
                      + Snippet: {snip.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            {activity === 'extensions' && (
              <>
                <div className="kcs-side-hdr"><span>EXTENSIONS</span></div>
                <div className="kcs-side-pad">
                  {extensions.map((ext) => (
                    <div key={ext.id} className="kcs-ext-card">
                      <strong>{ext.name} <small>v{ext.version}</small></strong>
                      <p>{ext.desc}</p>
                      <button
                        type="button"
                        className="kcs-sec-btn"
                        onClick={() =>
                          setExtensions((list) => list.map((x) => (x.id === ext.id ? { ...x, enabled: !x.enabled } : x)))
                        }
                      >
                        {ext.enabled ? 'Installed' : 'Disabled'}
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {activity === 'settings' && (
              <>
                <div className="kcs-side-hdr"><span>SETTINGS</span></div>
                <div className="kcs-side-pad">
                  <label className="kcs-setting-lbl">
                    <span>Color Theme</span>
                    <select className="kcs-input" value={theme} onChange={(e) => setTheme(e.target.value)}>
                      {THEMES.map((t) => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="kcs-setting-lbl">
                    <span>Editor Font Size ({fontSize}px)</span>
                    <input
                      type="range"
                      min="10"
                      max="22"
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                    />
                  </label>

                  <KaliJavaRunnerSettings compact />
                </div>
              </>
            )}

            {activity === 'database' && (
              <KaliDatabaseSidebar
                onOpenSqlFile={() => {
                  const target = `${HOME_DIR}/Projects/SqlProject/query_${Date.now().toString().slice(-4)}.sql`;
                  const starter = '-- Write PostgreSQL SQL queries and click ▶ Run\nSELECT version();\n';
                  const wr = writeFile(fsTree, target, starter, { ensureParents: true });
                  if (wr.ok) setFsTree(wr.fs);
                  setBuffers((b) => ({ ...b, [target]: starter }));
                  openFile(target);
                }}
                onOpenTableView={(schema, table) => setCenterDbView({ type: 'table', schema, table })}
                onOpenSchemaView={() => setCenterDbView({ type: 'schema' })}
                onSqlResult={(res) => {
                  setSqlResult(res);
                  setBottomOpen(true);
                  setBottomTab('sql');
                }}
              />
            )}
          </aside>
        )}

        {/* Editor + Live Preview + Bottom Panel */}
        <div className="kcs-center">
          {/* File Tabs */}
          <div className="kcs-tabs">
            {openTabs.map((p) => (
              <div
                key={p}
                className={`kcs-tab ${!centerDbView && p === activePath ? 'active' : ''}`}
                onClick={() => {
                  setCenterDbView(null);
                  setActivePath(p);
                }}
              >
                <span>{p.split('/').pop()}{dirtyMap[p] ? ' ●' : ''}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = openTabs.filter((x) => x !== p);
                    setOpenTabs(next);
                    if (activePath === p) setActivePath(next[0] || '');
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          {/* Breadcrumb Bar */}
          {activePath && (
            <div className="kcs-breadcrumbs">
              {breadcrumbs.map((seg, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <span className="kcs-crumb-sep">›</span>}
                  <span>{seg}</span>
                </React.Fragment>
              ))}
            </div>
          )}

          {/* Code Editor + Optional Live Preview / Database Table Grid */}
          <div className="kcs-editor-split">
            <div className="kcs-editor-area">
              {centerDbView?.type === 'table' ? (
                <KaliTableDataGrid
                  tableRef={{ schema: centerDbView.schema, table: centerDbView.table }}
                  onClose={() => setCenterDbView(null)}
                />
              ) : centerDbView?.type === 'schema' ? (
                <KaliSchemaVisualizer onClose={() => setCenterDbView(null)} />
              ) : activePath ? (
                <CodeEditorSurface
                  value={currentContent}
                  language={activeLanguage}
                  theme={theme}
                  fontSize={fontSize}
                  errorLine={activeErrorLine}
                  errorMessage={activeErrorMsg}
                  onChange={(val) => {
                    setBuffers((b) => ({ ...b, [activePath]: val }));
                    setDirtyMap((d) => ({ ...d, [activePath]: true }));
                  }}
                  onSave={handleSave}
                  onCursorChange={setCursorPos}
                  onOpenCommandPalette={() => setPaletteOpen(true)}
                  editorRefOut={editorRef}
                />
              ) : (
                <div className="kcs-welcome">
                  <h2>Visual Studio Code</h2>
                  <p>Open a file from Explorer or press Ctrl+Shift+P for the Command Palette.</p>
                </div>
              )}
            </div>

            {previewState.open && (
              <div className="kcs-live-preview">
                <div className="kcs-preview-bar">
                  <span>Live Preview: {previewState.htmlPath.split('/').pop()}</span>
                  <div>
                    <button type="button" onClick={() => openOrRefreshWebPreview(previewState.htmlPath, fsTree)}>↻ Refresh</button>
                    <button type="button" onClick={() => setPreviewState((p) => ({ ...p, open: false }))}>×</button>
                  </div>
                </div>
                <iframe
                  key={previewState.rev}
                  title="VS Code Live Preview"
                  sandbox="allow-scripts allow-forms"
                  srcDoc={previewState.srcDoc}
                />
              </div>
            )}
          </div>

          {/* Bottom Panel: Problems / Output / Debug Console / Terminal */}
          {bottomOpen && (
            <div className="kcs-bottom-panel">
              <div className="kcs-bottom-tabs">
                <button type="button" className={bottomTab === 'problems' ? 'active' : ''} onClick={() => setBottomTab('problems')}>
                  PROBLEMS ({problems.length})
                </button>
                <button type="button" className={bottomTab === 'output' ? 'active' : ''} onClick={() => setBottomTab('output')}>
                  OUTPUT
                </button>
                <button type="button" className={bottomTab === 'debug' ? 'active' : ''} onClick={() => setBottomTab('debug')}>
                  DEBUG CONSOLE
                </button>
                <button type="button" className={bottomTab === 'sql' ? 'active' : ''} onClick={() => setBottomTab('sql')}>
                  SQL RESULTS
                </button>
                <button type="button" className={bottomTab === 'terminal' ? 'active' : ''} onClick={() => setBottomTab('terminal')}>
                  TERMINAL
                </button>
                <button type="button" className="kcs-close-panel" onClick={() => setBottomOpen(false)}>×</button>
              </div>

              <div className="kcs-bottom-body">
                {bottomTab === 'problems' && (
                  <div className="kcs-output-scroll">
                    {problems.length === 0 && <div className="kcs-muted">No problems have been detected in the workspace.</div>}
                    {problems.map((p, i) => (
                      <div key={i} className="kcs-out-error">
                        {p.file}:{p.line} — {p.message}
                      </div>
                    ))}
                  </div>
                )}

                {bottomTab === 'output' && (
                  <div className="kcs-output-scroll">
                    {outputLines.length === 0 && <div className="kcs-muted">Click &ldquo;▶ Run&rdquo; to execute Python, JS, HTML/CSS/JS Live Preview, or configured Java runner.</div>}
                    {outputLines.map((l, i) => (
                      <div key={i} className={`kcs-out-${l.level}`}>{l.text}</div>
                    ))}
                  </div>
                )}

                {bottomTab === 'debug' && (
                  <div className="kcs-output-scroll">
                    {debugLines.length === 0 && <div className="kcs-muted">Debug Console captures console.log and runtime errors from Live HTML/JS Previews.</div>}
                    {debugLines.map((l, i) => (
                      <div key={i} className={`kcs-out-${l.level}`}>{l.text}</div>
                    ))}
                  </div>
                )}

                {bottomTab === 'sql' && (
                  <div className="kcs-sql-results">
                    <div className="kcs-sql-toolbar">
                      <span>{sqlResult ? `${sqlResult.engine} • ${sqlResult.durationMs}ms` : 'PostgreSQL Results Grid'}</span>
                      <div className="kcs-sql-tx-btns">
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await executeSql('BEGIN;');
                            setSqlResult(r);
                            if (r.ok) setInTx(true);
                          }}
                        >
                          BEGIN
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await executeSql('COMMIT;');
                            setSqlResult(r);
                            setInTx(false);
                          }}
                        >
                          COMMIT
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await executeSql('ROLLBACK;');
                            setSqlResult(r);
                            setInTx(false);
                          }}
                        >
                          ROLLBACK
                        </button>
                        {inTx && <span className="kcs-tx-badge">IN TRANSACTION</span>}
                        {sqlResult?.results?.find((r) => r.fields?.length) && (
                          <button
                            type="button"
                            onClick={() => {
                              const first = sqlResult.results.find((r) => r.fields?.length);
                              triggerBlobDownload(new Blob([exportRowsToCsv(first.fields, first.rows)], { type: 'text/csv' }), 'query_results.csv');
                            }}
                          >
                            Export CSV
                          </button>
                        )}
                      </div>
                    </div>

                    {!sqlResult && (
                      <div className="kcs-muted" style={{ padding: '10px' }}>
                        Open any .sql file (e.g. SqlProject/query.sql) and click &ldquo;▶ Run&rdquo; to execute real PostgreSQL queries.
                      </div>
                    )}

                    {sqlResult && !sqlResult.ok && (
                      <div className="kcs-out-error" style={{ padding: '10px', whiteSpace: 'pre-wrap' }}>
                        PostgreSQL Error: {sqlResult.error}
                      </div>
                    )}

                    {sqlResult?.ok &&
                      sqlResult.results.map((r, rIdx) => (
                        <div key={rIdx} className="kcs-sql-block">
                          <div className="kcs-sql-meta">
                            <strong>{r.command}</strong> — {r.notice}
                          </div>
                          {r.fields?.length > 0 && (
                            <div className="kdb-table-scroll">
                              <table>
                                <thead>
                                  <tr>
                                    {r.fields.map((f) => (
                                      <th key={f.name}>{f.name}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {r.rows.map((row, idx) => (
                                    <tr key={idx}>
                                      {r.fields.map((f) => (
                                        <td key={f.name}>
                                          {row[f.name] === null ? <span className="kdb-null">NULL</span> : String(row[f.name])}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                )}

                {bottomTab === 'terminal' && (
                  <KaliTerminal
                    fsTree={fsTree}
                    setFsTree={setFsTree}
                    terminalFontSize={12.5}
                    openApp={openApp}
                    externalOutput={terminalFeed}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Authentic VS Code Blue Status Bar */}
      <div className="kcs-statusbar">
        <div className="kcs-status-left">
          <span>⎇ {gitReady ? gitBranch || 'main' : 'main*'}</span>
          <button type="button" onClick={() => { setBottomOpen(true); setBottomTab('problems'); }}>
            ⊗ {problems.length}  ⚠ 0
          </button>
          <span title={activeLangMeta.runtimeDesc}>
            [{activeLangMeta.execution === 'browser' ? 'Executable (Browser)' : activeLangMeta.execution === 'sandbox-service' ? 'Sandbox Runner' : 'Edit Only'}]
          </span>
        </div>
        <div className="kcs-status-right">
          <span>Ln {cursorPos.lineNumber}, Col {cursorPos.column}</span>
          <span>Spaces: {activeLanguage === 'python' || activeLanguage === 'java' ? 4 : 2}</span>
          <span>UTF-8</span>
          <select
            value={activeLanguage}
            onChange={(e) => setLanguageOverrides((m) => ({ ...m, [activePath]: e.target.value }))}
            aria-label="Select editor language"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Command Palette */}
      {paletteOpen && (
        <div className="kcs-palette-bg" onClick={() => setPaletteOpen(false)}>
          <div className="kcs-palette" onClick={(e) => e.stopPropagation()}>
            <input
              type="text"
              placeholder="> Type a command..."
              value={paletteQuery}
              onChange={(e) => setPaletteQuery(e.target.value)}
              autoFocus
            />
            <div className="kcs-palette-list">
              {paletteCommands.map((cmd) => (
                <button
                  key={cmd.label}
                  type="button"
                  onClick={() => {
                    setPaletteOpen(false);
                    setPaletteQuery('');
                    cmd.run();
                  }}
                >
                  {cmd.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create / Rename Modal */}
      {createModal && (
        <div className="xfce-modal-bg" onClick={() => setCreateModal(null)}>
          <form className="xfce-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleExplorerCrud}>
            <div className="xfce-modal-title">
              {createModal.kind === 'file' ? 'New File' : createModal.kind === 'dir' ? 'New Folder' : 'Rename'}
            </div>
            <input value={createInput} onChange={(e) => setCreateInput(e.target.value)} autoFocus />
            <div className="xfce-modal-actions">
              <button type="button" onClick={() => setCreateModal(null)}>Cancel</button>
              <button type="submit" className="primary">OK</button>
            </div>
          </form>
        </div>
      )}

      {/* Delete / Export ZIP Confirmation Modal */}
      {confirmAction && (
        <div className="xfce-modal-bg" onClick={() => setConfirmAction(null)}>
          <div className="xfce-modal" onClick={(e) => e.stopPropagation()}>
            <div className="xfce-modal-title">
              {confirmAction.type === 'delete' ? 'Confirm Delete' : 'Permission: Export Workspace ZIP'}
            </div>
            <p style={{ fontSize: '12px', color: '#cbd5e1' }}>
              {confirmAction.type === 'delete'
                ? `Permanently delete "${confirmAction.label}" from the virtual filesystem?`
                : `Allow Visual Studio Code to package ${confirmAction.path} into "${confirmAction.label}"?`}
            </p>
            <div className="xfce-modal-actions">
              <button type="button" onClick={() => setConfirmAction(null)}>Cancel</button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  if (confirmAction.type === 'delete') {
                    const res = removeNode(fsTree, confirmAction.path, true);
                    if (res.ok) {
                      setFsTree(res.fs);
                      setOpenTabs((t) => t.filter((x) => !x.startsWith(confirmAction.path)));
                    }
                  } else if (confirmAction.type === 'zip') {
                    const files = flattenFiles(fsTree, confirmAction.path, false).map((f) => ({
                      path: f.relPath,
                      content: f.content,
                    }));
                    triggerBlobDownload(buildZipBlob(files), confirmAction.label);
                  }
                  setConfirmAction(null);
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KaliCodeStudio;
