import React, { useState, useEffect } from 'react';
import { KALI_TOOLS, KALI_TOOL_CATEGORIES } from '../data/kaliToolsData';
import './KaliToolsCenter.css';

function renderToolIcon(iconType, accent) {
  switch (iconType) {
    case 'radar':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="12" x2="18" y2="6" />
        </svg>
      );
    case 'wave':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <polyline points="2 12 6 12 9 5 13 19 16 10 19 12 22 12" />
        </svg>
      );
    case 'shield':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <path d="M12 2L4 6v6c0 5.5 3.4 9.7 8 11 4.6-1.3 8-5.5 8-11V6l-8-4z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      );
    case 'globe':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <line x1="3" y1="12" x2="21" y2="12" />
        </svg>
      );
    case 'search':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <circle cx="11" cy="11" r="7" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      );
    case 'folder':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <path d="M3 6h6l2 2h10v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z" />
        </svg>
      );
    case 'key':
    case 'lock':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      );
    case 'cpu':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <rect x="5" y="5" width="14" height="14" rx="2" />
          <rect x="9" y="9" width="6" height="6" />
        </svg>
      );
    case 'wifi':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <path d="M5 12.55a11 11 0 0 1 14.08 0" />
          <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
          <circle cx="12" cy="20" r="1" />
        </svg>
      );
    case 'database':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <ellipse cx="12" cy="5" rx="8" ry="3" />
          <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
          <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
        </svg>
      );
    case 'binary':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
      );
    case 'microscope':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <path d="M6 18h12M12 22v-4M9 6l6 6M11 4l5 5-4 4-5-5 4-4z" />
        </svg>
      );
    default:
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="2">
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="6" r="3" />
          <circle cx="18" cy="18" r="3" />
          <line x1="8.7" y1="10.7" x2="15.3" y2="7.3" />
          <line x1="8.7" y1="13.3" x2="15.3" y2="16.7" />
        </svg>
      );
  }
}

const KaliToolsCenter = ({ initialToolId, onRunInTerminal }) => {
  const [category, setCategory] = useState('All Tools');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(initialToolId || KALI_TOOLS[0].id);
  const [simOutputVisible, setSimOutputVisible] = useState(false);

  useEffect(() => {
    if (initialToolId) {
      setSelectedId(initialToolId);
      setSimOutputVisible(false);
    }
  }, [initialToolId]);

  const filtered = KALI_TOOLS.filter((t) => {
    const matchCat = category === 'All Tools' || t.category === category;
    const matchQ =
      !query.trim() ||
      t.name.toLowerCase().includes(query.toLowerCase()) ||
      t.description.toLowerCase().includes(query.toLowerCase());
    return matchCat && matchQ;
  });

  const activeTool = KALI_TOOLS.find((t) => t.id === selectedId) || filtered[0] || KALI_TOOLS[0];

  return (
    <div className="kali-tools-app">
      <div className="kali-tools-topbar">
        <div className="kali-tools-banner">
          <strong>Kali Tools Learning Center</strong>
          <span>Simulated Safe Lab Exercises Only (127.0.0.1 / Mock Labs)</span>
        </div>
        <input
          type="text"
          placeholder="Search 14 security tools..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="kali-tools-cats">
        {KALI_TOOL_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={category === cat ? 'active' : ''}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="kali-tools-split">
        <div className="kali-tools-list">
          {filtered.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`kali-tool-card ${activeTool.id === t.id ? 'active' : ''}`}
              onClick={() => {
                setSelectedId(t.id);
                setSimOutputVisible(false);
              }}
            >
              <span className="kali-tool-icon">{renderToolIcon(t.iconType, t.accent)}</span>
              <span className="kali-tool-meta">
                <strong>{t.name}</strong>
                <small>{t.category} • {t.level}</small>
              </span>
            </button>
          ))}
        </div>

        <div className="kali-tool-detail">
          <div className="kali-tool-hero">
            <div className="kali-tool-hero-icon">{renderToolIcon(activeTool.iconType, activeTool.accent)}</div>
            <div>
              <h3>{activeTool.name}</h3>
              <p>{activeTool.tagline}</p>
            </div>
            <span className="kali-level-pill">{activeTool.level}</span>
          </div>

          <div className="kali-tool-section">
            <h4>Description &amp; Purpose</h4>
            <p>{activeTool.description}</p>
            <p className="purpose"><strong>Purpose:</strong> {activeTool.purpose}</p>
            <p className="purpose">
              <strong>Availability:</strong> Educational lab preview in browser sandbox; native packet capture, wireless monitor mode, or raw binary exploitation requires native Linux / Remote Kali PTY.
            </p>
          </div>

          <div className="kali-tool-section beginner">
            <h4>Beginner-Friendly Explanation</h4>
            <p>{activeTool.beginnerExplanation}</p>
          </div>

          <div className="kali-tool-section">
            <h4>Usage Instructions</h4>
            <ul>
              {activeTool.usageInstructions.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ul>
          </div>

          <div className="kali-tool-section">
            <h4>Example Commands (Local / Authorized Lab)</h4>
            <div className="kali-code-list">
              {activeTool.exampleCommands.map((cmd, i) => (
                <code key={i}>$ {cmd}</code>
              ))}
            </div>
          </div>

          <div className="kali-tool-actions">
            <button type="button" className="primary" onClick={() => setSimOutputVisible((v) => !v)}>
              {simOutputVisible ? 'Hide Expected Lab Output' : '▶ Run Safe Practice Simulation'}
            </button>
            <button type="button" onClick={() => onRunInTerminal(activeTool.safePracticeExample)}>
              Open in Terminal
            </button>
          </div>

          {simOutputVisible && (
            <pre className="kali-sim-output">{activeTool.expectedOutput}</pre>
          )}

          <div className="kali-tool-safety">
            <strong>Safety &amp; Legal Guardrail:</strong> {activeTool.safetyNote}
          </div>
        </div>
      </div>
    </div>
  );
};

export default KaliToolsCenter;
