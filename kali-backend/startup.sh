#!/bin/bash
set -e

echo "[Startup] Starting PostgreSQL service..."
service postgresql start || true

echo "[Startup] Starting Xvfb virtual frame buffer on display :1..."
Xvfb :1 -screen 0 1366x768x24 &
sleep 2

echo "[Startup] Starting XFCE desktop session as user 'krishna'..."
DISPLAY=:1 su - krishna -c 'export DISPLAY=:1; startxfce4 &'
sleep 3

echo "[Startup] Starting x11vnc server on display :1 (listening on 127.0.0.1:5900)..."
x11vnc -display :1 -nopw -listen 127.0.0.1 -forever -shared -bg
sleep 2

# Verify VNC port 5900 readiness
echo "[Startup] Verifying internal VNC port 5900..."
for i in {1..10}; do
  if (echo > /dev/tcp/127.0.0.1/5900) 2>/dev/null || nc -z 127.0.0.1 5900 2>/dev/null; then
    echo "[Startup] VNC server is listening on port 5900 successfully."
    break
  fi
  echo "[Startup] Waiting for VNC server on port 5900... ($i/10)"
  sleep 1
done

echo "[Startup] Starting websockify web & WebSocket server on port 6080 -> 127.0.0.1:5900..."
websockify --web=/usr/share/novnc/ 6080 127.0.0.1:5900 &
sleep 2

# Verify websockify port 6080 readiness
echo "[Startup] Verifying internal websockify port 6080..."
for i in {1..10}; do
  if (echo > /dev/tcp/127.0.0.1/6080) 2>/dev/null || nc -z 127.0.0.1 6080 2>/dev/null; then
    echo "[Startup] Websockify is listening on port 6080 successfully."
    break
  fi
  echo "[Startup] Waiting for websockify on port 6080... ($i/10)"
  sleep 1
done

echo "[Startup] Starting Kali PTY & Java Gateway & noVNC proxy server..."
exec node /opt/kali-pty/server.js
