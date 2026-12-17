import React, { useState, useEffect, useCallback, useRef } from 'react';
import CodeEditorSurface from '../components/CodeEditorSurface';
import KaliJavaRunnerSettings from '../components/KaliJavaRunnerSettings';
import { HOME_DIR, flattenFiles, getNode, writeFile } from '../core/virtualFs';
import { executeWithSandboxRunner } from '../core/javaRuntime';
import {
  checkBackendHealth,
  loadBackendSession,
  loadBackendUrl,
  subscribeBackendClient,
} from '../core/kaliBackendClient';
import './KaliDevStudio.css';

const JAVA_TEMPLATES = [
  {
    name: 'Hello Krishna (Main.java)',
    file: 'Main.java',
    code: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello Krishna!");\n        System.out.println("Java is running inside Kali!");\n    }\n}\n`,
  },
  {
    name: 'Multi-Class OOP Helper',
    file: 'Greeter.java',
    code: `public class Greeter {\n    public static String greet(String name) {\n        return "Welcome to Kali Java Development, " + name + "!";\n    }\n}\n`,
  },
  {
    name: 'Collections & Streams',
    file: 'StreamDemo.java',
    code: `import java.util.List;\n\npublic class StreamDemo {\n    public static void main(String[] args) {\n        List<String> tools = List.of("nmap", "wireshark", "ghidra", "python3");\n        tools.stream()\n            .map(String::toUpperCase)\n            .forEach(t -> System.out.println("Tool: " + t));\n    }\n}\n`,
  },
];

const JAVA_DOCS = [
  { title: 'Compilation Pipeline', body: 'Multi-file .java sources in ~/Projects/JavaProject are compiled with javac and executed via a real isolated Java sandbox service (Piston/Judge0).' },
  { title: 'Entry Class Convention', body: 'Place your public static void main(String[] args) inside the active .java file (default: Main.java) so javac/java locates the entry class.' },
  { title: 'Honest Runtime Policy', body: 'Browser JavaScript never pretends to be Java. Configure a CORS-enabled Piston or Judge0 endpoint in the Runner tab to compile & run real OpenJDK code.' },
];

const KaliJavaIDE = ({ fsTree, setFsTree, initialFilePath }) => {
  const projectDir = `${HOME_DIR}/Projects/JavaProject`;
  const defaultPath = initialFilePath || `${projectDir}/Main.java`;

  const [openTabs, setOpenTabs] = useState([defaultPath]);
  const [activePath, setActivePath] = useState(defaultPath);
  const [buffers, setBuffers] = useState({});
  const [dirtyMap, setDirtyMap] = useState({});
  const [sideTab, setSideTab] = useState('files'); // 'files' | 'templates' | 'runner' | 'docs'
  const [running, setRunning] = useState(false);
  const [argsText, setArgsText] = useState('');
  const [stdinText, setStdinText] = useState('');
  const [outputLines, setOutputLines] = useState([]);
  const [errorInfo, setErrorInfo] = useState({ line: null, msg: '' });
  const [showNewClass, setShowNewClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [health, setHealth] = useState(null);
  const lastHealthKeyRef = useRef('');

  useEffect(() => {
    const syncHealth = async (overrideUrl = '') => {
      const nextUrl = overrideUrl || loadBackendUrl() || '';
      const nextTok = loadBackendSession()?.token || '';
      const nextKey = `${nextUrl}|${nextTok}`;
      lastHealthKeyRef.current = nextKey;
      try {
        const res = await checkBackendHealth(nextUrl);
        setHealth(res);
      } catch {
        // ignore
      }
    };
    syncHealth();
    return subscribeBackendClient((evt) => {
      const nextUrl = evt?.url ?? loadBackendUrl();
      const nextTok = (evt?.session ?? loadBackendSession())?.token || '';
      if (`${nextUrl}|${nextTok}` !== lastHealthKeyRef.current) {
        syncHealth(nextUrl);
      }
    });
  }, []);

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
      setOutputLines((p) => [...p, { level: 'info', text: `[Saved] ${activePath}` }]);
    }
  };

  const handleCompileAndRun = async () => {
    let workingFs = fsTree;
    const wr = writeFile(fsTree, activePath, currentCode, { ensureParents: true });
    if (wr.ok) {
      workingFs = wr.fs;
      setFsTree(wr.fs);
      setDirtyMap((d) => ({ ...d, [activePath]: false }));
    }

    const javaFiles = flattenFiles(workingFs, projectDir, false)
      .filter((f) => f.relPath.endsWith('.java'))
      .map((f) => ({
        name: f.relPath,
        content: buffers[f.absPath] !== undefined ? buffers[f.absPath] : f.content,
      }));

    // Ensure active file is first so compiler & runner locate its main()
    const activeRel = activePath.startsWith(`${projectDir}/`)
      ? activePath.slice(projectDir.length + 1)
      : activePath.split('/').pop();
    javaFiles.sort((a, b) => (a.name === activeRel ? -1 : b.name === activeRel ? 1 : 0));

    const parsedArgs = argsText.trim() ? argsText.trim().match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)?.map((s) => s.replace(/^["']|["']$/g, '')) || [] : [];

    setRunning(true);
    setErrorInfo({ line: null, msg: '' });
    setOutputLines([{ level: 'info', text: `$ javac ${javaFiles.map((f) => f.name).join(' ')} && java ${activeRel.replace(/\.java$/, '').replace(/\//g, '.')}${parsedArgs.length ? ' ' + parsedArgs.join(' ') : ''}` }]);

    const res = await executeWithSandboxRunner({
      language: 'java',
      filename: activeRel,
      files: javaFiles,
      args: parsedArgs,
      stdin: stdinText,
    });

    if (res.stdout) {
      res.stdout.trimEnd().split('\n').forEach((l) => {
        setOutputLines((p) => [...p, { level: 'ok', text: l }]);
      });
    }
    if (res.stderr) {
      setErrorInfo({ line: res.errorLine, msg: res.stderr });
      res.stderr.trimEnd().split('\n').forEach((l) => {
        setOutputLines((p) => [...p, { level: 'error', text: l }]);
      });
    }
    if (!res.ok) {
      setOutputLines((p) => [...p, { level: 'error', text: `[Exited with code ${res.exitCode ?? 1}]` }]);
    } else if (!res.stdout && !res.stderr) {
      setOutputLines((p) => [...p, { level: 'info', text: '(Program exited with 0, no output)' }]);
    }
    setRunning(false);
  };

  const handleCreateClass = (e) => {
    e.preventDefault();
    const raw = newClassName.trim().replace(/[^a-zA-Z0-9_]/g, '');
    if (!raw) return;
    const className = raw.charAt(0).toUpperCase() + raw.slice(1);
    const fileName = `${className}.java`;
    const target = `${projectDir}/${fileName}`;
    const code = `public class ${className} {\n    public static void main(String[] args) {\n        System.out.println("Running ${className}");\n    }\n}\n`;
    const res = writeFile(fsTree, target, code, { ensureParents: true });
    if (res.ok) {
      setFsTree(res.fs);
      setBuffers((b) => ({ ...b, [target]: code }));
      loadFileIntoTab(target);
    }
    setNewClassName('');
    setShowNewClass(false);
  };

  const projectFiles = flattenFiles(fsTree, projectDir, false);
  const isReady = Boolean(health?.ok && health?.authenticated && health?.javacAvailable);

  return (
    <div className="kds-app">
      <div className="kds-banner">
        <span className={`kds-badge ${isReady ? 'ok' : 'warn'}`}>
          {isReady
            ? `Java Backend Connected (${health.javacVersion || health.osPlatform})`
            : health?.error || 'Java Editor Ready — Connect & Sign In under Runner Settings'}
        </span>
        <button type="button" className="kds-btn" onClick={() => setSideTab('runner')}>
          Runner Settings
        </button>
      </div>

      <div className="kds-toolbar">
        <button type="button" className="kds-btn run" onClick={handleCompileAndRun} disabled={running}>
          {running ? 'Compiling & Running...' : 'Compile & Run Java'}
        </button>
        <button type="button" className="kds-btn primary" onClick={handleSave}>
          Save {dirtyMap[activePath] ? '*' : ''}
        </button>
        <button type="button" className="kds-btn" onClick={() => setShowNewClass((v) => !v)}>
          + New Class (.java)
        </button>
        <button type="button" className="kds-btn" onClick={() => setOutputLines([])}>
          Clear Output
        </button>
      </div>

      {showNewClass && (
        <form onSubmit={handleCreateClass} className="kds-toolbar">
          <input
            className="kds-input"
            style={{ maxWidth: '220px' }}
            placeholder="ClassName (e.g. Calculator)"
            value={newClassName}
            onChange={(e) => setNewClassName(e.target.value)}
            autoFocus
          />
          <button type="submit" className="kds-btn primary">Create</button>
          <button type="button" className="kds-btn" onClick={() => setShowNewClass(false)}>Cancel</button>
        </form>
      )}

      <div className="kds-body">
        <aside className="kds-sidebar">
          <div className="kds-side-tabs">
            <button type="button" className={sideTab === 'files' ? 'active' : ''} onClick={() => setSideTab('files')}>Files</button>
            <button type="button" className={sideTab === 'templates' ? 'active' : ''} onClick={() => setSideTab('templates')}>Templates</button>
            <button type="button" className={sideTab === 'runner' ? 'active' : ''} onClick={() => setSideTab('runner')}>Runner</button>
            <button type="button" className={sideTab === 'docs' ? 'active' : ''} onClick={() => setSideTab('docs')}>Docs</button>
          </div>

          <div className="kds-side-content">
            {sideTab === 'files' && (
              <>
                <div style={{ fontSize: '10.5px', color: '#64748b', textTransform: 'uppercase' }}>
                  ~/Projects/JavaProject
                </div>
                {projectFiles.map((f) => (
                  <button
                    key={f.absPath}
                    type="button"
                    className={`kds-file-btn ${activePath === f.absPath ? 'active' : ''}`}
                    onClick={() => loadFileIntoTab(f.absPath)}
                  >
                    <span>{f.relPath}</span>
                  </button>
                ))}
              </>
            )}

            {sideTab === 'templates' &&
              JAVA_TEMPLATES.map((tpl) => (
                <div key={tpl.name} className="kds-card">
                  <strong>{tpl.name}</strong>
                  <button
                    type="button"
                    className="kds-btn primary"
                    onClick={() => {
                      const target = `${projectDir}/${tpl.file}`;
                      const res = writeFile(fsTree, target, tpl.code, { ensureParents: true });
                      if (res.ok) setFsTree(res.fs);
                      setBuffers((b) => ({ ...b, [target]: tpl.code }));
                      loadFileIntoTab(target);
                    }}
                  >
                    Load Template
                  </button>
                </div>
              ))}

            {sideTab === 'runner' && (
              <KaliJavaRunnerSettings compact onStatusChange={setHealth} />
            )}

            {sideTab === 'docs' &&
              JAVA_DOCS.map((d) => (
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
              language="java"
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
              <span>OPENJDK 21 OUTPUT</span>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <input
                  className="kds-input"
                  style={{ maxWidth: '160px', padding: '2px 6px', fontSize: '11px' }}
                  placeholder="CLI args (arg1 arg2)"
                  value={argsText}
                  onChange={(e) => setArgsText(e.target.value)}
                />
                <input
                  className="kds-input"
                  style={{ maxWidth: '160px', padding: '2px 6px', fontSize: '11px' }}
                  placeholder="Stdin (Scanner input)"
                  value={stdinText}
                  onChange={(e) => setStdinText(e.target.value)}
                />
              </div>
            </div>
            <div className="kds-output-log">
              {outputLines.length === 0 && (
                <div className="kds-line" style={{ color: '#64748b' }}>
                  Click &ldquo;Compile &amp; Run Java&rdquo; to compile and execute via an isolated Java sandbox.
                </div>
              )}
              {outputLines.map((l, i) => (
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

export default KaliJavaIDE;
