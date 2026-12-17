(function () {
  const { AsciiRenderer, drawCamera, drawIris, clamp } = window.ASCII;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x); };
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /* ---------- nav ---------- */
  const nav = $("#nav"), toggle = $("#navToggle"), links = $("#navLinks");
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", open);
    links.classList.toggle("open", open);
    document.body.style.overflow = open ? "hidden" : "";
  });
  links.addEventListener("click", (e) => {
    if (e.target.closest("a") && links.classList.contains("open")) toggle.click();
  });
  const sections = $$("main section[id]");
  const navMap = new Map($$(".nav-links a[href^='#']").map((a) => [a.getAttribute("href").slice(1), a]));

  /* ---------- hero ---------- */
  const hero = $("#top");
  const heroCanvas = $("#ascii");
  const tagline = $("#tagline");
  const hud = $(".hud");
  const hudF = $("#hudF"), hudFocus = $("#hudFocus"), hudMode = $("#hudMode"), hudBits = $("#hudBits");
  const flanks = [$("#flankL"), $("#flankR")];
  const cue = $("#scrollCue");
  const STOPS = ["16", "11", "8", "5.6", "4", "2.8", "2", "1.4"];

  const cam = new AsciiRenderer(heroCanvas, drawCamera, { host: hero });
  cam.state.intro = reduce ? 1 : 0;
  const footer = new AsciiRenderer($("#asciiFooter"), drawIris);
  footer.state.data = 0.12;

  let progress = 0;
  function heroProgress() {
    const r = hero.getBoundingClientRect();
    return clamp(-r.top / (r.height - innerHeight));
  }

  function updateHero(p, t) {
    const s = cam.state;
    s.ap = clamp(smooth(0.05, 0.42, p) + (p < 0.05 ? 0.06 * Math.sin(t * 0.9) + 0.06 : 0));
    const z = smooth(0.12, 0.6, p);
    s.zoom = 1 + z * z * z * 16;
    s.pan = smooth(0.08, 0.45, p);
    s.focus = p * 4;
    s.rot = reduce ? 0 : Math.sin(t * 0.5) * 0.015 * (1 - s.pan);
    s.data = smooth(0.36, 0.62, p);

    heroCanvas.style.opacity = 1 - smooth(0.6, 0.78, p) * 0.7;
    const show = p > 0.6;
    if (show !== tagline.classList.contains("show")) setTagline(show);

    // HUD
    hudF.textContent = "ƒ/" + STOPS[Math.round(s.ap * (STOPS.length - 1))];
    hudFocus.textContent = p < 0.02 ? "FOCUS ∞" : "FOCUS " + (8 / (1 + p * 40)).toFixed(2) + " m";
    hudMode.textContent = "MODE · " + (p < 0.36 ? "OPTICAL" : p < 0.6 ? "SAMPLING" : "DATA");
    const bytes = s.data * 23.9;
    hudBits.textContent = bytes < 0.01 ? "0 B" : bytes.toFixed(1) + " MB";
    hud.style.opacity = 1 - smooth(0.62, 0.72, p);
    const fo = 1 - smooth(0.04, 0.14, p);
    flanks.forEach((f) => (f.style.opacity = fo));
    cue.style.opacity = 1 - smooth(0.01, 0.06, p);
  }

  /* ---------- tagline scramble ---------- */
  const GLYPHS = "01#%@<>/\\[]{}=+*";
  let scrambleId = 0;
  function setTagline(show) {
    tagline.classList.toggle("show", show);
    const id = ++scrambleId;
    const lines = $$("[data-scramble]", tagline);
    if (!show) { tagline.classList.remove("done"); return; }
    if (reduce) { tagline.classList.add("done"); return; }
    const start = performance.now();
    (function step(now) {
      if (id !== scrambleId) return;
      let done = true;
      lines.forEach((el, li) => {
        const text = el.dataset.scramble;
        const el0 = (now - start - li * 260) / 900; // 0..1 reveal
        const n = Math.floor(clamp(el0) * text.length);
        if (n < text.length) done = false;
        let out = text.slice(0, n);
        let tail = "";
        for (let i = n; i < text.length; i++) tail += text[i] === " " ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        el.innerHTML = out + (tail ? `<span class="scr">${tail}</span>` : "");
      });
      if (done) tagline.classList.add("done");
      else requestAnimationFrame(step);
    })(start);
  }

  /* ---------- main loop ---------- */
  const t0 = performance.now();
  function loop(now) {
    const t = reduce ? 0 : (now - t0) / 1000;
    if (cam.state.intro < 1) cam.state.intro = Math.min(1, t / 1.6);
    progress = heroProgress();
    updateHero(progress, t);
    cam.frame(t);
    footer.frame(t);

    nav.classList.toggle("scrolled", scrollY > innerHeight * 0.5);
    requestAnimationFrame(loop);
  }
  const start = () => { cam.resize(); footer.resize(); requestAnimationFrame(loop); };
  document.fonts && document.fonts.ready ? document.fonts.ready.then(start) : start();

  /* ---------- active nav link ---------- */
  const secObs = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const a = navMap.get(e.target.id === "outcomes" ? "funding" : e.target.id);
      if (a && e.isIntersecting) { navMap.forEach((l) => l.classList.remove("active")); a.classList.add("active"); }
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  sections.forEach((s) => secObs.observe(s));

  /* ---------- reveal on scroll ---------- */
  const revObs = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      revObs.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  $$(".reveal").forEach((el) => revObs.observe(el));

  /* ---------- elective tabs ---------- */
  const tabs = $$(".tabs [role=tab]");
  function selectTab(tab) {
    tabs.forEach((b) => {
      const on = b === tab;
      b.setAttribute("aria-selected", on);
      b.tabIndex = on ? 0 : -1;
      $("#" + b.getAttribute("aria-controls")).hidden = !on;
    });
  }
  tabs.forEach((b, i) => {
    b.tabIndex = i ? -1 : 0;
    b.addEventListener("click", () => selectTab(b));
    b.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      const n = tabs[(i + d + tabs.length) % tabs.length];
      selectTab(n); n.focus();
    });
  });

  /* ---------- application cycle toggle ---------- */
  $$(".seg button").forEach((b) => b.addEventListener("click", () => {
    $$(".seg button").forEach((x) => x.setAttribute("aria-selected", x === b));
    $$(".steps").forEach((ol) => (ol.hidden = ol.dataset.term !== b.dataset.term));
  }));

  /* ---------- lazy YouTube ---------- */
  $$(".video").forEach((v) => v.addEventListener("click", () => {
    if (v.querySelector("iframe")) return;
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${v.dataset.yt}?autoplay=1&rel=0`;
    f.allow = "autoplay; encrypted-media; picture-in-picture";
    f.allowFullscreen = true;
    f.title = v.getAttribute("aria-label");
    v.appendChild(f);
  }));
})();
