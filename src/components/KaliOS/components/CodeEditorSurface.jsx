import React, { useEffect, useRef, useState } from 'react';
import { loadMonaco, getLanguageMeta } from '../core/monacoLoader';
import './CodeEditorSurface.css';

const CodeEditorSurface = ({
  value = '',
  language = 'plaintext',
  theme = 'kali-vscode-dark',
  fontSize = 13,
  readOnly = false,
  errorLine = null,
  errorMessage = '',
  onChange,
  onSave,
  onCursorChange,
  onOpenCommandPalette,
  editorRefOut,
}) => {
  const containerRef = useRef(null);
  const monacoEditorRef = useRef(null);
  const monacoApiRef = useRef(null);
  const [monacoReady, setMonacoReady] = useState(false);
  const [monacoError, setMonacoError] = useState('');
  const [showFind, setShowFind] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');

  const latestOnChange = useRef(onChange);
  const latestOnSave = useRef(onSave);
  const latestOnCursor = useRef(onCursorChange);
  const latestOnPalette = useRef(onOpenCommandPalette);

  latestOnChange.current = onChange;
  latestOnSave.current = onSave;
  latestOnCursor.current = onCursorChange;
  latestOnPalette.current = onOpenCommandPalette;

  useEffect(() => {
    let disposed = false;

    loadMonaco()
      .then((monaco) => {
        if (disposed || !containerRef.current) return;
        monacoApiRef.current = monaco;
        const monacoLang = getLanguageMeta(language).monacoId;
        const editor = monaco.editor.create(containerRef.current, {
          value,
          language: monacoLang,
          theme,
          fontSize,
          readOnly,
          automaticLayout: false,
          minimap: { enabled: true },
          folding: true,
          autoIndent: 'full',
          matchBrackets: 'always',
          autoClosingBrackets: 'always',
          multiCursorModifier: 'alt',
          scrollBeyondLastLine: false,
          tabSize: language === 'python' || language === 'java' ? 4 : 2,
          wordWrap: 'off',
          smoothScrolling: true,
          fontFamily: "'Fira Code', 'JetBrains Mono', 'Consolas', monospace",
        });

        editor.onDidChangeModelContent(() => {
          const val = editor.getValue();
          latestOnChange.current?.(val);
        });

        editor.onDidChangeCursorPosition((e) => {
          latestOnCursor.current?.({
            lineNumber: e.position.lineNumber,
            column: e.position.column,
          });
        });

        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
          latestOnSave.current?.();
        });

        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyP, () => {
          latestOnPalette.current?.();
        });

        monacoEditorRef.current = editor;
        if (editorRefOut) editorRefOut.current = editor;
        setMonacoReady(true);

        if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
          let rafId = null;
          const ro = new ResizeObserver(() => {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
              try {
                editor.layout();
              } catch {
                // ignore disposed editor
              }
            });
          });
          ro.observe(containerRef.current);
          editor.__kaliResizeObserver = ro;
          editor.__kaliCancelRaf = () => rafId && cancelAnimationFrame(rafId);
        }
      })
      .catch((err) => {
        if (!disposed) {
          setMonacoError(err?.message || 'Using fallback editor');
        }
      });

    return () => {
      disposed = true;
      if (monacoEditorRef.current) {
        monacoEditorRef.current.__kaliCancelRaf?.();
        monacoEditorRef.current.__kaliResizeObserver?.disconnect();
        monacoEditorRef.current.dispose();
        monacoEditorRef.current = null;
      }
      if (editorRefOut) editorRefOut.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync value from prop when switching files
  useEffect(() => {
    const ed = monacoEditorRef.current;
    if (ed && ed.getValue() !== value) {
      ed.setValue(value);
    }
  }, [value]);

  // Sync language
  useEffect(() => {
    const ed = monacoEditorRef.current;
    const monaco = monacoApiRef.current;
    if (ed && monaco) {
      const model = ed.getModel();
      if (model) {
        monaco.editor.setModelLanguage(model, getLanguageMeta(language).monacoId);
      }
    }
  }, [language]);

  // Sync theme & fontSize
  useEffect(() => {
    const monaco = monacoApiRef.current;
    const ed = monacoEditorRef.current;
    if (monaco) monaco.editor.setTheme(theme || 'kali-vscode-dark');
    if (ed) ed.updateOptions({ fontSize, readOnly });
  }, [theme, fontSize, readOnly]);

  // Sync error markers
  useEffect(() => {
    const monaco = monacoApiRef.current;
    const ed = monacoEditorRef.current;
    if (!monaco || !ed) return;
    const model = ed.getModel();
    if (!model) return;
    if (errorLine && errorLine > 0) {
      monaco.editor.setModelMarkers(model, 'kali-runtime', [
        {
          startLineNumber: errorLine,
          startColumn: 1,
          endLineNumber: errorLine,
          endColumn: 120,
          message: errorMessage || 'Runtime error',
          severity: monaco.MarkerSeverity.Error,
        },
      ]);
    } else {
      monaco.editor.setModelMarkers(model, 'kali-runtime', []);
    }
  }, [errorLine, errorMessage]);

  const handleFallbackKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onSave?.();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setShowFind((s) => !s);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.target;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const indent = language === 'python' ? '    ' : '  ';
      const next = value.slice(0, start) + indent + value.slice(end);
      onChange?.(next);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + indent.length;
      });
    }
  };

  const lines = value.split('\n');

  return (
    <div className={`code-editor-surface theme-${theme}`}>
      <div
        ref={containerRef}
        className="ces-monaco-host"
        style={{ display: monacoReady ? 'block' : 'none' }}
      />

      {!monacoReady && (
        <div className="ces-fallback-wrap" style={{ fontSize: `${fontSize}px` }}>
          {monacoError && (
            <div className="ces-fallback-banner">
              Fallback Code Editor active ({monacoError}) — Ctrl+S to save, Ctrl+F to find/replace
            </div>
          )}
          {showFind && (
            <div className="ces-findbar">
              <input
                type="text"
                placeholder="Find..."
                value={findText}
                onChange={(e) => setFindText(e.target.value)}
              />
              <input
                type="text"
                placeholder="Replace..."
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
              />
              <button
                type="button"
                onClick={() => {
                  if (!findText) return;
                  onChange?.(value.split(findText).join(replaceText));
                }}
              >
                Replace All
              </button>
              <button type="button" onClick={() => setShowFind(false)}>×</button>
            </div>
          )}
          <div className="ces-fallback-body">
            <div className="ces-gutter" aria-hidden="true">
              {lines.map((_, idx) => (
                <div key={idx} className={errorLine === idx + 1 ? 'err-line' : ''}>
                  {idx + 1}
                </div>
              ))}
            </div>
            <textarea
              className="ces-textarea"
              value={value}
              readOnly={readOnly}
              onChange={(e) => onChange?.(e.target.value)}
              onKeyDown={handleFallbackKeyDown}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default CodeEditorSurface;
