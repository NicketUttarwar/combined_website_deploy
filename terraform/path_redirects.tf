locals {
  path_redirect_entries = flatten([
    for segment, url in var.path_redirects : [
      { path = "/${segment}", url = url },
      { path = "/${segment}/", url = url },
    ]
  ])
}

resource "aws_cloudfront_function" "path_redirects" {
  count = length(var.path_redirects) > 0 ? 1 : 0

  name    = "${var.project_name}-path-redirects"
  runtime = "cloudfront-js-2.0"
  publish = true
  comment = "Hidden path redirects for ${local.primary_domain}"

  code = templatefile("${path.module}/functions/path_redirects.js.tftpl", {
    redirects = local.path_redirect_entries
  })
}
