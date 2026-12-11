// Entry point. One WebGLRenderer draws the background world full-screen, then draws each
// [data-scene] element's own scene into that element's on-screen rectangle (scissor test).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { env, clamp, damp } from './lib.js';
import { initUI, state } from './ui.js';
import { createBackground } from './background.js';
import { factories } from './scenes.js';

initUI();

const loaderEl = document.getElementById('loader');
const pctEl = document.getElementById('loader-pct');
const hideLoader = () => loaderEl.classList.add('done');
setTimeout(hideLoader, 6000); // never block the page for long

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const timeScale = reduced ? 0.25 : 1;

function webglOK() {
	try {
		const c = document.createElement('canvas');
		return !!(c.getContext('webgl2') || c.getContext('webgl'));
	} catch { return false; }
}

if (!webglOK()) {
	document.documentElement.classList.add('no-webgl');
	hideLoader();
} else {
	start();
}

function start() {
	const canvas = document.getElementById('gl');
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
	renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
	renderer.autoClear = false;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;
	renderer.setClearColor(0x06060c, 1);

	const pmrem = new THREE.PMREMGenerator(renderer);
	env.texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

	const manager = new THREE.LoadingManager();
	manager.onProgress = (_u, loaded, total) => { pctEl.textContent = Math.round((loaded / total) * 100); };
	manager.onLoad = () => { pctEl.textContent = '100'; setTimeout(hideLoader, 250); };
	env.loader = new THREE.TextureLoader(manager);

	const bg = createBackground();

	// Build every slot
	const slots = [];
	document.querySelectorAll('[data-scene]').forEach((el) => {
		const make = factories[el.dataset.scene];
		if (!make) { console.warn('Unknown scene', el.dataset.scene); return; }
		const c = {
			el, data: el.dataset, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(40, 1, 0.1, 200),
			local: { x: 0, y: 0 }, drag: { x: 0, y: 0, vx: 0, vy: 0, active: false }, hover: false,
			visible: false, t: 0, age: 0, seen: false,
		};
		c.camera.position.set(0, 0, 6);
		try {
			c.update = make(c).update;
		} catch (err) {
			console.error('Scene failed', el.dataset.scene, err);
			return;
		}
		if ('drag' in el.dataset) setupDrag(c);
		el.addEventListener('pointerenter', () => { c.hover = true; });
		el.addEventListener('pointerleave', () => { c.hover = false; });
		slots.push(c);
	});

	const vis = new IntersectionObserver((entries) => {
		entries.forEach((e) => {
			const c = slots.find((s) => s.el === e.target);
			if (c) c.visible = e.isIntersecting;
		});
	}, { rootMargin: '150px 0px' });
	slots.forEach((c) => vis.observe(c.el));

	// Warm up shaders so scrolling does not hitch on first sight
	try {
		renderer.compile(bg.scene, bg.camera);
		slots.forEach((c) => renderer.compile(c.scene, c.camera));
	} catch (e) { console.warn(e); }
	if (manager.itemsTotal === 0) setTimeout(hideLoader, 300);

	const clock = new THREE.Clock();
	let W = 0, H = 0;

	function resize() {
		const w = canvas.clientWidth, h = canvas.clientHeight;
		if (w !== W || h !== H) {
			W = w; H = h;
			renderer.setSize(w, h, false);
		}
	}

	function frame() {
		const rawDt = Math.min(clock.getDelta(), 0.05);
		const dt = rawDt * timeScale;
		const t = clock.elapsedTime * timeScale;
		resize();

		renderer.setScissorTest(false);
		renderer.setViewport(0, 0, W, H);
		renderer.clear();
		bg.update(t, dt, W, H);
		renderer.render(bg.scene, bg.camera);

		renderer.setScissorTest(true);
		const p = state.pointer;
		for (const c of slots) {
			if (!c.visible) continue;
			const r = c.el.getBoundingClientRect();
			if (r.bottom < 0 || r.top > H || r.right < 0 || r.left > W || r.width < 4 || r.height < 4) continue;
			if (!c.seen) { c.seen = true; c.age = 0; }
			c.t += dt;
			c.age += rawDt;
			// pointer relative to this element, -1..1 (clamped a bit beyond)
			const lx = p.moved ? clamp(((p.cx - r.left) / r.width) * 2 - 1, -1.5, 1.5) : 0;
			const ly = p.moved ? clamp(-(((p.cy - r.top) / r.height) * 2 - 1), -1.5, 1.5) : 0;
			c.local.x = damp(c.local.x, lx, 4, rawDt);
			c.local.y = damp(c.local.y, ly, 4, rawDt);
			if (!c.drag.active) {
				c.drag.x += c.drag.vx;
				c.drag.vx *= 0.93;
				c.drag.y = damp(c.drag.y, 0, 1.5, rawDt);
			}
			c.camera.aspect = r.width / r.height;
			c.camera.updateProjectionMatrix();
			try { c.update(c.t, dt); } catch (err) { console.error(c.data.scene, err); c.visible = false; continue; }
			const bottom = H - r.bottom;
			renderer.setViewport(r.left, bottom, r.width, r.height);
			renderer.setScissor(r.left, bottom, r.width, r.height);
			renderer.clearDepth();
			renderer.render(c.scene, c.camera);
		}
		requestAnimationFrame(frame);
	}
	requestAnimationFrame(frame);
	window.__three = { renderer, slots, bg };
}

function setupDrag(c) {
	let lx = 0, ly = 0;
	c.el.addEventListener('pointerdown', (e) => {
		c.drag.active = true; lx = e.clientX; ly = e.clientY;
		c.el.setPointerCapture(e.pointerId);
	});
	c.el.addEventListener('pointermove', (e) => {
		if (!c.drag.active) return;
		const dx = e.clientX - lx, dy = e.clientY - ly;
		lx = e.clientX; ly = e.clientY;
		c.drag.vx = dx * 0.008;
		c.drag.x += c.drag.vx;
		c.drag.y = clamp(c.drag.y + dy * 0.005, -0.7, 0.7);
	});
	const up = () => { c.drag.active = false; };
	c.el.addEventListener('pointerup', up);
	c.el.addEventListener('pointercancel', up);
}
