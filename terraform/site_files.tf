# Website content: every file under ../combined is uploaded to the site bucket as an S3 object.
# Run ./deploy.sh (or ./scripts/tf-apply.sh) to publish changes. Files removed from combined/
# are deleted from the bucket on the next apply. Local-only files (dev scripts, caches, notes)
# are skipped so they are never public.

locals {
  site_root = "${path.module}/../combined"

  site_exclude_patterns = [
    "(^|/)\\.DS_Store$",
    "(^|/)\\.git(ignore|keep)$",
    "(^|/)__pycache__/",
    "\\.pyc$",
    "\\.py$",
    "\\.sh$",
    "(^|/)README\\.md$",
  ]

  site_files = toset([
    for f in fileset(local.site_root, "**") : f
    if length([for p in local.site_exclude_patterns : p if length(regexall(p, f)) > 0]) == 0
  ])

  site_content_types = {
    html  = "text/html"
    htm   = "text/html"
    css   = "text/css"
    js    = "text/javascript"
    mjs   = "text/javascript"
    json  = "application/json"
    xml   = "application/xml"
    txt   = "text/plain"
    md    = "text/markdown"
    svg   = "image/svg+xml"
    png   = "image/png"
    jpg   = "image/jpeg"
    jpeg  = "image/jpeg"
    gif   = "image/gif"
    webp  = "image/webp"
    avif  = "image/avif"
    ico   = "image/x-icon"
    pdf   = "application/pdf"
    woff  = "font/woff"
    woff2 = "font/woff2"
    ttf   = "font/ttf"
    otf   = "font/otf"
    mp4   = "video/mp4"
    webm  = "video/webm"
    mp3   = "audio/mpeg"
    wasm  = "application/wasm"
  }
}

resource "aws_s3_object" "site" {
  for_each = local.site_files

  bucket = aws_s3_bucket.site.id
  key    = each.value
  source = "${local.site_root}/${each.value}"
  # source_hash (not etag): S3 ETags of multipart uploads (large images) are not MD5s, so etag
  # would show a permanent diff. source_hash is tracked in state and re-uploads on any change.
  source_hash = filemd5("${local.site_root}/${each.value}")

  content_type = lookup(
    local.site_content_types,
    lower(element(split(".", each.value), length(split(".", each.value)) - 1)),
    "application/octet-stream",
  )
}
