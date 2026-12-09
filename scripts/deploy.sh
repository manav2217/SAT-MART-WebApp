#!/usr/bin/env bash
# Builds the dashboard and deploys it to Cloudflare Pages.
#
#   scripts/deploy.sh preview    a test copy at https://preview.<project>.pages.dev
#   scripts/deploy.sh            the live dashboard at https://<project>.pages.dev
#
# Needs, in the shell: VITE_API_URL, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
# (all three are public values). The first run asks you to log in to Cloudflare.
# The live dashboard is deployed only from a clean checkout of what is on
# origin/main, so what runs is always a commit anyone can look at.
# Wrangler comes from package-lock.json, never a fresh download at deploy time.
# The API's CORS_ORIGINS must list the address the dashboard is served from.
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT="${CF_PAGES_PROJECT:-satmart-dashboard}"
BRANCH="${1:-main}"

for name in VITE_API_URL VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY; do
  [[ -n "${!name:-}" ]] || { echo "Set $name first."; exit 1; }
done
if [[ "${VITE_AUTH_MODE:-supabase}" != "supabase" ]]; then
  echo "VITE_AUTH_MODE must be supabase for a deployed dashboard."
  exit 1
fi

if [[ ! -x node_modules/.bin/wrangler ]]; then
  echo "Wrangler is not installed. Add it once, pinned:  npm install --save-dev --save-exact wrangler@4"
  exit 1
fi
if [[ "$BRANCH" == "main" ]]; then
  if [[ -n "$(git status --porcelain)" ]]; then
    echo "There are uncommitted changes. Commit or stash them before deploying the live dashboard."
    exit 1
  fi
  git fetch --quiet origin main
  if [[ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]]; then
    echo "This checkout is not what is on origin/main. Push or pull first."
    exit 1
  fi
fi

export VITE_APP_VERSION="${VITE_APP_VERSION:-$(git rev-parse --short HEAD)}"

echo "1/3 Checking…"
npm run --silent typecheck
npm run --silent test

echo "2/3 Building…"
npm run --silent build

echo "3/3 Deploying to Cloudflare Pages project '$PROJECT', branch '$BRANCH'…"
npx --no-install wrangler pages deploy dist --project-name "$PROJECT" --branch "$BRANCH"

if [[ "$BRANCH" == "main" ]]; then
  echo "Live: https://$PROJECT.pages.dev"
else
  echo "Preview: https://$BRANCH.$PROJECT.pages.dev"
fi
