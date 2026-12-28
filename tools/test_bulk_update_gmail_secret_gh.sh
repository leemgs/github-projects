#!/usr/bin/env bash
set -euo pipefail
root="$(mktemp -d)"
trap 'rm -rf "$root"' EXIT
script="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/bulk_update_gmail_secret_gh.sh"
mkdir "$root/bin"
cat > "$root/bin/gh" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$CALL_LOG"
[[ "$1 $2" == 'secret list' ]] || exit 99
printf 'GMAIL_APP_PASSWORD\t2026-01-01\n'
STUB
chmod +x "$root/bin/gh"
export PATH="$root/bin:$PATH"
export CALL_LOG="$root/calls"
export PROJECTS_JSON="$root/projects.json"
fail_case() {
  : > "$CALL_LOG"
  if bash "$script" --dry-run > "$root/out" 2>&1; then
    echo "Expected validation failure but got success" >&2; exit 1
  fi
  [[ ! -s "$CALL_LOG" ]]
}
fail_case
printf '%s' 'not-json' > "$PROJECTS_JSON"; fail_case
printf '%s' '[]' > "$PROJECTS_JSON"; fail_case
printf '%s' '[{"html_url":"https://github.com/example/valid"},{"html_url":"https://example.com/other/repo"}]' > "$PROJECTS_JSON"; fail_case
printf '%s' '[{"html_url":"https://github.com/example/valid"}]' > "$PROJECTS_JSON"
bash "$script" --dry-run > "$root/out"
grep -q 'example/valid: would set' "$root/out"
[[ "$(wc -l < "$CALL_LOG")" -eq 1 ]]
echo 'All five regression cases passed.'
