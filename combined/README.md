# Nicket Uttarwar — main website (Three.js)

This folder is the source of the live site's main pages. `./step_1_copy.sh` (run by `./deploy.sh`)
builds `combined/` from it, adds the Uttarwar Art gallery (`uttarwarart/`), and Terraform uploads
`combined/` to S3. Edit files here, not in `combined/`.

## Run locally
    ./run_web.sh            # from this folder; serves http://127.0.0.1:8080
(ES modules need a server; opening index.html from Finder will not load the 3D.)

## Layout
- `index.html` — the whole site, one page: Home, About, Heritage, Experience, Nicket's Life, Art, Who am I, Contact.
- `about/`, `experience/`, `life/`, `art/`, `contact/` — tiny redirect pages so old links land on the matching section.
- `404.html`, `robots.txt`, `sitemap.xml`, `llms.txt` — site plumbing.
- `test_site.py` — HTTP 200 smoke test used by `scripts/run-tests.sh` (not uploaded).

## How the 3D works
- One fixed WebGL canvas (`#gl`) sits behind the page. `js/background.js` draws a starfield,
  nebula, ~150 floating shapes and portal rings; the camera flies forward as you scroll.
- Every element with `data-scene="..."` is a transparent window. `js/main.js` draws that
  scene from `js/scenes.js` into the element's rectangle each frame (scissor test).
- `js/maxbar.js` — the 3D Max Protein bar, almonds and chocolate curls.
- `js/ui.js` — nav, reveals, counters, typed rotator, active role/place tracking.
- `js/landmask.js` — land/sea mask for the globe, from Natural Earth (public domain).
- `js/vendor/` — three.js r170 (MIT) and two addons, vendored so nothing loads from a CDN.
