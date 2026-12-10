#!/usr/bin/env bash
# Runs the test suites in the pinned Playwright container. IMGDIFF_UPDATE_SNAPSHOTS=1 only rewrites the screenshot baselines.
set -euo pipefail

BASE="mcr.microsoft.com/playwright:v1.64.1-noble@sha256:47b510dd9230bf0b9bfc9b20102241e577ea7a99334ab4c3ca19f19770e9b8ea"
if [ ! -f package.json ]; then
  echo "Run this script from the repository root, or use npm run test:ci." >&2
  exit 2
fi

mkdir -p "$PWD/.vscode-test"

exec docker run --rm --init --shm-size=1g \
  --platform linux/amd64 \
  --env CI \
  --env IMGDIFF_UPDATE_SNAPSHOTS \
  --env "IMGDIFF_HOST_UID=$(id -u)" \
  --env "IMGDIFF_HOST_GID=$(id -g)" \
  --volume "$PWD:/work" \
  --workdir /work \
  --volume /work/node_modules \
  --volume "$PWD/.vscode-test:/work/.vscode-test" \
  --tmpfs /work/dist \
  "$BASE" sh -c '
    npm ci

    if [ -n "${IMGDIFF_UPDATE_SNAPSHOTS:-}" ]; then
      command="npm run build && xvfb-run -a npx vscode-test --grep captures"
    else
      command="npm test && xvfb-run -a npm run test:vscode"

      # CI also runs lint, format, and type checks in the same container run.
      if [ -n "${CI:-}" ]; then
        command="npm run lint && npm run format:check && npm run check && $command"
      fi
    fi

    sh -c "$command"
    status=$?

    # The container runs as root; return bind-mounted outputs to the host user.
    for path in /work/.vscode-test /work/test-results /work/test/vscode/screenshots /work/test/vscode/.fixture
    do
      chown -R "$IMGDIFF_HOST_UID:$IMGDIFF_HOST_GID" "$path" 2>/dev/null || true
    done

    exit $status
  '
