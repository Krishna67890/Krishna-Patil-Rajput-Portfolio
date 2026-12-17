import React, { useState, useEffect, useRef } from 'react';
import { HOME_DIR, getNode, writeFile } from '../core/virtualFs';
import './KaliTextEditor.css';

const KaliTextEditor = ({ fsTree, setFsTree, initialFilePath }) => {
  const [filePath, setFilePath] = useState(initialFilePath || `${HOME_DIR}/Desktop/lab-notes.md`);
  const [content, setContent] = useState('');
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('Ready');
  const fsRef = useRef(fsTree);
  fsRef.current = fsTree;

  useEffect(() => {
    const target = initialFilePath || `${HOME_DIR}/Desktop/lab-notes.md`;
    setFilePath(target);
    const node = getNode(fsRef.current, target);
    if (node && node.type === 'file') {
      setContent(node.content);
      setDirty(false);
      setStatus(`Loaded ${target}`);
    } else {
      setContent('');
      setDirty(false);
      setStatus(`New buffer: ${target}`);
    }
  }, [initialFilePath]);

  const handleSave = () => {
    const cleanPath = filePath.trim();
    if (!cleanPath.startsWith('/')) {
      setStatus('Path must start with / (e.g. /home/krishna/notes.txt)');
      return;
    }
    const res = writeFile(fsTree, cleanPath, content);
    if (res.ok) {
      setFsTree(res.fs);
      setDirty(false);
      setStatus(`Saved to ${cleanPath}`);
    } else {
      setStatus(res.error);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filePath.split('/').pop() || 'kali-note.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatus('Downloaded file to your computer');
  };

  const lineCount = content.split('\n').length;

  return (
    <div className="kali-editor">
      <div className="kali-editor-bar">
        <input
          type="text"
          value={filePath}
          onChange={(e) => setFilePath(e.target.value)}
          aria-label="File path"
        />
        <button type="button" onClick={() => { setFilePath(`${HOME_DIR}/untitled.txt`); setContent(''); setDirty(true); }}>
          New
        </button>
        <button type="button" className="save" onClick={handleSave}>
          Save {dirty ? '*' : ''}
        </button>
        <button type="button" onClick={handleDownload}>Download</button>
      </div>

      <div className="kali-editor-main">
        <div className="kali-editor-gutter" aria-hidden="true">
          {Array.from({ length: Math.max(1, lineCount) }).map((_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            setDirty(true);
          }}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
              e.preventDefault();
              handleSave();
            }
          }}
          spellCheck={false}
          aria-label="Text file editor"
        />
      </div>

      <div className="kali-editor-status">
        <span>{status}</span>
        <span>Lines: {lineCount} | Chars: {content.length}</span>
      </div>
    </div>
  );
};

export default KaliTextEditor;
