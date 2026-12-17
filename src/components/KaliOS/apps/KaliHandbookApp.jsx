import React, { useState } from 'react';
import { HANDBOOK_SECTIONS } from '../data/kaliHandbookData';
import './KaliHandbookApp.css';

const KaliHandbookApp = ({ onDownloadKaliTxt, onRunInTerminal }) => {
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('All');
  const [activeId, setActiveId] = useState(1);
  const [copiedCmd, setCopiedCmd] = useState('');

  const filteredSections = HANDBOOK_SECTIONS.filter((sec) => {
    const matchLevel = level === 'All' || sec.level === level || (sec.commands || []).some((c) => c.level === level);
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      sec.title.toLowerCase().includes(q) ||
      sec.summary.toLowerCase().includes(q) ||
      sec.concepts.some((c) => c.toLowerCase().includes(q)) ||
      (sec.commands || []).some(
        (cmd) =>
          cmd.name.toLowerCase().includes(q) ||
          cmd.description.toLowerCase().includes(q) ||
          cmd.example.toLowerCase().includes(q)
      );
    return matchLevel && matchQuery;
  });

  const activeSec = filteredSections.find((s) => s.id === activeId) || filteredSections[0];

  const handleCopy = (text) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedCmd(text);
    setTimeout(() => setCopiedCmd(''), 1400);
  };

  return (
    <div className="kali-hb-app">
      <div className="kali-hb-header">
        <div>
          <strong>Kali Linux Command Handbook (kali.txt)</strong>
          <span>30 Educational Sections • Permissions &amp; Browser vs Native Reference</span>
        </div>
        <div className="kali-hb-controls">
          <input
            type="text"
            placeholder="Search commands, flags, topics..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Filter by learning level">
            <option value="All">All Levels</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
          <button type="button" className="download-btn" onClick={onDownloadKaliTxt}>
            ⬇ Download kali.txt
          </button>
        </div>
      </div>

      <div className="kali-hb-body">
        <aside className="kali-hb-toc">
          {filteredSections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className={activeSec?.id === sec.id ? 'active' : ''}
              onClick={() => setActiveId(sec.id)}
            >
              <span>{sec.title}</span>
              <small>{sec.level}</small>
            </button>
          ))}
          {filteredSections.length === 0 && <div className="kali-hb-empty">No matching sections.</div>}
        </aside>

        <main className="kali-hb-content">
          {activeSec ? (
            <>
              <div className="kali-hb-sec-head">
                <h2>{activeSec.title}</h2>
                <span className={`lvl-badge ${activeSec.level.toLowerCase()}`}>{activeSec.level}</span>
              </div>
              <p className="kali-hb-summary">{activeSec.summary}</p>

              <div className="kali-hb-concepts">
                <h4>Key Concepts</h4>
                <ul>
                  {activeSec.concepts.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>

              {(activeSec.commands || []).map((cmd, idx) => (
                <div key={idx} className="kali-hb-cmd-card">
                  <div className="kali-hb-cmd-top">
                    <div>
                      <h3>{cmd.name}</h3>
                      <span className={`lvl-badge ${cmd.level.toLowerCase()}`}>{cmd.level}</span>
                    </div>
                    <div className="kali-hb-cmd-btns">
                      <button type="button" onClick={() => handleCopy(cmd.example)}>
                        {copiedCmd === cmd.example ? 'Copied!' : 'Copy'}
                      </button>
                      <button type="button" className="run" onClick={() => onRunInTerminal(cmd.example)}>
                        ▶ Try in Terminal
                      </button>
                    </div>
                  </div>

                  <div className="kali-hb-grid">
                    <div><strong>Syntax:</strong> <code>{cmd.syntax}</code></div>
                    <div><strong>What it does:</strong> {cmd.description}</div>
                    <div><strong>Required Permissions:</strong> {cmd.permissions || 'Normal user'}</div>
                    <div><strong>Runtime Availability:</strong> {cmd.availability || 'Browser Simulator & Native Kali'}</div>
                    <div>
                      <strong>Important Parameters:</strong>
                      <ul>
                        {cmd.parameters.map((p, i) => (
                          <li key={i}><code>{p.flag}</code> — {p.detail}</li>
                        ))}
                      </ul>
                    </div>
                    <div><strong>Example Usage:</strong> <code>{cmd.example}</code></div>
                    <div>
                      <strong>Expected Output:</strong>
                      <pre>{cmd.expectedOutput}</pre>
                    </div>
                    <div><strong>Practical Use Case:</strong> {cmd.useCase}</div>
                    <div><strong>Common Errors:</strong> {cmd.commonErrors}</div>
                    <div className="safety-box"><strong>Safety Precautions:</strong> {cmd.safety}</div>
                  </div>
                </div>
              ))}
            </>
          ) : (
            <div className="kali-hb-empty">Select a section to view documentation.</div>
          )}
        </main>
      </div>
    </div>
  );
};

export default KaliHandbookApp;
