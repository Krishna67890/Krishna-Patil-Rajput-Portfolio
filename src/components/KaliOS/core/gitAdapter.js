// Real Git engine powered by isomorphic-git (lazy ESM import) backed by our shared IndexedDB VirtualFS.
// Supports actual .git repositories in /home/krishna/Projects/... alongside explicit distinction for remote/CORS limits.

import { cloneFs, getNode, mkdir, removeNode, resolvePath, splitParent, writeFile } from './virtualFs';

const B64_PREFIX = '__b64__:';
let gitModulePromise = null;

function uint8ToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUint8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function createEnoent(p) {
  const err = new Error(`ENOENT: no such file or directory, '${p}'`);
  err.code = 'ENOENT';
  return err;
}

function createEexist(p) {
  const err = new Error(`EEXIST: file already exists, '${p}'`);
  err.code = 'EEXIST';
  return err;
}

/**
 * Create a LightningFS-compatible promises filesystem adapter operating over an immutable-on-commit VFS snapshot.
 */
export function createVfsGitAdapter(initialFs) {
  let currentFs = cloneFs(initialFs);

  const normalize = (p) => resolvePath('/', p);

  const makeStat = (node) => ({
    type: node.type === 'dir' ? 'dir' : 'file',
    mode: node.type === 'dir' ? 0o40755 : 0o100644,
    size: node.type === 'dir' ? 0 : (node.content?.startsWith(B64_PREFIX) ? Math.floor((node.content.length - B64_PREFIX.length) * 0.75) : (node.content || '').length),
    ino: 1,
    mtimeMs: Date.now(),
    ctimeMs: Date.now(),
    uid: 1000,
    gid: 1000,
    dev: 1,
    isFile: () => node.type === 'file',
    isDirectory: () => node.type === 'dir',
    isSymbolicLink: () => false,
  });

  const promises = {
    async readFile(filepath, options) {
      const abs = normalize(filepath);
      const node = getNode(currentFs, abs);
      if (!node || node.type !== 'file') throw createEnoent(abs);
      const enc = typeof options === 'string' ? options : options?.encoding;
      if (node.content.startsWith(B64_PREFIX)) {
        const bytes = base64ToUint8(node.content.slice(B64_PREFIX.length));
        return enc === 'utf8' ? new TextDecoder().decode(bytes) : bytes;
      }
      if (enc === 'utf8') return node.content;
      return new TextEncoder().encode(node.content);
    },

    async writeFile(filepath, data, options) {
      const abs = normalize(filepath);
      let stored;
      if (typeof data === 'string') {
        stored = data;
      } else if (data instanceof Uint8Array) {
        // Store binary blobs cleanly so .git/objects and .git/index survive JSON/IDB persistence
        stored = B64_PREFIX + uint8ToBase64(data);
      } else {
        stored = String(data ?? '');
      }
      const res = writeFile(currentFs, abs, stored, { ensureParents: true });
      if (!res.ok) throw new Error(res.error);
      currentFs = res.fs;
    },

    async unlink(filepath) {
      const abs = normalize(filepath);
      const res = removeNode(currentFs, abs, false);
      if (!res.ok) throw createEnoent(abs);
      currentFs = res.fs;
    },

    async readdir(filepath) {
      const abs = normalize(filepath);
      const node = getNode(currentFs, abs);
      if (!node) throw createEnoent(abs);
      if (node.type !== 'dir') {
        const err = new Error(`ENOTDIR: not a directory '${abs}'`);
        err.code = 'ENOTDIR';
        throw err;
      }
      return Object.keys(node.children).sort();
    },

    async mkdir(filepath) {
      const abs = normalize(filepath);
      const existing = getNode(currentFs, abs);
      if (existing) throw createEexist(abs);
      const { parentPath } = splitParent(abs);
      if (!getNode(currentFs, parentPath)) throw createEnoent(parentPath);
      const res = mkdir(currentFs, abs, false);
      if (!res.ok) throw new Error(res.error);
      currentFs = res.fs;
    },

    async rmdir(filepath) {
      const abs = normalize(filepath);
      const node = getNode(currentFs, abs);
      if (!node) throw createEnoent(abs);
      if (node.type === 'dir' && Object.keys(node.children).length > 0) {
        const err = new Error(`ENOTEMPTY: directory not empty '${abs}'`);
        err.code = 'ENOTEMPTY';
        throw err;
      }
      const res = removeNode(currentFs, abs, true);
      if (!res.ok) throw createEnoent(abs);
      currentFs = res.fs;
    },

    async stat(filepath) {
      const abs = normalize(filepath);
      const node = getNode(currentFs, abs);
      if (!node) throw createEnoent(abs);
      return makeStat(node);
    },

    async lstat(filepath) {
      return promises.stat(filepath);
    },

    async readlink(filepath) {
      throw createEnoent(filepath);
    },

    async symlink() {
      throw new Error('EPERM: symlinks unsupported in browser VFS');
    },
  };

  return {
    promises,
    getFs: () => currentFs,
  };
}

export async function loadIsomorphicGit() {
  if (!gitModulePromise) {
    gitModulePromise = (async () => {
      const [gitMod, httpMod] = await Promise.all([
        import(/* webpackIgnore: true */ 'https://esm.sh/isomorphic-git@1.27.2'),
        import(/* webpackIgnore: true */ 'https://esm.sh/isomorphic-git@1.27.2/http/web'),
      ]);
      return {
        git: gitMod.default || gitMod,
        http: httpMod.default || httpMod,
      };
    })();
  }
  return gitModulePromise;
}

export async function isGitRepo(fsTree, dir) {
  const gitDir = getNode(fsTree, resolvePath(dir, '.git'));
  return Boolean(gitDir && gitDir.type === 'dir');
}

export async function gitInit(fsTree, dir, defaultBranch = 'main') {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  const resMk = mkdir(fs.getFs(), dir, true);
  const adapter = resMk.ok ? createVfsGitAdapter(resMk.fs) : fs;
  await git.init({ fs: adapter, dir, defaultBranch });
  return { ok: true, nextFs: adapter.getFs(), message: `Initialized empty Git repository in ${dir}/.git/` };
}

export async function gitStatus(fsTree, dir) {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  const matrix = await git.statusMatrix({ fs, dir });
  const branch = await git.currentBranch({ fs, dir, fullname: false }).catch(() => 'main');
  const files = matrix
    .filter(([filepath]) => !filepath.startsWith('.git'))
    .map(([filepath, head, workdir, stage]) => {
      let state = 'unmodified';
      if (head === 0 && workdir === 2 && stage === 0) state = 'untracked';
      else if (head === 0 && workdir === 2 && stage === 2) state = 'added';
      else if (head === 1 && workdir === 2 && stage === 1) state = 'modified';
      else if (head === 1 && workdir === 2 && stage === 2) state = 'staged';
      else if (head === 1 && workdir === 0 && stage === 1) state = 'deleted';
      else if (head === 1 && workdir === 0 && stage === 0) state = 'staged-delete';
      else if (head === 1 && workdir === 2 && stage === 3) state = 'staged-modified';
      return { filepath, head, workdir, stage, state };
    })
    .filter((f) => f.state !== 'unmodified');

  return { branch: branch || 'HEAD', files };
}

export async function gitAdd(fsTree, dir, filepath = '.') {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  if (filepath === '.' || filepath === '-A' || filepath === '--all') {
    const matrix = await git.statusMatrix({ fs, dir });
    for (const [fp, , workdir] of matrix) {
      if (fp.startsWith('.git')) continue;
      if (workdir === 0) {
        await git.remove({ fs, dir, filepath: fp });
      } else {
        await git.add({ fs, dir, filepath: fp });
      }
    }
  } else {
    await git.add({ fs, dir, filepath });
  }
  return { ok: true, nextFs: fs.getFs() };
}

export async function gitResetIndex(fsTree, dir, filepath) {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  await git.resetIndex({ fs, dir, filepath });
  return { ok: true, nextFs: fs.getFs() };
}

export async function gitCommit(fsTree, dir, message, author = { name: 'Krishna Patil Rajput', email: 'krishna@kali.local' }) {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  const sha = await git.commit({ fs, dir, message, author });
  return { ok: true, sha, nextFs: fs.getFs() };
}

export async function gitLog(fsTree, dir, depth = 25) {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  try {
    const commits = await git.log({ fs, dir, depth });
    return commits.map((c) => ({
      oid: c.oid,
      shortOid: c.oid.slice(0, 7),
      message: c.commit.message.trim(),
      author: c.commit.author.name,
      email: c.commit.author.email,
      timestamp: c.commit.author.timestamp * 1000,
      parent: c.commit.parent || [],
    }));
  } catch {
    return [];
  }
}

export async function gitBranches(fsTree, dir) {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  const branches = await git.listBranches({ fs, dir }).catch(() => []);
  const current = await git.currentBranch({ fs, dir, fullname: false }).catch(() => '');
  return { branches, current: current || '' };
}

export async function gitCreateBranch(fsTree, dir, ref, checkout = false) {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  await git.branch({ fs, dir, ref, checkout });
  return { ok: true, nextFs: fs.getFs() };
}

export async function gitCheckout(fsTree, dir, ref) {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  await git.checkout({ fs, dir, ref });
  return { ok: true, nextFs: fs.getFs() };
}

export async function gitMerge(fsTree, dir, theirs, author = { name: 'Krishna Patil Rajput', email: 'krishna@kali.local' }) {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  const res = await git.merge({ fs, dir, theirs, author });
  return { ok: true, result: res, nextFs: fs.getFs() };
}

export async function gitDiffText(fsTree, dir, filepath) {
  const { git } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  let headText = '';
  try {
    const oid = await git.resolveRef({ fs, dir, ref: 'HEAD' });
    const { blob } = await git.readBlob({ fs, dir, oid, filepath });
    headText = new TextDecoder().decode(blob);
  } catch {
    headText = '';
  }

  let workText = '';
  const abs = resolvePath(dir, filepath);
  const node = getNode(fsTree, abs);
  if (node && node.type === 'file') {
    workText = node.content.startsWith(B64_PREFIX) ? '[binary file]' : node.content;
  }

  const oldLines = headText ? headText.split('\n') : [];
  const newLines = workText ? workText.split('\n') : [];
  const diffLines = [`--- a/${filepath}`, `+++ b/${filepath}`, `@@ -1,${oldLines.length} +1,${newLines.length} @@`];
  const maxLen = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLen; i++) {
    const o = oldLines[i];
    const n = newLines[i];
    if (o === n) {
      diffLines.push(` ${o ?? ''}`);
    } else {
      if (o !== undefined) diffLines.push(`-${o}`);
      if (n !== undefined) diffLines.push(`+${n}`);
    }
  }
  return diffLines.join('\n');
}

export async function gitClonePublic(fsTree, url, targetDir, corsProxy = 'https://cors.isomorphic-git.org') {
  const { git, http } = await loadIsomorphicGit();
  const fs = createVfsGitAdapter(fsTree);
  await git.clone({
    fs,
    http,
    dir: targetDir,
    url,
    corsProxy: corsProxy || undefined,
    singleBranch: true,
    depth: 1,
  });
  return { ok: true, nextFs: fs.getFs() };
}

export function findGitRoot(fsTree, cwd) {
  let curr = cwd || '/';
  while (true) {
    const gitNode = getNode(fsTree, resolvePath(curr, '.git'));
    if (gitNode && gitNode.type === 'dir') return curr;
    if (curr === '/') return null;
    const idx = curr.lastIndexOf('/');
    curr = idx <= 0 ? '/' : curr.slice(0, idx);
  }
}

export async function runGitCli(args = [], { cwd, fsTree }) {
  const sub = (args[0] || '').toLowerCase();
  if (!sub || sub === '--help' || sub === '-h') {
    return {
      ok: true,
      lines: [
        'git (isomorphic-git browser engine on shared IndexedDB VFS)',
        'Supported commands:',
        '  git init',
        '  git status',
        '  git add <file | .>',
        '  git commit -m "<message>"',
        '  git branch [name]',
        '  git checkout [-b] <branch>',
        '  git merge <branch>',
        '  git log',
        '  git diff [file]',
        '  git clone <https://github.com/user/repo.git> [dir]',
      ],
    };
  }

  if (sub === '--version' || sub === '-v') {
    return { ok: true, lines: ['git version 2.45.0 (isomorphic-git browser engine)'] };
  }

  try {
    if (sub === 'init') {
      const target = args[1] ? resolvePath(cwd, args[1]) : cwd;
      const res = await gitInit(fsTree, target);
      return { ok: true, nextFs: res.nextFs, lines: [res.message] };
    }

    if (sub === 'clone') {
      const url = args[1];
      if (!url) return { ok: false, lines: ['usage: git clone <repository-url> [directory]'] };
      const repoName = (url.split('/').pop() || 'repo').replace(/\.git$/, '') || 'cloned-repo';
      const target = args[2] ? resolvePath(cwd, args[2]) : resolvePath(cwd, repoName);
      const res = await gitClonePublic(fsTree, url, target);
      return {
        ok: true,
        nextFs: res.nextFs,
        lines: [`Cloning into '${target}'...`, `done. (Cloned public repository via isomorphic-git)`],
      };
    }

    const repoRoot = findGitRoot(fsTree, cwd);
    if (!repoRoot) {
      return { ok: false, lines: ['fatal: not a git repository (or any of the parent directories): .git'] };
    }

    if (sub === 'status') {
      const st = await gitStatus(fsTree, repoRoot);
      const out = [`On branch ${st.branch}`];
      const staged = st.files.filter((f) => f.state.startsWith('staged') || f.state === 'added');
      const unstaged = st.files.filter((f) => f.state === 'modified' || f.state === 'deleted');
      const untracked = st.files.filter((f) => f.state === 'untracked');
      if (staged.length) {
        out.push('Changes to be committed:');
        staged.forEach((f) => out.push(`  ${f.state}:   ${f.filepath}`));
      }
      if (unstaged.length) {
        out.push('Changes not staged for commit:');
        unstaged.forEach((f) => out.push(`  ${f.state}:   ${f.filepath}`));
      }
      if (untracked.length) {
        out.push('Untracked files:');
        untracked.forEach((f) => out.push(`  ${f.filepath}`));
      }
      if (st.files.length === 0) {
        out.push('nothing to commit, working tree clean');
      }
      return { ok: true, lines: out };
    }

    if (sub === 'add') {
      const target = args[1] || '.';
      const res = await gitAdd(fsTree, repoRoot, target);
      return { ok: true, nextFs: res.nextFs, lines: [] };
    }

    if (sub === 'commit') {
      const mIdx = args.indexOf('-m');
      const msg = mIdx >= 0 ? args[mIdx + 1] : '';
      if (!msg) return { ok: false, lines: ['error: switch `m` requires a value (e.g. git commit -m "Initial commit")'] };
      const res = await gitCommit(fsTree, repoRoot, msg);
      const st = await gitBranches(res.nextFs, repoRoot);
      return { ok: true, nextFs: res.nextFs, lines: [`[${st.current || 'main'} ${res.sha.slice(0, 7)}] ${msg}`] };
    }

    if (sub === 'log') {
      const commits = await gitLog(fsTree, repoRoot, 15);
      if (commits.length === 0) return { ok: false, lines: ['fatal: your current branch does not have any commits yet'] };
      const out = [];
      commits.forEach((c) => {
        out.push(`commit ${c.oid}`);
        out.push(`Author: ${c.author} <${c.email}>`);
        out.push(`Date:   ${new Date(c.timestamp).toUTCString()}`);
        out.push(`    ${c.message}`);
        out.push('');
      });
      return { ok: true, lines: out };
    }

    if (sub === 'branch') {
      const newName = args[1];
      if (!newName) {
        const info = await gitBranches(fsTree, repoRoot);
        return {
          ok: true,
          lines: info.branches.map((b) => (b === info.current ? `* ${b}` : `  ${b}`)),
        };
      }
      const res = await gitCreateBranch(fsTree, repoRoot, newName, false);
      return { ok: true, nextFs: res.nextFs, lines: [`Created branch '${newName}'`] };
    }

    if (sub === 'checkout') {
      if (args[1] === '-b' && args[2]) {
        const res = await gitCreateBranch(fsTree, repoRoot, args[2], true);
        return { ok: true, nextFs: res.nextFs, lines: [`Switched to a new branch '${args[2]}'`] };
      }
      const ref = args[1];
      if (!ref) return { ok: false, lines: ['usage: git checkout [-b] <branch>'] };
      const res = await gitCheckout(fsTree, repoRoot, ref);
      return { ok: true, nextFs: res.nextFs, lines: [`Switched to branch '${ref}'`] };
    }

    if (sub === 'merge') {
      const ref = args[1];
      if (!ref) return { ok: false, lines: ['usage: git merge <branch>'] };
      const res = await gitMerge(fsTree, repoRoot, ref);
      return {
        ok: true,
        nextFs: res.nextFs,
        lines: [
          res.result?.alreadyMerged
            ? 'Already up to date.'
            : res.result?.fastForward
            ? `Fast-forward merge from '${ref}' (${res.result.oid?.slice(0, 7) || ''})`
            : `Merge made (${res.result?.oid?.slice(0, 7) || ''})`,
        ],
      };
    }

    if (sub === 'diff') {
      const target = args[1];
      if (target) {
        const diff = await gitDiffText(fsTree, repoRoot, target);
        return { ok: true, lines: diff.split('\n') };
      }
      const st = await gitStatus(fsTree, repoRoot);
      if (st.files.length === 0) return { ok: true, lines: ['(no unstaged differences)'] };
      const diffs = [];
      for (const f of st.files.slice(0, 10)) {
        const d = await gitDiffText(fsTree, repoRoot, f.filepath);
        diffs.push(...d.split('\n'), '');
      }
      return { ok: true, lines: diffs };
    }

    return { ok: false, lines: [`git: '${sub}' is not supported in browser adapter. Run 'git --help' for supported commands.`] };
  } catch (err) {
    return { ok: false, lines: [`git error: ${err?.message || String(err)}`] };
  }
}
