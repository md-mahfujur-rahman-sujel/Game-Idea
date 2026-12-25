// Runs the endless tycoon: owns the state, the 3D town and the interface, and hands a plain
// snapshot to the main controller, which stores it with everything else.
import './empire.css';
import * as E from './sim.js';
import { PRODUCTS, TAGS, TROPHIES, CREW, STAGES } from './data.js';
import { EmpireUI } from './ui.js';
import { fmt, money, clock } from './format.js';
import { toast, openDialog, escapeHtml } from '../ui/dom.js';
import { TownMusic } from './music.js';
import { CookUI } from './cookui.js';
import { TOWN_EVENTS } from './events.js';
import { RIVAL_LINES, letterFor } from './story.js';
import { face } from './art.js';

// Old cue names mapped to the town's own, tuned sounds.
const SOUND = { place: 'buy', good: 'tap', order: 'coin', unlock: 'big', complete: 'coin', customer: 'ding', leave: 'lose', error: 'no' };

export class EmpireApp {
  constructor(ctrl) {
    this.ctrl = ctrl;
    this.music = new TownMusic(ctrl.audio);
    this.audio = { cue: name => this.music.sfx(SOUND[name] || name) };
    this.uiClock = 0;
    this.saveClock = 0;
    this.saleClock = {};
  }

  quiet() { return this.ctrl.sceneSettings().reducedMotion; }
  today() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }

  async start(saved) {
    this.s = E.loadEmpire(saved, Date.now() >>> 0);
    if (!this.s) {
      this.s = E.newEmpire(Date.now() >>> 0);
      if (saved) {
        // Never overwrite a town that could not be read: keep it in the save file.
        this.ctrl.doc.profile.empireDamaged = saved;
        toast('Saved town could not be read', 'A new one was started. The old data is still in your exported save file.', 'warn');
      }
    }
    const { TownScene } = await import('./scene.js');
    if (this.closed) return;
    this.root = document.createElement('div');
    this.root.id = 'empire';
    document.getElementById('app').insertBefore(this.root, document.getElementById('ui'));
    document.body.classList.add('empire-on');
    try {
      this.ui = new EmpireUI(this.root, this);
      try {
        this.scene = new TownScene(this.ui.world, {
          onFrame: dt => this.frame(dt),
          onRendered: () => this.ui.placeTags(this.scene),
          onPick: (hit, x, y) => this.pick(hit, x, y),
          onSale: (row, at) => this.sale(row, at),
        });
      } catch (err) { err.graphics = true; throw err; }
    } catch (err) { this.stop(); throw err; }
    this.applySettings();
    this.scene.setTown(this.s);
    this.ui.render();
    this.layout();
    this.onResize = () => this.layout();
    window.addEventListener('resize', this.onResize);
    this.onVisible = () => { if (!document.hidden) this.welcomeBack(); };
    document.addEventListener('visibilitychange', this.onVisible);
    this.ctrl.audio.stopMusic();
    this.music.setPlace(this.s.town.biome, this.s.town.n + 1);
    this.music.start();
    this.welcomeBack();
    this.s.lastSeen = Date.now();
  }

  stop() {
    this.closed = true;
    this.ui?.stopHold();
    this.cook?.close();
    this.scene?.destroy();
    this.scene = null;
    this.root?.remove();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisible);
    document.body.classList.remove('empire-on');
    this.music.stop();
  }

  // A plain copy for the save file. lastSeen is only moved by frames the player could see,
  // so a save made from a hidden tab does not eat into earnings while away.
  // A match in progress is left out: it does not resume.
  snapshot() {
    return JSON.parse(JSON.stringify(this.s));
  }

  applySettings() {
    if (!this.scene) return;
    this.scene.quiet = this.quiet();
    this.scene.showArrows = this.ctrl.settings.statusOverlay !== false;
  }

  // The panel covers part of the canvas; the camera centres on what is left.
  layout() {
    if (!this.scene) return;
    const panel = this.root.querySelector('.em-panel').getBoundingClientRect();
    const box = this.root.getBoundingClientRect();
    const below = panel.width > box.width * 0.8;
    this.scene.setInset(below ? 0 : box.right - panel.left, below ? box.bottom - panel.top : 0);
  }

  frame(dt) {
    if (this.closed || document.hidden) return;
    // A sleeping computer stops drawing without hiding the page.
    if (Date.now() - this.s.lastSeen > 60000) this.welcomeBack();
    let left = dt;
    while (left > 1e-6) {
      const events = E.step(this.s, Math.min(0.1, left));
      left -= 0.1;
      for (const e of events) this.event(e);
    }
    this.s.lastSeen = Date.now();
    this.syncCook();
    this.uiClock += dt;
    if (this.uiClock > 0.16) {
      this.uiClock = 0;
      this.ui.tagTick = true;
      this.scene.sync(this.s);
      this.ui.refresh();
      if (E.letterWaiting(this.s) && !this.cook && !document.querySelector('.dialog')) this.letter();
    }
    this.saveClock += dt;
    if (this.saveClock > 15) { this.saveClock = 0; this.ctrl.saveNow(); }
  }

  welcomeBack() {
    // Kept off while the player has turned the setting off; the time is still marked as seen.
    const away = this.ctrl.settings.overnight === false ? null : E.awayEarnings(this.s, Date.now());
    this.s.lastSeen = Date.now();
    if (!away || away.cash < 1) return;
    E.earn(this.s, away.cash);
    if (away.seconds < 300) { toast('Welcome back', `Your town earned ${money(away.cash)} while you were away.`, 'good'); return; }
    this.audio.cue('order');
    openDialog({
      title: 'Welcome back!',
      body: `<p>You were away for ${clock(away.seconds)} of paid time and your town earned</p><p class="em-away">${money(away.cash)}</p>`,
      actions: [{ label: 'Collect', kind: 'primary', autofocus: true }],
    });
  }

  // Opens, updates and closes the cook-off screen to follow the state.
  syncCook() {
    const m = this.s.cook.active;
    const play = m && !m.auto;
    if (play && !this.cook) this.cook = new CookUI(this.root, m, { sound: (n, k) => this.music.sfx(n, k), quit: () => { E.quitCook(this.s); this.syncCook(); } });
    else if (!play && this.cook) { this.cook.close(); this.cook = null; }
    this.cook?.update();
    this.music.rush = !!play;
  }

  letter() {
    const [title, text] = letterFor(this.s.town.n);
    E.readLetter(this.s);
    this.music.sfx('coin');
    openDialog({ title, body: `<div class="em-letter"><p>${escapeHtml(text)}</p></div>`, actions: [{ label: this.s.town.n ? 'Carry on' : 'Open the stand', kind: 'primary', autofocus: true }] });
  }

  // ---- things that happen

  event(e) {
    if (e.type === 'quest') {
      this.audio.cue('order');
      toast('Goal reached', `+${e.tokens} spoon${e.tokens === 1 ? '' : 's'}${e.cash >= 1 ? ` · ${money(e.cash)}` : ''}`, 'good');
    } else if (e.type === 'trophy') {
      this.audio.cue('unlock');
      toast(`Trophy: ${TROPHIES[e.id].name} ${e.tier}`, '+2% income forever · +2 spoons', 'good');
    } else if (e.type === 'trend') {
      if (this.s.rows.some((r, i) => r.open && PRODUCTS[this.s.town.menu[i]].tag === e.up)) toast(`${TAGS[e.up].name} in fashion`, 'Prices are up. Is your best crew on it?', 'info');
      this.audio.cue('customer');
    } else if (e.type === 'contract') {
      this.audio.cue(e.ok ? 'order' : 'leave');
      toast(e.ok ? 'Contract finished' : 'Contract ran out', e.ok ? `+${e.tokens} spoons` : 'No penalty. New offers will come.', e.ok ? 'good' : 'warn');
    } else if (e.type === 'cook') {
      this.audio.cue(e.ok ? 'unlock' : 'leave');
      if (e.ok) this.scene.celebrateTown();
      this.syncCook();
      if (!e.auto) {
        openDialog({
          title: e.star ? `A feast! You crushed ${e.rival}` : e.ok ? `You beat ${e.rival}!` : `${e.rival} wins this time`,
          body: `<div class="em-result"><p><b>${e.score}</b> to ${e.target}</p><p>${e.served} served · ${e.perfects} perfect · best streak ${e.best}</p><p><i>${escapeHtml(RIVAL_LINES[e.rival]?.[e.ok ? 1 : 2] || '')}</i></p><p>${e.ok ? `+${e.tokens} spoons${e.star ? ', feast bonus included' : ''}. This town earns 10% more.` : 'Losing costs nothing. Have dishes ready before guests ask, and serve at the golden moment.'}</p></div>`,
          actions: [{ label: e.ok ? 'Wonderful' : 'Next time', kind: 'primary', autofocus: true }],
        });
        return;
      }
      toast(e.ok ? `You beat ${e.rival}!` : `${e.rival} wins this time`, e.ok ? `+${e.tokens} spoons · this town earns 10% more` : `You reached ${Math.floor(e.share * 100)}%. Upgrade and try again.`, e.ok ? 'good' : 'warn');
    } else if (e.type === 'event') this.music.sfx('event');
    else if (e.type === 'eventEnd') {
      const def = TOWN_EVENTS[e.kind];
      this.music.sfx(e.ok ? 'big' : 'ding');
      if (e.ok) this.scene.celebrateTown();
      toast(e.ok ? `${def.title}: well handled!` : `${def.title} is over`, e.ok ? `+${e.tokens} spoon${e.tokens === 1 ? '' : 's'}${e.kind === 'market' ? '' : ` · income ×${e.kind === 'parade' ? 3 : 1.8} for 40 s`}` : 'Things are back to normal.', e.ok ? 'good' : 'info');
    } else if (e.type === 'golden' || e.type === 'dilemma') this.audio.cue('customer');
  }

  sale(row, at) {
    const s = this.s;
    if (this.closed || !s.rows[row]?.open || s.contract?.row === row) return;
    const p = this.scene.project(at.x, 2.6, at.z);
    if (!p || p.x > this.scene.size.w - this.scene.inset.right || p.y > this.scene.size.h - this.scene.inset.bottom || p.y < 60) return;
    this.ui.float(p.x, p.y, `+${money(E.rowInfo(s, row).income)}`);
  }

  pick(hit, x, y) {
    if (hit.golden) this.action('golden', {}, x, y);
    else if (hit.monument) this.ui.open('empire');
    else if (hit.lot != null) this.ui.lotDialog(hit.lot);
    else if (hit.open != null) this.action('open', { row: hit.open });
    else if (hit.row != null) {
      this.action('tap', { row: hit.row }, x, y);
      if (this.ui.tab === 'lines') this.ui.reveal(hit.row);
    }
  }

  action(act, a = {}, x = null, y = null) {
    const s = this.s;
    let ok = true;
    let cue = 'place';
    if (act === 'home') { this.ctrl.showMainMenu(); return; }
    if (act === 'settings') { this.ctrl.openSettings(); return; }
    if (act === 'tap') {
      const cash = E.tapRow(s, a.row);
      cue = 'good';
      this.scene.bump(a.row);
      const at = x == null ? this.scene.rowAnchor(a.row) : { x, y };
      if (at) this.ui.float(at.x, at.y - 12, cash ? `+${money(cash)}` : '+ contract', 'tap');
    } else if (act === 'stage') {
      const count = E.buyCount(s, a.row, a.stage);
      const res = E.buyStage(s, a.row, a.stage, count);
      ok = !!res;
      if (res?.milestone) {
        cue = 'unlock';
        this.scene.sync(s);
        this.scene.celebrateStage(a.row, a.stage);
        toast(`${PRODUCTS[s.town.menu[a.row]][STAGES[a.stage]]} works 2× faster`, `Level ${s.rows[a.row].lv[a.stage]} milestone`, 'good');
      }
    } else if (act === 'open') {
      ok = E.openRow(s, a.row);
      if (ok) {
        cue = 'unlock';
        this.scene.sync(s);
        this.scene.focusRow(a.row);
        for (const j of [0, 1, 2]) this.scene.celebrateStage(a.row, j);
        toast(`${PRODUCTS[s.town.menu[a.row]].name} is open!`, 'A new line for your street.', 'good');
      } else toast('Not enough cash yet', `Opening ${PRODUCTS[s.town.menu[a.row]]?.name || 'this line'} costs ${money(E.openCost(s, a.row))}.`, 'warn');
    } else if (act === 'recipe') { ok = E.buyRecipe(s, a.row); cue = 'complete'; if (ok) this.scene.celebrateStage(a.row, 2); }
    else if (act === 'ad') { ok = E.buyAd(s); cue = 'complete'; }
    else if (act === 'lot') { ok = E.buildLot(s, a.lot, a.id); cue = 'complete'; }
    else if (act === 'lot-up') ok = E.upgradeLot(s, a.lot);
    else if (act === 'clear-lot') E.clearLot(s, a.lot);
    else if (act === 'hire') { ok = E.hire(s, a.id); cue = 'unlock'; if (ok) toast(`${CREW[a.id].name} joined the crew`, CREW[a.id].bio, 'good'); }
    else if (act === 'train') { ok = E.train(s, a.id); cue = 'complete'; }
    else if (act === 'assign') ok = E.assign(s, a.id, a.row);
    else if (act === 'auto') E.autoAssign(s);
    else if (act === 'skill') {
      const res = E.useSkill(s, a.id);
      ok = !!res;
      cue = 'order';
      if (res) {
        this.scene.celebrateStage(res.row, 1);
        if (res.cash) toast(`${CREW[a.id].name}’s payday`, `+${money(res.cash)}`, 'good');
      }
    } else if (act === 'golden') {
      const res = E.greetGolden(s);
      ok = !!res;
      cue = 'unlock';
      if (res) {
        this.scene.celebrateTown();
        toast('Golden guest', res.cash ? `Left a tip of ${money(res.cash)}` : res.tokens ? `Gave you ${res.tokens} spoons` : `Everyone is talking: income ×${res.buff} for ${res.t} s`, 'good');
      }
    } else if (act === 'answer') { ok = this.answer(a.id); cue = 'good'; }
    else if (act === 'contract') ok = E.acceptContract(s, a.k);
    else if (act === 'drop') E.dropContract(s);
    else if (act === 'cook') { ok = E.startCook(s); cue = 'unlock'; }
    else if (act === 'cook-auto') { ok = E.startCook(s, true); cue = 'unlock'; }
    else if (act === 'bond') {
      const text = E.readBond(s, a.id);
      ok = !!text;
      cue = 'order';
      if (text) openDialog({ title: CREW[a.id].name, body: `<div class="em-letter"><span class="em-face big">${face(a.id)}</span><p>${escapeHtml(text)}</p><p><b>+3 spoons</b></p></div>`, actions: [{ label: 'Back to work', kind: 'primary', autofocus: true }] });
    }
    else if (act === 'daily') { ok = !!E.claimDaily(s, this.today()); cue = 'order'; }
    else if (act === 'perk') { ok = E.buyPerk(s, a.id); cue = 'unlock'; }
    else if (act === 'foreman') s.foreman = !!a.on;
    else if (act === 'move-to') { this.move(a.k); return; }
    this.audio.cue(ok ? cue : 'error');
    this.scene?.sync(s);
    this.ui.refresh();
    if (ok && act !== 'tap') this.ctrl.saveSoon();
  }

  answer(which) {
    const out = E.answerDilemma(this.s, which);
    if (!out) return false;
    const words = out.map((o) => {
      if (o.gamble != null) return o.gamble ? `It paid off: +${money(o.cash)}` : `No luck: −${money(-o.cash)}`;
      if (o.cash) return `${o.cash > 0 ? '+' : '−'}${money(Math.abs(o.cash))}`;
      if (o.tokens) return `+${o.tokens} spoon${o.tokens === 1 ? '' : 's'}`;
      if (o.buff) return `income ×${o.buff} for ${o.t} s`;
      if (o.trend) return `${TAGS[o.trend].name} is in fashion`;
      return o.skills ? 'all crew skills are ready' : '';
    }).filter(Boolean);
    if (words.length) toast('Decision made', words.join(' · '), 'good');
    return true;
  }

  move(k) {
    const res = E.moveTown(this.s, k);
    if (!res) { this.audio.cue('error'); return; }
    this.scene.setTown(this.s);
    this.ui.tab = 'empire';
    this.ui.render();
    this.scene.celebrateTown();
    this.audio.cue('unlock');
    this.music.setPlace(res.town.biome, res.town.n + 1);
    toast(`Welcome to ${res.town.name}`, `+${fmt(res.stars)} stars to spend on perks`, 'good');
    this.ctrl.saveNow();
  }
}
