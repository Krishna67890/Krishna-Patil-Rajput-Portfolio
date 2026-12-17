// Virtual Linux user, group, password, and permission model over /etc/passwd & /etc/group in VFS.
// Strictly browser-virtualized: never claims native OS root privileges.

import { getNode, mkdir, removeNode, writeFile } from './virtualFs';

const PASSWORDS_KEY = 'kali_sim_user_passwords_v1';

const DEFAULT_PASSWORDS = {
  root: 'kali',
  krishna: 'kali',
};

export function loadUserPasswords() {
  try {
    const raw = localStorage.getItem(PASSWORDS_KEY);
    if (raw) return { ...DEFAULT_PASSWORDS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return { ...DEFAULT_PASSWORDS };
}

export function saveUserPassword(username, password) {
  const all = loadUserPasswords();
  all[username] = password;
  try {
    localStorage.setItem(PASSWORDS_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
  return all;
}

export function verifyUserPassword(username, attempt) {
  const all = loadUserPasswords();
  const expected = all[username] ?? 'kali';
  return attempt === expected;
}

export function parsePasswd(fsTree) {
  const node = getNode(fsTree, '/etc/passwd');
  if (!node || node.type !== 'file') {
    return [
      { username: 'root', uid: 0, gid: 0, gecos: 'root', home: '/root', shell: '/usr/bin/zsh' },
      { username: 'krishna', uid: 1000, gid: 1000, gecos: 'Krishna Patil Rajput', home: '/home/krishna', shell: '/usr/bin/zsh' },
    ];
  }
  return node.content
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [username, , uid, gid, gecos, home, shell] = line.split(':');
      return {
        username,
        uid: Number(uid),
        gid: Number(gid),
        gecos: gecos || '',
        home: home || `/home/${username}`,
        shell: shell || '/usr/bin/zsh',
      };
    });
}

export function parseGroups(fsTree) {
  const node = getNode(fsTree, '/etc/group');
  if (!node || node.type !== 'file') {
    return [
      { name: 'root', gid: 0, members: [] },
      { name: 'sudo', gid: 27, members: ['krishna'] },
      { name: 'wireshark', gid: 132, members: ['krishna'] },
      { name: 'krishna', gid: 1000, members: [] },
    ];
  }
  return node.content
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, , gid, membersStr] = line.split(':');
      return {
        name,
        gid: Number(gid),
        members: membersStr ? membersStr.split(',').filter(Boolean) : [],
      };
    });
}

export function getUserGroups(fsTree, username) {
  const users = parsePasswd(fsTree);
  const user = users.find((u) => u.username === username);
  const groups = parseGroups(fsTree);
  const list = [];
  if (user) {
    const primary = groups.find((g) => g.gid === user.gid);
    list.push(primary ? primary.name : username);
  }
  for (const g of groups) {
    if (g.members.includes(username) && !list.includes(g.name)) {
      list.push(g.name);
    }
  }
  return list;
}

export function isUserInSudo(fsTree, username) {
  if (username === 'root') return true;
  return getUserGroups(fsTree, username).includes('sudo');
}

export function formatIdOutput(fsTree, username) {
  const users = parsePasswd(fsTree);
  const user = users.find((u) => u.username === username) || { uid: 1000, gid: 1000, username };
  const groups = parseGroups(fsTree);
  const userGroupNames = getUserGroups(fsTree, username);
  const groupPairs = userGroupNames.map((gName) => {
    const found = groups.find((g) => g.name === gName);
    const gid = found ? found.gid : user.gid;
    return `${gid}(${gName})`;
  });
  return `uid=${user.uid}(${username}) gid=${user.gid}(${userGroupNames[0] || username}) groups=${groupPairs.join(',')}`;
}

export function createVirtualUser(fsTree, username, gecos = '') {
  const clean = String(username || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!clean) return { ok: false, error: 'adduser: invalid username' };

  const users = parsePasswd(fsTree);
  if (users.some((u) => u.username === clean)) {
    return { ok: false, error: `adduser: The user '${clean}' already exists.` };
  }
  const maxUid = users.reduce((m, u) => (u.uid >= 1000 && u.uid > m ? u.uid : m), 999);
  const nextUid = maxUid + 1;
  const home = `/home/${clean}`;

  const passwdContent =
    users
      .map((u) => `${u.username}:x:${u.uid}:${u.gid}:${u.gecos}:${u.home}:${u.shell}`)
      .concat(`${clean}:x:${nextUid}:${nextUid}:${gecos || clean}:${home}:/usr/bin/zsh`)
      .join('\n') + '\n';

  let nextFs = fsTree;
  const wrP = writeFile(nextFs, '/etc/passwd', passwdContent, { owner: 'root' });
  if (!wrP.ok) return wrP;
  nextFs = wrP.fs;

  const groups = parseGroups(nextFs);
  if (!groups.some((g) => g.name === clean)) {
    groups.push({ name: clean, gid: nextUid, members: [] });
    const grpContent = groups.map((g) => `${g.name}:x:${g.gid}:${g.members.join(',')}`).join('\n') + '\n';
    const wrG = writeFile(nextFs, '/etc/group', grpContent, { owner: 'root' });
    if (wrG.ok) nextFs = wrG.fs;
  }

  const mkHome = mkdir(nextFs, home, true, clean);
  if (mkHome.ok) {
    nextFs = mkHome.fs;
    const bashrc = writeFile(nextFs, `${home}/.bashrc`, `# ~/.bashrc for ${clean}\n`, { owner: clean });
    if (bashrc.ok) nextFs = bashrc.fs;
  }

  saveUserPassword(clean, 'kali');
  return { ok: true, fs: nextFs, uid: nextUid, home };
}

export function deleteVirtualUser(fsTree, username, removeHome = false) {
  if (username === 'root' || username === 'krishna') {
    return { ok: false, error: `userdel: refusing to delete protected user '${username}'` };
  }
  const users = parsePasswd(fsTree);
  const target = users.find((u) => u.username === username);
  if (!target) return { ok: false, error: `userdel: user '${username}' does not exist` };

  const passwdContent =
    users
      .filter((u) => u.username !== username)
      .map((u) => `${u.username}:x:${u.uid}:${u.gid}:${u.gecos}:${u.home}:${u.shell}`)
      .join('\n') + '\n';

  let nextFs = fsTree;
  const wrP = writeFile(nextFs, '/etc/passwd', passwdContent, { owner: 'root' });
  if (wrP.ok) nextFs = wrP.fs;

  const groups = parseGroups(nextFs)
    .filter((g) => g.name !== username)
    .map((g) => ({ ...g, members: g.members.filter((m) => m !== username) }));
  const grpContent = groups.map((g) => `${g.name}:x:${g.gid}:${g.members.join(',')}`).join('\n') + '\n';
  const wrG = writeFile(nextFs, '/etc/group', grpContent, { owner: 'root' });
  if (wrG.ok) nextFs = wrG.fs;

  if (removeHome) {
    const rmH = removeNode(nextFs, target.home, true);
    if (rmH.ok) nextFs = rmH.fs;
  }
  return { ok: true, fs: nextFs };
}

export function createVirtualGroup(fsTree, groupName) {
  const clean = String(groupName || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!clean) return { ok: false, error: 'groupadd: invalid group name' };
  const groups = parseGroups(fsTree);
  if (groups.some((g) => g.name === clean)) {
    return { ok: false, error: `groupadd: group '${clean}' already exists` };
  }
  const maxGid = groups.reduce((m, g) => (g.gid >= 1000 && g.gid > m ? g.gid : m), 1000);
  groups.push({ name: clean, gid: maxGid + 1, members: [] });
  const grpContent = groups.map((g) => `${g.name}:x:${g.gid}:${g.members.join(',')}`).join('\n') + '\n';
  const wr = writeFile(fsTree, '/etc/group', grpContent, { owner: 'root' });
  return wr.ok ? { ok: true, fs: wr.fs } : wr;
}

export function deleteVirtualGroup(fsTree, groupName) {
  if (groupName === 'root' || groupName === 'sudo') {
    return { ok: false, error: `groupdel: cannot remove system group '${groupName}'` };
  }
  const groups = parseGroups(fsTree);
  if (!groups.some((g) => g.name === groupName)) {
    return { ok: false, error: `groupdel: group '${groupName}' does not exist` };
  }
  const grpContent =
    groups
      .filter((g) => g.name !== groupName)
      .map((g) => `${g.name}:x:${g.gid}:${g.members.join(',')}`)
      .join('\n') + '\n';
  const wr = writeFile(fsTree, '/etc/group', grpContent, { owner: 'root' });
  return wr.ok ? { ok: true, fs: wr.fs } : wr;
}

export function modifyUserGroups(fsTree, username, groupList, append = true) {
  const users = parsePasswd(fsTree);
  if (!users.some((u) => u.username === username)) {
    return { ok: false, error: `usermod: user '${username}' does not exist` };
  }
  const groups = parseGroups(fsTree);
  for (const gName of groupList) {
    const g = groups.find((x) => x.name === gName);
    if (!g) return { ok: false, error: `usermod: group '${gName}' does not exist` };
    if (!g.members.includes(username)) g.members.push(username);
  }
  if (!append) {
    groups.forEach((g) => {
      if (!groupList.includes(g.name)) {
        g.members = g.members.filter((m) => m !== username);
      }
    });
  }
  const grpContent = groups.map((g) => `${g.name}:x:${g.gid}:${g.members.join(',')}`).join('\n') + '\n';
  const wr = writeFile(fsTree, '/etc/group', grpContent, { owner: 'root' });
  return wr.ok ? { ok: true, fs: wr.fs } : wr;
}

export function removeUserFromGroup(fsTree, username, groupName) {
  const groups = parseGroups(fsTree);
  const target = groups.find((g) => g.name === groupName);
  if (!target) return { ok: false, error: `gpasswd: group '${groupName}' does not exist` };
  target.members = target.members.filter((m) => m !== username);
  const grpContent = groups.map((g) => `${g.name}:x:${g.gid}:${g.members.join(',')}`).join('\n') + '\n';
  const wr = writeFile(fsTree, '/etc/group', grpContent, { owner: 'root' });
  return wr.ok ? { ok: true, fs: wr.fs } : wr;
}

export function appendAuthLog(fsTree, message) {
  const node = getNode(fsTree, '/var/log/auth.log');
  const prev = node && node.type === 'file' ? node.content : '';
  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const next = `${prev}${stamp} kali ${message}\n`;
  const wr = writeFile(fsTree, '/var/log/auth.log', next, { ensureParents: true, owner: 'root' });
  return wr.ok ? wr.fs : fsTree;
}

export function canWritePath(fsTree, absPath, activeUser) {
  if (activeUser === 'root') return true;
  if (absPath.startsWith('/etc/') || absPath === '/etc' || absPath.startsWith('/root') || absPath.startsWith('/usr/') || absPath.startsWith('/var/')) {
    return false;
  }
  const node = getNode(fsTree, absPath);
  if (node && node.owner && node.owner !== activeUser && node.permissions && node.permissions[8] !== 'w') {
    return false;
  }
  return true;
}
