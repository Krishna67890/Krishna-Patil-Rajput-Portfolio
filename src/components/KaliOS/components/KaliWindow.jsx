import React, { useState, useEffect } from 'react';
import './KaliWindow.css';

const KaliWindow = ({
  win,
  isActive,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onUpdateBounds,
  panelHeight = 38,
  panelPosition = 'top',
  buttonLayout = 'right',
  focusFollowsMouse = false,
  windowSnap = true,
  children,
}) => {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 768);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (win.minimized) return null;

  const effectiveMaximized = win.maximized || isMobile;

  const handleTitlePointerDown = (e) => {
    if (e.target.closest('.xfwm-controls') || effectiveMaximized) return;
    onFocus(win.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const initX = win.x;
    const initY = win.y;

    const handleMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const minTop = panelPosition === 'top' ? panelHeight : 0;
      const maxX = Math.max(0, window.innerWidth - 120);
      const maxY = Math.max(minTop, window.innerHeight - 60);
      let nextX = Math.max(-win.width + 120, Math.min(maxX, initX + dx));
      let nextY = Math.max(minTop, Math.min(maxY, initY + dy));
      if (windowSnap) {
        if (Math.abs(nextX) < 12) nextX = 0;
        if (Math.abs(nextY - minTop) < 12) nextY = minTop;
      }
      onUpdateBounds(win.id, { x: nextX, y: nextY });
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleResizePointerDown = (e, dir) => {
    e.stopPropagation();
    if (effectiveMaximized) return;
    onFocus(win.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const initX = win.x;
    const initY = win.y;
    const initW = win.width;
    const initH = win.height;
    const minW = 320;
    const minH = 220;

    const handleMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const updates = {};

      if (dir.includes('e')) {
        updates.width = Math.max(minW, Math.min(window.innerWidth - initX, initW + dx));
      }
      if (dir.includes('s')) {
        updates.height = Math.max(minH, Math.min(window.innerHeight - initY, initH + dy));
      }
      if (dir.includes('w')) {
        const nextW = Math.max(minW, initW - dx);
        const appliedDx = initW - nextW;
        updates.width = nextW;
        updates.x = Math.max(0, initX + appliedDx);
      }
      if (dir.includes('n')) {
        const nextH = Math.max(minH, initH - dy);
        const appliedDy = initH - nextH;
        const clampedY = Math.max(29, initY + appliedDy);
        updates.y = clampedY;
        updates.height = initH - (clampedY - initY);
      }

      onUpdateBounds(win.id, updates);
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const style = effectiveMaximized
    ? {
        left: 0,
        top: panelPosition === 'top' ? panelHeight : 0,
        width: '100%',
        height: `calc(100% - ${panelHeight}px)`,
        zIndex: win.zIndex,
      }
    : {
        left: win.x,
        top: win.y,
        width: win.width,
        height: win.height,
        zIndex: win.zIndex,
      };

  return (
    <div
      className={`xfwm-window ${isActive ? 'active' : ''} ${effectiveMaximized ? 'maximized' : ''}`}
      style={style}
      onPointerDown={() => onFocus(win.id)}
      onMouseEnter={() => { if (focusFollowsMouse) onFocus(win.id); }}
      role="dialog"
      aria-label={win.title}
    >
      <div
        className={`xfwm-titlebar ${buttonLayout === 'left' ? 'btns-left' : ''}`}
        onPointerDown={handleTitlePointerDown}
        onDoubleClick={() => !isMobile && onToggleMaximize(win.id)}
      >
        <div className="xfwm-title-left">
          <span className="xfwm-icon">{win.icon}</span>
          <span className="xfwm-title-text">{win.title}</span>
        </div>
        <div className="xfwm-controls">
          <button
            type="button"
            className="xfwm-btn minimize"
            onClick={(e) => {
              e.stopPropagation();
              onMinimize(win.id);
            }}
            title="Minimize"
            aria-label="Minimize window"
          >
            _
          </button>
          {!isMobile && (
            <button
              type="button"
              className="xfwm-btn maximize"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMaximize(win.id);
              }}
              title={win.maximized ? 'Unmaximize' : 'Maximize'}
              aria-label="Maximize or restore window"
            >
              {win.maximized ? '❐' : '□'}
            </button>
          )}
          <button
            type="button"
            className="xfwm-btn close"
            onClick={(e) => {
              e.stopPropagation();
              onClose(win.id);
            }}
            title="Close"
            aria-label="Close window"
          >
            ×
          </button>
        </div>
      </div>

      <div className="xfwm-body">{children}</div>

      {!effectiveMaximized && (
        <>
          <div className="xfwm-resize n" onPointerDown={(e) => handleResizePointerDown(e, 'n')} />
          <div className="xfwm-resize s" onPointerDown={(e) => handleResizePointerDown(e, 's')} />
          <div className="xfwm-resize e" onPointerDown={(e) => handleResizePointerDown(e, 'e')} />
          <div className="xfwm-resize w" onPointerDown={(e) => handleResizePointerDown(e, 'w')} />
          <div className="xfwm-resize nw" onPointerDown={(e) => handleResizePointerDown(e, 'nw')} />
          <div className="xfwm-resize ne" onPointerDown={(e) => handleResizePointerDown(e, 'ne')} />
          <div className="xfwm-resize sw" onPointerDown={(e) => handleResizePointerDown(e, 'sw')} />
          <div className="xfwm-resize se" onPointerDown={(e) => handleResizePointerDown(e, 'se')} />
        </>
      )}
    </div>
  );
};

export default KaliWindow;
