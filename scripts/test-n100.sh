#!/usr/bin/env bash
# Run the Playwright suite (visual + behaviour) on the hub's build machine, in the official Playwright image pinned to
# the exact @playwright/test version — never on the web server (hub rule HO-132: heavy tests off the VPS).
# Baselines in tests/*-snapshots/ are rendered by this image, so results are the same whoever runs them.
#   bash scripts/test-n100.sh                                  # whole suite
#   bash scripts/test-n100.sh tests/forms.spec.mjs --project desktop-light
#   bash scripts/test-n100.sh --update-snapshots=changed       # intentional UI change → new baselines come back here
# Needs /root/scripts/n100-run.sh (hub infra) and ssh to $N100. Elsewhere: run `npx playwright test` inside the same
# image yourself:  docker run --rm -v "$PWD":/src -w /src mcr.microsoft.com/playwright:v<version>-noble sh -c 'npm ci && npx playwright test'
# test-results/ (diffs, traces) is copied back after every run.
set -euo pipefail
cd "$(dirname "$0")/.."
RUNNER="${N100_RUN:-/root/scripts/n100-run.sh}"
N100="${N100:-hoang@pc-n100}"
PW="$(node -p 'require("./package.json").devDependencies["@playwright/test"]')"
IMG="mcr.microsoft.com/playwright:v$PW-noble"
[ -x "$RUNNER" ] || [ -f "$RUNNER" ] || { echo "test-n100: $RUNNER not found (see the header for the plain docker command)" >&2; exit 2; }
[ -d build/site ] || { echo "test-n100: build/site missing — run: node scripts/build.mjs && node scripts/build-site.mjs" >&2; exit 2; }

ARGS="$(printf ' %q' "$@")"
rc=0
bash "$RUNNER" node --image "$IMG" --name tessera --cpus 2 --mem 4g -- \
  sh -c "npm ci --no-audit --no-fund --ignore-scripts >/dev/null && npx playwright test$ARGS; rc=\$?; \
         chown -R \$(stat -c %u:%g /src) /src/test-results /src/tests 2>/dev/null; exit \$rc" || rc=$?
# (the image runs as root: hand files back to the owner of the synced tree, or the next rsync --delete fails)

rm -rf test-results && mkdir -p test-results
rsync -az "$N100:dev/tessera/src/test-results/" test-results/ 2>/dev/null || true
case " $* " in *" --update-snapshots"*|*" -u "*)
  rsync -az --include='*/' --include='*.png' --exclude='*' "$N100:dev/tessera/src/tests/" tests/
  echo "test-n100: baselines copied back — review with: git status tests/" ;;
esac
exit "$rc"
