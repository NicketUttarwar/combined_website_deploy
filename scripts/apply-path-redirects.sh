#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
# shellcheck source=/dev/null
source "${SCRIPT_DIR}/lib/terraform-common.sh"

usage() {
  cat <<EOF
Usage: $(basename "$0") [terraform apply options...]

Deploy hidden path redirects (CloudFront Function). Does not sync combined/ or change DNS.

Runs, in order:
  1. ./scripts/tf-fmt-validate.sh
  2. ./scripts/tf-plan.sh
  3. ./scripts/tf-apply.sh [options...]

Examples:
  $(basename "$0")
  $(basename "$0") -auto-approve

After apply, wait 2–5 minutes for CloudFront propagation, then:
  ./scripts/verify-path-redirects.sh
EOF
}

if [[ "${1:-}" == "-h" ]] || [[ "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

cd "$REPO_ROOT"

tf_log "======== apply-path-redirects: deploy hidden path redirects ========"
tf_log "Step 1/3: terraform fmt + validate"
"$SCRIPT_DIR/tf-fmt-validate.sh"

tf_log "Step 2/3: terraform plan (expect: add/update CloudFront function + distribution)"
"$SCRIPT_DIR/tf-plan.sh"

tf_log "Step 3/3: terraform apply"
"$SCRIPT_DIR/tf-apply.sh" "$@"

tf_log "Apply finished. Wait 2–5 minutes for CloudFront propagation, then run:"
tf_log "  ./scripts/verify-path-redirects.sh"
