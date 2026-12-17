import React, { useState, useRef, useEffect, useCallback } from 'react';
import { HOME_DIR, flattenFiles, getNode, toDisplayPath, writeFile } from '../core/virtualFs';
import { executeCommand, getCompletions, ALL_COMMANDS, SIMULATED_PACKAGES } from '../core/terminalEngine';
import { verifyUserPassword, saveUserPassword, appendAuthLog } from '../core/userManager';
import { runPythonCode, runPipCommand } from '../core/pythonRuntime';
import { runNodeCode, runNpmCommand } from '../core/nodeRuntime';
import { runGitCli } from '../core/gitAdapter';
import { executeWithSandboxRunner, queryJavaBackendStatus } from '../core/javaRuntime';
import { executePsqlInput, executeSql, formatAsciiTable, exportDatabaseAsSqlDump } from '../core/dbRuntime';
import {
  checkBackendHealth,
  loadBackendSession,
  loadBackendUrl,
  loginBackendSession,
  logoutBackendSession,
  requestWsTicket,
  saveBackendUrl,
  subscribeBackendClient,
} from '../core/kaliBackendClient';
import './KaliTerminal.css';

const DEFAULT_SHELL_CATALOG = [
  { id: 'bash', label: 'Bash', command: 'bash' },
  { id: 'zsh', label: 'Zsh', command: 'zsh' },
  { id: 'python3', label: 'Python 3 REPL', command: 'python3' },
  { id: 'node', label: 'Node.js REPL', command: 'node' },
  { id: 'psql', label: 'PostgreSQL psql', command: 'psql' },
  { id: 'mysql', label: 'MySQL Client', command: 'mysql' },
  { id: 'jshell', label: 'Java JShell', command: 'jshell' },
  { id: 'sudo-bash', label: 'Root Bash (sudo -i)', command: 'sudo -i' },
];

function createRemoteTab(idx, shellId = 'bash') {
  return {
    id: `rtab-${Date.now()}-${idx}`,
    shellId,
    activeShell: shellId,
    user: shellId === 'sudo-bash' ? 'root' : 'krishna',
    status: 'disconnected', // disconnected | connecting | connected | error
    lines: [`[${shellId}] Ready — click Connect or press Enter after signing in.`],
    input: '',
    history: [],
    historyIdx: -1,
  };
}

const TERMINAL_THEMES = {
  'kali-dark': { name: 'Kali Dark', bg: '#0c0e12', fg: '#e5e7eb', cursor: '#26a269' },
  matrix: { name: 'Matrix Green', bg: '#040a05', fg: '#a7f3d0', cursor: '#22c55e' },
  solarized: { name: 'Solarized Dark', bg: '#002b36', fg: '#93a1a1', cursor: '#2aa198' },
  amber: { name: 'Amber Phosphor', bg: '#120d05', fg: '#fde68a', cursor: '#f59e0b' },
};

function formatPromptDir(cwd, activeHome) {
  if (cwd === activeHome) return '~';
  if (activeHome && cwd.startsWith(`${activeHome}/`)) {
    return `~/${cwd.slice(activeHome.length + 1)}`;
  }
  return toDisplayPath(cwd);
}

function createTab(idx, initialHistory = ['whoami', 'kali-help']) {
  return {
    id: `tab-${Date.now()}-${idx}`,
    title: 'krishna@kali: ~',
    cwd: HOME_DIR,
    sessionStack: [{ user: 'krishna', home: HOME_DIR, prevCwd: HOME_DIR }],
    sudoCachedUntil: 0,
    authPrompt: null, // { type: 'sudo'|'su'|'passwd', ... }
    authInput: '',
    input: '',
    history: initialHistory,
    historyIdx: -1,
    suggestions: [],
    nanoMode: null,
    psqlMode: null, // { database, username, buffer }
    aptProgress: null,
    lines: [],
  };
}

const KaliTerminal = ({ fsTree, setFsTree, terminalFontSize = 13, openApp, initialCommand = '', externalOutput = null, onCloseWindow }) => {
  const initialBashHistory = (() => {
    const node = getNode(fsTree, `${HOME_DIR}/.bash_history`);
    if (node && node.type === 'file' && node.content.trim()) {
      return node.content.split('\n').map((s) => s.trim()).filter(Boolean).slice(-100);
    }
    return ['whoami', 'kali-help'];
  })();

  const [tabs, setTabs] = useState(() => [createTab(1, initialBashHistory)]);
  const [activeTabId, setActiveTabId] = useState(null);
  const [installedPkgs, setInstalledPkgs] = useState({});
  const [openDrop, setOpenDrop] = useState(null); // 'file' | 'actions' | 'prefs' | 'help' | null
  const [termTheme, setTermTheme] = useState('kali-dark');
  const [fontSizeOverride, setFontSizeOverride] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);

  // Live Backend Multi-Tab Shell PTY State (replaces single hardcoded ws://localhost:8080)
  const [mode, setMode] = useState('sandbox'); // 'sandbox' | 'remote'
  const [backendUrlInput, setBackendUrlInput] = useState(() => loadBackendUrl());
  const [backendHealth, setBackendHealth] = useState(null);
  const [backendSession, setBackendSession] = useState(() => loadBackendSession());
  const [loginUser, setLoginUser] = useState('krishna');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [selectedShellId, setSelectedShellId] = useState('bash');
  const [remoteTabs, setRemoteTabs] = useState(() => [createRemoteTab(1, 'bash')]);
  const [activeRemoteTabId, setActiveRemoteTabId] = useState(null);
  const wsSocketsRef = useRef({}); // remoteTabId -> WebSocket

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const authInputRef = useRef(null);
  const ranInitialRef = useRef(false);
  const lastExtKeyRef = useRef(null);
  const fsTreeRef = useRef(fsTree);
  fsTreeRef.current = fsTree;

  useEffect(() => {
    if (externalOutput && externalOutput.key && externalOutput.key !== lastExtKeyRef.current && tabs[0]) {
      lastExtKeyRef.current = externalOutput.key;
      const targetId = activeTabId || tabs[0].id;
      setTabs((prev) =>
        prev.map((t) =>
          t.id === targetId
            ? { ...t, lines: [...t.lines, ...(externalOutput.lines || [])] }
            : t
        )
      );
    }
  }, [externalOutput, activeTabId, tabs]);

  const effectiveFontSize = fontSizeOverride ?? terminalFontSize;
  const activeTheme = TERMINAL_THEMES[termTheme] || TERMINAL_THEMES['kali-dark'];
  const currentTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const currentRemoteTab = remoteTabs.find((t) => t.id === activeRemoteTabId) || remoteTabs[0];
  const currentSession = currentTab?.sessionStack?.[currentTab.sessionStack.length - 1] || {
    user: 'krishna',
    home: HOME_DIR,
    prevCwd: HOME_DIR,
  };

  useEffect(() => {
    if (!activeTabId && tabs[0]) {
      setActiveTabId(tabs[0].id);
    }
  }, [activeTabId, tabs]);

  useEffect(() => {
    if (!activeRemoteTabId && remoteTabs[0]) {
      setActiveRemoteTabId(remoteTabs[0].id);
    }
  }, [activeRemoteTabId, remoteTabs]);

  const lastCheckedKeyRef = useRef('');

  const refreshHealth = useCallback(async (overrideUrl = '') => {
    const effectiveUrl = (overrideUrl || loadBackendUrl() || '').trim();
    const curTok = loadBackendSession()?.token || '';
    lastCheckedKeyRef.current = `${effectiveUrl}|${curTok}`;
    const h = await checkBackendHealth(effectiveUrl);
    setBackendHealth(h);
    setBackendSession(loadBackendSession());
    if (h?.shells?.length) {
      const firstAvail = h.shells.find((s) => s.available);
      if (firstAvail) {
        setSelectedShellId((prev) => {
          const curFound = h.shells.find((s) => s.id === prev);
          return curFound?.available ? prev : firstAvail.id;
        });
      }
    }
    return h;
  }, []);

  useEffect(() => {
    refreshHealth();
    return subscribeBackendClient((evt) => {
      const nextUrl = evt?.url ?? loadBackendUrl();
      const nextSess = evt?.session ?? loadBackendSession();
      setBackendUrlInput(nextUrl);
      setBackendSession(nextSess);
      if (!nextSess?.token) {
        Object.values(wsSocketsRef.current).forEach((ws) => {
          try {
            ws.close();
          } catch {
            // ignore
          }
        });
      }
      const nextKey = `${nextUrl}|${nextSess?.token || ''}`;
      if (nextKey !== lastCheckedKeyRef.current) {
        refreshHealth(nextUrl);
      }
    });
  }, [refreshHealth]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [currentTab?.lines, currentTab?.aptProgress, currentTab?.authPrompt, currentRemoteTab?.lines]);

  useEffect(() => {
    const socketsMap = wsSocketsRef.current;
    return () => {
      Object.values(socketsMap).forEach((ws) => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      });
    };
  }, []);

  const updateTab = useCallback((tabId, updater) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
  }, []);

  const persistBashHistory = useCallback(
    (nextTree, historyArr, userHome = HOME_DIR) => {
      const target = `${userHome}/.bash_history`;
      const content = historyArr.slice(-150).join('\n') + '\n';
      const wr = writeFile(nextTree, target, content, { owner: userHome === '/root' ? 'root' : 'krishna' });
      return wr.ok ? wr.fs : nextTree;
    },
    []
  );

  const runAptSimulation = useCallback(
    (tabId, job) => {
      const steps =
        job.sub === 'update'
          ? [
              'Hit:1 http://http.kali.org/kali kali-rolling InRelease [Simulated Catalog]',
              'Reading package lists... Done',
              'All catalog packages are up to date. (Connect Remote Kali PTY for real apt mirrors)',
            ]
          : job.sub === 'upgrade'
          ? [
              'Calculating upgrade... Done',
              '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.',
            ]
          : job.sub === 'install'
          ? [
              'Reading package lists... Done',
              `The following NEW simulated package will be installed: ${job.pkg}`,
              `Unpacking ${job.pkg} (simulated catalog)...`,
              `Setting up ${job.pkg} (kali-rolling)... Done`,
            ]
          : [
              `Removing ${job.pkg} (simulated)...`,
              `Purging configuration files for ${job.pkg}... Done`,
            ];

      let pct = 12;
      updateTab(tabId, (t) => ({
        ...t,
        aptProgress: { pct, label: `Progress: [${'='.repeat(2)}${' '.repeat(18)}] ${pct}%` },
      }));

      const interval = setInterval(() => {
        pct = Math.min(100, pct + 22);
        const filled = Math.round((pct / 100) * 20);
        updateTab(tabId, (t) => ({
          ...t,
          aptProgress: { pct, label: `Progress: [${'='.repeat(filled)}${' '.repeat(20 - filled)}] ${pct}%` },
        }));
        if (pct >= 100) {
          clearInterval(interval);
          if (job.sub === 'install' && job.pkg) {
            setInstalledPkgs((prev) => ({
              ...prev,
              [job.pkg]: { version: '2026.1-sim', size: '4.2 MB', desc: 'Simulated Kali catalog package' },
            }));
          }
          updateTab(tabId, (t) => ({
            ...t,
            aptProgress: null,
            lines: [
              ...t.lines,
              ...steps.map((s) => ({ type: 'output', text: s, color: s.includes('Done') ? 'green' : 'white' })),
            ],
          }));
        }
      }, 170);
    },
    [updateTab]
  );

  const runRuntimeAsyncJob = useCallback(
    async (tabId, job, tabCwd) => {
      updateTab(tabId, (t) => ({
        ...t,
        aptProgress: { pct: 50, label: `Running ${job.type} runtime adapter...` },
      }));

      try {
        const latestFs = fsTreeRef.current;
        if (job.type === 'python') {
          const res = await runPythonCode({
            code: job.code,
            fsTree: latestFs,
            cwd: tabCwd,
          });
          if (res.nextFs) setFsTree(res.nextFs);
          const outLines = [];
          if (res.stdout) res.stdout.trimEnd().split('\n').forEach((l) => outLines.push({ type: 'output', text: l, color: 'green' }));
          if (res.stderr) res.stderr.trimEnd().split('\n').forEach((l) => outLines.push({ type: 'output', text: l, color: 'red' }));
          if (!res.stdout && !res.stderr && res.error) outLines.push({ type: 'output', text: res.error, color: 'red' });
          updateTab(tabId, (t) => ({ ...t, aptProgress: null, lines: [...t.lines, ...outLines] }));
          return;
        }

        if (job.type === 'pip') {
          const res = await runPipCommand(job.args);
          updateTab(tabId, (t) => ({
            ...t,
            aptProgress: null,
            lines: [...t.lines, ...res.lines.map((l) => ({ type: 'output', text: l, color: res.ok ? 'cyan' : 'red' }))],
          }));
          return;
        }

        if (job.type === 'node') {
          const res = await runNodeCode({
            code: job.code,
            filePath: job.filePath || '',
            cwd: tabCwd,
            fsTree: latestFs,
            args: job.args || [],
          });
          if (res.nextFs) setFsTree(res.nextFs);
          const outLines = res.logs.map((l) => ({
            type: 'output',
            text: l.text,
            color: l.level === 'error' ? 'red' : l.level === 'warn' ? 'yellow' : 'green',
          }));
          updateTab(tabId, (t) => ({ ...t, aptProgress: null, lines: [...t.lines, ...outLines] }));
          return;
        }

        if (job.type === 'npm') {
          const res = await runNpmCommand(job.args, { cwd: tabCwd, fsTree: latestFs });
          if (res.nextFs) setFsTree(res.nextFs);
          updateTab(tabId, (t) => ({
            ...t,
            aptProgress: null,
            lines: [...t.lines, ...res.lines.map((l) => ({ type: 'output', text: l, color: res.ok ? 'cyan' : 'red' }))],
          }));
          return;
        }

        if (job.type === 'npx') {
          const targetPkg = job.args?.[0];
          const res = targetPkg
            ? await runNodeCode({
                code: `const pkg = await import("https://esm.sh/${targetPkg}"); console.log("Loaded ${targetPkg} exports:", Object.keys(pkg));`,
                cwd: tabCwd,
                fsTree: latestFs,
              })
            : { ok: false, logs: [{ level: 'error', text: 'Usage: npx <browser-esm-package>' }] };
          updateTab(tabId, (t) => ({
            ...t,
            aptProgress: null,
            lines: [...t.lines, ...res.logs.map((l) => ({ type: 'output', text: l.text, color: l.level === 'error' ? 'red' : 'cyan' }))],
          }));
          return;
        }

        if (job.type === 'java-version') {
          const info = await queryJavaBackendStatus();
          const outLines = [];
          if (!info.ok) {
            outLines.push({ type: 'output', text: info.error || 'Java 21 backend unavailable', color: 'red' });
          } else if (job.mode === 'which') {
            (job.targets || []).forEach((t) => {
              if (t === 'java') outLines.push({ type: 'output', text: info.java?.path || '/usr/bin/java', color: 'green' });
              else if (t === 'javac') outLines.push({ type: 'output', text: info.javac?.path || '/usr/bin/javac', color: 'green' });
              else outLines.push({ type: 'output', text: `/usr/bin/${t}`, color: 'white' });
            });
            if (info.javaHome) outLines.push({ type: 'output', text: `JAVA_HOME=${info.javaHome}`, color: 'cyan' });
          } else if (job.mode === 'javac') {
            outLines.push({ type: 'output', text: info.javacVersion || 'javac 21', color: 'green' });
          } else {
            (info.javaVersion || 'openjdk version "21"').split('\n').forEach((l) => outLines.push({ type: 'output', text: l, color: 'green' }));
          }
          updateTab(tabId, (t) => ({ ...t, aptProgress: null, lines: [...t.lines, ...outLines] }));
          return;
        }

        if (job.type === 'javac' || job.type === 'java') {
          const projectDir = job.cwd || tabCwd || HOME_DIR;
          const allProjectJava = flattenFiles(latestFs, projectDir, false)
            .filter((f) => f.relPath.endsWith('.java'))
            .map((f) => ({ name: f.relPath, absPath: f.absPath, content: f.content }));

          const entryRel = job.filePath.startsWith(`${projectDir}/`)
            ? job.filePath.slice(projectDir.length + 1)
            : job.filePath.split('/').pop();

          allProjectJava.sort((a, b) => (a.name === entryRel ? -1 : b.name === entryRel ? 1 : 0));
          const filesPayload = allProjectJava.length > 0
            ? allProjectJava.map(({ name, content }) => ({ name, content }))
            : [{ name: entryRel, content: job.code }];

          const res = await executeWithSandboxRunner({
            language: 'java',
            filename: entryRel,
            files: filesPayload,
            args: job.args || [],
            compileOnly: job.type === 'javac',
          });
          const outLines = [];
          if (job.type === 'javac' && res.ok) {
            outLines.push({ type: 'output', text: `Compiled ${filesPayload.length} source file(s) with OpenJDK 21 (exit code 0).`, color: 'green' });
          } else {
            if (res.compileError) {
              res.compileError.trimEnd().split('\n').forEach((l) => outLines.push({ type: 'output', text: l, color: 'red' }));
            }
            if (res.stdout) {
              res.stdout.trimEnd().split('\n').forEach((l) => outLines.push({ type: 'output', text: l, color: 'green' }));
            }
            if (res.stderr && res.stderr !== res.compileError) {
              res.stderr.trimEnd().split('\n').forEach((l) => outLines.push({ type: 'output', text: l, color: 'red' }));
            }
            if (!res.ok) {
              outLines.push({ type: 'output', text: `[Process exited with code ${res.exitCode ?? 1}]`, color: 'yellow' });
            }
          }
          if (outLines.length === 0) {
            outLines.push({ type: 'output', text: '(program exited with 0, no output)', color: 'muted' });
          }
          updateTab(tabId, (t) => ({ ...t, aptProgress: null, lines: [...t.lines, ...outLines] }));
          return;
        }

        if (job.type === 'git') {
          const res = await runGitCli(job.args, { cwd: tabCwd, fsTree: latestFs });
          if (res.nextFs) setFsTree(res.nextFs);
          updateTab(tabId, (t) => ({
            ...t,
            aptProgress: null,
            lines: [...t.lines, ...res.lines.map((l) => ({ type: 'output', text: l, color: res.ok ? 'white' : 'red' }))],
          }));
          return;
        }

        if (job.type === 'psql-exec') {
          const res = await executeSql(job.command, { database: job.database });
          const outLines = [];
          if (!res.ok) {
            outLines.push({ type: 'output', text: `ERROR:  ${res.error}`, color: 'red' });
          } else {
            for (const r of res.results) {
              if (r.fields?.length) {
                formatAsciiTable(r.fields, r.rows).forEach((l) => outLines.push({ type: 'output', text: l, color: 'green' }));
              } else if (r.notice) {
                outLines.push({ type: 'output', text: r.notice, color: 'cyan' });
              }
            }
          }
          updateTab(tabId, (t) => ({ ...t, aptProgress: null, lines: [...t.lines, ...outLines] }));
          return;
        }

        if (job.type === 'pg_dump') {
          const dump = await exportDatabaseAsSqlDump(job.database);
          updateTab(tabId, (t) => ({
            ...t,
            aptProgress: null,
            lines: [
              ...t.lines,
              ...dump.split('\n').map((l) => ({ type: 'output', text: l, color: 'white' })),
            ],
          }));
          return;
        }
      } catch (err) {
        updateTab(tabId, (t) => ({
          ...t,
          aptProgress: null,
          lines: [...t.lines, { type: 'output', text: err?.message || String(err), color: 'red' }],
        }));
      }
    },
    [setFsTree, updateTab]
  );

  const updateRemoteTab = useCallback((rTabId, updater) => {
    setRemoteTabs((prev) => prev.map((t) => (t.id === rTabId ? updater(t) : t)));
  }, []);

  const connectRemoteTabPty = useCallback(
    async (rTabId, shellToUse) => {
      const targetTab = remoteTabs.find((t) => t.id === rTabId) || currentRemoteTab;
      const chosenShell = shellToUse || targetTab?.shellId || selectedShellId;
      const existingWs = wsSocketsRef.current[rTabId];
      if (existingWs) {
        try {
          existingWs.close();
        } catch {
          // ignore
        }
        delete wsSocketsRef.current[rTabId];
      }

      updateRemoteTab(rTabId, (t) => ({
        ...t,
        shellId: chosenShell,
        activeShell: chosenShell,
        status: 'connecting',
        lines: [...t.lines, `[Auth] Requesting single-use WebSocket ticket for '${chosenShell}'...`],
      }));

      const ticketRes = await requestWsTicket(chosenShell);
      if (!ticketRes.ok) {
        setBackendSession(loadBackendSession());
        updateRemoteTab(rTabId, (t) => ({
          ...t,
          status: 'error',
          lines: [...t.lines, `[Auth Error] ${ticketRes.error}`],
        }));
        return;
      }

      try {
        const ws = new WebSocket(ticketRes.wsUrl);
        wsSocketsRef.current[rTabId] = ws;
        ws.onopen = () => {
          updateRemoteTab(rTabId, (t) => ({
            ...t,
            status: 'connected',
            lines: [...t.lines, `[Connected] Shell '${chosenShell}' active (Ctrl+C interrupt, Ctrl+D EOF, Ctrl+L clear).`],
          }));
          ws.send(JSON.stringify({ type: 'resize', cols: 110, rows: 32 }));
        };
        ws.onmessage = (ev) => {
          let payloadText = String(ev.data || '');
          try {
            const parsed = JSON.parse(payloadText);
            if (parsed.type === 'meta') {
              updateRemoteTab(rTabId, (t) => ({
                ...t,
                activeShell: parsed.shell || t.activeShell,
                user: parsed.user || t.user,
              }));
              return;
            }
            if (parsed.type === 'error') {
              updateRemoteTab(rTabId, (t) => ({
                ...t,
                status: 'error',
                lines: [...t.lines, `[Shell Error] ${parsed.data}`],
              }));
              return;
            }
            if (parsed.type === 'output' && typeof parsed.data === 'string') {
              payloadText = parsed.data;
            }
          } catch {
            // raw stream text
          }
          // eslint-disable-next-line no-control-regex
          const cleaned = payloadText.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '');
          updateRemoteTab(rTabId, (t) => ({
            ...t,
            lines: [...t.lines.slice(-450), ...cleaned.split(/\r?\n/)],
          }));
        };
        ws.onerror = () => {
          updateRemoteTab(rTabId, (t) => ({
            ...t,
            status: 'error',
            lines: [
              ...t.lines,
              `[Connection Failed] Could not reach WebSocket PTY at ${loadBackendUrl() || '(unconfigured)'}.`,
            ],
          }));
        };
        ws.onclose = () => {
          delete wsSocketsRef.current[rTabId];
          updateRemoteTab(rTabId, (t) => ({
            ...t,
            status: t.status === 'error' ? 'error' : 'disconnected',
            lines: [...t.lines, `[Session terminated: ${t.activeShell}]`],
          }));
        };
      } catch (err) {
        updateRemoteTab(rTabId, (t) => ({
          ...t,
          status: 'error',
          lines: [...t.lines, `[WebSocket Error] ${err?.message || String(err)}`],
        }));
      }
    },
    [currentRemoteTab, remoteTabs, selectedShellId, updateRemoteTab]
  );

  const handleExecute = useCallback(
    async (tabId, cmdStr, forceSudoAuth = false) => {
      const tab = tabs.find((t) => t.id === tabId) || tabs[0];
      if (!tab) return;

      // Interactive psql REPL handling
      if (tab.psqlMode) {
        const psqlPrompt = `${tab.psqlMode.database}${tab.psqlMode.buffer ? '-#' : '=# '} ${cmdStr}`;
        const combined = tab.psqlMode.buffer ? `${tab.psqlMode.buffer}\n${cmdStr}` : cmdStr;
        const trimmedSql = combined.trim();
        updateTab(tabId, (t) => ({
          ...t,
          input: '',
          lines: [...t.lines, { type: 'output', text: psqlPrompt, color: 'cyan' }],
        }));

        if (!trimmedSql) return;
        const needsMore = !trimmedSql.startsWith('\\') && !trimmedSql.endsWith(';');
        if (needsMore) {
          updateTab(tabId, (t) => ({ ...t, psqlMode: { ...t.psqlMode, buffer: combined } }));
          return;
        }

        const res = await executePsqlInput(trimmedSql, {
          database: tab.psqlMode.database,
          username: tab.psqlMode.username,
        });
        if (res.quit) {
          updateTab(tabId, (t) => ({
            ...t,
            psqlMode: null,
            lines: [...t.lines, { type: 'output', text: 'Exited psql.', color: 'muted' }],
          }));
          return;
        }
        updateTab(tabId, (t) => ({
          ...t,
          psqlMode: {
            database: res.nextDatabase || t.psqlMode.database,
            username: t.psqlMode.username,
            buffer: '',
          },
          lines: [
            ...t.lines,
            ...res.lines.map((l) => ({ type: 'output', text: l, color: res.ok ? 'white' : 'red' })),
          ],
        }));
        return;
      }

      const trimmed = cmdStr.trim();
      const sess = tab.sessionStack?.[tab.sessionStack.length - 1] || { user: 'krishna', home: HOME_DIR };
      const isRoot = sess.user === 'root';
      const promptHeader = `┌──(${sess.user}㉿kali)-[${formatPromptDir(tab.cwd, sess.home)}]`;
      const promptLine = `└─${isRoot ? '#' : '$'} ${cmdStr}`;

      const sudoAuthenticated = forceSudoAuth || isRoot || Date.now() < (tab.sudoCachedUntil || 0);

      const result = executeCommand(cmdStr, {
        cwd: tab.cwd,
        fsTree: fsTreeRef.current,
        historyList: tab.history,
        installedPackages: {
          ...SIMULATED_PACKAGES,
          ...installedPkgs,
        },
        openApp,
        activeUser: sess.user,
        activeHome: sess.home,
        sudoAuthenticated,
      });

      const nextHistory = trimmed ? [...tab.history, trimmed] : tab.history;

      if (result.authPrompt) {
        updateTab(tabId, (t) => ({
          ...t,
          input: '',
          history: nextHistory,
          historyIdx: -1,
          suggestions: [],
          authPrompt: result.authPrompt,
          authInput: '',
          lines: [
            ...t.lines,
            { type: 'prompt-top', text: promptHeader, isRoot },
            { type: 'prompt-cmd', text: promptLine, isRoot },
          ],
        }));
        setTimeout(() => authInputRef.current?.focus(), 20);
        return;
      }

      if (result.action === 'clear') {
        updateTab(tabId, (t) => ({ ...t, lines: [], input: '', history: nextHistory, historyIdx: -1 }));
        return;
      }

      if (result.action === 'open-remote-shell' && result.shellId) {
        updateTab(tabId, (t) => ({ ...t, input: '', history: nextHistory, historyIdx: -1 }));
        setSelectedShellId(result.shellId);
        setMode('remote');
        const nextRTab = createRemoteTab(remoteTabs.length + 1, result.shellId);
        setRemoteTabs((prev) => [...prev, nextRTab]);
        setActiveRemoteTabId(nextRTab.id);
        setTimeout(() => connectRemoteTabPty(nextRTab.id, result.shellId), 20);
        return;
      }

      if (result.action === 'exit') {
        if (tab.sessionStack.length > 1) {
          const prevStack = tab.sessionStack.slice(0, -1);
          const parentSess = prevStack[prevStack.length - 1];
          const restoredCwd = parentSess.home || HOME_DIR;
          updateTab(tabId, (t) => ({
            ...t,
            sessionStack: prevStack,
            cwd: restoredCwd,
            sudoCachedUntil: 0,
            title: `${parentSess.user}@kali: ${formatPromptDir(restoredCwd, parentSess.home)}`,
            input: '',
            history: nextHistory,
            historyIdx: -1,
            lines: [
              ...t.lines,
              { type: 'prompt-top', text: promptHeader, isRoot },
              { type: 'prompt-cmd', text: promptLine, isRoot },
              ...(result.lines || []).map((l) => ({ type: 'output', text: l.text, color: l.color })),
            ],
          }));
          if (result.newFs) setFsTree(result.newFs);
          return;
        }
        if (tabs.length > 1) {
          setTabs((prev) => {
            const remaining = prev.filter((t) => t.id !== tabId);
            if (activeTabId === tabId && remaining[0]) setActiveTabId(remaining[0].id);
            return remaining;
          });
        } else if (onCloseWindow) {
          onCloseWindow();
        }
        return;
      }

      if (result.switchUser) {
        const nextCwd = result.newCwd || tab.cwd;
        const nextHome = result.newHome || (result.switchUser === 'root' ? '/root' : `/home/${result.switchUser}`);
        const newStack = [...tab.sessionStack, { user: result.switchUser, home: nextHome, prevCwd: tab.cwd }];
        updateTab(tabId, (t) => ({
          ...t,
          sessionStack: newStack,
          cwd: nextCwd,
          title: `${result.switchUser}@kali: ${formatPromptDir(nextCwd, nextHome)}`,
          input: '',
          history: nextHistory,
          historyIdx: -1,
          suggestions: [],
          lines: [
            ...t.lines,
            { type: 'prompt-top', text: promptHeader, isRoot },
            { type: 'prompt-cmd', text: promptLine, isRoot },
            ...(result.lines || []).map((l) => ({ type: 'output', text: l.text, color: l.color })),
          ],
        }));
        if (result.newFs) setFsTree(result.newFs);
        return;
      }

      let updatedFs = result.newFs || fsTreeRef.current;
      if (trimmed) {
        updatedFs = persistBashHistory(updatedFs, nextHistory, sess.home);
      }
      if (updatedFs !== fsTreeRef.current) {
        setFsTree(updatedFs);
      }

      const nextCwd = result.newCwd || tab.cwd;
      const newLines = [
        ...tab.lines,
        { type: 'prompt-top', text: promptHeader, isRoot },
        { type: 'prompt-cmd', text: promptLine, isRoot },
        ...(result.lines || []).map((l) => ({ type: 'output', text: l.text, color: l.color })),
      ];

      updateTab(tabId, (t) => ({
        ...t,
        cwd: nextCwd,
        title: `${sess.user}@kali: ${formatPromptDir(nextCwd, sess.home)}`,
        input: '',
        history: nextHistory,
        historyIdx: -1,
        suggestions: [],
        nanoMode: result.action === 'nano' ? result.nanoFile : null,
        psqlMode: result.enterPsql ? { ...result.enterPsql, buffer: '' } : t.psqlMode,
        lines: newLines,
      }));

      if (result.asyncJob) {
        if (result.asyncJob.type === 'apt') {
          runAptSimulation(tabId, result.asyncJob);
        } else {
          runRuntimeAsyncJob(tabId, result.asyncJob, nextCwd);
        }
      }
    },
    [tabs, activeTabId, installedPkgs, openApp, updateTab, setFsTree, onCloseWindow, runAptSimulation, runRuntimeAsyncJob, persistBashHistory, connectRemoteTabPty, remoteTabs.length]
  );

  const handleAuthSubmit = (e) => {
    if (e.key !== 'Enter' || !currentTab?.authPrompt) return;
    e.preventDefault();
    const prompt = currentTab.authPrompt;
    const attempt = currentTab.authInput;

    if (prompt.type === 'passwd') {
      if (!attempt || attempt.length < 3) {
        updateTab(currentTab.id, (t) => ({
          ...t,
          authPrompt: null,
          authInput: '',
          lines: [...t.lines, { type: 'output', text: 'passwd: password too short (min 3 characters), unchanged.', color: 'red' }],
        }));
        return;
      }
      saveUserPassword(prompt.targetUser, attempt);
      const logged = appendAuthLog(fsTreeRef.current, `passwd: password changed for ${prompt.targetUser}`);
      setFsTree(logged);
      updateTab(currentTab.id, (t) => ({
        ...t,
        authPrompt: null,
        authInput: '',
        lines: [
          ...t.lines,
          { type: 'output', text: prompt.message, color: 'white' },
          { type: 'output', text: 'passwd: password updated successfully', color: 'green' },
        ],
      }));
      return;
    }

    const userToVerify = prompt.type === 'sudo' ? prompt.user : prompt.targetUser;
    const valid = verifyUserPassword(userToVerify, attempt);

    if (!valid) {
      const logged = appendAuthLog(fsTreeRef.current, `${prompt.type}: authentication failure for ${userToVerify}`);
      setFsTree(logged);
      updateTab(currentTab.id, (t) => ({
        ...t,
        authPrompt: null,
        authInput: '',
        lines: [
          ...t.lines,
          { type: 'output', text: `${prompt.message}`, color: 'white' },
          { type: 'output', text: `${prompt.type}: Sorry, authentication failed (default password is 'kali').`, color: 'red' },
        ],
      }));
      return;
    }

    if (prompt.type === 'sudo') {
      const tabId = currentTab.id;
      const pending = prompt.pendingCommand;
      updateTab(tabId, (t) => ({
        ...t,
        authPrompt: null,
        authInput: '',
        sudoCachedUntil: Date.now() + 5 * 60 * 1000,
        lines: [...t.lines, { type: 'output', text: `${prompt.message}********`, color: 'muted' }],
      }));
      setTimeout(() => {
        handleExecute(tabId, pending, true);
      }, 10);
      return;
    }

    if (prompt.type === 'su') {
      const nextHome = prompt.targetHome || (prompt.targetUser === 'root' ? '/root' : `/home/${prompt.targetUser}`);
      const nextCwd = prompt.loginShell ? nextHome : currentTab.cwd;
      const logged = appendAuthLog(fsTreeRef.current, `su: session opened for user ${prompt.targetUser} by ${currentSession.user}`);
      setFsTree(logged);
      updateTab(currentTab.id, (t) => ({
        ...t,
        authPrompt: null,
        authInput: '',
        sessionStack: [...t.sessionStack, { user: prompt.targetUser, home: nextHome, prevCwd: t.cwd }],
        cwd: nextCwd,
        title: `${prompt.targetUser}@kali: ${formatPromptDir(nextCwd, nextHome)}`,
        lines: [
          ...t.lines,
          { type: 'output', text: `${prompt.message}********`, color: 'muted' },
          { type: 'output', text: `Switched to ${prompt.targetUser}. Type "exit" to return.`, color: prompt.targetUser === 'root' ? 'red' : 'cyan' },
        ],
      }));
    }
  };

  useEffect(() => {
    if (initialCommand && !ranInitialRef.current && currentTab) {
      ranInitialRef.current = true;
      handleExecute(currentTab.id, initialCommand);
    }
  }, [initialCommand, currentTab, handleExecute]);

  const handleKeyDown = (e) => {
    if (!currentTab || currentTab.aptProgress) return;

    if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      updateTab(currentTab.id, (t) => ({ ...t, lines: [] }));
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      handleExecute(currentTab.id, currentTab.input);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (currentTab.history.length === 0) return;
      const nextIdx =
        currentTab.historyIdx === -1
          ? currentTab.history.length - 1
          : Math.max(0, currentTab.historyIdx - 1);
      updateTab(currentTab.id, (t) => ({
        ...t,
        historyIdx: nextIdx,
        input: t.history[nextIdx] || '',
      }));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (currentTab.historyIdx === -1) return;
      const nextIdx = currentTab.historyIdx + 1;
      if (nextIdx >= currentTab.history.length) {
        updateTab(currentTab.id, (t) => ({ ...t, historyIdx: -1, input: '' }));
      } else {
        updateTab(currentTab.id, (t) => ({
          ...t,
          historyIdx: nextIdx,
          input: t.history[nextIdx] || '',
        }));
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const { completed, suggestions } = getCompletions(currentTab.input, currentTab.cwd, fsTree);
      if (completed) {
        updateTab(currentTab.id, (t) => ({ ...t, input: completed, suggestions: [] }));
      } else {
        updateTab(currentTab.id, (t) => ({ ...t, suggestions }));
      }
    }
  };

  const handleNanoSave = () => {
    if (!currentTab?.nanoMode) return;
    const res = writeFile(fsTree, currentTab.nanoMode.path, currentTab.nanoMode.content, {
      owner: currentTab.nanoMode.owner || currentSession.user,
    });
    if (res.ok) {
      setFsTree(res.fs);
      updateTab(currentTab.id, (t) => ({
        ...t,
        nanoMode: null,
        lines: [...t.lines, { type: 'output', text: `[ Wrote ${currentTab.nanoMode.displayPath} ]`, color: 'green' }],
      }));
    } else {
      updateTab(currentTab.id, (t) => ({
        ...t,
        nanoMode: null,
        lines: [...t.lines, { type: 'output', text: res.error || 'Write failed', color: 'red' }],
      }));
    }
  };

  const addTab = () => {
    const newT = createTab(tabs.length + 1, initialBashHistory);
    setTabs((prev) => [...prev, newT]);
    setActiveTabId(newT.id);
  };

  const closeTab = (e, id) => {
    e.stopPropagation();
    if (tabs.length === 1) {
      if (onCloseWindow) onCloseWindow();
      return;
    }
    setTabs((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (activeTabId === id) setActiveTabId(next[0].id);
      return next;
    });
  };

  const handleContextAction = async (action) => {
    setContextMenu(null);
    if (action === 'copy') {
      const sel = window.getSelection()?.toString() || '';
      if (sel && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(sel);
        } catch {
          // ignore
        }
      }
    } else if (action === 'paste' && navigator.clipboard && currentTab) {
      try {
        const text = await navigator.clipboard.readText();
        updateTab(currentTab.id, (t) => ({ ...t, input: t.input + text.replace(/\r?\n/g, ' ') }));
      } catch {
        // ignore
      }
    } else if (action === 'clear' && currentTab) {
      updateTab(currentTab.id, (t) => ({ ...t, lines: [] }));
    } else if (action === 'newtab') {
      addTab();
    } else if (action === 'code' && openApp) {
      openApp('vscode');
    }
  };

  const handleBackendSignIn = async (e) => {
    e.preventDefault();
    setLoginError('');
    const checked = saveBackendUrl(backendUrlInput);
    if (!checked.valid) {
      setLoginError(checked.reason);
      return;
    }
    const res = await loginBackendSession(loginUser, loginPass, checked.url);
    if (!res.ok) {
      setLoginError(res.error || 'Authentication failed');
      return;
    }
    setLoginPass('');
    setBackendSession(res.session);
    const h = await refreshHealth(checked.url);
    if (currentRemoteTab && currentRemoteTab.status !== 'connected') {
      const targetShell = h?.shells?.find((s) => s.id === selectedShellId && s.available)?.id ||
        h?.shells?.find((s) => s.available)?.id ||
        selectedShellId;
      connectRemoteTabPty(currentRemoteTab.id, targetShell);
    }
  };

  const addRemoteTab = (shellOverride = null) => {
    const sh = shellOverride || selectedShellId || 'bash';
    const nextT = createRemoteTab(remoteTabs.length + 1, sh);
    setRemoteTabs((prev) => [...prev, nextT]);
    setActiveRemoteTabId(nextT.id);
    if (backendSession?.token) {
      setTimeout(() => connectRemoteTabPty(nextT.id, sh), 20);
    }
  };

  const closeRemoteTab = (e, rTabId) => {
    e.stopPropagation();
    const ws = wsSocketsRef.current[rTabId];
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
      delete wsSocketsRef.current[rTabId];
    }
    if (remoteTabs.length === 1) {
      const replacement = createRemoteTab(1, selectedShellId);
      setRemoteTabs([replacement]);
      setActiveRemoteTabId(replacement.id);
      return;
    }
    setRemoteTabs((prev) => {
      const next = prev.filter((t) => t.id !== rTabId);
      if (activeRemoteTabId === rTabId && next[0]) setActiveRemoteTabId(next[0].id);
      return next;
    });
  };

  const sendRemoteSignal = (rTabId, signalName) => {
    const ws = wsSocketsRef.current[rTabId];
    if (!ws || ws.readyState !== 1) return;
    ws.send(JSON.stringify({ type: 'signal', signal: signalName }));
  };

  const handleRemoteKeyDown = (e, tabObj) => {
    if (!tabObj) return;
    if (e.ctrlKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      sendRemoteSignal(tabObj.id, 'SIGINT');
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      sendRemoteSignal(tabObj.id, 'EOF');
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      updateRemoteTab(tabObj.id, (t) => ({ ...t, lines: [] }));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!tabObj.history.length) return;
      const nextIdx = tabObj.historyIdx === -1 ? tabObj.history.length - 1 : Math.max(0, tabObj.historyIdx - 1);
      updateRemoteTab(tabObj.id, (t) => ({ ...t, historyIdx: nextIdx, input: t.history[nextIdx] || '' }));
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (tabObj.historyIdx === -1) return;
      const nextIdx = tabObj.historyIdx + 1;
      if (nextIdx >= tabObj.history.length) {
        updateRemoteTab(tabObj.id, (t) => ({ ...t, historyIdx: -1, input: '' }));
      } else {
        updateRemoteTab(tabObj.id, (t) => ({ ...t, historyIdx: nextIdx, input: t.history[nextIdx] || '' }));
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const ws = wsSocketsRef.current[tabObj.id];
      if (!ws || ws.readyState !== 1) return;
      const lineToSend = tabObj.input;
      ws.send(JSON.stringify({ type: 'input', data: lineToSend + '\n' }));
      updateRemoteTab(tabObj.id, (t) => ({
        ...t,
        input: '',
        historyIdx: -1,
        history: lineToSend.trim() ? [...t.history, lineToSend] : t.history,
      }));
    }
  };

  const ghostSuggestion =
    currentTab?.input && !currentTab.input.includes(' ')
      ? ALL_COMMANDS.find((c) => c.startsWith(currentTab.input) && c !== currentTab.input)
      : null;

  const isRootActive = currentSession.user === 'root';

  return (
    <div
      className="qterm-wrap"
      style={{ fontSize: `${effectiveFontSize}px`, background: activeTheme.bg, color: activeTheme.fg }}
      onClick={() => {
        setOpenDrop(null);
        setContextMenu(null);
      }}
    >
      {/* Terminal Menu Bar */}
      <div className="qterm-menubar" onClick={(e) => e.stopPropagation()}>
        <div className="qterm-menu-item">
          <button type="button" onClick={() => setOpenDrop((d) => (d === 'file' ? null : 'file'))}>File</button>
          {openDrop === 'file' && (
            <div className="qterm-dropdown">
              <button type="button" onClick={() => { setOpenDrop(null); addTab(); }}>New Tab</button>
              <button type="button" onClick={() => { setOpenDrop(null); updateTab(currentTab.id, (t) => ({ ...t, lines: [] })); }}>Clear Scrollback</button>
              <button type="button" onClick={() => { setOpenDrop(null); if (onCloseWindow) onCloseWindow(); }}>Close Window</button>
            </div>
          )}
        </div>

        <div className="qterm-menu-item">
          <button type="button" onClick={() => setOpenDrop((d) => (d === 'actions' ? null : 'actions'))}>Actions</button>
          {openDrop === 'actions' && (
            <div className="qterm-dropdown">
              <button type="button" onClick={() => { setOpenDrop(null); handleExecute(currentTab.id, 'neofetch'); }}>Run neofetch</button>
              <button type="button" onClick={() => { setOpenDrop(null); handleExecute(currentTab.id, 'ls -la'); }}>Run ls -la</button>
              <button type="button" onClick={() => { setOpenDrop(null); handleExecute(currentTab.id, 'cat ~/kali.txt | head -n 30'); }}>Inspect ~/kali.txt</button>
              <button type="button" onClick={() => { setOpenDrop(null); handleExecute(currentTab.id, 'sudo whoami'); }}>Test sudo session</button>
            </div>
          )}
        </div>

        <div className="qterm-menu-item">
          <button type="button" onClick={() => setOpenDrop((d) => (d === 'prefs' ? null : 'prefs'))}>Preferences</button>
          {openDrop === 'prefs' && (
            <div className="qterm-dropdown">
              {Object.entries(TERMINAL_THEMES).map(([k, val]) => (
                <button key={k} type="button" onClick={() => { setTermTheme(k); setOpenDrop(null); }}>
                  {termTheme === k ? '● ' : '  '}Theme: {val.name}
                </button>
              ))}
              <button type="button" onClick={() => { setFontSizeOverride(Math.min(19, effectiveFontSize + 1)); setOpenDrop(null); }}>
                Increase Font ({effectiveFontSize + 1}px)
              </button>
              <button type="button" onClick={() => { setFontSizeOverride(Math.max(10, effectiveFontSize - 1)); setOpenDrop(null); }}>
                Decrease Font ({effectiveFontSize - 1}px)
              </button>
            </div>
          )}
        </div>

        <div className="qterm-menu-item">
          <button type="button" onClick={() => setOpenDrop((d) => (d === 'help' ? null : 'help'))}>Help</button>
          {openDrop === 'help' && (
            <div className="qterm-dropdown">
              <button type="button" onClick={() => { setOpenDrop(null); handleExecute(currentTab.id, 'kali-help'); }}>kali-help (Handbook)</button>
              <button type="button" onClick={() => { setOpenDrop(null); handleExecute(currentTab.id, 'help'); }}>Shell Commands</button>
            </div>
          )}
        </div>

        <div className="qterm-mode-switch">
          {/* Active Shell & Current User Indicator + Shell Selector */}
          <span className="qterm-shell-badge" title="Active Shell & Current User">
            {mode === 'remote'
              ? `${currentRemoteTab?.activeShell || selectedShellId} | ${currentRemoteTab?.user || backendSession?.username || 'guest'}`
              : `sandbox-zsh | ${currentSession.user}`}
          </span>

          <select
            className="qterm-shell-select"
            aria-label="Select terminal shell"
            value={mode === 'remote' ? (currentRemoteTab?.shellId || selectedShellId) : selectedShellId}
            onChange={(e) => {
              const nextShell = e.target.value;
              setSelectedShellId(nextShell);
              setMode('remote');
              if (currentRemoteTab) {
                if (backendSession?.token) {
                  connectRemoteTabPty(currentRemoteTab.id, nextShell);
                } else {
                  updateRemoteTab(currentRemoteTab.id, (t) => ({ ...t, shellId: nextShell, activeShell: nextShell }));
                }
              }
            }}
          >
            {(backendHealth?.shells?.length ? backendHealth.shells : DEFAULT_SHELL_CATALOG).map((sh) => (
              <option key={sh.id} value={sh.id} disabled={backendHealth?.shells?.length ? !sh.available : false}>
                {sh.label}
                {backendHealth?.shells?.length && !sh.available ? ' (Not Installed)' : ''}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={mode === 'sandbox' ? 'active' : ''}
            onClick={() => setMode('sandbox')}
            title="Browser VFS + Pyodide/Worker/Java Backend terminal"
          >
            Browser Sandbox
          </button>
          <button
            type="button"
            className={mode === 'remote' ? 'active' : ''}
            onClick={() => setMode('remote')}
            title="Open live shell PTY on connected Kali / local Windows backend"
          >
            Live Shell PTY {currentRemoteTab?.status === 'connected' ? '●' : ''}
          </button>
        </div>
      </div>

      {mode === 'remote' ? (
        <div className="qterm-remote-pane">
          <div className="qterm-remote-bar">
            <input
              type="text"
              value={backendUrlInput}
              onChange={(e) => setBackendUrlInput(e.target.value)}
              placeholder="http://127.0.0.1:8080"
              aria-label="Kali Backend URL"
            />
            <button type="button" onClick={() => { saveBackendUrl(backendUrlInput); refreshHealth(backendUrlInput); }}>
              Health Check
            </button>
            {currentRemoteTab?.status === 'connected' ? (
              <>
                <button type="button" onClick={() => sendRemoteSignal(currentRemoteTab.id, 'SIGINT')} title="Send Ctrl+C">
                  Ctrl+C
                </button>
                <button type="button" onClick={() => sendRemoteSignal(currentRemoteTab.id, 'EOF')} title="Send Ctrl+D">
                  Ctrl+D
                </button>
                <button
                  type="button"
                  className="disconnect"
                  onClick={() => wsSocketsRef.current[currentRemoteTab.id]?.close()}
                >
                  Terminate
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => currentRemoteTab && connectRemoteTabPty(currentRemoteTab.id, selectedShellId)}
                disabled={!backendSession?.token}
              >
                {currentRemoteTab?.status === 'connecting' ? 'Connecting...' : `Open ${selectedShellId}`}
              </button>
            )}
            {backendSession?.token && backendHealth?.authenticated && (
              <button
                type="button"
                className="disconnect"
                onClick={() => logoutBackendSession()}
                title="End authenticated Kali backend session"
              >
                Sign Out
              </button>
            )}
          </div>

          {(!backendSession?.token || !backendHealth?.authenticated) && (
            <form className="qterm-auth-bar" onSubmit={handleBackendSignIn}>
              <span>Backend Auth:</span>
              <input
                type="text"
                placeholder="Username (krishna)"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
              />
              <input
                type="password"
                placeholder="Backend Password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
              />
              <button type="submit">Sign In &amp; Issue Ticket</button>
              {loginError && <small className="qterm-auth-err">{loginError}</small>}
            </form>
          )}

          {/* Multi-tab bar for live PTY sessions */}
          <div className="qterm-tabs">
            {remoteTabs.map((rt) => (
              <div
                key={rt.id}
                className={`qterm-tab ${rt.id === currentRemoteTab?.id ? 'active' : ''}`}
                onClick={() => setActiveRemoteTabId(rt.id)}
                role="tab"
                aria-selected={rt.id === currentRemoteTab?.id}
              >
                <span>
                  {rt.user} • {rt.activeShell} {rt.status === 'connected' ? '●' : ''}
                </span>
                <button type="button" onClick={(e) => closeRemoteTab(e, rt.id)} aria-label="Close shell tab">×</button>
              </div>
            ))}
            <button type="button" className="qterm-add-tab" onClick={() => addRemoteTab(selectedShellId)} title="New Shell Tab">
              +
            </button>
          </div>

          <div className="qterm-body" ref={scrollRef} style={{ background: activeTheme.bg, color: activeTheme.fg }}>
            {(currentRemoteTab?.lines || []).map((l, i) => (
              <div key={i} className="qterm-line color-white">{l}</div>
            ))}
            {currentRemoteTab?.status === 'connected' && (
              <div className="qterm-prompt-bottom">
                <span className={currentRemoteTab.user === 'root' ? 'qp-red' : 'qp-green'}>
                  {currentRemoteTab.user}@{currentRemoteTab.activeShell}{currentRemoteTab.user === 'root' ? '#' : '$'}
                </span>
                <div className="qterm-input-wrap">
                  <input
                    type="text"
                    value={currentRemoteTab.input}
                    onChange={(e) => updateRemoteTab(currentRemoteTab.id, (t) => ({ ...t, input: e.target.value }))}
                    onKeyDown={(e) => handleRemoteKeyDown(e, currentRemoteTab)}
                    placeholder="Type interactive shell command (Ctrl+C, Ctrl+D, Up/Down history)..."
                    autoFocus
                  />
                  <span className="qterm-cursor" style={{ background: activeTheme.cursor }} aria-hidden="true" />
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Terminal Tab Bar */}
          <div className="qterm-tabs">
            {tabs.map((t, idx) => (
              <div
                key={t.id}
                className={`qterm-tab ${t.id === currentTab?.id ? 'active' : ''}`}
                onClick={() => setActiveTabId(t.id)}
                role="tab"
                aria-selected={t.id === currentTab?.id}
              >
                <span>{t.title || `zsh (${idx + 1})`}</span>
                <button type="button" onClick={(e) => closeTab(e, t.id)} aria-label="Close tab">×</button>
              </div>
            ))}
            <button type="button" className="qterm-add-tab" onClick={addTab} title="New Tab">+</button>
          </div>

          {/* Nano or Shell Body */}
          {currentTab?.nanoMode ? (
            <div className="qterm-nano">
              <div className="qterm-nano-hdr">
                <span>GNU nano 8.2</span>
                <span>{currentTab.nanoMode.displayPath}</span>
              </div>
              <textarea
                value={currentTab.nanoMode.content}
                onChange={(e) =>
                  updateTab(currentTab.id, (t) => ({
                    ...t,
                    nanoMode: { ...t.nanoMode, content: e.target.value },
                  }))
                }
                onKeyDown={(e) => {
                  if (e.ctrlKey && e.key.toLowerCase() === 'o') {
                    e.preventDefault();
                    handleNanoSave();
                  } else if (e.ctrlKey && e.key.toLowerCase() === 'x') {
                    e.preventDefault();
                    updateTab(currentTab.id, (t) => ({ ...t, nanoMode: null }));
                  }
                }}
                autoFocus
              />
              <div className="qterm-nano-bar">
                <button type="button" onClick={handleNanoSave}>^O Write Out</button>
                <button type="button" onClick={() => updateTab(currentTab.id, (t) => ({ ...t, nanoMode: null }))}>^X Exit</button>
              </div>
            </div>
          ) : (
            <div
              className="qterm-body"
              ref={scrollRef}
              style={{ background: activeTheme.bg, color: activeTheme.fg }}
              onClick={() => {
                if (!window.getSelection()?.toString()) {
                  if (currentTab?.authPrompt) authInputRef.current?.focus();
                  else inputRef.current?.focus();
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({ x: e.clientX, y: e.clientY });
              }}
            >
              {currentTab?.lines.map((entry, idx) => (
                <div
                  key={idx}
                  className={`qterm-line ${
                    entry.type === 'prompt-top' || entry.type === 'prompt-cmd'
                      ? entry.isRoot
                        ? 'color-red'
                        : 'color-cyan'
                      : `color-${entry.color || 'white'}`
                  }`}
                >
                  {entry.text}
                </div>
              ))}

              {currentTab?.aptProgress && (
                <div className="qterm-line color-cyan">{currentTab.aptProgress.label}</div>
              )}

              {currentTab?.suggestions?.length > 0 && (
                <div className="qterm-completions">
                  {currentTab.suggestions.slice(0, 20).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() =>
                        updateTab(currentTab.id, (t) => ({
                          ...t,
                          input: t.input.includes(' ') ? t.input.replace(/\S+$/, s) : s + ' ',
                          suggestions: [],
                        }))
                      }
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {!currentTab?.aptProgress && currentTab?.authPrompt && (
                <div className="qterm-prompt-bottom">
                  <span className="qp-yellow">{currentTab.authPrompt.message}</span>
                  <div className="qterm-input-wrap">
                    <input
                      ref={authInputRef}
                      type="password"
                      value={currentTab.authInput}
                      onChange={(e) =>
                        updateTab(currentTab.id, (t) => ({ ...t, authInput: e.target.value }))
                      }
                      onKeyDown={handleAuthSubmit}
                      autoComplete="off"
                      autoFocus
                      aria-label="Authentication password prompt"
                    />
                  </div>
                </div>
              )}

              {!currentTab?.aptProgress && !currentTab?.authPrompt && currentTab && (
                <div className="qterm-prompt-block">
                  {currentTab.psqlMode ? (
                    <div className="qterm-prompt-bottom">
                      <span className="qp-cyan" style={{ color: '#38bdf8', fontWeight: 700, whiteSpace: 'pre' }}>
                        {currentTab.psqlMode.database}{currentTab.psqlMode.buffer ? '-#' : '=#'}
                      </span>
                      <div className="qterm-input-wrap">
                        <input
                          ref={inputRef}
                          type="text"
                          value={currentTab.input}
                          onChange={(e) =>
                            updateTab(currentTab.id, (t) => ({ ...t, input: e.target.value, suggestions: [] }))
                          }
                          onKeyDown={handleKeyDown}
                          spellCheck={false}
                          autoCapitalize="off"
                          autoComplete="off"
                          autoFocus
                          aria-label="PostgreSQL psql prompt"
                        />
                        <span
                          className="qterm-cursor"
                          style={{ background: activeTheme.cursor }}
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="qterm-prompt-top">
                        <span className={isRootActive ? 'qp-red' : 'qp-blue'}>┌──(</span>
                        <span className={isRootActive ? 'qp-red' : 'qp-green'}>
                          {currentSession.user}㉿kali
                        </span>
                        <span className={isRootActive ? 'qp-red' : 'qp-blue'}>)-[</span>
                        <span className="qp-white">{formatPromptDir(currentTab.cwd, currentSession.home)}</span>
                        <span className={isRootActive ? 'qp-red' : 'qp-blue'}>]</span>
                      </div>
                      <div className="qterm-prompt-bottom">
                        <span className={isRootActive ? 'qp-red' : 'qp-blue'}>└─</span>
                        <span className={isRootActive ? 'qp-red' : 'qp-green'}>
                          {isRootActive ? '#' : '$'}
                        </span>
                        <div className="qterm-input-wrap">
                          {ghostSuggestion && <span className="qterm-ghost">{ghostSuggestion}</span>}
                          <input
                            ref={inputRef}
                            type="text"
                            value={currentTab.input}
                            onChange={(e) =>
                              updateTab(currentTab.id, (t) => ({ ...t, input: e.target.value, suggestions: [] }))
                            }
                            onKeyDown={handleKeyDown}
                            spellCheck={false}
                            autoCapitalize="off"
                            autoComplete="off"
                            autoFocus
                            aria-label="Kali Linux terminal prompt"
                          />
                          <span
                            className="qterm-cursor"
                            style={{ background: activeTheme.cursor }}
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {contextMenu && (
        <div
          className="qterm-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" onClick={() => handleContextAction('copy')}>Copy Selection</button>
          <button type="button" onClick={() => handleContextAction('paste')}>Paste</button>
          <button type="button" onClick={() => handleContextAction('newtab')}>New Tab</button>
          <button type="button" onClick={() => handleContextAction('clear')}>Clear Scrollback</button>
          <button type="button" onClick={() => handleContextAction('code')}>Open VS Code Here</button>
        </div>
      )}
    </div>
  );
};

export default KaliTerminal;
