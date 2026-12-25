import { openDialog, escapeHtml } from './dom.js';
import {
  ensureTown, xpToNext, storyStatus, dailyProgress, ensureDaily,
  ensureWeekly, weeklyProgress, nextExpansion, canExpand, EXPANSIONS, UNLOCK_NOTES,
} from '../core/town.js';
import { RECIPES, BUILDINGS } from '../data/buildings.js';
import { ITEMS, itemName } from '../data/items.js';
import { itemIcon } from './icons.js';

function bar(have, need) {
  const pct = need > 0 ? Math.round((have / need) * 100) : 100;
  return `<div class="progress-bar" style="margin:4px 0 2px"><i style="width:${pct}%"></i></div>`;
}

function section(title, inner) {
  return `<section style="margin:0 0 14px"><div class="cat" style="margin:0 0 6px">${escapeHtml(title)}</div>${inner}</section>`;
}

function render(ctrl) {
  const profile = ensureTown(ctrl.doc.profile);
  ensureDaily(profile);
  ensureWeekly(profile);
  const s = ctrl.s;
  const lv = profile.townLevel;
  const need = xpToNext(lv);

  let html = section('Town Level', `
    <div style="font-weight:700;font-size:18px">Level ${lv}</div>
    ${bar(profile.xp, need)}<div class="ctx-sub">${profile.xp} / ${need} xp to Level ${lv + 1}</div>
    <div class="ctx-sub">Landmark stage ${profile.landmark} · ${profile.permits} Expansion Permit${profile.permits === 1 ? '' : 's'}</div>`);

  const st = storyStatus(profile);
  html += section('Story', st.done
    ? `<div class="ctx-sub">${escapeHtml(st.text)}</div>`
    : st.locked
      ? `<div style="font-weight:700">${escapeHtml(st.title)}</div><div class="ctx-sub">${escapeHtml(st.text)}</div>`
      : `<div style="font-weight:700">${escapeHtml(st.title)} <span class="ctx-sub">· ${escapeHtml(st.who)} · step ${st.stepNo}/${st.steps}</span></div>
         <div>${escapeHtml(st.text)}</div>${bar(st.have, st.need)}<div class="ctx-sub">${st.have} / ${st.need}</div>`);

  const d = profile.daily;
  const goals = d.goals.map((g, i) => {
    const have = dailyProgress(profile, g);
    const ready = have >= g.target && !g.claimed;
    return `<div class="item-row" style="align-items:center">
      <span class="nm" style="flex:1">${escapeHtml(g.label)}<br><span class="ctx-sub">${have} / ${g.target}</span></span>
      ${g.claimed ? '<span class="fresh chilled">claimed</span>'
        : `<button class="btn btn-sm ${ready ? 'btn-primary' : ''}" data-town="claim" data-index="${i}" ${ready ? '' : 'disabled'}>Claim</button>`}
    </div>`;
  }).join('');
  const allClaimed = d.goals.every(g => g.claimed);
  html += section(`Daily goals · streak ${d.streak} day${d.streak === 1 ? '' : 's'}`, `${goals}
    <div class="ctx-actions"><button class="btn btn-sm ${allClaimed && !d.chestClaimed ? 'btn-primary' : ''}" data-town="chest" ${allClaimed && !d.chestClaimed ? '' : 'disabled'}>${d.chestClaimed ? 'Daily gift claimed' : 'Open the daily gift'}</button></div>
    <div class="ctx-sub">Missing a day only pauses the streak. Every third-day gift adds a permit until all districts are open, then extra coins.</div>`);

  const w = profile.weekly;
  const weeklyGoals = w.goals.map((g, i) => {
    const have = weeklyProgress(profile, g);
    const ready = have >= g.target && !g.claimed;
    return `<div class="item-row" style="align-items:center">
      <span class="nm" style="flex:1">${escapeHtml(g.label)}<br><span class="ctx-sub">${have} / ${g.target}</span></span>
      ${g.claimed ? '<span class="fresh chilled">claimed</span>'
        : `<button class="btn btn-sm ${ready ? 'btn-primary' : ''}" data-town="weekly-claim" data-index="${i}" ${ready ? '' : 'disabled'}>Claim</button>`}
    </div>`;
  }).join('');
  html += section('Weekly goals · resets Monday', `${weeklyGoals}<div class="ctx-sub">Optional rewards; unclaimed goals never reduce Town progress.</div>`);

  const rushTicks = s?.orders?.rushTicks || 0;
  const rushCooldown = s?.orders?.rushCooldownTicks || 0;
  const rushClock = ticks => {
    const seconds = Math.ceil(ticks / 10);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
  const rushStatus = rushTicks > 0
    ? `Rush Hour is active · ${rushClock(rushTicks)} left.`
    : rushCooldown > 0
      ? `The market needs a breather · ready in ${rushClock(rushCooldown)}.`
      : 'Order intervals shrink by 40% for 90 seconds, with a stronger 20-second delivery bonus.';
  const rushDisabled = rushTicks > 0 || rushCooldown > 0;
  html += section('Optional Rush Hour', `<div class="ctx-sub">${rushStatus} Timers pause with production. Orders never expire and never cause a loss.</div>
    <div class="ctx-actions"><button class="btn btn-sm ${rushDisabled ? '' : 'btn-primary'}" data-town="rush" ${rushDisabled ? 'disabled' : ''}>${rushTicks > 0 ? 'Rush Hour in progress' : rushCooldown > 0 ? 'Market resting' : 'Start Rush Hour'}</button></div>`);

  const made = RECIPES.filter(r => profile.recipes[r.id]).length;
  html += section('Recipe book', `<div class="ctx-sub">${made} of ${RECIPES.length} recipes made. Each new recipe pays bonus xp.</div>
    <div class="ctx-actions"><button class="btn btn-sm" data-town="book">Open the recipe book</button></div>`);

  const cur = EXPANSIONS[profile.expansion];
  const next = nextExpansion(profile);
  let land = `<div>${escapeHtml(cur.name)}</div>`;
  if (next) {
    const check = canExpand(profile, s ? s.coins : 0);
    land += `<div class="ctx-sub">Next: ${escapeHtml(next.name)} · Town Level ${next.level} · ${next.coins} coins · ${next.permits} permit${next.permits > 1 ? 's' : ''}</div>
      <div class="ctx-actions"><button class="btn btn-sm ${check.ok ? 'btn-primary' : ''}" data-town="expand" ${check.ok ? '' : 'disabled'}>Expand the town</button></div>
      ${check.ok ? '' : `<div class="ctx-sub">${escapeHtml(check.reason)}</div>`}`;
  } else {
    land += '<div class="ctx-sub">The whole town is open.</div>';
  }
  html += section('Land', land);

  const upcoming = Object.keys(UNLOCK_NOTES).map(Number).filter(n => n > lv).sort((a, b) => a - b).slice(0, 3);
  if (upcoming.length) {
    html += section('Coming up', upcoming.map(n => `<div class="ctx-sub"><b>Level ${n}:</b> ${escapeHtml(UNLOCK_NOTES[n].join(' · '))}</div>`).join(''));
  } else {
    html += section('The Saga Continues', `<div class="ctx-sub">Town Levels and story chapters keep going. New saga goals arrive as you serve more orders.</div>`);
  }
  return html;
}

// Every recipe in the game, with the ones this player has already made filled in.
export function openRecipeBook(rawProfile) {
  const profile = ensureTown(rawProfile);
  const made = RECIPES.filter(r => profile.recipes[r.id]).length;
  const rows = RECIPES.map(r => {
    const count = profile.recipes[r.id] || 0;
    return `<li class="recipe ${count ? 'made' : ''}">
      <span class="recipe-ic">${itemIcon(r.out, ITEMS)}</span>
      <span class="recipe-main"><b>${escapeHtml(itemName(r.out))}</b>
        <span>${escapeHtml(r.inputs.map(itemName).join(' + '))} in the ${escapeHtml(BUILDINGS[r.machine].name)}</span></span>
      <span class="recipe-count">${count ? `Made ${count}×` : 'Not made yet'}</span>
    </li>`;
  }).join('');
  return openDialog({
    title: 'Recipe book',
    wide: true,
    body: `<p>${made} of ${RECIPES.length} recipes made. Making one for the first time pays bonus xp, in the campaign or in town.</p><ul class="recipe-list">${rows}</ul>`,
    actions: [{ label: 'Close', kind: 'primary', autofocus: true }],
  });
}

export function openTownDialog(ctrl) {
  const body = document.createElement('div');
  const paint = () => { body.innerHTML = render(ctrl); };
  paint();
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-town]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.town;
    if (act === 'claim') ctrl.claimDailyGoal(Number(btn.dataset.index));
    else if (act === 'chest') ctrl.claimDailyChest();
    else if (act === 'weekly-claim') ctrl.claimWeeklyGoal(Number(btn.dataset.index));
    else if (act === 'expand') ctrl.expandTown();
    else if (act === 'rush') ctrl.startRushHour();
    else if (act === 'book') openRecipeBook(ctrl.doc.profile);
    paint();
  });
  return openDialog({
    title: 'Mosslight Market',
    body,
    wide: true,
    dismissible: true,
    actions: [{ label: 'Close', kind: 'primary', autofocus: true }],
  });
}
