import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Suppress benign browser ResizeObserver delivery timing warnings triggered by
// dynamic split panes / Monaco layout measurements across Chrome, Safari, and Firefox.
if (typeof window !== 'undefined') {
  window.addEventListener(
    'error',
    (e) => {
      const msg = e?.message || '';
      if (
        msg.includes('ResizeObserver loop completed with undelivered notifications') ||
        msg.includes('ResizeObserver loop limit exceeded')
      ) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
