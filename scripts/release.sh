#!/usr/bin/env bash
# Phát hành Tessera lên máy chủ tĩnh — một lệnh, có cổng chặn và lùi bản.
#   bash scripts/release.sh            build + kiểm tra + so ảnh → www/releases/<bản> → trỏ /v<major>/ → smoke
#   bash scripts/release.sh status     các bản đã phát hành và /vN đang trỏ đâu
#   bash scripts/release.sh rollback 1.0.0   trỏ /v1/ về bản cũ (mọi app dùng /v1/ nhận lại ngay)
#   SKIP_VISUAL=1 …                    bỏ qua so ảnh (chỉ khi máy không có Chromium — ghi rõ lý do)
# Biến: TESSERA_WWW (mặc định /srv/tessera/www), TESSERA_SMOKE_URL (mặc định http://127.0.0.1:8796)
set -euo pipefail
cd "$(dirname "$0")/.."
WWW="${TESSERA_WWW:-/srv/tessera/www}"
SMOKE="${TESSERA_SMOKE_URL:-http://127.0.0.1:8796}"
VER="$(node -p 'require("./package.json").version')"
MAJOR="${VER%%.*}"
say() { printf '\033[1m▸ %s\033[0m\n' "$*"; }
die() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

link() { # link <major> <bản>: đổi symlink nguyên tử
  ln -sfn "releases/$2" "$WWW/.v$1.tmp" && mv -T "$WWW/.v$1.tmp" "$WWW/v$1"
}
smoke() {
  local v; v="$(curl -fsS "$SMOKE/v$1/tessera.css")" || die "smoke: không tải được $SMOKE/v$1/tessera.css"; v="${v:0:120}"
  [[ "$v" == *"Tessera $2 "* ]] || die "smoke: /v$1/ đang trả bản khác $2: $v"
  curl -fsS -o /dev/null "$SMOKE/v$1/tessera.js" && curl -fsS -o /dev/null "$SMOKE/v$1/fonts/be-vietnam-pro-400-vietnamese.woff2" || die "smoke: thiếu js/font"
  echo "  ✓ /v$1/ → $2"
}

case "${1:-release}" in
  status)
    echo "Bản đã phát hành:"; ls -1 "$WWW/releases" 2>/dev/null | sed 's/^/  /'
    for l in "$WWW"/v[0-9]*; do [ -L "$l" ] && echo "  $(basename "$l") → $(readlink "$l")"; done ;;
  rollback)
    to="${2:?cần bản, vd 1.0.0}"; [ -d "$WWW/releases/$to" ] || die "không có bản $to"
    m="${to%%.*}"; from="$(readlink "$WWW/v$m" || true)"
    link "$m" "$to"; say "/v$m/: $from → releases/$to"; smoke "$m" "$to"
    echo "Hoàn tác: bash scripts/release.sh rollback ${from#releases/}" ;;
  release)
    [ -z "$(git status --porcelain -- src site scripts package.json CHANGELOG.md)" ] || die "còn thay đổi chưa commit trong src/site/scripts"
    say "Build $VER"; node scripts/build.mjs && node scripts/build-site.mjs
    git diff --quiet -- dist || die "dist/ khác bản commit — commit dist trước khi phát hành"
    say "Kiểm tra token/CSS"; node scripts/check.mjs >/dev/null || { node scripts/check.mjs; die "check thất bại"; }
    if [ "${SKIP_VISUAL:-0}" = 1 ]; then echo "  ! bỏ qua so ảnh (SKIP_VISUAL=1)"; else
      say "So ảnh + test hành vi"; npx playwright test --reporter=dot || die "test thất bại — xem test-results/"; fi
    if [ -d "$WWW/releases/$VER" ] && ! diff -rq dist "$WWW/releases/$VER" >/dev/null; then
      die "releases/$VER đã có và khác — tăng phiên bản trong package.json (không ghi đè bản đã phát hành)"; fi
    say "Chép bản $VER + catalog → $WWW"
    mkdir -p "$WWW/releases" "$WWW/adoption"
    rm -rf "$WWW/releases/.$VER.tmp" && cp -r dist "$WWW/releases/.$VER.tmp" && rm -rf "$WWW/releases/$VER" && mv "$WWW/releases/.$VER.tmp" "$WWW/releases/$VER"
    # catalog: thay toàn bộ, giữ releases/, v*/ và dữ liệu adoption do máy chủ sinh
    ( cd build/site && find . -mindepth 1 -maxdepth 1 ! -name releases ! -name 'v[0-9]*' -printf '%P\n' ) | while read -r f; do
      rm -rf "$WWW/.$f.new"; cp -r "build/site/$f" "$WWW/.$f.new"
      [ "$f" = adoption ] && [ -f "$WWW/adoption/data.json" ] && cp "$WWW/adoption/data.json" "$WWW/.$f.new/"
      rm -rf "$WWW/$f"; mv "$WWW/.$f.new" "$WWW/$f"
    done
    prev="$(readlink "$WWW/v$MAJOR" 2>/dev/null || echo "(chưa có)")"
    link "$MAJOR" "$VER"
    say "/v$MAJOR/: $prev → releases/$VER"
    smoke "$MAJOR" "$VER"
    git tag -l "v$VER" | grep -q . || { git tag "v$VER" && echo "  tag v$VER (nhớ git push --tags)"; }
    [ "$prev" != "(chưa có)" ] && echo "Lùi bản: bash scripts/release.sh rollback ${prev#releases/}" ;;
  *) die "lệnh không rõ: $1 (release | status | rollback <bản>)" ;;
esac
