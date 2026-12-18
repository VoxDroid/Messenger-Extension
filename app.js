(() => {
  "use strict";

  const THEME_KEY = "mce-docs-theme";
  const RAIL_KEY = "mce-docs-rail";

  const root = document.documentElement;
  const shell = document.getElementById("shell");
  const rail = document.getElementById("rail");
  const mainCol = document.getElementById("mainCol");
  const railBackdrop = document.getElementById("railBackdrop");
  const collapseRailBtn = document.getElementById("collapseRail");
  const openRailBtn = document.getElementById("openRail");
  const closeRailBtn = document.getElementById("closeRail");
  const themeToggleBtn = document.getElementById("themeToggle");
  const topbarCrumb = document.getElementById("topbarCrumb");
  const liveStatus = document.getElementById("liveStatus");

  const announce = (msg) => {
    if (!liveStatus) return;
    liveStatus.textContent = "";
    requestAnimationFrame(() => {
      liveStatus.textContent = msg;
    });
  };

  /* =========================================================================
     1. Theme toggle + live prefers-color-scheme listener
     ========================================================================= */
  const applyTheme = (theme, persist = false) => {
    root.setAttribute("data-theme", theme);
    if (themeToggleBtn) {
      themeToggleBtn.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
      );
    }
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {}
    }
  };

  const initialTheme = root.getAttribute("data-theme") === "light" ? "light" : "dark";
  applyTheme(initialTheme, false);

  themeToggleBtn?.addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next, true);
    announce(`Switched to ${next} theme`);
  });

  const colorSchemeMql = window.matchMedia("(prefers-color-scheme: light)");
  const onSchemeChange = (e) => {
    try {
      if (localStorage.getItem(THEME_KEY)) return;
    } catch {}
    applyTheme(e.matches ? "light" : "dark", false);
  };
  if (colorSchemeMql.addEventListener) {
    colorSchemeMql.addEventListener("change", onSchemeChange);
  }

  /* =========================================================================
     2. Desktop Rail Collapse (persisted) & Mobile Drawer (inert + Escape)
     ========================================================================= */
  const setDesktopCollapsed = (collapsed, persist = false) => {
    shell?.classList.toggle("collapsed", collapsed);
    if (collapseRailBtn) {
      collapseRailBtn.setAttribute("aria-expanded", String(!collapsed));
      collapseRailBtn.setAttribute(
        "aria-label",
        collapsed ? "Expand sidebar" : "Collapse sidebar"
      );
    }
    if (persist) {
      try {
        localStorage.setItem(RAIL_KEY, collapsed ? "collapsed" : "expanded");
      } catch {}
    }
  };

  try {
    if (localStorage.getItem(RAIL_KEY) === "collapsed") {
      setDesktopCollapsed(true, false);
    }
  } catch {}

  collapseRailBtn?.addEventListener("click", () => {
    const next = !shell?.classList.contains("collapsed");
    setDesktopCollapsed(next, true);
  });

  const setMobileDrawer = (open) => {
    rail?.classList.toggle("open", open);
    railBackdrop?.classList.toggle("open", open);
    openRailBtn?.setAttribute("aria-expanded", String(open));
    if (mainCol && "inert" in mainCol) {
      mainCol.inert = open;
    }
    if (open) {
      closeRailBtn?.focus();
    } else {
      openRailBtn?.focus();
    }
  };

  openRailBtn?.addEventListener("click", () => setMobileDrawer(true));
  closeRailBtn?.addEventListener("click", () => setMobileDrawer(false));
  railBackdrop?.addEventListener("click", () => setMobileDrawer(false));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && rail?.classList.contains("open")) {
      setMobileDrawer(false);
    }
  });

  /* =========================================================================
     3. rAF-Throttled Scrollspy with bottom-of-page override
     ========================================================================= */
  const navLinks = Array.from(document.querySelectorAll(".rail-nav .nav-item"));
  const sections = navLinks
    .map((link) => {
      const id = link.getAttribute("href")?.slice(1);
      const el = id ? document.getElementById(id) : null;
      return el ? { id, el, link, label: link.dataset.label || link.textContent.trim() } : null;
    })
    .filter(Boolean);

  let spyTicking = false;
  const updateScrollspy = () => {
    spyTicking = false;
    if (!sections.length) return;

    const atBottom =
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
    let active = sections[0];
    if (atBottom) {
      active = sections[sections.length - 1];
    } else {
      const offset = 110;
      for (const item of sections) {
        if (item.el.getBoundingClientRect().top <= offset) {
          active = item;
        }
      }
    }

    for (const item of sections) {
      if (item === active) {
        item.link.setAttribute("aria-current", "location");
      } else {
        item.link.removeAttribute("aria-current");
      }
    }
    if (topbarCrumb) {
      topbarCrumb.textContent = active.label;
    }
  };

  window.addEventListener(
    "scroll",
    () => {
      if (!spyTicking) {
        spyTicking = true;
        requestAnimationFrame(updateScrollspy);
      }
    },
    { passive: true }
  );
  updateScrollspy();

  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      if (rail?.classList.contains("open")) {
        setMobileDrawer(false);
      }
    });
  });

  /* =========================================================================
     4. Interactive Before / After Slider + Side-by-Side Toggle
     ========================================================================= */
  const baStage = document.getElementById("baStage");
  const baRange = document.getElementById("baRange");
  const modeSlider = document.getElementById("modeSlider");
  const modeSplit = document.getElementById("modeSplit");
  const baSliderWrap = document.getElementById("baSliderWrap");
  const baSplitWrap = document.getElementById("baSplitWrap");

  const setSplitPos = (pct) => {
    const clamped = Math.max(0, Math.min(100, pct));
    baStage?.style.setProperty("--pos", `${clamped}%`);
    if (baRange) baRange.value = String(Math.round(clamped));
  };

  baRange?.addEventListener("input", () => setSplitPos(Number(baRange.value)));

  if (baStage) {
    let dragging = false;
    const updateFromClientX = (clientX) => {
      const rect = baStage.getBoundingClientRect();
      if (!rect.width) return;
      setSplitPos(((clientX - rect.left) / rect.width) * 100);
    };
    baStage.addEventListener("pointerdown", (e) => {
      dragging = true;
      baStage.setPointerCapture?.(e.pointerId);
      updateFromClientX(e.clientX);
    });
    baStage.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      updateFromClientX(e.clientX);
    });
    const endDrag = () => {
      dragging = false;
    };
    baStage.addEventListener("pointerup", endDrag);
    baStage.addEventListener("pointercancel", endDrag);
  }

  const setCompareMode = (mode) => {
    const isSlider = mode === "slider";
    if (baSliderWrap) baSliderWrap.hidden = !isSlider;
    if (baSplitWrap) baSplitWrap.hidden = isSlider;
    modeSlider?.setAttribute("aria-pressed", String(isSlider));
    modeSplit?.setAttribute("aria-pressed", String(!isSlider));
  };

  modeSlider?.addEventListener("click", () => setCompareMode("slider"));
  modeSplit?.addEventListener("click", () => setCompareMode("split"));

  /* =========================================================================
     5. Interactive Privacy Mode Demo (Exact App.svelte + WCAG AA contrast)
     ========================================================================= */
  const demoList = document.getElementById("demoList");
  const styleButtons = Array.from(document.querySelectorAll("[data-privacy-style]"));
  const customColorWrap = document.getElementById("customColorWrap");
  const customColorInput = document.getElementById("customColorInput");
  const customSwatch = document.getElementById("customSwatch");
  const swPrivacy = document.getElementById("swPrivacy");
  const swBlurNames = document.getElementById("swBlurNames");
  const swBlurPreviews = document.getElementById("swBlurPreviews");

  const hexLuminance = (hex) => {
    const clean = hex.replace("#", "");
    if (clean.length !== 6) return 0;
    const [r, g, b] = [0, 2, 4].map((i) => {
      const c = parseInt(clean.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const updateCustomColor = (hex) => {
    if (!demoList) return;
    const fg = hexLuminance(hex) > 0.179 ? "#080809" : "#ffffff";
    demoList.style.setProperty("--demo-custom-bg", hex);
    demoList.style.setProperty("--demo-custom-fg", fg);
    if (customSwatch) customSwatch.style.background = hex;
  };

  const setPrivacyStyle = (style) => {
    if (!demoList) return;
    demoList.setAttribute("data-style", style);
    styleButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.privacyStyle === style));
    });
    if (customColorWrap) {
      customColorWrap.hidden = style !== "custom";
    }
  };

  styleButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setPrivacyStyle(btn.dataset.privacyStyle || "glass");
    });
  });

  customColorInput?.addEventListener("input", () => {
    updateCustomColor(customColorInput.value);
  });
  updateCustomColor(customColorInput?.value || "#0866ff");

  swPrivacy?.addEventListener("click", () => {
    const next = swPrivacy.getAttribute("aria-checked") !== "true";
    swPrivacy.setAttribute("aria-checked", String(next));
    demoList?.setAttribute("data-privacy", next ? "on" : "off");
  });

  swBlurNames?.addEventListener("click", () => {
    const next = swBlurNames.getAttribute("aria-checked") !== "true";
    swBlurNames.setAttribute("aria-checked", String(next));
    demoList?.setAttribute("data-blur-names", String(next));
  });

  swBlurPreviews?.addEventListener("click", () => {
    const next = swBlurPreviews.getAttribute("aria-checked") !== "true";
    swBlurPreviews.setAttribute("aria-checked", String(next));
    demoList?.setAttribute("data-blur-previews", String(next));
  });

  /* =========================================================================
     6. Full WAI-ARIA Install Tabs + Browser Auto-Detection
     ========================================================================= */
  const tabButtons = Array.from(document.querySelectorAll('.tabs [role="tab"]'));
  const activateTab = (targetBtn, moveFocus = false) => {
    tabButtons.forEach((btn) => {
      const selected = btn === targetBtn;
      btn.setAttribute("aria-selected", String(selected));
      btn.setAttribute("tabindex", selected ? "0" : "-1");
      const panelId = btn.getAttribute("aria-controls");
      const panel = panelId ? document.getElementById(panelId) : null;
      if (panel) panel.hidden = !selected;
    });
    if (moveFocus) targetBtn.focus();
  };

  tabButtons.forEach((btn, idx) => {
    btn.addEventListener("click", () => activateTab(btn, false));
    btn.addEventListener("keydown", (e) => {
      let nextIdx = idx;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabButtons.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabButtons.length - 1;
      else return;
      e.preventDefault();
      activateTab(tabButtons[nextIdx], true);
    });
  });

  if (/firefox/i.test(navigator.userAgent)) {
    const ffTab = document.getElementById("tab-firefox");
    if (ffTab) activateTab(ffTab, false);
  }

  /* =========================================================================
     7. Clipboard Copy Buttons (with execCommand fallback & timer cleanup)
     ========================================================================= */
  const copyText = async (text) => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {}
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    if (!ok) throw new Error("Copy failed");
  };

  const copyTimers = new WeakMap();
  document.querySelectorAll("[data-copy-target], [data-copy-text]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text =
        btn.dataset.copyText ||
        document.getElementById(btn.dataset.copyTarget || "")?.textContent ||
        "";
      if (!text) return;
      try {
        await copyText(text);
        const orig = btn.dataset.origLabel || btn.textContent;
        btn.dataset.origLabel = orig;
        btn.textContent = "Copied";
        announce("Copied to clipboard");
        clearTimeout(copyTimers.get(btn));
        copyTimers.set(
          btn,
          setTimeout(() => {
            btn.textContent = orig;
          }, 1600)
        );
      } catch {
        announce("Copy failed");
      }
    });
  });

  /* =========================================================================
     8. Native <dialog> Lightbox Gallery (Prev/Next + Focus Restore)
     ========================================================================= */
  const lightbox = document.getElementById("lightbox");
  const lbImg = document.getElementById("lbImg");
  const lbTitle = document.getElementById("lbTitle");
  const lbPrev = document.getElementById("lbPrev");
  const lbNext = document.getElementById("lbNext");
  const lbClose = document.getElementById("lbClose");

  const gallery = [
    { src: "assets/before-messenger.webp", title: "Before — Default Messenger sidebar", alt: "Default Messenger web layout with full-width sidebar" },
    { src: "assets/after-collapsed.webp", title: "After — Collapsed 72px photo dock", alt: "Messenger with collapsed 72px avatar dock and hover card" },
    { src: "assets/after-folders.webp", title: "Chat folders & filtered list", alt: "Chat folders bar and filtered conversation list in Messenger" },
    { src: "assets/after-privacy.webp", title: "Privacy mode — Initials & hidden previews", alt: "Privacy mode masking avatars with initials and hiding message previews" },
    { src: "assets/settings.webp", title: "Options page", alt: "Messenger Extension options page with privacy style preview and folder controls" }
  ];

  let currentShot = 0;
  let lastTrigger = null;

  const renderShot = (idx) => {
    currentShot = (idx + gallery.length) % gallery.length;
    const item = gallery[currentShot];
    if (lbImg) {
      lbImg.src = item.src;
      lbImg.alt = item.alt;
    }
    if (lbTitle) {
      lbTitle.textContent = `${item.title} (${currentShot + 1} / ${gallery.length})`;
    }
  };

  document.querySelectorAll(".shot-trigger").forEach((btn) => {
    btn.addEventListener("click", () => {
      lastTrigger = btn;
      renderShot(Number(btn.dataset.shotIndex || 0));
      lightbox?.showModal();
    });
  });

  lbPrev?.addEventListener("click", () => renderShot(currentShot - 1));
  lbNext?.addEventListener("click", () => renderShot(currentShot + 1));
  lbClose?.addEventListener("click", () => lightbox?.close());

  lightbox?.addEventListener("click", (e) => {
    if (e.target === lightbox) lightbox.close();
  });

  lightbox?.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      renderShot(currentShot - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      renderShot(currentShot + 1);
    }
  });

  lightbox?.addEventListener("close", () => {
    lastTrigger?.focus();
  });
})();
