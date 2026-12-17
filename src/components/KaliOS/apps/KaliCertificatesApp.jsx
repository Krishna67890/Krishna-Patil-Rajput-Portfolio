import React, { useState, useEffect, useCallback, useRef } from 'react';
import certificatesData from '../../Certificates/certificatesData';
import './KaliCertificatesApp.css';

const KaliCertificatesApp = () => {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(() => certificatesData[0]?.initialRotation || 0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rootRef = useRef(null);
  const activeThumbRef = useRef(null);

  const selectCert = useCallback((nextIdx) => {
    const safeIdx = ((nextIdx % certificatesData.length) + certificatesData.length) % certificatesData.length;
    setIndex(safeIdx);
    setRotation(certificatesData[safeIdx]?.initialRotation || 0);
    setZoom(1);
  }, []);

  const stepPrev = useCallback(() => {
    selectCert(index - 1);
  }, [index, selectCert]);

  const stepNext = useCallback(() => {
    selectCert(index + 1);
  }, [index, selectCert]);

  useEffect(() => {
    if (activeThumbRef.current?.scrollIntoView) {
      activeThumbRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [index]);

  const toggleFullscreen = useCallback(() => {
    const target = rootRef.current;
    if (!target) return;
    if (!document.fullscreenElement) {
      if (target.requestFullscreen) {
        target.requestFullscreen().catch(() => setIsFullscreen((f) => !f));
      } else {
        setIsFullscreen((f) => !f);
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => setIsFullscreen(false));
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement === rootRef.current));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPrev();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
      } else if (e.key === 'Escape' && isFullscreen && !document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepNext, stepPrev, isFullscreen]);

  const current = certificatesData[index] || certificatesData[0];

  return (
    <div
      ref={rootRef}
      className={`kcert-viewer-app ${isFullscreen ? 'kcert-fs' : ''}`}
      tabIndex={-1}
    >
      {/* Compact XFCE Image Viewer Toolbar */}
      <div className="kcert-toolbar">
        <div className="kcert-nav-group">
          <button type="button" onClick={stepPrev} title="Previous Certificate (Left Arrow)">
            ◀ Prev
          </button>
          <span className="kcert-counter">
            {index + 1} / {certificatesData.length}
          </span>
          <button type="button" onClick={stepNext} title="Next Certificate (Right Arrow)">
            Next ▶
          </button>
        </div>

        <select
          className="kcert-jump-select"
          value={index}
          onChange={(e) => selectCert(Number(e.target.value))}
          aria-label="Select certificate"
        >
          {certificatesData.map((cert, i) => (
            <option key={cert.title} value={i}>
              {i + 1}. {cert.title}
            </option>
          ))}
        </select>

        <div className="kcert-zoom-group">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            title="Zoom Out (-)"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Reset Zoom (0)"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
            title="Zoom In (+)"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            title="Rotate 90°"
          >
            ↻
          </button>
          <button
            type="button"
            className="primary"
            onClick={toggleFullscreen}
            title="Fullscreen Certificate View"
          >
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
        </div>
      </div>

      {/* Main Direct Certificate Image Display */}
      <div className="kcert-stage">
        <button
          type="button"
          className="kcert-side-arrow left"
          onClick={stepPrev}
          aria-label="Previous certificate"
        >
          ‹
        </button>

        <div className="kcert-canvas">
          <img
            src={current.image}
            alt={current.title}
            className="kcert-direct-img"
            style={{
              transform: `scale(${zoom}) rotate(${rotation}deg)`,
            }}
            draggable={false}
          />
        </div>

        <button
          type="button"
          className="kcert-side-arrow right"
          onClick={stepNext}
          aria-label="Next certificate"
        >
          ›
        </button>
      </div>

      {/* Scrollable Thumbnail Gallery Strip */}
      <div className="kcert-thumb-strip" role="listbox" aria-label="Certificate Thumbnails">
        {certificatesData.map((cert, i) => (
          <button
            key={cert.title}
            ref={i === index ? activeThumbRef : null}
            type="button"
            role="option"
            aria-selected={i === index}
            className={`kcert-thumb-card ${i === index ? 'active' : ''}`}
            onClick={() => selectCert(i)}
            title={`${cert.title} — ${cert.issuer}`}
          >
            <img src={cert.image} alt={cert.title} loading="lazy" draggable={false} />
            <span>{cert.title}</span>
          </button>
        ))}
      </div>

      {/* Small Certificate Title & Issuer Label */}
      <div className="kcert-statusbar">
        <div className="kcert-label">
          <strong>{current.title}</strong>
          <span className="kcert-sep">•</span>
          <span className="kcert-issuer">{current.issuer}</span>
        </div>
        <span className="kcert-hint">Arrow keys: Prev/Next • +/-: Zoom</span>
      </div>
    </div>
  );
};

export default KaliCertificatesApp;
