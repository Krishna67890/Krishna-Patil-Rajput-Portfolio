#!/bin/bash
set -e

echo "[Startup] [1/6] Inspecting PostgreSQL cluster status..."
pg_lsclusters || true

if pg_isready -h 127.0.0.1 -p 5432 &>/dev/null; then
  echo "[Startup] -> PostgreSQL is already running and ready on port 5432."
else
  echo "[Startup] -> PostgreSQL not ready. Checking for stale cluster locks..."
  if [ -f /var/lib/postgresql/*/main/postmaster.pid ] && ! pgrep -x postgres &>/dev/null; then
    echo "[Startup] -> Removing stale PostgreSQL postmaster.pid (no active postgres process found)..."
    rm -f /var/lib/postgresql/*/main/postmaster.pid || true
  fi

  service postgresql start || pg_ctlcluster 18 main start || pg_ctlcluster 17 main start || pg_ctlcluster 16 main start || true
fi

# Wait for PostgreSQL readiness with bounded timeout (15 seconds)
PG_READY=false
for i in {1..15}; do
  if pg_isready -h 127.0.0.1 -p 5432 &>/dev/null; then
    echo "[Startup] -> PostgreSQL is ready and listening on port 5432."
    PG_READY=true
    break
  fi
  sleep 1
done

if [ "$PG_READY" = false ]; then
  echo "[Startup] ERROR: PostgreSQL failed to become ready within timeout."
  pg_lsclusters || true
  service postgresql status || true
  exit 1
fi

echo "[Startup] [2/6] Starting system D-Bus daemon..."
service dbus start || dbus-daemon --system --fork || true

if [ ! -f /usr/bin/pm-is-supported ]; then
  echo -e '#!/bin/sh\nexit 1' > /usr/bin/pm-is-supported
  chmod +x /usr/bin/pm-is-supported
fi

if [ -x /usr/lib/x86_64-linux-gnu/gdk-pixbuf-2.0/gdk-pixbuf-query-loaders ]; then
  /usr/lib/x86_64-linux-gnu/gdk-pixbuf-2.0/gdk-pixbuf-query-loaders --update-cache || true
elif command -v gdk-pixbuf-query-loaders &>/dev/null; then
  gdk-pixbuf-query-loaders --update-cache || true
fi

# 1. Explicit X11 Authorization Setup for display :1
export XAUTHORITY=/tmp/.Xauthority-1
touch /tmp/.Xauthority-1
chmod 600 /tmp/.Xauthority-1
COOKIE="$(mcookie)"
xauth -f /tmp/.Xauthority-1 add :1 MIT-MAGIC-COOKIE-1 "$COOKIE"
chown krishna:krishna /tmp/.Xauthority-1 || true

echo "[Startup] [3/6] Starting Xvfb virtual frame buffer on display :1 with explicit auth..."
Xvfb :1 -screen 0 1366x768x24 -auth /tmp/.Xauthority-1 +extension RANDR +extension RENDER &
sleep 2

# Ensure krishna user has access to Xauthority
cp /tmp/.Xauthority-1 /home/krishna/.Xauthority
chown krishna:krishna /home/krishna/.Xauthority
chmod 600 /home/krishna/.Xauthority

echo "[Startup] -> Xvfb started on DISPLAY=:1 with XAUTHORITY."

# Configure krishna user environment and XFCE xfconf settings (using su krishna without - to preserve env)
export DISPLAY=:1
export XAUTHORITY=/home/krishna/.Xauthority
export XDG_RUNTIME_DIR=/tmp/xdg-runtime-krishna

su krishna -c '
  export DISPLAY=:1
  export XAUTHORITY=/home/krishna/.Xauthority
  export XDG_RUNTIME_DIR=/tmp/xdg-runtime-krishna
  export GLYCIN_SANDBOX=0
  export GDK_BACKEND=x11
  export NO_AT_BRIDGE=1

  mkdir -p $XDG_RUNTIME_DIR
  chmod 700 $XDG_RUNTIME_DIR

  mkdir -p ~/.config/xfce4/xfconf/xfce-perchannel-xml

  # xsettings theme configuration
  cat << '\''EOF'\'' > ~/.config/xfce4/xfconf/xfce-perchannel-xml/xsettings.xml
<?xml version="1.0" encoding="UTF-8"?>
<channel name="xsettings" version="1.0">
  <property name="Net" type="empty">
    <property name="IconThemeName" type="string" value="Adwaita"/>
    <property name="ThemeName" type="string" value="Default"/>
  </property>
</channel>
EOF

  # Disable xfwm4 compositing to avoid duplicate compositor warnings and crashes
  cat << '\''EOF'\'' > ~/.config/xfce4/xfconf/xfce-perchannel-xml/xfwm4.xml
<?xml version="1.0" encoding="UTF-8"?>
<channel name="xfwm4" version="1.0">
  <property name="general" type="empty">
    <property name="use_compositing" type="bool" value="false"/>
  </property>
</channel>
EOF

  # Set a visible non-black desktop background color/style so desktop is immediately distinguishable
  cat << '\''EOF'\'' > ~/.config/xfce4/xfconf/xfce-perchannel-xml/xfdesktop.xml
<?xml version="1.0" encoding="UTF-8"?>
<channel name="xfdesktop" version="1.0">
  <property name="backdrop" type="empty">
    <property name="screen0" type="empty">
      <property name="monitor0" type="empty">
        <property name="workspace0" type="empty">
          <property name="color-style" type="int" value="1"/>
          <property name="rgba1" type="array">
            <value type="double" value="0.1176"/>
            <value type="double" value="0.1608"/>
            <value type="double" value="0.2314"/>
            <value type="double" value="1.0"/>
          </property>
        </property>
      </property>
    </property>
  </property>
</channel>
EOF
'

echo "[Startup] [4/6] Starting XFCE desktop session (xfwm4, xfce4-panel, xfdesktop) on display :1..."
su krishna -c '
  export DISPLAY=:1
  export XAUTHORITY=/home/krishna/.Xauthority
  export XDG_RUNTIME_DIR=/tmp/xdg-runtime-krishna
  export GLYCIN_SANDBOX=0
  export GDK_BACKEND=x11
  export NO_AT_BRIDGE=1
  eval $(dbus-launch --sh-syntax)
  export DBUS_SESSION_BUS_ADDRESS
  export DBUS_SESSION_BUS_PID

  startxfce4 &
'
sleep 5
echo "[Startup] -> XFCE session started (Window Manager xfwm4 & XFCE panel running)."

echo "[Startup] [4.5/6] Verifying DISPLAY, XAUTHORITY, DBUS and Framebuffer rendering..."
DISPLAY=:1 XAUTHORITY=/tmp/.Xauthority-1 xauth list || true
DISPLAY=:1 XAUTHORITY=/tmp/.Xauthority-1 xdpyinfo || true
DISPLAY=:1 XAUTHORITY=/tmp/.Xauthority-1 xwd -root -silent -out /tmp/root_framebuffer.xwd && echo "[Startup] -> Framebuffer captured successfully ($(stat -c%s /tmp/root_framebuffer.xwd 2>/dev/null || echo 'unknown') bytes)." || echo "[Startup] -> Framebuffer capture pending/skipped."

echo "[Startup] [5/6] Starting x11vnc server on display :1 using explicit XAUTHORITY..."
x11vnc -display :1 -auth /tmp/.Xauthority-1 -nopw -listen 127.0.0.1 -forever -shared -bg || echo "[Startup] WARNING: x11vnc startup failed"
sleep 2

# Verify VNC port 5900 readiness
for i in {1..10}; do
  if (echo > /dev/tcp/127.0.0.1/5900) 2>/dev/null || nc -z 127.0.0.1 5900 2>/dev/null; then
    echo "[Startup] -> x11vnc listening on 127.0.0.1:5900 verified successfully."
    break
  fi
  sleep 1
done

echo "[Startup] [6/6] Starting websockify web & WebSocket server on port 6080 -> 127.0.0.1:5900..."
websockify --web=/usr/share/novnc/ 6080 127.0.0.1:5900 &
sleep 2

# Verify websockify port 6080 readiness
for i in {1..10}; do
  if (echo > /dev/tcp/127.0.0.1/6080) 2>/dev/null || nc -z 127.0.0.1 6080 2>/dev/null; then
    echo "[Startup] -> websockify listening on port 6080 verified successfully."
    break
  fi
  sleep 1
done

echo "[Startup] [Ready] Starting Express/HTTP backend gateway on 0.0.0.0:$PORT..."
exec node /opt/kali-pty/server.js
