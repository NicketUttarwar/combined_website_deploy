#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
# shellcheck source=/dev/null
source "${SCRIPT_DIR}/lib/terraform-common.sh"

usage() {
  cat <<EOF
Usage: $(basename "$0")

Verify hidden path redirects configured in Terraform (path_redirects output).

Checks each redirect path on the primary domain and www, and spot-checks /about/ still returns 200.

Requires curl and terraform output (run from repo root with config/terraform.tfvars present).
EOF
}

if [[ "${1:-}" == "-h" ]] || [[ "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

cd "$REPO_ROOT"

if ! command -v curl >/dev/null 2>&1; then
  tf_warn "curl is required but not found on PATH"
  exit 1
fi

tf_log "======== verify-path-redirects: check redirects and main site ========"

read -r APEX_DOMAIN WWW_DOMAIN REDIRECT_LINES <<EOF
$(python3 <<'PY'
import json
import re
import subprocess
import sys
from pathlib import Path

repo = Path(".")
apex = "nicketuttarwar.com"
tfvars = repo / "config" / "terraform.tfvars"
if tfvars.is_file():
    text = tfvars.read_text()
    m = re.search(r'domain_names\s*=\s*\[\s*"([^"]+)"', text)
    if m:
        apex = m.group(1)

redirects = {"voleon": "https://docs.google.com/presentation/d/1S8v_E_Xh6eX20xHJ2JYQVn-BOqMJkvoe4u5TTOtTU3g"}
try:
    out = subprocess.run(
        ["./scripts/tf-output.sh", "-json", "path_redirects"],
        capture_output=True,
        text=True,
        check=True,
        cwd=repo,
    )
    data = json.loads(out.stdout)
    if isinstance(data, dict) and "value" in data:
        redirects = data["value"]
    elif isinstance(data, dict):
        redirects = data
except (subprocess.CalledProcessError, json.JSONDecodeError, FileNotFoundError):
    pass

lines = "\n".join(f"{k}\t{v}" for k, v in redirects.items())
print(apex)
print(f"www.{apex}")
print(lines)
PY
)
EOF

check_redirect() {
  local host=$1
  local segment=$2
  local expected_url=$3
  local url="https://${host}/${segment}"
  local headers
  headers="$(curl -sI --max-time 15 "$url" || true)"

  local status location
  status="$(echo "$headers" | grep -iE '^HTTP/' | tail -1 | awk '{print $2}')"
  location="$(echo "$headers" | grep -iE '^location:' | tail -1 | sed 's/^[Ll]ocation:[[:space:]]*//' | tr -d '\r')"

  if [[ "$status" != "302" && "$status" != "301" && "$status" != "307" && "$status" != "308" ]]; then
    tf_warn "FAIL ${url} — expected redirect (3xx), got HTTP ${status:-unknown}"
    return 1
  fi
  if [[ "$location" != "$expected_url" ]]; then
    tf_warn "FAIL ${url} — Location mismatch"
    tf_warn "  expected: ${expected_url}"
    tf_warn "  got:      ${location:-empty}"
    return 1
  fi
  tf_log "OK   ${url} → ${location}"
  return 0
}

check_ok_page() {
  local url=$1
  local status
  status="$(curl -sI --max-time 15 "$url" | grep -iE '^HTTP/' | tail -1 | awk '{print $2}')"
  if [[ "$status" != "200" ]]; then
    tf_warn "FAIL ${url} — expected HTTP 200, got ${status:-unknown}"
    return 1
  fi
  tf_log "OK   ${url} → HTTP 200"
  return 0
}

failures=0

while IFS=$'\t' read -r segment expected_url; do
  [[ -z "$segment" ]] && continue
  check_redirect "$APEX_DOMAIN" "$segment" "$expected_url" || failures=$((failures + 1))
  check_redirect "$WWW_DOMAIN" "$segment" "$expected_url" || failures=$((failures + 1))
done <<< "$REDIRECT_LINES"

check_ok_page "https://${APEX_DOMAIN}/about/" || failures=$((failures + 1))

if [[ "$failures" -gt 0 ]]; then
  tf_warn "${failures} check(s) failed. If you just applied, wait 2–5 minutes for CloudFront propagation and retry."
  exit 1
fi

tf_log "All redirect and spot-check tests passed."
