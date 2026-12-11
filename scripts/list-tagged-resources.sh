#!/usr/bin/env bash
set -euo pipefail

# Lists the AWS resources this stack manages, from Terraform state (no AWS CLI).
# Optional: USE_LATEST_SESSION=1 (or --use-session) restores live state from the session backup first.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "${SCRIPT_DIR}/lib/terraform-common.sh"

terraform_common_filter_session_args "$@"
terraform_common_maybe_restore_session

tf_log "Resources managed by Terraform (terraform state list):"
terraform_common_exec_local state list
