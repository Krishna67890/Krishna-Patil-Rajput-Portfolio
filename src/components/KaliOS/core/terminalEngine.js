import {
  HOME_DIR,
  resolvePath,
  toDisplayPath,
  getNode,
  writeFile,
  mkdir,
  removeNode,
  copyNode,
  moveNode,
  chmodNode,
  chownNode,
} from './virtualFs';
import {
  parsePasswd,
  parseGroups,
  getUserGroups,
  isUserInSudo,
  formatIdOutput,
  createVirtualUser,
  deleteVirtualUser,
  createVirtualGroup,
  deleteVirtualGroup,
  modifyUserGroups,
  removeUserFromGroup,
  appendAuthLog,
  canWritePath,
} from './userManager';
import { KALI_TOOLS } from '../data/kaliToolsData';
import { HANDBOOK_SECTIONS } from '../data/kaliHandbookData';
import {
  getPostgresServiceState,
  setPostgresServiceState,
  loadActiveDbState,
} from './dbRuntime';

export const ALL_COMMANDS = [
  'help', 'kali-help', 'clear', 'ls', 'll', 'la', 'pwd', 'cd', 'mkdir', 'rmdir',
  'touch', 'cat', 'less', 'nano', 'cp', 'mv', 'rm', 'tree', 'find', 'locate',
  'whereis', 'grep', 'sed', 'awk', 'sort', 'uniq', 'wc', 'cut', 'tr', 'diff',
  'head', 'tail', 'file', 'stat', 'echo', 'date', 'whoami', 'users', 'groups',
  'getent', 'id', 'hostname', 'uname', 'history', 'man', 'which', 'chmod',
  'chown', 'umask', 'alias', 'unalias', 'exit', 'neofetch', 'fastfetch',
  'free', 'df', 'du', 'top', 'htop', 'ps', 'kill', 'killall', 'jobs', 'fg',
  'bg', 'uptime', 'lscpu', 'lsblk', 'env', 'ip', 'ifconfig', 'ping',
  'traceroute', 'netstat', 'ss', 'nslookup', 'dig', 'curl', 'wget', 'whois',
  'arp', 'apt', 'dpkg', 'sudo', 'su', 'passwd', 'adduser', 'useradd', 'usermod',
  'userdel', 'groupadd', 'groupmod', 'groupdel', 'gpasswd', 'visudo', 'nmap',
  'wireshark', 'msfconsole', 'burpsuite', 'nikto', 'gobuster', 'john',
  'hashcat', 'aircrack-ng', 'hydra', 'sqlmap', 'ghidra', 'autopsy', 'maltego',
  'sha256sum', 'strings', 'openssl', 'python', 'python3', 'pip', 'node', 'npm',
  'npx', 'java', 'javac', 'jshell', 'psql', 'pg_dump', 'sqlite3', 'mysql', 'systemctl',
  'bash', 'zsh', 'git', 'code',
];

const SAFE_LAB_TARGETS = new Set([
  '127.0.0.1',
  '127.0.0.2',
  '127.0.0.3',
  '127.0.0.4',
  '10.0.2.15',
  '10.0.2.2',
  'localhost',
  'kali',
  'kali.local',
  'dvwa.local',
  'juice-shop.local',
  'metasploitable.local',
  'lab.local',
  'example.local',
  'ns1.kali.local',
]);

function normalizeHost(raw = '') {
  return raw
    .replace(/^https?:\/\//i, '')
    .replace(/^ssh:\/\//i, '')
    .split('/')[0]
    .split(':')[0]
    .toLowerCase()
    .trim();
}

export function isSafeLabTarget(raw = '') {
  const host = normalizeHost(raw);
  if (!host) return false;
  if (SAFE_LAB_TARGETS.has(host)) return true;
  if (host.endsWith('.local') || host.endsWith('.localhost')) return true;
  if (host.startsWith('127.0.0.')) return true;
  return false;
}

function line(text, color = 'white') {
  return { text, color };
}

function tokenize(input) {
  const tokens = [];
  let current = '';
  let quote = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

function splitOutsideQuotes(input, delimiters) {
  const segments = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    let matched = null;
    for (const d of delimiters) {
      if (input.slice(i, i + d.length) === d) {
        matched = d;
        break;
      }
    }
    if (matched) {
      segments.push({ text: cur, op: matched });
      cur = '';
      i += matched.length - 1;
    } else {
      cur += ch;
    }
  }
  segments.push({ text: cur, op: null });
  return segments;
}

export const SIMULATED_PACKAGES = {
  nmap: { version: '7.95+dfsg-1', size: '5.8 MB', desc: 'The Network Mapper' },
  wireshark: { version: '4.4.2-1', size: '18.4 MB', desc: 'Network traffic analyzer' },
  gobuster: { version: '3.6.0-1', size: '3.1 MB', desc: 'Directory/File & DNS busting tool written in Go' },
  nikto: { version: '2.5.0-1', size: '1.2 MB', desc: 'Web server misconfiguration scanner' },
  sqlmap: { version: '1.8.11-1', size: '7.4 MB', desc: 'Automatic SQL injection educational verification tool' },
  john: { version: '1.9.0-jumbo1', size: '6.2 MB', desc: 'Offline password strength auditing tool' },
  hashcat: { version: '6.2.6-2', size: '9.1 MB', desc: 'Advanced password hash auditor' },
  hydra: { version: '9.5-1', size: '2.4 MB', desc: 'Authentication rate-limit & login tester' },
  ghidra: { version: '11.2.1-0kali1', size: '412 MB', desc: 'Software reverse engineering framework' },
  autopsy: { version: '4.21.0-1', size: '185 MB', desc: 'Digital forensics platform' },
  maltego: { version: '4.8.1-1', size: '140 MB', desc: 'Open-source intelligence link analyzer' },
  'aircrack-ng': { version: '1.7-5', size: '1.9 MB', desc: '802.11 WEP/WPA2 security auditing suite' },
  burpsuite: { version: '2026.1-0kali1', size: '295 MB', desc: 'Web proxy & security workbench' },
  'metasploit-framework': { version: '6.4.12-0kali1', size: '340 MB', desc: 'Penetration testing framework' },
  htop: { version: '3.3.0-4', size: '198 kB', desc: 'Interactive processes viewer' },
  neofetch: { version: '7.1.0-4', size: '120 kB', desc: 'Shows Linux System Information with Distribution Logo' },
  tree: { version: '2.1.3-1', size: '54 kB', desc: 'Displays an indented directory tree' },
  curl: { version: '8.10.1-1', size: '340 kB', desc: 'Command line tool for transferring data with URL syntax' },
  python3: { version: '3.12.7-1', size: '28 MB', desc: 'Interactive high-level object-oriented language' },
  postgresql: { version: '16+257-pglite', size: '44 MB', desc: 'Object-relational SQL database server (PGlite WASM / Remote PG)' },
  'postgresql-contrib': { version: '16+257', size: '4.1 MB', desc: 'Additional facilities for PostgreSQL' },
  sqlite3: { version: '3.46.1-1', size: '1.8 MB', desc: 'Command line interface for SQLite 3 (native Remote Kali PTY)' },
};

const KALI_ASCII_LOGO = [
  '..............',
  '            ..,;:ccc,.',
  "          ......'''';lxO.",
  ".....'''''''',;,:ld;",
  "           .'''';;;:,.      .,,'",
  "      .'''....,;;;;;,;oc'..",
  "  ..'''  .,;;;;;;,,ol;;;;;,..",
  '     .,;;;;;;;,ol;;;;;;,.',
  '   .;;;;;;;;,l;;;;;;,.',
  '  .;;;;;;;;,c;;;;,.',
  '  .;;;;;;;;,;;;;.',
  '   .;;;;;;;,;;.',
  '     .;;;;;;,.',
  '       .;;;,.',
  "         ''",
];

function buildNeofetch(fast = false, activeUser = 'krishna') {
  const info = [
    { label: activeUser, value: '@kali', header: true },
    { label: '-----------', value: '', sep: true },
    { label: 'OS', value: 'Kali GNU/Linux Rolling x86_64 (Browser Sim)' },
    { label: 'Host', value: 'Krishna-Portfolio Virtual Machine' },
    { label: 'Kernel', value: '6.11.2-kali-amd64' },
    { label: 'Uptime', value: '18 mins' },
    { label: 'Packages', value: '1942 (dpkg-sim)' },
    { label: 'Shell', value: 'zsh 5.9 (kali-prompt)' },
    { label: 'DE', value: 'XFCE 4.18 (Kali-Dark)' },
    { label: 'Terminal', value: 'XFCE Terminal / QTerminal' },
    { label: 'CPU', value: 'Virtual x86_64 (8 Cores) @ 3.40GHz' },
    { label: 'Memory', value: '3842MiB / 16384MiB' },
  ];
  const rows = Math.max(KALI_ASCII_LOGO.length, info.length);
  const out = [];
  if (fast) {
    out.push(line('Fastfetch (Simulated Kali Telemetry)', 'cyan'));
  }
  for (let i = 0; i < rows; i++) {
    const art = (KALI_ASCII_LOGO[i] || '').padEnd(36, ' ');
    const item = info[i];
    if (!item) {
      out.push(line(art, 'blue'));
    } else if (item.header) {
      out.push(line(`${art}${activeUser}@kali`, activeUser === 'root' ? 'red' : 'cyan'));
    } else if (item.sep) {
      out.push(line(`${art}------------`, 'muted'));
    } else {
      out.push(line(`${art}${item.label}: ${item.value}`, 'white'));
    }
  }
  return out;
}

function buildTree(node, prefix = '', isRoot = true) {
  const out = [];
  if (isRoot) {
    out.push(line(node.name === '/' ? '/' : node.name, 'blue'));
  }
  if (node.type !== 'dir') return out;
  const keys = Object.keys(node.children).filter((k) => !k.startsWith('.')).sort();
  keys.forEach((key, idx) => {
    const child = node.children[key];
    const isLast = idx === keys.length - 1;
    const connector = isLast ? '└── ' : '├── ';
    const color = child.type === 'dir' ? 'blue' : child.permissions.includes('x') ? 'green' : 'white';
    out.push(line(`${prefix}${connector}${child.name}`, color));
    if (child.type === 'dir') {
      const nextPrefix = prefix + (isLast ? '    ' : '│   ');
      out.push(...buildTree(child, nextPrefix, false));
    }
  });
  return out;
}

function findRecursive(node, currentPath, nameFilter, typeFilter, out) {
  const matchesType =
    !typeFilter ||
    (typeFilter === 'f' && node.type === 'file') ||
    (typeFilter === 'd' && node.type === 'dir');
  let matchesName = true;
  if (nameFilter) {
    const regexStr = '^' + nameFilter.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$';
    matchesName = new RegExp(regexStr, 'i').test(node.name);
  }
  if (matchesType && matchesName) {
    out.push(line(currentPath, node.type === 'dir' ? 'blue' : 'white'));
  }
  if (node.type === 'dir') {
    Object.keys(node.children)
      .sort()
      .forEach((k) => {
        const childPath = currentPath === '/' ? `/${k}` : `${currentPath}/${k}`;
        findRecursive(node.children[k], childPath, nameFilter, typeFilter, out);
      });
  }
}

function grepRecursive(node, currentPath, pattern, ignoreCase, showNums, out) {
  if (node.type === 'file') {
    const flags = ignoreCase ? 'i' : '';
    const regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
    node.content.split('\n').forEach((l, idx) => {
      if (regex.test(l)) {
        const prefix = showNums ? `${currentPath}:${idx + 1}: ` : `${currentPath}: `;
        out.push(line(`${prefix}${l}`, 'green'));
      }
    });
  } else if (node.type === 'dir') {
    Object.keys(node.children).forEach((k) => {
      const childPath = currentPath === '/' ? `/${k}` : `${currentPath}/${k}`;
      grepRecursive(node.children[k], childPath, pattern, ignoreCase, showNums, out);
    });
  }
}

function expandWildcardArg(arg, cwd, fsTree) {
  if (!arg || (!arg.includes('*') && !arg.includes('?'))) return [arg];
  const slashIdx = arg.lastIndexOf('/');
  const dirPart = slashIdx >= 0 ? arg.slice(0, slashIdx + 1) : '';
  const pattern = slashIdx >= 0 ? arg.slice(slashIdx + 1) : arg;
  const dirAbs = resolvePath(cwd, dirPart || '.');
  const dirNode = getNode(fsTree, dirAbs);
  if (!dirNode || dirNode.type !== 'dir') return [arg];
  const rx = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
  const matches = Object.keys(dirNode.children)
    .filter((name) => rx.test(name))
    .sort()
    .map((name) => `${dirPart}${name}`);
  return matches.length > 0 ? matches : [arg];
}

function getManualPage(topic) {
  const t = (topic || '').toLowerCase();
  const tool = KALI_TOOLS.find((x) => x.command === t || x.id === t);
  if (tool) {
    return [
      line(`${tool.name.toUpperCase()}(1)              Kali Linux Manual              ${tool.name.toUpperCase()}(1)`, 'cyan'),
      line('', 'white'),
      line('NAME', 'yellow'),
      line(`    ${tool.command} - ${tool.tagline}`, 'white'),
      line('', 'white'),
      line('DESCRIPTION', 'yellow'),
      line(`    ${tool.description}`, 'white'),
      line('', 'white'),
      line('PURPOSE', 'yellow'),
      line(`    ${tool.purpose}`, 'white'),
      line('', 'white'),
      line('SAFE LAB EXAMPLES', 'yellow'),
      ...tool.exampleCommands.map((ex) => line(`    $ ${ex}`, 'green')),
      line('', 'white'),
      line('SAFETY NOTICE', 'red'),
      line(`    ${tool.safetyNote}`, 'yellow'),
    ];
  }

  for (const sec of HANDBOOK_SECTIONS) {
    const cmd = (sec.commands || []).find((c) => c.name.toLowerCase() === t || c.name.toLowerCase().startsWith(t + ' '));
    if (cmd) {
      return [
        line(`${cmd.name.toUpperCase()}(1)              Kali Handbook Manual`, 'cyan'),
        line(''),
        line('SYNTAX', 'yellow'),
        line(`    ${cmd.syntax}`, 'green'),
        line('DESCRIPTION', 'yellow'),
        line(`    ${cmd.description}`, 'white'),
        line('PARAMETERS', 'yellow'),
        ...(cmd.parameters || []).map((p) => line(`    ${p.flag.padEnd(18, ' ')} ${p.detail}`, 'white')),
        line('EXAMPLE', 'yellow'),
        line(`    $ ${cmd.example}`, 'cyan'),
        line('SAFETY', 'yellow'),
        line(`    ${cmd.safety}`, 'yellow'),
      ];
    }
  }
  return null;
}

export function getCompletions(rawInput, cwd, fsTree) {
  const parts = rawInput.split(/\s+/);
  const trailingSpace = /\s$/.test(rawInput);
  if (parts.length <= 1 && !trailingSpace) {
    const prefix = parts[0] || '';
    const matches = ALL_COMMANDS.filter((c) => c.startsWith(prefix)).sort();
    if (matches.length === 1) {
      return { completed: matches[0] + ' ', suggestions: [] };
    }
    return { completed: null, suggestions: matches };
  }

  const lastArg = trailingSpace ? '' : parts[parts.length - 1];
  const slashIdx = lastArg.lastIndexOf('/');
  const dirPart = slashIdx >= 0 ? lastArg.slice(0, slashIdx + 1) : '';
  const namePrefix = slashIdx >= 0 ? lastArg.slice(slashIdx + 1) : lastArg;
  const targetDirAbs = resolvePath(cwd, dirPart || '.');
  const dirNode = getNode(fsTree, targetDirAbs);
  if (!dirNode || dirNode.type !== 'dir') {
    return { completed: null, suggestions: [] };
  }
  const candidates = Object.keys(dirNode.children)
    .filter((name) => name.startsWith(namePrefix))
    .sort()
    .map((name) => (dirNode.children[name].type === 'dir' ? `${dirPart}${name}/` : `${dirPart}${name}`));

  if (candidates.length === 1) {
    const base = trailingSpace ? rawInput : rawInput.slice(0, rawInput.length - lastArg.length);
    return { completed: base + candidates[0], suggestions: [] };
  }
  return { completed: null, suggestions: candidates };
}

function runPipelineStage(stageRaw, state, stdinLines = null) {
  const {
    cwd,
    fsTree,
    historyList,
    installedPackages,
    openApp,
    activeUser,
    activeHome,
    sudoAuthenticated,
    aliases,
    umaskVal,
  } = state;

  let tokens = tokenize(stageRaw);
  if (tokens.length === 0) return { lines: [] };

  // Expand built-in / session aliases
  const defaultAliases = { ll: 'ls -la', la: 'ls -a', l: 'ls -l', ...aliases };
  if (defaultAliases[tokens[0]]) {
    tokens = [...tokenize(defaultAliases[tokens[0]]), ...tokens.slice(1)];
  }

  let effectiveUser = activeUser;
  let usedSudo = false;
  let updatedFsFromLog = fsTree;

  // Handle sudo / sudo -i / sudo su / sudo -u <user>
  if (tokens[0] === 'sudo') {
    usedSudo = true;
    const rest = tokens.slice(1);
    if (rest.length === 0) {
      return { lines: [line('usage: sudo [-i | -u user] <command>', 'yellow')] };
    }

    if (!isUserInSudo(fsTree, activeUser)) {
      const nextFs = appendAuthLog(fsTree, `sudo: ${activeUser} : user NOT in sudoers ; COMMAND=${rest.join(' ')}`);
      return {
        newFs: nextFs,
        isError: true,
        lines: [line(`${activeUser} is not in the sudoers file. This incident will be reported.`, 'red')],
      };
    }

    if (activeUser !== 'root' && !sudoAuthenticated) {
      return {
        authPrompt: {
          type: 'sudo',
          user: activeUser,
          message: `[sudo] password for ${activeUser}: `,
          pendingCommand: state.originalRawLine,
        },
        lines: [],
      };
    }

    updatedFsFromLog = appendAuthLog(fsTree, `sudo: ${activeUser} : TTY=pts/0 ; PWD=${cwd} ; USER=root ; COMMAND=${rest.join(' ')}`);

    if (rest[0] === '-i') {
      return {
        newFs: updatedFsFromLog,
        switchUser: 'root',
        newCwd: '/root',
        newHome: '/root',
        pushSession: true,
        lines: [line('[sudo] Root login shell started (/root). Type "exit" to return.', 'red')],
      };
    }

    if (rest[0] === 'su') {
      const target = rest.find((a) => a !== 'su' && a !== '-') || 'root';
      const loginShell = rest.includes('-');
      const passwdEntry = parsePasswd(updatedFsFromLog).find((u) => u.username === target);
      if (!passwdEntry) {
        return { newFs: updatedFsFromLog, isError: true, lines: [line(`su: user ${target} does not exist`, 'red')] };
      }
      return {
        newFs: updatedFsFromLog,
        switchUser: target,
        newCwd: loginShell ? passwdEntry.home : cwd,
        newHome: passwdEntry.home,
        pushSession: true,
        lines: [line(`Switched to ${target} session. Type "exit" to return to ${activeUser}.`, target === 'root' ? 'red' : 'cyan')],
      };
    }

    if (rest[0] === '-u' && rest[1]) {
      const targetU = rest[1];
      const passwdEntry = parsePasswd(updatedFsFromLog).find((u) => u.username === targetU);
      if (!passwdEntry) {
        return { newFs: updatedFsFromLog, isError: true, lines: [line(`sudo: unknown user: ${targetU}`, 'red')] };
      }
      effectiveUser = targetU;
      tokens = rest.slice(2);
      if (tokens.length === 0) return { newFs: updatedFsFromLog, lines: [line('usage: sudo -u <user> <command>', 'yellow')] };
    } else {
      effectiveUser = 'root';
      tokens = rest;
    }
  }

  const cmd = tokens[0].toLowerCase();
  const rawArgs = tokens.slice(1);
  // Expand wildcards except for commands expecting regexes/flags directly on pattern first
  const args = rawArgs.flatMap((a, idx) => {
    if (a.startsWith('-') || a.includes('://')) return [a];
    if ((cmd === 'grep' || cmd === 'find' || cmd === 'sed' || cmd === 'awk') && idx === 0) return [a];
    return expandWildcardArg(a, cwd, updatedFsFromLog);
  });

  const requireRoot = (actionLabel) => {
    if (effectiveUser !== 'root') {
      return {
        newFs: updatedFsFromLog,
        isError: true,
        lines: [line(`${actionLabel}: Permission denied (run with sudo or root shell)`, 'red')],
      };
    }
    return null;
  };

  const workingFs = updatedFsFromLog;

  switch (cmd) {
    case 'clear':
      return { action: 'clear', lines: [] };

    case 'exit':
      return {
        action: 'exit',
        newFs: workingFs,
        lines: [line(activeUser === 'root' ? 'logout' : 'Closing terminal session...', 'muted')],
      };

    case 'help':
      return {
        lines: [
          line('Kali Linux Terminal — Browser Sandbox & Remote PTY Shell', 'cyan'),
          line('────────────────────────────────────────────────────────────────────', 'muted'),
          line('Navigation:   pwd, ls [-la], cd, tree, find, locate, which, whereis', 'white'),
          line('Files:        mkdir [-p], rmdir, touch, cat [-n], less, head, tail, nano, cp, mv, rm, stat, file, diff', 'white'),
          line('Text/Pipes:   grep, sed, awk, sort, uniq, wc, cut, tr  (supports | pipes, &&, ;, >, >>)', 'cyan'),
          line('Users/Root:   whoami, id, users, groups, getent, sudo [-i|-u], sudo su, su, adduser, useradd, usermod, userdel, groupadd, passwd, visudo, exit', 'yellow'),
          line('Dev/Runtimes: python3, pip, node, npm, npx, javac, java, git, code', 'cyan'),
          line('System/Net:   neofetch, fastfetch, free, df, du, ps, top, htop, kill, jobs, ip, ifconfig, ping, ss, dig, curl, apt, dpkg', 'white'),
          line('Security:     nmap, wireshark, msfconsole, burpsuite, nikto, gobuster, john, hashcat, aircrack-ng, hydra, sqlmap, ghidra, autopsy, maltego', 'green'),
          line('Handbook:     kali-help | cat ~/kali.txt | Switch to "Remote Kali PTY" tab for genuine Docker Kali shell', 'yellow'),
        ],
      };

    case 'kali-help': {
      const filter = (args[0] || '').toLowerCase();
      const header = [
        line('┌────────────────────────────────────────────────────────────────────┐', 'blue'),
        line('│       KALI LINUX COMMAND HANDBOOK REFERENCE  (~/kali.txt)         │', 'cyan'),
        line('└────────────────────────────────────────────────────────────────────┘', 'blue'),
        line('Browser Sandbox Mode: Virtual permissions + WASM/Worker runtimes. Use Remote Kali PTY for native Linux.', 'yellow'),
        line('', 'white'),
      ];
      const matchingSections = filter
        ? HANDBOOK_SECTIONS.filter(
            (s) =>
              s.title.toLowerCase().includes(filter) ||
              s.summary.toLowerCase().includes(filter) ||
              (s.commands || []).some((c) => c.name.toLowerCase().includes(filter))
          )
        : HANDBOOK_SECTIONS;

      if (matchingSections.length === 0) {
        return { lines: [...header, line(`No handbook topics matching "${filter}". Try "kali-help".`, 'red')] };
      }
      const rows = matchingSections.map((s) =>
        line(`  ${s.title.padEnd(46, ' ')} [${s.level}]`, s.level === 'Beginner' ? 'green' : s.level === 'Intermediate' ? 'cyan' : 'yellow')
      );
      return {
        lines: [
          ...header,
          ...rows,
          line('', 'white'),
          line('Tip: Run "cat ~/kali.txt | grep -i nmap", "man <tool>", or open Command Handbook GUI.', 'cyan'),
        ],
      };
    }

    case 'pwd':
      return { lines: [line(cwd, 'white')] };

    case 'whoami':
      return { lines: [line(effectiveUser, effectiveUser === 'root' ? 'red' : 'green')] };

    case 'id': {
      const targetUser = args[0] || effectiveUser;
      const passwd = parsePasswd(workingFs);
      if (!passwd.some((u) => u.username === targetUser)) {
        return { isError: true, lines: [line(`id: '${targetUser}': no such user`, 'red')] };
      }
      return { lines: [line(formatIdOutput(workingFs, targetUser), 'white')] };
    }

    case 'users': {
      const users = parsePasswd(workingFs)
        .filter((u) => u.uid === 0 || u.uid >= 1000)
        .map((u) => u.username);
      return { lines: [line(Array.from(new Set([activeUser, ...users])).join(' '), 'white')] };
    }

    case 'groups': {
      const targetUser = args[0] || effectiveUser;
      const passwd = parsePasswd(workingFs);
      if (!passwd.some((u) => u.username === targetUser)) {
        return { isError: true, lines: [line(`groups: '${targetUser}': no such user`, 'red')] };
      }
      const g = getUserGroups(workingFs, targetUser);
      return { lines: [line(args[0] ? `${targetUser} : ${g.join(' ')}` : g.join(' '), 'white')] };
    }

    case 'getent': {
      const db = (args[0] || '').toLowerCase();
      const key = args[1];
      if (db === 'passwd') {
        const rows = parsePasswd(workingFs)
          .filter((u) => !key || u.username === key)
          .map((u) => line(`${u.username}:x:${u.uid}:${u.gid}:${u.gecos}:${u.home}:${u.shell}`, 'white'));
        return { lines: rows };
      }
      if (db === 'group') {
        const rows = parseGroups(workingFs)
          .filter((g) => !key || g.name === key)
          .map((g) => line(`${g.name}:x:${g.gid}:${g.members.join(',')}`, 'white'));
        return { lines: rows };
      }
      return { isError: true, lines: [line('Usage: getent [passwd|group] [key]', 'yellow')] };
    }

    case 'su': {
      const loginShell = args.includes('-');
      const targetUser = args.find((a) => a !== '-' && !a.startsWith('-')) || 'root';
      const passwdEntry = parsePasswd(workingFs).find((u) => u.username === targetUser);
      if (!passwdEntry) {
        return { isError: true, lines: [line(`su: user ${targetUser} does not exist`, 'red')] };
      }
      if (activeUser === 'root') {
        return {
          switchUser: targetUser,
          newCwd: loginShell ? passwdEntry.home : cwd,
          newHome: passwdEntry.home,
          pushSession: true,
          lines: [line(`Switched to ${targetUser}. Type "exit" to return.`, 'cyan')],
        };
      }
      return {
        authPrompt: {
          type: 'su',
          targetUser,
          targetHome: passwdEntry.home,
          loginShell,
          message: `Password for ${targetUser}: `,
        },
        lines: [],
      };
    }

    case 'passwd': {
      const targetUser = args[0] || effectiveUser;
      if (targetUser !== effectiveUser && effectiveUser !== 'root') {
        return { isError: true, lines: [line('passwd: You may not view or modify password information for another user.', 'red')] };
      }
      const passwd = parsePasswd(workingFs);
      if (!passwd.some((u) => u.username === targetUser)) {
        return { isError: true, lines: [line(`passwd: user '${targetUser}' does not exist`, 'red')] };
      }
      return {
        authPrompt: {
          type: 'passwd',
          targetUser,
          message: `New password for ${targetUser} (virtual): `,
        },
        lines: [],
      };
    }

    case 'adduser':
    case 'useradd': {
      const denied = requireRoot(cmd);
      if (denied) return denied;
      const username = args.find((a) => !a.startsWith('-'));
      if (!username) return { newFs: workingFs, isError: true, lines: [line(`Usage: ${cmd} <username>`, 'yellow')] };
      const res = createVirtualUser(workingFs, username);
      if (!res.ok) return { newFs: workingFs, isError: true, lines: [line(res.error, 'red')] };
      const logged = appendAuthLog(res.fs, `${cmd}: new user: name=${username}, UID=${res.uid}, home=${res.home}`);
      return {
        newFs: logged,
        lines: [
          line(`Adding user \`${username}' ...`, 'cyan'),
          line(`Adding new group \`${username}' (${res.uid}) ...`, 'white'),
          line(`Adding new user \`${username}' (${res.uid}) with group \`${username}' ...`, 'white'),
          line(`Creating home directory \`${res.home}' ...`, 'green'),
          line(`Default virtual password set to 'kali' (change with: sudo passwd ${username})`, 'yellow'),
        ],
      };
    }

    case 'userdel': {
      const denied = requireRoot('userdel');
      if (denied) return denied;
      const removeHome = args.includes('-r');
      const username = args.find((a) => !a.startsWith('-'));
      if (!username) return { newFs: workingFs, isError: true, lines: [line('Usage: userdel [-r] <username>', 'yellow')] };
      const res = deleteVirtualUser(workingFs, username, removeHome);
      if (!res.ok) return { newFs: workingFs, isError: true, lines: [line(res.error, 'red')] };
      const logged = appendAuthLog(res.fs, `userdel: delete user '${username}'`);
      return { newFs: logged, lines: [line(`Removed user '${username}'.`, 'green')] };
    }

    case 'usermod': {
      const denied = requireRoot('usermod');
      if (denied) return denied;
      const append = args.includes('-a') || args.includes('-aG');
      const gIdx = args.findIndex((a) => a === '-G' || a === '-aG');
      const groupCsv = gIdx >= 0 ? args[gIdx + 1] : null;
      const username = args.filter((a, idx) => !a.startsWith('-') && idx !== gIdx + 1).pop();
      if (!groupCsv || !username) {
        return { newFs: workingFs, isError: true, lines: [line('Usage: usermod -aG <group1,group2> <username>', 'yellow')] };
      }
      const res = modifyUserGroups(workingFs, username, groupCsv.split(',').filter(Boolean), append);
      if (!res.ok) return { newFs: workingFs, isError: true, lines: [line(res.error, 'red')] };
      const logged = appendAuthLog(res.fs, `usermod: add '${username}' to group '${groupCsv}'`);
      return { newFs: logged, lines: [line(`Updated group memberships for ${username}.`, 'green')] };
    }

    case 'groupadd': {
      const denied = requireRoot('groupadd');
      if (denied) return denied;
      const groupName = args.find((a) => !a.startsWith('-'));
      if (!groupName) return { newFs: workingFs, isError: true, lines: [line('Usage: groupadd <group>', 'yellow')] };
      const res = createVirtualGroup(workingFs, groupName);
      if (!res.ok) return { newFs: workingFs, isError: true, lines: [line(res.error, 'red')] };
      return { newFs: appendAuthLog(res.fs, `groupadd: group '${groupName}' added`), lines: [] };
    }

    case 'groupdel': {
      const denied = requireRoot('groupdel');
      if (denied) return denied;
      const groupName = args.find((a) => !a.startsWith('-'));
      if (!groupName) return { newFs: workingFs, isError: true, lines: [line('Usage: groupdel <group>', 'yellow')] };
      const res = deleteVirtualGroup(workingFs, groupName);
      if (!res.ok) return { newFs: workingFs, isError: true, lines: [line(res.error, 'red')] };
      return { newFs: appendAuthLog(res.fs, `groupdel: group '${groupName}' deleted`), lines: [] };
    }

    case 'groupmod': {
      const denied = requireRoot('groupmod');
      if (denied) return denied;
      return { newFs: workingFs, lines: [line('groupmod: virtual /etc/group verified cleanly.', 'cyan')] };
    }

    case 'gpasswd': {
      const denied = requireRoot('gpasswd');
      if (denied) return denied;
      if (args.includes('-d') && args.length >= 3) {
        const user = args[1];
        const group = args[2];
        const res = removeUserFromGroup(workingFs, user, group);
        if (!res.ok) return { newFs: workingFs, isError: true, lines: [line(res.error, 'red')] };
        return { newFs: res.fs, lines: [line(`Removing user ${user} from group ${group}`, 'green')] };
      }
      return { newFs: workingFs, isError: true, lines: [line('Usage: gpasswd -d <user> <group>', 'yellow')] };
    }

    case 'visudo': {
      const denied = requireRoot('visudo');
      if (denied) return denied;
      const node = getNode(workingFs, '/etc/sudoers');
      return {
        action: 'nano',
        newFs: workingFs,
        nanoFile: {
          path: '/etc/sudoers',
          displayPath: '/etc/sudoers',
          content: node ? node.content : 'root ALL=(ALL:ALL) ALL\n%sudo ALL=(ALL:ALL) ALL\n',
        },
        lines: [],
      };
    }

    case 'hostname':
      return { lines: [line('kali', 'white')] };

    case 'date':
      return { lines: [line(new Date().toString(), 'white')] };

    case 'uptime':
      return { lines: [line(` ${new Date().toTimeString().slice(0, 8)} up 42 min,  1 user,  load average: 0.24, 0.19, 0.14`, 'white')] };

    case 'uname': {
      const flag = args[0] || '-s';
      if (flag === '-a') return { lines: [line('Linux kali 6.11.2-kali-amd64 #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux', 'white')] };
      if (flag === '-r') return { lines: [line('6.11.2-kali-amd64', 'white')] };
      if (flag === '-m') return { lines: [line('x86_64', 'white')] };
      return { lines: [line('Linux', 'white')] };
    }

    case 'umask':
      return { lines: [line(umaskVal || '0022', 'white')] };

    case 'alias':
      return {
        lines: [
          line("alias ll='ls -la'", 'white'),
          line("alias la='ls -a'", 'white'),
          line("alias l='ls -l'", 'white'),
          ...Object.entries(aliases || {}).map(([k, v]) => line(`alias ${k}='${v}'`, 'white')),
        ],
      };

    case 'env':
      return {
        lines: [
          line(`USER=${activeUser}`, 'white'),
          line(`LOGNAME=${activeUser}`, 'white'),
          line(`HOME=${activeHome}`, 'white'),
          line(`PWD=${cwd}`, 'white'),
          line('SHELL=/usr/bin/zsh', 'white'),
          line('XDG_CURRENT_DESKTOP=XFCE', 'white'),
          line('TERM=xterm-256color', 'white'),
          line('PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', 'white'),
          line('KALI_ENV_MODE=browser-sandbox', 'cyan'),
        ],
      };

    case 'echo': {
      const text = args
        .join(' ')
        .replace(/\$HOME/g, activeHome)
        .replace(/\$USER/g, effectiveUser)
        .replace(/\$PWD/g, cwd)
        .replace(/\$XDG_CURRENT_DESKTOP/g, 'XFCE');
      return { lines: [line(text, 'white')] };
    }

    case 'history': {
      const limit = args[0] ? Math.max(1, parseInt(args[0], 10) || historyList.length) : historyList.length;
      const slice = historyList.slice(-limit);
      const startIdx = historyList.length - slice.length + 1;
      return {
        lines: slice.map((item, i) => line(`  ${String(startIdx + i).padStart(4, ' ')}  ${item}`, 'white')),
      };
    }

    case 'cd': {
      const target = args[0] || '~';
      const resolved = resolvePath(cwd, target === '~' ? activeHome : target.startsWith('~/') ? `${activeHome}/${target.slice(2)}` : target);
      const node = getNode(workingFs, resolved);
      if (!node) return { isError: true, lines: [line(`cd: no such file or directory: ${target}`, 'red')] };
      if (node.type !== 'dir') return { isError: true, lines: [line(`cd: not a directory: ${target}`, 'red')] };
      return { newCwd: resolved, newFs: workingFs, lines: [] };
    }

    case 'ls': {
      let showAll = false;
      let longFmt = false;
      let humanFmt = false;
      const targets = [];
      args.forEach((a) => {
        if (a.startsWith('-')) {
          if (a.includes('a') || a.includes('A')) showAll = true;
          if (a.includes('l')) longFmt = true;
          if (a.includes('h')) humanFmt = true;
        } else {
          targets.push(a);
        }
      });
      const targetArg = targets[0] || '.';
      const resolved = resolvePath(cwd, targetArg === '~' ? activeHome : targetArg.startsWith('~/') ? `${activeHome}/${targetArg.slice(2)}` : targetArg);
      const node = getNode(workingFs, resolved);
      if (!node) return { isError: true, lines: [line(`ls: cannot access '${targetArg}': No such file or directory`, 'red')] };
      const fmtSize = (bytes) => {
        if (!humanFmt) return String(bytes).padStart(6, ' ');
        if (bytes < 1024) return `${bytes}B`.padStart(6, ' ');
        return `${(bytes / 1024).toFixed(1)}K`.padStart(6, ' ');
      };
      if (node.type === 'file') {
        return {
          lines: [
            line(
              longFmt
                ? `${node.permissions} 1 ${node.owner} ${node.group} ${fmtSize(node.size)} ${node.modified} ${node.name}`
                : node.name,
              'white'
            ),
          ],
        };
      }
      const keys = Object.keys(node.children)
        .filter((k) => showAll || !k.startsWith('.'))
        .sort();
      if (keys.length === 0) return { lines: [] };
      if (longFmt) {
        const out = [line(`total ${keys.length * 4}`, 'muted')];
        keys.forEach((k) => {
          const c = node.children[k];
          const size = c.type === 'dir' ? 4096 : c.size;
          const color = c.type === 'dir' ? 'blue' : c.permissions.includes('x') ? 'green' : 'white';
          out.push(
            line(
              `${c.permissions} 1 ${(c.owner || 'krishna').padEnd(7, ' ')} ${(c.group || c.owner || 'krishna').padEnd(7, ' ')} ${fmtSize(size)} ${c.modified} ${c.name}${c.type === 'dir' ? '/' : ''}`,
              color
            )
          );
        });
        return { lines: out };
      }
      return {
        lines: keys.map((k) => {
          const c = node.children[k];
          const color = c.type === 'dir' ? 'blue' : c.permissions.includes('x') ? 'green' : 'white';
          return line(`${c.name}${c.type === 'dir' ? '/' : ''}`, color);
        }),
      };
    }

    case 'mkdir': {
      const recursive = args.includes('-p');
      const targets = args.filter((a) => !a.startsWith('-'));
      if (targets.length === 0) return { isError: true, lines: [line('mkdir: missing operand', 'red')] };
      let currentFs = workingFs;
      const errors = [];
      for (const t of targets) {
        const abs = resolvePath(cwd, t);
        if (!canWritePath(currentFs, abs, effectiveUser)) {
          errors.push(line(`mkdir: cannot create directory '${t}': Permission denied`, 'red'));
          continue;
        }
        const res = mkdir(currentFs, abs, recursive, effectiveUser);
        if (!res.ok) errors.push(line(res.error, 'red'));
        else currentFs = res.fs;
      }
      return { newFs: currentFs, isError: errors.length > 0, lines: errors };
    }

    case 'rmdir': {
      const targets = args.filter((a) => !a.startsWith('-'));
      if (targets.length === 0) return { isError: true, lines: [line('rmdir: missing operand', 'red')] };
      let currentFs = workingFs;
      const errors = [];
      for (const t of targets) {
        const abs = resolvePath(cwd, t);
        const node = getNode(currentFs, abs);
        if (!node) {
          errors.push(line(`rmdir: failed to remove '${t}': No such file or directory`, 'red'));
        } else if (node.type !== 'dir') {
          errors.push(line(`rmdir: failed to remove '${t}': Not a directory`, 'red'));
        } else if (Object.keys(node.children || {}).length > 0) {
          errors.push(line(`rmdir: failed to remove '${t}': Directory not empty`, 'red'));
        } else if (!canWritePath(currentFs, abs, effectiveUser)) {
          errors.push(line(`rmdir: failed to remove '${t}': Permission denied`, 'red'));
        } else {
          const res = removeNode(currentFs, abs, false);
          if (res.ok) currentFs = res.fs;
          else errors.push(line(res.error, 'red'));
        }
      }
      return { newFs: currentFs, isError: errors.length > 0, lines: errors };
    }

    case 'touch': {
      if (args.length === 0) return { isError: true, lines: [line('touch: missing file operand', 'red')] };
      let currentFs = workingFs;
      const errors = [];
      for (const t of args) {
        const abs = resolvePath(cwd, t);
        if (!canWritePath(currentFs, abs, effectiveUser)) {
          errors.push(line(`touch: cannot touch '${t}': Permission denied`, 'red'));
          continue;
        }
        const existing = getNode(currentFs, abs);
        if (existing && existing.type === 'dir') continue;
        const res = writeFile(currentFs, abs, existing ? existing.content : '', { owner: effectiveUser });
        if (!res.ok) errors.push(line(res.error, 'red'));
        else currentFs = res.fs;
      }
      return { newFs: currentFs, isError: errors.length > 0, lines: errors };
    }

    case 'cat':
    case 'less': {
      const showNums = args.includes('-n');
      const targets = args.filter((a) => !a.startsWith('-'));
      if (targets.length === 0) {
        if (stdinLines) {
          return { lines: stdinLines.map((l, idx) => line(showNums ? `${String(idx + 1).padStart(4, ' ')}  ${l}` : l, 'white')) };
        }
        return { isError: true, lines: [line(`${cmd}: missing file operand`, 'red')] };
      }
      const out = [];
      for (const t of targets) {
        const abs = resolvePath(cwd, t);
        const node = getNode(workingFs, abs);
        if (!node) {
          out.push(line(`${cmd}: ${t}: No such file or directory`, 'red'));
        } else if (node.type === 'dir') {
          out.push(line(`${cmd}: ${t}: Is a directory`, 'red'));
        } else {
          const all = node.content.split('\n');
          const slice = cmd === 'less' ? all.slice(0, 120) : all;
          slice.forEach((l, idx) => {
            out.push(line(showNums ? `${String(idx + 1).padStart(4, ' ')}  ${l}` : l, 'white'));
          });
          if (cmd === 'less' && all.length > 120) {
            out.push(line(`-- (less pager preview: showing 120 of ${all.length} lines; open in nano/VS Code for full file) --`, 'yellow'));
          }
        }
      }
      return { lines: out };
    }

    case 'stat': {
      if (!args[0]) return { isError: true, lines: [line('stat: missing operand', 'red')] };
      const abs = resolvePath(cwd, args[0]);
      const node = getNode(workingFs, abs);
      if (!node) return { isError: true, lines: [line(`stat: cannot stat '${args[0]}': No such file or directory`, 'red')] };
      return {
        lines: [
          line(`  File: ${abs}`, 'cyan'),
          line(`  Size: ${node.type === 'dir' ? 4096 : node.size}\t\tType: ${node.type === 'dir' ? 'directory' : 'regular file'}`, 'white'),
          line(`Access: (${node.permissions})\tUid: (${node.owner})\tGid: (${node.group || node.owner})`, 'green'),
          line(`Modify: ${node.modified}`, 'white'),
        ],
      };
    }

    case 'file': {
      if (!args[0]) return { isError: true, lines: [line('Usage: file <path>', 'yellow')] };
      const abs = resolvePath(cwd, args[0]);
      const node = getNode(workingFs, abs);
      if (!node) return { isError: true, lines: [line(`${args[0]}: cannot open (${args[0]}: No such file or directory)`, 'red')] };
      if (node.type === 'dir') return { lines: [line(`${args[0]}: directory`, 'blue')] };
      const ext = args[0].split('.').pop().toLowerCase();
      const desc =
        ext === 'py' ? 'Python script, ASCII text executable' :
        ext === 'js' ? 'JavaScript source, UTF-8 Unicode text' :
        ext === 'java' ? 'Java source, UTF-8 Unicode text' :
        ext === 'html' ? 'HTML document, UTF-8 Unicode text' :
        ext === 'json' ? 'JSON text data' :
        ext === 'sh' ? 'Bourne-Again shell script, ASCII text executable' :
        'ASCII / UTF-8 text';
      return { lines: [line(`${args[0]}: ${desc}`, 'white')] };
    }

    case 'nano': {
      const target = args[0];
      if (!target) return { isError: true, lines: [line('Usage: nano <filename>', 'yellow')] };
      const abs = resolvePath(cwd, target);
      const existing = getNode(workingFs, abs);
      if (existing && existing.type === 'dir') {
        return { isError: true, lines: [line(`nano: ${target}: Is a directory`, 'red')] };
      }
      if (!canWritePath(workingFs, abs, effectiveUser)) {
        return { isError: true, lines: [line(`nano: ${target}: Permission denied (use sudo nano ${target})`, 'red')] };
      }
      return {
        action: 'nano',
        newFs: workingFs,
        nanoFile: {
          path: abs,
          displayPath: toDisplayPath(abs),
          owner: effectiveUser,
          content: existing ? existing.content : '',
        },
        lines: [],
      };
    }

    case 'cp': {
      const recursive = args.includes('-r') || args.includes('-R');
      const paths = args.filter((a) => !a.startsWith('-'));
      if (paths.length < 2) return { isError: true, lines: [line('cp: missing destination file operand', 'red')] };
      const destAbs = resolvePath(cwd, paths[1]);
      if (!canWritePath(workingFs, destAbs, effectiveUser)) {
        return { isError: true, lines: [line(`cp: cannot create '${paths[1]}': Permission denied`, 'red')] };
      }
      const res = copyNode(workingFs, resolvePath(cwd, paths[0]), destAbs, recursive);
      if (!res.ok) return { isError: true, lines: [line(res.error, 'red')] };
      return { newFs: res.fs, lines: [] };
    }

    case 'mv': {
      const paths = args.filter((a) => !a.startsWith('-'));
      if (paths.length < 2) return { isError: true, lines: [line('mv: missing destination file operand', 'red')] };
      const srcAbs = resolvePath(cwd, paths[0]);
      const destAbs = resolvePath(cwd, paths[1]);
      if (!canWritePath(workingFs, srcAbs, effectiveUser) || !canWritePath(workingFs, destAbs, effectiveUser)) {
        return { isError: true, lines: [line(`mv: Permission denied`, 'red')] };
      }
      const res = moveNode(workingFs, srcAbs, destAbs);
      if (!res.ok) return { isError: true, lines: [line(res.error, 'red')] };
      return { newFs: res.fs, lines: [] };
    }

    case 'rm': {
      const recursive = args.some((a) => a.startsWith('-') && (a.includes('r') || a.includes('R')));
      const paths = args.filter((a) => !a.startsWith('-'));
      if (paths.length === 0) return { isError: true, lines: [line('rm: missing operand', 'red')] };
      let currentFs = workingFs;
      const errors = [];
      for (const p of paths) {
        const abs = resolvePath(cwd, p);
        if (!canWritePath(currentFs, abs, effectiveUser)) {
          errors.push(line(`rm: cannot remove '${p}': Permission denied`, 'red'));
          continue;
        }
        const res = removeNode(currentFs, abs, recursive);
        if (!res.ok) errors.push(line(res.error, 'red'));
        else currentFs = res.fs;
      }
      return { newFs: currentFs, isError: errors.length > 0, lines: errors };
    }

    case 'chmod': {
      if (args.length < 2) return { isError: true, lines: [line('Usage: chmod <+x|755> <file>', 'yellow')] };
      const abs = resolvePath(cwd, args[1]);
      if (!canWritePath(workingFs, abs, effectiveUser)) {
        return { isError: true, lines: [line(`chmod: changing permissions of '${args[1]}': Operation not permitted`, 'red')] };
      }
      const res = chmodNode(workingFs, abs, args[0]);
      if (!res.ok) return { isError: true, lines: [line(res.error, 'red')] };
      return { newFs: res.fs, lines: [] };
    }

    case 'chown': {
      if (effectiveUser !== 'root') {
        return { isError: true, lines: [line(`chown: changing ownership: Operation not permitted (requires sudo)`, 'red')] };
      }
      if (args.length < 2) return { isError: true, lines: [line('Usage: chown <owner[:group]> <file>', 'yellow')] };
      const res = chownNode(workingFs, resolvePath(cwd, args[1]), args[0]);
      if (!res.ok) return { isError: true, lines: [line(res.error, 'red')] };
      return { newFs: res.fs, lines: [] };
    }

    case 'code': {
      if (openApp) {
        const target = args[0] ? resolvePath(cwd, args[0]) : undefined;
        openApp('vscode', target ? { filePath: target } : {});
        return { lines: [line('Opening Visual Studio Code...', 'cyan')] };
      }
      return { lines: [line('VS Code launcher unavailable in current context.', 'yellow')] };
    }

    case 'tree': {
      const target = args[0] || '.';
      const abs = resolvePath(cwd, target);
      const node = getNode(workingFs, abs);
      if (!node) return { isError: true, lines: [line(`tree: '${target}': No such directory`, 'red')] };
      return { lines: buildTree(node) };
    }

    case 'find': {
      const startArg = args[0] && !args[0].startsWith('-') ? args[0] : '.';
      const abs = resolvePath(cwd, startArg);
      const node = getNode(workingFs, abs);
      if (!node) return { isError: true, lines: [line(`find: '${startArg}': No such file or directory`, 'red')] };
      const nameIdx = args.findIndex((a) => a === '-name' || a === '-iname');
      const nameFilter = nameIdx >= 0 ? args[nameIdx + 1] : null;
      const typeIdx = args.indexOf('-type');
      const typeFilter = typeIdx >= 0 ? args[typeIdx + 1] : null;
      const out = [];
      findRecursive(node, abs, nameFilter, typeFilter, out);
      return { lines: out.length ? out : [line('(no matching files)', 'muted')] };
    }

    case 'locate': {
      const q = args[0];
      if (!q) return { isError: true, lines: [line('Usage: locate <name-pattern>', 'yellow')] };
      const rootNode = getNode(workingFs, '/');
      const out = [];
      findRecursive(rootNode, '', `*${q}*`, null, out);
      return { lines: out.length ? out.slice(0, 60) : [line(`locate: no entries matching '${q}'`, 'muted')] };
    }

    case 'grep': {
      let ignoreCase = false;
      let showNums = false;
      let recursive = false;
      let invert = false;
      const nonFlags = [];
      args.forEach((a) => {
        if (a.startsWith('-')) {
          if (a.includes('i')) ignoreCase = true;
          if (a.includes('n')) showNums = true;
          if (a.includes('r') || a.includes('R')) recursive = true;
          if (a.includes('v')) invert = true;
        } else {
          nonFlags.push(a);
        }
      });
      if (stdinLines && nonFlags.length === 1) {
        const pattern = nonFlags[0];
        const rx = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), ignoreCase ? 'i' : '');
        const out = [];
        stdinLines.forEach((l, idx) => {
          const hit = rx.test(l);
          if ((hit && !invert) || (!hit && invert)) {
            out.push(line(showNums ? `${idx + 1}: ${l}` : l, 'green'));
          }
        });
        return { lines: out };
      }
      if (nonFlags.length < 2) return { isError: true, lines: [line('Usage: grep [OPTIONS] PATTERN [FILE]', 'yellow')] };
      const [pattern, target] = nonFlags;
      const abs = resolvePath(cwd, target);
      const node = getNode(workingFs, abs);
      if (!node) return { isError: true, lines: [line(`grep: ${target}: No such file or directory`, 'red')] };
      if (node.type === 'dir' && !recursive) {
        return { isError: true, lines: [line(`grep: ${target}: Is a directory (use -r)`, 'red')] };
      }
      const out = [];
      grepRecursive(node, abs, pattern, ignoreCase, showNums, out);
      return { lines: out.length ? out : [line('(no matches found)', 'muted')] };
    }

    case 'sed': {
      const expr = args.find((a) => !a.startsWith('-'));
      const fileArg = args.filter((a) => !a.startsWith('-'))[1];
      let sourceLines = stdinLines;
      if (fileArg) {
        const node = getNode(workingFs, resolvePath(cwd, fileArg));
        if (!node || node.type !== 'file') return { isError: true, lines: [line(`sed: can't read ${fileArg}`, 'red')] };
        sourceLines = node.content.split('\n');
      }
      if (!expr || !sourceLines) return { isError: true, lines: [line("Usage: sed 's/old/new/g' [file]", 'yellow')] };
      const m = expr.match(/^s(.)(.*?)\1(.*?)\1([gi]*)$/);
      if (!m) return { isError: true, lines: [line(`sed: unsupported expression '${expr}' (use s/pat/rep/g)`, 'red')] };
      const rx = new RegExp(m[2], m[4] || '');
      return { lines: sourceLines.map((l) => line(l.replace(rx, m[3]), 'white')) };
    }

    case 'awk': {
      let sep = /\s+/;
      const nonFlags = [];
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '-F' && args[i + 1]) {
          sep = args[i + 1];
          i++;
        } else if (args[i].startsWith('-F')) {
          sep = args[i].slice(2);
        } else {
          nonFlags.push(args[i]);
        }
      }
      const prog = nonFlags[0] || '{print $0}';
      const fileArg = nonFlags[1];
      let sourceLines = stdinLines;
      if (fileArg) {
        const node = getNode(workingFs, resolvePath(cwd, fileArg));
        if (!node || node.type !== 'file') return { isError: true, lines: [line(`awk: fatal: cannot open file '${fileArg}'`, 'red')] };
        sourceLines = node.content.split('\n');
      }
      if (!sourceLines) return { isError: true, lines: [line("Usage: awk [-F sep] '{print $1}' [file]", 'yellow')] };
      const printMatch = prog.match(/\{print\s+(.*?)\}/);
      if (!printMatch) return { lines: sourceLines.map((l) => line(l, 'white')) };
      const fields = printMatch[1].split(',').map((s) => s.trim());
      return {
        lines: sourceLines.map((l) => {
          const cols = typeof sep === 'string' ? l.split(sep) : l.trim().split(sep);
          const vals = fields.map((f) => {
            if (f === '$0') return l;
            if (f === '$NF') return cols[cols.length - 1] || '';
            const num = f.match(/^\$(\d+)$/);
            if (num) return cols[Number(num[1]) - 1] || '';
            return f.replace(/^"|"$/g, '');
          });
          return line(vals.join(' '), 'white');
        }),
      };
    }

    case 'sort': {
      const reverse = args.includes('-r');
      const unique = args.includes('-u');
      const numeric = args.includes('-n');
      const fileArg = args.find((a) => !a.startsWith('-'));
      let sourceLines = stdinLines;
      if (fileArg) {
        const node = getNode(workingFs, resolvePath(cwd, fileArg));
        if (!node || node.type !== 'file') return { isError: true, lines: [line(`sort: cannot read: ${fileArg}`, 'red')] };
        sourceLines = node.content.split('\n');
      }
      if (!sourceLines) return { isError: true, lines: [line('Usage: sort [-r|-n|-u] [file]', 'yellow')] };
      let list = [...sourceLines];
      if (unique) list = Array.from(new Set(list));
      list.sort((a, b) => (numeric ? (parseFloat(a) || 0) - (parseFloat(b) || 0) : a.localeCompare(b)));
      if (reverse) list.reverse();
      return { lines: list.map((l) => line(l, 'white')) };
    }

    case 'uniq': {
      const countFlag = args.includes('-c');
      const fileArg = args.find((a) => !a.startsWith('-'));
      let sourceLines = stdinLines;
      if (fileArg) {
        const node = getNode(workingFs, resolvePath(cwd, fileArg));
        if (!node || node.type !== 'file') return { isError: true, lines: [line(`uniq: ${fileArg}: No such file`, 'red')] };
        sourceLines = node.content.split('\n');
      }
      if (!sourceLines) return { isError: true, lines: [line('Usage: uniq [-c] [file]', 'yellow')] };
      const out = [];
      for (const l of sourceLines) {
        if (out.length > 0 && out[out.length - 1].text === l) {
          out[out.length - 1].count += 1;
        } else {
          out.push({ text: l, count: 1 });
        }
      }
      return { lines: out.map((o) => line(countFlag ? `${String(o.count).padStart(7, ' ')} ${o.text}` : o.text, 'white')) };
    }

    case 'wc': {
      const lOnly = args.includes('-l');
      const wOnly = args.includes('-w');
      const cOnly = args.includes('-c');
      const fileArg = args.find((a) => !a.startsWith('-'));
      let raw = '';
      if (fileArg) {
        const node = getNode(workingFs, resolvePath(cwd, fileArg));
        if (!node || node.type !== 'file') return { isError: true, lines: [line(`wc: ${fileArg}: No such file`, 'red')] };
        raw = node.content;
      } else if (stdinLines) {
        raw = stdinLines.join('\n');
      } else {
        return { isError: true, lines: [line('Usage: wc [-l|-w|-c] [file]', 'yellow')] };
      }
      const lCount = raw ? raw.split('\n').length : 0;
      const wCount = raw.trim() ? raw.trim().split(/\s+/).length : 0;
      const cCount = raw.length;
      if (lOnly) return { lines: [line(String(lCount), 'white')] };
      if (wOnly) return { lines: [line(String(wCount), 'white')] };
      if (cOnly) return { lines: [line(String(cCount), 'white')] };
      return { lines: [line(`  ${lCount}  ${wCount}  ${cCount}${fileArg ? ' ' + fileArg : ''}`, 'white')] };
    }

    case 'cut': {
      let delim = '\t';
      let fields = [1];
      let fileArg = null;
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '-d' && args[i + 1]) { delim = args[i + 1]; i++; }
        else if (args[i].startsWith('-d')) { delim = args[i].slice(2); }
        else if (args[i] === '-f' && args[i + 1]) { fields = args[i + 1].split(',').map(Number); i++; }
        else if (args[i].startsWith('-f')) { fields = args[i].slice(2).split(',').map(Number); }
        else if (!args[i].startsWith('-')) { fileArg = args[i]; }
      }
      let sourceLines = stdinLines;
      if (fileArg) {
        const node = getNode(workingFs, resolvePath(cwd, fileArg));
        if (!node || node.type !== 'file') return { isError: true, lines: [line(`cut: ${fileArg}: No such file`, 'red')] };
        sourceLines = node.content.split('\n');
      }
      if (!sourceLines) return { isError: true, lines: [line('Usage: cut -d <delim> -f <fields> [file]', 'yellow')] };
      return {
        lines: sourceLines.map((l) => {
          const parts = l.split(delim);
          return line(fields.map((idx) => parts[idx - 1] ?? '').join(delim), 'white');
        }),
      };
    }

    case 'tr': {
      if (args.length < 2 || !stdinLines) return { isError: true, lines: [line('Usage (piped): cmd | tr <set1> <set2>', 'yellow')] };
      const [s1, s2] = args;
      const mapChars = (str) => {
        if (s1 === 'a-z' && s2 === 'A-Z') return str.toUpperCase();
        if (s1 === 'A-Z' && s2 === 'a-z') return str.toLowerCase();
        let out = '';
        for (const ch of str) {
          const idx = s1.indexOf(ch);
          out += idx >= 0 ? (s2[idx] ?? s2[s2.length - 1] ?? ch) : ch;
        }
        return out;
      };
      return { lines: stdinLines.map((l) => line(mapChars(l), 'white')) };
    }

    case 'diff': {
      if (args.length < 2) return { isError: true, lines: [line('Usage: diff <file1> <file2>', 'yellow')] };
      const n1 = getNode(workingFs, resolvePath(cwd, args[0]));
      const n2 = getNode(workingFs, resolvePath(cwd, args[1]));
      if (!n1 || n1.type !== 'file') return { isError: true, lines: [line(`diff: ${args[0]}: No such file`, 'red')] };
      if (!n2 || n2.type !== 'file') return { isError: true, lines: [line(`diff: ${args[1]}: No such file`, 'red')] };
      const a1 = n1.content.split('\n');
      const a2 = n2.content.split('\n');
      const out = [];
      const maxLen = Math.max(a1.length, a2.length);
      for (let i = 0; i < maxLen; i++) {
        if (a1[i] !== a2[i]) {
          if (a1[i] !== undefined) out.push(line(`< ${a1[i]}`, 'red'));
          if (a2[i] !== undefined) out.push(line(`> ${a2[i]}`, 'green'));
        }
      }
      return { lines: out.length ? out : [line('(files are identical)', 'muted')] };
    }

    case 'head':
    case 'tail': {
      let count = 10;
      const files = [];
      for (let i = 0; i < args.length; i++) {
        if (args[i] === '-n' && args[i + 1]) {
          count = Math.max(1, parseInt(args[i + 1], 10) || 10);
          i++;
        } else if (!args[i].startsWith('-')) {
          files.push(args[i]);
        }
      }
      if (files.length === 0) {
        if (stdinLines) {
          const sliced = cmd === 'head' ? stdinLines.slice(0, count) : stdinLines.slice(-count);
          return { lines: sliced.map((l) => line(l, 'white')) };
        }
        return { isError: true, lines: [line(`${cmd}: missing file operand`, 'red')] };
      }
      const abs = resolvePath(cwd, files[0]);
      const node = getNode(workingFs, abs);
      if (!node) return { isError: true, lines: [line(`${cmd}: ${files[0]}: No such file or directory`, 'red')] };
      if (node.type === 'dir') return { isError: true, lines: [line(`${cmd}: ${files[0]}: Is a directory`, 'red')] };
      const allLines = node.content.split('\n');
      const sliced = cmd === 'head' ? allLines.slice(0, count) : allLines.slice(-count);
      return { lines: sliced.map((l) => line(l, 'white')) };
    }

    case 'which':
    case 'whereis': {
      if (!args[0]) return { isError: true, lines: [line(`Usage: ${cmd} <command>`, 'yellow')] };
      if (cmd === 'which' && args.some((a) => a === 'java' || a === 'javac')) {
        return { asyncJob: { type: 'java-version', mode: 'which', targets: args }, lines: [] };
      }
      return {
        lines: args.map((c) => {
          const exists = ALL_COMMANDS.includes(c);
          if (cmd === 'whereis') {
            return exists ? line(`${c}: /usr/bin/${c} /usr/share/man/man1/${c}.1.gz`, 'white') : line(`${c}:`, 'muted');
          }
          return exists ? line(`/usr/bin/${c}`, 'white') : line(`${c} not found`, 'red');
        }),
      };
    }

    case 'man': {
      if (!args[0]) return { lines: [line('What manual page do you want? Try "man nmap" or "man ls".', 'yellow')] };
      const page = getManualPage(args[0]);
      if (!page) return { isError: true, lines: [line(`No manual entry for ${args[0]}. Try "kali-help".`, 'red')] };
      return { lines: page };
    }

    case 'neofetch':
      return { lines: buildNeofetch(false, effectiveUser) };

    case 'fastfetch':
      return { lines: buildNeofetch(true, effectiveUser) };

    case 'free':
      return {
        lines: [
          line('               total        used        free      shared  buff/cache   available', 'cyan'),
          line('Mem:            15Gi       3.8Gi       8.9Gi       210Mi       2.9Gi        11Gi', 'white'),
          line('Swap:          4.0Gi          0B       4.0Gi', 'white'),
        ],
      };

    case 'df':
      return {
        lines: [
          line('Filesystem      Size  Used Avail Use% Mounted on', 'cyan'),
          line('/dev/nvme0n1p2   80G   24G   52G  32% /', 'white'),
          line('tmpfs           7.8G   12M  7.8G   1% /tmp', 'white'),
          line('sim-vfs         512M   14M  498M   3% /home/krishna', 'green'),
        ],
      };

    case 'du':
      return {
        lines: [
          line('1.2M\t~/Documents', 'white'),
          line('240K\t~/Projects', 'white'),
          line('128K\t~/Scripts', 'white'),
          line('2.8M\t.', 'cyan'),
        ],
      };

    case 'lscpu':
      return {
        lines: [
          line('Architecture:            x86_64', 'white'),
          line('CPU op-mode(s):          32-bit, 64-bit', 'white'),
          line('CPU(s):                  8 (Simulated Browser vCPU)', 'cyan'),
          line('Model name:              Kali-Virtual x86_64 Processor @ 3.40GHz', 'white'),
          line('Virtualization:          Browser Sandbox (KVM-Sim)', 'white'),
        ],
      };

    case 'lsblk':
      return {
        lines: [
          line('NAME        MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS', 'cyan'),
          line('nvme0n1     259:0    0   80G  0 disk ', 'white'),
          line('├─nvme0n1p1 259:1    0  512M  0 part /boot/efi', 'white'),
          line('└─nvme0n1p2 259:2    0 79.5G  0 part /', 'green'),
        ],
      };

    case 'ps':
      return {
        lines: [
          line('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND', 'cyan'),
          line('root           1  0.0  0.1  22540  9120 ?        Ss   18:00   0:01 /sbin/init', 'white'),
          line('root         412  0.1  0.3  48100 18240 ?        Ssl  18:00   0:02 /usr/sbin/NetworkManager', 'white'),
          line('krishna      790  0.4  1.1 312400 72400 ?        Sl   18:01   0:08 xfce4-panel', 'white'),
          line(`${effectiveUser.padEnd(11, ' ')} 1042  0.2  0.5  29120 14120 pts/0    Ss   18:02   0:01 /usr/bin/zsh`, 'green'),
          line(`${effectiveUser.padEnd(11, ' ')} 1180  0.0  0.1  14200  4800 pts/0    R+   18:36   0:00 ps aux`, 'white'),
        ],
      };

    case 'kill':
    case 'killall':
      if (!args[0]) return { isError: true, lines: [line(`Usage: ${cmd} <pid|name>`, 'yellow')] };
      if (effectiveUser !== 'root' && (args[0] === '1' || args[0] === '412')) {
        return { isError: true, lines: [line(`${cmd}: (${args[0]}): Operation not permitted`, 'red')] };
      }
      return { lines: [line(`[Browser Sandbox] Sent SIGTERM to simulated process '${args[0]}' (no real OS processes are killed in browser sandbox).`, 'cyan')] };

    case 'jobs':
      return { lines: [line('(no suspended background shell jobs; runtime workers run in Web Workers)', 'muted')] };

    case 'fg':
    case 'bg':
      return { isError: true, lines: [line(`${cmd}: no current job`, 'red')] };

    case 'top':
    case 'htop':
      return {
        lines: [
          line(`[SIMULATED ${cmd.toUpperCase()} SNAPSHOT] — Open System Monitor app for live Telemetry`, 'cyan'),
          line('  CPU[||||||||          24.2%]   Tasks: 94, 1 running', 'green'),
          line('  Mem[|||||||||         3.82G/16.0G]   Swp[  0K/4.00G]', 'cyan'),
          line('  PID USER     PRI  NI  CPU%  MEM%  Command', 'yellow'),
          line('  790 krishna   20   0   4.2   1.1  xfce4-panel', 'white'),
          line(' 1042 krishna   20   0   1.8   0.5  zsh (kali-sim)', 'white'),
          line('  412 root      20   0   0.6   0.3  NetworkManager', 'white'),
        ],
      };

    case 'ip': {
      const sub = (args[0] || 'a').toLowerCase();
      if (sub.startsWith('r')) {
        return {
          lines: [
            line('default via 10.0.2.2 dev eth0 proto dhcp src 10.0.2.15 metric 100', 'white'),
            line('10.0.2.0/24 dev eth0 proto kernel scope link src 10.0.2.15 metric 100', 'white'),
          ],
        };
      }
      return {
        lines: [
          line('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN', 'cyan'),
          line('    inet 127.0.0.1/8 scope host lo', 'green'),
          line('2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP', 'cyan'),
          line('    link/ether 08:00:27:4b:a1:1c brd ff:ff:ff:ff:ff:ff', 'muted'),
          line('    inet 10.0.2.15/24 brd 10.0.2.255 scope global dynamic eth0 (Simulated NAT)', 'green'),
        ],
      };
    }

    case 'ifconfig':
      return {
        lines: [
          line('eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500', 'cyan'),
          line('        inet 10.0.2.15  netmask 255.255.255.0  broadcast 10.0.2.255', 'white'),
          line('        ether 08:00:27:4b:a1:1c  txqueuelen 1000  (Ethernet)', 'muted'),
          line('lo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536', 'cyan'),
          line('        inet 127.0.0.1  netmask 255.0.0.0', 'white'),
        ],
      };

    case 'ss':
    case 'netstat':
      return {
        lines: [
          line('[SIMULATED LOCAL SOCKETS]', 'cyan'),
          line('Proto  State    Local Address:Port      Peer Address:Port   Process', 'yellow'),
          line('tcp    LISTEN   127.0.0.1:22            0.0.0.0:*           sshd (sim)', 'white'),
          line('tcp    LISTEN   127.0.0.1:80            0.0.0.0:*           nginx (dvwa-lab)', 'white'),
          line('tcp    LISTEN   127.0.0.1:3000          0.0.0.0:*           node (lab-app)', 'white'),
          line('udp    UNCONN   127.0.0.53:53           0.0.0.0:*           systemd-resolved', 'white'),
        ],
      };

    case 'arp':
      return {
        lines: [
          line('Address          HWtype  HWaddress           Flags Mask  Iface', 'cyan'),
          line('10.0.2.2         ether   52:54:00:12:35:02   C           eth0', 'white'),
          line('10.0.2.3         ether   52:54:00:12:35:03   C           eth0', 'white'),
        ],
      };

    case 'ping': {
      const host = args.find((a) => !a.startsWith('-')) || '127.0.0.1';
      if (!isSafeLabTarget(host)) {
        return {
          isError: true,
          lines: [
            line(`[SAFETY BLOCK] Raw ICMP ping to external target "${host}" is disabled in browser simulator (use Remote Kali PTY).`, 'red'),
            line('Try safe local lab targets: ping -c 4 127.0.0.1  or  ping kali.local', 'yellow'),
          ],
        };
      }
      return {
        lines: [
          line(`[SIMULATED ICMP] PING ${host} (127.0.0.1) 56(84) bytes of data.`, 'cyan'),
          line(`64 bytes from ${host}: icmp_seq=1 ttl=64 time=0.042 ms`, 'green'),
          line(`64 bytes from ${host}: icmp_seq=2 ttl=64 time=0.038 ms`, 'green'),
          line(`64 bytes from ${host}: icmp_seq=3 ttl=64 time=0.041 ms`, 'green'),
          line(`64 bytes from ${host}: icmp_seq=4 ttl=64 time=0.039 ms`, 'green'),
          line(`--- ${host} ping statistics ---`, 'white'),
          line('4 packets transmitted, 4 received, 0% packet loss, time 3004ms', 'cyan'),
        ],
      };
    }

    case 'traceroute': {
      const host = args.find((a) => !a.startsWith('-')) || 'kali.local';
      if (!isSafeLabTarget(host)) {
        return {
          isError: true,
          lines: [line(`[SAFETY BLOCK] Traceroute restricted to local lab targets (e.g., traceroute kali.local).`, 'red')],
        };
      }
      return {
        lines: [
          line(`[SIMULATED TRACEROUTE] traceroute to ${host} (10.0.2.15), 30 hops max`, 'cyan'),
          line(' 1  gateway.local (10.0.2.2)  0.412 ms  0.388 ms  0.365 ms', 'white'),
          line(` 2  ${host} (10.0.2.15)  0.790 ms  0.742 ms  0.715 ms`, 'green'),
        ],
      };
    }

    case 'nslookup':
    case 'dig': {
      const domain = args.find((a) => !a.startsWith('-') && !a.startsWith('+')) || 'kali.local';
      if (!isSafeLabTarget(domain)) {
        return {
          lines: [line(`[SIMULATED DNS] Try local mock domains like "${cmd} kali.local" or "${cmd} dvwa.local".`, 'yellow')],
        };
      }
      if (cmd === 'nslookup') {
        return {
          lines: [
            line('[SIMULATED DNS LOOKUP]', 'cyan'),
            line('Server:\t\t127.0.0.53', 'white'),
            line('Address:\t127.0.0.53#53', 'white'),
            line('', 'white'),
            line(`Name:\t${domain}`, 'green'),
            line(`Address: ${domain === 'dvwa.local' ? '127.0.0.2' : '10.0.2.15'}`, 'green'),
          ],
        };
      }
      return {
        lines: [
          line(`; <<>> DiG 9.20.2-Debian-sim <<>> ${domain}`, 'cyan'),
          line(';; ANSWER SECTION:', 'yellow'),
          line(`${domain}.\t\t300\tIN\tA\t${domain === 'dvwa.local' ? '127.0.0.2' : '10.0.2.15'}`, 'green'),
          line(';; SERVER: 127.0.0.53#53(127.0.0.53)', 'muted'),
        ],
      };
    }

    case 'whois': {
      const domain = args[0] || 'kali.local';
      if (!isSafeLabTarget(domain)) {
        return { lines: [line('[SIMULATED WHOIS] Restricted to mock lab domains (e.g., whois kali.local).', 'yellow')] };
      }
      return {
        lines: [
          line(`[SIMULATED WHOIS] Domain Name: ${domain.toUpperCase()}`, 'cyan'),
          line('Registrar: Kali Simulated Local Registry', 'white'),
          line('Name Server: ns1.kali.local', 'white'),
          line('Status: simulatedLabActive', 'green'),
        ],
      };
    }

    case 'curl':
    case 'wget': {
      const url = args.find((a) => !a.startsWith('-')) || 'http://127.0.0.1';
      if (!isSafeLabTarget(url)) {
        return {
          isError: true,
          lines: [
            line(`[BROWSER SANDBOX] Cross-origin fetches from simulated CLI are disabled (connect Remote Kali PTY for real ${cmd}).`, 'red'),
            line(`Use local lab URLs like: ${cmd} http://127.0.0.1  or  ${cmd} http://dvwa.local`, 'yellow'),
          ],
        };
      }
      if (cmd === 'wget') {
        return {
          lines: [
            line(`[SIMULATED WGET] Connecting to ${url}... connected.`, 'cyan'),
            line('HTTP request sent, awaiting response... 200 OK', 'green'),
            line('Length: 1024 (1.0K) [text/html] (Mock transfer complete)', 'white'),
          ],
        };
      }
      return {
        lines: [
          line('[SIMULATED CURL RESPONSE]', 'cyan'),
          line('HTTP/1.1 200 OK', 'green'),
          line('Server: nginx/1.24.0 (Kali Mock Lab)', 'white'),
          line('Content-Type: text/html; charset=utf-8', 'white'),
          line('<html><body><h1>Kali Local Training Lab (127.0.0.1)</h1></body></html>', 'muted'),
        ],
      };
    }

    case 'dpkg': {
      if (args.includes('-l')) {
        const out = [
          line('Desired=Unknown/Install/Remove/Purge/Hold', 'muted'),
          line('||/ Name                     Version           Description', 'cyan'),
        ];
        Object.entries(installedPackages).forEach(([pkg, info]) => {
          out.push(line(`ii  ${pkg.padEnd(24, ' ')} ${info.version.padEnd(17, ' ')} ${info.desc}`, 'white'));
        });
        return { lines: out };
      }
      if (args[0] === '-s' && args[1]) {
        const info = installedPackages[args[1]];
        if (!info) return { isError: true, lines: [line(`dpkg-query: package '${args[1]}' is not installed`, 'red')] };
        return {
          lines: [
            line(`Package: ${args[1]}`, 'cyan'),
            line('Status: install ok installed', 'green'),
            line(`Version: ${info.version}`, 'white'),
            line(`Installed-Size: ${info.size}`, 'white'),
            line(`Description: ${info.desc}`, 'white'),
          ],
        };
      }
      return { lines: [line('Usage: dpkg -l | dpkg -s <package>  (Real .deb installs require Remote Kali PTY)', 'yellow')] };
    }

    case 'apt': {
      const cleanArgs = args.filter((a) => !a.startsWith('-'));
      const sub = (cleanArgs[0] || '').toLowerCase();
      const pkgs = cleanArgs.slice(1);
      const pkg = pkgs[0];
      if (!sub) {
        return { lines: [line('Usage: apt [update|upgrade|install <pkg...>|remove <pkg>|search <term>|list]', 'yellow')] };
      }
      if (sub === 'search') {
        const q = (pkg || '').toLowerCase();
        const matches = Object.entries(SIMULATED_PACKAGES).filter(
          ([name, info]) => name.includes(q) || info.desc.toLowerCase().includes(q)
        );
        if (!matches.length) return { lines: [line(`No simulated packages matching "${q}"`, 'muted')] };
        return {
          lines: [
            line('Sorting... Done (Browser Package Catalog — connect Remote Kali PTY for full apt repos)', 'muted'),
            ...matches.flatMap(([name, info]) => [
              line(`${name}/kali-rolling ${info.version} amd64`, 'green'),
              line(`  ${info.desc}`, 'white'),
            ]),
          ],
        };
      }
      if (sub === 'list') {
        return {
          lines: [
            line('Listing... Done (Simulated Kali Repositories)', 'cyan'),
            ...Object.entries(installedPackages).map(([name, info]) =>
              line(`${name}/kali-rolling,now ${info.version} amd64 [installed]`, 'green')
            ),
          ],
        };
      }
      if (sub === 'update' || sub === 'upgrade' || sub === 'install' || sub === 'remove' || sub === 'purge') {
        if ((sub === 'install' || sub === 'remove' || sub === 'purge') && effectiveUser !== 'root') {
          return {
            newFs: workingFs,
            isError: true,
            lines: [line(`E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied). Run with sudo.`, 'red')],
          };
        }
        if ((sub === 'install' || sub === 'remove' || sub === 'purge') && pkgs.length === 0) {
          return { isError: true, lines: [line(`E: Please specify a package name for apt ${sub}`, 'red')] };
        }
        if (sub === 'install') {
          const unknown = pkgs.find((p) => !SIMULATED_PACKAGES[p]);
          if (unknown) {
            return {
              isError: true,
              lines: [
                line(`E: Unable to locate package ${unknown} in browser catalog`, 'red'),
                line('Tip: Try "apt search" for simulated packages, or connect Remote Kali PTY for real apt-get.', 'yellow'),
              ],
            };
          }
          if (pkgs.includes('postgresql')) {
            setPostgresServiceState({ installed: true });
          }
        }
        return {
          newFs: workingFs,
          asyncJob: { type: 'apt', sub, pkg: pkgs.join(' ') },
          lines: [],
        };
      }
      return { isError: true, lines: [line(`E: Invalid operation ${sub}`, 'red')] };
    }

    case 'sha256sum': {
      if (!args[0]) return { isError: true, lines: [line('Usage: sha256sum <file>', 'yellow')] };
      const abs = resolvePath(cwd, args[0]);
      const node = getNode(workingFs, abs);
      if (!node || node.type !== 'file') return { isError: true, lines: [line(`sha256sum: ${args[0]}: No such file`, 'red')] };
      let hash = 0x811c9dc5;
      for (let i = 0; i < node.content.length; i++) {
        hash ^= node.content.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
      }
      const hex = (hash >>> 0).toString(16).padStart(8, '0').repeat(8);
      return { lines: [line(`${hex}  ${args[0]}  [Simulated Checksum]`, 'green')] };
    }

    case 'strings': {
      if (!args[0]) return { isError: true, lines: [line('Usage: strings <file>', 'yellow')] };
      const abs = resolvePath(cwd, args[0]);
      const node = getNode(workingFs, abs);
      if (!node || node.type !== 'file') return { isError: true, lines: [line(`strings: ${args[0]}: No such file`, 'red')] };
      return { lines: node.content.split('\n').slice(0, 40).map((l) => line(l, 'white')) };
    }

    case 'openssl':
      return {
        lines: [
          line('[SIMULATED OPENSSL]', 'cyan'),
          line('9f86d081884c7d659a2feaa0c55ad015  (Simulated CSPRNG hex output)', 'green'),
        ],
      };

    case 'python':
    case 'python3': {
      if (args.includes('--version') || args.includes('-V')) {
        return { lines: [line('Python 3.12.7 (Browser Pyodide WebAssembly Runtime — not native Kali Python)', 'cyan')] };
      }
      if (args.length === 0) {
        return {
          lines: [
            line('Python 3.12.7 (Browser Pyodide WebAssembly Runtime)', 'cyan'),
            line('Usage: python3 <script.py> | python3 -c "print(1+1)"', 'white'),
            line('Tip: Open Python IDE or VS Code for interactive multi-file development.', 'yellow'),
          ],
        };
      }
      if (args[0] === '-c') {
        const inlineCode = args.slice(1).join(' ');
        if (!inlineCode) return { isError: true, lines: [line('Argument expected for the -c option', 'red')] };
        return { asyncJob: { type: 'python', mode: 'inline', code: inlineCode }, lines: [] };
      }
      const abs = resolvePath(cwd, args[0]);
      const node = getNode(workingFs, abs);
      if (!node) return { isError: true, lines: [line(`python3: can't open file '${abs}': [Errno 2] No such file or directory`, 'red')] };
      if (node.type === 'dir') return { isError: true, lines: [line(`python3: '${abs}' is a directory`, 'red')] };
      return { asyncJob: { type: 'python', mode: 'file', filePath: abs, code: node.content }, lines: [] };
    }

    case 'pip':
      return { asyncJob: { type: 'pip', args }, lines: [] };

    case 'node': {
      if (args.includes('--version') || args.includes('-v')) {
        return { lines: [line('v20.18.0-browser-sandbox (Web Worker JS Runtime — not native Node.js)', 'cyan')] };
      }
      if (args.length === 0) {
        return {
          lines: [
            line('Node.js v20.18.0-browser-sandbox (Web Worker Runtime)', 'cyan'),
            line('Usage: node <app.js> | node -e "console.log(1+1)"', 'white'),
          ],
        };
      }
      if (args[0] === '-e' || args[0] === '--eval') {
        const inlineCode = args.slice(1).join(' ');
        if (!inlineCode) return { isError: true, lines: [line('node: option requires an argument', 'red')] };
        return { asyncJob: { type: 'node', mode: 'inline', code: inlineCode }, lines: [] };
      }
      const abs = resolvePath(cwd, args[0]);
      const node = getNode(workingFs, abs);
      if (!node) return { isError: true, lines: [line(`Error: Cannot find module '${abs}'`, 'red')] };
      if (node.type === 'dir') return { isError: true, lines: [line(`Error: '${abs}' is a directory`, 'red')] };
      return { asyncJob: { type: 'node', mode: 'file', filePath: abs, code: node.content, args: args.slice(1) }, lines: [] };
    }

    case 'npm':
      return { asyncJob: { type: 'npm', args }, lines: [] };

    case 'npx':
      return { asyncJob: { type: 'npx', args }, lines: [] };

    case 'javac': {
      if (args.includes('--version') || args.includes('-version')) {
        return { asyncJob: { type: 'java-version', mode: 'javac' }, lines: [] };
      }
      const javaFiles = args.filter((a) => !a.startsWith('-'));
      if (javaFiles.length === 0) return { isError: true, lines: [line('Usage: javac <File.java> [OtherFile.java...]', 'yellow')] };
      const firstAbs = resolvePath(cwd, javaFiles[0]);
      const firstNode = getNode(workingFs, firstAbs);
      if (!firstNode || firstNode.type !== 'file') {
        return { isError: true, lines: [line(`error: file not found: ${javaFiles[0]}`, 'red')] };
      }
      return {
        asyncJob: {
          type: 'javac',
          cwd,
          filePath: firstAbs,
          targets: javaFiles.map((f) => resolvePath(cwd, f)),
          code: firstNode.content,
        },
        lines: [],
      };
    }

    case 'java': {
      if (args.includes('--version') || args.includes('-version') || args.includes('-v')) {
        return { asyncJob: { type: 'java-version', mode: 'java' }, lines: [] };
      }
      const cpIdx = args.findIndex((a) => a === '-cp' || a === '-classpath');
      const skipIdx = cpIdx >= 0 ? cpIdx + 1 : -1;
      const targetIdx = args.findIndex((a, idx) => !a.startsWith('-') && idx !== cpIdx && idx !== skipIdx);
      if (targetIdx === -1) return { isError: true, lines: [line('Usage: java [options] <MainClass | pkg.Main | Main.java> [args...]', 'yellow')] };
      const target = args[targetIdx];
      const cliArgs = args.slice(targetIdx + 1);
      const fileCandidate = target.endsWith('.java') ? target : `${target.replace(/\./g, '/')}.java`;
      const abs = resolvePath(cwd, fileCandidate);
      const node = getNode(workingFs, abs);
      if (!node || node.type !== 'file') {
        return { isError: true, lines: [line(`Error: Could not find or load source ${fileCandidate} in ${toDisplayPath(cwd)}`, 'red')] };
      }
      return {
        asyncJob: {
          type: 'java',
          cwd,
          filePath: abs,
          code: node.content,
          args: cliArgs,
        },
        lines: [],
      };
    }

    case 'bash':
      if (args[0]) {
        const abs = resolvePath(cwd, args[0]);
        const node = getNode(workingFs, abs);
        if (!node) return { isError: true, lines: [line(`bash: ${args[0]}: No such file or directory`, 'red')] };
        return { lines: [line(`[SIMULATED BASH] Parsed ${args[0]} (${node.content.split('\n').length} lines). Connect Remote Kali PTY to run full bash scripts natively.`, 'green')] };
      }
      return { lines: [line('GNU bash, version 5.2 (Browser Sandbox Shell — connect Remote Kali PTY for full Linux kernel bash)', 'white')] };

    case 'git':
      return { asyncJob: { type: 'git', args }, lines: [] };

    case 'systemctl': {
      const sub = (args[0] || 'status').toLowerCase();
      const unit = (args[1] || '').replace(/\.service$/, '').toLowerCase();
      if (unit !== 'postgresql') {
        return {
          isError: true,
          lines: [
            line(`System has not been booted with systemd in browser sandbox (unit: ${unit || 'none'}).`, 'yellow'),
            line('Supported unit here: postgresql (use Remote Kali PTY for full systemd / service control).', 'muted'),
          ],
        };
      }
      const svc = getPostgresServiceState();
      if (sub === 'status') {
        return {
          lines: [
            line(`● postgresql.service - PostgreSQL RDBMS (Browser PGlite WASM / IndexedDB)`, svc.running ? 'green' : 'yellow'),
            line(`   Loaded: loaded (/lib/systemd/system/postgresql.service; ${svc.enabled ? 'enabled' : 'disabled'})`, 'white'),
            line(`   Active: ${svc.running ? 'active (running)' : 'inactive (dead)'}`, svc.running ? 'green' : 'red'),
            line('   Docs:   https://www.postgresql.org/docs/ — connect via `sudo -u postgres psql` or VS Code', 'cyan'),
          ],
        };
      }
      if (effectiveUser !== 'root') {
        return { isError: true, lines: [line(`Failed to ${sub} postgresql.service: Interactive authentication required (run with sudo).`, 'red')] };
      }
      if (sub === 'start' || sub === 'restart') {
        setPostgresServiceState({ installed: true, running: true });
        return { lines: [line(`[ok] Started postgresql.service (PGlite WASM IndexedDB Engine active).`, 'green')] };
      }
      if (sub === 'stop') {
        setPostgresServiceState({ running: false });
        return { lines: [line('[ok] Stopped postgresql.service.', 'yellow')] };
      }
      if (sub === 'enable') {
        setPostgresServiceState({ enabled: true });
        return { lines: [line('Synchronizing state of postgresql.service -> enabled.', 'green')] };
      }
      if (sub === 'disable') {
        setPostgresServiceState({ enabled: false });
        return { lines: [line('Removed symlink -> postgresql.service disabled.', 'yellow')] };
      }
      return { isError: true, lines: [line(`Unknown systemctl verb '${sub}'`, 'red')] };
    }

    case 'psql': {
      const svc = getPostgresServiceState();
      if (!svc.running) {
        return {
          isError: true,
          lines: [
            line('psql: error: connection to server at "localhost" (5432) failed: Connection refused', 'red'),
            line('Is the server running locally? Start it with: sudo systemctl start postgresql', 'yellow'),
          ],
        };
      }
      if (args.includes('--version') || args.includes('-V')) {
        return { lines: [line('psql (PostgreSQL) 16 (Browser PGlite WASM — shared with VS Code)', 'cyan')] };
      }
      const activeDb = loadActiveDbState();
      let dbTarget = activeDb.database || 'postgres';
      let dbUser = effectiveUser === 'postgres' ? 'postgres' : activeDb.username || 'postgres';
      let sqlCmd = null;
      let sqlFile = null;
      for (let i = 0; i < args.length; i++) {
        if ((args[i] === '-d' || args[i] === '--dbname') && args[i + 1]) { dbTarget = args[i + 1]; i++; }
        else if ((args[i] === '-U' || args[i] === '--username') && args[i + 1]) { dbUser = args[i + 1]; i++; }
        else if ((args[i] === '-c' || args[i] === '--command') && args[i + 1]) { sqlCmd = args[i + 1]; i++; }
        else if ((args[i] === '-f' || args[i] === '--file') && args[i + 1]) { sqlFile = args[i + 1]; i++; }
        else if (!args[i].startsWith('-') && args[i] !== 'psql') { dbTarget = args[i]; }
      }
      if (sqlFile) {
        const abs = resolvePath(cwd, sqlFile);
        const node = getNode(workingFs, abs);
        if (!node || node.type !== 'file') return { isError: true, lines: [line(`${sqlFile}: No such file or directory`, 'red')] };
        sqlCmd = node.content;
      }
      if (sqlCmd) {
        return { asyncJob: { type: 'psql-exec', database: dbTarget, username: dbUser, command: sqlCmd }, lines: [] };
      }
      return {
        newFs: workingFs,
        enterPsql: { database: dbTarget, username: dbUser },
        lines: [
          line(`psql (16 — Browser PGlite WASM Engine persisted in IndexedDB, shared with VS Code)`, 'cyan'),
          line(`Type "help" or "\\?" for psql commands, or "\\q" to quit.`, 'muted'),
        ],
      };
    }

    case 'pg_dump': {
      const dbTarget = args.find((a) => !a.startsWith('-')) || loadActiveDbState().database || 'postgres';
      return { asyncJob: { type: 'pg_dump', database: dbTarget }, lines: [] };
    }

    case 'jshell':
      return {
        action: 'open-remote-shell',
        shellId: 'jshell',
        lines: [line('Opening Java JShell via Live Backend Shell selector...', 'cyan')],
      };

    case 'zsh':
      return {
        action: 'open-remote-shell',
        shellId: 'zsh',
        lines: [line('Opening Zsh via Live Backend Shell selector...', 'cyan')],
      };

    case 'sqlite3':
    case 'mysql':
      return {
        isError: true,
        lines: [
          line(`${cmd}: Not installed or running in Browser Sandbox.`, 'red'),
          line(`PostgreSQL (psql) is installed locally via PGlite WASM. For native ${cmd}, connect Remote Kali PTY (kali-backend/).`, 'yellow'),
        ],
      };

    default: {
      const tool = KALI_TOOLS.find((t) => t.command === cmd || t.id === cmd);
      if (tool) {
        if (args.includes('--help') || args.includes('-h')) {
          return {
            lines: [
              line(`${tool.name} — ${tool.tagline}`, 'cyan'),
              line(tool.description, 'white'),
              line('', 'white'),
              line('Safe Lab Usage:', 'yellow'),
              ...tool.exampleCommands.map((c) => line(`  $ ${c}`, 'green')),
              line('', 'white'),
              line(`Safety: ${tool.safetyNote}`, 'red'),
            ],
          };
        }

        if (args.includes('--gui') && openApp) {
          openApp('tools', { toolId: tool.id });
          return { lines: [line(`Opening ${tool.name} in Kali Tools Center...`, 'cyan')] };
        }

        const targetArg = args.find((a) => !a.startsWith('-') && (a.includes('.') || a.startsWith('http') || a === 'localhost'));
        if (targetArg && !isSafeLabTarget(targetArg) && !targetArg.endsWith('.txt') && !targetArg.endsWith('.cap') && !targetArg.endsWith('.elf')) {
          return {
            isError: true,
            lines: [
              line(`[AUTHORIZED LAB GUARD] Target "${targetArg}" is outside the local lab allowlist.`, 'red'),
              line('This browser simulator only outputs mock exercises against 127.0.0.1, localhost, dvwa.local, or kali.local.', 'yellow'),
              line(`Try: ${tool.safePracticeExample}`, 'green'),
            ],
          };
        }

        return {
          lines: [
            line(`=== ${tool.name} (${tool.category}) — Browser Educational Preview ===`, 'cyan'),
            ...tool.expectedOutput.split('\n').map((l) => line(l, l.startsWith('[+]') || l.includes('open') ? 'green' : 'white')),
            line('', 'white'),
            line(`[Availability] Requires native Linux / Remote Kali PTY for real packet/binary execution.`, 'yellow'),
          ],
        };
      }

      return {
        isError: true,
        lines: [
          line(`zsh: command not found: ${cmd}`, 'red'),
          line('Type "help" or "kali-help", or switch to "Remote Kali PTY" for full Linux packages.', 'muted'),
        ],
      };
    }
  }
}

export function executeCommand(rawLine, context) {
  const {
    cwd,
    fsTree,
    historyList = [],
    installedPackages = SIMULATED_PACKAGES,
    openApp,
    activeUser = 'krishna',
    activeHome = '/home/krishna',
    sudoAuthenticated = false,
    aliases = {},
    umaskVal = '0022',
  } = context;

  const trimmed = rawLine.trim();
  if (!trimmed) {
    return { lines: [] };
  }

  // Support chained commands (`&&` and `;`) outside quotes
  const chainParts = splitOutsideQuotes(trimmed, ['&&', ';']);
  let curFs = fsTree;
  let curCwd = cwd;
  let curUser = activeUser;
  let curHome = activeHome;
  const collectedLines = [];
  let pendingSpecial = {};

  for (let idx = 0; idx < chainParts.length; idx++) {
    const partText = chainParts[idx].text.trim();
    const prevOp = idx > 0 ? chainParts[idx - 1].op : null;
    if (!partText) continue;

    // Handle output redirection (> or >>) on this chained segment
    let redirectMode = null;
    let redirectFile = null;
    let pipelineRaw = partText;
    const appendMatch = partText.match(/^(.*?)\s*>>\s*(\S+)\s*$/);
    const overwriteMatch = !appendMatch && partText.match(/^(.*?)\s*>\s*(\S+)\s*$/);
    if (appendMatch) {
      pipelineRaw = appendMatch[1];
      redirectFile = appendMatch[2];
      redirectMode = 'append';
    } else if (overwriteMatch) {
      pipelineRaw = overwriteMatch[1];
      redirectFile = overwriteMatch[2];
      redirectMode = 'overwrite';
    }

    // Split pipeline (`|`) outside quotes
    const stages = splitOutsideQuotes(pipelineRaw, ['|']).map((s) => s.text.trim()).filter(Boolean);
    let stdinLines = null;
    let stageResult = { lines: [] };

    for (let sIdx = 0; sIdx < stages.length; sIdx++) {
      stageResult = runPipelineStage(
        stages[sIdx],
        {
          cwd: curCwd,
          fsTree: curFs,
          historyList,
          installedPackages,
          openApp,
          activeUser: curUser,
          activeHome: curHome,
          sudoAuthenticated,
          aliases,
          umaskVal,
          originalRawLine: partText,
        },
        stdinLines
      );

      if (stageResult.newFs) curFs = stageResult.newFs;
      if (stageResult.newCwd) curCwd = stageResult.newCwd;
      if (stageResult.switchUser) curUser = stageResult.switchUser;
      if (stageResult.newHome) curHome = stageResult.newHome;

      if (stageResult.authPrompt || stageResult.action || stageResult.asyncJob || stageResult.switchUser) {
        pendingSpecial = { ...pendingSpecial, ...stageResult };
        break;
      }

      if (stageResult.isError) {
        break;
      }
      stdinLines = (stageResult.lines || []).map((l) => l.text);
    }

    if (pendingSpecial.authPrompt || pendingSpecial.action || pendingSpecial.asyncJob || pendingSpecial.switchUser) {
      collectedLines.push(...(stageResult.lines || []));
      return {
        ...pendingSpecial,
        newFs: curFs,
        newCwd: curCwd,
        lines: collectedLines,
      };
    }

    if (redirectFile && !stageResult.isError) {
      const abs = resolvePath(curCwd, redirectFile);
      const effectiveRedirectUser = curUser;
      if (!canWritePath(curFs, abs, effectiveRedirectUser)) {
        collectedLines.push(line(`zsh: permission denied: ${redirectFile}`, 'red'));
        if (prevOp === '&&') break;
        continue;
      }
      const textContent = (stageResult.lines || []).map((l) => l.text).join('\n') + ((stageResult.lines || []).length ? '\n' : '');
      const existing = getNode(curFs, abs);
      const nextContent =
        redirectMode === 'append' && existing && existing.type === 'file'
          ? existing.content + textContent
          : textContent;
      const wr = writeFile(curFs, abs, nextContent, { owner: effectiveRedirectUser });
      if (!wr.ok) {
        collectedLines.push(line(wr.error, 'red'));
        if (prevOp === '&&') break;
      } else {
        curFs = wr.fs;
      }
    } else {
      collectedLines.push(...(stageResult.lines || []));
    }

    if (stageResult.isError && chainParts[idx].op === '&&') {
      break;
    }
  }

  return {
    newFs: curFs,
    newCwd: curCwd,
    lines: collectedLines,
  };
}
