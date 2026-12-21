#!/usr/bin/env bash
# opencode-live — codespace bootstrap
# Usage: setup.sh [install|start|all]   (default: all)
#   install — install opencode, ttyd, filebrowser (+ python3 for the status server)
#   start   — make sure all three services are running and status is fresh
# Runs from the repo root (postCreateCommand / postStartCommand). Idempotent.
set -uo pipefail

MODE="${1:-all}"
WORKDIR="$(pwd)"
LOG_DIR="$HOME/.opencode-live"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/setup.log"
touch "$LOG"
# Mirror logs into the workspace so the status server (:8081) can serve them
# for remote debugging: https://<codespace>-8081.app.github.dev/setup.log
for f in setup ttyd filebrowser status; do
  ln -sf "$LOG_DIR/$f.log" "$WORKDIR/$f.log" 2>/dev/null || true
done

log() { echo "[$(date -u +%FT%TZ)] $*" >>"$LOG"; }
log "=== setup [$MODE] start ==="

# ---------------------------------------------------------------- installers

ensure_python3() {
  command -v python3 >/dev/null 2>&1 && return 0
  log "installing python3 (status server)"
  sudo apt-get update -qq >>"$LOG" 2>&1 &&
    sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 >>"$LOG" 2>&1 &&
    log "python3 installed" || log "WARN: python3 install failed (status server disabled)"
}

ensure_ttyd() {
  command -v ttyd >/dev/null 2>&1 && return 0
  local arch
  case "$(uname -m)" in
    x86_64) arch="x86_64" ;;
    aarch64 | arm64) arch="aarch64" ;;
    *) arch="$(uname -m)" ;;
  esac
  log "installing ttyd (${arch})"
  curl -fsSL "https://github.com/tsl0922/ttyd/releases/latest/download/ttyd.${arch}" -o /tmp/ttyd &&
    sudo install -m 0755 /tmp/ttyd /usr/local/bin/ttyd &&
    log "ttyd installed: $(ttyd --version 2>/dev/null | head -1)" ||
    log "WARN: ttyd install failed"
}

ensure_filebrowser() {
  command -v filebrowser >/dev/null 2>&1 && return 0
  local arch tmp
  case "$(uname -m)" in
    x86_64) arch="amd64" ;;
    aarch64 | arm64) arch="arm64" ;;
    *) arch="amd64" ;;
  esac
  tmp="$(mktemp -d)"
  log "installing filebrowser (${arch})"
  curl -fsSL "https://github.com/filebrowser/filebrowser/releases/latest/download/linux-${arch}-filebrowser.tar.gz" -o "$tmp/fb.tgz" &&
    tar -xzf "$tmp/fb.tgz" -C "$tmp" &&
    sudo install -m 0755 "$tmp/filebrowser" /usr/local/bin/filebrowser &&
    rm -rf "$tmp" &&
    log "filebrowser installed: $(filebrowser version 2>/dev/null | head -1)" ||
    log "WARN: filebrowser install failed"
}

ensure_opencode() {
  if [ -x "$HOME/.opencode/bin/opencode" ]; then
    [ -x /usr/local/bin/opencode ] || sudo ln -sf "$HOME/.opencode/bin/opencode" /usr/local/bin/opencode 2>>"$LOG" || true
    return 0
  fi
  log "installing opencode"
  curl -fsSL https://opencode.ai/install | bash >>"$LOG" 2>&1 ||
    log "WARN: opencode installer failed"
  if [ -x "$HOME/.opencode/bin/opencode" ]; then
    sudo ln -sf "$HOME/.opencode/bin/opencode" /usr/local/bin/opencode 2>>"$LOG" || true
    log "opencode installed: $("$HOME/.opencode/bin/opencode" --version 2>&1 | head -1)"
  else
    log "WARN: opencode binary not found after install"
  fi
}

# ----------------------------------------------------------------- services

start_ttyd() {
  curl -sf -m 3 -o /dev/null http://127.0.0.1:7681/ && return 0
  log "starting ttyd (writable terminal on :7681)"
  nohup ttyd -W -p 7681 -t fontSize=13 -t 'theme={"background":"#0a192f"}' bash -l \
    >>"$LOG_DIR/ttyd.log" 2>&1 &
}

start_filebrowser() {
  curl -sf -m 3 -o /dev/null http://127.0.0.1:8080/ && return 0
  log "starting filebrowser (files on :8080)"
  nohup filebrowser -a 0.0.0.0 -p 8080 -r / --noauth -d "$HOME/.filebrowser.db" \
    >>"$LOG_DIR/filebrowser.log" 2>&1 &
}

start_status() {
  command -v python3 >/dev/null 2>&1 || return 0
  curl -sf -m 3 -o /dev/null http://127.0.0.1:8081/status.json && return 0
  log "starting status server on :8081"
  nohup python3 "$WORKDIR/.devcontainer/status_server.py" \
    >>"$LOG_DIR/status.log" 2>&1 &
}

# -------------------------------------------------------------------- main

case "$MODE" in
  install)
    ensure_ttyd
    ensure_filebrowser
    ensure_opencode
    ensure_python3
    start_ttyd
    start_filebrowser
    start_status
    ;;
  start)
    command -v ttyd >/dev/null 2>&1 || ensure_ttyd
    command -v filebrowser >/dev/null 2>&1 || ensure_filebrowser
    [ -x "$HOME/.opencode/bin/opencode" ] || ensure_opencode
    command -v python3 >/dev/null 2>&1 || ensure_python3
    start_ttyd
    start_filebrowser
    start_status
    ;;
  *)
    ensure_ttyd
    ensure_filebrowser
    ensure_opencode
    ensure_python3
    start_ttyd
    start_filebrowser
    start_status
    ;;
esac

log "=== setup [$MODE] done ==="
