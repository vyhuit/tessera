#!/usr/bin/env bash
# Release Tessera to the static server — one command, with gates and rollback.
#   bash scripts/release.sh            build + checks + visual tests → www/releases/<version> → point /v<major>/ → smoke
#   bash scripts/release.sh status     released versions and where each /vN points
#   bash scripts/release.sh rollback 1.0.0   point /v1/ back to an older version (every app on /v1/ gets it at once)
#   Tests run on pc-n100 via scripts/test-n100.sh (pinned Playwright image, HO-132); LOCAL_TESTS=1 runs them on this machine.
#   SKIP_VISUAL=1 …                    skip visual tests (only when the build machine is down — record why)
# Env: TESSERA_WWW (default /srv/tessera/www), TESSERA_SMOKE_URL (default http://127.0.0.1:8796)
set -euo pipefail
cd "$(dirname "$0")/.."
WWW="${TESSERA_WWW:-/srv/tessera/www}"
SMOKE="${TESSERA_SMOKE_URL:-http://127.0.0.1:8796}"
VER="$(node -p 'require("./package.json").version')"
MAJOR="${VER%%.*}"
say() { printf '\033[1m▸ %s\033[0m\n' "$*"; }
die() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

link() { # link <major> <version>: atomic symlink swap
  ln -sfn "releases/$2" "$WWW/.v$1.tmp" && mv -T "$WWW/.v$1.tmp" "$WWW/v$1"
}
smoke() {
  local v; v="$(curl -fsS "$SMOKE/v$1/tessera.css")" || die "smoke: could not fetch $SMOKE/v$1/tessera.css"; v="${v:0:120}"
  [[ "$v" == *"Tessera $2 "* ]] || die "smoke: /v$1/ serves a version other than $2: $v"
  curl -fsS -o /dev/null "$SMOKE/v$1/tessera.js" && curl -fsS -o /dev/null "$SMOKE/v$1/fonts/be-vietnam-pro-400-vietnamese.woff2" || die "smoke: js/font missing"
  echo "  ✓ /v$1/ → $2"
}

case "${1:-release}" in
  status)
    echo "Released versions:"; ls -1 "$WWW/releases" 2>/dev/null | sed 's/^/  /'
    for l in "$WWW"/v[0-9]*; do [ -L "$l" ] && echo "  $(basename "$l") → $(readlink "$l")"; done ;;
  rollback)
    to="${2:?version required, e.g. 1.0.0}"; [ -d "$WWW/releases/$to" ] || die "no such version: $to"
    m="${to%%.*}"; from="$(readlink "$WWW/v$m" || true)"
    link "$m" "$to"; say "/v$m/: $from → releases/$to"; smoke "$m" "$to"
    echo "Undo: bash scripts/release.sh rollback ${from#releases/}" ;;
  release)
    [ -z "$(git status --porcelain -- src site scripts package.json CHANGELOG.md)" ] || die "uncommitted changes in src/site/scripts"
    say "Build $VER"; node scripts/build.mjs && node scripts/build-site.mjs
    git diff --quiet -- dist || die "dist/ differs from the commit — commit dist before releasing"
    say "Checking tokens/CSS"; node scripts/check.mjs >/dev/null || { node scripts/check.mjs; die "check failed"; }
    if [ "${SKIP_VISUAL:-0}" = 1 ]; then echo "  ! visual tests skipped (SKIP_VISUAL=1)"; else
      # On the build machine in the pinned Playwright image (hub rule HO-132), not on this web server.
      # LOCAL_TESTS=1 runs them here instead (a machine that is not the hub's web server).
      say "Visual + behaviour tests"
      if [ "${LOCAL_TESTS:-0}" = 1 ]; then npx playwright test --reporter=dot || die "tests failed — see test-results/"
      else bash scripts/test-n100.sh --reporter=dot || die "tests failed — see test-results/ (copied back from the build machine)"; fi; fi
    if [ -d "$WWW/releases/$VER" ] && ! diff -rq dist "$WWW/releases/$VER" >/dev/null; then
      die "releases/$VER exists and differs — bump the version in package.json (released versions are never overwritten)"; fi
    say "Copying $VER + catalog → $WWW"
    mkdir -p "$WWW/releases" "$WWW/adoption"
    rm -rf "$WWW/releases/.$VER.tmp" && cp -r dist "$WWW/releases/.$VER.tmp" && rm -rf "$WWW/releases/$VER" && mv "$WWW/releases/.$VER.tmp" "$WWW/releases/$VER"
    # catalog: replace everything, keep releases/, v*/ and the server-generated adoption data
    ( cd build/site && find . -mindepth 1 -maxdepth 1 ! -name releases ! -name 'v[0-9]*' -printf '%P\n' ) | while read -r f; do
      rm -rf "$WWW/.$f.new"; cp -r "build/site/$f" "$WWW/.$f.new"
      [ "$f" = adoption ] && [ -f "$WWW/adoption/data.json" ] && cp "$WWW/adoption/data.json" "$WWW/.$f.new/"
      rm -rf "$WWW/$f"; mv "$WWW/.$f.new" "$WWW/$f"
    done
    prev="$(readlink "$WWW/v$MAJOR" 2>/dev/null || echo "(none)")"
    link "$MAJOR" "$VER"
    say "/v$MAJOR/: $prev → releases/$VER"
    smoke "$MAJOR" "$VER"
    git tag -l "v$VER" | grep -q . || { git tag "v$VER" && echo "  tagged v$VER (remember git push --tags)"; }
    [ "$prev" != "(none)" ] && echo "Roll back: bash scripts/release.sh rollback ${prev#releases/}" ;;
  *) die "unknown command: $1 (release | status | rollback <version>)" ;;
esac
