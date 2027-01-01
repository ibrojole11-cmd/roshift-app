#!/bin/bash
# Tries vfx-gen in the real Roblox Studio on a Mac, without releasing anything. Start it with the one line in real-studio.js.
# Everything goes into ~/roshift-vfx-test. Your chats, settings and the installed Roshift app stay as they are.
main() {
  set -u; DIR="$HOME/roshift-vfx-test"; PORT="${PORT:-4780}"; BRANCH=vfx-gen; NODE=""
  say() { printf '\n%s\n' "$1"; }
  for a in "/Applications/Roshift.app" "$HOME/Applications/Roshift.app"; do [ -x "$a/Contents/MacOS/Roshift" ] && NODE="$a/Contents/MacOS/Roshift" && break; done
  [ -z "$NODE" ] && NODE="$(command -v node || true)"; [ -n "${ROSHIFT_NODE:-}" ] && NODE="$ROSHIFT_NODE"
  [ -z "$NODE" ] && { say "I can't find Roshift in your Applications folder. Put it there, then run this again."; return 1; }
  export ELECTRON_RUN_AS_NODE=1; mkdir -p "$DIR/home" || return 1
  if [ -n "${ROSHIFT_FROM:-}" ]; then APP="$ROSHIFT_FROM"; else
    say "1. Getting the new version (not released yet) ..."; rm -rf "$DIR/app"; mkdir -p "$DIR/app"
    curl -fsSL "https://codeload.github.com/ibrojole11-cmd/roshift-app/tar.gz/refs/heads/$BRANCH" -o "$DIR/app.tgz" && tar -xzf "$DIR/app.tgz" -C "$DIR/app" --strip-components 1 || { say "The download didn't work. Check the internet and run this again."; return 1; }; rm -f "$DIR/app.tgz"; APP="$DIR/app"
  fi
  if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then say "2. Roshift is still open. Close it with Command + Q. I'm waiting ..."; for _ in $(seq 300); do (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null || break; sleep 1; done; fi
  if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then say "Roshift is still open, so I stopped. Close it with Command + Q, then run this again."; return 1; fi
  (cd "$APP/content" && ROSHIFT_HOME="$DIR/home" PORT="$PORT" exec "$NODE" server.js) > "$DIR/server.log" 2>&1 < /dev/null & SERVER=$!
  trap 'kill $SERVER 2>/dev/null' EXIT; trap 'exit 130' INT TERM
  OUT="$DIR" PORT="$PORT" "$NODE" "$APP/test/real-studio.js" < /dev/null; local end=$?
  [ -f "$DIR/result.html" ] && [ -z "${ROSHIFT_QUIET:-}" ] && command -v open > /dev/null && open "$DIR/result.html"
  return $end
}
main
