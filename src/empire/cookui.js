// The cook-off screen. Structure is built once; every frame only updates it, so nothing moves under a finger.
import { PRODUCTS } from './data.js';
import { RIVAL_LINES } from './story.js';
import { MATCH, rivalScore, serveDish, startDish, stoveState } from './cookoff.js';
import { productIcon } from './art.js';

const KEYS = ['q', 'w', 'e'];
const WORD = { empty: 'Free pan', raw: 'Cooking', perfect: 'Perfect!', ready: 'Serve it' };

export class CookUI {
  constructor(root, match, hooks) {
    this.m = match;
    this.hooks = hooks;
    this.el = document.createElement('div');
    this.el.className = 'ck';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Cook-off');
    this.el.innerHTML = `<div class="ck-box">
      <header><b>You</b><div class="ck-race"><i class="me"></i><i class="them"></i></div><b class="r">${match.rival}</b><span class="ck-clock"></span><button data-quit aria-label="Leave the cook-off">✕</button></header>
      <p class="ck-say">${RIVAL_LINES[match.rival]?.[0] || ''}</p>
      <div class="ck-guests">${match.guests.map(() => '<div class="ck-guest"><span></span><i><b></b></i></div>').join('')}</div>
      <div class="ck-stoves">${match.stoves.map((_, i) => `<button data-stove="${i}"><span class="pan"></span><small></small><i><b></b></i><kbd>${KEYS[i].toUpperCase()}</kbd></button>`).join('')}</div>
      <div class="ck-dishes">${match.dishes.map((d, i) => `<button data-dish="${d}">${productIcon(d)}<small>${PRODUCTS[d].name}</small><kbd>${i + 1}</kbd></button>`).join('')}</div>
      <div class="ck-count" aria-live="assertive"></div>
    </div>`;
    root.appendChild(this.el);
    this.$ = s => this.el.querySelector(s);
    this.guests = [...this.el.querySelectorAll('.ck-guest')];
    this.stoves = [...this.el.querySelectorAll('[data-stove]')];
    // pointerdown, not click: timing matters here.
    this.el.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button');
      if (!b || e.button) return;
      if (b.dataset.dish) this.start(b.dataset.dish); else if (b.dataset.stove) this.serve(+b.dataset.stove);
    });
    this.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-quit]')) { hooks.quit(); return; }
      const b = e.target.closest('button');
      if (!b || e.detail !== 0) return;   // keyboard or switch access only; pointers were handled above
      if (b.dataset.dish) this.start(b.dataset.dish); else if (b.dataset.stove) this.serve(+b.dataset.stove);
    });
    this.onKey = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (KEYS.includes(k)) this.serve(KEYS.indexOf(k));
      else if (+k >= 1 && +k <= match.dishes.length) this.start(match.dishes[+k - 1]);
    };
    window.addEventListener('keydown', this.onKey);
    this.note = 0;
    this.update();
  }
  close() { window.removeEventListener('keydown', this.onKey); this.el.remove(); }
  start(dish) { const i = startDish(this.m, dish); this.hooks.sound(i >= 0 ? 'sizzle' : 'no'); this.update(); }
  serve(i) {
    const res = serveDish(this.m, i);
    if (!res) return;
    if (res.nobody) { this.say('Nobody wants that yet. Keep it warm, but not too long!'); this.hooks.sound('no'); return; }
    this.hooks.sound(res.perfect ? 'perfect' : 'serve', res.combo);
    const g = this.guests[res.seat];
    g.dataset.pop = `+${res.points}${res.perfect ? ' ★' : ''}`;
    g.classList.remove('pop'); void g.offsetWidth; g.classList.add('pop');
    if (res.combo > 2) this.say(`${res.combo} in a row!`);
    this.update();
  }
  say(text) { this.$('.ck-say').textContent = text; }
  update() {
    const m = this.m;
    const top = Math.max(m.target * 1.5, m.score, 1);
    this.$('.me').style.width = `${m.score / top * 100}%`;
    this.$('.them').style.width = `${rivalScore(m) / top * 100}%`;
    this.$('.ck-clock').textContent = Math.max(0, Math.ceil(m.left));
    const count = m.wait > 0 ? String(Math.ceil(m.wait)) : '';
    if (!count && !this.told) { this.told = true; this.say('Tap a green dish to cook it. When its pan glows gold, tap the pan to serve.'); }
    if (this.$('.ck-count').textContent !== count) { this.$('.ck-count').textContent = count; if (count) this.hooks.sound('tick'); }
    m.guests.forEach((g, i) => {
      const el = this.guests[i];
      if (el.dataset.dish !== (g.dish || '')) { el.dataset.dish = g.dish || ''; el.firstElementChild.innerHTML = g.dish ? productIcon(g.dish) : ''; el.setAttribute('aria-label', g.dish ? `Guest wants ${PRODUCTS[g.dish].name}` : 'Empty seat'); }
      const share = g.dish ? g.t / g.max : 0;
      el.querySelector('i b').style.width = `${share * 100}%`;
      el.classList.toggle('late', !!g.dish && share < 0.35);
    });
    m.stoves.forEach((s, i) => {
      const el = this.stoves[i]; const state = stoveState(s);
      if (el.dataset.d !== (s?.dish || '')) { el.dataset.d = s?.dish || ''; el.querySelector('.pan').innerHTML = s ? productIcon(s.dish) : ''; }
      if (el.dataset.state !== state) { el.dataset.state = state; el.querySelector('small').textContent = WORD[state]; if (state === 'perfect') this.hooks.sound('ding'); }
      const burning = s && s.t > MATCH.burn - 1.2;
      el.classList.toggle('burning', !!burning);
      el.querySelector('i b').style.width = s ? `${Math.min(1, s.t / MATCH.cook) * 100}%` : '0';
    });
    if (m.note && m.note.id !== this.note) {
      this.note = m.note.id;
      this.say(m.note.kind === 'burnt' ? 'Burnt! Take dishes off sooner.' : 'A guest gave up waiting.');
      this.hooks.sound('no');
    }
  }
}
