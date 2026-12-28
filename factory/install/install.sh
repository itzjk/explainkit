#!/bin/sh
# ExplainKit installer for Mac and Linux.
#
#   curl -fsSL <address>/install.sh | sh
#
# What it does: puts everything in ~/.explainkit (nothing outside your own folder, no administrator password),
# makes an icon called ExplainKit and opens it. It uses the Node and ffmpeg you already have if they are good enough,
# and gets the official ones, with their checksum compared, if not.
# Paste it again to repair or update. If it was cut, paste it again: it goes on from there.
# To remove it:  sh ~/.explainkit/uninstall.sh   (your videos stay in ~/ExplainKit)
#
#   sh install.sh --dry-run    only says what it would do          --no-open   does not open the page at the end
#   EXPLAINKIT_SOURCE=...      another address, or a folder of this computer
#   EXPLAINKIT_DIR=...         another place for the program
set -u

# These three lines are filled in when a version is made (install/make-release.mjs).
ADDRESS='@ADDRESS@'
SETUP='@SETUP@'
SETUP_SHA256='@SETUP_SHA256@'

NODE_VERSION=24.24.0
HOME=${HOME:?This account has no folder of its own}
SOURCE=${EXPLAINKIT_SOURCE:-$ADDRESS}
ROOT=${EXPLAINKIT_DIR:-$HOME/.explainkit}
LOCK=

say() { printf '%s\n' "$*"; }
step() { printf '  %s/7  %s\n' "$1" "$2"; }
stop() { printf '\n  %s\n\n' "$*" >&2; unlock; exit 1; }
unlock() { if [ -n "$LOCK" ]; then rm -f "${LOCK:?}/pid"; rmdir "$LOCK" 2>/dev/null; LOCK=; fi; }
have() { command -v "$1" >/dev/null 2>&1; }

# a number is not enough to know a program: after a power cut another one can have the same number. The hour it began tells them apart
who_is() { BEGAN=$(LC_ALL=C ps -o lstart= -p "$1" 2>/dev/null); [ -n "$BEGAN" ] && printf '%s %s\n' "$1" "$BEGAN"; }

checksum() {
  if have sha256sum; then sha256sum "$1"; elif have shasum; then shasum -a 256 "$1"; else openssl dgst -sha256 -r "$1"; fi | cut -d ' ' -f 1
}

# fetch <address or folder> <name> <file> <sha256>: goes on from where it was cut, and only a file with the right checksum gets its name
fetch() {
  TO=${3:?}
  if [ -f "$TO" ] && [ "$(checksum "$TO")" = "$4" ]; then return 0; fi
  rm -f "${TO:?}"
  case "$1" in
    *://*) ;;
    *)
      [ -f "$1/$2" ] || return 1
      cp "$1/$2" "$TO.part" || return 1
      if [ "$(checksum "$TO.part")" = "$4" ]; then mv "$TO.part" "$TO"; return 0; fi
      rm -f "${TO:?}.part"; return 1 ;;
  esac
  if [ -t 2 ] && [ "${5:-}" = big ]; then BAR=--progress-bar; else BAR=-sS; fi
  TRY=0
  while [ "$TRY" -lt 6 ]; do
    if [ -s "$TO.part" ] && [ "$(checksum "$TO.part")" = "$4" ]; then mv "$TO.part" "$TO"; return 0; fi
    if have curl; then curl -fL "$BAR" --connect-timeout 20 --speed-limit 500 --speed-time 30 -C - -o "$TO.part" "${1%/}/$2" </dev/null
    else wget -q -c -T 30 -t 1 -O "$TO.part" "${1%/}/$2" </dev/null; fi
    CODE=$?
    if [ -s "$TO.part" ] && [ "$(checksum "$TO.part")" = "$4" ]; then mv "$TO.part" "$TO"; return 0; fi
    if [ "$CODE" -eq 0 ] || [ "$CODE" -eq 33 ]; then rm -f "${TO:?}.part"; fi # it arrived whole and it is another file: start clean
    if [ "$CODE" -eq 23 ]; then stop 'The disk is full. Make some room and paste the line again.'; fi
    TRY=$((TRY + 1)); sleep "$TRY"
  done
  return 1
}

# version 20 or newer, made for this processor, and with npm. An old Node cannot even read the file, and that is a no
good_node() {
  [ -n "$1" ] && [ -x "$1" ] && "$1" "$2" --check-node --arch "$CPU" </dev/null >/dev/null 2>&1
}

main() {
  DRY=; OPEN=
  for ARG in "$@"; do
    case "$ARG" in
      --dry-run) DRY=1 ;;
      --no-open) OPEN=--no-open ;;
      *) stop "I do not know \"$ARG\". There are two: --dry-run and --no-open." ;;
    esac
  done

  say ''
  say '  ExplainKit: write a message, get a cartoon.'
  say ''
  step 1 'Looking at this computer'
  [ -d "$HOME" ] || stop 'This account has no folder of its own, so there is no place to put it.'
  [ -z "${SUDO_USER:-}" ] || stop 'Paste it without "sudo": it does not need an administrator.'
  case "$ROOT" in /*/*) ;; *) stop "$ROOT is not a good place for the program." ;; esac
  case "$(uname -s)" in
    Darwin) OS=darwin; WHAT=Mac ;;
    Linux) OS=linux; WHAT=Linux ;;
    *) stop 'This installer is for Mac and Linux. On Windows use the PowerShell line.' ;;
  esac
  case "$(uname -m)" in
    arm64|aarch64) CPU=arm64 ;;
    x86_64|amd64) CPU=x64 ;;
    *) stop "This processor ($(uname -m)) is not supported." ;;
  esac
  if [ "$OS" = darwin ]; then
    if [ "$(sysctl -n sysctl.proc_translated 2>/dev/null)" = 1 ]; then CPU=arm64; fi # a terminal opened with Rosetta says the wrong thing
    MACOS=$(sw_vers -productVersion 2>/dev/null); MAJOR=${MACOS%%.*}
    [ "${MAJOR:-0}" -ge 14 ] 2>/dev/null || stop "It needs macOS 14 or newer and this is ${MACOS:-an unknown version}."
    WHAT="Mac with macOS $MACOS"
  elif ls /lib/ld-musl-* >/dev/null 2>&1 && ! ls /lib/ld-linux* /lib64/ld-linux* >/dev/null 2>&1; then
    stop 'This Linux (musl, such as Alpine) cannot run the drawing browser. Use Ubuntu, Debian, Fedora or another common one.'
  fi
  have curl || have wget || stop 'It needs "curl" or "wget". Install one of them from your software store.'
  have tar || stop 'It needs "tar". Install it from your software store.'
  have sha256sum || have shasum || have openssl || stop 'It needs a program to compare checksums: sha256sum, shasum or openssl.'
  case "$SOURCE" in
    @*) stop 'This copy of the installer has no download address yet. Give one: EXPLAINKIT_SOURCE=<address or folder>' ;;
    https://*|http://127.0.0.1*|http://localhost*) ;;
    *://*) stop 'The download address has to start with https://' ;;
    *) FOLDER=$(cd "$SOURCE" 2>/dev/null && pwd) || stop "The folder $SOURCE does not exist."; SOURCE=$FOLDER ;;
  esac
  say "       $WHAT, $CPU"

  if [ -n "$DRY" ]; then
    SEEN=$(command -v node 2>/dev/null); if [ -n "$SEEN" ]; then SEEN="$SEEN, $("$SEEN" --version 2>/dev/null)"; fi
    FF=$(command -v ffmpeg 2>/dev/null)
    say ''
    say '  This is only a rehearsal. Nothing was downloaded, written or opened. It would:'
    say "  2/7  use Node 20 or newer (found: ${SEEN:-none}), or else get node-v$NODE_VERSION-$OS-$CPU.tar.gz from nodejs.org"
    say "  3/7  use ffmpeg with H.264 (found: ${FF:-none}), or else get it from its usual builders"
    say "  4/7  get ExplainKit from $SOURCE"
    say '  5/7  get the drawing tools (npm: playwright and three)'
    say '  6/7  get the browser that draws the pictures (about 120 MB)'
    if [ "$OS" = darwin ]; then say "  7/7  make $HOME/Applications/ExplainKit.app"; else say "  7/7  make ${XDG_DATA_HOME:-$HOME/.local/share}/applications/explainkit.desktop"; fi
    say '       and open http://127.0.0.1:4317'
    say "  Program: $ROOT     Videos: ${EXPLAINKIT_HOME:-$HOME/ExplainKit}"
    say ''
    return 0
  fi

  umask 077
  mkdir -p "$ROOT/downloads" "$ROOT/run" || stop "I cannot write in $ROOT."
  # one installer at a time
  if ! mkdir "$ROOT/run/installing" 2>/dev/null; then
    OLD=$(cat "$ROOT/run/installing/pid" 2>/dev/null)
    if [ -n "$OLD" ] && [ "$(who_is "${OLD%% *}")" = "$OLD" ]; then stop 'It is already being installed in another window. Let that one finish.'; fi
  fi
  LOCK="$ROOT/run/installing"; who_is $$ >"$LOCK/pid"
  trap 'say ""; say "  Stopped. Paste the same line again and it goes on from here."; unlock; exit 130' INT TERM HUP

  fetch "$SOURCE" "$SETUP" "$ROOT/downloads/$SETUP" "$SETUP_SHA256" || stop 'I could not get the installer files. Check the internet connection, wait a minute and paste the line again.'

  NODE=
  for ONE in "$ROOT/runtime/node/bin/node" "$(command -v node 2>/dev/null)"; do
    if good_node "$ONE" "$ROOT/downloads/$SETUP"; then NODE=$ONE; break; fi
  done
  step 2 'Getting Node, the engine'
  if [ -n "$NODE" ]; then
    say "       the one on this computer is good ($("$NODE" --version))"
  else
    case "$OS-$CPU" in
      darwin-arm64) SUM=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14 ;;
      darwin-x64) SUM=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272 ;;
      linux-arm64) SUM=b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8 ;;
      *) SUM=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937 ;;
    esac
    NAME="node-v$NODE_VERSION-$OS-$CPU"; FILE="$ROOT/downloads/$NAME.tar.gz"
    { [ -n "${EXPLAINKIT_MIRROR:-}" ] && fetch "$EXPLAINKIT_MIRROR" "$NAME.tar.gz" "$FILE" "$SUM" big; } ||
      fetch "https://nodejs.org/dist/v$NODE_VERSION" "$NAME.tar.gz" "$FILE" "$SUM" big ||
      stop 'Node did not arrive whole. Paste the line again when the internet is back: it goes on from here.'
    mkdir -p "$ROOT/runtime"
    rm -rf "${ROOT:?}/runtime/node.new"
    mkdir "$ROOT/runtime/node.new" && tar -xzf "$FILE" -C "$ROOT/runtime/node.new" --strip-components 1 || stop 'Node could not be opened. Is the disk full?'
    good_node "$ROOT/runtime/node.new/bin/node" "$ROOT/downloads/$SETUP" || stop 'The official Node does not start on this system. Install Node 20 or newer yourself and paste the line again.'
    rm -rf "${ROOT:?}/runtime/node"
    mv "$ROOT/runtime/node.new" "$ROOT/runtime/node" || stop "I cannot write in $ROOT."
    rm -f "${FILE:?}"
    NODE="$ROOT/runtime/node/bin/node"; say "       ready ($("$NODE" --version))"
  fi

  PATH="$(dirname "$NODE"):$PATH" EXPLAINKIT_DIR="$ROOT" NODE_USE_ENV_PROXY=1 "$NODE" "$ROOT/downloads/$SETUP" --source "$SOURCE" --first 3 $OPEN </dev/null
  CODE=$?
  unlock
  return "$CODE"
}

# The whole file has to arrive before anything runs.
main "$@"
