// Every small 3D window on the page. Each factory receives a slot context:
//   { el, scene, camera, local:{x,y}, drag:{x,y}, hover, age, data }
// and returns { update(t, dt) }.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
	C, rand, clamp, lerp, damp, dampAngle, easeOut, easeInOut, texture, label, lights, sparkles,
	fitDistance, canvasTexture, dotTexture, NOISE_GLSL, fbm2,
} from './lib.js';
import { state } from './ui.js';
import { LAND_W, LAND_H, LAND_B64 } from './landmask.js';
import { createMaxBar, createAlmond, createChocoCurl } from './maxbar.js';

export const factories = {};
const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ HERO */
factories.hero = (c) => {
	const { scene, camera } = c;
	camera.fov = 36;
	lights(scene);
	const root = new THREE.Group();
	scene.add(root);

	const blobMat = new THREE.ShaderMaterial({
		uniforms: { uTime: { value: 0 }, uAmp: { value: 0.3 } },
		vertexShader: NOISE_GLSL + /* glsl */`
			uniform float uTime; uniform float uAmp; varying vec3 vView; varying float vN;
			void main(){
				vec3 p = position;
				float n = snoise(p * 0.85 + vec3(uTime * 0.22));
				float n2 = snoise(p * 2.3 - vec3(uTime * 0.35)) * 0.3;
				p += normal * (n + n2) * uAmp;
				vN = n;
				vec4 mv = modelViewMatrix * vec4(p, 1.0);
				vView = mv.xyz;
				gl_Position = projectionMatrix * mv;
			}`,
		fragmentShader: /* glsl */`
			uniform float uTime; varying vec3 vView; varying float vN;
			void main(){
				vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
				vec3 v = normalize(-vView);
				float fres = pow(1.0 - max(dot(n, v), 0.0), 2.0);
				vec3 l = normalize(vec3(0.5, 0.8, 0.6));
				float diff = max(dot(n, l), 0.0);
				float spec = pow(max(dot(reflect(-l, n), v), 0.0), 48.0);
				vec3 iri = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + fres * 1.3 + vN * 0.5 + uTime * 0.04));
				vec3 base = mix(vec3(0.10, 0.14, 0.45), vec3(0.45, 0.22, 0.85), vN * 0.5 + 0.5);
				vec3 col = base * (0.3 + 0.8 * diff) + iri * fres * 1.15 + spec * 0.9;
				gl_FragColor = vec4(col, 1.0);
			}`,
	});
	const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 48), blobMat);
	root.add(blob);

	// inner wire core peeking through
	const core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.25, 1), new THREE.MeshBasicMaterial({ color: C.cyan, wireframe: true, transparent: true, opacity: 0.12 }));
	root.add(core);

	// orbit rings with satellites + labels
	const rings = [];
	const words = [['Product', C.cyan], ['DevOps', C.accent], ['AI', C.pink]];
	words.forEach(([word, col], i) => {
		const pivot = new THREE.Group();
		pivot.rotation.set(rand(-0.6, 0.6) + (i - 1) * 0.5, rand(0, TAU), (i - 1) * 0.6);
		const r = 2.7 + i * 0.45;
		pivot.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 240), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6 })));
		const sat = new THREE.Group();
		const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4 }));
		sat.add(ball);
		const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
		glow.scale.setScalar(0.9);
		sat.add(glow);
		const tag = label(word, 0.36, { color: '#fff', border: `#${new THREE.Color(col).getHexString()}88` });
		tag.position.set(0, 0.42, 0);
		sat.add(tag);
		pivot.add(sat);
		root.add(pivot);
		rings.push({ pivot, sat, r, speed: 0.35 - i * 0.07, phase: (i * TAU) / 3 });
	});

	// data cubes in orbit
	const cubes = [];
	const cubeGeo = new RoundedBoxGeometry(0.22, 0.22, 0.22, 2, 0.04);
	const cubeMats = [C.accent, C.warm, C.cyan, C.gold].map((col) => new THREE.MeshStandardMaterial({ color: col, metalness: 0.6, roughness: 0.25, emissive: col, emissiveIntensity: 0.25 }));
	for (let i = 0; i < 22; i++) {
		const m = new THREE.Mesh(cubeGeo, cubeMats[i % 4]);
		m.userData = { r: rand(2.4, 4.4), a: rand(0, TAU), y: rand(-1.8, 1.8), s: rand(0.15, 0.5) * (i % 2 ? 1 : -1) };
		root.add(m);
		cubes.push(m);
	}
	const dust = sparkles(1600, 4.8, 0xbfd0ff, 0.035, true);
	root.add(dust);
	const dust2 = sparkles(500, 3.2, C.pink, 0.05);
	root.add(dust2);

	let amp = 0.3;
	return {
		update(t, dt) {
			camera.position.z = fitDistance(camera, 9.6, 9.6, 1.0);
			camera.lookAt(0, 0, 0);
			blobMat.uniforms.uTime.value = t;
			amp = damp(amp, c.hover ? 0.5 : 0.3, 3, dt);
			blobMat.uniforms.uAmp.value = amp;
			root.rotation.y = damp(root.rotation.y, c.local.x * 0.6 + c.drag.x + t * 0.06, 3, dt);
			root.rotation.x = damp(root.rotation.x, -c.local.y * 0.35 + c.drag.y, 3, dt);
			blob.rotation.y = t * 0.1;
			core.rotation.set(t * 0.07, -t * 0.1, 0);
			for (const r of rings) {
				const a = r.phase + t * r.speed;
				r.sat.position.set(Math.cos(a) * r.r, Math.sin(a) * r.r, 0);
			}
			for (const m of cubes) {
				const u = m.userData;
				u.a += u.s * dt;
				m.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(t + u.a) * 0.2, Math.sin(u.a) * u.r);
				m.rotation.x += dt; m.rotation.y += dt * 0.7;
			}
			dust.rotation.y = t * 0.03;
			dust2.rotation.y = -t * 0.05;
		},
	};
};

/* ------------------------------------------------------------------ STAT: COINS */
factories.coins = (c) => {
	const { scene, camera } = c;
	lights(scene, C.gold, C.warm);
	camera.position.set(0, 1.4, 7.4);
	camera.lookAt(0, 0.5, 0);
	const g = new THREE.Group();
	scene.add(g);
	const face = canvasTexture(256, 256, (x) => {
		const grd = x.createRadialGradient(128, 110, 10, 128, 128, 128);
		grd.addColorStop(0, '#ffe7a8'); grd.addColorStop(1, '#c98a1b');
		x.fillStyle = grd; x.fillRect(0, 0, 256, 256);
		x.strokeStyle = '#a86e0e'; x.lineWidth = 10; x.beginPath(); x.arc(128, 128, 104, 0, TAU); x.stroke();
		x.fillStyle = '#8a5a08'; x.font = '800 150px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 128, 138);
	});
	const rim = new THREE.MeshStandardMaterial({ color: C.gold, metalness: 1, roughness: 0.25 });
	const faceMat = new THREE.MeshStandardMaterial({ map: face, metalness: 0.85, roughness: 0.3 });
	const geo = new THREE.CylinderGeometry(1, 1, 0.2, 48);
	for (let i = 0; i < 7; i++) {
		const m = new THREE.Mesh(geo, [rim, faceMat, faceMat]);
		m.position.set(rand(-0.06, 0.06), -1 + i * 0.21, rand(-0.06, 0.06));
		m.rotation.y = rand(0, TAU);
		g.add(m);
	}
	const flip = new THREE.Mesh(geo, [rim, faceMat, faceMat]);
	g.add(flip);
	const glints = sparkles(60, 2.2, C.gold, 0.08);
	g.add(glints);
	return {
		update(t) {
			g.rotation.y = t * 0.5 + c.local.x * 0.4;
			const k = (t * 0.6) % 1;
			flip.position.set(0, 0.6 + Math.sin(k * Math.PI) * 1.6, 0);
			flip.rotation.x = k * TAU * 2;
			glints.rotation.y = -t * 0.3;
		},
	};
};

/* ------------------------------------------------------------------ STAT: ROCKET */
factories.rocket = (c) => {
	const { scene, camera } = c;
	lights(scene, C.accent, C.pink);
	camera.position.set(0, 0, 7.5);
	const g = new THREE.Group();
	g.rotation.z = -0.6;
	scene.add(g);
	const profile = [[0, -1.1], [0.32, -1.05], [0.48, -0.6], [0.55, 0.1], [0.5, 0.6], [0.36, 1.0], [0.18, 1.35], [0, 1.55]].map(([x, y]) => new THREE.Vector2(x, y));
	const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), new THREE.MeshPhysicalMaterial({ color: 0xeef1ff, metalness: 0.4, roughness: 0.25, clearcoat: 1 }));
	g.add(body);
	const win = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), new THREE.MeshPhysicalMaterial({ color: C.cyan, emissive: C.cyan, emissiveIntensity: 0.6, roughness: 0.05 }));
	win.position.set(0, 0.5, 0.47); win.scale.z = 0.4;
	g.add(win);
	const ringWin = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 8, 32), new THREE.MeshStandardMaterial({ color: 0x9aa3c7, metalness: 1, roughness: 0.3 }));
	ringWin.position.copy(win.position); ringWin.position.z += 0.01;
	g.add(ringWin);
	const finMat = new THREE.MeshStandardMaterial({ color: C.accent, metalness: 0.5, roughness: 0.3, emissive: C.accent, emissiveIntensity: 0.2 });
	const finShape = new THREE.Shape(); finShape.moveTo(0, 0); finShape.lineTo(0.5, -0.45); finShape.lineTo(0.5, -0.75); finShape.lineTo(0, -0.45); finShape.closePath();
	const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.05, bevelEnabled: false });
	for (let i = 0; i < 3; i++) {
		const f = new THREE.Mesh(finGeo, finMat);
		const holder = new THREE.Group();
		holder.rotation.y = (i / 3) * TAU;
		f.position.set(0.4, -0.4, -0.025);
		holder.add(f);
		g.add(holder);
	}
	const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
	const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.2, 20, 1, true), flameMat);
	flame.rotation.x = Math.PI; flame.position.y = -1.7;
	g.add(flame);
	const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
	flame2.rotation.x = Math.PI; flame2.position.y = -1.45;
	g.add(flame2);
	// speed streaks
	const N = 40, pos = new Float32Array(N * 6);
	const streakGeo = new THREE.BufferGeometry();
	streakGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	const streaks = new THREE.LineSegments(streakGeo, new THREE.LineBasicMaterial({ color: 0x9fb3ff, transparent: true, opacity: 0.45 }));
	scene.add(streaks);
	const sd = [...Array(N)].map(() => ({ x: rand(-4, 4), y: rand(-4, 4), s: rand(3, 8), l: rand(0.3, 1) }));
	return {
		update(t, dt) {
			g.position.y = Math.sin(t * 2) * 0.12;
			g.rotation.y = t * 0.8;
			g.rotation.z = -0.6 + c.local.x * 0.2;
			const f = 1 + Math.sin(t * 40) * 0.12 + Math.sin(t * 23) * 0.08;
			flame.scale.set(1, f, 1); flame2.scale.set(1, f * 1.1, 1);
			for (let i = 0; i < N; i++) {
				const s = sd[i];
				s.y -= s.s * dt;
				s.x += s.s * dt * 0.68;
				if (s.y < -4.5) { s.y = 4.5; s.x = rand(-7, 3); }
				pos.set([s.x, s.y, -2, s.x - s.l * 0.68, s.y + s.l, -2], i * 6);
			}
			// streaks travel opposite the rocket heading
			streakGeo.attributes.position.needsUpdate = true;
		},
	};
};

/* ------------------------------------------------------------------ STAT: CHART */
factories.chart = (c) => {
	const { scene, camera } = c;
	lights(scene, C.mint, C.accent);
	camera.position.set(2.3, 2.3, 3.9);
	camera.lookAt(0, 1.5, 0);
	const g = new THREE.Group();
	scene.add(g);
	const heights = [0.8, 1.5, 2.3, 3.2];
	const cols = [0x4b6bff, 0x7a6bff, 0xb87cff, 0x5ef2c2];
	const bars = heights.map((h, i) => {
		const geo = new RoundedBoxGeometry(0.55, 1, 0.55, 3, 0.08);
		geo.translate(0, 0.5, 0);
		const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: cols[i], metalness: 0.3, roughness: 0.2, clearcoat: 1, emissive: cols[i], emissiveIntensity: 0.15 }));
		m.position.x = -1.2 + i * 0.8;
		g.add(m);
		return { m, h };
	});
	const grid = new THREE.GridHelper(4.4, 11, 0x6b8aff, 0x2a2f55);
	grid.material.transparent = true; grid.material.opacity = 0.5;
	g.add(grid);
	const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.6, 0.9, 0.6), new THREE.Vector3(-0.4, 1.7, 0.6), new THREE.Vector3(0.4, 2.6, 0.6), new THREE.Vector3(1.5, 3.7, 0.6)]);
	const arrowMat = new THREE.MeshBasicMaterial({ color: C.gold });
	const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.04, 8), arrowMat);
	g.add(tube);
	const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 16), arrowMat);
	head.position.copy(curve.getPoint(1));
	head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangent(1));
	g.add(head);
	const tag = label('2×–4× ROAS', 0.38, { color: '#ffe3a3' });
	tag.position.set(-0.6, 3.6, 0.6);
	g.add(tag);
	const total = tube.geometry.index.count;
	return {
		update(t) {
			const k = (t * 0.25) % 1;
			const grow = easeOut(k / 0.5);
			bars.forEach((b, i) => { b.m.scale.y = Math.max(0.01, b.h * easeOut(clamp((k - i * 0.08) / 0.45, 0, 1))); });
			tube.geometry.setDrawRange(0, Math.floor((total * clamp((k - 0.3) / 0.35, 0, 1)) / 3) * 3);
			head.visible = k > 0.64;
			tag.material.opacity = clamp((k - 0.6) * 5, 0, 1) * (k > 0.95 ? (1 - k) * 20 : 1);
			g.rotation.y = Math.sin(t * 0.5) * 0.35 + c.local.x * 0.3 + grow * 0;
		},
	};
};

/* ------------------------------------------------------------------ STAT: LANGUAGE ORBIT */
factories.orbit = (c) => {
	const { scene, camera } = c;
	lights(scene, C.cyan, C.accent);
	camera.position.set(0, 0.6, 7.0);
	camera.lookAt(0, 0, 0);
	const g = new THREE.Group();
	scene.add(g);
	const planet = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 3), new THREE.MeshPhysicalMaterial({ color: 0x1b2a6b, metalness: 0.3, roughness: 0.35, clearcoat: 1, flatShading: true, emissive: 0x0b1440 }));
	g.add(planet);
	g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.08, 3), new THREE.MeshBasicMaterial({ color: C.cyan, wireframe: true, transparent: true, opacity: 0.25 })));
	const words = ['Hola', 'Bonjour', 'नमस्ते', 'Ciao', 'Olá', 'Hallo', 'Привет', 'مرحبا'];
	const items = words.map((w, i) => {
		const s = label(w, 0.5, { size: 60, color: '#e9f7ff' });
		g.add(s);
		return { s, r: 2.1 + (i % 3) * 0.2, a: (i / words.length) * TAU, tilt: (i % 2 ? 0.5 : -0.4), sp: 0.4 + (i % 3) * 0.08 };
	});
	const moons = [];
	for (let i = 0; i < 30; i++) {
		const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: [C.cyan, C.pink, C.gold, C.mint][i % 4] }));
		g.add(m);
		moons.push({ m, r: rand(1.4, 2.6), a: rand(0, TAU), tilt: rand(-1.2, 1.2), sp: rand(0.4, 1.2) });
	}
	return {
		update(t, dt) {
			planet.rotation.y = t * 0.3;
			for (const it of items) {
				it.a += it.sp * dt * 0.5;
				it.s.position.set(Math.cos(it.a) * it.r, Math.sin(it.a) * it.r * Math.sin(it.tilt) * 0.6, Math.sin(it.a) * it.r);
				it.s.material.opacity = 0.35 + 0.65 * clamp((it.s.position.z + 1.5) / 3, 0, 1);
			}
			for (const o of moons) {
				o.a += o.sp * dt;
				o.m.position.set(Math.cos(o.a) * o.r, Math.sin(o.a) * Math.sin(o.tilt) * o.r, Math.sin(o.a) * Math.cos(o.tilt) * o.r);
			}
			g.rotation.x = -c.local.y * 0.3;
			g.rotation.z = c.local.x * 0.2;
		},
	};
};

/* ------------------------------------------------------------------ STAT: FILM REEL */
factories.reel = (c) => {
	const { scene, camera } = c;
	lights(scene, C.pink, C.accent);
	camera.position.set(0, 0, 8.4);
	const g = new THREE.Group();
	scene.add(g);
	const reel = new THREE.Group();
	reel.position.set(-0.9, 0.5, 0);
	g.add(reel);
	const metal = new THREE.MeshStandardMaterial({ color: 0xc7cbe0, metalness: 1, roughness: 0.28 });
	const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.12, 56), metal);
	disc.rotation.x = Math.PI / 2;
	reel.add(disc);
	const holeMat = new THREE.MeshStandardMaterial({ color: 0x0c0d18, roughness: 0.8 });
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * TAU;
		const h = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 24), holeMat);
		h.rotation.x = Math.PI / 2;
		h.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.005);
		reel.add(h);
	}
	const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 24), new THREE.MeshStandardMaterial({ color: C.pink, metalness: 0.6, roughness: 0.3, emissive: C.pink, emissiveIntensity: 0.3 }));
	hub.rotation.x = Math.PI / 2;
	reel.add(hub);
	const frameTex = canvasTexture(128, 96, (x) => {
		x.fillStyle = '#111'; x.fillRect(0, 0, 128, 96);
		x.fillStyle = '#eee';
		for (let i = 0; i < 6; i++) { x.fillRect(6 + i * 21, 4, 10, 8); x.fillRect(6 + i * 21, 84, 10, 8); }
		const grd = x.createLinearGradient(0, 16, 128, 80);
		grd.addColorStop(0, '#6b8aff'); grd.addColorStop(1, '#ff6bb5');
		x.fillStyle = grd; x.fillRect(8, 18, 112, 60);
		x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.moveTo(54, 34); x.lineTo(78, 48); x.lineTo(54, 62); x.fill();
	});
	const curve = new THREE.CatmullRomCurve3([
		new THREE.Vector3(-0.9, -0.75, 0.1), new THREE.Vector3(0.2, -1.3, 0.3), new THREE.Vector3(1.4, -0.9, 0.6),
		new THREE.Vector3(2.2, 0.2, 0.2), new THREE.Vector3(2.0, 1.6, -0.3), new THREE.Vector3(1.0, 2.6, -0.6),
	]);
	const frames = [];
	const fGeo = new THREE.PlaneGeometry(0.62, 0.46);
	const fMat = new THREE.MeshBasicMaterial({ map: frameTex, side: THREE.DoubleSide, transparent: true, toneMapped: false });
	for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(fGeo, fMat); g.add(m); frames.push(m); }
	const tmp = new THREE.Vector3();
	return {
		update(t) {
			reel.rotation.z = -t * 1.6;
			frames.forEach((m, i) => {
				const u = (i / frames.length + t * 0.08) % 1;
				curve.getPointAt(u, m.position);
				curve.getTangentAt(u, tmp);
				m.rotation.set(0, 0, Math.atan2(tmp.y, tmp.x));
				m.material.opacity = 1;
				m.scale.setScalar(Math.sin(u * Math.PI) * 0.4 + 0.75);
			});
			g.rotation.y = Math.sin(t * 0.6) * 0.4 + c.local.x * 0.3;
		},
	};
};

/* ------------------------------------------------------------------ ABOUT: PHOTO CARD */
factories.photo = (c) => {
	const { scene, camera } = c;
	lights(scene);
	camera.fov = 35;
	const card = new THREE.Group();
	scene.add(card);
	const W = 3.4, H = 2.55;
	const frame = new THREE.Mesh(new RoundedBoxGeometry(W + 0.24, H + 0.24, 0.14, 5, 0.1), new THREE.MeshPhysicalMaterial({ color: 0x10132a, metalness: 0.6, roughness: 0.25, clearcoat: 1, iridescence: 0.6 }));
	card.add(frame);
	const photo = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: texture(c.data.src), toneMapped: false }));
	photo.position.z = 0.075;
	card.add(photo);
	const glare = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.ShaderMaterial({
		transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
		uniforms: { uPos: { value: new THREE.Vector2() } },
		vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
		fragmentShader: 'uniform vec2 uPos; varying vec2 vUv; void main(){ float d = length(vUv - (0.5 + uPos * 0.6)); float s = smoothstep(0.7, 0.0, d) * 0.22; float band = smoothstep(0.08, 0.0, abs(vUv.x + vUv.y - 1.0 - uPos.x)) * 0.08; gl_FragColor = vec4(vec3(1.0), s + band); }',
	}));
	glare.position.z = 0.08;
	card.add(glare);
	// name plate
	const plate = label('Nicket Uttarwar', 0.32, { sub: 'Product · DevOps · AI', color: '#fff' });
	plate.position.set(-W / 2 + 1.0, -H / 2 - 0.05, 0.4);
	card.add(plate);
	// halo ring + shards
	const halo = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.02, 8, 200), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.55 }));
	halo.position.z = -0.6;
	scene.add(halo);
	const halo2 = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.008, 8, 200), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.45 }));
	halo2.position.z = -0.8;
	scene.add(halo2);
	const shards = [];
	const shardGeo = new THREE.TetrahedronGeometry(0.12, 0);
	const shardMats = [C.accent, C.warm, C.cyan, C.pink].map((col) => new THREE.MeshStandardMaterial({ color: col, metalness: 0.5, roughness: 0.3, emissive: col, emissiveIntensity: 0.3 }));
	for (let i = 0; i < 48; i++) {
		const m = new THREE.Mesh(shardGeo, shardMats[i % 4]);
		m.userData = { a: rand(0, TAU), r: rand(2.2, 3.4), y: rand(-1.8, 1.8), s: rand(0.1, 0.35), z: rand(-1.2, 0.8) };
		m.scale.setScalar(rand(0.6, 1.6));
		scene.add(m);
		shards.push(m);
	}
	scene.add(sparkles(300, 3.6, 0xffffff, 0.03));
	return {
		update(t, dt) {
			camera.position.z = fitDistance(camera, W + 1.4, H + 1.6, 1.0);
			const rx = -c.local.y * 0.28 + c.drag.y, ry = c.local.x * 0.38 + c.drag.x;
			card.rotation.x = damp(card.rotation.x, rx, 5, dt);
			card.rotation.y = damp(card.rotation.y, ry, 5, dt);
			card.position.y = Math.sin(t * 0.8) * 0.06;
			glare.material.uniforms.uPos.value.set(-card.rotation.y, card.rotation.x);
			halo.rotation.set(Math.sin(t * 0.3) * 0.3, Math.cos(t * 0.2) * 0.3, t * 0.2);
			halo2.rotation.set(Math.cos(t * 0.25) * 0.4, Math.sin(t * 0.3) * 0.2, -t * 0.15);
			for (const m of shards) {
				const u = m.userData;
				u.a += u.s * dt;
				m.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(t + u.a) * 0.15, u.z + Math.sin(u.a) * 0.6);
				m.rotation.x += dt; m.rotation.z += dt * 0.6;
			}
		},
	};
};

/* ------------------------------------------------------------------ EDUCATION: MEDAL */
factories.medal = (c) => {
	const { scene, camera } = c;
	lights(scene, C.gold, C.accent);
	camera.position.set(0, 0, 6.2);
	const color = c.data.color || '#6b8aff';
	const front = canvasTexture(512, 512, () => {});
	const draw = (img) => {
		const x = front.image.getContext('2d');
		const grd = x.createRadialGradient(200, 180, 20, 256, 256, 256);
		grd.addColorStop(0, '#ffe6a6'); grd.addColorStop(1, '#b07818');
		x.fillStyle = grd; x.fillRect(0, 0, 512, 512);
		x.fillStyle = '#fff'; x.beginPath(); x.arc(256, 256, 196, 0, TAU); x.fill();
		x.strokeStyle = color; x.lineWidth = 14; x.stroke();
		if (img) {
			const s = 260 / Math.max(img.naturalWidth || 260, img.naturalHeight || 260);
			const w = (img.naturalWidth || 260) * s, h = (img.naturalHeight || 260) * s;
			// Cylinder cap UVs run 90° clockwise once the coin is stood up, so draw the logo 90° counter-clockwise.
			x.save(); x.translate(256, 256); x.rotate(-Math.PI / 2);
			x.drawImage(img, -w / 2, -h / 2, w, h);
			x.restore();
		}
		front.needsUpdate = true;
	};
	draw(null);
	const img = new Image();
	img.onload = () => draw(img);
	img.src = c.data.logo;
	const back = canvasTexture(512, 512, (x) => {
		x.fillStyle = color; x.fillRect(0, 0, 512, 512);
		x.strokeStyle = '#ffd77a'; x.lineWidth = 16; x.beginPath(); x.arc(256, 256, 200, 0, TAU); x.stroke();
		x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
		x.font = '800 150px Inter, system-ui, sans-serif';
		x.save(); x.translate(256, 256); x.rotate(-Math.PI / 2); x.fillText(c.data.year || '', 0, 0); x.restore();
	});
	const rim = new THREE.MeshStandardMaterial({ color: C.gold, metalness: 1, roughness: 0.2 });
	const medal = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.18, 72), [
		rim,
		new THREE.MeshStandardMaterial({ map: front, metalness: 0.25, roughness: 0.35 }),
		new THREE.MeshStandardMaterial({ map: back, metalness: 0.4, roughness: 0.35 }),
	]);
	medal.rotation.x = Math.PI / 2;
	const spin = new THREE.Group();
	spin.add(medal);
	scene.add(spin);
	const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.015, 8, 160), new THREE.MeshBasicMaterial({ color: C.gold, transparent: true, opacity: 0.5 }));
	scene.add(ring);
	const sp = sparkles(90, 2.4, C.gold, 0.07, true);
	scene.add(sp);
	return {
		update(t, dt) {
			spin.rotation.y = damp(spin.rotation.y, Math.sin(t * 0.7) * 0.6 + c.local.x * 0.6 + (c.hover ? Math.PI : 0), 3, dt);
			spin.rotation.x = Math.sin(t * 0.9) * 0.12;
			spin.position.y = Math.sin(t * 1.2) * 0.08;
			ring.rotation.set(1.2 + Math.sin(t * 0.5) * 0.2, t * 0.3, 0);
			sp.rotation.z = t * 0.2;
		},
	};
};

/* ------------------------------------------------------------------ HERITAGE: MAX PROTEIN BAR */
factories.bars = (c) => {
	const { scene, camera } = c;
	lights(scene, C.warm, C.gold, 1.15);
	camera.fov = 34;
	const g = new THREE.Group();
	scene.add(g);
	// hero bar
	const hero = new THREE.Group();
	const bar = createMaxBar();
	hero.add(bar);
	g.add(hero);
	const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
	shadow.rotation.x = -Math.PI / 2;
	shadow.scale.set(1, 0.35, 1);
	shadow.position.y = -1.25;
	g.add(shadow);
	// smaller bars, almonds and chocolate curls in orbit
	const orbiters = [];
	for (let i = 0; i < 4; i++) {
		const m = createMaxBar();
		m.scale.setScalar(0.38);
		orbiters.push({ m, r: 2.3, a: (i / 4) * TAU, y: (i % 2 ? 0.95 : -0.85), sp: 0.22, spin: new THREE.Vector3(rand(-0.6, 0.6), rand(0.3, 0.8), rand(-0.3, 0.3)) });
	}
	for (let i = 0; i < 12; i++) {
		const m = createAlmond();
		orbiters.push({ m, r: rand(1.7, 2.9), a: rand(0, TAU), y: rand(-1.3, 1.4), sp: rand(0.15, 0.35), spin: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)) });
	}
	for (let i = 0; i < 6; i++) {
		const m = createChocoCurl();
		m.scale.setScalar(rand(0.9, 1.4));
		orbiters.push({ m, r: rand(1.9, 2.8), a: rand(0, TAU), y: rand(-1.2, 1.3), sp: rand(0.15, 0.3), spin: new THREE.Vector3(rand(-0.8, 0.8), rand(-0.8, 0.8), rand(-0.8, 0.8)) });
	}
	for (const o of orbiters) { o.m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6)); g.add(o.m); }
	const tag = label('Max Protein Daily', 0.3, { sub: 'Choco Almond · Naturell, India', color: '#fff' });
	tag.position.set(0, 1.25, 0);
	g.add(tag);
	g.add(sparkles(220, 3.6, C.gold, 0.045));
	return {
		update(t, dt) {
			camera.position.set(0, 0.35, fitDistance(camera, 5.4, 3.6, 1.0));
			camera.lookAt(0, 0, 0);
			hero.rotation.y = damp(hero.rotation.y, c.drag.x + Math.sin(t * 0.45) * 0.55 + c.local.x * 0.35, 4, dt);
			hero.rotation.x = damp(hero.rotation.x, 0.12 + c.drag.y * 0.6 - c.local.y * 0.15, 4, dt);
			hero.rotation.z = Math.sin(t * 0.6) * 0.05;
			hero.position.y = Math.sin(t * 0.9) * 0.08;
			shadow.material.opacity = 0.3 - hero.position.y * 0.5;
			for (const o of orbiters) {
				const a = o.a + t * o.sp;
				o.m.position.set(Math.cos(a) * o.r, o.y + Math.sin(t * 0.8 + o.a) * 0.15, Math.sin(a) * o.r * 0.7 - 0.4);
				o.m.rotation.x += o.spin.x * dt; o.m.rotation.y += o.spin.y * dt; o.m.rotation.z += o.spin.z * dt * 0.5;
			}
		},
	};
};

/* ------------------------------------------------------------------ HERITAGE: MILESTONE STAIRS */
factories.stairs = (c) => {
	const { scene, camera } = c;
	lights(scene, C.gold, C.accent, 1.1);
	camera.fov = 38;
	const g = new THREE.Group();
	scene.add(g);
	const steps = [
		{ h: 0.5, t: '2003', s: 'Naturell founded', col: 0x4b6bff },
		{ h: 1.0, t: '2007', s: 'Into healthy snacking', col: 0x8a6bff },
		{ h: 1.8, t: 'FY24', s: '≈ ₹129 crore revenue', col: 0xd07cff },
		{ h: 2.9, t: '2024', s: 'Sold to Zydus · ₹390 crore', col: 0xffc66b },
	];
	const base = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.9, 0.25, 72), new THREE.MeshPhysicalMaterial({ color: 0x0f1228, metalness: 0.5, roughness: 0.35, clearcoat: 1 }));
	base.position.y = -0.125;
	g.add(base);
	const baseRing = new THREE.Mesh(new THREE.TorusGeometry(3.75, 0.025, 8, 200), new THREE.MeshBasicMaterial({ color: C.accent }));
	baseRing.rotation.x = Math.PI / 2;
	g.add(baseRing);
	const grid = new THREE.PolarGridHelper(3.5, 16, 5, 64, 0x2e3a7a, 0x1d2350);
	grid.position.y = 0.01;
	g.add(grid);
	const blocks = steps.map((s, i) => {
		const geo = new RoundedBoxGeometry(1.25, 1, 1.25, 4, 0.12);
		geo.translate(0, 0.5, 0);
		const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: s.col, metalness: 0.35, roughness: 0.2, clearcoat: 1, emissive: s.col, emissiveIntensity: 0.12 }));
		m.position.set(-2.4 + i * 1.6, 0, (i % 2 ? -0.35 : 0.35));
		m.scale.y = 0.001;
		g.add(m);
		const tag = label(s.t, 0.5, { sub: s.s, color: '#fff' });
		tag.position.set(m.position.x, s.h + 0.75, m.position.z + 0.3);
		tag.material.opacity = 0;
		g.add(tag);
		return { m, tag, s };
	});
	const hopper = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), new THREE.MeshStandardMaterial({ color: C.cyan, emissive: C.cyan, emissiveIntensity: 1.5 }));
	g.add(hopper);
	const hopGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: C.cyan, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
	hopGlow.scale.setScalar(1.1);
	hopper.add(hopGlow);
	g.add(sparkles(160, 4.5, C.gold, 0.05));
	return {
		update(t, dt) {
			camera.position.set(0, 2.6, fitDistance(camera, 8.4, 5.6, 0.92));
			camera.lookAt(0, 1.6, 0);
			const age = c.age;
			blocks.forEach((b, i) => {
				const k = easeOut((age - 0.1 - i * 0.2) / 0.8);
				b.m.scale.y = Math.max(0.001, b.s.h * k);
				b.tag.material.opacity = clamp((age - 0.5 - i * 0.2) * 2, 0, 1);
			});
			// hop across the tops
			const cycle = (t * 0.45) % steps.length;
			const i = Math.floor(cycle), f = cycle - i;
			const a = blocks[i], b = blocks[(i + 1) % blocks.length];
			const ay = a.m.scale.y + 0.17, by = b.m.scale.y + 0.17;
			if (i === steps.length - 1) {
				hopper.position.set(lerp(a.m.position.x, b.m.position.x, easeInOut(f)), lerp(ay, by, f) + Math.sin(f * Math.PI) * 3.2, lerp(a.m.position.z, b.m.position.z, f));
			} else {
				hopper.position.set(lerp(a.m.position.x, b.m.position.x, f), lerp(ay, by, f) + Math.sin(f * Math.PI) * 0.9, lerp(a.m.position.z, b.m.position.z, f));
			}
			g.rotation.y = damp(g.rotation.y, c.drag.x + Math.sin(t * 0.3) * 0.25 + c.local.x * 0.25, 4, dt);
		},
	};
};

/* ------------------------------------------------------------------ EXPERIENCE: DNA HELIX TIMELINE */
factories.helix = (c) => {
	const { scene, camera } = c;
	lights(scene, C.accent, C.warm, 1.1);
	camera.fov = 40;
	const g = new THREE.Group();
	scene.add(g);
	const TURNS = 2.4, H = 11, R = 1.5, N = 240;
	const ptsA = [], ptsB = [];
	for (let i = 0; i <= N; i++) {
		const k = i / N, a = k * TAU * TURNS, y = H / 2 - k * H;
		ptsA.push(new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R));
		ptsB.push(new THREE.Vector3(Math.cos(a + Math.PI) * R, y, Math.sin(a + Math.PI) * R));
	}
	const curveA = new THREE.CatmullRomCurve3(ptsA), curveB = new THREE.CatmullRomCurve3(ptsB);
	g.add(new THREE.Mesh(new THREE.TubeGeometry(curveA, 400, 0.06, 10), new THREE.MeshStandardMaterial({ color: C.accent, emissive: C.accent, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.3 })));
	g.add(new THREE.Mesh(new THREE.TubeGeometry(curveB, 400, 0.06, 10), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.3 })));
	const rungMat = new THREE.MeshStandardMaterial({ color: 0x9fb3ff, transparent: true, opacity: 0.35, metalness: 0.3, roughness: 0.4 });
	const rungGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 6);
	for (let i = 0; i <= N; i += 6) {
		const a = ptsA[i], b = ptsB[i];
		const m = new THREE.Mesh(rungGeo, rungMat);
		m.position.copy(a).add(b).multiplyScalar(0.5);
		m.scale.y = a.distanceTo(b);
		m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
		g.add(m);
	}
	const roles = [
		['Family Office', 'Co-manager · Now'], ['MindLight', 'Co-founder & CIO · 2025'],
		['Sudokra', 'Founder & CEO · 2022'], ['Qventus', 'DevOps & TPM · 2017'], ['Oodles', 'Product Manager · 2016'],
	];
	const nodeCols = [C.gold, C.pink, C.warm, C.cyan, C.accent];
	const nodes = roles.map(([name, sub], i) => {
		const u = (i + 0.5) / roles.length;
		const p = curveA.getPointAt(u);
		const grp = new THREE.Group();
		grp.position.copy(p);
		const col = nodeCols[i];
		const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.2 });
		const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 3), mat);
		grp.add(orb);
		const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: 0.5 }));
		grp.add(shell);
		const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 }));
		glow.scale.setScalar(1.6);
		grp.add(glow);
		const tag = label(name, 0.44, { sub, color: '#fff' });
		const out = new THREE.Vector3(p.x, 0, p.z).normalize();
		tag.position.copy(out.multiplyScalar(1.5)).add(new THREE.Vector3(0, 0.55, 0));
		grp.add(tag);
		g.add(grp);
		return { grp, orb, shell, glow, tag, mat, p, angle: Math.atan2(-p.x, p.z) };
	});
	// flowing particles
	const P = 260, ppos = new Float32Array(P * 3);
	const pgeo = new THREE.BufferGeometry();
	pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
	g.add(new THREE.Points(pgeo, new THREE.PointsMaterial({ size: 0.09, color: 0xdfe6ff, map: dotTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
	const pu = [...Array(P)].map(() => [Math.random(), Math.random() < 0.5, rand(0.02, 0.06)]);
	const tmp = new THREE.Vector3();
	scene.add(sparkles(400, 7, 0x9fb3ff, 0.04));
	let camY = nodes[0].p.y, rotY = nodes[0].angle;
	return {
		update(t, dt) {
			const active = clamp(state.activeRole, 0, nodes.length - 1);
			const n = nodes[active];
			camY = damp(camY, n.p.y, 3, dt);
			rotY = dampAngle(rotY, n.angle, 2.5, dt);
			g.rotation.y = rotY + c.drag.x + Math.sin(t * 0.4) * 0.08;
			const dist = fitDistance(camera, 6, 5.2, 1.0);
			camera.position.set(0, camY + 0.8, dist);
			camera.lookAt(0, camY, 0);
			nodes.forEach((nd, i) => {
				const on = i === active;
				const s = damp(nd.orb.scale.x, on ? 1.6 : 0.8, 5, dt);
				nd.orb.scale.setScalar(s);
				nd.shell.scale.setScalar(s * (1 + Math.sin(t * 3) * 0.06));
				nd.shell.rotation.y = t * (on ? 1.2 : 0.3);
				nd.glow.material.opacity = on ? 0.9 : 0.25;
				nd.tag.material.opacity = damp(nd.tag.material.opacity, on ? 1 : 0.35, 5, dt);
				nd.mat.emissiveIntensity = on ? 1.4 + Math.sin(t * 4) * 0.3 : 0.5;
			});
			for (let i = 0; i < P; i++) {
				const q = pu[i];
				q[0] = (q[0] + q[2] * dt) % 1;
				(q[1] ? curveA : curveB).getPointAt(q[0], tmp);
				ppos[i * 3] = tmp.x * 1.04; ppos[i * 3 + 1] = tmp.y; ppos[i * 3 + 2] = tmp.z * 1.04;
			}
			pgeo.attributes.position.needsUpdate = true;
		},
	};
};

/* ------------------------------------------------------------------ LIFE: GLOBE */
const PLACES = [
	{ name: 'Bay Area', sub: 'Born here · back again', lat: 37.6, lon: -122.15 },
	{ name: 'London', sub: 'Age 5 · Westminster', lat: 51.5, lon: -0.13 },
	{ name: 'Mumbai', sub: 'Age 6 onwards', lat: 19.08, lon: 72.88 },
	{ name: 'Cincinnati', sub: 'College · CS', lat: 39.1, lon: -84.51 },
	{ name: 'Bay Area', sub: 'Back to the Bay', lat: 37.6, lon: -122.15, same: 0 },
];
function ll(lat, lon, r) {
	const phi = THREE.MathUtils.degToRad(90 - lat), th = THREE.MathUtils.degToRad(lon + 180);
	return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
}
let landBits;
function isLand(lat, lon) {
	if (!landBits) landBits = Uint8Array.from(atob(LAND_B64), (ch) => ch.charCodeAt(0));
	const j = clamp(Math.floor(((90 - lat) / 180) * LAND_H), 0, LAND_H - 1);
	const i = clamp(Math.floor(((lon + 180) / 360) * LAND_W), 0, LAND_W - 1);
	const k = j * LAND_W + i;
	return (landBits[k >> 3] >> (k & 7)) & 1;
}

factories.globe = (c) => {
	const { scene, camera } = c;
	lights(scene, C.cyan, C.accent, 0.9);
	camera.fov = 36;
	const R = 2;
	const tilt = new THREE.Group();
	const spin = new THREE.Group();
	tilt.add(spin);
	scene.add(tilt);
	spin.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.985, 72, 48), new THREE.MeshStandardMaterial({ color: 0x070b24, roughness: 0.85, metalness: 0.1, emissive: 0x040822, envMapIntensity: 0.15 })));

	// land as dots
	const dots = [];
	const NS = 26000, ga = Math.PI * (3 - Math.sqrt(5));
	for (let i = 0; i < NS; i++) {
		const y = 1 - (i / (NS - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
		const lat = THREE.MathUtils.radToDeg(Math.asin(y));
		const v = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
		// convert to lon consistent with ll()
		const lon = THREE.MathUtils.radToDeg(Math.atan2(v.z, -v.x)) - 180;
		const L = ((lon + 540) % 360) - 180;
		if (isLand(lat, L)) dots.push(v.multiplyScalar(R));
	}
	const dpos = new Float32Array(dots.length * 3), dcol = new Float32Array(dots.length * 3);
	const cA = new THREE.Color(C.cyan), cB = new THREE.Color(C.accent), cT = new THREE.Color();
	dots.forEach((v, i) => {
		dpos.set([v.x, v.y, v.z], i * 3);
		cT.copy(cA).lerp(cB, (v.y / R + 1) / 2);
		dcol.set([cT.r, cT.g, cT.b], i * 3);
	});
	const dgeo = new THREE.BufferGeometry();
	dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
	dgeo.setAttribute('color', new THREE.BufferAttribute(dcol, 3));
	spin.add(new THREE.Points(dgeo, new THREE.PointsMaterial({ size: 0.06, vertexColors: true, map: dotTexture(), transparent: true, depthWrite: false, toneMapped: false })));

	// graticule
	const gratMat = new THREE.LineBasicMaterial({ color: 0x3a4a9a, transparent: true, opacity: 0.35 });
	for (let lat = -60; lat <= 60; lat += 30) {
		const pts = []; for (let lon = -180; lon <= 180; lon += 4) pts.push(ll(lat, lon, R * 1.002));
		spin.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gratMat));
	}
	for (let lon = -180; lon < 180; lon += 30) {
		const pts = []; for (let lat = -90; lat <= 90; lat += 4) pts.push(ll(lat, lon, R * 1.002));
		spin.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gratMat));
	}

	// atmosphere
	const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.15, 64, 48), new THREE.ShaderMaterial({
		side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
		vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
		fragmentShader: 'varying vec3 vN; void main(){ float i = pow(max(0.62 - dot(vN, vec3(0.0, 0.0, 1.0)), 0.0), 3.0) * 1.6; gl_FragColor = vec4(0.25, 0.6, 1.0, 1.0) * i; }',
	}));
	scene.add(atmo);

	// pins
	const pins = PLACES.map((pl, i) => {
		const pos = ll(pl.lat, pl.lon, R);
		const grp = new THREE.Group();
		grp.position.copy(pos);
		grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
		const col = [C.pink, C.gold, C.mint, C.warm, C.cyan][i];
		const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6), new THREE.MeshBasicMaterial({ color: col }));
		stick.position.y = 0.16;
		grp.add(stick);
		const head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: col }));
		head.position.y = 0.33;
		grp.add(head);
		const ring = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.1, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
		ring.rotation.x = -Math.PI / 2;
		ring.position.y = 0.01;
		grp.add(ring);
		const tag = label(pl.name, 0.36, { sub: pl.sub, color: '#fff', size: 60 });
		tag.position.y = 0.66;
		grp.add(tag);
		spin.add(grp);
		return { grp, ring, tag, head, pos, pl };
	});

	// arcs between consecutive places
	const arcs = [];
	for (let i = 0; i < PLACES.length - 1; i++) {
		const a = pins[i].pos, b = pins[i + 1].pos;
		const d = a.distanceTo(b);
		const mid = a.clone().add(b).normalize().multiplyScalar(R + d * 0.35 + 0.15);
		const curve = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
		const geo = new THREE.TubeGeometry(curve, 120, 0.014, 6);
		const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: [C.pink, C.gold, C.mint, C.warm][i], transparent: true, opacity: 0.95 }));
		geo.setDrawRange(0, 0);
		spin.add(m);
		const comet = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
		comet.scale.setScalar(0.3);
		spin.add(comet);
		arcs.push({ m, geo, curve, comet, prog: 0, total: geo.index.count });
	}

	// moon + orbit ring
	const orbit = new THREE.Group();
	orbit.rotation.set(0.4, 0, 0.25);
	scene.add(orbit);
	orbit.add(new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.006, 6, 200), new THREE.MeshBasicMaterial({ color: 0x6b8aff, transparent: true, opacity: 0.4 })));
	const moon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), new THREE.MeshStandardMaterial({ color: 0xcfd6ff, roughness: 0.9 }));
	orbit.add(moon);
	scene.add(sparkles(600, 9, 0xbfd0ff, 0.035, true));

	let rotY = 0, rotX = 0;
	const tmp = new THREE.Vector3();
	return {
		update(t, dt) {
			camera.position.set(0, 0, fitDistance(camera, 6.6, 6.6, 1.0));
			camera.lookAt(0, 0, 0);
			const active = clamp(state.activePlace, 0, PLACES.length - 1);
			const p = pins[active].pos;
			rotY = dampAngle(rotY, Math.atan2(-p.x, p.z), 2.2, dt);
			rotX = damp(rotX, THREE.MathUtils.degToRad(PLACES[active].lat) * 0.75, 2.2, dt);
			spin.rotation.y = rotY + c.drag.x;
			tilt.rotation.x = rotX + c.drag.y * 0.5;
			// the journey starts and ends in the Bay Area: the last stop reuses the first pin
			const shown = PLACES[active].same ?? active;
			pins.forEach((pn, i) => {
				if (PLACES[i].same !== undefined) { pn.grp.visible = false; return; }
				const on = i === shown;
				const k = (t * 0.8 + i * 0.2) % 1;
				pn.ring.scale.setScalar(1 + k * (on ? 4 : 2));
				pn.ring.material.opacity = (1 - k) * (on ? 1 : 0.5);
				pn.tag.material.opacity = damp(pn.tag.material.opacity, on ? 1 : i <= active ? 0.45 : 0.15, 4, dt);
				pn.head.scale.setScalar(on ? 1.5 + Math.sin(t * 5) * 0.2 : 1);
			});
			arcs.forEach((a, i) => {
				const target = i < active ? 1 : 0;
				a.prog = damp(a.prog, target, 2.5, dt);
				a.geo.setDrawRange(0, Math.floor((a.total * a.prog) / 3) * 3);
				const u = i < active ? (t * 0.35 + i * 0.3) % 1 : a.prog;
				a.curve.getPoint(Math.min(u, a.prog), tmp);
				a.comet.position.copy(tmp);
				a.comet.visible = a.prog > 0.02;
			});
			const ma = t * 0.3;
			moon.position.set(Math.cos(ma) * 3.1, Math.sin(ma) * 3.1, 0);
		},
	};
};

/* ------------------------------------------------------------------ CREATIVE: POLLOCK SPLATTER */
factories.splatter = (c) => {
	const { scene, camera } = c;
	lights(scene, 0xffffff, C.pink, 0.9);
	camera.position.set(0, 0.4, 6);
	const g = new THREE.Group();
	g.rotation.x = -0.35;
	scene.add(g);
	const W = 4.4, H = 3;
	const board = new THREE.Mesh(new RoundedBoxGeometry(W + 0.2, H + 0.2, 0.12, 3, 0.04), [
		...Array(4).fill(new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.8 })),
		new THREE.MeshStandardMaterial({ color: 0xf0e6cc, roughness: 0.95 }),
		new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.8 }),
	]);
	g.add(board);
	const palette = [0x111111, 0x111111, 0xf5f5f0, 0xf2c14e, 0xd1495b, 0x2e86ab, 0x00a6a6, 0xb36a3c, 0x6b8aff];
	const strokes = [];
	for (let i = 0; i < 70; i++) {
		const pts = [];
		let x = rand(-W / 2, W / 2), y = rand(-H / 2, H / 2), dir = rand(0, TAU);
		const n = (rand(5, 12)) | 0;
		for (let k = 0; k < n; k++) {
			pts.push(new THREE.Vector3(clamp(x, -W / 2 + 0.05, W / 2 - 0.05), clamp(y, -H / 2 + 0.05, H / 2 - 0.05), 0));
			dir += rand(-1.6, 1.6);
			const step = rand(0.2, 0.6);
			x += Math.cos(dir) * step; y += Math.sin(dir) * step;
		}
		const curve = new THREE.CatmullRomCurve3(pts);
		const geo = new THREE.TubeGeometry(curve, n * 10, rand(0.012, 0.045), 6);
		geo.scale(1, 1, 0.3);
		geo.translate(0, 0, 0.075 + i * 0.0005);
		geo.setDrawRange(0, 0);
		const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: palette[(Math.random() * palette.length) | 0], roughness: 0.28, metalness: 0.05 }));
		g.add(m);
		strokes.push({ geo, total: geo.index.count, start: i * 0.08, dur: rand(0.3, 0.8) });
	}
	const drops = [];
	const dropGeo = new THREE.SphereGeometry(1, 12, 8);
	for (let i = 0; i < 90; i++) {
		const m = new THREE.Mesh(dropGeo, new THREE.MeshStandardMaterial({ color: palette[(Math.random() * palette.length) | 0], roughness: 0.3 }));
		const s = rand(0.015, 0.06);
		m.scale.set(s * rand(1, 1.8), s, s * 0.3);
		m.position.set(rand(-W / 2, W / 2) * 0.95, rand(-H / 2, H / 2) * 0.95, 0.075);
		m.rotation.z = rand(0, TAU);
		m.userData.at = rand(0, 6);
		m.visible = false;
		g.add(m);
		drops.push(m);
	}
	const LOOP = 13;
	return {
		update(t, dt) {
			camera.position.z = fitDistance(camera, W + 0.8, H + 1.2, 1.0);
			const k = t % LOOP;
			for (const s of strokes) {
				const f = clamp((k - s.start) / s.dur, 0, 1);
				s.geo.setDrawRange(0, Math.floor((s.total * f) / 3) * 3);
			}
			for (const d of drops) d.visible = k > d.userData.at;
			g.rotation.y = damp(g.rotation.y, c.drag.x + c.local.x * 0.35 + Math.sin(t * 0.4) * 0.12, 4, dt);
			g.rotation.x = damp(g.rotation.x, -0.35 - c.local.y * 0.2 + c.drag.y, 4, dt);
		},
	};
};

/* ------------------------------------------------------------------ CREATIVE: LOW-POLY MOUNTAIN */
factories.mountain = (c) => {
	const { scene, camera } = c;
	scene.environment = null;
	scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x2a1d3a, 1.1));
	const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
	sun.position.set(-4, 6, 3);
	scene.add(sun);
	camera.position.set(0, 3.4, 7.8);
	camera.lookAt(0, 0.8, 0);
	const g = new THREE.Group();
	scene.add(g);
	const S = 6, SEG = 90;
	const geo = new THREE.PlaneGeometry(S, S, SEG, SEG);
	geo.rotateX(-Math.PI / 2);
	const pos = geo.attributes.position;
	const cols = new Float32Array(pos.count * 3);
	const cGrass = new THREE.Color(0x2f6b45), cForest = new THREE.Color(0x24503a), cRock = new THREE.Color(0x6e6a78), cSnow = new THREE.Color(0xf4f7ff), cT = new THREE.Color();
	let peak = new THREE.Vector3();
	for (let i = 0; i < pos.count; i++) {
		const x = pos.getX(i), z = pos.getZ(i);
		const r = Math.hypot(x + 0.3, z + 0.2);
		const edge = Math.max(Math.abs(x), Math.abs(z));
		let h = fbm2(x * 0.55 + 10, z * 0.55 + 4) * 1.3 + Math.pow(Math.max(0, 1 - r / 2.6), 1.6) * 2.6 + Math.pow(Math.max(0, 1 - Math.hypot(x - 1.4, z + 0.9) / 1.4), 2) * 1.2;
		h *= THREE.MathUtils.smoothstep(S / 2, S / 2 - 0.7, edge);
		pos.setY(i, h);
		if (h > peak.y) peak.set(x, h, z);
		if (h < 0.5) cT.copy(cGrass).lerp(cForest, h / 0.5);
		else if (h < 1.6) cT.copy(cForest).lerp(cRock, (h - 0.5) / 1.1);
		else if (h < 2.2) cT.copy(cRock).lerp(cSnow, (h - 1.6) / 0.6);
		else cT.copy(cSnow);
		cols.set([cT.r, cT.g, cT.b], i * 3);
	}
	geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
	geo.computeVertexNormals();
	const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }));
	g.add(terrain);
	const soil = new THREE.Mesh(new THREE.BoxGeometry(S, 0.6, S), new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 1 }));
	soil.position.y = -0.3;
	g.add(soil);
	const water = new THREE.Mesh(new THREE.PlaneGeometry(S - 0.02, S - 0.02), new THREE.MeshPhysicalMaterial({ color: 0x2a6fd6, transparent: true, opacity: 0.75, roughness: 0.1, metalness: 0.1 }));
	water.rotation.x = -Math.PI / 2;
	water.position.y = 0.06;
	g.add(water);
	// flag on the peak
	const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 6), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
	pole.position.set(peak.x, peak.y + 0.3, peak.z);
	g.add(pole);
	const flagGeo = new THREE.PlaneGeometry(0.36, 0.22, 10, 1);
	flagGeo.translate(0.18, 0, 0);
	const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ color: C.pink, side: THREE.DoubleSide, emissive: C.pink, emissiveIntensity: 0.3 }));
	flag.position.set(peak.x, peak.y + 0.48, peak.z);
	g.add(flag);
	const flagBase = flagGeo.attributes.position.array.slice();
	// trees
	const treeGeo = new THREE.ConeGeometry(0.09, 0.3, 6);
	treeGeo.translate(0, 0.15, 0);
	const trees = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ color: 0x1d4a2e, flatShading: true }), 140);
	const mtx = new THREE.Matrix4();
	let ti = 0;
	for (let i = 0; i < pos.count && ti < 140; i += 37) {
		const y = pos.getY(i);
		if (y > 0.15 && y < 1.1) {
			const s = rand(0.7, 1.4);
			mtx.makeScale(s, s, s).setPosition(pos.getX(i), y - 0.02, pos.getZ(i));
			trees.setMatrixAt(ti++, mtx);
		}
	}
	trees.count = ti;
	g.add(trees);
	// clouds
	const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.92, flatShading: true });
	const clouds = [];
	for (let i = 0; i < 4; i++) {
		const cl = new THREE.Group();
		for (let k = 0; k < 5; k++) {
			const b = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(0.18, 0.34), 1), cloudMat);
			b.position.set(k * 0.25 - 0.5, rand(-0.05, 0.1), rand(-0.12, 0.12));
			cl.add(b);
		}
		cl.position.set(rand(-3, 3), rand(2.6, 3.4), rand(-2, 2));
		cl.userData.s = rand(0.15, 0.35);
		g.add(cl);
		clouds.push(cl);
	}
	const sunBall = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
	sunBall.position.set(-3.2, 3.8, -3);
	scene.add(sunBall);
	const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffb35a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
	sunGlow.scale.setScalar(2.4);
	sunBall.add(sunGlow);
	return {
		update(t, dt) {
			camera.position.z = fitDistance(camera, 8.4, 6, 0.95);
			camera.position.y = 3.4;
			camera.lookAt(0, 0.9, 0);
			g.rotation.y = damp(g.rotation.y, c.drag.x + t * 0.12 + c.local.x * 0.3, 3, dt);
			const a = flagGeo.attributes.position.array;
			for (let i = 0; i < a.length; i += 3) a[i + 2] = flagBase[i + 2] + Math.sin(t * 6 + flagBase[i] * 18) * 0.04 * (flagBase[i] / 0.36);
			flagGeo.attributes.position.needsUpdate = true;
			for (const cl of clouds) { cl.position.x += cl.userData.s * dt; if (cl.position.x > 3.8) cl.position.x = -3.8; }
		},
	};
};

/* ------------------------------------------------------------------ CREATIVE: TENNIS */
factories.tennis = (c) => {
	const { scene, camera } = c;
	lights(scene, 0xffffff, C.mint, 0.9);
	camera.position.set(5.6, 3.6, 4.2);
	camera.lookAt(0, 0.3, 0);
	const g = new THREE.Group();
	scene.add(g);
	const outer = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 6.4), new THREE.MeshStandardMaterial({ color: 0x2f7a4a, roughness: 0.9 }));
	outer.position.y = -0.05;
	g.add(outer);
	const courtTex = canvasTexture(256, 512, (x) => {
		x.fillStyle = '#2b5f9e'; x.fillRect(0, 0, 256, 512);
		x.strokeStyle = '#fff'; x.lineWidth = 5;
		x.strokeRect(10, 10, 236, 492);
		x.beginPath(); x.moveTo(40, 10); x.lineTo(40, 502); x.moveTo(216, 10); x.lineTo(216, 502);
		x.moveTo(40, 140); x.lineTo(216, 140); x.moveTo(40, 372); x.lineTo(216, 372); x.moveTo(128, 140); x.lineTo(128, 372); x.stroke();
	});
	const court = new THREE.Mesh(new THREE.PlaneGeometry(3, 5.6), new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.8 }));
	court.rotation.x = -Math.PI / 2;
	court.position.y = 0.002;
	g.add(court);
	const netTex = canvasTexture(256, 64, (x) => {
		x.clearRect(0, 0, 256, 64); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.5;
		for (let i = 0; i <= 256; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.stroke(); }
		for (let j = 0; j <= 64; j += 8) { x.beginPath(); x.moveTo(0, j); x.lineTo(256, j); x.stroke(); }
	});
	const net = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.5), new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
	net.position.y = 0.25;
	g.add(net);
	const band = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.04, 0.02), new THREE.MeshStandardMaterial({ color: 0xffffff }));
	band.position.y = 0.5;
	g.add(band);
	for (const sx of [-1.75, 1.75]) {
		const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.56, 8), new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.6 }));
		post.position.set(sx, 0.28, 0);
		g.add(post);
	}
	const ballTex = canvasTexture(256, 128, (x) => {
		x.fillStyle = '#d7f542'; x.fillRect(0, 0, 256, 128);
		x.strokeStyle = '#fafafa'; x.lineWidth = 7; x.beginPath();
		for (let i = 0; i <= 256; i++) { const y = 64 + Math.sin((i / 256) * TAU * 2) * 34; i ? x.lineTo(i, y) : x.moveTo(i, y); }
		x.stroke();
	});
	const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 16), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.7 }));
	g.add(ball);
	const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }));
	shadow.rotation.x = -Math.PI / 2;
	shadow.position.y = 0.006;
	g.add(shadow);
	const trailN = 24, trail = new Float32Array(trailN * 3);
	const trailGeo = new THREE.BufferGeometry();
	trailGeo.setAttribute('position', new THREE.BufferAttribute(trail, 3));
	g.add(new THREE.Points(trailGeo, new THREE.PointsMaterial({ color: 0xe6ff6b, size: 0.09, map: dotTexture(), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })));
	function racket(col) {
		const r = new THREE.Group();
		const head = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 40), new THREE.MeshStandardMaterial({ color: col, metalness: 0.4, roughness: 0.3 }));
		head.scale.y = 1.25;
		head.position.y = 0.62;
		r.add(head);
		const pts = [];
		for (let k = -5; k <= 5; k++) {
			const x = k * 0.05, yy = Math.sqrt(Math.max(0, 1 - (x / 0.3) ** 2)) * 0.37;
			pts.push(new THREE.Vector3(x, 0.62 - yy, 0), new THREE.Vector3(x, 0.62 + yy, 0));
			const y = k * 0.065, xx = Math.sqrt(Math.max(0, 1 - (y / 0.375) ** 2)) * 0.3;
			pts.push(new THREE.Vector3(-xx, 0.62 + y, 0), new THREE.Vector3(xx, 0.62 + y, 0));
		}
		r.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })));
		const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 8), head.material);
		throat.position.y = 0.17;
		r.add(throat);
		const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 10), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 }));
		handle.position.y = -0.12;
		r.add(handle);
		g.add(r);
		return r;
	}
	const rA = racket(C.pink), rB = racket(C.cyan);
	let from = new THREE.Vector3(0, 0.6, 2.6), to = new THREE.Vector3(rand(-1, 1), 0.6, -2.6), shotT = 0, dir = 1, swingA = 0, swingB = 0;
	const D = 1.4;
	return {
		update(t, dt) {
			camera.position.set(5.6 + c.local.x * 0.6, 3.6 - c.local.y * 0.4, 4.2);
			camera.position.setLength(fitDistance(camera, 6.5, 4, 1.0) * 1.05);
			camera.lookAt(0, 0.3, 0);
			shotT += dt / D;
			if (shotT >= 1) {
				shotT -= 1; dir *= -1;
				from.copy(to);
				to.set(rand(-1.1, 1.1), 0.6, 2.6 * dir);
				if (dir > 0) swingA = 1; else swingB = 1;
			}
			const s = shotT;
			const x = lerp(from.x, to.x, s), z = lerp(from.z, to.z, s);
			let y;
			if (s < 0.62) { const u = s / 0.62; y = lerp(0.6, 0.1, u) + Math.sin(u * Math.PI) * 0.85; } else { const u = (s - 0.62) / 0.38; y = 0.1 + Math.sin(u * Math.PI * 0.5) * 0.55; }
			ball.position.set(x, y, z);
			ball.rotation.x += dt * 14 * dir;
			shadow.position.set(x, 0.006, z);
			shadow.scale.setScalar(1 + y * 0.8);
			shadow.material.opacity = 0.45 - y * 0.2;
			trail.copyWithin(3, 0, (trailN - 1) * 3);
			trail.set([x, y, z], 0);
			trailGeo.attributes.position.needsUpdate = true;
			swingA = damp(swingA, 0, 4, dt); swingB = damp(swingB, 0, 4, dt);
			const ax = dir < 0 ? from.x : to.x;
			rA.position.set(damp(rA.position.x, (dir > 0 ? to.x : from.x) + 0.25, 4, dt), 0.25, 2.75);
			rB.position.set(damp(rB.position.x, (dir < 0 ? to.x : from.x) - 0.25, 4, dt), 0.25, -2.75);
			rA.rotation.set(-0.3 - swingA * 1.2, 0, -0.4 + swingA * 0.8);
			rB.rotation.set(0.3 + swingB * 1.2, 0, 0.4 - swingB * 0.8);
			void ax;
		},
	};
};

/* ------------------------------------------------------------------ FAQ: GENIE LAMP ON A DESERT ISLAND */
factories.lamp = (c) => {
	const { scene, camera } = c;
	lights(scene, C.warm, C.gold, 1.2);
	camera.fov = 38;
	const g = new THREE.Group();
	scene.add(g);
	// island
	const water = new THREE.Mesh(new THREE.CircleGeometry(3.4, 64), new THREE.ShaderMaterial({
		transparent: true, uniforms: { uTime: { value: 0 } },
		vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
		fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float rip = sin(d * 28.0 - uTime * 2.0) * 0.5 + 0.5; vec3 c = mix(vec3(0.05, 0.35, 0.55), vec3(0.1, 0.2, 0.5), d); c += rip * 0.08 * (1.0 - d); gl_FragColor = vec4(c, smoothstep(1.0, 0.75, d) * 0.9); }',
	}));
	water.rotation.x = -Math.PI / 2;
	g.add(water);
	const sand = new THREE.Mesh(new THREE.SphereGeometry(1.7, 40, 20, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb8925a, roughness: 1, flatShading: true, envMapIntensity: 0.2 }));
	sand.scale.y = 0.28;
	g.add(sand);
	// palm
	const trunkCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.9, 0.3, -0.4), new THREE.Vector3(-1.0, 1.2, -0.4), new THREE.Vector3(-0.8, 2.1, -0.5), new THREE.Vector3(-0.45, 2.7, -0.5)]);
	g.add(new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 30, 0.08, 8), new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.9 })));
	const crown = new THREE.Group();
	crown.position.copy(trunkCurve.getPoint(1));
	const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f9e5b, side: THREE.DoubleSide, flatShading: true });
	for (let i = 0; i < 7; i++) {
		const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.2, 4), leafMat);
		leaf.scale.z = 0.15;
		leaf.geometry.translate(0, 0.6, 0);
		const holder = new THREE.Group();
		holder.rotation.y = (i / 7) * TAU;
		leaf.rotation.z = -1.1;
		holder.add(leaf);
		crown.add(holder);
	}
	g.add(crown);
	// lamp
	const gold = new THREE.MeshPhysicalMaterial({ color: 0xffc66b, metalness: 1, roughness: 0.18, clearcoat: 0.6 });
	const lamp = new THREE.Group();
	lamp.position.set(0.25, 0.42, 0.2);
	g.add(lamp);
	const prof = [[0, 0], [0.3, 0.0], [0.34, 0.08], [0.2, 0.14], [0.45, 0.24], [0.62, 0.4], [0.6, 0.56], [0.42, 0.68], [0.2, 0.74], [0.16, 0.82], [0.22, 0.88], [0.08, 0.98], [0.0, 1.02]].map(([x, y]) => new THREE.Vector2(x, y));
	const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), gold);
	body.scale.set(1.25, 1, 0.9);
	lamp.add(body);
	const spoutCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.55, 0.45, 0), new THREE.Vector3(0.95, 0.5, 0), new THREE.Vector3(1.25, 0.72, 0), new THREE.Vector3(1.4, 0.95, 0)]);
	lamp.add(new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 24, 0.07, 12), gold));
	const tip = spoutCurve.getPoint(1);
	const handle = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 10, 32, Math.PI * 1.3), gold);
	handle.position.set(-0.72, 0.5, 0);
	handle.rotation.z = Math.PI * 0.35;
	lamp.add(handle);
	const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshStandardMaterial({ color: C.pink, emissive: C.pink, emissiveIntensity: 1 }));
	gem.position.set(0, 0.45, 0.56);
	lamp.add(gem);
	// smoke
	const SN = 520;
	const spos = new Float32Array(SN * 3), scol = new Float32Array(SN * 3);
	const sdata = [...Array(SN)].map(() => ({ life: Math.random(), a: rand(0, TAU), sp: rand(0.18, 0.35) }));
	const sgeo = new THREE.BufferGeometry();
	sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
	sgeo.setAttribute('color', new THREE.BufferAttribute(scol, 3));
	g.add(new THREE.Points(sgeo, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, map: dotTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
	const cS = new THREE.Color(C.warm), cE = new THREE.Color(C.cyan), cT = new THREE.Color();
	const tipWorld = tip.clone().add(lamp.position);
	// three wishes
	const wishes = [C.gold, C.pink, C.cyan].map((col, i) => {
		const w = new THREE.Group();
		w.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 2), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6 })));
		const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
		glow.scale.setScalar(0.9);
		w.add(glow);
		const tag = label(`Wish ${i + 1}`, 0.2, { size: 48 });
		tag.position.y = 0.32;
		w.add(tag);
		g.add(w);
		return w;
	});
	g.add(sparkles(220, 3.2, C.gold, 0.05));
	return {
		update(t, dt) {
			camera.position.set(0, 2.4, fitDistance(camera, 5.6, 5.2, 1.0));
			camera.lookAt(0, 1.4, 0);
			g.rotation.y = damp(g.rotation.y, c.drag.x + Math.sin(t * 0.25) * 0.4 + c.local.x * 0.3, 3, dt);
			water.material.uniforms.uTime.value = t;
			lamp.rotation.z = Math.sin(t * 1.4) * 0.03;
			crown.rotation.z = Math.sin(t * 1.1) * 0.06;
			for (let i = 0; i < SN; i++) {
				const s = sdata[i];
				s.life += dt * s.sp;
				if (s.life > 1) { s.life -= 1; s.a = rand(0, TAU); }
				const L = s.life, r = L * 0.9;
				const a = s.a + L * 5;
				spos.set([tipWorld.x - L * 1.0 + Math.cos(a) * r * 0.5, tipWorld.y + L * 2.6, tipWorld.z + Math.sin(a) * r * 0.5], i * 3);
				cT.copy(cS).lerp(cE, L).multiplyScalar(1 - L * 0.8);
				scol.set([cT.r, cT.g, cT.b], i * 3);
			}
			sgeo.attributes.position.needsUpdate = true;
			sgeo.attributes.color.needsUpdate = true;
			wishes.forEach((w, i) => {
				const a = t * 0.6 + (i * TAU) / 3;
				w.position.set(tipWorld.x - 0.9 + Math.cos(a) * 0.9, 3.0 + Math.sin(t * 1.3 + i) * 0.15, tipWorld.z + Math.sin(a) * 0.9);
				w.children[0].rotation.y = t * 2;
			});
		},
	};
};

/* ------------------------------------------------------------------ CONTACT: PAPER PLANES + ENVELOPE */
factories.planes = (c) => {
	const { scene, camera } = c;
	lights(scene, C.accent, C.pink, 1.1);
	camera.fov = 40;
	camera.position.set(0, 0.5, 9);
	camera.lookAt(0, 0, 0);
	const g = new THREE.Group();
	scene.add(g);
	// envelope
	const env = new THREE.Group();
	g.add(env);
	const paper = new THREE.MeshStandardMaterial({ color: 0xf3f1fa, roughness: 0.6, side: THREE.DoubleSide });
	env.add(new THREE.Mesh(new RoundedBoxGeometry(2.4, 1.5, 0.08, 2, 0.03), paper));
	const flapShape = new THREE.Shape(); flapShape.moveTo(-1.2, 0); flapShape.lineTo(1.2, 0); flapShape.lineTo(0, -0.85); flapShape.closePath();
	const flapGeo = new THREE.ShapeGeometry(flapShape);
	const flapPivot = new THREE.Group();
	flapPivot.position.set(0, 0.75, 0.045);
	const flap = new THREE.Mesh(flapGeo, new THREE.MeshStandardMaterial({ color: 0xdcd8ee, roughness: 0.6, side: THREE.DoubleSide }));
	flapPivot.add(flap);
	env.add(flapPivot);
	const at = label('@', 0.9, { size: 120, weight: 800, bg: null, color: '#6b8aff' });
	at.position.set(0, -0.12, 0.2);
	env.add(at);
	const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 24), new THREE.MeshStandardMaterial({ color: C.pink, emissive: C.pink, emissiveIntensity: 0.4 }));
	seal.rotation.x = Math.PI / 2;
	seal.position.set(0, -0.1, 0.06);
	flapPivot.add(seal);
	seal.position.set(0, -0.78, 0.01);
	// paper plane geometry
	const pg = new THREE.BufferGeometry();
	const v = [
		0, 0, 0.6, -0.5, 0.02, -0.4, 0, 0, -0.4, // left wing
		0, 0, 0.6, 0, 0, -0.4, 0.5, 0.02, -0.4, // right wing
		0, 0, 0.6, 0, -0.14, -0.4, 0, 0, -0.4, // keel
	];
	pg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
	pg.computeVertexNormals();
	const planeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide, flatShading: true });
	const planes = [];
	for (let i = 0; i < 7; i++) {
		const m = new THREE.Mesh(pg, planeMat);
		m.scale.setScalar(rand(0.5, 0.85));
		const tN = 36, tp = new Float32Array(tN * 3);
		const tg = new THREE.BufferGeometry();
		tg.setAttribute('position', new THREE.BufferAttribute(tp, 3));
		const line = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: [C.cyan, C.accent, C.warm, C.pink][i % 4], transparent: true, opacity: 0.55 }));
		g.add(m, line);
		planes.push({ m, tp, tg, rx: rand(3.5, 6), ry: rand(0.8, 1.8), rz: rand(1.2, 2.4), sp: rand(0.25, 0.45) * (i % 2 ? 1 : -1), ph: rand(0, TAU), init: false });
	}
	g.add(sparkles(260, 6, 0xffffff, 0.04));
	const p = new THREE.Vector3(), q = new THREE.Vector3();
	const path = (o, t, out) => out.set(Math.sin(t * o.sp + o.ph) * o.rx, Math.sin(t * o.sp * 2 + o.ph) * o.ry, Math.cos(t * o.sp + o.ph) * o.rz);
	return {
		update(t, dt) {
			camera.position.z = fitDistance(camera, 12, 4.5, 1.0);
			env.position.y = Math.sin(t * 1.2) * 0.12;
			env.rotation.y = Math.sin(t * 0.5) * 0.25 + c.local.x * 0.4;
			env.rotation.x = -c.local.y * 0.2;
			flapPivot.rotation.x = c.hover ? damp(flapPivot.rotation.x, -2.6, 4, dt) : damp(flapPivot.rotation.x, 0, 4, dt);
			for (const o of planes) {
				path(o, t, p);
				path(o, t + 0.05, q);
				o.m.position.copy(p);
				o.m.lookAt(q);
				o.m.rotateZ(Math.sin(t * o.sp * 2 + o.ph) * 0.6);
				if (!o.init) { for (let i = 0; i < o.tp.length; i += 3) o.tp.set([p.x, p.y, p.z], i); o.init = true; }
				o.tp.copyWithin(3, 0, o.tp.length - 3);
				o.tp.set([p.x, p.y, p.z], 0);
				o.tg.attributes.position.needsUpdate = true;
			}
		},
	};
};

/* ------------------------------------------------------------------ DIVIDER: PARTICLE WAVE */
factories.wave = (c) => {
	const { scene, camera } = c;
	camera.fov = 30;
	camera.position.set(0, 2.2, 9);
	camera.lookAt(0, 0, 0);
	const W = 220, D = 22;
	const pos = new Float32Array(W * D * 3);
	for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) pos.set([(i / (W - 1) - 0.5) * 26, 0, (j / (D - 1) - 0.5) * 4], (i * D + j) * 3);
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	const mat = new THREE.ShaderMaterial({
		transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
		uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(c.data.color || '#6b8aff') }, uMouse: { value: 0 }, uMap: { value: dotTexture() }, uHover: { value: 0 } },
		vertexShader: /* glsl */`uniform float uTime; uniform float uMouse; uniform float uHover; varying float vA;
			void main(){ vec3 p = position;
				float d = abs(p.x - uMouse);
				p.y += sin(p.x * 0.45 + uTime * 1.2) * 0.45 + sin(p.z * 1.2 + uTime * 1.7 + p.x * 0.2) * 0.18 + exp(-d * d * 0.15) * 0.9 * uHover * sin(uTime * 3.0 - d);
				vA = 1.0 - abs(p.z) / 2.2;
				vec4 mv = modelViewMatrix * vec4(p, 1.0);
				gl_PointSize = 26.0 / -mv.z * (1.0 + uHover * exp(-d * d * 0.15));
				gl_Position = projectionMatrix * mv; }`,
		fragmentShader: /* glsl */`uniform sampler2D uMap; uniform vec3 uColor; varying float vA;
			void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(uColor * 1.2, t.a * vA * 0.85); }`,
	});
	scene.add(new THREE.Points(geo, mat));
	return {
		update(t, dt) {
			camera.position.z = fitDistance(camera, 24, 2.5, 0.9);
			camera.lookAt(0, 0, 0);
			mat.uniforms.uTime.value = t;
			mat.uniforms.uMouse.value = c.local.x * 12;
			mat.uniforms.uHover.value = damp(mat.uniforms.uHover.value, c.hover ? 1 : 0, 3, dt);
		},
	};
};
