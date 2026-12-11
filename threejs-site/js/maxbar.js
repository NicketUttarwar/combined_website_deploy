// A 3D Max Protein Daily (Choco Almond) bar, modelled after the product photo:
// a pillow-shaped wrapper with crimped ends, its artwork painted onto a canvas texture.
import * as THREE from 'three';
import { canvasTexture } from './lib.js';

const BROWN = '#351719', BROWN_DARK = '#241012', BAND = '#4b2e2a', PURPLE = '#6a62b8', PURPLE_X = '#7f78d0', LILAC = '#958cf0';
const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';
const TAU = Math.PI * 2;

function almondPath(g, cx, cy, w, h, rot) {
	g.save();
	g.translate(cx, cy); g.rotate(rot);
	const grd = g.createLinearGradient(-w, -h, w, h);
	grd.addColorStop(0, '#c87a45'); grd.addColorStop(0.5, '#9a4f22'); grd.addColorStop(1, '#5c2a10');
	g.fillStyle = grd;
	g.beginPath();
	g.moveTo(0, -h);
	g.bezierCurveTo(w, -h * 0.55, w * 0.95, h * 0.7, 0, h);
	g.bezierCurveTo(-w * 0.95, h * 0.7, -w, -h * 0.55, 0, -h);
	g.fill();
	g.strokeStyle = 'rgba(60,25,8,.55)'; g.lineWidth = 3;
	for (let i = -3; i <= 3; i++) {
		g.beginPath();
		g.moveTo(i * w * 0.18, -h * 0.8);
		g.quadraticCurveTo(i * w * 0.28, 0, i * w * 0.16, h * 0.85);
		g.stroke();
	}
	g.fillStyle = 'rgba(255,220,180,.18)';
	g.beginPath(); g.ellipse(-w * 0.35, -h * 0.2, w * 0.18, h * 0.5, 0.1, 0, TAU); g.fill();
	g.restore();
}

function chocoCurl(g, cx, cy, r) {
	g.save();
	g.translate(cx, cy);
	for (let k = 0; k < 3; k++) {
		g.beginPath();
		for (let a = 0; a < TAU * 1.6; a += 0.05) {
			const rr = r * (0.25 + a / (TAU * 1.6) * 0.75) - k * 6;
			const x = Math.cos(a + k) * rr * 1.25, y = Math.sin(a + k) * rr;
			a === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
		}
		g.strokeStyle = ['#1a0c09', '#2e1812', '#4a2a20'][k];
		g.lineWidth = 22 - k * 6;
		g.lineCap = 'round';
		g.stroke();
	}
	g.restore();
}

function crimp(g, x0, x1, h) {
	g.fillStyle = BROWN_DARK; g.fillRect(x0, 0, x1 - x0, h);
	g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 3;
	for (let x = x0 + 6; x < x1; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
	g.strokeStyle = 'rgba(0,0,0,.35)';
	for (let x = x0 + 12; x < x1; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
}

function badge(g, x, y, w, h, lines) {
	g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4;
	g.beginPath(); g.roundRect(x, y, w, h, 18); g.stroke();
	g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
	const lh = h / (lines.length + 1);
	lines.forEach((t, i) => { g.font = `${i === 0 ? 800 : 700} ${i === 0 ? 30 : 22}px ${FONT}`; g.fillText(t, x + w / 2, y + lh * (i + 1)); });
}

/** Front artwork, 2048 × 700 (same proportions as the bar's front face). */
export function frontTexture() {
	return canvasTexture(2048, 700, (g, W, H) => {
		const C = 0.035 * W; // crimp width
		g.fillStyle = BROWN; g.fillRect(0, 0, W, H);
		// purple panel
		g.fillStyle = PURPLE; g.fillRect(W * 0.5, 0, W * 0.5, H);
		// big X straddling the two halves
		g.save();
		g.beginPath(); g.rect(C, 0, W - 2 * C, H); g.clip();
		g.fillStyle = PURPLE_X;
		const cx = W * 0.53, half = H * 0.62;
		for (const s of [1, -1]) {
			g.beginPath();
			g.moveTo(cx - half * 0.55 * s - 70, -10); g.lineTo(cx - half * 0.55 * s + 70, -10);
			g.lineTo(cx + half * 0.55 * s + 70, H + 10); g.lineTo(cx + half * 0.55 * s - 70, H + 10);
			g.closePath(); g.fill();
		}
		g.restore();
		// subtle sheen
		const sheen = g.createLinearGradient(0, 0, 0, H);
		sheen.addColorStop(0, 'rgba(255,255,255,.10)'); sheen.addColorStop(0.45, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(0,0,0,.18)');
		g.fillStyle = sheen; g.fillRect(0, 0, W, H);
		// bottom band
		g.fillStyle = BAND; g.fillRect(C, H * 0.76, W * 0.44, H * 0.13);
		g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
		g.font = `700 44px ${FONT}`; g.fillText('CHOCO ALMOND BAR', C + 50, H * 0.825);
		// brand script
		g.font = `italic 600 40px Georgia, serif`; g.fillStyle = 'rgba(255,255,255,.85)';
		g.fillText('RiteBite', C + 50, H * 0.13);
		// MAX PROTEIN DAILY
		g.fillStyle = '#fff';
		g.font = `900 150px ${FONT}`; g.fillText('MAX', C + 46, H * 0.33);
		g.font = `900 150px ${FONT}`; g.fillText('PROTEIN', C + 46, H * 0.53);
		const pw = g.measureText('PROTEIN').width;
		g.font = `600 34px ${FONT}`; g.fillText('®', C + 52 + pw, H * 0.47);
		g.fillStyle = LILAC; g.font = `800 86px ${FONT}`; g.fillText('DAILY', C + 50, H * 0.68);
		// chocolate curl + almonds
		chocoCurl(g, W * 0.43, H * 0.5, 95);
		almondPath(g, W * 0.49, H * 0.42, 70, 150, -0.25);
		almondPath(g, W * 0.555, H * 0.47, 72, 160, 0.12);
		// right panel copy
		g.fillStyle = '#fff'; g.textAlign = 'center';
		g.font = `700 30px ${FONT}`; g.fillText('ALL NEW', W * 0.73, H * 0.15);
		g.font = `800 40px ${FONT}`; g.fillText('WORK-OUT', W * 0.73, H * 0.23);
		g.font = `700 26px ${FONT}`; g.fillText('BAR', W * 0.73, H * 0.3);
		// 10g protein badge
		g.fillStyle = BROWN; g.beginPath(); g.roundRect(W * 0.8, H * 0.08, W * 0.095, H * 0.3, 26); g.fill();
		g.fillStyle = '#fff'; g.font = `900 70px ${FONT}`; g.fillText('10g', W * 0.8475, H * 0.19);
		g.font = `800 30px ${FONT}`; g.fillText('PROTEIN', W * 0.8475, H * 0.3);
		// claim badges
		badge(g, W * 0.635, H * 0.46, W * 0.07, H * 0.25, ['5g', 'FIBRE']);
		badge(g, W * 0.715, H * 0.46, W * 0.085, H * 0.25, ['ZERO', 'ADDED', 'SUGAR']);
		badge(g, W * 0.81, H * 0.46, W * 0.07, H * 0.25, ['2h', 'ENERGY*']);
		g.font = `700 34px ${FONT}`; g.textAlign = 'right'; g.fillStyle = '#fff';
		g.fillText('50g', W * 0.94, H * 0.84);
		// veg mark
		g.strokeStyle = '#1f9d3a'; g.lineWidth = 4; g.strokeRect(W * 0.945, H * 0.77, 30, 30);
		g.fillStyle = '#1f9d3a'; g.beginPath(); g.arc(W * 0.945 + 15, H * 0.77 + 15, 8, 0, TAU); g.fill();
		// crimped ends
		crimp(g, 0, C, H); crimp(g, W - C, W, H);
	});
}

export function backTexture() {
	return canvasTexture(2048, 700, (g, W, H) => {
		const C = 0.035 * W;
		g.fillStyle = BROWN; g.fillRect(0, 0, W, H);
		g.fillStyle = PURPLE; g.fillRect(0, H * 0.72, W, H * 0.28);
		g.fillStyle = 'rgba(255,255,255,.06)'; g.font = `900 120px ${FONT}`; g.textBaseline = 'middle';
		for (let i = 0; i < 4; i++) g.fillText('MAX PROTEIN  MAX PROTEIN', -200 + i * 140, H * (0.12 + i * 0.17));
		g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `800 60px ${FONT}`;
		g.fillText('MAX PROTEIN DAILY · CHOCO ALMOND', W / 2, H * 0.86);
		// fin seal down the middle
		g.fillStyle = BROWN_DARK; g.fillRect(C, H * 0.47, W - 2 * C, 26);
		crimp(g, 0, C, H); crimp(g, W - C, W, H);
	});
}

const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

let shared;
function assets() {
	if (shared) return shared;
	const W = 2.8, H = 0.96, D = 0.36;
	const geo = new THREE.BoxGeometry(W, H, D, 140, 28, 6);
	const p = geo.attributes.position;
	for (let i = 0; i < p.count; i++) {
		const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
		const ax = Math.abs(x) / (W / 2), ny = y / (H / 2);
		const pill = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(ny), 5)));
		const body = smooth(0.93, 0.82, ax); // 1 in the body, 0 at the crimp
		let nz = (z / (D / 2)) * (D / 2) * pill * (0.05 + 0.95 * body);
		if (ax > 0.93) nz = Math.sign(z || 1) * 0.008 + Math.sin(y * 110) * 0.006;
		// slight bulge toward the middle of the bar
		nz *= 1 + 0.08 * (1 - ax * ax);
		p.setXYZ(i, x * (ax > 0.93 ? 1 : 1 - 0.01 * body), y * (1 - 0.06 * (1 - body) * (ax > 0.93 ? 0 : 1)), nz);
	}
	geo.computeVertexNormals();
	const foil = { metalness: 0.25, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.25 };
	const side = new THREE.MeshPhysicalMaterial({ color: 0x2a1214, ...foil });
	const front = new THREE.MeshPhysicalMaterial({ map: frontTexture(), ...foil });
	const back = new THREE.MeshPhysicalMaterial({ map: backTexture(), ...foil });
	shared = { geo, mats: [side, side, side, side, front, back] };
	return shared;
}

export function createMaxBar() {
	const { geo, mats } = assets();
	return new THREE.Mesh(geo, mats);
}

let almondShared;
export function createAlmond() {
	if (!almondShared) {
		const geo = new THREE.SphereGeometry(1, 28, 20);
		const p = geo.attributes.position;
		for (let i = 0; i < p.count; i++) {
			const y = p.getY(i);
			const k = y > 0 ? 1 - y * 0.55 : 1 - y * y * 0.15;
			p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * k);
		}
		geo.computeVertexNormals();
		const tex = canvasTexture(256, 256, (g) => {
			g.fillStyle = '#93491f'; g.fillRect(0, 0, 256, 256);
			for (let i = 0; i < 70; i++) {
				g.strokeStyle = `rgba(${Math.random() < 0.5 ? '60,24,6' : '190,120,70'},${0.25 + Math.random() * 0.3})`;
				g.lineWidth = 1 + Math.random() * 3;
				const x = Math.random() * 256;
				g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 8, 80, x - 8, 170, x + 4, 256); g.stroke();
			}
		});
		almondShared = { geo, mat: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }) };
	}
	const m = new THREE.Mesh(almondShared.geo, almondShared.mat);
	m.scale.set(0.15, 0.25, 0.085);
	return m;
}

let curlShared;
export function createChocoCurl() {
	if (!curlShared) {
		const pts = [];
		for (let a = 0; a <= TAU * 2.2; a += 0.12) {
			const r = 0.05 + a * 0.022;
			pts.push(new THREE.Vector3(Math.cos(a) * r, (a - TAU * 1.1) * 0.03, Math.sin(a) * r));
		}
		const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.03, 8);
		geo.scale(1, 1, 1);
		curlShared = { geo, mat: new THREE.MeshPhysicalMaterial({ color: 0x2a140e, roughness: 0.35, clearcoat: 0.6 }) };
	}
	return new THREE.Mesh(curlShared.geo, curlShared.mat);
}
