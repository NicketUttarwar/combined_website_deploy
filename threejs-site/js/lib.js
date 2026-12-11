// Shared helpers for every 3D scene.
import * as THREE from 'three';

export const C = {
	accent: 0x6b8aff, warm: 0xb87cff, cyan: 0x22d3ee, pink: 0xff6bb5,
	gold: 0xffc66b, mint: 0x5ef2c2, white: 0xf2f2fa, deep: 0x06060c,
};

export const env = { texture: null, loader: null };

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export function dampAngle(a, b, lambda, dt) {
	let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
	if (d < -Math.PI) d += Math.PI * 2;
	return a + d * (1 - Math.exp(-lambda * dt));
}
export const easeOut = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
export const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

export function texture(url) {
	const t = env.loader.load(url);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 8;
	return t;
}

let dotTex;
export function dotTexture() {
	if (dotTex) return dotTex;
	const c = document.createElement('canvas');
	c.width = c.height = 64;
	const g = c.getContext('2d');
	const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
	grd.addColorStop(0, 'rgba(255,255,255,1)');
	grd.addColorStop(0.25, 'rgba(255,255,255,.85)');
	grd.addColorStop(1, 'rgba(255,255,255,0)');
	g.fillStyle = grd;
	g.fillRect(0, 0, 64, 64);
	dotTex = new THREE.CanvasTexture(c);
	return dotTex;
}

export function canvasTexture(w, h, draw) {
	const c = document.createElement('canvas');
	c.width = w; c.height = h;
	const g = c.getContext('2d');
	draw(g, w, h);
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	t.anisotropy = 8;
	return t;
}

/** Text sprite. height is in world units. */
export function label(text, height = 0.35, opts = {}) {
	const {
		size = 64, weight = 650, color = '#f2f2fa', bg = 'rgba(10,10,22,.72)', border = 'rgba(255,255,255,.22)',
		pad = 26, font = 'Inter, system-ui, -apple-system, sans-serif', sub = null, subColor = '#a2a2bc',
	} = opts;
	const meas = document.createElement('canvas').getContext('2d');
	meas.font = `${weight} ${size}px ${font}`;
	let w = meas.measureText(text).width;
	if (sub) { meas.font = `500 ${size * 0.55}px ${font}`; w = Math.max(w, meas.measureText(sub).width); }
	const W = Math.ceil(w + pad * 2), H = Math.ceil(size * (sub ? 1.95 : 1.3) + pad * 1.2);
	const tex = canvasTexture(W, H, (g) => {
		if (bg) {
			g.fillStyle = bg;
			g.beginPath(); g.roundRect(2, 2, W - 4, H - 4, Math.min(H / 2, 40)); g.fill();
			if (border) { g.strokeStyle = border; g.lineWidth = 3; g.stroke(); }
		}
		g.textAlign = 'center'; g.textBaseline = 'middle';
		g.fillStyle = color;
		g.font = `${weight} ${size}px ${font}`;
		g.fillText(text, W / 2, sub ? H * 0.37 : H / 2 + 2);
		if (sub) { g.fillStyle = subColor; g.font = `500 ${size * 0.55}px ${font}`; g.fillText(sub, W / 2, H * 0.72); }
	});
	const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
	s.scale.set((height * W) / H, height, 1);
	return s;
}

export function lights(scene, a = C.accent, b = C.warm, strength = 1) {
	scene.environment = env.texture;
	scene.add(new THREE.HemisphereLight(0xc8d4ff, 0x1a0b2a, 0.8 * strength));
	const d = new THREE.DirectionalLight(0xffffff, 1.8 * strength);
	d.position.set(3, 6, 5);
	scene.add(d);
	const p1 = new THREE.PointLight(a, 40 * strength, 30); p1.position.set(-4, 2, 4); scene.add(p1);
	const p2 = new THREE.PointLight(b, 40 * strength, 30); p2.position.set(4, -2, 3); scene.add(p2);
	return { d, p1, p2 };
}

export function sparkles(n, radius, color = 0xffffff, size = 0.06, shell = false) {
	const pos = new Float32Array(n * 3);
	for (let i = 0; i < n; i++) {
		const v = new THREE.Vector3().randomDirection().multiplyScalar(shell ? rand(radius * 0.8, radius) : Math.cbrt(Math.random()) * radius);
		pos.set([v.x, v.y, v.z], i * 3);
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	return new THREE.Points(g, new THREE.PointsMaterial({
		size, color, map: dotTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
	}));
}

/** Distance needed so a w×h box fits a perspective camera with the given aspect. */
export function fitDistance(camera, w, h, margin = 1.1) {
	const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
	return Math.max(h / 2 / t, w / 2 / (t * camera.aspect)) * margin;
}

export const NOISE_GLSL = /* glsl */`
vec3 mod289(vec3 x){return x - floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x - floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314*r;}
float snoise(vec3 v){
	const vec2 C = vec2(1.0/6.0, 1.0/3.0);
	const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
	vec3 i = floor(v + dot(v, C.yyy));
	vec3 x0 = v - i + dot(i, C.xxx);
	vec3 g = step(x0.yzx, x0.xyz);
	vec3 l = 1.0 - g;
	vec3 i1 = min(g.xyz, l.zxy);
	vec3 i2 = max(g.xyz, l.zxy);
	vec3 x1 = x0 - i1 + C.xxx;
	vec3 x2 = x0 - i2 + C.yyy;
	vec3 x3 = x0 - D.yyy;
	i = mod289(i);
	vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
	float n_ = 0.142857142857;
	vec3 ns = n_ * D.wyz - D.xzx;
	vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
	vec4 x_ = floor(j * ns.z);
	vec4 y_ = floor(j - 7.0 * x_);
	vec4 x = x_ * ns.x + ns.yyyy;
	vec4 y = y_ * ns.x + ns.yyyy;
	vec4 h = 1.0 - abs(x) - abs(y);
	vec4 b0 = vec4(x.xy, y.xy);
	vec4 b1 = vec4(x.zw, y.zw);
	vec4 s0 = floor(b0)*2.0 + 1.0;
	vec4 s1 = floor(b1)*2.0 + 1.0;
	vec4 sh = -step(h, vec4(0.0));
	vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
	vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
	vec3 p0 = vec3(a0.xy, h.x);
	vec3 p1 = vec3(a0.zw, h.y);
	vec3 p2 = vec3(a1.xy, h.z);
	vec3 p3 = vec3(a1.zw, h.w);
	vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
	p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
	vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
	m = m*m;
	return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
`;

// Small JS value-noise + fbm for terrain generation.
const perm = new Uint8Array(512);
{
	const p = [...Array(256).keys()];
	for (let i = 255; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
	for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
function vhash(x, y) { return perm[(perm[x & 255] + y) & 511] / 255; }
export function noise2(x, y) {
	const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
	const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
	const a = vhash(xi, yi), b = vhash(xi + 1, yi), c = vhash(xi, yi + 1), d = vhash(xi + 1, yi + 1);
	return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export function fbm2(x, y, oct = 5) {
	let v = 0, a = 0.5, f = 1;
	for (let i = 0; i < oct; i++) { v += a * noise2(x * f, y * f); f *= 2.02; a *= 0.5; }
	return v;
}
