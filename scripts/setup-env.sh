#!/usr/bin/env bash
# Creates .env.local for this site by copying the shared Supabase project's
# URL and secret key from another Greyform client repo on this machine, and
# generating a fresh APP_SECRET. Run it yourself from the repo root:
#
#   bash scripts/setup-env.sh
#
# It never prints a secret: only the names of what it wrote. It will not
# overwrite an existing .env.local.
set -euo pipefail

OUT=".env.local"
if [ -e "$OUT" ]; then
  echo "$OUT already exists. Nothing changed. Delete it first if you want a fresh one."
  exit 1
fi

# Where the shared project's keys may already live. First match wins.
CANDIDATES=(
  "../olivia-energy/.env.local"
  "../olivia-energy/.env"
  "../arinze-nwokolo/.env.local"
  "../arinze/.env.local"
)

SRC=""
for f in "${CANDIDATES[@]}"; do
  if [ -r "$f" ] && grep -qE '^(NEXT_PUBLIC_)?SUPABASE_URL=' "$f"; then SRC="$f"; break; fi
done
if [ -z "$SRC" ]; then
  echo "Couldn't find another repo's env file with SUPABASE_URL in it."
  echo "Pass one: bash scripts/setup-env.sh /path/to/.env.local"
  [ "${1:-}" != "" ] && [ -r "$1" ] && SRC="$1" || exit 1
fi
[ "${1:-}" != "" ] && [ -r "$1" ] && SRC="$1"

value() { # value NAME_REGEX  -> the value of the first matching line, quotes stripped
  grep -E "^($1)=" "$SRC" | head -n 1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//"
}

URL="$(value 'SUPABASE_URL|NEXT_PUBLIC_SUPABASE_URL')"
KEY="$(value 'SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|SUPABASE_SERVICE_KEY')"
if [ -z "$URL" ] || [ -z "$KEY" ]; then
  echo "Found $SRC but it has no Supabase URL or no service-role (secret) key under a name I know."
  echo "Names tried for the key: SUPABASE_SERVICE_ROLE_KEY, SUPABASE_SECRET_KEY, SUPABASE_SERVICE_KEY."
  exit 1
fi

read -r -p "Owner email(s) for /admin, comma separated: " ADMINS

umask 077
{
  echo "SITE_URL=http://localhost:3000"
  echo "SUPABASE_URL=$URL"
  echo "SUPABASE_SERVICE_ROLE_KEY=$KEY"
  echo "APP_SECRET=$(openssl rand -base64 48 | tr -d '\n')"
  echo "ADMIN_EMAILS=$ADMINS"
} > "$OUT"

echo "Wrote $OUT from $SRC with: SITE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APP_SECRET, ADMIN_EMAILS"
echo "Next: restart 'npm run dev'. For Vercel, add the same five names there (SITE_URL=https://ipheclan.com)."
