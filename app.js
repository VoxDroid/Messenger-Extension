(() => {
  const root = document.documentElement;
  const shell = document.getElementById('appShell');
  const rail = document.getElementById('docRail');

  // 1. Theme toggle (respects system preference, persists in localStorage)
  let storedTheme = null; try { storedTheme = localStorage.getItem('mce-docs-theme'); } catch {}
  const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
  const initialTheme = storedTheme || (prefersLight ? 'light' : 'dark');
  root.setAttribute('data-theme', initialTheme);

  const themeBtn = document.getElementById('themeToggle');
  function syncThemeIcon() {
    if (!themeBtn) return;
    const isLight = root.getAttribute('data-theme') === 'light';
    themeBtn.setAttribute('aria-label', isLight ? 'Switch to dark theme' : 'Switch to light theme');
    themeBtn.title = isLight ? 'Switch to dark theme' : 'Switch to light theme';
    themeBtn.innerHTML = isLight
      ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  }
  syncThemeIcon();

  themeBtn?.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('mce-docs-theme', next); } catch {}
    syncThemeIcon();
  });

  // 2. Collapsible documentation rail (mirrors Messenger Extension's own dock!)
  const collapseBtn = document.getElementById('collapseRail');
  collapseBtn?.addEventListener('click', () => {
    const collapsed = shell.classList.toggle('collapsed');
    collapseBtn.setAttribute('aria-pressed', String(collapsed));
    collapseBtn.title = collapsed ? 'Expand navigation rail' : 'Collapse navigation rail';
  });

  // Mobile drawer toggle
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  mobileMenuBtn?.addEventListener('click', () => {
    rail.classList.toggle('mobile-open');
  });

  // 3. Scrollspy for rail navigation
  const navLinks = [...document.querySelectorAll('.nav-item[href^="#"]')];
  const sections = navLinks
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);

  navLinks.forEach((a) => {
    a.addEventListener('click', () => rail.classList.remove('mobile-open'));
  });

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const id = '#' + entry.target.id;
          navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === id));
        }
      }
    },
    { rootMargin: '-20% 0px -65% 0px' },
  );
  sections.forEach((s) => observer.observe(s));

  // 4. Generic tabbed panels (Screenshots + Install)
  document.querySelectorAll('[data-tab-group]').forEach((group) => {
    const btns = [...group.querySelectorAll('[data-tab]')];
    const panels = [...group.querySelectorAll('[data-panel]')];
    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tab');
        btns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        panels.forEach((p) => {
          p.classList.toggle('active', p.getAttribute('data-panel') === target);
        });
      });
    });
  });

  // 5. Interactive Privacy Initials Demo
  const demoAvatar = document.getElementById('demoAvatar');
  const demoRow = document.getElementById('demoRow');
  const customPicker = document.getElementById('customColorPicker');
  const blurNameCheck = document.getElementById('demoBlurName');
  const blurMsgCheck = document.getElementById('demoBlurMsg');

  function applyInitialsStyle(style) {
    if (!demoAvatar) return;
    demoAvatar.className = 'demo-avatar';
    demoAvatar.style.background = '';
    demoAvatar.style.color = '#ffffff';
    if (style === 'glass') demoAvatar.classList.add('style-glass');
    else if (style === 'grey') demoAvatar.classList.add('style-grey');
    else if (style === 'blue') demoAvatar.classList.add('style-blue');
    else if (style === 'custom' && customPicker) {
      const hex = customPicker.value;
      demoAvatar.style.background = hex;
      // Compute relative luminance for readable black/white initials (same rule as src/lib/text.ts)
      const r = parseInt(hex.slice(1, 3), 16) / 255;
      const g = parseInt(hex.slice(3, 5), 16) / 255;
      const b = parseInt(hex.slice(5, 7), 16) / 255;
      const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      demoAvatar.style.color = lum > 0.35 ? '#050505' : '#ffffff';
    }
  }

  document.querySelectorAll('[data-initials-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-initials-style]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      applyInitialsStyle(btn.getAttribute('data-initials-style'));
    });
  });

  customPicker?.addEventListener('input', () => {
    document.querySelectorAll('[data-initials-style]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-initials-style') === 'custom');
    });
    applyInitialsStyle('custom');
  });

  blurNameCheck?.addEventListener('change', () => {
    demoRow?.classList.toggle('blur-name', blurNameCheck.checked);
  });
  blurMsgCheck?.addEventListener('change', () => {
    demoRow?.classList.toggle('blur-msg', blurMsgCheck.checked);
  });

  // 6. Copy buttons on code blocks
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pre = btn.parentElement?.querySelector('pre');
      if (!pre) return;
      try {
        await navigator.clipboard.writeText(pre.textContent || '');
        const prev = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = prev; }, 1400);
      } catch {}
    });
  });

  // 7. Click-to-zoom lightbox for screenshots
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  document.querySelectorAll('.shot-figure img').forEach((img) => {
    img.addEventListener('click', () => {
      if (!lightbox || !lightboxImg) return;
      lightboxImg.src = img.src;
      lightboxImg.alt = img.alt;
      lightbox.classList.add('open');
    });
  });
  lightbox?.addEventListener('click', () => lightbox.classList.remove('open'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') lightbox?.classList.remove('open');
  });
})();
