/* ============================================================
   RPB — APPLICATION (React, no build step)
   Sections: helpers / monogram / canvases / navigation / pages /
   player / app shell. Content comes from content.js, sound from audio.js.
   ============================================================ */
(function () {
  'use strict';
  var h = htm.bind(React.createElement);
  var useState = React.useState, useEffect = React.useEffect, useRef = React.useRef, useMemo = React.useMemo;
  var C = RPB.config, A = RPB.audio;
  var IV = '#F1EFEA', RED = '#F04438';
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var PAGES = ['home', 'work', 'services', 'about', 'lab', 'contact'];

  /* ---------- helpers ---------- */
  function L(v, lang) { return v && typeof v === 'object' && !Array.isArray(v) && ('en' in v) ? v[lang] : v; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function useAudio() { var s = useState(A.getState()); useEffect(function () { return A.subscribe(s[1]); }, []); return s[0]; }
  function catLabel(t, c) { return t('f_' + c); }
  function kindLabel(t, p) { return p.kind === 'prototype' ? t('kind_prototype') : p.kind === 'development' ? t('kind_development') : null; }

  /* ---------- monogram: one stem, two bowls, one leg. R, P and B in a single form ---------- */
  function Monogram(props) {
    var s = props.size || 28, sw = props.stroke || 5;
    return h`<svg width=${s} height=${s} viewBox="0 0 64 64" fill="none" aria-hidden="true" className=${props.className || ''}>
      <path d="M14 60V4h20a14 14 0 0 1 0 28H14" stroke="currentColor" strokeWidth=${sw} />
      <path d="M14 32h22a14 14 0 0 1 0 28H14" stroke="currentColor" strokeWidth=${sw} />
      <path d="M30 32l22 28" stroke=${props.mono ? 'currentColor' : RED} strokeWidth=${sw} />
    </svg>`;
  }

  function Wordmark(props) {
    return h`<span className=${'wm ' + (props.className || '')} style=${{ fontSize: (props.size || 18) + 'px' }}>RPB</span>`;
  }

  /* ---------- canvas plumbing: sizes to its box, pauses off screen ---------- */
  function useCanvas(setup, deps) {
    var ref = useRef(null);
    useEffect(function () {
      var cv = ref.current; if (!cv) return;
      var ctx = cv.getContext('2d'), raf = 0, visible = true, w = 0, hh = 0, alive = true;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var scene = setup(ctx);
      function resize() {
        var r = cv.getBoundingClientRect(); w = r.width; hh = r.height;
        cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(hh * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (scene.resize) scene.resize(w, hh);
        scene.frame(performance.now(), w, hh);
      }
      function loop(t) { if (!alive) return; if (visible) scene.frame(t, w, hh); raf = requestAnimationFrame(loop); }
      var ro = window.ResizeObserver ? new ResizeObserver(resize) : null; if (ro) ro.observe(cv); else window.addEventListener('resize', resize);
      var io = window.IntersectionObserver ? new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }) : null; if (io) io.observe(cv);
      resize();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (alive) resize(); });
      if (!REDUCED) raf = requestAnimationFrame(loop);
      var unsub = REDUCED ? A.subscribe(function () { scene.frame(performance.now(), w, hh); }) : null;
      return function () { alive = false; cancelAnimationFrame(raf); if (ro) ro.disconnect(); else window.removeEventListener('resize', resize); if (io) io.disconnect(); if (unsub) unsub(); };
    }, deps || []);
    return ref;
  }

  /* The single red line. Flat until there is sound; then it is the waveform itself. */
  function SignalLine(props) {
    var ref = useCanvas(function (ctx) {
      var env = 0;
      return { frame: function (t, w, hh) {
        ctx.clearRect(0, 0, w, hh);
        var y0 = hh * (props.at || 0.5), data = A.getState().playing || props.always ? A.wave() : null;
        var lv = data ? A.level() : 0; env += (lv - env) * 0.2;
        ctx.beginPath(); ctx.lineWidth = props.weight || 1.5; ctx.strokeStyle = props.color || RED;
        if (data && env > 0.002) {
          var n = Math.min(data.length, 900), amp = Math.min(hh * 0.42, props.amp || 140);
          for (var i = 0; i < n; i++) { var x = i / (n - 1) * w, y = y0 + ((data[i] - 128) / 128) * amp * 2.2; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        } else { ctx.moveTo(0, y0); ctx.lineTo(w, y0); }
        ctx.stroke();
      } };
    }, []);
    return h`<canvas ref=${ref} className=${props.className} aria-hidden="true"></canvas>`;
  }

  /* The monogram field: horizontal lines that rise where they cross "RPB", driven by the live signal. */
  function Ridge(props) {
    var ref = useCanvas(function (ctx) {
      var mask = null, mw = 0, mh = 0, env = 0, COLS = 150, ROWS = 44;
      function build(w, hh) {
        mw = COLS; mh = ROWS;
        var off = document.createElement('canvas'); off.width = 600; off.height = Math.max(60, Math.round(600 * hh / Math.max(w, 1)));
        var o = off.getContext('2d'); o.fillStyle = '#fff'; o.textBaseline = 'alphabetic'; o.textAlign = 'center';
        var size = off.height * 0.92; o.font = '800 ' + size + 'px Archivo, Arial, sans-serif';
        var m = o.measureText('RPB'), sx = Math.min(1, (off.width * 0.9) / Math.max(1, m.width));
        o.save(); o.translate(off.width / 2, off.height * 0.84); o.scale(sx, 1); o.fillText('RPB', 0, 0); o.restore();
        var px = o.getImageData(0, 0, off.width, off.height).data; mask = new Float32Array(mw * mh);
        for (var r = 0; r < mh; r++) for (var c = 0; c < mw; c++) {
          var x0 = Math.floor(c / mw * off.width), x1 = Math.floor((c + 1) / mw * off.width), y = Math.min(off.height - 1, Math.floor((r + 0.5) / mh * off.height)), s = 0, k = 0;
          for (var x = x0; x < x1; x++) { s += px[(y * off.width + x) * 4 + 3]; k++; }
          mask[r * mw + c] = k ? s / k / 255 : 0;
        }
      }
      return {
        resize: build,
        frame: function (t, w, hh) {
          ctx.clearRect(0, 0, w, hh); if (!mask) return;
          var on = A.getState().playing, data = on ? A.wave() : null, lv = on ? A.level() : 0;
          env += (Math.min(1, lv * 5) - env) * 0.12;
          var gap = hh / (mh + 2), lift = gap * (0.55 + env * 3.4);
          ctx.lineWidth = 1; ctx.lineJoin = 'round';
          for (var r = 0; r < mh; r++) {
            var y0 = gap * (r + 1.5); ctx.beginPath();
            for (var c = 0; c < mw; c++) {
              var m = mask[r * mw + c], x = c / (mw - 1) * w, wv = 0;
              if (data) { wv = (data[(c * 5 + r * 37) % data.length] - 128) / 128; }
              var y = y0 - m * lift * (1 + wv * 1.6) + (data ? wv * gap * 0.35 * env : 0);
              if (c) ctx.lineTo(x, y); else ctx.moveTo(x, y);
            }
            ctx.strokeStyle = 'rgba(241,239,234,' + (0.3 + env * 0.55) + ')'; ctx.stroke();
          }
          if (env > 0.02) { ctx.strokeStyle = 'rgba(241,239,234,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); var yy = hh - gap * 0.7; ctx.moveTo(0, yy); ctx.lineTo(w * Math.min(1, A.position() / Math.max(0.01, A.duration())), yy); ctx.stroke(); }
        }
      };
    }, []);
    return h`<canvas ref=${ref} className="ridge" role="img" aria-label=${props.label}></canvas>`;
  }

  /* ---------- generative covers: one figure per project, no stock imagery ---------- */
  var FIG = {
    rings: function (w, hh) { var o = []; for (var i = 1; i <= 16; i++) o.push(h`<circle key=${i} cx=${w * 0.66} cy=${hh * 0.5} r=${i * hh * 0.075} stroke=${IV} strokeOpacity=${0.9 - i * 0.045} strokeWidth="1.5" fill="none" />`); o.push(h`<circle key="d" cx=${w * 0.66} cy=${hh * 0.5} r=${hh * 0.035} fill=${RED} />`); return o; },
    bars: function (w, hh) { var o = [], n = 30, bw = w / (n * 1.6); for (var i = 0; i < n; i++) { var v = 0.16 + 0.7 * Math.abs(Math.sin(i * 1.7) * 0.6 + Math.sin(i * 0.53) * 0.4); o.push(h`<rect key=${i} x=${w * 0.06 + i * (w * 0.88 / n)} y=${hh * 0.9 - v * hh * 0.78} width=${bw} height=${v * hh * 0.78} fill=${i === 19 ? RED : IV} />`); } return o; },
    horizon: function (w, hh) { var o = [h`<circle key="c" cx=${w * 0.5} cy=${hh * 0.56} r=${hh * 0.3} stroke=${IV} strokeWidth="1.5" fill="none" />`], y = hh * 0.56, g = 3; for (var i = 0; y < hh; i++) { o.push(h`<rect key=${i} x="0" y=${y} width=${w} height=${g * 0.55} fill="#111" />`); o.push(h`<line key=${'l' + i} x1=${w * 0.08} x2=${w * 0.92} y1=${y} y2=${y} stroke=${i === 0 ? RED : IV} strokeOpacity=${i === 0 ? 1 : 0.5} strokeWidth=${i === 0 ? 2 : 1} />`); g *= 1.34; y += g; } return o; },
    orbit: function (w, hh) { var o = [], cx = w / 2, cy = hh / 2; for (var i = 0; i < 6; i++) o.push(h`<ellipse key=${i} cx=${cx} cy=${cy} rx=${hh * 0.42} ry=${hh * (0.08 + i * 0.045)} stroke=${IV} strokeOpacity=".8" strokeWidth="1.5" fill="none" transform=${'rotate(' + (i * 30 - 20) + ' ' + cx + ' ' + cy + ')'} />`); o.push(h`<circle key="s" cx=${cx + hh * 0.3} cy=${cy - hh * 0.21} r=${hh * 0.022} fill=${RED} />`); return o; },
    hatch: function (w, hh) { var o = []; for (var i = -hh; i < w; i += 22) o.push(h`<line key=${i} x1=${i} y1=${hh} x2=${i + hh} y2="0" stroke=${IV} strokeOpacity=".55" strokeWidth="1.5" />`); o.push(h`<rect key="b" x=${w * 0.18} y=${hh * 0.2} width=${w * 0.64} height=${hh * 0.6} fill="#111" />`); o.push(h`<rect key="r" x=${w * 0.18} y=${hh * 0.2} width=${w * 0.64} height=${hh * 0.6} fill="none" stroke=${IV} strokeWidth="1.5" />`); o.push(h`<line key="x" x1=${w * 0.18} y1=${hh * 0.8} x2=${w * 0.82} y2=${hh * 0.2} stroke=${RED} strokeWidth="2" />`); return o; },
    wave: function (w, hh) { var o = []; for (var j = 0; j < 11; j++) { var pts = []; for (var x = 0; x <= 60; x++) { var px = x / 60 * w, a = hh * 0.05 * (1 + j * 0.25) * Math.exp(-Math.pow((x - 30) / 16, 2)); pts.push(px.toFixed(1) + ',' + (hh * (0.2 + j * 0.06) - a * Math.sin(x * 0.5 + j * 0.6)).toFixed(1)); } o.push(h`<polyline key=${j} points=${pts.join(' ')} stroke=${j === 5 ? RED : IV} strokeOpacity=${j === 5 ? 1 : 0.7} strokeWidth="1.5" fill="none" />`); } return o; },
    blocks: function (w, hh) { var o = [], cols = 16, rows = 6, cw = w * 0.86 / cols, rh = hh * 0.62 / rows; for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) { var on = (c * 7 + r * 3) % 5 === 0 || (c + r * 5) % 9 === 0; o.push(h`<rect key=${r + '-' + c} x=${w * 0.07 + c * cw + 3} y=${hh * 0.19 + r * rh + 3} width=${cw - 6} height=${rh - 6} fill=${on ? (r === 2 && c === 8 ? RED : IV) : 'none'} stroke=${IV} strokeOpacity=".35" strokeWidth="1" />`); } return o; },
    signal: function (w, hh) { var pts = []; for (var x = 0; x <= 240; x++) { var e = Math.exp(-Math.pow((x - 120) / 46, 2)); pts.push((x / 240 * w).toFixed(1) + ',' + (hh / 2 - e * hh * 0.3 * Math.sin(x * 0.42) * Math.cos(x * 0.05)).toFixed(1)); } return [h`<line key="l" x1="0" x2=${w} y1=${hh / 2} y2=${hh / 2} stroke=${IV} strokeOpacity=".3" />`, h`<polyline key="p" points=${pts.join(' ')} stroke=${RED} strokeWidth="2" fill="none" />`]; },
    fret: function (w, hh) { var o = [], x0 = w * 0.2, x1 = w * 0.8, y0 = hh * 0.14, y1 = hh * 0.86, i; for (i = 0; i < 6; i++) { var x = x0 + i * (x1 - x0) / 5; o.push(h`<line key=${'s' + i} x1=${x} x2=${x} y1=${y0} y2=${y1} stroke=${IV} strokeWidth=${1 + (5 - i) * 0.35} />`); } for (i = 0; i < 6; i++) { var y = y0 + i * (y1 - y0) / 5; o.push(h`<line key=${'f' + i} x1=${x0} x2=${x1} y1=${y} y2=${y} stroke=${IV} strokeOpacity=".5" />`); } [[2, 1], [3, 2], [4, 2], [5, 3]].forEach(function (d, k) { o.push(h`<circle key=${'d' + k} cx=${x0 + d[0] * (x1 - x0) / 5} cy=${y0 + (d[1] - 0.5) * (y1 - y0) / 5} r=${w * 0.035} fill=${k === 0 ? RED : IV} />`); }); return o; }
  };
  function Cover(props) {
    var p = props.p, r = (props.ratio || p.ratio).split('/'), w = 1200, hh = Math.round(1200 * r[1] / r[0]);
    if (p.photo) return h`<img className="cover cover-photo" src=${p.photo} alt=${p.title} loading="lazy" />`;
    if (p.cover) return h`<div className=${'cover cover-art' + (p.coverPlain ? ' plain' : '')}><img className="bg" src=${p.cover} alt="" /><img className="fg" src=${p.cover} alt=${p.title} loading="lazy" /></div>`;
    return h`<svg className="cover" viewBox=${'0 0 ' + w + ' ' + hh} preserveAspectRatio="xMidYMid slice" role="img" aria-label=${p.title}>
      <rect width=${w} height=${hh} fill="#111111" />${FIG[p.fig](w, hh)}
    </svg>`;
  }

  /* ---------- navigation ---------- */
  function Nav(props) {
    var t = props.t, au = useAudio();
    return h`<header className="nav">
      <a className="brand" href="#home" onClick=${props.go('home')} aria-label=${C.name}><${Wordmark} size=${20} /><span>Rafael Pacheco Braganza</span></a>
      <div className="nav-right">
        <button className="nav-btn" onClick=${props.toggleLang} aria-label=${props.lang === 'en' ? 'Cambiar a español' : 'Switch to English'}><b className=${props.lang === 'en' ? 'on' : ''}>EN</b><span aria-hidden="true">/</span><b className=${props.lang === 'es' ? 'on' : ''}>ES</b></button>
        <button className="nav-btn" onClick=${function () { A.toggle(); }} aria-pressed=${au.playing}>
          <span className=${'bars' + (au.playing ? ' live' : '')} aria-hidden="true"><i></i><i></i><i></i></span><span className="lbl">${au.playing ? t('sound_off') : t('sound_on')}</span>
        </button>
        <button className="nav-btn" onClick=${props.openMenu} aria-haspopup="dialog">${t('menu')}</button>
      </div>
    </header>`;
  }

  function Menu(props) {
    var t = props.t, first = useRef(null);
    useEffect(function () {
      if (first.current) first.current.focus();
      function key(e) { if (e.key === 'Escape') props.close(); }
      window.addEventListener('keydown', key); return function () { window.removeEventListener('keydown', key); };
    }, []);
    return h`<div className="menu" role="dialog" aria-modal="true" aria-label=${t('menu')}>
      <button className="nav-btn menu-close" onClick=${props.close}>${t('close')}</button>
      <nav><ul className="menu-list">
        ${PAGES.map(function (p, i) { return h`<li key=${p}><a ref=${i === 0 ? first : null} className="display" href=${'#' + p} aria-current=${props.route === p ? 'page' : null} onClick=${props.go(p)}><span className="mono">${pad(i + 1)}</span>${t('nav_' + p)}</a></li>`; })}
      </ul></nav>
      <div className="menu-side">
        <dl>
          <div><dt>${t('c_direct')}</dt><dd><a href=${'mailto:' + C.email}>${C.email}</a></dd></div>
          <div><dt>Instagram</dt><dd><a href=${C.instagram.url} target="_blank" rel="noopener">${C.instagram.handle}</a></dd></div>
          <div><dt>${t('press_title')}</dt><dd><a href="#about" onClick=${props.go('about')}>${t('press_request')}</a></dd></div>
        </dl>
        <p className="mono muted">${t('remote')}</p>
      </div>
    </div>`;
  }

  function Showreel(props) {
    var t = props.t, lang = props.lang, btn = useRef(null);
    useEffect(function () {
      if (btn.current) btn.current.focus();
      function key(e) { if (e.key === 'Escape') props.close(); }
      window.addEventListener('keydown', key); return function () { window.removeEventListener('keydown', key); };
    }, []);
    return h`<div className="modal" role="dialog" aria-modal="true" aria-label=${t('reel_title')}>
      <div className="modal-in">
        <div className="modal-top"><span className="mono">${t('reel_title')} <span className="red">/ ${t('reel_state')}</span></span><button ref=${btn} className="nav-btn" onClick=${props.close}>${t('close')}</button></div>
        <div className="reel-frame"><div><${Wordmark} size=${52} /><p className="body" style=${{ margin: '1.5rem auto 0', maxWidth: '38ch' }}>${t('reel_body')}</p></div></div>
        <ol className="reel-beats">${RPB.reel.map(function (b) { return h`<li key=${b.at}><span className="mono">${b.at}s</span>${b[lang]}</li>`; })}</ol>
      </div>
    </div>`;
  }

  /* ---------- shared blocks ---------- */
  function Card(props) {
    var p = props.p, t = props.t, lang = props.lang, k = kindLabel(t, p);
    return h`<a className=${'card ' + (props.className || '')} href=${'#work-' + p.slug} onClick=${props.go('work-' + p.slug)}>
      <figure style=${{ aspectRatio: props.ratio || p.ratio }}><${Cover} p=${p} ratio=${props.ratio} /></figure>
      <div className="card-cap"><span className="mono">${pad(props.n)}</span><h3>${p.title}</h3>${k ? h`<span className="tag red">${k}</span>` : h`<span className="mono">${L(p.when, lang)}</span>`}
        <p>${L(p.role, lang)}</p></div>
    </a>`;
  }
  function CtaBand(props) {
    var t = props.t;
    return h`<section className="band light"><div className="cta-band">
      <span className="mono">${t('nav_contact')}</span>
      <h2 className="display h-xl">${t('cta_band')}</h2>
      <a className="btn solid" href="#contact" onClick=${props.go('contact', props.service)}><span className="dot"></span>${t('cta_project')}</a>
    </div></section>`;
  }
  function SignalBlock(props) {
    var t = props.t, au = useAudio();
    return h`<div className="signal">
      <div>
        <span className="mono muted">${props.eyebrow}</span>
        <h2 className="display h-lg" style=${{ marginTop: '1rem' }}>${t('signal_title')}</h2>
        <p className="body">${t('signal_body')}</p>
        <button className="btn" aria-pressed=${au.playing} onClick=${function () { A.toggle(); }}><span className="dot"></span>${au.playing ? t('signal_off') : t('signal_on')}</button>
        <p className="note">${t('signal_note')} ${t('signal_static')}</p>
      </div>
      <${Ridge} label=${'RPB. ' + t('signal_title')} />
    </div>`;
  }

  /* ---------- HOME ---------- */
  function Home(props) {
    var t = props.t, lang = props.lang, go = props.go, feat = RPB.projects.filter(function (p) { return p.featured; });
    return h`<div className="page">
      <section className="hero">
        <div className="hero-meta mono"><span>${t('remote')}</span><span>${t('tagline')}</span></div>
        ${C.heroPhoto ? h`<img className="hero-photo" src=${C.heroPhoto} alt="" />` : null}
        <h1 className="display hero-name" aria-label=${C.name}><span className="ln"><i>Rafael</i></span><span className="ln"><i>Pacheco</i></span><span className="ln"><i>Braganza</i></span></h1>
        <div className="hero-foot">
          <p className="lede">${t('hero_roles')}</p>
          <div className="hero-cta">
            <a className="btn solid" href="#work" onClick=${go('work')}>${t('cta_work')}</a>
            <a className="btn" href="#contact" onClick=${go('contact')}>${t('cta_project')}</a>
            <button className="btn ghost" onClick=${props.openReel}>${t('cta_reel')}</button>
          </div>
        </div>
      </section>
      <section className="band deep"><${SignalBlock} t=${t} eyebrow=${t('tagline')} /></section>
      <section className="band light">
        <div className="dims-head"><h2 className="lede" style=${{ maxWidth: '18ch' }}>${t('dims_title')}</h2></div>
        ${RPB.dimensions.map(function (d, i) { return h`<article className="dim" key=${i}>
          <span className="mono">${pad(i + 1)}</span><h3 className="display">${L(d.word, lang)}</h3>
          <div><p className="body">${L(d.body, lang)}</p><ul>${L(d.list, lang).map(function (x) { return h`<li key=${x}>${x}</li>`; })}</ul></div>
        </article>`; })}
      </section>
      ${C.gallery && C.gallery.length ? h`<section className="band stage">
        <h2 className="display h-lg">${t('stage_title')}</h2>
        <div className="shots">${C.gallery.map(function (g, i) { return h`<img key=${g.src} src=${g.src} width=${g.w} height=${g.h} loading="lazy" alt=${t('stage_alt')} />`; })}</div>
      </section>` : null}
      <section className="band">
        <div className="teaser-head"><h2 className="display h-lg">${t('work_title')}</h2><a className="link" href="#work" onClick=${go('work')}>${t('work_all')}</a></div>
        <div className="teaser">${feat.map(function (p, i) { return h`<${Card} key=${p.slug} p=${p} n=${i + 1} t=${t} lang=${lang} go=${go} />`; })}</div>
      </section>
      <${CtaBand} t=${t} go=${go} />
    </div>`;
  }

  /* ---------- WORK ---------- */
  var SPANS = ['span-7', 'span-5 push-1', 'span-5', 'span-7 push-1', 'span-4', 'span-4 push-1', 'span-4', 'span-8', 'span-4 push-1'];
  function Work(props) {
    var t = props.t, lang = props.lang, go = props.go, st = props.state, set = props.setState, hov = useState(null);
    var list = RPB.projects.filter(function (p) { return st.filter === 'all' || p.cats.indexOf(st.filter) > -1; });
    function count(c) { return c === 'all' ? RPB.projects.length : RPB.projects.filter(function (p) { return p.cats.indexOf(c) > -1; }).length; }
    var filters = ['all'].concat(RPB.categories.filter(function (c) { return count(c) > 0; }));
    return h`<div className="page">
      <div className="page-head"><span className="mono">02 / ${t('nav_work')}</span><h1 className="display h-xl">${t('work_title')}</h1><p className="lede">${t('work_intro')}</p></div>
      <div className="toolbar">
        <div className="chips" role="group" aria-label=${t('category')}>${filters.map(function (f) { return h`<button key=${f} className="chip" aria-pressed=${st.filter === f} onClick=${function () { set({ filter: f, view: st.view }); }}>${t('f_' + f)}<sup>${count(f)}</sup></button>`; })}</div>
        <div className="chips" role="group" aria-label="View">${['grid', 'index'].map(function (v) { return h`<button key=${v} className="chip" aria-pressed=${st.view === v} onClick=${function () { set({ filter: st.filter, view: v }); }}>${t('view_' + v)}</button>`; })}</div>
      </div>
      ${st.view === 'grid' ? h`<div className="work-grid" key=${st.filter}>
        ${list.map(function (p, i) { return h`<${Card} key=${p.slug} className=${SPANS[i % SPANS.length]} p=${p} n=${RPB.projects.indexOf(p) + 1} t=${t} lang=${lang} go=${go} />`; })}
      </div>` : h`<div className="index">
        <table><thead><tr><th scope="col">No.</th><th scope="col">${t('th_project')}</th><th scope="col" className="hide-s">${t('th_role')}</th><th scope="col" className="hide-s">${t('th_cat')}</th><th scope="col">${t('th_when')}</th></tr></thead>
        <tbody>${list.map(function (p) { var k = kindLabel(t, p); return h`<tr key=${p.slug} onMouseEnter=${function () { hov[1](p); }} onMouseLeave=${function () { hov[1](null); }}>
          <td className="mono">${pad(RPB.projects.indexOf(p) + 1)}</td>
          <td className="t"><a href=${'#work-' + p.slug} onClick=${go('work-' + p.slug)}>${p.title}</a></td>
          <td className="hide-s">${L(p.role, lang)}</td>
          <td className="hide-s mono">${p.cats.map(function (c) { return catLabel(t, c); }).join(' / ')}</td>
          <td className="mono">${k || L(p.when, lang)}</td></tr>`; })}</tbody></table>
        ${hov[0] ? h`<div className="index-preview" key=${hov[0].slug}><${Cover} p=${hov[0]} ratio="4/5" /></div>` : null}
      </div>`}
      <${CtaBand} t=${t} go=${go} />
    </div>`;
  }

  /* ---------- PROJECT ---------- */
  function Project(props) {
    var t = props.t, lang = props.lang, go = props.go, p = props.p, all = RPB.projects, i = all.indexOf(p), nx = all[(i + 1) % all.length], k = kindLabel(t, p);
    var when = L(p.when, lang);
    return h`<div className="page">
      <div className="proj-head">
        <a className="link back" href="#work" onClick=${go('work')}>${t('back_work')}</a>
        <span className="mono muted" style=${{ display: 'block', marginBottom: '1rem' }}>${pad(i + 1)} / ${pad(all.length)}</span>
        <h1 className="display">${p.title}</h1>
        <dl className="proj-meta">
          <div><dt>${t('role')}</dt><dd>${L(p.role, lang)}</dd></div>
          <div><dt>${t('category')}</dt><dd>${p.cats.map(function (c) { return catLabel(t, c); }).join(', ')}</dd></div>
          ${when ? h`<div><dt>${t('period')}</dt><dd>${when}</dd></div>` : null}
          ${k ? h`<div><dt>${t('status')}</dt><dd className="red">${k}</dd></div>` : null}
        </dl>
      </div>
      <div className="proj-hero"><${Cover} p=${p} ratio="21/9" /></div>
      <div className="proj-body">
        <div>
          <p className="lede">${L(p.summary, lang)}</p>
          ${L(p.body, lang).map(function (x, j) { return h`<p className="body" key=${j}>${x}</p>`; })}
          ${p.video ? h`<div className="feature"><a className="btn solid" href=${p.video.url} target="_blank" rel="noopener"><span className="dot"></span>${L(p.video.label, lang)}</a><p className="mono muted">${L(p.video.note, lang)}</p></div>` : null}
          ${p.quote ? h`<blockquote className="quote"><p className="lede">${L(p.quote.text, lang)}</p><footer className="mono muted">${L(p.quote.by, lang)}</footer></blockquote>` : null}
          ${p.lab ? h`<p style=${{ marginTop: '2rem' }}><a className="btn" href="#lab" onClick=${go('lab')}><span className="dot"></span>${t('open_lab')}</a></p>` : null}
        </div>
        <aside>
          ${p.facts ? h`<div className="aside-block"><h2>${t('credits')}</h2><dl>${p.facts.map(function (f, j) { return h`<div key=${j}><dt>${L(f.k, lang)}</dt><dd>${L(f.v, lang)}</dd></div>`; })}</dl></div>` : null}
          ${p.tracks ? h`<div className="aside-block"><h2>${t('tracks')}</h2><ol className="tracks">${p.tracks.map(function (x) { return h`<li key=${x[0]}><span>${x[0]}</span><span className="mono muted">${x[1]}</span></li>`; })}</ol></div>` : null}
          ${p.stages ? h`<div className="aside-block"><h2>${t('stages')}</h2><ul>${p.stages.map(function (s) { return h`<li key=${s}>${s}</li>`; })}</ul></div>` : null}
          ${p.links ? h`<div className="aside-block"><h2>${t('links')}</h2><ul>${p.links.map(function (l) { return h`<li key=${l.url}><a className="link" href=${l.url} target="_blank" rel="noopener">${l.label}</a></li>`; })}</ul></div>` : null}
          <div className="aside-block"><a className="btn solid" href="#contact" onClick=${go('contact', p.service)}>${t('cta_project')}</a></div>
        </aside>
      </div>
      <a className="next" href=${'#work-' + nx.slug} onClick=${go('work-' + nx.slug)}><span className="mono muted">${t('next_project')}</span><span className="display" style=${{ display: 'block' }}>${nx.title}</span></a>
    </div>`;
  }

  /* ---------- SERVICES ---------- */
  function Services(props) {
    var t = props.t, lang = props.lang, go = props.go, open = useState('music'), list = RPB.services.filter(function (s) { return s.enabled; });
    return h`<div className="page">
      <div className="page-head"><span className="mono">03 / ${t('nav_services')}</span><h1 className="display h-xl">${t('services_title')}</h1><p className="lede">${t('services_intro')}</p></div>
      <section style=${{ padding: '0 var(--pad) clamp(4rem, 8vw, 7rem)' }}>
        ${list.map(function (s, i) { var on = open[0] === s.id; return h`<div className="svc" key=${s.id}>
          <button className="svc-btn" aria-expanded=${on} aria-controls=${'svc-' + s.id} onClick=${function () { open[1](on ? null : s.id); }}>
            <span className="mono muted">${pad(i + 1)}</span><h2 className="display">${L(s.title, lang)}</h2>
            <span className=${'tag' + (s.status === 'proven' ? ' red' : '')}>${t('st_' + s.status)}</span><span className="plus" aria-hidden="true"></span>
          </button>
          <div className=${'svc-panel' + (on ? ' open' : '')} id=${'svc-' + s.id} hidden=${!on && REDUCED}><div><div className="svc-in" inert=${on ? null : ''}>
            <p className="lede">${L(s.intro, lang)}</p>
            <ul className="items">${L(s.items, lang).map(function (x) { return h`<li key=${x}>${x}</li>`; })}</ul>
            <div className="col">
              <div><h3>${t('for_whom')}</h3><p className="body">${L(s.who, lang)}</p></div>
              <div><h3>${t('deliverables')}</h3><p className="body">${L(s.out, lang)}</p></div>
              <div><a className="btn solid" href="#contact" tabIndex=${on ? 0 : -1} onClick=${go('contact', s.id)}>${t('request_quote')}</a></div>
            </div>
          </div></div></div>
        </div>`; })}
      </section>
      ${C.studio && C.studio.length ? h`<section className="studio">${C.studio.map(function (g) { return h`<img key=${g.src} src=${g.src} width=${g.w} height=${g.h} loading="lazy" alt=${t('studio_alt')} />`; })}</section>` : null}
      <section className="band light">
        <h2 className="display h-lg">${t('process_title')}</h2>
        <ol className="steps">${RPB.process.map(function (s, i) { return h`<li key=${i}><span className="mono">${pad(i + 1)}</span><h3>${L(s.t, lang)}</h3><p className="body">${L(s.d, lang)}</p></li>`; })}</ol>
      </section>
    </div>`;
  }

  /* ---------- ABOUT ---------- */
  function About(props) {
    var t = props.t, lang = props.lang, go = props.go, a = RPB.about;
    return h`<div className="page">
      <section className="band light about-top">
        <div><span className="mono" style=${{ display: 'block', marginBottom: '2rem' }}>04 / ${t('nav_about')}</span>${C.portrait ? h`<img className="portrait" src=${C.portrait} alt=${C.name} width="1122" height="1402" />` : h`<${Wordmark} size=${160} className="mark" />`}</div>
        <h1 className="lede">${L(a.short, lang)}</h1>
      </section>
      <section className="band stack">
        <div className="two"><h2>${t('about_long')}</h2><div>${L(a.long, lang).map(function (x, i) { return h`<p className="body" key=${i}>${x}</p>`; })}</div></div>
        <div className="two"><h2>${t('philosophy')}</h2><p className="lede" style=${{ maxWidth: '24ch' }}>${L(a.philosophy, lang)}</p></div>
        <div className="two"><h2>${t('timeline')}</h2><ol className="tl">${a.timeline.map(function (x) { return h`<li key=${x.when}><span className="when">${x.when}</span><span className="body">${L(x.what, lang)}</span></li>`; })}</ol></div>
        <div className="two"><h2>${t('education')}</h2><ul className="plain">${a.education.map(function (x, i) { return h`<li key=${i}><span>${L(x.what, lang)}</span><small>${x.where}</small></li>`; })}</ul></div>
        <div className="two"><h2>${t('recognition')}</h2><p className="body">${L(a.recognition, lang)}</p></div>
        <div className="two"><h2>${t('stages_title')}</h2><ul className="cols2">${a.stages.map(function (x) { return h`<li key=${x}>${x}</li>`; })}</ul></div>
        <div className="two"><h2>${t('media_title')}</h2><ul className="cols2">${a.media.map(function (x) { return h`<li key=${x}>${x}</li>`; })}</ul></div>
      </section>
      <section className="band deep" id="press">
        <div className="two"><h2>${t('press_title')}</h2><div>
          <p className="lede" style=${{ maxWidth: '26ch', marginBottom: '2rem' }}>${t('press_intro')}</p>
          <ul className="plain">${a.press.map(function (x, i) { var cv = i === 1 && C.cv && C.cv.available; return h`<li key=${i}><span>${L(x, lang)}</span><small className="mono">${cv ? t('available_now') : t('on_request')}</small></li>`; })}</ul>
          <p style=${{ marginTop: '2rem', display: 'flex', gap: '.75rem', flexWrap: 'wrap' }}>
            ${C.cv && C.cv.available ? h`<a className="btn solid" href=${C.cv[lang] || C.cv.en} target="_blank" rel="noopener"><span className="dot"></span>${t('cv_download')}</a>` : null}
            ${C.cv && C.cv.available ? h`<a className="btn" href=${lang === 'es' ? C.cv.en : C.cv.es} target="_blank" rel="noopener">${lang === 'es' ? t('cv_en') : t('cv_es')}</a>` : h`<a className="btn" href="#contact" onClick=${go('contact', 'cv')}>${t('cv_request')}</a>`}
            <a className="btn ghost" href="#contact" onClick=${go('contact', 'press')}>${t('press_request')}</a>
          </p>
        </div></div>
      </section>
    </div>`;
  }

  /* ---------- LAB: Voicing Lab ---------- */
  var NOTE = ['C', 'D\u266d', 'D', 'E\u266d', 'E', 'F', 'F\u266f', 'G', 'A\u266d', 'A', 'B\u266d', 'B'];
  var QUAL = [
    { id: 'maj7', sym: 'maj7', iv: [0, 4, 7, 11], lb: ['R', '3', '5', '7'] },
    { id: '7', sym: '7', iv: [0, 4, 7, 10], lb: ['R', '3', '5', '\u266d7'] },
    { id: 'm7', sym: 'm7', iv: [0, 3, 7, 10], lb: ['R', '\u266d3', '5', '\u266d7'] },
    { id: 'm7b5', sym: 'm7\u266d5', iv: [0, 3, 6, 10], lb: ['R', '\u266d3', '\u266d5', '\u266d7'] },
    { id: 'dim7', sym: '\u00b07', iv: [0, 3, 6, 9], lb: ['R', '\u266d3', '\u266d5', '\u00b07'] }
  ];
  var SETS = { top: [50, 55, 59, 64], mid: [45, 50, 55, 59] };
  function findVoicing(root, q, bass, set) {
    var open = SETS[set], want = q.iv.map(function (x) { return (root + x) % 12; }), best = null;
    for (var a = 0; a <= 15; a++) { if ((open[0] + a) % 12 !== want[bass]) continue;
      for (var b = 0; b <= 15; b++) for (var c = 0; c <= 15; c++) for (var d = 0; d <= 15; d++) {
        var fr = [a, b, c, d], held = fr.filter(function (f) { return f > 0; });
        var mn = held.length ? Math.min.apply(null, held) : 1, mx = held.length ? Math.max.apply(null, held) : 1; if (mx - mn > 3) continue;
        var midi = fr.map(function (f, i) { return open[i] + f; }); if (midi[1] <= midi[0] || midi[2] <= midi[1] || midi[3] <= midi[2]) continue;
        var pcs = midi.map(function (m) { return m % 12; }), ok = want.every(function (w) { return pcs.indexOf(w) > -1; }) && pcs.every(function (p) { return want.indexOf(p) > -1; });
        if (!ok) continue;
        var score = mx * 10 + (mx - mn); if (!best || score < best.score) best = { frets: fr, score: score, min: mn, midi: midi, deg: pcs.map(function (p) { return want.indexOf(p); }) };
      } }
    return best;
  }
  function Fretboard(props) {
    var v = props.v, q = props.q, W = 520, H = 340, x0 = 80, x1 = 470, y0 = 50, y1 = 290, start = v ? Math.max(1, v.min) : 1, frets = 5;
    var sx = function (i) { return x0 + (i + 0.5) * (x1 - x0) / frets; }, sy = function (s) { return y1 - s * (y1 - y0) / 3; };
    return h`<svg className="fret" viewBox=${'0 0 ' + W + ' ' + H} role="img" aria-label=${props.label}>
      ${[0, 1, 2, 3, 4, 5].map(function (i) { var x = x0 + i * (x1 - x0) / frets; return h`<line key=${'f' + i} x1=${x} x2=${x} y1=${y0} y2=${y1} stroke=${IV} strokeOpacity=${i === 0 && start === 1 ? 1 : 0.35} strokeWidth=${i === 0 && start === 1 ? 5 : 1.5} />`; })}
      ${[0, 1, 2, 3].map(function (s) { return h`<line key=${'s' + s} x1=${x0} x2=${x1} y1=${sy(s)} y2=${sy(s)} stroke=${IV} strokeWidth=${2.6 - s * 0.5} />`; })}
      ${[0, 1, 2, 3, 4].map(function (i) { return h`<text key=${'n' + i} x=${sx(i)} y=${H - 12} fill="#858589" fontFamily="IBM Plex Mono, monospace" fontSize="13" textAnchor="middle">${start + i}</text>`; })}
      ${props.names.map(function (n, s) { return h`<text key=${'o' + s} x=${x0 - 66} y=${sy(s) + 5} fill="#858589" fontFamily="IBM Plex Mono, monospace" fontSize="13">${n}</text>`; })}
      ${v ? v.frets.map(function (f, s) { var root = v.deg[s] === 0; return h`<g key=${'d' + s + '-' + f}>
        <circle cx=${f ? sx(f - start) : x0 - 20} cy=${sy(s)} r=${f ? 19 : 15} fill=${root ? RED : IV} />
        <text x=${f ? sx(f - start) : x0 - 20} y=${sy(s) + 5} fill=${root ? '#fff' : '#080808'} fontFamily="IBM Plex Mono, monospace" fontSize="13" fontWeight="500" textAnchor="middle">${q.lb[v.deg[s]]}</text></g>`; }) : null}
    </svg>`;
  }
  function VoicingLab(props) {
    var t = props.t, st = useState({ root: 2, q: 2, bass: 0, set: 'top' }), s = st[0];
    function set(k, val) { var n = Object.assign({}, s); n[k] = val; st[1](n); }
    var q = QUAL[s.q], v = useMemo(function () { return findVoicing(s.root, q, s.bass, s.set); }, [s.root, s.q, s.bass, s.set]);
    var name = NOTE[s.root] + q.sym + (s.bass ? '/' + NOTE[(s.root + q.iv[s.bass]) % 12] : '');
    var names = s.set === 'top' ? ['D', 'G', 'B', 'E'] : ['A', 'D', 'G', 'B'];
    function seg(label, key, opts) { return h`<div className="ctrl"><span>${label}</span><div className="seg" role="group" aria-label=${label}>${opts.map(function (o) { return h`<button key=${o.v} aria-pressed=${s[key] === o.v} onClick=${function () { set(key, o.v); }}>${o.l}</button>`; })}</div></div>`; }
    return h`<div className="lab-mod">
      <div>
        <span className="tag red">${t('lab_status_live')}</span>
        <h2 className="display h-md">${t('vl_title')}</h2>
        <p className="body">${t('vl_body')}</p>
        ${seg(t('vl_root'), 'root', NOTE.map(function (n, i) { return { v: i, l: n }; }))}
        ${seg(t('vl_quality'), 'q', QUAL.map(function (x, i) { return { v: i, l: x.sym }; }))}
        ${seg(t('vl_bass'), 'bass', q.lb.map(function (x, i) { return { v: i, l: x }; }))}
        ${seg(t('vl_strings'), 'set', [{ v: 'top', l: t('vl_top') }, { v: 'mid', l: t('vl_mid') }])}
      </div>
      <div className="fretwrap">
        <div>
          <div className="lab-row"><span className="display chordname">${name}</span>
            <div style=${{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
              <button className="btn solid" disabled=${!v} onClick=${function () { if (v) A.strum(v.midi, 0.035); }}>${t('vl_play')}</button>
              <button className="btn" disabled=${!v} onClick=${function () { if (v) A.strum(v.midi, 0.28); }}>${t('vl_arp')}</button>
            </div></div>
          ${v ? h`<${Fretboard} v=${v} q=${q} names=${names} label=${name + ', ' + t('vl_fret') + ' ' + v.min} />` : h`<p className="body" style=${{ padding: '3rem 0' }}>${t('vl_none')}</p>`}
          ${v ? h`<p className="mono muted">${v.midi.map(function (m) { return NOTE[m % 12]; }).join('  ')}  /  ${t('vl_fret')} ${v.min}</p>` : null}
        </div>
        <${SignalLine} className="scope" always=${true} amp=${30} color=${IV} />
      </div>
    </div>`;
  }
  function Lab(props) {
    var t = props.t, lang = props.lang, go = props.go, wood = RPB.projects.filter(function (p) { return p.slug === 'woodshed'; })[0];
    return h`<div className="page">
      <div className="page-head"><span className="mono">05 / ${t('nav_lab')}</span><h1 className="display h-xl">${t('lab_title')}</h1><p className="lede">${t('lab_intro')}</p></div>
      <section style=${{ padding: '0 var(--pad) clamp(3rem, 7vw, 6rem)' }}><${VoicingLab} t=${t} /></section>
      <section className="band deep"><${SignalBlock} t=${t} eyebrow=${t('lab_status_live')} /></section>
      <section className="band"><div className="two"><h2>${t('kind_development')}</h2><div>
        <h3 className="display h-lg">${wood.title}</h3>
        <p className="lede" style=${{ margin: '1.5rem 0 2rem', maxWidth: '28ch' }}>${L(wood.summary, lang)}</p>
        <a className="link" href=${'#work-' + wood.slug} onClick=${go('work-' + wood.slug)}>${t('th_project')}</a>
      </div></div></section>
    </div>`;
  }

  /* ---------- CONTACT ---------- */
  var BUDGETS = ['Under $500', '$500 \u2013 $1,000', '$1,000 \u2013 $3,000', '$3,000 \u2013 $5,000', '$5,000 \u2013 $10,000', '$10,000+'];
  var EMPTY = { first: '', last: '', company: '', email: '', country: '', service: '', message: '', budget: '', date: '', refs: '', pref: 'email', consent: false };
  function Contact(props) {
    var t = props.t, lang = props.lang, f = props.form, setForm = props.setForm, errs = useState({}), ready = useState(false), copied = useState(false), top = useRef(null);
    var svcOpts = RPB.services.filter(function (s) { return s.enabled; }).map(function (s) { return { v: s.id, l: L(s.title, lang) }; })
      .concat([{ v: 'press', l: t('press_title') }, { v: 'cv', l: t('cv_request') }, { v: 'other', l: t('c_other') }]);
    function upd(k) { return function (e) { var n = Object.assign({}, f); n[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; setForm(n); if (errs[0][k]) { var x = Object.assign({}, errs[0]); delete x[k]; errs[1](x); } }; }
    function validate() {
      var e = {}; ['first', 'last', 'email', 'service', 'message'].forEach(function (k) { if (!String(f[k]).trim()) e[k] = 'e_required'; });
      if (!e.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = 'e_email';
      if (!e.message && f.message.trim().length < 20) e.message = 'e_message';
      if (!f.consent) e.consent = 'e_consent'; return e;
    }
    function submit(ev) {
      ev.preventDefault(); var e = validate(); errs[1](e);
      if (Object.keys(e).length) { var el = document.getElementById('c-' + Object.keys(e)[0]); if (el) el.focus(); return; }
      ready[1](true); copied[1](false); if (top.current) top.current.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
    }
    var svcName = (svcOpts.filter(function (o) { return o.v === f.service; })[0] || {}).l || '';
    var lines = [f.first + ' ' + f.last + (f.company ? ' / ' + f.company : ''), f.email + (f.country ? ' / ' + f.country : ''), '', t('c_service') + ': ' + svcName, '', f.message.trim()];
    if (f.budget) lines.push('', t('c_budget') + ': ' + f.budget); if (f.date) lines.push(t('c_date') + ': ' + f.date); if (f.refs) lines.push(t('c_refs') + ': ' + f.refs);
    lines.push('', t('c_pref') + ': ' + (f.pref === 'wa' ? 'WhatsApp' : t('c_pref_email')));
    var text = lines.join('\n'), subject = svcName + ' / ' + f.first + ' ' + f.last;
    function copy() { try { navigator.clipboard.writeText(text).then(function () { copied[1](true); }, function () {}); } catch (e) {} }
    function field(k, label, opts) {
      opts = opts || {}; var bad = errs[0][k], id = 'c-' + k, common = { id: id, name: k, value: f[k], onChange: upd(k), 'aria-invalid': bad ? 'true' : null, 'aria-describedby': bad ? id + '-e' : null, autoComplete: opts.ac || 'off' };
      var ctl = opts.area ? h`<textarea ...${common} rows="5"></textarea>` : opts.options ? h`<select ...${common}><option value="">${opts.empty}</option>${opts.options.map(function (o) { return h`<option key=${o.v} value=${o.v}>${o.l}</option>`; })}</select>` : h`<input type=${opts.type || 'text'} ...${common} />`;
      return h`<div className=${'field' + (opts.full ? ' full' : '') + (bad ? ' bad' : '')}><label htmlFor=${id}>${label}${opts.optional ? h`<em> (${t('c_optional')})</em>` : null}</label>${ctl}${bad ? h`<span className="err" id=${id + '-e'} role="alert">${t(bad)}</span>` : null}</div>`;
    }
    return h`<div className="page">
      <div className="page-head" ref=${top}><span className="mono">06 / ${t('nav_contact')}</span><h1 className="display h-xl">${t('contact_title')}</h1><p className="lede">${t('contact_intro')}</p></div>
      <div className="contact">
        <dl className="direct">
          <div><dt>${t('c_email')}</dt><dd><a href=${'mailto:' + C.email}>${C.email}</a></dd></div>
          <div><dt>WhatsApp</dt><dd><a href=${'https://wa.me/' + C.whatsapp} target="_blank" rel="noopener">${C.whatsappDisplay}</a></dd></div>
          <div><dt>Instagram</dt><dd><a href=${C.instagram.url} target="_blank" rel="noopener">${C.instagram.handle}</a></dd></div>
          <div><dt>${C.location}</dt><dd className="body">${t('remote')}</dd></div>
        </dl>
        ${ready[0] ? h`<div className="ready" role="status">
          <h2 className="display h-md">${t('c_ready_title')}</h2>
          <p className="body" style=${{ marginTop: '1rem' }}>${t('c_ready_body')}</p>
          <pre>${text}</pre>
          <div className="row">
            <a className="btn solid" href=${'mailto:' + C.email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text)}>${t('c_open_email')}</a>
            <a className="btn" href=${'https://wa.me/' + C.whatsapp + '?text=' + encodeURIComponent(text)} target="_blank" rel="noopener">${t('c_open_wa')}</a>
            <button className="btn" onClick=${copy}>${copied[0] ? t('c_copied') : t('c_copy')}</button>
            <button className="btn ghost" onClick=${function () { ready[1](false); }}>${t('c_edit')}</button>
          </div>
        </div>` : h`<form className="form" noValidate onSubmit=${submit}>
          ${Object.keys(errs[0]).length ? h`<p className="field full err" role="alert">${t('e_fix')}</p>` : null}
          ${field('first', t('c_first'), { ac: 'given-name' })}${field('last', t('c_last'), { ac: 'family-name' })}
          ${field('email', t('c_email'), { type: 'email', ac: 'email' })}${field('company', t('c_company'), { optional: true, ac: 'organization' })}
          ${field('country', t('c_country'), { optional: true, ac: 'country-name' })}${field('service', t('c_service'), { options: svcOpts, empty: t('c_choose') })}
          ${field('message', t('c_message'), { area: true, full: true })}
          ${field('budget', t('c_budget'), { optional: true, options: BUDGETS.map(function (b) { return { v: b, l: b }; }).concat([{ v: t('c_discuss'), l: t('c_discuss') }]), empty: t('c_choose') })}
          ${field('date', t('c_date'), { optional: true, type: 'date' })}
          ${field('refs', t('c_refs'), { optional: true, full: true })}
          <fieldset className="field full"><legend>${t('c_pref')}</legend><div className="radio">
            <label><input type="radio" name="pref" value="email" checked=${f.pref === 'email'} onChange=${upd('pref')} />${t('c_pref_email')}</label>
            <label><input type="radio" name="pref" value="wa" checked=${f.pref === 'wa'} onChange=${upd('pref')} />WhatsApp</label></div></fieldset>
          <div className=${'field full' + (errs[0].consent ? ' bad' : '')}><label className="check"><input id="c-consent" type="checkbox" checked=${f.consent} onChange=${upd('consent')} aria-invalid=${errs[0].consent ? 'true' : null} />${t('c_consent')}</label>${errs[0].consent ? h`<span className="err" role="alert">${t('e_consent')}</span>` : null}</div>
          <div className="field full"><button className="btn solid" type="submit" style=${{ justifySelf: 'start' }}><span className="dot"></span>${t('c_submit')}</button></div>
        </form>`}
      </div>
    </div>`;
  }

  /* ---------- player ---------- */
  function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + pad(s % 60); }
  function Player(props) {
    var t = props.t, lang = props.lang, au = useAudio(), pos = useState(0), open = useState(false), tr = RPB.tracks[au.trackIndex];
    useEffect(function () { if (!au.playing) { pos[1](0); return; } var id = setInterval(function () { pos[1](A.position()); }, 200); return function () { clearInterval(id); }; }, [au.playing, au.trackIndex]);
    var dur = A.duration();
    return h`<div>
      ${open[0] ? h`<div className="plist" role="dialog" aria-label=${t('player_list')}>
        <span className="mono muted">${t('player_list')} / ${t('player_demo')}</span>
        <ul style=${{ marginTop: '.8rem' }}>${RPB.tracks.map(function (x, i) { return h`<li key=${x.id}><button aria-current=${i === au.trackIndex && au.playing ? 'true' : null} onClick=${function () { A.play(i); }}><span>${x.title}</span><span className="mono muted">${L(x.sub, lang)}</span></button></li>`; })}</ul>
        <p>${t('player_note')}</p>
      </div>` : null}
      <aside className="player" aria-label=${t('player_demo')}>
        <div className="who"><${Wordmark} size=${15} /><div><strong>${tr.title}</strong><small>${t('player_demo')} / ${L(tr.sub, lang)}</small></div></div>
        <div className="bar"><span className="time">${fmt(pos[0])}</span><div className="track" role="progressbar" aria-valuemin="0" aria-valuemax=${Math.round(dur)} aria-valuenow=${Math.round(pos[0])}><i style=${{ width: (dur ? pos[0] / dur * 100 : 0) + '%' }}></i></div><span className="time">${fmt(dur)}</span></div>
        <div className="pbtns">
          <button className="pbtn" aria-label=${t('player_prev')} onClick=${function () { A.prev(); }}><svg viewBox="0 0 16 16"><path d="M3 2h2v12H3zM14 2v12L6 8z" /></svg></button>
          <button className="pbtn" aria-label=${au.playing ? t('player_pause') : t('player_play')} onClick=${function () { A.toggle(); }}>${au.playing ? h`<svg viewBox="0 0 16 16"><path d="M3 2h4v12H3zM9 2h4v12H9z" /></svg>` : h`<svg viewBox="0 0 16 16"><path d="M4 2l10 6-10 6z" /></svg>`}</button>
          <button className="pbtn" aria-label=${t('player_next')} onClick=${function () { A.next(); }}><svg viewBox="0 0 16 16"><path d="M11 2h2v12h-2zM2 2l8 6-8 6z" /></svg></button>
          <button className="pbtn" aria-label=${t('player_list')} aria-expanded=${open[0]} onClick=${function () { open[1](!open[0]); }}><svg viewBox="0 0 16 16"><path d="M2 3h12v1.5H2zM2 7.25h12v1.5H2zM2 11.5h8V13H2z" /></svg></button>
        </div>
        <label className="vol"><input type="range" min="0" max="1" step="0.05" value=${au.volume} aria-label=${t('player_volume')} onChange=${function (e) { A.setVolume(parseFloat(e.target.value)); }} /></label>
      </aside>
    </div>`;
  }

  function Footer(props) {
    var t = props.t, go = props.go;
    return h`<footer className="footer">
      <div><${Wordmark} size=${34} /><p className="lede" style=${{ marginTop: '1.2rem', fontSize: '1.5rem' }}>${t('tagline')}</p></div>
      <nav aria-label="Footer">${PAGES.map(function (p) { return h`<a key=${p} className="mono" href=${'#' + p} onClick=${go(p)}>${t('nav_' + p)}</a>`; })}</nav>
      <div style=${{ display: 'grid', gap: '.5rem', alignContent: 'start', justifyItems: 'start' }}>
        <a className="link" href=${'mailto:' + C.email}>${C.email}</a>
        <a className="link" href=${C.instagram.url} target="_blank" rel="noopener">Instagram ${C.instagram.handle}</a>
      </div>
      <div className="fine mono"><span>\u00a9 ${new Date().getFullYear()} ${C.name}. ${t('footer_rights')}</span><span>${t('remote')}</span></div>
    </footer>`;
  }

  /* ---------- app shell: routing, language, persistence across republishes ---------- */
  function readHash() { try { var x = (location.hash || '').replace('#', ''); return x || 'home'; } catch (e) { return 'home'; } }
  function valid(r) { return PAGES.indexOf(r) > -1 || (r.indexOf('work-') === 0 && RPB.projects.some(function (p) { return 'work-' + p.slug === r; })); }

  function App(props) {
    var boot = props.boot || {};
    var route = useState(valid(boot.route || readHash()) ? (boot.route || readHash()) : 'home');
    var lang = useState(boot.lang === 'es' ? 'es' : 'en');
    var menu = useState(false), reel = useState(false);
    var work = useState(boot.work || { filter: 'all', view: 'grid' });
    var form = useState(Object.assign({}, EMPTY, boot.form || {}));
    var live = useRef({}); live.current = { route: route[0], lang: lang[0], work: work[0], form: form[0] };
    var t = function (k) { var d = RPB.t[lang[0]]; return d[k] != null ? d[k] : (RPB.t.en[k] != null ? RPB.t.en[k] : k); };

    useEffect(function () {
      function onHash() { var r = readHash(); if (valid(r)) route[1](r); }
      window.addEventListener('hashchange', onHash);
      try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(function () { return live.current; }); } catch (e) {}
      return function () { window.removeEventListener('hashchange', onHash); };
    }, []);
    useEffect(function () {
      document.documentElement.lang = lang[0];
      try { if (readHash() !== route[0]) { if (route[0] === 'home') history.replaceState(null, '', location.pathname + location.search); else location.hash = route[0]; } } catch (e) {}
      window.scrollTo(0, 0);
    }, [route[0]]);
    useEffect(function () { document.documentElement.lang = lang[0]; }, [lang[0]]);

    function go(r, service) { return function (e) { if (e && e.preventDefault) e.preventDefault(); menu[1](false); if (service) form[1](Object.assign({}, live.current.form, { service: service })); route[1](r); if (r === live.current.route) window.scrollTo(0, 0); }; }
    var shared = { t: t, lang: lang[0], go: go }, r = route[0], page;
    if (r === 'work') page = h`<${Work} ...${shared} state=${work[0]} setState=${work[1]} />`;
    else if (r.indexOf('work-') === 0) { var p = RPB.projects.filter(function (x) { return 'work-' + x.slug === r; })[0]; page = h`<${Project} ...${shared} p=${p} />`; }
    else if (r === 'services') page = h`<${Services} ...${shared} />`;
    else if (r === 'about') page = h`<${About} ...${shared} />`;
    else if (r === 'lab') page = h`<${Lab} ...${shared} />`;
    else if (r === 'contact') page = h`<${Contact} ...${shared} form=${form[0]} setForm=${form[1]} />`;
    else page = h`<${Home} ...${shared} openReel=${function () { reel[1](true); }} />`;

    return h`<div>
      <a className="skip" href="#main">${t('skip')}</a>
      <${Nav} t=${t} lang=${lang[0]} go=${go} route=${r} toggleLang=${function () { lang[1](lang[0] === 'en' ? 'es' : 'en'); }} openMenu=${function () { menu[1](true); }} />
      <main id="main" key=${r}>${page}</main>
      <${Footer} t=${t} go=${go} />
      <${Player} t=${t} lang=${lang[0]} />
      ${menu[0] ? h`<${Menu} t=${t} route=${r} go=${go} close=${function () { menu[1](false); }} />` : null}
      ${reel[0] ? h`<${Showreel} t=${t} lang=${lang[0]} close=${function () { reel[1](false); }} />` : null}
    </div>`;
  }

  function start(data) { ReactDOM.createRoot(document.getElementById('root')).render(h`<${App} boot=${data || {}} />`); }
  var hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data ? hot.data : {});
})();
