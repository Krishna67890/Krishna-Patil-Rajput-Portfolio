import React, { useState } from 'react';
import {
  KaliDragonIcon,
  KaliTerminalIcon,
  KaliFolderIcon,
  KaliBrowserIcon,
  KaliMonitorIcon,
  KaliSettingsIcon,
  KaliEditorIcon,
  KaliHandbookIcon,
  KaliNetworkIcon,
  KaliToolsIcon,
  KaliCodeStudioIcon,
  KaliPythonIcon,
  KaliNodeIcon,
  KaliGitIcon,
  KaliJavaIcon,
  KaliCertificatesIcon,
} from './KaliLogo';
import { HOME_DIR } from '../core/virtualFs';
import './KaliAppLauncher.css';

const WHISKER_CATEGORIES = [
  'Favorites',
  'Recently Used',
  'All Applications',
  '00 - Development',
  '01 - Information Gathering',
  '02 - Vulnerability Analysis',
  '03 - Web Application Analysis',
  '04 - Database Assessment',
  '05 - Password Attacks',
  '06 - Wireless Attacks',
  '07 - Reverse Engineering',
  '08 - Exploitation Tools',
  '09 - Sniffing & Spoofing',
  '10 - Post Exploitation',
  '11 - Forensics',
  '12 - Reporting Tools',
  '13 - Social Engineering Tools',
  '14 - System Tools',
  '15 - Utilities',
];

const WHISKER_APPS = [
  // Favorites & Core XFCE Apps
  { name: 'Mozilla Firefox', desc: 'Web browser & Google services', cat: '15 - Utilities', fav: true, appId: 'browser', icon: <KaliBrowserIcon size={18} /> },
  { name: 'Visual Studio Code', desc: 'Multi-language IDE (24 languages)', cat: '00 - Development', fav: true, appId: 'vscode', icon: <KaliCodeStudioIcon size={18} /> },
  { name: 'Terminal', desc: 'Kali Zsh/Bash CLI (QTerminal)', cat: '14 - System Tools', fav: true, appId: 'terminal', icon: <KaliTerminalIcon size={18} /> },
  { name: 'File Manager', desc: 'Thunar virtual filesystem', cat: '14 - System Tools', fav: true, appId: 'files', icon: <KaliFolderIcon size={18} /> },
  { name: 'Kali Settings', desc: 'XFCE Settings Manager (11 categories)', cat: '14 - System Tools', fav: true, appId: 'settings', icon: <KaliSettingsIcon size={18} /> },
  { name: 'Certificates', desc: 'Portfolio credentials & achievements', cat: '15 - Utilities', fav: true, appId: 'certificates', icon: <KaliCertificatesIcon size={18} /> },
  { name: 'Python IDE', desc: 'Pyodide WASM Python 3 environment', cat: '00 - Development', fav: true, appId: 'python', icon: <KaliPythonIcon size={18} /> },
  { name: 'Java Development', desc: 'Multi-class Java editor & sandbox runner', cat: '00 - Development', fav: true, appId: 'java', icon: <KaliJavaIcon size={18} /> },
  { name: 'Git Manager', desc: 'Repositories, diffs, branches & GitHub', cat: '00 - Development', fav: true, appId: 'git', icon: <KaliGitIcon size={18} /> },
  { name: 'Node.js Studio', desc: 'Sandboxed JS & npm workspace', cat: '00 - Development', fav: false, appId: 'node', icon: <KaliNodeIcon size={18} /> },
  { name: 'System Monitor', desc: 'CPU, RAM & process monitor', cat: '14 - System Tools', fav: true, appId: 'monitor', icon: <KaliMonitorIcon size={18} /> },
  { name: 'Kali Tools Center', desc: '14 educational lab tools', cat: '15 - Utilities', fav: true, appId: 'tools', icon: <KaliToolsIcon size={18} /> },
  { name: 'Command Handbook', desc: '31-section kali.txt reference', cat: '12 - Reporting Tools', fav: true, appId: 'handbook', icon: <KaliHandbookIcon size={18} /> },
  { name: 'Text Editor (Mousepad)', desc: 'Quick text & notes editor', cat: '15 - Utilities', fav: false, appId: 'editor', icon: <KaliEditorIcon size={18} /> },

  // 01 - Information Gathering
  { name: 'nmap', desc: 'Network discovery & port scanner (Lab)', cat: '01 - Information Gathering', appId: 'tools', options: { toolId: 'nmap' }, icon: <KaliToolsIcon size={18} /> },
  { name: 'maltego', desc: 'OSINT & link analysis graph', cat: '01 - Information Gathering', appId: 'tools', options: { toolId: 'maltego' }, icon: <KaliNetworkIcon size={18} /> },

  // 02 - Vulnerability Analysis
  { name: 'nikto', desc: 'Web server misconfiguration scanner', cat: '02 - Vulnerability Analysis', appId: 'tools', options: { toolId: 'nikto' }, icon: <KaliToolsIcon size={18} /> },

  // 03 - Web Application Analysis
  { name: 'burpsuite', desc: 'HTTP intercepting proxy & repeater', cat: '03 - Web Application Analysis', appId: 'tools', options: { toolId: 'burpsuite' }, icon: <KaliBrowserIcon size={18} /> },
  { name: 'gobuster', desc: 'Directory & file discovery', cat: '03 - Web Application Analysis', appId: 'tools', options: { toolId: 'gobuster' }, icon: <KaliFolderIcon size={18} /> },
  { name: 'sqlmap', desc: 'SQL injection verification (DVWA)', cat: '03 - Web Application Analysis', appId: 'tools', options: { toolId: 'sqlmap' }, icon: <KaliToolsIcon size={18} /> },

  // 04 - Database Assessment
  { name: 'sqlmap (Database Audit)', desc: 'Automated SQLi educational checker', cat: '04 - Database Assessment', appId: 'tools', options: { toolId: 'sqlmap' }, icon: <KaliToolsIcon size={18} /> },

  // 05 - Password Attacks
  { name: 'john (John the Ripper)', desc: 'Offline password strength auditor', cat: '05 - Password Attacks', appId: 'tools', options: { toolId: 'john' }, icon: <KaliToolsIcon size={18} /> },
  { name: 'hashcat', desc: 'Hash benchmarking & recovery', cat: '05 - Password Attacks', appId: 'tools', options: { toolId: 'hashcat' }, icon: <KaliToolsIcon size={18} /> },
  { name: 'hydra', desc: 'Auth rate-limit tester (localhost)', cat: '05 - Password Attacks', appId: 'tools', options: { toolId: 'hydra' }, icon: <KaliToolsIcon size={18} /> },

  // 06 - Wireless Attacks
  { name: 'aircrack-ng', desc: 'WPA2 offline .cap handshake lab', cat: '06 - Wireless Attacks', appId: 'tools', options: { toolId: 'aircrack' }, icon: <KaliNetworkIcon size={18} /> },

  // 07 - Reverse Engineering
  { name: 'ghidra', desc: 'Binary decompiler & SRE suite', cat: '07 - Reverse Engineering', appId: 'tools', options: { toolId: 'ghidra' }, icon: <KaliEditorIcon size={18} /> },

  // 08 - Exploitation Tools
  { name: 'metasploit framework', desc: 'msfconsole validation sandbox', cat: '08 - Exploitation Tools', appId: 'tools', options: { toolId: 'metasploit' }, icon: <KaliToolsIcon size={18} /> },

  // 09 - Sniffing & Spoofing
  { name: 'wireshark', desc: 'Packet capture & protocol analyzer', cat: '09 - Sniffing & Spoofing', appId: 'tools', options: { toolId: 'wireshark' }, icon: <KaliNetworkIcon size={18} /> },
  { name: 'Network Packet Analyzer', desc: 'Live local interface telemetry', cat: '09 - Sniffing & Spoofing', appId: 'network', icon: <KaliNetworkIcon size={18} /> },

  // 10 - Post Exploitation
  { name: 'Pentest Methodology Notes', desc: 'Post-test cleanup & reporting', cat: '10 - Post Exploitation', appId: 'editor', options: { filePath: `${HOME_DIR}/Documents/pentest-methodology.md` }, icon: <KaliEditorIcon size={18} /> },

  // 11 - Forensics
  { name: 'autopsy', desc: 'Digital forensics & disk analysis', cat: '11 - Forensics', appId: 'tools', options: { toolId: 'autopsy' }, icon: <KaliToolsIcon size={18} /> },

  // 12 - Reporting Tools
  { name: 'Text Editor (Mousepad)', desc: 'Edit notes & lab reports', cat: '12 - Reporting Tools', appId: 'editor', icon: <KaliEditorIcon size={18} /> },

  // 13 - Social Engineering Tools
  { name: 'OSINT & Scope Guide', desc: 'Authorized reconnaissance guidelines', cat: '13 - Social Engineering Tools', appId: 'tools', options: { toolId: 'maltego' }, icon: <KaliHandbookIcon size={18} /> },

  // 14 - System Tools
  { name: 'Root / Sudo Terminal', desc: 'Launch new terminal window', cat: '14 - System Tools', appId: 'terminal', icon: <KaliTerminalIcon size={18} /> },

  // 15 - Utilities
  { name: 'Settings Manager', desc: 'Appearance, wallpaper & font size', cat: '15 - Utilities', appId: 'settings', icon: <KaliSettingsIcon size={18} /> },
  { name: 'Open kali.txt in Editor', desc: 'View raw command handbook', cat: '15 - Utilities', appId: 'editor', options: { filePath: `${HOME_DIR}/kali.txt` }, icon: <KaliEditorIcon size={18} /> },
];

const KaliAppLauncher = ({
  isOpen,
  onClose,
  onOpenApp,
  recentAppIds = ['terminal', 'browser', 'files'],
  onDownloadKaliTxt,
  onExitPortfolio,
  onRequestPowerAction,
  panelHeight = 38,
  panelPosition = 'top',
}) => {
  const [search, setSearch] = useState('');
  const [activeCat, setActiveCat] = useState('Favorites');

  if (!isOpen) return null;

  const triggerPowerAction = (action) => {
    onClose();
    if (typeof onRequestPowerAction === 'function') {
      onRequestPowerAction(action);
    } else if (typeof onExitPortfolio === 'function') {
      onExitPortfolio();
    }
  };

  const q = search.trim().toLowerCase();
  const visibleApps = WHISKER_APPS.filter((app) => {
    if (q) {
      return (
        app.name.toLowerCase().includes(q) ||
        app.desc.toLowerCase().includes(q) ||
        app.cat.toLowerCase().includes(q)
      );
    }
    if (activeCat === 'Favorites') return app.fav;
    if (activeCat === 'Recently Used') return recentAppIds.includes(app.appId) && !app.options;
    if (activeCat === 'All Applications') return true;
    return app.cat === activeCat;
  });

  return (
    <div className="whisker-backdrop" onClick={onClose}>
      <div
        className="whisker-menu"
        style={panelPosition === 'bottom' ? { bottom: `${panelHeight + 2}px`, top: 'auto' } : { top: `${panelHeight + 2}px` }}
        onClick={(e) => e.stopPropagation()}
        role="menu"
        aria-label="Kali Whisker Menu"
      >
        {/* Top bar: user profile + session symbolic icons */}
        <div className="whisker-top">
          <div className="whisker-user">
            <KaliDragonIcon size={16} color="#3296cf" />
            <span>krishna@kali</span>
          </div>
          <div className="whisker-top-actions">
            <button type="button" onClick={() => { onOpenApp('settings'); onClose(); }} title="All Settings">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
            </button>
            <button type="button" onClick={() => triggerPowerAction('lock')} title="Lock Screen">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            </button>
            <button type="button" onClick={() => triggerPowerAction('logout')} title="Log Out">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
            </button>
            <button type="button" onClick={() => triggerPowerAction('restart')} title="Restart">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></svg>
            </button>
            <button type="button" onClick={() => triggerPowerAction('shutdown')} title="Shut Down">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2"><path d="M18.36 6.64a9 9 0 1 1-12.73 0" /><line x1="12" y1="2" x2="12" y2="12" /></svg>
            </button>
          </div>
        </div>

        <div className="whisker-search-row">
          <input
            type="text"
            placeholder="Search applications..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>

        {/* Authentic Whisker Menu: Left Categories, Right Applications List */}
        <div className="whisker-main">
          <div className="whisker-cats-pane">
            {WHISKER_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={!q && activeCat === cat ? 'active' : ''}
                onMouseEnter={() => !q && setActiveCat(cat)}
                onClick={() => {
                  setSearch('');
                  setActiveCat(cat);
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="whisker-apps-pane">
            {visibleApps.map((app, i) => (
              <button
                key={`${app.name}-${i}`}
                type="button"
                className="whisker-app-row"
                onClick={() => {
                  onOpenApp(app.appId, app.options || {});
                  onClose();
                }}
              >
                <span className="whisker-app-icon">{app.icon}</span>
                <span className="whisker-app-text">
                  <strong>{app.name}</strong>
                  <small>{app.desc}</small>
                </span>
              </button>
            ))}
            {visibleApps.length === 0 && (
              <div className="whisker-empty">No matching applications.</div>
            )}
          </div>
        </div>

        <div className="whisker-bottom">
          <button type="button" onClick={() => { onDownloadKaliTxt(); onClose(); }}>
            Save kali.txt
          </button>
          <button type="button" className="exit-link" onClick={onExitPortfolio}>
            Return to Portfolio
          </button>
        </div>
      </div>
    </div>
  );
};

export default KaliAppLauncher;
