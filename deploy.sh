#!/usr/bin/env bash
set -euo pipefail

# One-command content deploy, Terraform only (no AWS CLI, no `aws login`).
# 1. ./step_1_copy.sh refreshes combined/ from ../combined_personal_art_website (skip with --no-copy).
# 2. terraform apply uploads combined/ to the site bucket (terraform/site_files.tf) and deletes
#    objects for files that were removed. Credentials come from config/aws.env (gitignored).
# CloudFront caching is disabled, so changes are live as soon as the apply finishes.
#
# Usage: ./deploy.sh [--no-copy] [--plan] [extra terraform args, e.g. -auto-approve]
#   --no-copy  deploy combined/ as it is, without running step_1_copy.sh
#   --plan     only show what would change (terraform plan); upload nothing

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

DO_COPY=1
PLAN_ONLY=0
TF_ARGS=()
for arg in "$@"; do
  case "$arg" in
    --no-copy) DO_COPY=0 ;;
    --plan) PLAN_ONLY=1 ;;
    -h | --help)
      sed -n '4,12p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *) TF_ARGS+=("$arg") ;;
  esac
done

if [[ ! -f "${ROOT}/config/aws.env" ]]; then
  echo "deploy.sh: missing config/aws.env — copy config/aws.env.example and fill in your keys." >&2
  exit 1
fi

if [[ "$DO_COPY" == 1 ]]; then
  "${ROOT}/step_1_copy.sh"
fi

if [[ "$PLAN_ONLY" == 1 ]]; then
  "${ROOT}/scripts/tf-plan.sh" ${TF_ARGS[@]+"${TF_ARGS[@]}"}
else
  "${ROOT}/scripts/tf-apply.sh" ${TF_ARGS[@]+"${TF_ARGS[@]}"}
  echo "deploy.sh: done. No CloudFront invalidation needed (caching is disabled)."
fi
