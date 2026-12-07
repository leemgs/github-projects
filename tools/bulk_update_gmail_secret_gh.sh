#!/usr/bin/env bash
#
# Alternative implementation using the GitHub CLI (`gh`), which handles the
# sealed-box encryption for you. Use this if you already have `gh` installed
# and authenticated (`gh auth login`) and don't want to install PyNaCl.
#
# By default it updates ONLY repos that already have the secret. Every repo is
# read from ../docs/projects.json (derived from each entry's html_url).
#
# Usage:
#   export GMAIL_APP_PASSWORD_NEW='new-app-password'
#   ./bulk_update_gmail_secret_gh.sh                 # update existing only
#   ./bulk_update_gmail_secret_gh.sh --create-missing
#   ./bulk_update_gmail_secret_gh.sh --dry-run
#   SECRET_NAME=GMAIL_APP_PASSWORD ./bulk_update_gmail_secret_gh.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECTS_JSON="${PROJECTS_JSON:-$SCRIPT_DIR/../docs/projects.json}"
SECRET_NAME="${SECRET_NAME:-GMAIL_APP_PASSWORD}"

CREATE_MISSING=0
DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --create-missing) CREATE_MISSING=1 ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help) grep '^#' "$0" | tail -n +2 | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown arg: $arg" >&2; exit 2 ;;
  esac
done

command -v gh >/dev/null 2>&1 || { echo "ERROR: gh CLI not found." >&2; exit 2; }
command -v jq >/dev/null 2>&1 || { echo "ERROR: jq not found." >&2; exit 2; }

VALUE="${GMAIL_APP_PASSWORD_NEW:-}"
if [[ $DRY_RUN -eq 0 && -z "$VALUE" ]]; then
  if ! read -r -s -p "New secret value (hidden): " VALUE; then
    echo; echo "ERROR: no secret value. Set GMAIL_APP_PASSWORD_NEW or run interactively." >&2; exit 2
  fi
  echo
  [[ -n "$VALUE" ]] || { echo "ERROR: empty value." >&2; exit 2; }
fi

# Portable replacement for `mapfile` (not available in bash 3.2, the macOS default).
REPOS=()
while IFS= read -r line; do REPOS+=("$line"); done < <(
  jq -r '.[].html_url | sub("/$";"") | split("/") | .[-2] + "/" + .[-1]' "$PROJECTS_JSON"
)

echo "Secret : $SECRET_NAME"
echo "Repos  : ${#REPOS[@]}"
echo "Mode   : $([[ $DRY_RUN -eq 1 ]] && echo DRY-RUN || echo LIVE)"
echo

updated=0; skipped=0; failed=0
for repo in "${REPOS[@]}"; do
  # A failing `gh secret list` (no access, bad token, network) must be reported, not
  # read as "secret not present" -- that would leave the repo's old password in place.
  if ! list_out=$(gh secret list --repo "$repo" 2>&1); then
    echo "  !  $repo: cannot list secrets -> FAILED (${list_out%%$'\n'*})"; failed=$((failed+1)); continue
  fi
  # Read from a variable instead of `... | grep -q`: with pipefail, grep exiting early
  # SIGPIPEs the writer and the pipeline would wrongly report "not present".
  exists=0
  while read -r first _; do
    if [[ "$first" == "$SECRET_NAME" ]]; then exists=1; break; fi
  done <<<"$list_out"

  if [[ $exists -eq 0 && $CREATE_MISSING -eq 0 ]]; then
    echo "  -  $repo: not present -> skip"; skipped=$((skipped+1)); continue
  fi

  if [[ $DRY_RUN -eq 1 ]]; then
    echo "  ~  $repo: would set $SECRET_NAME"; updated=$((updated+1)); continue
  fi

  # Value goes in via stdin, not --body: arguments are visible to other users in `ps`.
  if err=$(printf '%s' "$VALUE" | gh secret set "$SECRET_NAME" --repo "$repo" 2>&1 >/dev/null); then
    echo "  *  $repo: set $SECRET_NAME"; updated=$((updated+1))
  else
    echo "  !  $repo: FAILED (${err%%$'\n'*})"; failed=$((failed+1))
  fi
done

echo
echo "--- Summary --- set/would-set: $updated  skipped: $skipped  failed: $failed"
[[ $failed -eq 0 ]]
