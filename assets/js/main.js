(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Lazy videos: load the file only when the player comes near the viewport */
  const loadVideo = (v) => {
    if (v.dataset.loaded || !v.dataset.src) return;
    v.src = v.dataset.src; v.dataset.loaded = '1';
    if (v.hasAttribute('data-autoplay') && !reduce) { v.play().catch(() => {}); }
  };

  /* Reveal on scroll + lazy video loading.
     Plain scroll/resize checks (no IntersectionObserver), so content always appears
     while scrolling, in every browser, and anything already passed is shown too. */
  let pending = [...document.querySelectorAll('.reveal')];
  let videos = [...document.querySelectorAll('video[data-src]')];
  if (reduce) { pending.forEach((el) => el.classList.add('in')); pending = []; }
  let ticking = false;
  const check = () => {
    ticking = false;
    const h = window.innerHeight;
    pending = pending.filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < h * 0.92 && r.bottom > -h) { el.classList.add('in'); return false; }   // in view, or scrolled past
      if (r.bottom <= -h) { el.classList.add('in'); return false; }
      return true;
    });
    videos = videos.filter((v) => {
      const r = v.getBoundingClientRect();
      if (r.top < h + 300 && r.bottom > -300) { loadVideo(v); return false; }
      return true;
    });
  };
  const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  window.addEventListener('load', check);
  check();
  // safety net: if frames are throttled, still run the check
  setInterval(() => { if (pending.length || videos.length) check(); }, 400);

  /* Hero video: fade in over the poster once it really plays, pause it when scrolled away */
  const heroVideo = document.querySelector('.hero video');
  if (heroVideo) {
    heroVideo.addEventListener('playing', () => heroVideo.classList.add('playing'));
    if ('IntersectionObserver' in window && !reduce) {
      new IntersectionObserver(([e]) => {
        if (!heroVideo.dataset.loaded) return;
        if (e.isIntersecting) heroVideo.play().catch(() => {}); else heroVideo.pause();
      }).observe(heroVideo);
    }
  }

  /* Header: hairline once the page is scrolled; anchors land just below it */
  const header = document.querySelector('.site-header, .case-header');
  if (header) {
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    const setOffset = () => document.documentElement.style.setProperty('--header-h', header.offsetHeight + 'px');
    window.addEventListener('resize', setOffset); setOffset();
  }

  /* One-page menu: underline the link of the section being read */
  const navLinks = [...document.querySelectorAll('.nav a[data-section]')];
  const sections = navLinks.map((a) => document.getElementById(a.dataset.section)).filter(Boolean);
  if (sections.length) {
    let spyQueued = false;
    const mark = () => {
      spyQueued = false;
      const line = window.innerHeight * 0.4;   // the section crossing 40% of the screen is "current"
      let current = null;
      sections.forEach((s) => { const r = s.getBoundingClientRect(); if (r.top <= line && r.bottom > line) current = s.id; });
      navLinks.forEach((a) => { if (a.dataset.section === current) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    };
    window.addEventListener('scroll', () => { if (!spyQueued) { spyQueued = true; requestAnimationFrame(mark); } }, { passive: true });
    window.addEventListener('resize', mark);
    mark();
  }

  /* Custom player controls, kept in sync with the native controls */
  document.querySelectorAll('[data-player]').forEach((wrap) => {
    const v = wrap.querySelector('video');
    const ctl = document.querySelector(`[data-controls="${wrap.dataset.player}"]`);
    if (!v || !ctl) return;
    const toggle = ctl.querySelector('[data-act="toggle"]');
    const mute = ctl.querySelector('[data-act="mute"]');
    const sync = () => {
      if (toggle) toggle.firstChild.textContent = v.paused ? 'Play ' : 'Pause ';
      if (mute) { mute.firstChild.textContent = v.muted ? 'Sound off ' : 'Sound on '; mute.setAttribute('aria-pressed', String(!v.muted)); }
    };
    ['play', 'pause', 'volumechange', 'ended'].forEach((ev) => v.addEventListener(ev, sync));
    // film page: start playing as soon as the visitor arrives (with sound if the browser allows,
    // otherwise muted with the Sound button ready); the play controls always work as a fallback
    if (v.hasAttribute('data-autostart')) {
      const start = () => v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
      if (v.readyState >= 2) start(); else v.addEventListener('canplay', start, { once: true });
    }
    ctl.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      loadVideo(v);
      if (b.dataset.act === 'toggle') { v.paused ? v.play().catch(() => {}) : v.pause(); }
      if (b.dataset.act === 'mute') { v.muted = !v.muted; }
      if (b.dataset.act === 'replay') { v.currentTime = 0; v.play().catch(() => {}); }
    });
    sync();
  });

  /* Lightbox for zoomable images */
  const zoomables = document.querySelectorAll('img.zoomable');
  if (zoomables.length) {
    const lb = document.createElement('div');
    lb.className = 'lightbox'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Image preview');
    lb.innerHTML = '<img alt=""><button type="button" aria-label="Close preview">×</button>';
    document.body.appendChild(lb);
    const big = lb.querySelector('img'); const close = lb.querySelector('button');
    let last = null;
    const open = (img) => {
      last = img; big.src = img.dataset.full || img.currentSrc || img.src; big.alt = img.alt;
      lb.classList.add('open'); document.body.style.overflow = 'hidden'; close.focus();
    };
    const shut = () => { lb.classList.remove('open'); document.body.style.overflow = ''; if (last) last.focus(); };
    zoomables.forEach((img) => {
      img.tabIndex = 0; img.setAttribute('role', 'button'); img.setAttribute('aria-label', (img.alt || 'Image') + ' — open larger view');
      img.addEventListener('click', () => open(img));
      img.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(img); } });
    });
    lb.addEventListener('click', (e) => { if (e.target !== big) shut(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && lb.classList.contains('open')) shut(); });
  }

  /* Contact form: opens the visitor's email app with a ready-to-send message */
  const form = document.querySelector('#inquiry');
  if (form) {
    const status = form.querySelector('.form-status');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = new FormData(form);
      const name = (d.get('name') || '').toString().trim();
      const email = (d.get('email') || '').toString().trim();
      const project = (d.get('project') || '').toString().trim();
      status.classList.remove('error');
      if (!name || !email || !project) {
        status.textContent = 'Please add your name, email and a few words about the project.';
        status.classList.add('error');
        (!name ? form.name : !email ? form.email : form.project).focus();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        status.textContent = 'That email address doesn’t look quite right.';
        status.classList.add('error'); form.email.focus(); return;
      }
      const services = d.getAll('services').join(', ') || 'Not specified';
      const lines = [
        `Name: ${name}`, `Email: ${email}`, `Help with: ${services}`,
        `Timeline: ${(d.get('timeline') || '—').toString().trim() || '—'}`,
        `Budget: ${(d.get('budget') || '—').toString().trim() || '—'}`, '', project,
      ];
      const to = form.dataset.to;
      const href = `mailto:${to}?subject=${encodeURIComponent('Project inquiry from ' + name)}&body=${encodeURIComponent(lines.join('\n'))}`;
      window.location.href = href;
      status.textContent = `Your email app should open now. If it doesn’t, write to ${to}.`;
    });
  }

  /* Current year */
  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
})();
