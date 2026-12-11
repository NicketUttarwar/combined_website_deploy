// Page behaviour that does not need WebGL: nav, reveals, counters, rotator, active section tracking.
export const state = {
	activeRole: 0,
	activePlace: 0,
	hue: 0.63,
	sectionIndex: 0,
	pointer: { x: 0, y: 0, cx: innerWidth / 2, cy: innerHeight / 2, moved: false },
};

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initUI() {
	const nav = document.getElementById('nav');
	const toggle = document.getElementById('nav-toggle');
	toggle.addEventListener('click', () => {
		const open = nav.classList.toggle('open');
		toggle.setAttribute('aria-expanded', String(open));
	});
	nav.querySelectorAll('.nav-links a').forEach((a) => a.addEventListener('click', () => {
		nav.classList.remove('open');
		toggle.setAttribute('aria-expanded', 'false');
	}));

	// Reveal on scroll
	const revealIO = new IntersectionObserver((entries) => {
		entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); } });
	}, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
	document.querySelectorAll('.reveal').forEach((el) => revealIO.observe(el));

	// Counters
	const countIO = new IntersectionObserver((entries) => {
		entries.forEach((e) => {
			if (!e.isIntersecting) return;
			countIO.unobserve(e.target);
			const end = Number(e.target.dataset.count);
			const start = performance.now();
			const dur = reduced ? 1 : 1600;
			const step = (now) => {
				const k = Math.min(1, (now - start) / dur);
				e.target.textContent = Math.round(end * (1 - Math.pow(1 - k, 3)));
				if (k < 1) requestAnimationFrame(step);
			};
			requestAnimationFrame(step);
		});
	}, { threshold: 0.6 });
	document.querySelectorAll('[data-count]').forEach((el) => countIO.observe(el));

	// Active role / place cards (middle band of the viewport)
	const band = { rootMargin: '-45% 0px -45% 0px' };
	const roleIO = new IntersectionObserver((entries) => {
		entries.forEach((e) => {
			if (!e.isIntersecting) return;
			document.querySelectorAll('.role').forEach((r) => r.classList.toggle('active', r === e.target));
			state.activeRole = Number(e.target.dataset.role);
		});
	}, band);
	document.querySelectorAll('.role').forEach((el) => roleIO.observe(el));
	document.querySelector('.role')?.classList.add('active');

	const placeIO = new IntersectionObserver((entries) => {
		entries.forEach((e) => {
			if (!e.isIntersecting) return;
			document.querySelectorAll('.place').forEach((r) => r.classList.toggle('active', r === e.target));
			state.activePlace = Number(e.target.dataset.place);
		});
	}, band);
	document.querySelectorAll('.place').forEach((el) => placeIO.observe(el));
	document.querySelector('.place')?.classList.add('active');

	// Flip cards: tap/click/keyboard
	document.querySelectorAll('.flip button').forEach((b) => b.addEventListener('click', () => b.parentElement.classList.toggle('flipped')));

	// Typed rotator
	const phrases = ['Product · DevOps · AI', 'help me help you', 'USA/India cross border finance guinea pig'];
	const rot = document.getElementById('rotator');
	if (rot && !reduced) {
		let pi = 0, ci = phrases[0].length, deleting = false, hold = 60;
		setInterval(() => {
			const p = phrases[pi];
			if (hold > 0) { hold--; return; }
			if (deleting) {
				ci--;
				if (ci <= 0) { deleting = false; pi = (pi + 1) % phrases.length; hold = 4; }
			} else {
				ci++;
				if (ci >= phrases[pi].length) { ci = phrases[pi].length; deleting = true; hold = 55; }
			}
			rot.textContent = phrases[pi].slice(0, Math.max(0, ci));
		}, 45);
	}

	// Pointer
	addEventListener('pointermove', (e) => {
		const p = state.pointer;
		p.cx = e.clientX; p.cy = e.clientY; p.moved = true;
		p.x = (e.clientX / innerWidth) * 2 - 1;
		p.y = -((e.clientY / innerHeight) * 2 - 1);
	}, { passive: true });

	// Scroll-linked chrome
	const sections = [...document.querySelectorAll('main > section[id], main > section[data-hue]')];
	const navLinks = [...document.querySelectorAll('.nav-links a')];
	const dots = [...document.querySelectorAll('.dots a')];
	const progress = document.getElementById('progress');
	const glow = document.getElementById('cursor-glow');
	let gx = innerWidth / 2, gy = innerHeight / 2;

	function tick() {
		const y = scrollY;
		const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
		progress.style.transform = `scaleX(${y / max})`;
		nav.classList.toggle('scrolled', y > 20);

		let current = sections[0];
		for (const s of sections) if (s.getBoundingClientRect().top <= innerHeight * 0.45) current = s;
		if (current) {
			state.hue = Number(current.dataset.hue ?? state.hue);
			const id = current.id || '';
			navLinks.forEach((a) => {
				const h = a.getAttribute('href').slice(1);
				a.classList.toggle('active', h === id || (id === 'faq' && h === 'about'));
			});
			dots.forEach((a) => a.classList.toggle('active', a.getAttribute('href').slice(1) === id));
		}

		gx += (state.pointer.cx - gx) * 0.12;
		gy += (state.pointer.cy - gy) * 0.12;
		glow.style.transform = `translate(${gx}px, ${gy}px)`;
		requestAnimationFrame(tick);
	}
	requestAnimationFrame(tick);
}
