/* ============================================================
   RPB — CENTRAL AUDIO ENGINE
   One AudioContext, one master bus, one analyser. Every sound on
   the site goes through here, so nothing ever plays twice at once.
   The source is a Karplus-Strong plucked-string model. To use a
   real guitar recording later, feed a MediaElementSource into
   `master` instead of the sequencer.
   ============================================================ */
window.RPB = window.RPB || {};

RPB.audio = (function () {
  var ctx = null, master = null, analyser = null;
  var volume = 0.8, playing = false, trackIndex = 0;
  var timer = null, step = 0, nextTime = 0, startTime = 0;
  var subs = [], cache = {}, byteBuf = null, freqBuf = null;

  function tracks() { return RPB.tracks || []; }
  function emit() { var s = getState(); subs.forEach(function (f) { f(s); }); }
  function getState() { return { playing: playing, trackIndex: trackIndex, volume: volume, supported: !!(window.AudioContext || window.webkitAudioContext) }; }
  function subscribe(f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; }

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = volume;
        analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.82;
        master.connect(analyser); analyser.connect(ctx.destination);
        byteBuf = new Uint8Array(analyser.fftSize); freqBuf = new Uint8Array(analyser.frequencyBinCount);
      } catch (e) { ctx = null; return null; }
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  /* Plucked string: a noise burst circulating through a short averaged delay line. */
  function pluckBuffer(midi) {
    if (cache[midi]) return cache[midi];
    var sr = ctx.sampleRate, f = 440 * Math.pow(2, (midi - 69) / 12);
    var N = Math.max(2, Math.round(sr / f)), len = Math.floor(sr * 2.6);
    var buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), ring = new Float32Array(N), prev = 0, i;
    for (i = 0; i < N; i++) { prev = ((Math.random() * 2 - 1) + prev) * 0.5; ring[i] = prev * 1.6; }
    var idx = 0, decay = 0.9965;
    for (i = 0; i < len; i++) {
      var a = ring[idx], b = ring[(idx + 1) % N];
      d[i] = a; ring[idx] = (a + b) * 0.5 * decay; idx = (idx + 1) % N;
    }
    cache[midi] = buf; return buf;
  }

  function note(midi, when, gain) {
    if (!ctx) return;
    var src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = pluckBuffer(midi); g.gain.value = gain == null ? 0.5 : gain;
    src.connect(g); g.connect(master); src.start(when);
  }

  function totalSteps(t) { return t.prog.length * 2 * t.pattern.length; }
  function stepDur(t) { return 60 / t.bpm / 2; }
  function duration() { var t = tracks()[trackIndex]; return t ? totalSteps(t) * stepDur(t) : 0; }
  function position() { if (!ctx || !playing) return 0; return Math.max(0, Math.min(duration(), ctx.currentTime - startTime)); }

  function schedule() {
    var t = tracks()[trackIndex]; if (!t) return;
    while (nextTime < ctx.currentTime + 0.2) {
      if (step >= totalSteps(t)) { trackIndex = (trackIndex + 1) % tracks().length; t = tracks()[trackIndex]; step = 0; startTime = nextTime; emit(); }
      var bar = Math.floor(step / t.pattern.length) % t.prog.length, chord = t.prog[bar], k = step % t.pattern.length;
      note(chord[t.pattern[k] % chord.length], nextTime, k === 0 ? 0.6 : 0.42);
      if (k === 0) note(chord[0], nextTime, 0.3);
      nextTime += stepDur(t); step++;
    }
  }

  function play(i) {
    if (!ensure()) return false;
    if (typeof i === 'number') trackIndex = ((i % tracks().length) + tracks().length) % tracks().length;
    clearInterval(timer);
    step = 0; nextTime = ctx.currentTime + 0.06; startTime = nextTime; playing = true;
    schedule(); timer = setInterval(schedule, 50); emit(); return true;
  }
  function pause() { clearInterval(timer); timer = null; playing = false; emit(); }
  function toggle() { return playing ? (pause(), false) : play(); }
  function next() { play(trackIndex + 1); }
  function prev() { play(trackIndex - 1); }
  function setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (master) master.gain.value = volume; emit(); }

  /* One-shot voicing for the Lab. Stops nothing: it shares the master bus. */
  function strum(midis, spread) {
    if (!ensure()) return false;
    var t0 = ctx.currentTime + 0.03, gap = spread == null ? 0.035 : spread;
    midis.forEach(function (m, i) { note(m, t0 + i * gap, 0.55); });
    return true;
  }

  /* Analysis for the visuals. Returns null when there is no live signal. */
  function wave() { if (!analyser) return null; analyser.getByteTimeDomainData(byteBuf); return byteBuf; }
  function spectrum() { if (!analyser) return null; analyser.getByteFrequencyData(freqBuf); return freqBuf; }
  function level() {
    var w = wave(); if (!w) return 0; var s = 0;
    for (var i = 0; i < w.length; i += 4) { var v = (w[i] - 128) / 128; s += v * v; }
    return Math.sqrt(s / (w.length / 4));
  }

  return { getState: getState, subscribe: subscribe, play: play, pause: pause, toggle: toggle, next: next, prev: prev,
           setVolume: setVolume, strum: strum, wave: wave, spectrum: spectrum, level: level, duration: duration, position: position };
})();
