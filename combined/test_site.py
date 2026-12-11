#!/usr/bin/env python3
"""Quick sanity check: all pages and main assets return 200."""
import os
import re
import sys
import urllib.request

BASE = os.environ.get("BASE", "http://127.0.0.1:8080")
PAGES = [
    "/", "/about/", "/experience/", "/life/", "/art/", "/contact/", "/uttarwarart/",
    "/404.html", "/robots.txt", "/sitemap.xml", "/llms.txt",
]
ASSETS = [
    "/css/style.css",
    "/js/main.js", "/js/ui.js", "/js/lib.js", "/js/background.js", "/js/scenes.js", "/js/maxbar.js", "/js/landmask.js",
    "/js/vendor/three.module.min.js",
    "/js/vendor/addons/environments/RoomEnvironment.js",
    "/js/vendor/addons/geometries/RoundedBoxGeometry.js",
    "/images/logo.png",
    "/uttarwarart/data/art-index.json",
]


def fetch(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "test"})
    with urllib.request.urlopen(req, timeout=5) as r:
        return r.status, r.read()


def main():
    ok = True
    paths = PAGES + ASSETS
    # every local file the home page references must exist too
    _, home = fetch("/")
    paths += sorted({"/" + p for p in re.findall(r'(?:src|href)="((?:images|css|js)/[^"#]+)"', home.decode("utf-8"))})
    for path in dict.fromkeys(paths):
        try:
            status, _ = fetch(path)
            print(f"{'OK  ' if status == 200 else 'FAIL'} {status} {path}")
            ok &= status == 200
        except Exception as e:  # noqa: BLE001
            print(f"FAIL {path}: {e}")
            ok = False
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
