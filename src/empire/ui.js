// DOM interface for the endless tycoon. render*() builds structure when something changes shape;
// refresh() only updates text, bars and disabled states, so buttons stay stable under the finger.
import { escapeHtml as esc, icon, openDialog, confirmAction } from '../ui/dom.js';
import {
  PRODUCTS, TAGS, STAGES, STAGE_VERB, SUPPORT, CREW, SKILLS, PERKS, BIOMES, TRAITS, DILEMMAS, TROPHIES, BAL, ROWS, LINE_RULES,
} from './data.js';
import { TOWN_EVENTS } from './events.js';
import * as E from './sim.js';
import { fmt, money, clock } from './format.js';
import { productIcon, face, SPOON, STAR, TABS, PLUS, SUPPORT_ICON } from './art.js';

const TAB_NAMES = { lines: 'Lines', boosts: 'Boosts', crew: 'Crew', deals: 'Deals', empire: 'Empire' };
const tagChip = (tag, extra = '') => `<span class="em-tag" style="--tag:${TAGS[tag].color}">${TAGS[tag].name}${extra}</span>`;
const pct = v => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
const hexColor = n => `#${n.toString(16).padStart(6, '0')}`;

export function questText(s, q) {
  const line = q.row != null ? PRODUCTS[s.town.menu[q.row]] : null;
  if (q.text) return q.text;
  switch (q.kind) {
    case 'level': return `Bring the ${line[STAGES[q.stage]]} to level ${q.need}`;
    case 'open': return `Open ${q.need} product lines`;
    case 'crew': return 'Hire your first crew member';
    case 'lots': return 'Build something on an empty lot';
    case 'recipe': return `Improve the ${line.name} recipe`;
    case 'made': return `Serve ${fmt(q.need)} ${line.name}`;
    case 'skills': return `Use crew skills ${q.need === 1 ? 'once' : `${q.need} times`}`;
    case 'contracts': return `Finish ${q.need === 1 ? 'a contract' : `${q.need} contracts`}`;
    case 'cookoffs': return 'Win a cook-off';
    case 'golden': return `Greet ${q.need} golden guests`;
    default: return 'Keep growing';
  }
}
const QUEST_TAB = { level: 'lines', open: 'lines', taps: 'lines', made: 'lines', crew: 'crew', skills: 'crew', lots: 'boosts', recipe: 'boosts', contracts: 'deals', cookoffs: 'deals' };

export class EmpireUI {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.tab = 'lines';
    this.key = '';
    root.innerHTML = `
      <div class="em-world" data-world></div>
      <div class="em-tags" data-tags></div>
      <div class="em-floats" data-floats aria-hidden="true"></div>
      <header class="em-top">
        <button class="em-icon" data-act="home" title="Main menu" aria-label="Main menu">${icon('home')}</button>
        <div class="em-cash"><b data-t="cash"></b><small><span data-t="income"></span><i class="em-buff" data-t="buff"></i></small></div>
        <div class="em-coin" title="Golden spoons hire and train crew">${SPOON}<b data-t="tokens"></b></div>
        <div class="em-coin" title="Stars buy permanent perks">${STAR}<b data-t="stars"></b></div>
        <button class="em-goal" data-act="tab" data-tab="empire" aria-label="Town goal">
          <span class="em-goal-t"><b data-t="town"></b><span data-t="goal"></span></span><span class="em-bar"><i data-w="goal"></i></span>
        </button>
        <button class="em-icon" data-act="settings" title="Settings" aria-label="Settings">${icon('settings')}</button>
      </header>
      <aside class="em-side">
        <div class="em-trend" data-trend></div>
        <div class="em-quests" data-quests></div>
      </aside>
      <div class="em-alerts" data-alerts aria-live="polite"></div>
      <div class="em-skills" data-skills aria-label="Crew skills"></div>
      <section class="em-panel" aria-label="Management">
        <nav class="em-tabs">${Object.keys(TABS).map(t => `<button data-act="tab" data-tab="${t}">${TABS[t]}<span>${TAB_NAMES[t]}</span><i class="em-dot" hidden></i></button>`).join('')}</nav>
        <div class="em-body" data-body></div>
      </section>`;
    this.$ = name => root.querySelector(`[data-${name}]`);
    this.texts = Object.fromEntries([...root.querySelectorAll('[data-t]')].map(el => [el.dataset.t, el]));
    this.world = this.$('world');
    this.floats = 0;
    root.addEventListener('click', e => this.click(e));
    this.installHold();
  }

  // ---- input

  installHold() {
    let timer = null;
    const stop = () => { clearTimeout(timer); timer = null; };
    this.root.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-hold]');
      if (!b || e.button) return;
      this.held = false;
      const again = () => {
        if (!b.isConnected || b.disabled) return stop();
        this.held = true;
        this.run(b);
        timer = setTimeout(again, 90);
      };
      timer = setTimeout(again, 420);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) this.root.addEventListener(ev, stop);
    this.stopHold = stop;
  }
  click(e) {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    if (this.held && b.dataset.hold != null) { this.held = false; return; }
    this.run(b);
  }
  run(b) {
    const { act, row, stage, lot, id, tab, k } = b.dataset;
    const app = this.app;
    if (act === 'tab') this.open(tab);
    else if (act === 'quest') { const q = app.s.quests[+k]; if (q) { this.open(QUEST_TAB[q.kind] || 'lines'); if (q.row != null) { app.scene?.focusRow(q.row); this.reveal(q.row); } } }
    else if (act === 'mode') { app.s.buyMode = { 1: 1, 10: 10 }[b.dataset.mode] || b.dataset.mode; this.refresh(); }
    else if (act === 'pick-lot') this.lotDialog(+lot);
    else if (act === 'crew-pick') this.crewDialog(+row);
    else if (act === 'rule') { const p = PRODUCTS[app.s.town.menu[+row]]; openDialog({ title: `${TAGS[p.tag].name}: how it works`, body: `<p>${LINE_RULES[p.tag].help}</p>`, actions: [{ label: 'Got it', kind: 'primary', autofocus: true }] }); }
    else if (act === 'move') this.moveDialog();
    else app.action(act, { row: row == null ? null : +row, stage: stage == null ? null : +stage, lot: lot == null ? null : +lot, id, k: k == null ? null : +k, on: b.checked });
  }
  open(tab) {
    if (this.tab !== tab) { this.tab = tab; this.$('body').scrollTop = 0; }
    this.render();
  }
  reveal(row) {
    const card = this.$('body').querySelector(`[data-line="${row}"]`);
    if (!card) return;
    card.scrollIntoView({ block: 'nearest', behavior: this.app.quiet() ? 'auto' : 'smooth' });
    card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
  }

  // ---- structure

  structureKey() {
    const s = this.app.s;
    const base = `${this.tab}|${s.town.n}|${s.rows.map(r => `${+r.open}${r.crew || ''}`)}|${Object.keys(s.crew)}`;
    if (this.tab === 'boosts') return `${base}|${s.lots.map(l => l?.type || '-')}`;
    if (this.tab === 'crew') return `${base}|${Object.keys(s.crew).map(id => +E.bondWaiting(s, id))}`;
    if (this.tab === 'deals') return `${base}|${!!s.contract}|${s.contractOffers.map(o => `${o.row}:${o.qty}`)}|${!!s.cook.active}|${s.cook.level}|${s.daily}`;
    if (this.tab === 'empire') return `${base}|${JSON.stringify(s.perks)}|${JSON.stringify(s.trophies)}|${s.branches.length}|${E.canMove(s)}|${s.foreman}`;
    return base;
  }
  render() {
    const s = this.app.s;
    this.key = this.structureKey();
    this.root.querySelectorAll('.em-tabs button').forEach((b) => {
      const on = b.dataset.tab === this.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-current', on ? 'true' : 'false');
    });
    const body = this.$('body');
    const top = body.scrollTop;
    const focused = body.contains(document.activeElement) ? JSON.stringify({ ...document.activeElement.dataset }) : null;
    body.innerHTML = this[`${this.tab}Html`](s);
    body.scrollTop = top;
    if (focused) [...body.querySelectorAll('[data-act]')].find(b => JSON.stringify({ ...b.dataset }) === focused)?.focus({ preventScroll: true });
    this.refresh();
  }

  linesHtml(s) {
    const next = E.nextRow(s);
    return `
      <div class="em-modes" role="group" aria-label="How many levels to buy">${[[1, '×1'], [10, '×10'], ['next', 'To next ×2'], ['max', 'Max']].map(([m, t]) => `<button data-act="mode" data-mode="${m}">${t}</button>`).join('')}</div>
      ${s.rows.map((r, i) => {
    const p = PRODUCTS[s.town.menu[i]];
    if (!r.open) {
      if (i > next + 1) return '';
      return `<article class="em-line closed" data-line="${i}"><span class="em-pic">${productIcon(s.town.menu[i])}</span><div class="em-name"><b>${p.name}</b>${tagChip(p.tag)}</div>
        ${i === next ? `<button class="em-buy" data-act="open" data-row="${i}"><small>Open</small><b data-cost="open-${i}"></b></button>` : '<small class="em-muted">Opens later</small>'}</article>`;
    }
    return `<article class="em-line" data-line="${i}">
        <div class="em-line-top">
          <button class="em-pic" data-act="tap" data-row="${i}" title="Serve by hand" aria-label="Serve ${p.name} by hand">${productIcon(s.town.menu[i])}</button>
          <div class="em-name"><b>${p.name}</b><span>${tagChip(p.tag)}<em data-mood="${i}"></em></span></div>
          <div class="em-inc"><b data-inc="${i}"></b><small data-made="${i}"></small></div>
          <button class="em-who ${r.crew ? '' : 'empty'}" data-act="crew-pick" data-row="${i}" aria-label="${r.crew ? `${CREW[r.crew].name} works here. Change` : 'Assign crew'}" title="${r.crew ? CREW[r.crew].name : 'Assign crew'}">${r.crew ? face(r.crew) : PLUS}</button>
        </div>
        <button class="em-rule" data-act="rule" data-row="${i}" data-rule="${i}"><i></i><span></span></button>
        <div class="em-steps">${STAGES.map((st, j) => `<button data-hold data-act="stage" data-row="${i}" data-stage="${j}" data-step="${i}-${j}" title="${p[st]}">
          <span class="em-step-n">${STAGE_VERB[j]} <i data-lv></i></span><span class="em-rate" data-rate></span><span class="em-bar"><i data-bar></i></span><span class="em-cost" data-c></span></button>`).join('')}</div>
      </article>`;
  }).join('')}`;
  }

  boostsHtml(s) {
    return `
      <h3>Recipes <small>each upgrade pays ×${BAL.recipeMult} for that line</small></h3>
      ${s.rows.map((r, i) => (r.open ? `<div class="em-item"><span class="em-pic sm">${productIcon(s.town.menu[i])}</span><div><b>${PRODUCTS[s.town.menu[i]].name}</b><small data-recipe="${i}"></small></div><button class="em-buy" data-hold data-act="recipe" data-row="${i}"><b data-cost="recipe-${i}"></b></button></div>` : '')).join('')}
      <div class="em-item"><span class="em-pic sm">${SUPPORT_ICON.billboard}</span><div><b>Town advertising</b><small data-ads></small></div><button class="em-buy" data-hold data-act="ad"><b data-cost="ad"></b></button></div>
      <h3>Building lots <small>each lot helps the two lines beside it</small></h3>
      ${s.lots.map((l, k) => {
    if (!E.lotOpen(s, k)) return '';
    const near = `${PRODUCTS[s.town.menu[k]].name} + ${PRODUCTS[s.town.menu[k + 1]].name}`;
    return l ? `<div class="em-item"><span class="em-pic sm">${SUPPORT_ICON[l.type]}</span><div><b>${SUPPORT[l.type].name}</b><small>${near}</small><small data-lotinfo="${k}"></small></div><button class="em-x" data-act="clear-lot" data-lot="${k}" title="Remove for a full refund" aria-label="Remove ${SUPPORT[l.type].name}">${icon('trash')}</button><button class="em-buy" data-hold data-act="lot-up" data-lot="${k}"><b data-cost="lot-${k}"></b></button></div>`
      : `<div class="em-item free"><span class="em-pic sm">${PLUS}</span><div><b>Empty lot</b><small>${near}</small></div><button class="em-buy" data-act="pick-lot" data-lot="${k}"><small>Build</small><b data-cost="lot-${k}"></b></button></div>`;
  }).join('') || '<p class="em-note">Open a second product line to get your first building lot.</p>'}`;
  }

  crewHtml(s) {
    const mine = Object.keys(s.crew);
    const rest = Object.keys(CREW).filter(id => !s.crew[id]);
    const info = id => `<b>${CREW[id].name}</b>${tagChip(CREW[id].tag, ' ×1.5')}<small>${SKILLS[CREW[id].skill].name}: ${SKILLS[CREW[id].skill].desc}</small>`;
    return `
      <p class="em-note">Each line can have one crew member, who speeds up all three steps. They work best with their favourite food, so follow the trends and move them around.</p>
      ${mine.length > 1 ? '<button class="btn btn-sm" data-act="auto">Assign best fit</button>' : ''}
      ${mine.map((id) => {
    const row = s.rows.findIndex(r => r.crew === id);
    return `<div class="em-item crew"><span class="em-face">${face(id)}</span><div>${info(id)}<small class="em-strong" data-crewinfo="${id}">${row >= 0 ? PRODUCTS[s.town.menu[row]].name : 'Resting'}</small>${E.bondWaiting(s, id) ? `<button class="em-story" data-act="bond" data-id="${id}">${CREW[id].name} has a story to tell</button>` : ''}</div><button class="em-buy spoon" data-hold data-act="train" data-id="${id}"><small>Train</small><b data-cost="train-${id}"></b></button></div>`;
  }).join('')}
      ${rest.length ? '<h3>Looking for work</h3>' : ''}
      ${rest.map(id => `<div class="em-item crew"><span class="em-face">${face(id)}</span><div>${info(id)}<small>“${CREW[id].bio}”</small></div><button class="em-buy spoon" data-act="hire" data-id="${id}"><small>Hire</small><b data-cost="hire"></b></button></div>`).join('')}`;
  }

  dealsHtml(s) {
    const c = s.contract;
    const name = r => PRODUCTS[s.town.menu[r]].name;
    return `
      <h3>Cook-off <small>${E.COOK_SECONDS} seconds at the stoves</small></h3>
      <div class="em-card cook">${s.cook.active ? `<b>You vs ${esc(s.cook.active.rival)}</b><span class="em-bar big"><i data-w="cook"></i></span><small data-cook></small><small>Your crew is cooking. They win if the business is strong enough.</small>`
    : `<b>${esc(E.cookRival(s))}</b><small data-cook></small><small>Win: ${E.cookReward(s)} spoons and +10% income in this town</small><button class="btn btn-primary btn-sm" data-act="cook" data-cookbtn>Start cook-off</button><button class="btn btn-quiet btn-sm" data-act="cook-auto" data-autobtn>Let the crew cook</button>`}</div>
      <h3>Contracts <small>that line cooks for the customer, not the shop</small></h3>
      ${c ? `<div class="em-card"><b>${fmt(c.qty)} ${name(c.row)}</b><span class="em-bar big"><i data-w="contract"></i></span><small data-contract></small><button class="btn btn-quiet btn-sm" data-act="drop">Give up</button></div>`
    : s.contractOffers.length ? s.contractOffers.map((o, k) => `<div class="em-item"><span class="em-pic sm">${productIcon(s.town.menu[o.row])}</span><div><b>${fmt(o.qty)} ${name(o.row)}</b><small>${o.level} · ${clock(o.limit)} · pays ${o.tokens} spoons</small></div><button class="em-buy" data-act="contract" data-k="${k}"><b>Accept</b></button></div>`).join('')
      : '<p class="em-note" data-offers></p>'}
      <h3>Daily gift</h3>
      <div class="em-item"><span class="em-pic sm">${SPOON}</span><div><b>5 golden spoons</b><small>Once a day. Missing a day costs nothing.</small></div><button class="em-buy" data-act="daily" ${s.daily === this.app.today() ? 'disabled' : ''}><b>${s.daily === this.app.today() ? 'Claimed' : 'Claim'}</b></button></div>`;
  }

  empireHtml(s) {
    return `
      <div class="em-card goal"><b>${esc(s.town.name)}</b><small>${BIOMES[s.town.biome].name} · ${TRAITS[s.town.trait].name}: ${TRAITS[s.town.trait].desc}</small><small>Loves ${TAGS[s.town.loved].name.toLowerCase()} (×1.5)${BIOMES[s.town.biome].likes.length ? ` · Good climate for ${BIOMES[s.town.biome].likes.map(x => TAGS[x].name.toLowerCase()).join(' and ')} (×1.3)` : ''}</small>
        <span class="em-bar big"><i data-w="goal2"></i></span><small data-goalinfo></small>
        <button class="btn btn-primary" data-act="move" ${E.canMove(s) ? '' : 'disabled'}>${E.canMove(s) ? 'Choose your next town' : 'Reach the goal to move on'}</button></div>
      <h3>Perks <small>permanent, bought with stars</small></h3>
      ${Object.keys(PERKS).map((id) => {
    const lv = s.perks[id] || 0; const full = lv >= PERKS[id].max;
    return `<div class="em-item"><div><b>${PERKS[id].name}${PERKS[id].max === 1 ? '' : ` <i class="em-lv">Lv ${lv}</i>`}</b><small>${full || PERKS[id].max === 1 ? '' : 'Next level: '}${PERKS[id].desc(full ? lv : lv + 1)}</small></div>${id === 'foreman' && lv ? `<label class="em-switch"><input type="checkbox" data-act="foreman" ${s.foreman ? 'checked' : ''}><span>On</span></label>` : full ? '<small class="em-strong">Complete</small>' : `<button class="em-buy star" data-act="perk" data-id="${id}"><b data-cost="perk-${id}"></b></button>`}</div>`;
  }).join('')}
      <h3>Permanent income <small>×${fmt(E.permanentMult(s))}</small></h3>
      <p class="em-note">Stars ×${fmt(E.starMult(s))} · Past towns ×${E.branchMult(s).toFixed(1)} · Trophies ×${E.trophyMult(s).toFixed(2)} · Fame ×${fmt(E.fameMult(s))}</p>
      <h3>Trophies <small>+2% income each, no last tier</small></h3>
      ${Object.keys(TROPHIES).map(id => `<div class="em-item trophy"><div><b>${TROPHIES[id].name} <i class="em-lv">${s.trophies[id] || 0}</i></b><small data-trophy="${id}"></small><span class="em-bar"><i data-w="tr-${id}"></i></span></div></div>`).join('')}
      <h3>Your towns <small>+10% income each</small></h3>
      ${s.branches.length ? `<div class="em-branches">${s.branches.slice(-30).reverse().map(b => `<span style="--c:${hexColor(BIOMES[b.biome].ground)}"><b>${esc(b.name)}</b><small>${money(b.earned)} · ${clock(b.seconds)}</small></span>`).join('')}</div>` : '<p class="em-note">Finish this town and it becomes the first branch of your empire.</p>'}`;
  }

  // ---- live values

  refresh() {
    const s = this.app.s;
    if (!s) return;
    if (this.key !== this.structureKey()) { this.render(); return; }
    const t = this.texts;
    const set = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
    const width = (name, v) => { const el = this.root.querySelector(`[data-w="${name}"]`); if (el) el.style.width = pct(v); };
    set(t.cash, money(s.cash));
    set(t.income, `${money(E.incomePerSecond(s))}/s`);
    const buff = E.buffMult(s);
    set(t.buff, s.buffs.length ? ` ×${buff.toFixed(1)} · ${clock(Math.max(...s.buffs.map(b => b.t)))}` : '');
    t.buff.classList.toggle('bad', buff < 1);
    set(t.tokens, fmt(s.tokens));
    set(t.stars, fmt(s.stars));
    set(t.town, s.town.name);
    const goal = E.townTarget(s);
    set(t.goal, E.canMove(s) ? 'Ready to move on!' : `${money(s.townEarned)} / ${money(goal)}`);
    // Earnings grow by powers, so the bar shows powers too. A plain ratio would sit at 0% for most of a town.
    const progress = Math.log10(1 + s.townEarned) / Math.log10(1 + goal);
    width('goal', progress); width('goal2', progress);
    this.root.querySelector('.em-goal').classList.toggle('ready', E.canMove(s));
    const cost = (name, value, wallet, show = money) => this.root.querySelectorAll(`[data-cost="${name}"]`).forEach((el) => {
      set(el, show(value));
      const b = el.closest('button');
      if (b) b.disabled = !(value <= wallet);
    });
    this[`${this.tab}Refresh`]?.(s, { set, cost, width });
    this.sideRefresh(s, set);
    this.skillsRefresh(s);
    this.alertsRefresh(s);
    this.dotsRefresh(s);
  }

  linesRefresh(s, { set, cost }) {
    this.root.querySelectorAll('.em-modes button').forEach((b) => { const on = b.dataset.mode === String(s.buyMode); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const next = E.nextRow(s);
    if (next > 0) cost(`open-${next}`, E.openCost(s, next), s.cash);
    s.rows.forEach((r, i) => {
      if (!r.open) return;
      const card = this.root.querySelector(`[data-line="${i}"]`);
      if (!card) return;
      const info = E.rowInfo(s, i);
      set(card.querySelector('[data-inc]'), s.contract?.row === i ? 'On contract' : `${money(info.income)}/s`);
      set(card.querySelector('[data-made]'), `${fmt(info.flow)} × ${money(info.price)}`);
      const mood = card.querySelector('[data-mood]');
      const tag = info.product.tag;
      const label = s.trend.up === tag ? `Trending ×${E.trendMult(s).toFixed(1).replace('.0', '')}` : s.trend.down === tag ? `Out of fashion ×${BAL.outMult}` : '';
      set(mood, label);
      mood.className = s.trend.up === tag ? 'up' : 'down';
      card.classList.toggle('hot', s.trend.up === tag);
      const rule = LINE_RULES[tag]; const box = card.querySelector('[data-rule]');
      const on = info.rule.on;
      set(box.lastElementChild, info.rule.bad ? rule.bad : !on ? rule.off : tag === 'drink' || tag === 'savoury' ? `${rule.on} ×${info.rule.mult.toFixed(2)}` : rule.on);
      box.firstElementChild.style.width = tag === 'fruit' || tag === 'frozen' ? (on ? '100%' : '0') : pct(r.heat);
      box.className = `em-rule${on ? ' on' : ''}${info.rule.bad ? ' bad' : ''}`;
      card.querySelector('.em-pic').classList.toggle('call', tag === 'bake' && on);
      r.lv.forEach((lv, j) => {
        const b = card.querySelector(`[data-step="${i}-${j}"]`);
        const count = E.buyCount(s, i, j);
        const price = E.stageCost(s, i, j, count);
        set(b.querySelector('[data-lv]'), `Lv ${lv}`);
        set(b.querySelector('[data-rate]'), j === info.slow ? `${fmt(info.caps[j])}/s · slowest` : `${fmt(info.caps[j])}/s`);
        const from = E.prevMilestone(lv);
        b.querySelector('[data-bar]').style.width = pct((lv - from) / (E.nextMilestone(lv) - from));
        set(b.querySelector('[data-c]'), `${count > 1 ? `+${count} · ` : ''}${money(price)}`);
        b.classList.toggle('slow', j === info.slow);
        b.classList.toggle('poor', price > s.cash);
        b.setAttribute('aria-disabled', price > s.cash);
      });
    });
  }

  boostsRefresh(s, { set, cost }) {
    s.rows.forEach((r, i) => {
      if (!r.open) return;
      cost(`recipe-${i}`, E.recipeCost(s, i), s.cash);
      set(this.root.querySelector(`[data-recipe="${i}"]`), `Level ${r.recipe} · pays ×${fmt(BAL.recipeMult ** r.recipe)}`);
    });
    cost('ad', E.adCost(s), s.cash);
    set(this.root.querySelector('[data-ads]'), `Level ${s.ads} · the whole town earns ×${fmt(BAL.adMult ** s.ads)}`);
    s.lots.forEach((l, k) => {
      if (!E.lotOpen(s, k)) return;
      cost(`lot-${k}`, E.lotCost(s, k), s.cash);
      if (l) set(this.root.querySelector(`[data-lotinfo="${k}"]`), `Level ${l.lv} · +${Math.round(E.supportStrength(s, l) * 100)}% to ${SUPPORT[l.type].desc.split(' of ')[0]}`);
    });
  }

  crewRefresh(s, { set, cost }) {
    const spoons = v => `${fmt(v)} spoons`;
    cost('hire', E.hireCost(s), s.tokens, spoons);
    for (const id of Object.keys(s.crew)) {
      cost(`train-${id}`, E.trainCost(s, id), s.tokens, spoons);
      const row = s.rows.findIndex(r => r.crew === id);
      const where = row >= 0 ? PRODUCTS[s.town.menu[row]] : null;
      set(this.root.querySelector(`[data-crewinfo="${id}"]`), `Level ${s.crew[id].lv} · ${where ? `${where.name} ×${E.crewStrength(s, id, where.tag).toFixed(2)}` : 'Resting'}`);
    }
  }

  dealsRefresh(s, { set, width }) {
    const a = s.cook.active;
    const line = this.root.querySelector('[data-cook]');
    if (a) { width('cook', a.score / a.target); set(line, `${Math.round(a.score)} of ${a.target} points · ${clock(a.left)} left`); }
    else {
      const power = E.cookStrength(s);
      set(line, `Your plates score ×${power.toFixed(2)}, from your income. ${E.cookRatio(s) >= 1 ? 'Your crew could win this alone.' : power > 0.75 ? 'Good hands can win this.' : 'A tough one. Grow a little first.'}`);
      const auto = this.root.querySelector('[data-autobtn]');
      if (auto) auto.disabled = s.cook.cd > 0 || !!s.contract;
      const b = this.root.querySelector('[data-cookbtn]');
      if (b) { b.disabled = s.cook.cd > 0 || !!s.contract; set(b, s.contract ? 'Finish your contract first' : s.cook.cd > 0 ? `Ready in ${clock(s.cook.cd)}` : 'Start cook-off'); }
    }
    const c = s.contract;
    if (c) { width('contract', c.done / c.qty); set(this.root.querySelector('[data-contract]'), `${fmt(Math.min(c.done, c.qty))} made · ${clock(c.left)} left · pays ${c.tokens} spoons`); }
    else if (!s.contractOffers.length) set(this.root.querySelector('[data-offers]'), `New contracts arrive in ${clock(s.contractTimer)}.`);
    this.root.querySelectorAll('[data-act="contract"]').forEach((b) => { b.disabled = !!s.cook.active; });
  }

  empireRefresh(s, { set, cost, width }) {
    const goal = E.townTarget(s);
    set(this.root.querySelector('[data-goalinfo]'), E.canMove(s)
      ? `Worth ${fmt(E.starsFor(s))} stars now. Staying longer adds a little more.`
      : `Earned ${money(s.townEarned)} of ${money(goal)} here. Finishing pays ${fmt(E.starsAtGoal(s))} stars.`);
    for (const id of Object.keys(PERKS)) cost(`perk-${id}`, E.perkCost(s, id), s.stars, v => `${fmt(v)} stars`);
    for (const [id, tr] of Object.entries(TROPHIES)) {
      const need = Math.ceil(E.trophyNeed(s, id)); const have = E.trophyValue(s, id);
      set(this.root.querySelector(`[data-trophy="${id}"]`), `${tr.money ? money(have) : fmt(have)} of ${tr.money ? money(need) : fmt(need)} ${tr.unit}`);
      width(`tr-${id}`, have / need);
    }
  }

  sideRefresh(s, set) {
    const trend = this.$('trend');
    const key = `${s.trend.up}${s.trend.down}${s.nextTrend.up}`;
    if (trend.dataset.key !== key) {
      trend.dataset.key = key;
      trend.innerHTML = `<div><small>In fashion</small>${tagChip(s.trend.up)}</div><div><small>Out</small>${tagChip(s.trend.down)}</div><div><small>Next in <span data-next></span></small>${tagChip(s.nextTrend.up)}</div>`;
    }
    set(trend.querySelector('[data-next]'), clock(s.trendTimer));
    const box = this.$('quests');
    const qk = `${s.town.n}|${s.quests.map(q => q.id)}`;
    if (box.dataset.key !== qk) {
      box.dataset.key = qk;
      box.innerHTML = s.quests.map((q, k) => `<button data-act="quest" data-k="${k}"><span>${esc(questText(s, q))}</span><span class="em-reward">+${q.tokens}${SPOON}</span><span class="em-bar"><i></i></span></button>`).join('');
    }
    s.quests.forEach((q, k) => { const p = E.questProgress(s, q); const bar = box.children[k]?.querySelector('.em-bar i'); if (bar) bar.style.width = pct(p.have / p.need); });
  }

  skillsRefresh(s) {
    const box = this.$('skills');
    const placed = s.rows.map(r => r.crew).filter(Boolean);
    const key = placed.join();
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.innerHTML = placed.map(id => `<button data-act="skill" data-id="${id}" title="${CREW[id].name}: ${SKILLS[CREW[id].skill].desc}">${face(id)}<b>${SKILLS[CREW[id].skill].name}</b><span></span></button>`).join('');
    }
    placed.forEach((id, k) => {
      const c = s.crew[id]; const b = box.children[k];
      const text = c.active > 0 ? clock(c.active) : c.cd > 0 ? clock(c.cd) : 'Ready';
      b.disabled = c.cd > 0 || c.active > 0;
      b.classList.toggle('live', c.active > 0);
      if (b.lastElementChild.textContent !== text) b.lastElementChild.textContent = text;
    });
  }

  alertsRefresh(s) {
    const box = this.$('alerts');
    const ev = s.event && TOWN_EVENTS[s.event.kind];
    const key = `${!!s.golden}|${s.dilemma ? s.dilemma.index : ''}|${s.cook.active ? 1 : 0}|${ev ? `${s.event.kind}${s.event.row}` : ''}`;
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      const d = s.dilemma && DILEMMAS[s.dilemma.index];
      box.innerHTML = `${s.golden ? `<button class="em-golden" data-act="golden">${STAR}<span>A golden guest is in town. <b>Say hello</b></span></button>` : ''}
        ${s.cook.active?.auto ? '<div class="em-alert cook"><b>Cook-off!</b><span class="em-bar big"><i data-w="cookbar"></i></span><small data-cookmini></small></div>' : ''}
        ${ev ? `<div class="em-alert event ${ev.good ? 'good' : ''}"><p><b>${ev.title}.</b> ${ev.text(PRODUCTS[s.town.menu[s.event.row ?? 0]])}</p><span class="em-bar big"><i data-w="eventbar"></i></span><small data-event></small></div>` : ''}
        ${d ? `<div class="em-alert"><p><b>${esc(d.who)}</b> ${esc(d.text)}</p><div>${['a', 'b'].map(x => `<button class="btn btn-sm ${x === 'a' ? 'btn-primary' : ''}" data-act="answer" data-id="${x}"><span>${esc(d[x].label)}<small>${esc(d[x].hint)}</small></span></button>`).join('')}</div></div>` : ''}`;
    }
    if (ev) { box.querySelector('[data-w="eventbar"]').style.width = pct(s.event.done / s.event.need); box.querySelector('[data-event]').textContent = `${Math.floor(s.event.done)} of ${s.event.need} · ${clock(s.event.left)} · ${ev.effect}`; }
    const a = s.cook.active;
    if (a) { const bar = box.querySelector('[data-w="cookbar"]'); if (bar) bar.style.width = pct(a.score / a.target); const m = box.querySelector('[data-cookmini]'); if (m) m.textContent = `${pct(a.score / a.target)} of ${a.rival} · ${clock(a.left)}`; }
  }

  dotsRefresh(s) {
    const crewIds = Object.keys(s.crew);
    const dots = {
      lines: E.nextRow(s) > 0 && E.openCost(s, E.nextRow(s)) <= s.cash,
      boosts: E.adCost(s) <= s.cash || s.rows.some((r, i) => r.open && E.recipeCost(s, i) <= s.cash) || s.lots.some((l, k) => !l && E.lotOpen(s, k) && E.lotCost(s, k) <= s.cash),
      crew: crewIds.some(id => E.bondWaiting(s, id)) || (crewIds.length < Object.keys(CREW).length && crewIds.length < ROWS && E.hireCost(s) <= s.tokens) || crewIds.some(id => s.rows.some(r => r.crew === id) && E.trainCost(s, id) <= s.tokens),
      deals: s.daily !== this.app.today() || (!s.contract && s.contractOffers.length > 0),
      empire: E.canMove(s) || Object.keys(PERKS).some(id => (s.perks[id] || 0) < PERKS[id].max && E.perkCost(s, id) <= s.stars),
    };
    this.root.querySelectorAll('.em-tabs button').forEach((b) => { b.querySelector('.em-dot').hidden = !dots[b.dataset.tab]; });
  }

  // Name plates that float over the 3D buildings.
  placeTags(scene) {
    const s = this.app.s;
    const box = this.$('tags');
    const next = E.nextRow(s);
    const key = `${s.town.n}|${s.rows.map(r => +r.open)}|${s.lots.map((l, k) => (E.lotOpen(s, k) && !l ? 1 : 0))}`;
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.innerHTML = s.rows.map((r, i) => (r.open ? `<span class="em-plate" data-p="row-${i}"><b>${PRODUCTS[s.town.menu[i]].name}</b><i></i></span>`
        : i === next ? `<button class="em-plate open" data-act="open" data-row="${i}" data-p="plot-${i}"><b>Open ${PRODUCTS[s.town.menu[i]].name}</b><i></i></button>` : '')).join('')
        + s.lots.map((l, k) => (!l && E.lotOpen(s, k) ? `<button class="em-plate lot" data-act="pick-lot" data-lot="${k}" data-p="lot-${k}">${PLUS}<b>Build</b></button>` : '')).join('');
    }
    const { w, h } = scene.size; const { right, bottom } = scene.inset;
    for (const el of box.children) {
      const [kind, n] = el.dataset.p.split('-');
      const at = kind === 'lot' ? scene.lotAnchor(+n) : scene.rowAnchor(+n, kind === 'plot' ? 'plot' : 'shop');
      const show = at && at.x > 20 && at.x < w - right - 10 && at.y > 62 && at.y < h - bottom - 14;
      el.style.visibility = show ? 'visible' : 'hidden';
      if (!show) continue;
      el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
      if (kind === 'lot') continue;
      const text = kind === 'plot' ? money(E.openCost(s, +n)) : s.contract?.row === +n ? 'Contract' : `${money(E.rowInfo(s, +n).income)}/s`;
      const slot = el.lastElementChild;
      if (this.tagTick && slot.textContent !== text) slot.textContent = text;
      if (kind === 'plot') el.classList.toggle('can', E.openCost(s, +n) <= s.cash);
      el.classList.toggle('hot', kind === 'row' && s.trend.up === PRODUCTS[s.town.menu[+n]].tag);
    }
    this.tagTick = false;
  }

  float(x, y, text, kind = '') {
    if (this.floats > 14) return;
    this.floats++;
    const el = document.createElement('span');
    el.className = kind;
    el.textContent = text;
    el.style.left = `${x}px`; el.style.top = `${y}px`;
    this.$('floats').appendChild(el);
    setTimeout(() => { el.remove(); this.floats--; }, 1000);
  }

  // ---- dialogs

  choice(title, intro, cards, onPick) {
    const body = document.createElement('div');
    body.className = 'em-choice';
    body.innerHTML = `<p>${intro}</p>${cards.map((c, k) => `<button data-k="${k}" ${c.disabled ? 'disabled' : ''} style="--c:${c.color || 'var(--paper)'}">${c.html}</button>`).join('')}`;
    const dlg = openDialog({ title, body, wide: true, actions: [{ label: 'Close', kind: 'quiet' }] });
    body.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b || b.disabled) return; dlg.close(true); onPick(+b.dataset.k); });
    return dlg;
  }
  lotDialog(k) {
    const s = this.app.s;
    if (s.lots[k] || !E.lotOpen(s, k)) { this.open('boosts'); return; }
    const price = E.lotCost(s, k);
    const slow = [k, k + 1].map(i => `${PRODUCTS[s.town.menu[i]].name}: slowest step is ${STAGE_VERB[E.rowInfo(s, i).slow].toLowerCase()}`).join(' · ');
    const types = Object.keys(SUPPORT);
    this.choice('What goes on this lot?', `Costs ${money(price)}. ${esc(slow)}. Removing it later refunds everything.`, types.map(t => ({
      disabled: price > s.cash, html: `<span class="em-pic sm">${SUPPORT_ICON[t]}</span><span><b>${SUPPORT[t].name}</b><small>+${Math.round(SUPPORT[t].base * (s.town.trait === 'lots' ? 1.5 : 1) * 100)}% per level to the ${SUPPORT[t].desc}</small></span>`,
    })), n => this.app.action('lot', { lot: k, id: types[n] }));
  }
  crewDialog(row) {
    const s = this.app.s;
    const ids = Object.keys(s.crew);
    if (!ids.length) { this.open('crew'); return; }
    const p = PRODUCTS[s.town.menu[row]];
    this.choice(`Who runs ${p.name}?`, `This line likes ${TAGS[p.tag].name.toLowerCase()} specialists. Choosing someone who is busy swaps the two.`, ids.map((id) => {
      const at = s.rows.findIndex(r => r.crew === id);
      return { html: `<span class="em-face">${face(id)}</span><span><b>${CREW[id].name}</b> ${tagChip(CREW[id].tag)}<small>×${E.crewStrength(s, id, p.tag).toFixed(2)} here · ${at === row ? 'working here now' : at >= 0 ? `now at ${PRODUCTS[s.town.menu[at]].name}` : 'resting'}</small></span>` };
    }), n => this.app.action('assign', { id: ids[n], row }));
  }
  moveDialog() {
    const s = this.app.s;
    if (!E.canMove(s)) return;
    const offers = E.townOffers(s);
    this.choice('Where next?', `${esc(s.town.name)} becomes a branch: +10% income forever, plus <b>${fmt(E.starsFor(s))} stars</b>. You keep crew, spoons, stars, perks and trophies. Cash, lines and buildings start fresh.`, offers.map(o => ({
      color: hexColor(BIOMES[o.biome].ground),
      html: `<span class="em-town"><b>${esc(o.name)}</b> <small>${BIOMES[o.biome].name}${BIOMES[o.biome].likes.length ? `: ${BIOMES[o.biome].likes.map(x => TAGS[x].name.toLowerCase()).join(' and ')} ×1.3` : ''}</small><small><b>${TRAITS[o.trait].name}.</b> ${TRAITS[o.trait].desc}</small><small>Loves ${tagChip(o.loved)} ×1.5</small><small>${o.menu.map(id => PRODUCTS[id].name).join(', ')}</small></span>`,
    })), async (n) => {
      const ok = await confirmAction({ title: `Move to ${offers[n].name}?`, message: `<p>You collect ${fmt(E.starsFor(s))} stars and start a new shop street in ${esc(offers[n].name)}.</p>`, confirmLabel: 'Move there' });
      if (ok) this.app.action('move-to', { k: n });
    });
  }
}
