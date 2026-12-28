#!/bin/sh
# Removes ExplainKit from a Mac or Linux. Your videos stay.   sh ~/.explainkit/uninstall.sh
# It deletes only what the installer made, by name: whatever else is in the folder is left there.
set -u
HOME=${HOME:?}
ROOT=${EXPLAINKIT_DIR:-$HOME/.explainkit}
KEPT=$(sed -n 's/^ "home": "\(.*\)",*$/\1/p' "$ROOT/install.json" 2>/dev/null) # when it was installed with another place for the videos
VIDEOS=${EXPLAINKIT_HOME:-${KEPT:-$HOME/ExplainKit}}

main() {
  case "$ROOT" in /*/*) ;; *) printf '\n  %s is not a place where ExplainKit can be.\n\n' "$ROOT" >&2; exit 1 ;; esac
  if ! grep -q '"app": *"explainkit"' "$ROOT/install.json" 2>/dev/null; then
    printf '\n  ExplainKit is not installed in %s\n\n' "$ROOT" >&2; exit 1
  fi
  printf '\n  Closing ExplainKit\n'
  if [ -f "$ROOT/open.sh" ] && [ -f "$ROOT/launch.mjs" ]; then sh "$ROOT/open.sh" --stop </dev/null; fi
  printf '  Removing the program\n'
  case "$(uname -s)" in
    Darwin)
      APP="$HOME/Applications/ExplainKit.app"
      if grep -q local.explainkit.app "$APP/Contents/Info.plist" 2>/dev/null; then rm -rf "${HOME:?}/Applications/ExplainKit.app"; fi ;;
    *)
      MENU=${XDG_DATA_HOME:-$HOME/.local/share}/applications
      rm -f "${MENU:?}/explainkit.desktop" ;;
  esac
  for ONE in versions runtime browsers voice downloads cache run log backup icons; do rm -rf "${ROOT:?}/${ONE:?}"; done
  for ONE in current.json went-back.json launch.mjs open.sh uninstall.ps1 uninstall.sh install.json; do rm -f "${ROOT:?}/${ONE:?}"; done
  rmdir "$ROOT" 2>/dev/null || printf '  %s has other files that are not ours, so the folder stays\n' "$ROOT"
  # the settings can hold a key, so they go; the videos are yours, so they stay
  if [ -d "$VIDEOS" ]; then
    for ONE in settings.json brain-usage.json .running; do rm -f "${VIDEOS:?}/${ONE:?}"; done
    if [ -d "$VIDEOS/videos" ] && [ -n "$(ls -A "$VIDEOS/videos" 2>/dev/null)" ]; then
      printf '  Your videos are still in %s\n' "$VIDEOS/videos"
    else
      rmdir "$VIDEOS/videos" "$VIDEOS" 2>/dev/null
    fi
  fi
  printf '\n  ExplainKit is gone. Your settings and your key were deleted from this computer.\n\n'
}
main "$@"
