#!/usr/bin/env bash
set -euo pipefail

# One-command content deploy: copy the site, then sync combined/ to S3.
# Credentials come from config/aws.env (gitignored) — no `aws login` needed.
# CloudFront caching is disabled, so changes are live as soon as the sync finishes.
#
# Usage: ./deploy.sh [--no-copy] [--dryrun]
#   --no-copy  skip ./step_1_copy.sh and deploy combined/ as it is
#   --dryrun   show what aws s3 sync would change without uploading or deleting anything

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AWS_ENV="${ROOT}/config/aws.env"
BUCKET="${SITE_BUCKET:-combined-personal-website-s3-bucket-nvu}"

DO_COPY=1
SYNC_ARGS=()
for arg in "$@"; do
  case "$arg" in
    --no-copy) DO_COPY=0 ;;
    --dryrun | --dry-run) SYNC_ARGS+=(--dryrun) ;;
    -h | --help)
      sed -n '4,10p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "deploy.sh: unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

if [[ ! -f "$AWS_ENV" ]]; then
  echo "deploy.sh: missing $AWS_ENV — copy config/aws.env.example and fill in your keys." >&2
  exit 1
fi
set -a
# shellcheck source=/dev/null
source "$AWS_ENV"
set +a
if [[ -z "${AWS_ACCESS_KEY_ID:-}" || -z "${AWS_SECRET_ACCESS_KEY:-}" ]]; then
  echo "deploy.sh: AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY are empty in $AWS_ENV" >&2
  exit 1
fi
export AWS_DEFAULT_REGION="${AWS_DEFAULT_REGION:-us-east-1}"
# Use only the keys from aws.env, never a CLI profile or SSO session.
unset AWS_PROFILE AWS_SESSION_TOKEN

if [[ "$DO_COPY" == 1 ]]; then
  "${ROOT}/step_1_copy.sh"
fi

echo "deploy.sh: identity $(aws sts get-caller-identity --query Arn --output text)"
echo "deploy.sh: syncing ${ROOT}/combined/ -> s3://${BUCKET}/ ${SYNC_ARGS[*]:-}"
aws s3 sync "${ROOT}/combined/" "s3://${BUCKET}/" --delete \
  --exclude ".DS_Store" --exclude "*/.DS_Store" \
  --exclude "__pycache__/*" --exclude "*/__pycache__/*" --exclude "*.pyc" \
  --exclude "run_web.sh" --exclude "uttarwarart/run-web.sh" --exclude "test_site.py" \
  ${SYNC_ARGS[@]+"${SYNC_ARGS[@]}"}

echo "deploy.sh: done. No CloudFront invalidation needed (caching is disabled)."
