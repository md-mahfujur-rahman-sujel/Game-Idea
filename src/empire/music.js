// Original music and sounds, synthesised live. Each landscape has its own tempo, chords and lead,
// and a cook-off adds drums. Notes are scheduled ahead on the audio clock, so it never stutters.
const hz = n => 440 * 2 ** ((n - 69) / 12);
// Chords as [bass, ...notes] offsets from the key note.
const SONGS = {
  meadow: { key: 60, bpm: 92, lead: 'mallet', chords: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]] },
  coast: { key: 62, bpm: 84, lead: 'glass', chords: [[0, 4, 7, 9], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 16]] },
  autumn: { key: 57, bpm: 80, lead: 'mallet', chords: [[0, 3, 7, 10], [8, 12, 15, 19], [3, 7, 10, 14], [10, 14, 17, 20]] },
  snow: { key: 65, bpm: 72, lead: 'glass', chords: [[0, 4, 7, 14], [9, 12, 16, 23], [2, 5, 9, 16], [7, 12, 14, 17]] },
  blossom: { key: 58, bpm: 88, lead: 'mallet', chords: [[0, 4, 7, 14], [7, 11, 14, 19], [9, 12, 16, 19], [5, 9, 12, 19]] },
  mesa: { key: 64, bpm: 96, lead: 'pluck', chords: [[0, 3, 7, 10], [5, 8, 12, 15], [10, 14, 17, 20], [0, 3, 7, 14]] },
};
const RHYTHMS = [[0, 3, 6, 10, 12], [0, 4, 6, 8, 14], [2, 4, 7, 10], [0, 6, 8, 11, 14]];

export class TownMusic {
  constructor(bus) { this.bus = bus; this.step = 0; this.bar = 0; this.streak = 0; this.setPlace('meadow', 1); }
  setPlace(biome, seed) { this.song = SONGS[biome] || SONGS.meadow; this.seed = (seed * 7919 + 13) >>> 0; }
  random(n) { let x = (this.seed ^ Math.imul(n + 1, 0x9E3779B1)) >>> 0; x = Math.imul(x ^ (x >>> 15), 0x85EBCA6B) >>> 0; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }
  prepare() {
    const c = this.bus.ctx;
    if (this.out || !c) return;
    this.out = c.createGain(); this.out.gain.value = 1.9; this.out.connect(this.bus.musicGain);
    const delay = c.createDelay(1); delay.delayTime.value = 0.33;
    const back = c.createGain(); back.gain.value = 0.3;
    const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 2200;
    this.echo = c.createGain(); this.echo.gain.value = 0.32;
    this.echo.connect(delay); delay.connect(soft); soft.connect(back); back.connect(delay); soft.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 0.4, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  start() {
    if (!this.bus.ctx || this.timer) return;
    this.prepare();
    this.next = this.bus.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.fill(), 60);
  }
  stop() { clearInterval(this.timer); this.timer = null; }
  fill() {
    const c = this.bus.ctx;
    if (c.state !== 'running') return;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.2) {
      if (!this.bus.muted && this.bus.music > 0.001) this.play(this.next);
      this.next += 60 / (this.song.bpm * (this.rush ? 1.35 : 1)) / 4;
      if (++this.step === 16) { this.step = 0; this.bar++; }
    }
  }
  play(at) {
    const { key, chords, lead } = this.song;
    const chord = chords[this.bar % chords.length]; const s = this.step;
    const part = Math.floor(this.bar / 8) % 4;   // the arrangement thins and fills every eight bars
    if (s === 0) for (const n of chord.slice(1)) this.tone(at, hz(key + n - 12), 3.2, 'triangle', 0.028, { attack: 0.5, cut: 900 });
    if (s === 0 || s === 10 || (s === 6 && part > 1)) this.tone(at, hz(key + chord[0] - 24), 0.5, 'sine', 0.13, {});
    if (part !== 0 && s % 4 === 2) this.tone(at, hz(key + chord[1 + (s >> 2) % 3]), 0.25, 'triangle', 0.022, { cut: 1800 });
    // A four-bar tune that repeats, with its answer changing, so it is hummable but not a loop.
    const phrase = this.bar % 4 === 3 ? 40 + Math.floor(this.bar / 4) % 3 : this.bar % 2;
    const beat = RHYTHMS[Math.floor(this.random(phrase + part * 9) * RHYTHMS.length)];
    if (beat.includes(s) && !(part === 3 && this.bar % 2)) {
      const n = chord[Math.floor(this.random(phrase * 17 + s) * 4)];
      this.lead(at, key + n + (this.random(phrase * 5 + s) > 0.7 ? 24 : 12), lead);
    }
    if (part > 0 || this.rush) { if (s % 4 === 2) this.hit(at, 0.035, 6500, 0.05); if (s % 8 === 4) this.hit(at, 0.045, 1700, 0.09); }
    if (this.rush) { if (s % 4 === 0) this.kick(at); if (s % 2 === 1) this.hit(at, 0.03, 8000, 0.03); }
  }
  tone(at, freq, dur, type, gain, { attack = 0.008, cut = 0, echo = false, out = this.out } = {}) {
    const c = this.bus.ctx; const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0004, at + Math.max(dur, attack + 0.05));
    let tail = o;
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f); tail = f; }
    tail.connect(g); g.connect(out); if (echo) g.connect(this.echo);
    o.start(at); o.stop(at + dur + 0.1);
  }
  lead(at, note, kind) {
    const f = hz(note);
    if (kind === 'glass') { this.tone(at, f, 1.3, 'sine', 0.05, { echo: true }); this.tone(at, f * 2.01, 0.7, 'sine', 0.014, {}); }
    else if (kind === 'pluck') this.tone(at, f, 0.4, 'sawtooth', 0.034, { cut: 1500, echo: true });
    else { this.tone(at, f, 0.55, 'sine', 0.07, { echo: true }); this.tone(at, f * 3.98, 0.09, 'sine', 0.024, {}); }
  }
  hit(at, gain, freq, dur, out = this.out) {
    const c = this.bus.ctx; const n = c.createBufferSource(); const f = c.createBiquadFilter(); const g = c.createGain();
    n.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0004, at + dur);
    n.connect(f); f.connect(g); g.connect(out); n.start(at); n.stop(at + dur + 0.02);
  }
  kick(at) {
    const c = this.bus.ctx; const o = c.createOscillator(); const g = c.createGain();
    o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    g.gain.setValueAtTime(0.14, at); g.gain.exponentialRampToValueAtTime(0.0004, at + 0.2);
    o.connect(g); g.connect(this.out); o.start(at); o.stop(at + 0.22);
  }
  // Sounds are tuned to the song's key, so a busy street still sounds like music.
  sfx(name, k = 0) {
    const c = this.bus.ctx;
    if (!c || c.state !== 'running' || this.bus.muted) return;
    this.prepare();
    const now = performance.now(); const at = c.currentTime; const out = this.bus.sfxGain; const key = this.song.key;
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const run = (list, gap, gain, dur = 0.3, type = 'triangle') => list.forEach((n, i) => this.tone(at + i * gap, hz(key + n), dur, type, gain, { out }));
    if (name === 'buy') { this.streak = now - (this.lastBuy || 0) < 700 ? Math.min(10, this.streak + 1) : 0; this.lastBuy = now; run([scale[this.streak] + 12], 0, 0.16, 0.16); this.hit(at, 0.08, 2600, 0.04, out); }
    else if (name === 'tap') { run([24 + scale[Math.floor(Math.random() * 5)]], 0, 0.09, 0.14, 'sine'); this.hit(at, 0.06, 4200, 0.03, out); }
    else if (name === 'coin') run([24, 31], 0.06, 0.12, 0.25, 'sine');
    else if (name === 'big') { run([0, 4, 7, 12, 16, 19, 24], 0.07, 0.13, 0.6); this.hit(at + 0.42, 0.12, 6000, 0.35, out); }
    else if (name === 'lose') run([7, 4, 0], 0.16, 0.1, 0.4);
    else if (name === 'event') run([12, 7, 12], 0.12, 0.12, 0.25, 'square');
    else if (name === 'sizzle') this.hit(at, 0.22, 5200, 0.35, out);
    else if (name === 'ding') run([31], 0, 0.14, 0.5, 'sine');
    else if (name === 'serve') run([scale[Math.min(10, k)] + 12], 0, 0.15, 0.2);
    else if (name === 'perfect') run([scale[Math.min(10, k)] + 12, scale[Math.min(10, k)] + 19], 0.05, 0.16, 0.35);
    else if (name === 'tick') run([12], 0, 0.14, 0.12, 'square');
    else if (name === 'no') run([-5], 0, 0.1, 0.15, 'square');
  }
}
