// The full-screen world behind the page: the camera flies forward through it as you scroll.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { C, env, rand, damp, dotTexture } from './lib.js';
import { state } from './ui.js';

const TRACK = 360; // world units the camera travels over the whole page

export function createBackground() {
	const scene = new THREE.Scene();
	scene.fog = new THREE.FogExp2(0x06060c, 0.03);
	scene.environment = env.texture;
	const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 600);
	scene.add(camera);

	scene.add(new THREE.HemisphereLight(0x8fa8ff, 0x1a0b2a, 0.7));
	const key = new THREE.DirectionalLight(0xffffff, 1.4);
	key.position.set(5, 8, 10);
	scene.add(key);
	const camLight = new THREE.PointLight(C.warm, 120, 60);
	camera.add(camLight);
	const camLight2 = new THREE.PointLight(C.cyan, 80, 50);
	camLight2.position.set(-8, -3, -6);
	camera.add(camLight2);

	// Nebula backdrop glued to the camera
	const nebula = new THREE.Mesh(
		new THREE.PlaneGeometry(900, 450),
		new THREE.ShaderMaterial({
			depthWrite: false, fog: false,
			uniforms: { uTime: { value: 0 }, uHue: { value: 0.63 }, uScroll: { value: 0 } },
			vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
			fragmentShader: /* glsl */`
				uniform float uTime; uniform float uHue; uniform float uScroll; varying vec2 vUv;
				float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
				float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
					return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
				float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i = 0; i < 6; i++){ v += a*noise(p); p *= 2.03; a *= 0.5; } return v; }
				vec3 hsl(float h, float s, float l){ vec3 rgb = clamp(abs(mod(h*6.0+vec3(0.0,4.0,2.0),6.0)-3.0)-1.0, 0.0, 1.0); return l + s*(rgb-0.5)*(1.0-abs(2.0*l-1.0)); }
				void main(){
					vec2 p = vUv * vec2(5.0, 2.5) + vec2(0.0, uScroll * 3.0);
					float n = fbm(p + vec2(uTime*0.015, -uTime*0.01));
					float n2 = fbm(p*1.8 - vec2(uTime*0.02, 0.0) + n*1.5);
					vec3 c1 = hsl(uHue, 0.6, 0.19);
					vec3 c2 = hsl(fract(uHue + 0.13), 0.55, 0.16);
					vec3 col = mix(vec3(0.012, 0.012, 0.03), c1, smoothstep(0.42, 0.85, n));
					col = mix(col, c2, smoothstep(0.5, 0.95, n2) * 0.85);
					col += vec3(0.6, 0.7, 1.0) * pow(smoothstep(0.78, 1.0, n2), 3.0) * 0.12;
					float vig = smoothstep(0.95, 0.15, length((vUv - 0.5) * vec2(1.0, 1.6)));
					gl_FragColor = vec4(col * (0.35 + 0.65 * vig), 1.0);
				}`,
		}),
	);
	nebula.position.z = -250;
	nebula.renderOrder = -10;
	camera.add(nebula);

	// Star layers
	const stars = [];
	const palette = [C.white, C.accent, C.warm, C.cyan, C.pink].map((c) => new THREE.Color(c));
	for (const [n, size, spread] of [[5000, 0.09, 70], [1600, 0.22, 50], [260, 0.55, 40]]) {
		const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
		for (let i = 0; i < n; i++) {
			pos.set([rand(-spread, spread), rand(-spread * 0.6, spread * 0.6), rand(-TRACK - 40, 30)], i * 3);
			const c = palette[(Math.random() * palette.length) | 0];
			const k = rand(0.5, 1);
			col.set([c.r * k, c.g * k, c.b * k], i * 3);
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
		g.setAttribute('color', new THREE.BufferAttribute(col, 3));
		const pts = new THREE.Points(g, new THREE.PointsMaterial({
			size, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
		}));
		scene.add(pts);
		stars.push(pts);
	}

	// Scattered floating objects along the flight path
	const geos = [
		new THREE.IcosahedronGeometry(1, 0), new THREE.OctahedronGeometry(1, 0), new THREE.TorusKnotGeometry(0.7, 0.22, 140, 18),
		new THREE.TorusGeometry(0.8, 0.26, 20, 64), new THREE.DodecahedronGeometry(1, 0), new RoundedBoxGeometry(1.4, 1.4, 1.4, 4, 0.22),
		new THREE.TetrahedronGeometry(1.2, 0), new THREE.ConeGeometry(0.8, 1.6, 6), new THREE.CapsuleGeometry(0.5, 1, 6, 18),
		new THREE.SphereGeometry(0.9, 40, 20), new THREE.TorusKnotGeometry(0.6, 0.12, 160, 12, 3, 5), new THREE.CylinderGeometry(0.7, 0.7, 0.3, 6),
	];
	const mats = [
		new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.12 }),
		new THREE.MeshPhysicalMaterial({ color: 0xaab8ff, metalness: 0.2, roughness: 0.15, iridescence: 1, iridescenceIOR: 1.7, clearcoat: 1 }),
		new THREE.MeshStandardMaterial({ color: C.accent, metalness: 0.7, roughness: 0.25, emissive: C.accent, emissiveIntensity: 0.2 }),
		new THREE.MeshStandardMaterial({ color: C.warm, metalness: 0.7, roughness: 0.25, emissive: C.warm, emissiveIntensity: 0.2 }),
		new THREE.MeshStandardMaterial({ color: C.pink, metalness: 0.5, roughness: 0.3, emissive: C.pink, emissiveIntensity: 0.15 }),
		new THREE.MeshPhysicalMaterial({ color: C.gold, metalness: 1, roughness: 0.2 }),
		new THREE.MeshBasicMaterial({ color: C.cyan, wireframe: true, transparent: true, opacity: 0.55 }),
		new THREE.MeshBasicMaterial({ color: C.warm, wireframe: true, transparent: true, opacity: 0.45 }),
		new THREE.MeshPhysicalMaterial({ color: 0x0d0f1f, metalness: 0.4, roughness: 0.35, clearcoat: 1 }),
	];
	const edgeMat = new THREE.LineBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.6 });
	const floaters = [];
	for (let i = 0; i < 150; i++) {
		const geo = geos[i % geos.length];
		const mat = mats[(Math.random() * mats.length) | 0];
		const m = new THREE.Mesh(geo, mat);
		const side = i % 2 ? 1 : -1;
		m.position.set(side * rand(6, 26), rand(-14, 14), rand(-TRACK - 20, 14));
		m.scale.setScalar(rand(0.35, 1.7));
		m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
		if (mat.type === 'MeshPhysicalMaterial' && mat.color.getHex() === 0x0d0f1f && geo.type !== 'SphereGeometry') {
			m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), edgeMat));
		}
		m.userData = { spin: new THREE.Vector3(rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.2, 0.2)), phase: rand(0, 6.28), baseY: m.position.y, amp: rand(0.3, 1.2) };
		scene.add(m);
		floaters.push(m);
	}

	// Portal rings that the camera flies through
	const portals = [];
	for (let k = 0; k < 9; k++) {
		const g = new THREE.Group();
		const hue = (0.55 + k * 0.07) % 1;
		const col = new THREE.Color().setHSL(hue, 0.8, 0.62);
		g.add(new THREE.Mesh(new THREE.TorusGeometry(15, 0.06, 8, 240), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7 })));
		const inner = new THREE.Mesh(new THREE.TorusGeometry(13.6, 0.02, 6, 200), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35 }));
		g.add(inner);
		// ticks around the ring
		const tickGeo = new THREE.BoxGeometry(0.08, 0.9, 0.08);
		const tickMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5 });
		const ticks = new THREE.InstancedMesh(tickGeo, tickMat, 72);
		const mtx = new THREE.Matrix4();
		for (let i = 0; i < 72; i++) {
			const a = (i / 72) * Math.PI * 2;
			mtx.makeRotationZ(a - Math.PI / 2).setPosition(Math.cos(a) * 16.2, Math.sin(a) * 16.2, 0);
			ticks.setMatrixAt(i, mtx);
		}
		g.add(ticks);
		g.position.set(0, 0, -20 - k * 42);
		g.userData.speed = (k % 2 ? 1 : -1) * rand(0.05, 0.15);
		scene.add(g);
		portals.push(g);
	}

	// Particle wave floor near the end of the journey
	const W = 140, D = 60;
	const wavePos = new Float32Array(W * D * 3);
	for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) wavePos.set([(i - W / 2) * 0.6, 0, -j * 0.9], (i * D + j) * 3);
	const waveGeo = new THREE.BufferGeometry();
	waveGeo.setAttribute('position', new THREE.BufferAttribute(wavePos, 3));
	const wave = new THREE.Points(waveGeo, new THREE.ShaderMaterial({
		transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
		uniforms: { uTime: { value: 0 }, uMap: { value: dotTexture() } },
		vertexShader: /* glsl */`uniform float uTime; varying float vH; varying float vFade;
			void main(){ vec3 p = position; float h = sin(p.x*0.25 + uTime)*0.9 + sin(p.z*0.3 + uTime*1.3)*0.7 + sin((p.x+p.z)*0.12 - uTime*0.6)*1.2;
			p.y += h; vH = h; vec4 mv = modelViewMatrix*vec4(p,1.0); vFade = smoothstep(110.0, 45.0, -mv.z); gl_PointSize = 70.0 / -mv.z; gl_Position = projectionMatrix*mv; }`,
		fragmentShader: /* glsl */`uniform sampler2D uMap; varying float vH; varying float vFade;
			void main(){ vec4 t = texture2D(uMap, gl_PointCoord); vec3 c = mix(vec3(0.42,0.54,1.0), vec3(0.72,0.49,1.0), clamp(vH*0.3+0.5,0.0,1.0)); gl_FragColor = vec4(c, t.a*0.7*vFade); }`,
	}));
	wave.position.set(0, -9, -TRACK + 30);
	scene.add(wave);

	const look = new THREE.Vector3();
	let p = 0, vel = 0, lastY = scrollY, hue = 0.63, roll = 0;

	return {
		scene, camera,
		update(t, dt, w, h) {
			camera.aspect = w / h;
			camera.updateProjectionMatrix();
			const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
			const target = scrollY / max;
			p = damp(p, target, 4, dt);
			const dy = scrollY - lastY; lastY = scrollY;
			vel = damp(vel, dy / Math.max(dt, 0.001), 6, dt);
			const v = Math.max(-1, Math.min(1, vel / 3000));

			const z = 12 - p * TRACK;
			const px = state.pointer.x, py = state.pointer.y;
			camera.position.x = damp(camera.position.x, Math.sin(p * Math.PI * 4) * 2.5 + px * 1.6, 3, dt);
			camera.position.y = damp(camera.position.y, Math.cos(p * Math.PI * 3) * 1.6 + py * 1.1, 3, dt);
			camera.position.z = z;
			look.set(camera.position.x * 0.4 - px * 2, camera.position.y * 0.4 - py * 1.2, z - 30);
			camera.lookAt(look);
			roll = damp(roll, v * 0.25 + Math.sin(p * Math.PI * 2) * 0.06, 3, dt);
			camera.rotateZ(roll);

			hue = damp(hue, state.hue, 2, dt);
			nebula.material.uniforms.uTime.value = t;
			nebula.material.uniforms.uHue.value = hue;
			nebula.material.uniforms.uScroll.value = p;
			camLight.color.setHSL(hue, 0.7, 0.65);

			const boost = 1 + Math.abs(v) * 6;
			for (const m of floaters) {
				const u = m.userData;
				m.rotation.x += u.spin.x * dt * boost;
				m.rotation.y += u.spin.y * dt * boost;
				m.rotation.z += u.spin.z * dt;
				m.position.y = u.baseY + Math.sin(t * 0.5 + u.phase) * u.amp;
			}
			for (const g of portals) g.rotation.z += g.userData.speed * dt * boost;
			stars[2].rotation.z = t * 0.01;
			wave.material.uniforms.uTime.value = t;
		},
	};
}
