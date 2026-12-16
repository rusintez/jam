export const desktopSetupService = "shell-desktop-setup";

export const desktopBootstrapScript = String.raw`#!/bin/sh
set -u
export HOME=/home/sprite
dir=/home/sprite/shell-desktop
home=/home/sprite
mkdir -p "$dir" "$home/computer" "$home/.vnc"
exec >> "$dir/setup.log" 2>&1
echo "[shell] desktop bootstrap $(date -u +%Y-%m-%dT%H:%M:%SZ)"
if [ -f "$dir/ready" ]; then sleep 300; exit 0; fi
rm -f "$dir/failed"
KASM_USER="$KASM_USER"
KASM_PASSWORD="$KASM_PASSWORD"
[ -n "$KASM_USER" ] || KASM_USER=shell
fail() { echo "[shell] ERROR: $1"; echo "$1" > "$dir/failed"; sleep 300; exit 1; }
if [ -z "$KASM_PASSWORD" ]; then fail "missing desktop password"; fi

cat > "$home/.vnc/kasmvnc.yaml" <<'EOF'
desktop:
  resolution:
    width: 1280
    height: 800
  allow_resize: false
  pixel_depth: 24
network:
  protocol: http
  interface: 0.0.0.0
  websocket_port: 8080
  use_ipv4: true
  use_ipv6: false
  ssl:
    pem_certificate: /home/sprite/.vnc/self.crt
    pem_key: /home/sprite/.vnc/self.key
    require_ssl: false
runtime_configuration:
  allow_client_to_override_kasm_server_settings: true
security:
  brute_force_protection:
    blacklist_threshold: 100
    blacklist_timeout: 1
EOF

cat > "$home/computer/kasmvnc.sh" <<'EOF'
#!/bin/bash
export HOME=/home/sprite
export DISPLAY=:1
pkill -f 'Xvnc :1' 2>/dev/null || true
sleep 1
rm -f /tmp/.X1-lock
rm -f /tmp/.X11-unix/X1
exec kasmvncserver :1 -geometry 1280x800 -depth 24 -fg >/home/sprite/.vnc/kasmvnc.log 2>&1
EOF

cat > "$home/.vnc/xstartup" <<'EOF'
#!/bin/bash
export HOME=/home/sprite
wallpaper=/home/sprite/computer/background.png
openbox >/tmp/openbox.log 2>&1 &
if [ -f "$wallpaper" ]; then feh --bg-fill "$wallpaper" >/tmp/feh.log 2>&1 & fi
if command -v xterm >/dev/null 2>&1; then xterm >/tmp/xterm.log 2>&1 & fi
wait
EOF

cat > "$home/computer/dbus-svc.sh" <<'EOF'
#!/bin/sh
export HOME=/home/sprite
mkdir -p /home/sprite/computer
rm -f /home/sprite/computer/dbus.sock
exec dbus-daemon --session --nofork --address=unix:path=/home/sprite/computer/dbus.sock
EOF

cat > "$home/computer/chrome.sh" <<'EOF'
#!/bin/bash
export HOME=/home/sprite
exec google-chrome-stable \
  --no-first-run --no-default-browser-check --no-default-apps \
  --password-store=basic --disable-extensions --disable-sync --disable-spell-check \
  --disable-breakpad --metrics-recording-only --no-pings --mute-audio \
  --remote-debugging-port=9222 --remote-debugging-address=127.0.0.1 \
  --user-data-dir=/home/sprite/computer/profile \
  --window-size=1080,660 --window-position=180,70
EOF

cat > "$home/computer/chrome-svc.sh" <<'EOF'
#!/bin/bash
export HOME=/home/sprite
export DISPLAY=:1
place_window() {
  for _ in $(seq 1 60); do
    if xdotool search --onlyvisible --class google-chrome >/dev/null 2>&1; then
      xdotool search --onlyvisible --class google-chrome windowsize 1080 660 windowmove 180 70 >/dev/null 2>&1
      return
    fi
    sleep 1
  done
}
while true; do
  /home/sprite/computer/chrome.sh >>/home/sprite/.chrome.log 2>&1 &
  chrome_pid=$!
  place_window
  wait "$chrome_pid"
  sleep 3
done
EOF
chmod 644 "$home/.vnc/kasmvnc.yaml"
chmod 755 "$home/computer/kasmvnc.sh" "$home/.vnc/xstartup" "$home/computer/dbus-svc.sh" "$home/computer/chrome.sh" "$home/computer/chrome-svc.sh"

export DEBIAN_FRONTEND=noninteractive
if [ ! -f "$dir/apt.updated" ]; then
  sudo apt-get update -qq || fail "apt update failed"
  touch "$dir/apt.updated"
fi
sudo apt-get install -y --no-install-recommends \
  ca-certificates curl openssl fontconfig fonts-liberation fonts-dejavu \
  fonts-noto-color-emoji openbox feh imagemagick xdotool dbus dbus-x11 xterm \
  || fail "base packages failed"

if ! command -v google-chrome-stable >/dev/null 2>&1; then
  echo "[shell] installing Chrome"
  curl -fsSL "https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb" -o /tmp/chrome.deb \
    || fail "Chrome download failed"
  sudo apt-get install -y /tmp/chrome.deb || fail "Chrome install failed"
  rm -f /tmp/chrome.deb
fi

if ! command -v kasmvncserver >/dev/null 2>&1; then
  echo "[shell] installing KasmVNC"
  curl -fsSL -o /tmp/kasmvnc.deb \
    "https://github.com/kasmtech/KasmVNC/releases/download/v1.5.0/kasmvncserver_noble_1.5.0_amd64.deb" \
    || fail "KasmVNC download failed"
  sudo apt-get install -y /tmp/kasmvnc.deb || fail "KasmVNC install failed"
  rm -f /tmp/kasmvnc.deb
fi

if [ ! -f "$home/.vnc/self.crt" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 3650 \
    -keyout "$home/.vnc/self.key" -out "$home/.vnc/self.crt" \
    -subj "/CN=kasmvnc" >/dev/null 2>&1 || fail "TLS cert failed"
fi
touch "$home/.vnc/.de-was-selected"
printf '%s\n%s\n' "$KASM_PASSWORD" "$KASM_PASSWORD" | kasmvncpasswd -u "$KASM_USER" -w \
  || fail "KasmVNC credential setup failed"

magick="$(command -v magick || command -v convert || true)"
if [ -n "$magick" ]; then
  "$magick" -size 1280x800 radial-gradient:"#27272a-#18181b" \
    -gravity southeast -font DejaVu-Sans -pointsize 120 \
    -fill 'rgba(255,255,255,0.18)' -annotate +64+44 'Shell' \
    "$home/computer/background.png" 2>/dev/null \
    || "$magick" -size 1280x800 radial-gradient:"#27272a-#18181b" "$home/computer/background.png" \
    || true
fi

echo "[shell] configuring services"
for svc in computer-chrome kasmvnc dbus; do
  sprite-env services stop "$svc" >/dev/null 2>&1 || true
  sprite-env services delete "$svc" >/dev/null 2>&1 || true
done
rm -f /tmp/.X1-lock /tmp/.X11-unix/X1
sprite-env services create dbus --cmd "$home/computer/dbus-svc.sh" --duration 5s \
  || fail "dbus service failed"
DBUS_SESSION_BUS_ADDRESS="unix:path=$home/computer/dbus.sock" \
  dbus-send --session --print-reply --dest=org.a11y.Bus /org/a11y/bus org.a11y.Bus.GetAddress >/dev/null 2>&1 || true
sprite-env services create kasmvnc --cmd "$home/computer/kasmvnc.sh" --http-port 8080 --duration 5s \
  || fail "KasmVNC service failed"
sprite-env services create computer-chrome --cmd "$home/computer/chrome-svc.sh" \
  --needs dbus,kasmvnc \
  --env "DISPLAY=:1,DBUS_SESSION_BUS_ADDRESS=unix:path=$home/computer/dbus.sock" \
  --duration 5s || fail "Chrome service failed"

echo ready > "$dir/ready"
echo "[shell] desktop ready"
sleep 300
`;
