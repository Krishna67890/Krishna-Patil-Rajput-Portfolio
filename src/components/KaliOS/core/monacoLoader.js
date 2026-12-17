// Lazy AMD loader for Monaco Editor (0.52.2) with all 24 requested languages,
// runtime capability badges, templates, and multi-cursor/folding/diagnostics support.

const MONACO_BASE = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs';
let monacoPromise = null;

export const SUPPORTED_LANGUAGES = [
  { id: 'html', monacoId: 'html', label: 'HTML', exts: ['.html', '.htm'], execution: 'browser', runtimeDesc: 'Live iframe preview + DOM' },
  { id: 'css', monacoId: 'css', label: 'CSS', exts: ['.css', '.scss'], execution: 'browser', runtimeDesc: 'Applied in HTML Live Preview' },
  { id: 'javascript', monacoId: 'javascript', label: 'JavaScript', exts: ['.js', '.mjs', '.cjs'], execution: 'browser', runtimeDesc: 'Web Worker JS / Node-compat sandbox' },
  { id: 'typescript', monacoId: 'typescript', label: 'TypeScript', exts: ['.ts'], execution: 'edit-only', runtimeDesc: 'Syntax & diagnostics (no local tsc)' },
  { id: 'python', monacoId: 'python', label: 'Python', exts: ['.py'], execution: 'browser', runtimeDesc: 'Pyodide WebAssembly Python 3' },
  { id: 'java', monacoId: 'java', label: 'Java', exts: ['.java'], execution: 'sandbox-service', runtimeDesc: 'Requires configured Java compiler service' },
  { id: 'c', monacoId: 'c', label: 'C', exts: ['.c', '.h'], execution: 'sandbox-service', runtimeDesc: 'Edit + optional remote sandbox compiler' },
  { id: 'cpp', monacoId: 'cpp', label: 'C++', exts: ['.cpp', '.hpp', '.cc'], execution: 'sandbox-service', runtimeDesc: 'Edit + optional remote sandbox compiler' },
  { id: 'csharp', monacoId: 'csharp', label: 'C#', exts: ['.cs'], execution: 'sandbox-service', runtimeDesc: 'Edit + optional remote sandbox compiler' },
  { id: 'php', monacoId: 'php', label: 'PHP', exts: ['.php'], execution: 'sandbox-service', runtimeDesc: 'Edit + optional remote sandbox runtime' },
  { id: 'ruby', monacoId: 'ruby', label: 'Ruby', exts: ['.rb'], execution: 'sandbox-service', runtimeDesc: 'Edit + optional remote sandbox runtime' },
  { id: 'go', monacoId: 'go', label: 'Go', exts: ['.go'], execution: 'sandbox-service', runtimeDesc: 'Edit + optional remote sandbox compiler' },
  { id: 'rust', monacoId: 'rust', label: 'Rust', exts: ['.rs'], execution: 'sandbox-service', runtimeDesc: 'Edit + optional remote sandbox compiler' },
  { id: 'kotlin', monacoId: 'kotlin', label: 'Kotlin', exts: ['.kt', '.kts'], execution: 'sandbox-service', runtimeDesc: 'Edit + optional remote sandbox compiler' },
  { id: 'swift', monacoId: 'swift', label: 'Swift', exts: ['.swift'], execution: 'sandbox-service', runtimeDesc: 'Edit + optional remote sandbox compiler' },
  { id: 'sql', monacoId: 'sql', label: 'SQL / PostgreSQL', exts: ['.sql', '.pgsql'], execution: 'browser', runtimeDesc: 'PostgreSQL 16 (PGlite WASM / Remote Kali PG)' },
  { id: 'shell', monacoId: 'shell', label: 'Bash', exts: ['.sh', '.bash', '.zsh'], execution: 'edit-only', runtimeDesc: 'Syntax highlighting & editing' },
  { id: 'json', monacoId: 'json', label: 'JSON', exts: ['.json'], execution: 'edit-only', runtimeDesc: 'Live JSON validation & diagnostics' },
  { id: 'xml', monacoId: 'xml', label: 'XML', exts: ['.xml', '.svg'], execution: 'edit-only', runtimeDesc: 'Syntax highlighting & editing' },
  { id: 'markdown', monacoId: 'markdown', label: 'Markdown', exts: ['.md'], execution: 'edit-only', runtimeDesc: 'Syntax highlighting & editing' },
  { id: 'yaml', monacoId: 'yaml', label: 'YAML', exts: ['.yml', '.yaml'], execution: 'edit-only', runtimeDesc: 'Syntax highlighting & editing' },
  { id: 'dart', monacoId: 'dart', label: 'Dart', exts: ['.dart'], execution: 'sandbox-service', runtimeDesc: 'Edit + optional remote sandbox runtime' },
  { id: 'jsx', monacoId: 'javascript', label: 'React JSX', exts: ['.jsx'], execution: 'edit-only', runtimeDesc: 'Syntax highlighting & editing' },
  { id: 'tsx', monacoId: 'typescript', label: 'React TSX', exts: ['.tsx'], execution: 'edit-only', runtimeDesc: 'Syntax highlighting & editing' },
  { id: 'plaintext', monacoId: 'plaintext', label: 'Plain Text', exts: ['.txt', '.log', '.cap'], execution: 'edit-only', runtimeDesc: 'Plain text editing' },
];

export function getLanguageMeta(langIdOrPath = '') {
  const byId = SUPPORTED_LANGUAGES.find((l) => l.id === langIdOrPath);
  if (byId) return byId;
  const lower = langIdOrPath.toLowerCase();
  return SUPPORTED_LANGUAGES.find((l) => l.exts.some((ext) => lower.endsWith(ext))) || SUPPORTED_LANGUAGES[SUPPORTED_LANGUAGES.length - 1];
}

export function detectLanguageFromPath(filepath = '') {
  return getLanguageMeta(filepath).id;
}

export function loadMonaco() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.monaco) return Promise.resolve(window.monaco);
  if (monacoPromise) return monacoPromise;

  monacoPromise = new Promise((resolve, reject) => {
    window.MonacoEnvironment = {
      getWorkerUrl() {
        const proxy = `
          self.MonacoEnvironment = { baseUrl: 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/' };
          importScripts('${MONACO_BASE}/base/worker/workerMain.js');
        `;
        return URL.createObjectURL(new Blob([proxy], { type: 'application/javascript' }));
      },
    };

    const finishRequire = () => {
      if (!window.require) {
        reject(new Error('Monaco AMD loader unavailable'));
        return;
      }
      window.require.config({ paths: { vs: MONACO_BASE } });
      window.require(
        ['vs/editor/editor.main'],
        () => {
          if (window.monaco) {
            registerCustomThemes(window.monaco);
            registerSqlIntelliSense(window.monaco);
            resolve(window.monaco);
          } else {
            reject(new Error('Monaco failed to initialize'));
          }
        },
        (err) => reject(err || new Error('Failed to load Monaco Editor'))
      );
    };

    if (window.require && typeof window.require.config === 'function') {
      finishRequire();
      return;
    }

    const script = document.createElement('script');
    script.src = `${MONACO_BASE}/loader.js`;
    script.async = true;
    script.onload = finishRequire;
    script.onerror = () => reject(new Error('Unable to load Monaco Editor from CDN (offline or blocked)'));
    document.head.appendChild(script);
  });

  return monacoPromise;
}

function registerCustomThemes(monaco) {
  monaco.editor.defineTheme('kali-vscode-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6A9955', fontStyle: 'italic' },
      { token: 'keyword', foreground: '569CD6' },
      { token: 'string', foreground: 'CE9178' },
      { token: 'number', foreground: 'B5CEA8' },
      { token: 'type', foreground: '4EC9B0' },
    ],
    colors: {
      'editor.background': '#1e1e1e',
      'editor.foreground': '#d4d4d4',
      'editorLineNumber.foreground': '#858585',
      'editor.selectionBackground': '#264f78',
      'editorCursor.foreground': '#aeafad',
    },
  });

  monaco.editor.defineTheme('kali-matrix', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '3b6b4c', fontStyle: 'italic' },
      { token: 'keyword', foreground: '22c55e', fontStyle: 'bold' },
      { token: 'string', foreground: '86efac' },
    ],
    colors: {
      'editor.background': '#09110d',
      'editor.foreground': '#d1fae5',
      'editorCursor.foreground': '#22c55e',
    },
  });
}

let sqlCompletionRegistered = false;
function registerSqlIntelliSense(monaco) {
  if (sqlCompletionRegistered) return;
  sqlCompletionRegistered = true;
  const keywords = [
    'SELECT', 'FROM', 'WHERE', 'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM',
    'CREATE DATABASE', 'DROP DATABASE', 'CREATE TABLE', 'ALTER TABLE', 'DROP TABLE',
    'CREATE VIEW', 'CREATE INDEX', 'CREATE FUNCTION', 'CREATE TRIGGER', 'CREATE SCHEMA',
    'CREATE USER', 'WITH PASSWORD', 'GRANT ALL PRIVILEGES ON DATABASE',
    'SERIAL PRIMARY KEY', 'BIGSERIAL', 'VARCHAR', 'TEXT', 'INT', 'BIGINT', 'BOOLEAN',
    'TIMESTAMP', 'TIMESTAMPTZ', 'JSONB', 'UUID', 'REFERENCES', 'ON DELETE CASCADE',
    'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'FULL OUTER JOIN', 'GROUP BY', 'HAVING',
    'ORDER BY', 'LIMIT', 'OFFSET', 'RETURNING', 'EXPLAIN', 'EXPLAIN ANALYZE',
    'BEGIN', 'COMMIT', 'ROLLBACK', 'COALESCE', 'COUNT', 'SUM', 'AVG', 'NOW()',
  ];
  monaco.languages.registerCompletionItemProvider('sql', {
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      return {
        suggestions: keywords.map((kw) => ({
          label: kw,
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: kw,
          range,
        })),
      };
    },
  });
}

export const LANGUAGE_TEMPLATES = {
  java: {
    filename: 'Main.java',
    code: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello Krishna!");\n        System.out.println("Java is running inside Kali!");\n    }\n}\n`,
  },
  python: {
    filename: 'main.py',
    code: `print("Hello Krishna!")\nfor i in range(5):\n    print("Kali Linux Python:", i)\n`,
  },
  javascript: {
    filename: 'index.js',
    code: `console.log("Welcome to Kali Linux");\nconsole.log("JavaScript runtime active!");\n`,
  },
  typescript: {
    filename: 'app.ts',
    code: `interface Workstation {\n  os: string;\n  user: string;\n}\n\nconst env: Workstation = { os: "Kali Linux", user: "krishna" };\nconsole.log(env);\n`,
  },
  html: {
    filename: 'index.html',
    code: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <title>Kali Web App</title>\n</head>\n<body>\n  <h1>Hello from Kali Linux!</h1>\n</body>\n</html>\n`,
  },
  c: {
    filename: 'main.c',
    code: `#include <stdio.h>\n\nint main(void) {\n    printf("Hello Krishna from C!\\n");\n    return 0;\n}\n`,
  },
  cpp: {
    filename: 'main.cpp',
    code: `#include <iostream>\n\nint main() {\n    std::cout << "Hello Krishna from C++!" << std::endl;\n    return 0;\n}\n`,
  },
  csharp: {
    filename: 'Program.cs',
    code: `using System;\n\nclass Program {\n    static void Main() {\n        Console.WriteLine("Hello Krishna from C#!");\n    }\n}\n`,
  },
  go: {
    filename: 'main.go',
    code: `package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello Krishna from Go!")\n}\n`,
  },
  rust: {
    filename: 'main.rs',
    code: `fn main() {\n    println!("Hello Krishna from Rust!");\n}\n`,
  },
  kotlin: {
    filename: 'Main.kt',
    code: `fun main() {\n    println("Hello Krishna from Kotlin!")\n}\n`,
  },
  php: {
    filename: 'index.php',
    code: `<?php\necho "Hello Krishna from PHP!\\n";\n`,
  },
  ruby: {
    filename: 'app.rb',
    code: `puts "Hello Krishna from Ruby!"\n`,
  },
  swift: {
    filename: 'main.swift',
    code: `print("Hello Krishna from Swift!")\n`,
  },
  dart: {
    filename: 'main.dart',
    code: `void main() {\n  print('Hello Krishna from Dart!');\n}\n`,
  },
  jsx: {
    filename: 'App.jsx',
    code: `import React from 'react';\n\nexport default function App() {\n  return <h1>Hello Krishna from React JSX!</h1>;\n}\n`,
  },
  tsx: {
    filename: 'App.tsx',
    code: `import React from 'react';\n\nexport default function App(): JSX.Element {\n  return <h1>Hello Krishna from React TSX!</h1>;\n}\n`,
  },
  sql: {
    filename: 'query.sql',
    code: `-- PostgreSQL SQL Script (Executed against real PostgreSQL engine)\nCREATE TABLE IF NOT EXISTS students (\n    id SERIAL PRIMARY KEY,\n    name VARCHAR(100) NOT NULL,\n    email VARCHAR(150) UNIQUE,\n    age INT CHECK (age > 0)\n);\n\nINSERT INTO students (name, email, age)\nVALUES ('Krishna', 'krishna@example.com', 21)\nON CONFLICT (email) DO NOTHING;\n\nSELECT * FROM students ORDER BY id;\n`,
  },
};

export const CODE_SNIPPETS = {
  java: [
    { label: 'Main method', code: 'public static void main(String[] args) {\n    System.out.println("Hello!");\n}\n' },
    { label: 'System.out.println', code: 'System.out.println("");\n' },
  ],
  python: [
    { label: 'Main entry', code: 'def main():\n    print("Hello from Kali Python")\n\nif __name__ == "__main__":\n    main()\n' },
    { label: 'For loop', code: 'for i in range(5):\n    print("Iteration:", i)\n' },
  ],
  javascript: [
    { label: 'Console log', code: 'console.log("Welcome to Kali Linux");\n' },
    { label: 'Async function', code: 'async function run() {\n  console.log("Running async task...");\n}\nrun();\n' },
  ],
  html: [
    { label: 'HTML5 Boilerplate', code: LANGUAGE_TEMPLATES.html.code },
  ],
  sql: [
    { label: 'CREATE TABLE', code: 'CREATE TABLE IF NOT EXISTS items (\n    id SERIAL PRIMARY KEY,\n    title VARCHAR(120) NOT NULL,\n    created_at TIMESTAMPTZ DEFAULT NOW()\n);\n' },
    { label: 'SELECT JOIN', code: 'SELECT a.*, b.*\nFROM table_a a\nINNER JOIN table_b b ON a.id = b.a_id\nLIMIT 50;\n' },
    { label: 'Transaction BEGIN/COMMIT', code: 'BEGIN;\n-- statements here\nCOMMIT;\n' },
    { label: 'EXPLAIN ANALYZE', code: 'EXPLAIN ANALYZE SELECT * FROM students;\n' },
  ],
};
