import React, { useState } from 'react';
import krishnaBrandLogo from '../../../assets/Krishna logo.jpg';

export const KaliDragonIcon = ({ size = 24, className = '', color = 'currentColor' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      fill={color}
      d="M12.778 5.943s-1.97-.13-5.327.92c-3.42 1.07-5.36 2.587-5.36 2.587s5.098-2.847 10.852-3.008zm7.351 3.095l.257-.017s-1.468-1.78-4.278-2.648c1.58.642 2.954 1.493 4.021 2.665zm.42.74c.039-.068.166.217.263.337.004.024.01.039-.045.027-.005-.025-.013-.032-.013-.032s-.135-.08-.177-.137c-.041-.057-.049-.157-.028-.195zm3.448 8.479s.312-3.578-5.31-4.403a18.277 18.277 0 0 0-2.524-.187c-4.506.06-4.67-5.197-1.275-5.462 1.407-.116 3.087.643 4.73 1.408-.007.204.002.385.136.552.134.168.648.35.813.445.164.094.691.43 1.014.85.07-.131.654-.512.654-.512s-.14.003-.465-.119c-.326-.122-.713-.49-.722-.511-.01-.022-.015-.055.06-.07.059-.049-.072-.207-.13-.265-.058-.058-.445-.716-.454-.73-.009-.016-.012-.031-.04-.05-.085-.027-.46.04-.46.04s-.575-.283-.774-.893c.003.107-.099.224 0 .469-.3-.127-.558-.344-.762-.88-.12.305 0 .499 0 .499s-.707-.198-.82-.85c-.124.293 0 .469 0 .469s-1.153-.602-3.069-.61c-1.283-.118-1.55-2.374-1.43-2.754 0 0-1.85-.975-5.493-1.406-3.642-.43-6.628-.065-6.628-.065s6.45-.31 11.617 1.783c.176.785.704 2.094.989 2.723-.815.563-1.733 1.092-1.876 2.97-.143 1.878 1.472 3.53 3.474 3.58 1.9.102 3.214.116 4.806.942 1.52.84 2.766 3.4 2.89 5.703.132-1.709-.509-5.383-3.5-6.498 4.181.732 4.549 3.832 4.549 3.832zM12.68 5.663l-.15-.485s-2.484-.441-5.822-.204C3.37 5.211 0 6.38 0 6.38s6.896-1.735 12.68-.717Z"
    />
  </svg>
);

export const KaliWallpaperSvg = ({ variant = 'kali-layers' }) => {
  const palettes = {
    'kali-layers': {
      bg1: '#0b1420',
      bg2: '#0f2238',
      facet1: '#112c4b',
      facet2: '#163d66',
      facet3: '#0d1d31',
      accent: '#2474b5',
      dragon: 'rgba(130, 194, 248, 0.24)',
      dragonStroke: 'rgba(56, 152, 236, 0.42)',
    },
    'kali-cubes': {
      bg1: '#0b0f17',
      bg2: '#121e2e',
      facet1: '#17273b',
      facet2: '#1e3552',
      facet3: '#0e1622',
      accent: '#2b7de9',
      dragon: 'rgba(96, 165, 250, 0.2)',
      dragonStroke: 'rgba(59, 130, 246, 0.35)',
    },
    'kali-metal': {
      bg1: '#121417',
      bg2: '#1c2026',
      facet1: '#232830',
      facet2: '#2b323d',
      facet3: '#15181c',
      accent: '#3b82f6',
      dragon: 'rgba(203, 213, 225, 0.14)',
      dragonStroke: 'rgba(148, 163, 184, 0.28)',
    },
    'kali-noir': {
      bg1: '#06080b',
      bg2: '#0b1017',
      facet1: '#0f1620',
      facet2: '#141e2c',
      facet3: '#080b10',
      accent: '#1d4ed8',
      dragon: 'rgba(59, 130, 246, 0.16)',
      dragonStroke: 'rgba(37, 99, 235, 0.3)',
    },
  };

  const p = palettes[variant] || palettes['kali-layers'];

  return (
    <svg
      className="kali-wallpaper-svg"
      viewBox="0 0 1920 1080"
      preserveAspectRatio="xMidYMid slice"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-${variant}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={p.bg1} />
          <stop offset="55%" stopColor={p.bg2} />
          <stop offset="100%" stopColor={p.bg1} />
        </linearGradient>
        <radialGradient id={`glow-${variant}`} cx="52%" cy="48%" r="48%">
          <stop offset="0%" stopColor={p.accent} stopOpacity="0.28" />
          <stop offset="100%" stopColor={p.bg1} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1920" height="1080" fill={`url(#bg-${variant})`} />

      {/* Layered geometric Kali facets */}
      <polygon points="0,0 740,0 420,490 0,320" fill={p.facet3} opacity="0.7" />
      <polygon points="740,0 1380,0 1080,440 420,490" fill={p.facet1} opacity="0.65" />
      <polygon points="1380,0 1920,0 1920,520 1080,440" fill={p.facet2} opacity="0.55" />
      <polygon points="0,320 420,490 290,1080 0,1080" fill={p.facet1} opacity="0.6" />
      <polygon points="420,490 1080,440 940,860 290,1080" fill={p.facet3} opacity="0.72" />
      <polygon points="1080,440 1920,520 1920,1080 1320,1080" fill={p.facet1} opacity="0.55" />
      <polygon points="940,860 1320,1080 290,1080" fill={p.facet2} opacity="0.5" />

      {/* Subtle geometric linework */}
      <polyline
        points="0,320 420,490 1080,440 1920,520"
        fill="none"
        stroke={p.accent}
        strokeOpacity="0.24"
        strokeWidth="2"
      />
      <polyline
        points="740,0 420,490 290,1080"
        fill="none"
        stroke={p.accent}
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />
      <polyline
        points="1380,0 1080,440 1320,1080"
        fill="none"
        stroke={p.accent}
        strokeOpacity="0.18"
        strokeWidth="1.5"
      />

      <rect width="1920" height="1080" fill={`url(#glow-${variant})`} />

      {/* Official Kali Dragon Centered Silhouette */}
      <g transform="translate(650, 230) scale(26)">
        <path
          fill={p.dragon}
          stroke={p.dragonStroke}
          strokeWidth="0.12"
          d="M12.778 5.943s-1.97-.13-5.327.92c-3.42 1.07-5.36 2.587-5.36 2.587s5.098-2.847 10.852-3.008zm7.351 3.095l.257-.017s-1.468-1.78-4.278-2.648c1.58.642 2.954 1.493 4.021 2.665zm.42.74c.039-.068.166.217.263.337.004.024.01.039-.045.027-.005-.025-.013-.032-.013-.032s-.135-.08-.177-.137c-.041-.057-.049-.157-.028-.195zm3.448 8.479s.312-3.578-5.31-4.403a18.277 18.277 0 0 0-2.524-.187c-4.506.06-4.67-5.197-1.275-5.462 1.407-.116 3.087.643 4.73 1.408-.007.204.002.385.136.552.134.168.648.35.813.445.164.094.691.43 1.014.85.07-.131.654-.512.654-.512s-.14.003-.465-.119c-.326-.122-.713-.49-.722-.511-.01-.022-.015-.055.06-.07.059-.049-.072-.207-.13-.265-.058-.058-.445-.716-.454-.73-.009-.016-.012-.031-.04-.05-.085-.027-.46.04-.46.04s-.575-.283-.774-.893c.003.107-.099.224 0 .469-.3-.127-.558-.344-.762-.88-.12.305 0 .499 0 .499s-.707-.198-.82-.85c-.124.293 0 .469 0 .469s-1.153-.602-3.069-.61c-1.283-.118-1.55-2.374-1.43-2.754 0 0-1.85-.975-5.493-1.406-3.642-.43-6.628-.065-6.628-.065s6.45-.31 11.617 1.783c.176.785.704 2.094.989 2.723-.815.563-1.733 1.092-1.876 2.97-.143 1.878 1.472 3.53 3.474 3.58 1.9.102 3.214.116 4.806.942 1.52.84 2.766 3.4 2.89 5.703.132-1.709-.509-5.383-3.5-6.498 4.181.732 4.549 3.832 4.549 3.832zM12.68 5.663l-.15-.485s-2.484-.441-5.822-.204C3.37 5.211 0 6.38 0 6.38s6.896-1.735 12.68-.717Z"
        />
      </g>
    </svg>
  );
};

export const KaliTerminalIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <rect x="2" y="3" width="20" height="18" rx="2" fill="#181a1f" stroke="#4b5563" strokeWidth="1.5" />
    <rect x="2" y="3" width="20" height="4" rx="1" fill="#2b303a" />
    <polyline points="6 11 9.5 13.5 6 16" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="11.5" y1="16" x2="16.5" y2="16" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const KaliFolderIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M2.5 6C2.5 4.9 3.4 4 4.5 4H9.4L11.4 6H19.5C20.6 6 21.5 6.9 21.5 8V18C21.5 19.1 20.6 20 19.5 20H4.5C3.4 20 2.5 19.1 2.5 18V6Z" fill="#2472c8" />
    <path d="M2.5 8.5H21.5V18C21.5 19.1 20.6 20 19.5 20H4.5C3.4 20 2.5 19.1 2.5 18V8.5Z" fill="#3296cf" />
  </svg>
);

export const KaliBrowserIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="9.5" fill="#1b3a5c" stroke="#3296cf" strokeWidth="1.6" />
    <ellipse cx="12" cy="12" rx="4.2" ry="9.5" stroke="#7dd3fc" strokeWidth="1.4" />
    <line x1="2.5" y1="12" x2="21.5" y2="12" stroke="#7dd3fc" strokeWidth="1.4" />
    <path d="M4.5 7.5H19.5M4.5 16.5H19.5" stroke="#7dd3fc" strokeWidth="1.2" opacity="0.85" />
  </svg>
);

export const KaliMonitorIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <rect x="2.5" y="3.5" width="19" height="14" rx="1.5" fill="#181c22" stroke="#64748b" strokeWidth="1.5" />
    <polyline points="4.5 11.5 8 11.5 10 7 13 14.5 15.5 9.5 19.5 9.5" stroke="#22c55e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="8" y1="20.5" x2="16" y2="20.5" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
    <line x1="12" y1="17.5" x2="12" y2="20.5" stroke="#94a3b8" strokeWidth="1.8" />
  </svg>
);

export const KaliSettingsIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" stroke="#3296cf" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

export const KaliEditorIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" fill="#23272e" stroke="#64748b" strokeWidth="1.5" />
    <polyline points="14 2 14 8 20 8" stroke="#64748b" strokeWidth="1.5" />
    <line x1="8" y1="12" x2="16" y2="12" stroke="#3296cf" strokeWidth="1.6" />
    <line x1="8" y1="16" x2="13" y2="16" stroke="#94a3b8" strokeWidth="1.6" />
  </svg>
);

export const KaliHandbookIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M5 3H19V21H5C3.9 21 3 20.1 3 19V5C3 3.9 3.9 3 5 3Z" fill="#1b2838" stroke="#3296cf" strokeWidth="1.5" />
    <line x1="7" y1="3" x2="7" y2="21" stroke="#3296cf" strokeWidth="1.5" />
    <line x1="10" y1="8.5" x2="16.5" y2="8.5" stroke="#22c55e" strokeWidth="1.6" />
    <line x1="10" y1="12.5" x2="16.5" y2="12.5" stroke="#cbd5e1" strokeWidth="1.5" />
  </svg>
);

export const KaliNetworkIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#3296cf" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="2.5" width="6" height="4.5" rx="1" fill="#18202c" />
    <rect x="2.5" y="17" width="6" height="4.5" rx="1" fill="#18202c" />
    <rect x="15.5" y="17" width="6" height="4.5" rx="1" fill="#18202c" />
    <path d="M12 7v5M5.5 17v-3a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3" />
  </svg>
);

export const KaliToolsIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M12 2L3.5 6.5V12C3.5 17.2 7.1 21.8 12 23C16.9 21.8 20.5 17.2 20.5 12V6.5L12 2Z" fill="#19283c" stroke="#3296cf" strokeWidth="1.6" />
    <path d="M8.5 12.2L11 14.7L15.8 9.5" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const KaliTrashIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" fill="#1f242c" />
    <path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
  </svg>
);

export const KaliCodeStudioIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M17.5 2.5L21 4.2V19.8L17.5 21.5L9.5 14.2L4.8 17.8L3 16.5V7.5L4.8 6.2L9.5 9.8L17.5 2.5Z" fill="#007acc" />
    <path d="M17.5 6.8L12.2 12L17.5 17.2V6.8Z" fill="#0c1b2a" />
  </svg>
);

export const KaliPythonIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <rect x="6" y="3" width="10" height="8" rx="3" fill="#3776ab" />
    <rect x="8" y="13" width="10" height="8" rx="3" fill="#ffd343" />
    <circle cx="9.5" cy="6" r="1" fill="#ffffff" />
    <circle cx="14.5" cy="18" r="1" fill="#1e293b" />
  </svg>
);

export const KaliNodeIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <polygon points="12,2 20.5,7 20.5,17 12,22 3.5,17 3.5,7" fill="#166534" stroke="#4ade80" strokeWidth="1.5" />
    <text x="12" y="15" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="bold" fontFamily="sans-serif">JS</text>
  </svg>
);

export const KaliGitIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="7" cy="6" r="2.2" fill="#1f2937" />
    <circle cx="7" cy="18" r="2.2" fill="#1f2937" />
    <circle cx="17" cy="10" r="2.2" fill="#1f2937" />
    <path d="M7 8.2v7.6M7 12c0-2 10 0 10-2" />
  </svg>
);

export const KaliJavaIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M6 12h10v4a5 5 0 0 1-10 0v-4z" fill="#1f2937" stroke="#f97316" strokeWidth="1.6" />
    <path d="M16 13h2a2 2 0 0 1 0 4h-2" stroke="#f97316" strokeWidth="1.6" />
    <path d="M9 8c0-1.5 1.5-2 1.5-3.5M13 8c0-1.5 1.5-2 1.5-3.5" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="5" y1="21" x2="17" y2="21" stroke="#38bdf8" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const KaliCertificatesIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <rect x="3" y="4" width="18" height="14" rx="1.5" fill="#1b2432" stroke="#3296cf" strokeWidth="1.6" />
    <line x1="6" y1="8.5" x2="14" y2="8.5" stroke="#e2e8f0" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="6" y1="12" x2="12" y2="12" stroke="#94a3b8" strokeWidth="1.4" strokeLinecap="round" />
    <circle cx="17" cy="12" r="2.6" fill="#2777ff" stroke="#93c5fd" strokeWidth="1.2" />
    <path d="M15.8 14.3L15.2 20L17 18.8L18.8 20L18.2 14.3" fill="#2777ff" />
  </svg>
);

export const KaliKrishnaStoresIcon = ({ size = 24 }) => {
  const [src, setSrc] = useState('https://krishnastores.vercel.app/favicon.ico');
  return (
    <img
      src={src}
      alt="KrishnaStores"
      width={size}
      height={size}
      onError={() => {
        if (src !== krishnaBrandLogo) setSrc(krishnaBrandLogo);
      }}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        borderRadius: '3px',
        display: 'block',
      }}
    />
  );
};
