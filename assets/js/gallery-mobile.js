/* Mobile swipe gallery for bigcon3.com (Site Studio, 2026-12-29).
   Progressive enhancement of the existing .gallery > .thumb-col > .thumbs / .viewer markup.
   Builds a scroll-snap carousel from each gallery's thumbnail buttons (data-full, data-video,
   data-before/data-after, data-alt) and turns the shared <dialog class="lightbox"> into a
   swipeable full-screen viewer on mobile. Desktop (>= 861px) is left as it is.
   The existing inline gallery script keeps owning thumbnail clicks, captions and the
   hauling project title; this file talks to it only by clicking those thumbnails. */
(function () {
  "use strict";
  var MOBILE = "(max-width:860px)";
  var mq = window.matchMedia(MOBILE);
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var lb = document.getElementById("lightbox");
  var galleries = Array.prototype.slice.call(document.querySelectorAll(".gallery")).filter(function (g) {
    return g.querySelector(".thumb-col .thumbs button") && g.querySelector(".viewer .stage") && g.querySelector(".view-larger");
  });
  if (!galleries.length) return;

  function behavior() { return reduce.matches ? "auto" : "smooth"; }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  /* Same media markup the existing script builds (image, video, before/after pair). */
  var pairN = 0;
  function mediaHTML(b, large, eager) {
    if (b.dataset.before) {
      return '<div class="slide-wrap"><div class="ba" style="aspect-ratio:' + esc(b.dataset.ratio) + '"><img src="' + esc(b.dataset.before) + '" alt="Before"' + (eager ? "" : ' loading="lazy"') + '><img class="after" src="' + esc(b.dataset.after) + '" alt="After"' + (eager ? "" : ' loading="lazy"') + '><span class="divider" aria-hidden="true"></span><span class="tag b" aria-hidden="true">Before</span><span class="tag a" aria-hidden="true">After</span></div>'
        + '<div class="ba-control"><label for="gmsl' + (++pairN) + '">Slide</label><input id="gmsl' + pairN + '" type="range" min="0" max="100" value="50"></div></div>';
    }
    if (b.dataset.video) {
      return '<video src="' + esc(b.dataset.video) + '" poster="' + esc(b.dataset.poster) + '" controls playsinline preload="' + (large ? "metadata" : "none") + '"' + (large ? " muted" : "") + ' aria-label="' + esc(b.dataset.alt) + '"></video>';
    }
    return '<img src="' + esc(b.dataset.full) + '" alt="' + esc(b.dataset.alt) + '" loading="' + (eager ? "eager" : "lazy") + '" decoding="async">';
  }
  function wirePairs(root) {
    Array.prototype.forEach.call(root.querySelectorAll(".ba"), function (ba) {
      var range = ba.parentElement.querySelector("input[type=range]"); if (!range) return;
      var set = function () { ba.style.setProperty("--cut", range.value + "%"); range.setAttribute("aria-valuetext", (100 - range.value) + "% after shown"); };
      var drag = function (e) { var r = ba.getBoundingClientRect(); range.value = Math.round(Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100))); set(); };
      var down = false;
      ba.addEventListener("pointerdown", function (e) { down = true; ba.setPointerCapture(e.pointerId); drag(e); });
      ba.addEventListener("pointermove", function (e) { if (down) drag(e); });
      ba.addEventListener("pointerup", function () { down = false; });
      ba.addEventListener("pointercancel", function () { down = false; });
      range.addEventListener("input", set); set();
    });
  }
  function arrow(cls, label, glyph) {
    var b = document.createElement("button");
    b.type = "button"; b.className = cls; b.setAttribute("aria-label", label);
    var s = document.createElement("span"); s.setAttribute("aria-hidden", "true"); s.textContent = glyph;
    b.appendChild(s);
    return b;
  }
  function pauseVideos(root) {
    Array.prototype.forEach.call(root.querySelectorAll("video"), function (v) { if (!v.paused) v.pause(); });
  }


  /* Some slides swallow horizontal touch drags (video controls), so the scroll-snap track
     never moves. Detect a horizontal swipe that starts on a <video> and step one slide. */
  function swipeFallback(track, step, current) {
    var x0 = 0, y0 = 0, on = false, idx0 = 0;
    track.addEventListener("touchstart", function (e) {
      on = e.touches.length === 1;
      if (!on) return;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; idx0 = current();
    }, { passive: true });
    track.addEventListener("touchend", function (e) {
      if (!on) return;
      on = false;
      var t = e.changedTouches[0]; if (!t) return;
      var dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      var dir = dx < 0 ? 1 : -1;
      /* The video may let the track drift part-way and then snap back, so decide after it settles. */
      setTimeout(function () {
        if (!track.clientWidth) return;
        var now = Math.round(track.scrollLeft / track.clientWidth);
        if (now === idx0 && current() === idx0) step(dir);
      }, 450);
    }, { passive: true });
    track.addEventListener("touchcancel", function () { on = false; }, { passive: true });
  }

  /* ---------- per-gallery carousel ---------- */
  var states = [];
  galleries.forEach(function (g, gi) {
    var viewer = g.querySelector(".viewer");
    var stage = viewer.querySelector(".stage");
    var thumbs = Array.prototype.slice.call(g.querySelectorAll(".thumbs button"));
    var n = thumbs.length;
    var st = { g: g, thumbs: thumbs, n: n, index: 0, track: null, built: false };
    states.push(st);

    function build() {
      if (st.built) return;
      st.built = true;
      g.classList.add("gm");

      var track = document.createElement("div");
      track.className = "gm-track";
      track.setAttribute("role", "region");
      track.setAttribute("aria-roledescription", "carousel");
      track.setAttribute("aria-label", "Photos, swipe left or right");
      track.tabIndex = 0;
      thumbs.forEach(function (b, i) {
        var s = document.createElement("div");
        s.className = "gm-slide";
        s.setAttribute("role", "group");
        s.setAttribute("aria-roledescription", "slide");
        s.setAttribute("aria-label", (i + 1) + " / " + n);
        s.innerHTML = mediaHTML(b, false, i === 0);
        track.appendChild(s);
      });
      wirePairs(track);
      stage.parentNode.insertBefore(track, stage.nextSibling);
      st.track = track;

      var nav = document.createElement("div");
      nav.className = "gm-nav";
      var prev = arrow("gm-arrow gm-prev", "Previous photo", "\u2039");
      var next = arrow("gm-arrow gm-next", "Next photo", "\u203A");
      var count = document.createElement("span");
      count.className = "gm-count";
      count.setAttribute("aria-live", "polite");
      count.setAttribute("aria-atomic", "true");
      nav.appendChild(prev); nav.appendChild(count); nav.appendChild(next);
      track.parentNode.insertBefore(nav, track.nextSibling);
      st.count = count; st.prev = prev; st.next = next;

      var dots = document.createElement("div");
      dots.className = "gm-dots";
      if (n > 1 && n <= 12) {
        thumbs.forEach(function (b, i) {
          var d = document.createElement("button");
          d.type = "button"; d.className = "gm-dot";
          d.setAttribute("aria-label", "Photo " + (i + 1) + " of " + n);
          d.addEventListener("click", function () { go(i, true); });
          dots.appendChild(d);
        });
      }
      nav.parentNode.insertBefore(dots, nav.nextSibling);
      st.dots = dots;
      if (n < 2) { nav.hidden = true; dots.hidden = true; }

      prev.addEventListener("click", function () { go(st.index - 1, true); });
      next.addEventListener("click", function () { go(st.index + 1, true); });

      track.addEventListener("keydown", function (e) {
        if (e.target !== track) return;
        if (e.key === "ArrowRight") { e.preventDefault(); go(st.index + 1, true); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); go(st.index - 1, true); }
        else if (e.key === "Home") { e.preventDefault(); go(0, true); }
        else if (e.key === "End") { e.preventDefault(); go(n - 1, true); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLightbox(st, st.index, track); }
      });

      /* Tap a photo (not a video or the before/after slider) to open it larger. */
      track.addEventListener("click", function (e) {
        if (!mq.matches) return;
        if (st.swiped) { st.swiped = false; return; }
        var t = e.target;
        if (t.closest("video, .slide-wrap, button, input, label")) return;
        var slide = t.closest(".gm-slide"); if (!slide) return;
        var i = Array.prototype.indexOf.call(track.children, slide);
        openLightbox(st, i < 0 ? st.index : i, track);
      });
      var sx = 0, sy = 0;
      track.addEventListener("pointerdown", function (e) { sx = e.clientX; sy = e.clientY; st.swiped = false; }, { passive: true });
      track.addEventListener("pointerup", function (e) { if (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10) st.swiped = true; }, { passive: true });

      swipeFallback(track, function (d) { go(st.index + d, true); }, function () { return st.index; });

      var raf = 0;
      track.addEventListener("scroll", function () {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          if (!mq.matches || !track.clientWidth) return;
          var i = Math.round(track.scrollLeft / track.clientWidth);
          i = Math.max(0, Math.min(n - 1, i));
          if (i !== st.index) setIndex(i, true);
        });
      }, { passive: true });

      /* Thumbnail taps (and anything else that changes the pressed thumbnail) move the carousel. */
      g.querySelector(".thumbs").addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b || !mq.matches) return;
        var i = thumbs.indexOf(b);
        if (i >= 0 && i !== st.index) { st.index = i; scrollTrack(track, i, false); paint(); }
        else if (i >= 0) paint();
      });

      /* Start on whichever thumbnail the existing script marks as pressed. */
      var start = thumbs.findIndex(function (b) { return b.getAttribute("aria-pressed") === "true"; });
      st.index = start > 0 ? start : 0;
      if (st.index) scrollTrack(track, st.index, false);
      paint();
    }
    st.build = build;

    function scrollTrack(track, i, smooth) {
      var left = i * track.clientWidth;
      if (track.scrollTo) track.scrollTo({ left: left, behavior: smooth ? behavior() : "auto" });
      else track.scrollLeft = left;
    }
    st.scrollTrack = scrollTrack;

    function go(i, smooth) {
      i = Math.max(0, Math.min(n - 1, i));
      scrollTrack(st.track, i, smooth);
      if (i !== st.index) setIndex(i, true);
    }
    st.go = go;

    /* Update counter, dots, arrows, caption/title (through the existing thumbnail handler) and the thumb strip. */
    function setIndex(i, fromUser) {
      var old = st.index;
      st.index = i;
      if (fromUser && thumbs[i].getAttribute("aria-pressed") !== "true") thumbs[i].click();
      if (st.track && st.track.children[old]) pauseVideos(st.track.children[old]);
      paint();
    }
    function paint() {
      var i = st.index;
      if (st.count) st.count.textContent = (i + 1) + " / " + n;
      if (st.prev) st.prev.setAttribute("aria-disabled", i === 0 ? "true" : "false");
      if (st.next) st.next.setAttribute("aria-disabled", i === n - 1 ? "true" : "false");
      if (st.dots) Array.prototype.forEach.call(st.dots.children, function (d, k) { d.setAttribute("aria-current", k === i ? "true" : "false"); });
      if (mq.matches) {
        var strip = g.querySelector(".thumbs"), b = thumbs[i];
        if (strip && b && strip.scrollWidth > strip.clientWidth) {
          var left = b.offsetLeft - strip.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2;
          if (strip.scrollTo) strip.scrollTo({ left: left, behavior: behavior() }); else strip.scrollLeft = left;
        }
      }
    }
    st.paint = paint;
    st.setIndex = setIndex;

    /* "View larger" keeps its existing handler (opens the dialog); we then switch it to the swipe view on mobile. */
    g.querySelector(".view-larger").addEventListener("click", function () {
      if (!mq.matches || !st.built) return;
      openLightbox(st, st.index, g.querySelector(".view-larger"), true);
    });
  });

  /* ---------- mobile lightbox ---------- */
  var lbStage = lb ? lb.querySelector(".lb-stage") : null;
  var lbCap = lb ? lb.querySelector(".lb-bar p") : null;
  var lbClose = lb ? lb.querySelector(".lb-close") : null;
  var L = { active: false, st: null, index: 0, track: null, trigger: null, pushed: false, count: null };

  if (lb) {
    var lp = arrow("gm-arrow gm-lb-nav gm-lb-prev", "Previous photo", "\u2039");
    var ln = arrow("gm-arrow gm-lb-nav gm-lb-next", "Next photo", "\u203A");
    var lc = document.createElement("span");
    lc.className = "gm-count"; lc.setAttribute("aria-live", "polite"); lc.setAttribute("aria-atomic", "true");
    lb.appendChild(lp); lb.appendChild(ln);
    lb.querySelector(".lb-bar").insertBefore(lc, lbClose);
    L.prev = lp; L.next = ln; L.count = lc;
    lp.addEventListener("click", function () { lbGo(L.index - 1); });
    ln.addEventListener("click", function () { lbGo(L.index + 1); });
  }

  function lbScroll(i, smooth) {
    var t = L.track; if (!t) return;
    var left = i * t.clientWidth;
    if (t.scrollTo) t.scrollTo({ left: left, behavior: smooth ? behavior() : "auto" }); else t.scrollLeft = left;
  }
  function lbGo(i) {
    if (!L.active) return;
    i = Math.max(0, Math.min(L.st.n - 1, i));
    lbScroll(i, true);
    if (i !== L.index) lbSet(i);
  }
  function lbSet(i) {
    var old = L.index;
    L.index = i;
    if (L.track && L.track.children[old]) pauseVideos(L.track.children[old]);
    lbPaint();
  }
  function lbPaint() {
    var st = L.st, i = L.index;
    L.count.textContent = (i + 1) + " / " + st.n;
    /* aria-disabled rather than disabled, so focus is not dropped to <body> at either end. */
    L.prev.setAttribute("aria-disabled", i === 0 ? "true" : "false");
    L.next.setAttribute("aria-disabled", i === st.n - 1 ? "true" : "false");
    lbCap.textContent = st.thumbs[i].dataset.alt || "";
    /* Keep the inline carousel, caption and thumbnails on the same photo. */
    if (i !== st.index) { st.setIndex(i, true); st.scrollTrack(st.track, i, false); }
  }

  function openLightbox(st, i, trigger, alreadyOpen) {
    if (!lb || !mq.matches) return;
    if (!lb.open) lb.showModal();
    if (!lb.open) return;
    L.active = true; L.st = st; L.index = i; L.trigger = trigger || null;
    lb.classList.add("gm-lb");
    lbStage.innerHTML = "";
    var track = document.createElement("div");
    track.className = "gm-lb-track";
    track.setAttribute("role", "region");
    track.setAttribute("aria-roledescription", "carousel");
    track.setAttribute("aria-label", "Larger view, swipe left or right");
    track.tabIndex = 0;
    st.thumbs.forEach(function (b, k) {
      var s = document.createElement("div");
      s.className = "gm-lb-slide";
      s.setAttribute("role", "group");
      s.setAttribute("aria-roledescription", "slide");
      s.setAttribute("aria-label", (k + 1) + " / " + st.n);
      /* Only the current photo and its neighbours load right away. */
      s.innerHTML = mediaHTML(b, true, Math.abs(k - i) <= 1);
      track.appendChild(s);
    });
    wirePairs(track);
    lbStage.appendChild(track);
    L.track = track;
    var many = st.n > 1;
    L.prev.hidden = !many; L.next.hidden = !many;
    lbScroll(i, false);
    lbPaint();
    try { track.focus({ preventScroll: true }); } catch (e) { track.focus(); }

    swipeFallback(track, function (d) { lbGo(L.index + d); }, function () { return L.index; });

    var raf = 0;
    track.addEventListener("scroll", function () {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        if (!L.active || !track.clientWidth) return;
        var k = Math.round(track.scrollLeft / track.clientWidth);
        k = Math.max(0, Math.min(st.n - 1, k));
        if (k !== L.index) lbSet(k);
      });
    }, { passive: true });

    /* Back gesture / Back button closes the lightbox instead of leaving the page. */
    try { history.pushState({ gmLightbox: true }, ""); L.pushed = true; } catch (e) { L.pushed = false; }
  }

  if (lb) {
    lb.addEventListener("keydown", function (e) {
      if (!L.active) return;
      if (e.key === "Tab") {
        /* Keep Tab / Shift+Tab inside the dialog (video controls can otherwise let focus slip out). */
        var f = Array.prototype.filter.call(lb.querySelectorAll('button, [href], input, select, textarea, video, [tabindex]:not([tabindex="-1"])'), function (el) {
          return !el.disabled && !el.hidden && el.offsetParent !== null && !(el.closest("[hidden]"));
        });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1], a = document.activeElement;
        if (e.shiftKey && (a === first || !lb.contains(a))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (a === last || !lb.contains(a))) { e.preventDefault(); first.focus(); }
        return;
      }
      if (e.target && e.target.closest && e.target.closest("input, video")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); lbGo(L.index + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); lbGo(L.index - 1); }
    });
    lb.addEventListener("close", function () {
      if (!L.active) { return; }
      L.active = false;
      lb.classList.remove("gm-lb");
      L.prev.hidden = true; L.next.hidden = true;
      L.track = null;
      var trig = L.trigger; L.trigger = null;
      /* After the dialog's own focus restore (a tap leaves focus on <body>), put focus back on what opened it. */
      var refocus = function () {
        if (lb.open) return;
        var t = (trig && document.contains(trig)) ? trig : null;
        if (!t) return;
        if (document.activeElement === t) return;
        try { t.focus({ preventScroll: true }); } catch (e) { t.focus(); }
      };
      refocus();
      setTimeout(refocus, 0);
      setTimeout(refocus, 60);
      if (L.pushed) { L.pushed = false; if (history.state && history.state.gmLightbox) history.back(); }
    });
    window.addEventListener("popstate", function (e) {
      if (L.active && lb.open) { L.pushed = false; lb.close(); return; }
      /* Some browsers turn a swipe past the last slide into Forward. If that lands on a
         leftover lightbox entry while the lightbox is closed, step back off it. */
      if (e.state && e.state.gmLightbox) { try { history.back(); } catch (err) {} }
    });
    /* If the viewport grows past mobile while open, fall back to the plain view. */
    var onChange = function () { if (L.active && !mq.matches && lb.open) lb.close(); };
    if (mq.addEventListener) mq.addEventListener("change", onChange); else mq.addListener(onChange);
  }
  if (lb) { L.prev.hidden = true; L.next.hidden = true; }

  /* Build on mobile only; if a desktop window is narrowed, build then. */
  function init() { if (mq.matches) states.forEach(function (s) { s.build(); }); }
  init();
  var rebuild = function () {
    init();
    states.forEach(function (s) {
      if (s.built && mq.matches && s.track && s.track.clientWidth) s.scrollTrack(s.track, s.index, false);
    });
  };
  if (mq.addEventListener) mq.addEventListener("change", rebuild); else mq.addListener(rebuild);
  window.addEventListener("resize", function () {
    states.forEach(function (s) { if (s.built && mq.matches && s.track && s.track.clientWidth) s.scrollTrack(s.track, s.index, false); });
    if (L.active && L.track) lbScroll(L.index, false);
  });
  window.addEventListener("orientationchange", function () {
    setTimeout(function () {
      states.forEach(function (s) { if (s.built && mq.matches && s.track && s.track.clientWidth) s.scrollTrack(s.track, s.index, false); });
      if (L.active && L.track) lbScroll(L.index, false);
    }, 250);
  });
})();
