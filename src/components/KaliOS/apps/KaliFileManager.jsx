import React, { useState, useEffect, useRef } from 'react';
import {
  HOME_DIR,
  flattenFiles,
  getNode,
  resolvePath,
  mkdir,
  writeFile,
  removeNode,
  copyNode,
  moveNode,
} from '../core/virtualFs';
import { buildZipBlob, triggerBlobDownload } from '../core/zipExport';
import {
  KaliFolderIcon,
  KaliEditorIcon,
  KaliPythonIcon,
  KaliNodeIcon,
} from '../components/KaliLogo';
import './KaliFileManager.css';

const PLACES = [
  { label: 'Home (krishna)', path: HOME_DIR },
  { label: 'Desktop', path: `${HOME_DIR}/Desktop` },
  { label: 'Documents', path: `${HOME_DIR}/Documents` },
  { label: 'Downloads', path: `${HOME_DIR}/Downloads` },
  { label: 'Projects', path: `${HOME_DIR}/Projects` },
  { label: 'Scripts', path: `${HOME_DIR}/Scripts` },
  { label: '/etc', path: '/etc' },
  { label: '/var/log', path: '/var/log' },
  { label: '/ (Root)', path: '/' },
];

const KaliFileManager = ({
  fsTree,
  setFsTree,
  initialPath,
  onOpenFileInEditor,
  onOpenInCodeStudio,
  onDownloadKaliTxt,
}) => {
  const [cwd, setCwd] = useState(initialPath || HOME_DIR);
  const [selectedName, setSelectedName] = useState(null);
  const [clipboard, setClipboard] = useState(null);
  const [filter, setFilter] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [promptMode, setPromptMode] = useState(null); // 'folder' | 'file' | 'rename'
  const [promptInput, setPromptInput] = useState('');
  const [confirmModal, setConfirmModal] = useState(null); // { type: 'delete' | 'zip' | 'import', targetName, pendingFiles }
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (initialPath) {
      setCwd(initialPath);
      setSelectedName(null);
    }
  }, [initialPath]);

  const dirNode = getNode(fsTree, cwd);
  const entries =
    dirNode && dirNode.type === 'dir'
      ? Object.values(dirNode.children)
          .filter((item) => !filter.trim() || item.name.toLowerCase().includes(filter.toLowerCase()))
          .sort((a, b) => {
            if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
            return a.name.localeCompare(b.name);
          })
      : [];

  const goUp = () => {
    if (cwd === '/') return;
    setCwd(resolvePath(cwd, '..'));
    setSelectedName(null);
  };

  const openEntry = (entry) => {
    const fullPath = cwd === '/' ? `/${entry.name}` : `${cwd}/${entry.name}`;
    if (entry.type === 'dir') {
      setCwd(fullPath);
      setSelectedName(null);
    } else if (
      onOpenInCodeStudio &&
      /\.(py|js|jsx|ts|tsx|html|css|json|md|sh|c|cpp|java|php|sql)$/i.test(entry.name)
    ) {
      onOpenInCodeStudio(fullPath);
    } else {
      onOpenFileInEditor(fullPath);
    }
  };

  const handlePromptConfirm = (e) => {
    e.preventDefault();
    const clean = promptInput.trim();
    if (!clean) return;
    const targetPath = cwd === '/' ? `/${clean}` : `${cwd}/${clean}`;

    if (promptMode === 'folder') {
      const res = mkdir(fsTree, targetPath, true);
      if (res.ok) {
        setFsTree(res.fs);
        setStatusMsg(`Created folder "${clean}"`);
      } else setStatusMsg(res.error);
    } else if (promptMode === 'file') {
      const res = writeFile(fsTree, targetPath, '');
      if (res.ok) {
        setFsTree(res.fs);
        setStatusMsg(`Created file "${clean}"`);
      } else setStatusMsg(res.error);
    } else if (promptMode === 'rename' && selectedName) {
      const oldPath = cwd === '/' ? `/${selectedName}` : `${cwd}/${selectedName}`;
      const res = moveNode(fsTree, oldPath, targetPath);
      if (res.ok) {
        setFsTree(res.fs);
        setSelectedName(clean);
        setStatusMsg(`Renamed to "${clean}"`);
      } else setStatusMsg(res.error);
    }

    setPromptMode(null);
    setPromptInput('');
  };

  const executeConfirmedDelete = () => {
    if (!confirmModal?.targetName) return;
    const fullPath = cwd === '/' ? `/${confirmModal.targetName}` : `${cwd}/${confirmModal.targetName}`;
    const res = removeNode(fsTree, fullPath, true);
    if (res.ok) {
      setFsTree(res.fs);
      setSelectedName(null);
      setStatusMsg(`Deleted "${confirmModal.targetName}"`);
    } else {
      setStatusMsg(res.error);
    }
    setConfirmModal(null);
  };

  const executeConfirmedZip = () => {
    const targetDir = selectedName
      ? (cwd === '/' ? `/${selectedName}` : `${cwd}/${selectedName}`)
      : cwd;
    const files = flattenFiles(fsTree, targetDir, false).map((f) => ({
      path: f.relPath,
      content: f.content,
    }));
    const zipName = `${(targetDir.split('/').pop() || 'kali-export')}.zip`;
    const blob = buildZipBlob(files);
    triggerBlobDownload(blob, zipName);
    setStatusMsg(`Exported ${zipName} (${files.length} files)`);
    setConfirmModal(null);
  };

  const handleImportSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const loaded = await Promise.all(
      files.map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve({ name: file.name, content: String(reader.result || '') });
            reader.readAsText(file);
          })
      )
    );
    setConfirmModal({ type: 'import', pendingFiles: loaded });
  };

  const executeConfirmedImport = () => {
    const pending = confirmModal?.pendingFiles || [];
    let current = fsTree;
    for (const f of pending) {
      const target = cwd === '/' ? `/${f.name}` : `${cwd}/${f.name}`;
      const res = writeFile(current, target, f.content, { ensureParents: true });
      if (res.ok) current = res.fs;
    }
    setFsTree(current);
    setStatusMsg(`Imported ${pending.length} file(s) into ${cwd}`);
    setConfirmModal(null);
  };

  const handlePaste = () => {
    if (!clipboard) return;
    const dest = cwd === '/' ? `/${clipboard.name}` : `${cwd}/${clipboard.name}`;
    const fn = clipboard.mode === 'cut' ? moveNode : copyNode;
    const res = fn(fsTree, clipboard.path, dest, true);
    if (res.ok) {
      setFsTree(res.fs);
      setStatusMsg(`${clipboard.mode === 'cut' ? 'Moved' : 'Copied'} "${clipboard.name}" here`);
      if (clipboard.mode === 'cut') setClipboard(null);
    } else {
      setStatusMsg(res.error);
    }
  };

  const selectedEntry = entries.find((e) => e.name === selectedName);

  return (
    <div className="kali-fm">
      <div className="kali-fm-toolbar">
        <div className="kali-fm-nav">
          <button type="button" onClick={goUp} disabled={cwd === '/'} title="Parent Directory">↑ Up</button>
          <button type="button" onClick={() => setCwd(HOME_DIR)} title="Home">⌂ Home</button>
        </div>
        <div className="kali-fm-path" title={cwd}>{cwd}</div>
        <input
          type="text"
          className="kali-fm-search"
          placeholder="Filter files..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      <div className="kali-fm-actions">
        <button type="button" onClick={() => { setPromptMode('folder'); setPromptInput(''); }}>+ Folder</button>
        <button type="button" onClick={() => { setPromptMode('file'); setPromptInput(''); }}>+ File</button>
        <button
          type="button"
          disabled={!selectedName}
          onClick={() =>
            setClipboard({
              mode: 'copy',
              path: cwd === '/' ? `/${selectedName}` : `${cwd}/${selectedName}`,
              name: selectedName,
            })
          }
        >
          Copy
        </button>
        <button
          type="button"
          disabled={!selectedName}
          onClick={() =>
            setClipboard({
              mode: 'cut',
              path: cwd === '/' ? `/${selectedName}` : `${cwd}/${selectedName}`,
              name: selectedName,
            })
          }
        >
          Cut
        </button>
        <button type="button" disabled={!clipboard} onClick={handlePaste}>
          Paste {clipboard ? `(${clipboard.name})` : ''}
        </button>
        <button
          type="button"
          disabled={!selectedName}
          onClick={() => {
            setPromptMode('rename');
            setPromptInput(selectedName || '');
          }}
        >
          Rename
        </button>
        <button
          type="button"
          className="danger"
          disabled={!selectedName}
          onClick={() => setConfirmModal({ type: 'delete', targetName: selectedName })}
        >
          Delete
        </button>
        {selectedEntry && selectedEntry.type === 'file' && onOpenInCodeStudio && (
          <button
            type="button"
            onClick={() => onOpenInCodeStudio(cwd === '/' ? `/${selectedEntry.name}` : `${cwd}/${selectedEntry.name}`)}
          >
            Code Studio
          </button>
        )}
        <button type="button" onClick={() => fileInputRef.current?.click()}>
          ⬆ Import
        </button>
        <input ref={fileInputRef} type="file" multiple onChange={handleImportSelect} style={{ display: 'none' }} />
        <button type="button" onClick={() => setConfirmModal({ type: 'zip' })}>
          ⬇ Export ZIP
        </button>
        <button type="button" className="accent" onClick={onDownloadKaliTxt}>
          ⬇ kali.txt
        </button>
      </div>

      {promptMode && (
        <form className="kali-fm-prompt" onSubmit={handlePromptConfirm}>
          <span>
            {promptMode === 'folder' ? 'New folder name:' : promptMode === 'file' ? 'New file name:' : 'Rename to:'}
          </span>
          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            autoFocus
          />
          <button type="submit">OK</button>
          <button type="button" onClick={() => setPromptMode(null)}>Cancel</button>
        </form>
      )}

      <div className="kali-fm-main">
        <aside className="kali-fm-sidebar">
          <div className="kali-fm-side-title">PLACES</div>
          {PLACES.map((p) => (
            <button
              key={p.path}
              type="button"
              className={cwd === p.path ? 'active' : ''}
              onClick={() => {
                setCwd(p.path);
                setSelectedName(null);
              }}
            >
              {p.label}
            </button>
          ))}
        </aside>

        <div className="kali-fm-grid">
          {entries.map((entry) => (
            <div
              key={entry.name}
              className={`kali-fm-item ${selectedName === entry.name ? 'selected' : ''}`}
              onClick={() => setSelectedName(entry.name)}
              onDoubleClick={() => openEntry(entry)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && openEntry(entry)}
            >
              <div className="kali-fm-icon">
                {entry.type === 'dir' ? (
                  <KaliFolderIcon size={32} />
                ) : entry.name.endsWith('.py') ? (
                  <KaliPythonIcon size={30} />
                ) : entry.name.endsWith('.js') ? (
                  <KaliNodeIcon size={30} />
                ) : (
                  <KaliEditorIcon size={30} />
                )}
              </div>
              <div className="kali-fm-name">{entry.name}</div>
              <div className="kali-fm-meta">
                {entry.type === 'dir' ? 'Folder' : `${entry.size} B`}
              </div>
            </div>
          ))}
          {entries.length === 0 && <div className="kali-fm-empty">Empty directory</div>}
        </div>
      </div>

      <div className="kali-fm-status">
        <span>{entries.length} items</span>
        <span>{statusMsg || 'Double-click a folder to enter or a file to open in Editor / Code Studio'}</span>
      </div>

      {confirmModal && (
        <div className="xfce-modal-bg" onClick={() => setConfirmModal(null)}>
          <div className="xfce-modal" onClick={(e) => e.stopPropagation()}>
            <div className="xfce-modal-title">
              {confirmModal.type === 'delete'
                ? 'Confirm Permanent Deletion'
                : confirmModal.type === 'zip'
                ? 'Permission: Export ZIP Archive'
                : 'Permission: Import Files to VFS'}
            </div>
            <p style={{ fontSize: '12px', color: '#cbd5e1' }}>
              {confirmModal.type === 'delete'
                ? `Are you sure you want to delete "${confirmModal.targetName}" from ${cwd}?`
                : confirmModal.type === 'zip'
                ? `Allow File Manager to export "${selectedName ? `${cwd}/${selectedName}` : cwd}" as a ZIP archive to your host computer?`
                : `Allow importing ${(confirmModal.pendingFiles || []).length} file(s) into ${cwd}?`}
            </p>
            <div className="xfce-modal-actions">
              <button type="button" onClick={() => setConfirmModal(null)}>Cancel</button>
              <button
                type="button"
                className="primary"
                onClick={
                  confirmModal.type === 'delete'
                    ? executeConfirmedDelete
                    : confirmModal.type === 'zip'
                    ? executeConfirmedZip
                    : executeConfirmedImport
                }
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KaliFileManager;
