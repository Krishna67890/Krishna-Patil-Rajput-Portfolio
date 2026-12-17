import React, { useState, useEffect, useCallback } from 'react';
import { HOME_DIR, getNode, mkdir } from '../core/virtualFs';
import {
  isGitRepo,
  gitInit,
  gitStatus,
  gitAdd,
  gitResetIndex,
  gitCommit,
  gitLog,
  gitBranches,
  gitCreateBranch,
  gitCheckout,
  gitMerge,
  gitDiffText,
  gitClonePublic,
  runGitCli,
} from '../core/gitAdapter';
import './KaliDevStudio.css';

const KaliGitManager = ({ fsTree, setFsTree }) => {
  const [repoDir, setRepoDir] = useState(`${HOME_DIR}/Projects/python-project`);
  const [initialized, setInitialized] = useState(false);
  const [branchInfo, setBranchInfo] = useState({ current: '', branches: [] });
  const [statusFiles, setStatusFiles] = useState([]);
  const [commits, setCommits] = useState([]);
  const [commitMsg, setCommitMsg] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [mergeBranchName, setMergeBranchName] = useState('');
  const [selectedDiffFile, setSelectedDiffFile] = useState('');
  const [diffText, setDiffText] = useState('');
  const [activeView, setActiveView] = useState('changes'); // 'changes' | 'history' | 'clone' | 'terminal' | 'github'
  const [busyMsg, setBusyMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Clone / GitHub state (token kept strictly in React memory — NEVER stored in localStorage)
  const [cloneUrl, setCloneUrl] = useState('https://github.com/octocat/Hello-World.git');
  const [cloneTarget, setCloneTarget] = useState('Hello-World');
  const [corsProxy, setCorsProxy] = useState('https://cors.isomorphic-git.org');
  const [ghUser, setGhUser] = useState('Krishna67890');
  const [ghRepos, setGhRepos] = useState([]);
  const [ghSessionToken, setGhSessionToken] = useState('');
  const [ghTokenDraft, setGhTokenDraft] = useState('');

  // Git CLI console inside Git Manager
  const [cliInput, setCliInput] = useState('');
  const [cliLines, setCliLines] = useState([
    'Kali Git Terminal (powered by isomorphic-git on shared IndexedDB VFS)',
    'Try: git init | git status | git add . | git commit -m "Initial commit" | git log',
  ]);

  const projectsNode = getNode(fsTree, `${HOME_DIR}/Projects`);
  const projectDirs = projectsNode && projectsNode.type === 'dir'
    ? Object.values(projectsNode.children)
        .filter((n) => n.type === 'dir')
        .map((n) => `${HOME_DIR}/Projects/${n.name}`)
    : [];

  const refreshRepo = useCallback(async () => {
    setErrorMsg('');
    const hasGit = await isGitRepo(fsTree, repoDir);
    setInitialized(hasGit);
    if (!hasGit) {
      setStatusFiles([]);
      setCommits([]);
      setBranchInfo({ current: '', branches: [] });
      setDiffText('');
      return;
    }
    try {
      const [st, br, logList] = await Promise.all([
        gitStatus(fsTree, repoDir),
        gitBranches(fsTree, repoDir),
        gitLog(fsTree, repoDir, 25),
      ]);
      setStatusFiles(st.files);
      setBranchInfo(br);
      setCommits(logList);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to read repository state');
    }
  }, [fsTree, repoDir]);

  useEffect(() => {
    refreshRepo();
  }, [refreshRepo]);

  const handleInit = async () => {
    setBusyMsg('Initializing Git repository...');
    setErrorMsg('');
    try {
      const res = await gitInit(fsTree, repoDir);
      setFsTree(res.nextFs);
    } catch (err) {
      setErrorMsg(err?.message || 'git init failed');
    }
    setBusyMsg('');
  };

  const handleStageAll = async () => {
    setBusyMsg('Staging files...');
    try {
      const res = await gitAdd(fsTree, repoDir, '.');
      setFsTree(res.nextFs);
    } catch (err) {
      setErrorMsg(err?.message || 'git add failed');
    }
    setBusyMsg('');
  };

  const handleStageOne = async (fp) => {
    const res = await gitAdd(fsTree, repoDir, fp);
    setFsTree(res.nextFs);
  };

  const handleUnstageOne = async (fp) => {
    const res = await gitResetIndex(fsTree, repoDir, fp);
    setFsTree(res.nextFs);
  };

  const handleCommit = async (e) => {
    e.preventDefault();
    if (!commitMsg.trim()) return;
    setBusyMsg('Creating commit...');
    try {
      const res = await gitCommit(fsTree, repoDir, commitMsg.trim());
      setFsTree(res.nextFs);
      setCommitMsg('');
    } catch (err) {
      setErrorMsg(err?.message || 'Commit failed (stage files first)');
    }
    setBusyMsg('');
  };

  const handleCreateBranch = async (e) => {
    e.preventDefault();
    if (!newBranchName.trim()) return;
    try {
      const res = await gitCreateBranch(fsTree, repoDir, newBranchName.trim(), true);
      setFsTree(res.nextFs);
      setNewBranchName('');
    } catch (err) {
      setErrorMsg(err?.message || 'Branch creation failed');
    }
  };

  const handleCheckout = async (ref) => {
    try {
      const res = await gitCheckout(fsTree, repoDir, ref);
      setFsTree(res.nextFs);
    } catch (err) {
      setErrorMsg(err?.message || 'Checkout failed');
    }
  };

  const handleMerge = async () => {
    if (!mergeBranchName) return;
    try {
      const res = await gitMerge(fsTree, repoDir, mergeBranchName);
      setFsTree(res.nextFs);
      setMergeBranchName('');
    } catch (err) {
      setErrorMsg(err?.message || 'Merge failed');
    }
  };

  const handleShowDiff = async (fp) => {
    setSelectedDiffFile(fp);
    const diff = await gitDiffText(fsTree, repoDir, fp);
    setDiffText(diff);
  };

  const handleClone = async (e) => {
    e.preventDefault();
    if (!cloneUrl.trim()) return;
    const cleanTarget = (cloneTarget.trim() || 'cloned-repo').replace(/[^a-zA-Z0-9-_]/g, '-');
    const dest = `${HOME_DIR}/Projects/${cleanTarget}`;
    setBusyMsg(`Cloning ${cloneUrl}...`);
    setErrorMsg('');
    try {
      const mk = mkdir(fsTree, dest, true);
      const baseFs = mk.ok ? mk.fs : fsTree;
      const res = await gitClonePublic(baseFs, cloneUrl.trim(), dest, corsProxy.trim());
      setFsTree(res.nextFs);
      setRepoDir(dest);
      setActiveView('changes');
    } catch (err) {
      setErrorMsg(err?.message || 'Clone failed (check URL or CORS proxy)');
    }
    setBusyMsg('');
  };

  const handleFetchGithub = async (e) => {
    e.preventDefault();
    if (!ghUser.trim()) return;
    setBusyMsg(`Fetching GitHub repos for ${ghUser}...`);
    setErrorMsg('');
    try {
      const headers = ghSessionToken ? { Authorization: `Bearer ${ghSessionToken}` } : {};
      const resp = await fetch(`https://api.github.com/users/${encodeURIComponent(ghUser.trim())}/repos?sort=updated&per_page=10`, { headers });
      if (!resp.ok) throw new Error(`GitHub API HTTP ${resp.status}`);
      const data = await resp.json();
      setGhRepos(Array.isArray(data) ? data : []);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to fetch GitHub repositories');
    }
    setBusyMsg('');
  };

  const handleRunCli = async (e) => {
    e.preventDefault();
    const raw = cliInput.trim();
    if (!raw) return;
    setCliInput('');
    setCliLines((p) => [...p, `$ ${raw}`]);
    const parts = raw.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
    const cleaned = parts.map((x) => x.replace(/^["']|["']$/g, ''));
    const args = cleaned[0] === 'git' ? cleaned.slice(1) : cleaned;
    const res = await runGitCli(args, { cwd: repoDir, fsTree });
    if (res.nextFs) setFsTree(res.nextFs);
    setCliLines((p) => [...p, ...res.lines]);
  };

  return (
    <div className="kds-app">
      <div className="kds-banner">
        <span className="kds-badge ok">Git Engine (isomorphic-git) • Real .git in IndexedDB VFS</span>
        <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>
          {busyMsg || (initialized ? `Branch: ${branchInfo.current || 'main'}` : 'Not a git repository')}
        </span>
      </div>

      <div className="kds-toolbar">
        <select
          className="kds-input"
          style={{ maxWidth: '280px' }}
          value={repoDir}
          onChange={(e) => setRepoDir(e.target.value)}
        >
          {projectDirs.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>

        {!initialized ? (
          <button type="button" className="kds-btn primary" onClick={handleInit}>
            git init
          </button>
        ) : (
          <>
            <select
              className="kds-input"
              style={{ maxWidth: '140px' }}
              value={branchInfo.current}
              onChange={(e) => handleCheckout(e.target.value)}
            >
              {branchInfo.branches.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
            <button type="button" className="kds-btn" onClick={handleStageAll}>git add .</button>
            <button type="button" className="kds-btn" onClick={refreshRepo}>↻ Refresh</button>
          </>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', gap: '4px' }}>
          <button type="button" className={`kds-btn ${activeView === 'changes' ? 'primary' : ''}`} onClick={() => setActiveView('changes')}>Status &amp; Diff</button>
          <button type="button" className={`kds-btn ${activeView === 'history' ? 'primary' : ''}`} onClick={() => setActiveView('history')}>History ({commits.length})</button>
          <button type="button" className={`kds-btn ${activeView === 'clone' ? 'primary' : ''}`} onClick={() => setActiveView('clone')}>Clone</button>
          <button type="button" className={`kds-btn ${activeView === 'github' ? 'primary' : ''}`} onClick={() => setActiveView('github')}>GitHub</button>
          <button type="button" className={`kds-btn ${activeView === 'terminal' ? 'primary' : ''}`} onClick={() => setActiveView('terminal')}>Git CLI</button>
        </div>
      </div>

      {errorMsg && (
        <div style={{ padding: '6px 12px', background: 'rgba(239,68,68,0.16)', color: '#fca5a5', borderBottom: '1px solid #ef4444' }}>
          {errorMsg}
        </div>
      )}

      <div className="kds-body">
        {activeView === 'changes' && (
          <>
            <aside className="kds-sidebar" style={{ width: '280px' }}>
              <div className="kds-side-content">
                {!initialized ? (
                  <div className="kds-card">
                    <strong>No .git directory found</strong>
                    <small style={{ color: '#94a3b8' }}>Click &ldquo;git init&rdquo; above to initialize a real Git repository in {repoDir}.</small>
                  </div>
                ) : (
                  <>
                    <form onSubmit={handleCommit} className="kds-card">
                      <input
                        className="kds-input"
                        placeholder="Commit message..."
                        value={commitMsg}
                        onChange={(e) => setCommitMsg(e.target.value)}
                      />
                      <button type="submit" className="kds-btn primary">Commit Staged</button>
                    </form>

                    <form onSubmit={handleCreateBranch} className="kds-card">
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <input
                          className="kds-input"
                          placeholder="New branch..."
                          value={newBranchName}
                          onChange={(e) => setNewBranchName(e.target.value)}
                        />
                        <button type="submit" className="kds-btn">Branch</button>
                      </div>
                      {branchInfo.branches.length > 1 && (
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <select
                            className="kds-input"
                            value={mergeBranchName}
                            onChange={(e) => setMergeBranchName(e.target.value)}
                          >
                            <option value="">Merge branch...</option>
                            {branchInfo.branches
                              .filter((b) => b !== branchInfo.current)
                              .map((b) => (
                                <option key={b} value={b}>{b}</option>
                              ))}
                          </select>
                          <button type="button" className="kds-btn" onClick={handleMerge}>Merge</button>
                        </div>
                      )}
                    </form>

                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                      WORKING TREE ({statusFiles.length})
                    </div>
                    {statusFiles.length === 0 && (
                      <div style={{ fontSize: '12px', color: '#4ade80' }}>Working tree clean</div>
                    )}
                    {statusFiles.map((f) => {
                      const isStaged = f.state.startsWith('staged') || f.state === 'added';
                      return (
                        <div key={f.filepath} className="kds-card" style={{ padding: '6px 8px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                            <button
                              type="button"
                              className="kds-file-btn"
                              style={{ padding: 0 }}
                              onClick={() => handleShowDiff(f.filepath)}
                            >
                              <span>{f.filepath}</span>
                            </button>
                            <span style={{ fontSize: '10px', color: isStaged ? '#4ade80' : '#fbbf24' }}>{f.state}</span>
                          </div>
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <button type="button" className="kds-btn" onClick={() => handleShowDiff(f.filepath)}>Diff</button>
                            {isStaged ? (
                              <button type="button" className="kds-btn" onClick={() => handleUnstageOne(f.filepath)}>Unstage</button>
                            ) : (
                              <button type="button" className="kds-btn primary" onClick={() => handleStageOne(f.filepath)}>Stage</button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            </aside>

            <div className="kds-main" style={{ padding: '12px', overflow: 'auto' }}>
              <div style={{ marginBottom: '8px', fontWeight: 600 }}>
                {selectedDiffFile ? `Diff: ${selectedDiffFile}` : 'Select a changed file to inspect diff'}
              </div>
              <div className="kds-diff">
                {(diffText || '(No diff selected)').split('\n').map((line, i) => {
                  const cls = line.startsWith('+') && !line.startsWith('+++')
                    ? 'kds-diff-add'
                    : line.startsWith('-') && !line.startsWith('---')
                    ? 'kds-diff-del'
                    : line.startsWith('@@') || line.startsWith('---') || line.startsWith('+++')
                    ? 'kds-diff-hdr'
                    : '';
                  return <div key={i} className={cls}>{line}</div>;
                })}
              </div>
            </div>
          </>
        )}

        {activeView === 'history' && (
          <div className="kds-main" style={{ padding: '14px', overflow: 'auto', gap: '8px' }}>
            <h3>Commit History ({commits.length})</h3>
            {commits.length === 0 && <p style={{ color: '#94a3b8' }}>No commits yet.</p>}
            {commits.map((c) => (
              <div key={c.oid} className="kds-card">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{c.message}</strong>
                  <code style={{ color: '#60a5fa' }}>{c.shortOid}</code>
                </div>
                <small style={{ color: '#94a3b8' }}>
                  {c.author} &lt;{c.email}&gt; • {new Date(c.timestamp).toLocaleString()}
                </small>
              </div>
            ))}
          </div>
        )}

        {activeView === 'clone' && (
          <div className="kds-main" style={{ padding: '16px', overflow: 'auto', gap: '12px' }}>
            <form onSubmit={handleClone} className="kds-card" style={{ maxWidth: '560px' }}>
              <h3>Clone Public Repository</h3>
              <label>
                <span>Repository HTTPS URL</span>
                <input className="kds-input" value={cloneUrl} onChange={(e) => setCloneUrl(e.target.value)} />
              </label>
              <label>
                <span>Folder Name inside ~/Projects/</span>
                <input className="kds-input" value={cloneTarget} onChange={(e) => setCloneTarget(e.target.value)} />
              </label>
              <label>
                <span>CORS Proxy (required for browser git HTTP fetch)</span>
                <input className="kds-input" value={corsProxy} onChange={(e) => setCorsProxy(e.target.value)} />
              </label>
              <button type="submit" className="kds-btn primary">Clone into VFS</button>
            </form>
          </div>
        )}

        {activeView === 'github' && (
          <div className="kds-main" style={{ padding: '16px', overflow: 'auto', gap: '12px' }}>
            <div className="kds-card">
              <strong>GitHub Integration (Memory-Only Session Auth)</strong>
              <small style={{ color: '#94a3b8' }}>
                Access tokens are never saved to localStorage or cookies; they exist strictly in current session memory.
              </small>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <input
                  type="password"
                  className="kds-input"
                  style={{ maxWidth: '280px' }}
                  placeholder="Optional GitHub Session Token (in-memory only)"
                  value={ghTokenDraft}
                  onChange={(e) => setGhTokenDraft(e.target.value)}
                />
                <button
                  type="button"
                  className="kds-btn primary"
                  onClick={() => {
                    setGhSessionToken(ghTokenDraft.trim());
                    setGhTokenDraft('');
                  }}
                >
                  Authorize Session
                </button>
                {ghSessionToken && (
                  <button type="button" className="kds-btn danger" onClick={() => setGhSessionToken('')}>
                    Clear Session Token
                  </button>
                )}
              </div>
            </div>

            <form onSubmit={handleFetchGithub} style={{ display: 'flex', gap: '8px' }}>
              <input
                className="kds-input"
                style={{ maxWidth: '240px' }}
                placeholder="GitHub username"
                value={ghUser}
                onChange={(e) => setGhUser(e.target.value)}
              />
              <button type="submit" className="kds-btn primary">Fetch Public Repos</button>
            </form>

            {ghRepos.map((repo) => (
              <div key={repo.id} className="kds-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{repo.full_name}</strong>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="kds-btn primary"
                      onClick={() => {
                        setCloneUrl(repo.clone_url);
                        setCloneTarget(repo.name);
                        setActiveView('clone');
                      }}
                    >
                      Prepare Clone
                    </button>
                    <a href={repo.html_url} target="_blank" rel="noopener noreferrer" className="kds-btn" style={{ textDecoration: 'none' }}>
                      Open ↗
                    </a>
                  </div>
                </div>
                <small style={{ color: '#94a3b8' }}>
                  {repo.description || 'No description'} • ★ {repo.stargazers_count} • {repo.language || 'Code'}
                </small>
              </div>
            ))}
          </div>
        )}

        {activeView === 'terminal' && (
          <div className="kds-main" style={{ background: '#0a0d12' }}>
            <div className="kds-output-log" style={{ flex: 1 }}>
              {cliLines.map((l, i) => (
                <div key={i} className={`kds-line ${l.startsWith('$') ? 'info' : ''}`}>{l}</div>
              ))}
            </div>
            <form onSubmit={handleRunCli} style={{ display: 'flex', gap: '6px', padding: '8px', borderTop: '1px solid #232c3d' }}>
              <input
                className="kds-input"
                placeholder="git status | git add . | git commit -m 'msg' | git branch | git log"
                value={cliInput}
                onChange={(e) => setCliInput(e.target.value)}
              />
              <button type="submit" className="kds-btn primary">Run</button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default KaliGitManager;
