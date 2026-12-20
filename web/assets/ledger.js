/* 帳本（分帳），v32。
   - 透過 window.TS_ED 使用編輯器的資料與工具；畫面由編輯器的 render() 帶動。
   - 資料只從 split_get 讀（只有成員拿得到）；每人餘額與建議轉帳是資料庫算好的，這裡只負責顯示。
   - 系統只記錄與計算，不經手任何款項。 */
(function () {
const ED = window.TS_ED, T = window.TS_I18N_LEDGER;
if (!ED || !T) return;
const $ = id => document.getElementById(id), esc = ED.esc, ic = ED.ic, money = ED.money;
const tl = k => T[ED.lang()][k];
const te = k => window.TS_I18N_EDITOR[ED.lang()][k];
let view = 'trip', sub = 'list', L = null, sig = '', quota = null, fPerson = '', fCur = '', F = null, nameFor = null, upgradeTried = false, payWhat = '';

const on = () => !!(L && L.enabled);
const full = () => on() && L.tier === 'full';
const role = () => ED.role();
const visible = () => !!(ED.data() && ED.data().role && L && (L.enabled || L.available));
const P = id => (L.people || []).find(p => p.id === id);
const me = () => (L.people || []).find(p => p.me);
const pname = (p, plain) => !p ? '?' : p.label != null ? p.label + (plain ? '' : tl('guestTag')) : p.gone ? tl('gone') : (p.name || '?') + (p.me && !plain ? tl('meTag') : '');
const active = () => (L.people || []).filter(p => !p.gone);
const itemOf = id => ED.items().find(i => i.id === id);
const canEditExp = e => role() === 'owner' || role() === 'editor' || (role() === 'viewer' && e.mine);
const md = s => { const d = ED.parse(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
const num = s => String(s == null ? '' : s).replace(/[,\s]/g, '');
const minorOf = (s, cur) => { const v = num(s); return v === '' ? null : ED.toMinor(v, cur); };
const fullAccountOwner = () => role() === 'owner' && !ED.data().is_anonymous;

/* ---------- 讀取 ---------- */
async function refresh() {
  const d = ED.data();
  let next = null;
  if (d && d.role && ED.session()) { try { next = await ED.rpc('split_get', { p_trip: ED.tripId }); } catch (e) { next = null; } }
  if (next && fullAccountOwner() && (!next.enabled || next.tier === 'basic') && !quota) { try { quota = await ED.rpc('split_quota'); } catch (e) { quota = null; } }
  // 建立者之後開通了：基本等級的行程自動升成完整
  if (next && next.enabled && next.tier === 'basic' && quota && quota.entitled && !upgradeTried) {
    upgradeTried = true;
    try { const r = await ED.rpc('split_enable', { p_trip: ED.tripId }); if (r && r.changed) next = await ED.rpc('split_get', { p_trip: ED.tripId }); } catch (e) { /* 維持基本等級 */ }
  }
  const s = JSON.stringify([next, quota]), wasOn = on();
  L = next;
  if (s === sig) return;
  sig = s;
  if (!visible()) view = 'trip';
  // 還沒開啟分帳的行程：卡片與側欄不受影響，只補上「行程｜帳本」切換，不重畫整頁
  if (!wasOn && !on()) { paintTabs(); render(); } else ED.render();
}
function paintTabs() {
  const top = $('top'); if (!top) return;
  const old = top.querySelector('.lg-view'), html = tabsHtml();
  if (old) old.outerHTML = html; else if (html) { const h1 = top.querySelector('h1'); if (h1) h1.insertAdjacentHTML('afterend', html); }
}

/* ---------- 編輯器呼叫的片段 ---------- */
function tabsHtml() {
  if (!visible()) return '';
  return `<div class="seg lg-view" role="group" aria-label="${esc(tl('viewLabel'))}"><button data-act="lgView" data-v="trip" aria-pressed="${view === 'trip'}">${tl('viewTrip')}</button><button data-act="lgView" data-v="ledger" aria-pressed="${view === 'ledger'}">${tl('viewLedger')}</button></div>`;
}
function sumText(list) {
  const by = {}; list.forEach(e => { by[e.currency] = (by[e.currency] || 0) + e.amount_minor; });
  return Object.keys(by).map(c => money(by[c], c)).join('、');
}
function cardHtml(i) {
  if (!on() || !ED.data().role || i.kind === 'note') return '';
  const list = L.expenses.filter(e => e.item_id === i.id);
  return `<div class="lg-card">${ic('ti-coins')}<span>${esc(list.length ? tl('cardCount')(list.length, sumText(list)) : tl('cardNone'))}</span><button class="act" data-act="lgAdd" data-item="${i.id}">${ic('ti-plus')}${tl('add')}</button></div>`;
}
const itemLocked = i => on() && L.expenses.some(e => e.item_id === i.id && e.currency === (i.currency || L.base));
function unsettled() {
  const ids = new Set();
  (L.groups || []).forEach(g => g.balances.forEach(b => { if (b.balance !== 0) ids.add(b.p); }));
  return ids.size;
}
function asideHtml() {
  if (!on()) return '';
  return `<p class="meta lg-aside">${ic('ti-coins')}<span>${esc(tl('asideLine')(L.expenses.length, unsettled()))}</span> <button class="lk" data-act="lgView" data-v="ledger">${tl('asideGo')}</button></p>`;
}

/* ---------- 畫面 ---------- */
function render() {
  const show = view === 'ledger' && visible();
  document.body.classList.toggle('ledger-on', show);
  if (!show) return;
  if (!on()) { $('lgTabs').innerHTML = ''; $('lgMain').innerHTML = introHtml(); $('lgAside').innerHTML = `<p class="lg-memo">${esc(tl('memo'))}</p>`; return; }
  const curs = new Set(L.expenses.map(e => e.currency));
  const pending = (L.groups || []).reduce((n, g) => n + g.transfers.length, 0);
  $('lgTabs').innerHTML = `<button class="day" role="tab" aria-selected="${sub === 'list'}" data-act="lgSub" data-s="list"><b>${tl('tabList')}</b></button>
    <button class="day" role="tab" aria-selected="${sub === 'settle'}" data-act="lgSub" data-s="settle"><b>${tl('tabSettle')}</b></button>
    <span class="page mono">${esc(sub === 'list' ? tl('count')(L.expenses.length, curs.size) : tl('settleCount')(pending, L.settlements.length))}</span>`;
  if (sub === 'list') { $('lgMain').innerHTML = listHtml(); $('lgAside').innerHTML = listAside(); }
  else { $('lgMain').innerHTML = settleHtml(); $('lgAside').innerHTML = settleAside(); }
}
const tierChip = () => `<span class="st ${L.tier === 'full' ? 'ok' : 'todo'}">${esc(L.trial ? tl('chipTrial') : L.tier === 'full' ? tl('chipFull') : tl('chipBasic'))}</span>`;

function introHtml() {
  const d = ED.data();
  let body;
  if (role() !== 'owner' || d.is_anonymous) body = `<p>${esc(tl('introOwnerOnly'))}</p>`;
  else if (!L.base) body = `<p>${esc(tl('introNeedCur'))}</p><p class="btns"><button class="bd" data-act="settings">${ic('ti-settings')}${tl('setCur')}</button></p>`;
  else {
    const q = quota || {};
    const line = q.entitled ? tl('enableEnt') : q.left > 0 ? tl('enableTrial')(q.left) : q.basic_free ? tl('enableBasic') : tl('enablePay');
    const can = q.entitled || q.left > 0 || q.basic_free;
    body = `<p class="lg-quota">${esc(line)}</p><p class="btns">${can ? `<button class="bd" data-act="lgEnable">${ic('ti-coins')}${tl('enable')}</button>` : ''}
      ${!q.entitled && !(q.left > 0) ? `<button class="bl" data-act="lgNotify">${ic('ti-bell')}${q.notify ? tl('notified') : tl('notify')}</button>` : ''}</p>`;
  }
  return `<div class="lg-intro"><span class="k">${tl('kicker')}</span><h2>${esc(tl('introTitle'))}</h2><p>${esc(tl('introBody'))}</p>${body}</div>`;
}

function rowHtml(e) {
  const payer = pname(P(e.paid_by)), base = L.base, it = e.item_id ? itemOf(e.item_id) : null;
  const acts = active(), all = e.shares.length === acts.length && acts.every(p => e.shares.some(s => s.p === p.id));
  const who = all || e.shares.length > 3 ? tl('rowMeta')(payer, e.shares.length) : tl('rowOnly')(payer, e.shares.length, e.shares.map(s => pname(P(s.p), true)).join('、'));
  let subTxt, fx = false;
  if (e.currency !== base) {
    if (e.settle_minor != null) { subTxt = tl('actualIn')(money(e.settle_minor, base)); fx = true; }
    else if (e.base_minor != null) subTxt = tl('approx')(money(e.base_minor, base));
    else { subTxt = tl('noRate'); fx = true; }
  } else if (e.split_mode === 'custom') subTxt = tl('custom');
  else subTxt = e.shares.length > 1 ? tl('each')(money(Math.floor(e.amount_minor / e.shares.length), e.currency)) : '';
  return `<button class="lg-row" data-act="lgEdit" data-id="${e.id}"><span><span class="t">${esc(e.title)}</span><span class="m">${esc(who)} · ${esc(it ? tl('rowCard')(it.title) : tl('rowLoose'))}</span></span>
    <span><span class="a">${money(e.amount_minor, e.currency)}</span><span class="s${fx ? ' fx' : ''}">${esc(subTxt)}</span></span></button>`;
}
function listHtml() {
  const tr = ED.data().trip, base = L.base, g0 = (L.groups || []).find(g => g.currency === base), my = me();
  const mine = g0 && my ? g0.balances.find(b => b.p === my.id) : null, bal = mine ? mine.balance : 0;
  const fxBy = {}; L.expenses.forEach(e => { if (e.currency !== base && e.base_minor != null) fxBy[e.currency] = (fxBy[e.currency] || 0) + e.amount_minor; });
  const others = (L.groups || []).filter(g => g.currency !== base).map(g => money(g.total, g.currency));
  const notes = [Object.keys(fxBy).length ? tl('statTotalFx')(Object.keys(fxBy).map(c => money(fxBy[c], c)).join('、')) : '', others.length ? tl('statOther')(others.join('、')) : ''].filter(Boolean).join('；');
  const myCount = my ? L.expenses.filter(e => e.paid_by === my.id).length : 0;
  const list = L.expenses.filter(e => (!fPerson || e.paid_by === fPerson) && (!fCur || e.currency === fCur));
  const days = ED.days(), buckets = { pre: [], post: [] }; days.forEach(d => { buckets[d.id] = []; });
  list.forEach(e => { const d = days.find(x => String(x.date).slice(0, 10) === e.paid_on); if (d) buckets[d.id].push(e); else (e.paid_on < String(tr.start_date).slice(0, 10) ? buckets.pre : buckets.post).push(e); });
  const group = (label, arr) => arr.length ? `<section class="lg-group"><h3>${esc(label)}</h3>${arr.map(rowHtml).join('')}</section>` : '';
  const curs = [...new Set(L.expenses.map(e => e.currency))];
  const payers = (L.people || []).filter(p => L.expenses.some(e => e.paid_by === p.id));
  return `<div class="dh"><div><span class="k">${tl('kicker')}</span> ${tierChip()}<h2>${esc(tl('title'))}</h2><p class="meta">${esc(tl('lead'))}</p></div>
      <div class="acts lg-filters">
        <div><label for="lgFPerson">${tl('fPayer')}</label><select class="sel" id="lgFPerson"><option value="">${tl('allPeople')}</option>${payers.map(p => `<option value="${p.id}"${fPerson === p.id ? ' selected' : ''}>${esc(pname(p, true))}</option>`).join('')}</select></div>
        <div><label for="lgFCur">${tl('fCur')}</label><select class="sel" id="lgFCur"><option value="">${tl('allCur')}</option>${curs.map(c => `<option${fCur === c ? ' selected' : ''}>${c}</option>`).join('')}</select></div>
        <button class="bd" data-act="lgAdd">${ic('ti-plus')}${tl('add')}</button></div></div>
    <div class="lg-stats">
      <div class="lg-stat"><span>${tl('statTotal')}</span><b>${money(g0 ? g0.total : 0, base)}</b><span>${esc(notes)}</span></div>
      <div class="lg-stat"><span>${tl('statPaid')}</span><b>${money(mine ? mine.paid : 0, base)}</b><span>${esc(tl('statPaidN')(myCount))}</span></div>
      <div class="lg-stat ${bal > 0 ? 'pos' : bal < 0 ? 'neg' : ''}" id="lgMyBal"><span>${tl('statBal')}：${bal > 0 ? tl('balPos') : bal < 0 ? tl('balNeg') : tl('balZero')}</span><b>${money(Math.abs(bal), base)}</b><span><button class="lk" data-act="lgSub" data-s="settle">${tl('seeWho')}</button></span></div>
    </div>
    ${role() === 'viewer' ? `<p class="meta lg-viewer">${ic('ti-info-circle')}${esc(tl('viewerNote'))}</p>` : ''}
    ${group(tl('pre')(buckets.pre.length), buckets.pre)}
    ${days.map(d => group(tl('dayGroup')(d.day_index, te('mdw')(ED.parse(d.date)), buckets[d.id].length), buckets[d.id])).join('')}
    ${group(tl('post')(buckets.post.length), buckets.post)}
    ${list.length ? '' : `<p class="lg-empty">${esc(L.expenses.length ? tl('emptyFilter') : tl('empty'))}</p>`}`;
}
const balCell = (v, cur) => v > 0 ? `<span class="lg-pos">${esc(tl('toGet')(money(v, cur)))}</span>` : v < 0 ? `<span class="lg-neg">${esc(tl('toPay')(money(-v, cur)))}</span>` : `<span class="lg-zero">${tl('settled')}</span>`;
const shownBalances = g => g.balances.filter(b => { const p = P(b.p); return b.paid || b.share || b.sent || b.received || (g.currency === L.base && p && !p.gone); });
function balanceBox(g) {
  return `<section class="note"><div class="nh"><h3>${ic('ti-users')}${tl('balTitle')}${g.currency !== L.base ? ` · ${g.currency}` : ''}</h3><span class="cnt">${tl('nPeople')(shownBalances(g).length)}</span></div>
    <div class="nb">${shownBalances(g).map(b => `<div class="lg-bal"><span>${esc(pname(P(b.p)))}</span>${balCell(b.balance, g.currency)}</div>`).join('')}
    <p class="meta">${esc(tl('balNote')(g.currency))}</p>${g.currency === L.base ? `<p class="btns"><button class="lk" data-act="lgSub" data-s="settle">${tl('seeWho')}</button></p>` : ''}</div></section>`;
}
function fxCurrencies() { return [...new Set(L.expenses.filter(e => e.currency !== L.base).map(e => e.currency).concat(Object.keys(L.rates || {})))].sort(); }
function listAside() {
  const groups = L.groups && L.groups.length ? L.groups : [{ currency: L.base, balances: (L.people || []).map(p => ({ p: p.id, paid: 0, share: 0, sent: 0, received: 0, balance: 0 })), transfers: [], total: 0 }];
  const fx = fxCurrencies();
  return groups.map(balanceBox).join('') + `<section class="note"><div class="nh"><h3>${ic('ti-coin')}${tl('rateTitle')}</h3></div><div class="nb">
    ${fx.length ? fx.map(c => `<p class="lg-rateline">${L.rates[c] != null ? esc(tl('rateLine')(c, L.rates[c], L.base)) : `<span class="lg-neg">${esc(tl('rateMissing')(c))}</span>`}</p>`).join('') : `<p class="empty">${esc(tl('rateNone'))}</p>`}
    <p class="meta">${esc(tl('rateAside'))}</p></div></section><p class="lg-memo">${esc(tl('memo'))}</p>`;
}

function settleHtml() {
  const base = L.base, canRate = (role() === 'owner' || role() === 'editor'), fx = fxCurrencies(), my = me();
  const rateRows = fx.map(c => {
    const used = L.expenses.filter(e => e.currency === c && e.settle_minor == null).length, act = L.expenses.filter(e => e.currency === c && e.settle_minor != null).length;
    return `<div class="lg-rate"><label for="lgRate_${c}">${esc(tl('rateLabel')(c))}</label><input class="inp" id="lgRate_${c}" inputmode="decimal" value="${L.rates[c] != null ? L.rates[c] : ''}" ${canRate ? '' : 'disabled'}><span>${base}</span>
      ${canRate ? `<button class="bl" data-act="lgRate" data-c="${c}">${tl('rateSave')}</button>` : ''}<span class="meta">${esc(tl('rateUsed')(used))}${act ? ' · ' + esc(tl('rateActual')(act)) : ''}</span></div>`;
  }).join('');
  const groups = (L.groups || []).map(g => {
    const cur = g.currency, rows = shownBalances(g), done = L.settlements.filter(s => s.currency === cur);
    const sum = k => rows.reduce((n, b) => n + b[k], 0);
    const canMark = x => role() === 'owner' || (my && (x.from === my.id || x.to === my.id));
    return `<section class="lg-sec"><h3>${tl('balTitle')}${cur !== base ? ` · ${esc(tl('groupOther')(cur))}` : ''}</h3>
      <div class="lg-scroll"><table class="lg-table"><thead><tr><th scope="col">${tl('thWho')}</th><th scope="col" class="num">${tl('thPaid')}</th><th scope="col" class="num">${tl('thShare')}</th><th scope="col" class="num">${tl('thMoved')}</th><th scope="col" class="num">${tl('thLeft')}</th></tr></thead><tbody>
        ${rows.map(b => `<tr><th scope="row">${esc(pname(P(b.p)))}</th><td class="num">${money(b.paid, cur)}</td><td class="num">${money(b.share, cur)}</td><td class="num">${[b.sent ? tl('sent')(money(b.sent, cur)) : '', b.received ? tl('received')(money(b.received, cur)) : ''].filter(Boolean).map(esc).join('<br>') || `<span class="meta">${tl('none')}</span>`}</td><td class="num">${balCell(b.balance, cur)}</td></tr>`).join('')}
        <tr class="tot"><th scope="row">${tl('total')}</th><td class="num">${money(sum('paid'), cur)}</td><td class="num">${money(sum('share'), cur)}</td><td class="num">${money(sum('sent'), cur)}</td><td class="num">${money(sum('balance'), cur)}</td></tr></tbody></table></div>
      <p class="meta">${esc(tl('leftNote')(cur))}</p>
      <h3 class="lg-h">${tl('payTitle')}${cur !== base ? ` · ${cur}` : ''}</h3>
      ${g.transfers.map(x => `<div class="lg-pay"><div><span>${esc(pname(P(x.from)))}</span>${ic('ti-arrow-right')}<span>${esc(pname(P(x.to)))}</span><b>${money(x.amount_minor, cur)}</b></div>${canMark(x) ? `<button class="bd" data-act="lgMark" data-from="${x.from}" data-to="${x.to}" data-amt="${x.amount_minor}" data-c="${cur}">${ic('ti-check')}${tl('mark')}</button>` : ''}</div>`).join('') || `<p class="lg-empty">${esc(tl('payNone'))}</p>`}
      ${done.map(x => `<div class="lg-pay done"><div><span>${esc(pname(P(x.from)))}</span>${ic('ti-arrow-right')}<span>${esc(pname(P(x.to)))}</span><b>${money(x.amount_minor, cur)}</b><span class="meta">${esc(tl('marked')(md(x.settled_on), x.by_name))}</span></div>${canMark(x) ? `<button class="bl" data-act="lgUnmark" data-id="${x.id}">${tl('unmark')}</button>` : ''}</div>`).join('')}
      ${done.some(x => x.after_edit) ? `<p class="conflict-note">${ic('ti-alert-triangle')} ${esc(tl('afterEdit'))}</p>` : ''}
      <p class="meta">${esc(tl('payNote')(Math.max(rows.length - 1, 1)))}</p></section>`;
  }).join('');
  return `<div class="dh"><div><span class="k">${tl('kickerSettle')}</span> ${tierChip()}<h2>${esc(tl('titleSettle'))}</h2><p class="meta">${esc(tl('leadSettle')(base))}</p></div>
      <div class="acts"><button class="lk" data-act="lgCopy">${ic('ti-copy')}${tl('copy')}</button><button class="lk" data-act="lgCsv">${ic('ti-download')}${tl('csv')}</button></div></div>
    <section class="lg-box"><h3>${tl('rateTitle')}</h3>${rateRows || `<p class="empty">${esc(tl('rateNone'))}</p>`}<p class="meta">${esc(tl('rateHelp'))}</p></section>
    ${groups || `<p class="lg-empty">${esc(tl('empty'))}</p>`}`;
}
function settleAside() {
  const owner = role() === 'owner', used = id => L.expenses.some(e => e.paid_by === id || e.shares.some(s => s.p === id)) || L.settlements.some(s => s.from === id || s.to === id);
  const roleTxt = p => p.label != null ? tl('roleGuest') : p.gone ? tl('roleGone') : p.role === 'owner' ? tl('roleOwner') : p.role === 'editor' ? tl('roleEditor') : tl('roleViewer');
  return `<section class="note"><div class="nh"><h3>${ic('ti-users')}${tl('peopleTitle')}</h3><span class="cnt">${tl('nPeople')((L.people || []).length)}</span></div><div class="nb">
    ${(L.people || []).map(p => `<div class="lg-bal"><span>${esc(pname(p, p.label != null))}</span><span class="meta">${esc(roleTxt(p))}${owner && p.label != null ? ` <button class="lg-x" data-act="lgGuestRename" data-id="${p.id}" aria-label="${esc(tl('rename'))}：${esc(p.label)}">${ic('ti-pencil')}</button>${used(p.id) ? '' : `<button class="lg-x" data-act="lgGuestRemove" data-id="${p.id}" aria-label="${esc(tl('remove'))}：${esc(p.label)}">${ic('ti-x')}</button>`}` : ''}</span></div>`).join('')}
    ${owner ? `<p class="btns"><button class="lk" data-act="lgGuestAdd">${ic('ti-plus')}${tl('addGuest')}</button></p><p class="meta">${esc(tl('guestHint'))}</p>` : ''}</div></section>
    <p class="lg-memo">${esc(tl('memoSettle'))}</p>`;
}

/* ---------- 記一筆 ---------- */
const today = () => ED.iso(new Date());
function openForm(e, itemId) {
  const base = L.base, it = itemId ? itemOf(itemId) : null, my = me();
  if (e) {
    F = { id: e.id, title: e.title, cur: e.currency, amount: String(ED.toMajor(e.amount_minor, e.currency)), payer: e.paid_by, date: e.paid_on, mode: e.split_mode, people: new Set(e.shares.map(s => s.p)),
      custom: Object.fromEntries(e.shares.map(s => [s.p, String(ED.toMajor(s.minor, e.currency))])), actual: e.settle_minor != null ? String(ED.toMajor(e.settle_minor, base)) : '', item: e.item_id || '', note: e.note || '', ro: !canEditExp(e), src: e };
  } else {
    const d = it ? ED.days().find(x => x.id === it.day_id) : null, cur = (it && it.currency) || base;
    F = { id: null, title: it ? it.title : '', cur: full() ? cur : base, amount: '', payer: my ? my.id : '', date: d ? String(d.date).slice(0, 10) : today(), mode: 'equal', people: new Set(active().map(p => p.id)), custom: {}, actual: '', item: it ? it.id : '', note: '', ro: false, src: null };
  }
  paintForm();
  $('lgDlg').showModal();
  if (!F.ro) $(F.title ? 'lgAmount' : 'lgTitle').focus();
}
function equalParts() {
  const ids = (L.people || []).map(p => p.id).filter(id => F.people.has(id)), am = minorOf(F.amount, F.cur) || 0, n = ids.length, out = {};
  if (!n) return { ids, out, even: true, each: 0 };
  const each = Math.floor(am / n), rem = am - each * n, first = ids.includes(F.payer) ? F.payer : ids[0];
  ids.forEach(id => { out[id] = each + (id === first ? rem : 0); });
  return { ids, out, even: rem === 0, each };
}
function customLeft() {
  const am = minorOf(F.amount, F.cur) || 0, sum = Object.keys(F.custom).reduce((n, id) => n + (minorOf(F.custom[id], F.cur) || 0), 0);
  return am - sum;
}
function legendText() {
  if (F.mode === 'equal') { const q = equalParts(); return tl('fPeople')(q.ids.length, q.ids.length && q.even && q.each ? money(q.each, F.cur) : ''); }
  const left = customLeft(); return tl('fPeopleCustom')(left > 0 ? tl('leftOver')(money(left, F.cur)) : left < 0 ? tl('tooMuch')(money(-left, F.cur)) : '');
}
function peopleHtml() {
  const q = equalParts(), list = (L.people || []).filter(p => !p.gone || F.people.has(p.id) || F.custom[p.id]);
  return `<legend class="fl" id="lgLegend">${esc(legendText())}</legend>` + list.map(p => {
    if (F.mode === 'equal') { const onp = F.people.has(p.id);
      return `<label class="${onp ? 'on' : ''}"><input type="checkbox" data-p="${p.id}" ${onp ? 'checked' : ''} ${F.ro ? 'disabled' : ''}><span>${esc(pname(p))}</span><span class="amt">${onp ? money(q.out[p.id] || 0, F.cur) : `<span class="meta">${tl('noShare')}</span>`}</span></label>`; }
    return `<label class="on"><span>${esc(pname(p))}</span><input class="inp" inputmode="decimal" data-cp="${p.id}" value="${esc(F.custom[p.id] || '')}" aria-label="${esc(pname(p, true))}" placeholder="0" ${F.ro ? 'disabled' : ''}></label>`;
  }).join('') + (F.mode === 'equal' ? `<p class="hint">${esc(tl('remHint'))}</p>` : '');
}
function hintText() {
  const base = L.base, am = minorOf(F.amount, F.cur);
  if (F.cur === base) return '';
  const r = L.rates[F.cur];
  if (r == null) return tl('hintNoRate')(F.cur);
  if (!am) return tl('rateLine')(F.cur, r, base);
  return tl('hintRate')(money(Math.round(am * r * Math.pow(10, ED.digits(base) - ED.digits(F.cur))), base), F.cur, r, base);
}
function paintForm() {
  const base = L.base, dis = F.ro ? 'disabled' : '', viewer = role() === 'viewer';
  const curs = full() ? [...new Set([base, F.cur].concat(ED.CURRENCIES))] : [base];
  const payers = (L.people || []).filter(p => (!p.gone || p.id === F.payer) && (!viewer || p.me || p.id === F.payer));
  const cards = ED.days().map(d => ED.items().filter(i => i.day_id === d.id && i.kind !== 'note').sort((a, b) => a.sort - b.sort).map(i => `<option value="${i.id}"${F.item === i.id ? ' selected' : ''}>DAY ${d.day_index} · ${esc(i.title)}</option>`).join('')).join('');
  $('lgDlgTitle').textContent = F.id ? tl('dlgEdit') : tl('dlgAdd');
  $('lgBody').innerHTML = `
    <label class="fl" for="lgTitle">${tl('fTitle')}</label><input class="inp" id="lgTitle" maxlength="60" autocomplete="off" value="${esc(F.title)}" ${dis}>
    <div class="row2"><div><label class="fl" for="lgAmount">${tl('fAmount')}</label><input class="inp" id="lgAmount" inputmode="decimal" autocomplete="off" value="${esc(F.amount)}" ${dis}></div>
      <div><label class="fl" for="lgCur">${tl('fCurrency')}</label><select class="sel" id="lgCur" ${dis}>${curs.map(c => `<option${c === F.cur ? ' selected' : ''}>${c}</option>`).join('')}${full() ? '' : `<option value="__pay">＋ ${esc(tl('allCur'))}…</option>`}</select></div></div>
    <p class="hint" id="lgHint">${esc(hintText())}</p>
    <div class="row2"><div><label class="fl" for="lgPayer">${tl('fPaidBy')}</label><select class="sel" id="lgPayer" ${dis}>${payers.map(p => `<option value="${p.id}"${p.id === F.payer ? ' selected' : ''}>${esc(pname(p))}</option>`).join('')}</select></div>
      <div><label class="fl" for="lgDate">${tl('fDate')}</label><input class="inp" type="date" id="lgDate" value="${esc(F.date)}" ${dis}></div></div>
    <span class="fl" id="lgModeLabel">${tl('fMode')}</span>
    <div class="lg-seg2" role="group" aria-labelledby="lgModeLabel"><button type="button" data-act="lgMode" data-m="equal" aria-pressed="${F.mode === 'equal'}" ${dis}>${tl('modeEqual')}</button><button type="button" data-act="lgMode" data-m="custom" aria-pressed="${F.mode === 'custom'}" ${dis}>${tl('modeCustom')}</button></div>
    <fieldset class="lg-people" id="lgPeople">${peopleHtml()}</fieldset>
    ${F.cur !== base && full() ? `<label class="fl" for="lgActual">${esc(tl('fActual')(base))}</label><input class="inp" id="lgActual" inputmode="decimal" autocomplete="off" placeholder="${esc(tl('actualPh'))}" value="${esc(F.actual)}" ${dis}><p class="hint">${esc(tl('actualHint'))}</p>` : ''}
    <div class="row2"><div><label class="fl" for="lgItem">${tl('fCard')}</label><select class="sel" id="lgItem" ${dis}><option value="">${tl('noCard')}</option>${cards}</select></div>
      <div><label class="fl" for="lgNote">${tl('fNote')}</label><input class="inp" id="lgNote" maxlength="200" autocomplete="off" value="${esc(F.note)}" ${dis}></div></div>
    ${F.src ? `<p class="hint">${esc(tl('editedBy')(F.src.created_name || tl('gone'), F.src.updated_name))}</p>` : ''}
    ${viewer && !F.ro ? `<p class="hint">${esc(tl('viewerNote'))}</p>` : ''}
    <p class="err" id="lgErr" role="alert" hidden></p>`;
  $('lgFoot').innerHTML = `${F.id && !F.ro ? `<button type="button" class="btn-danger lg-del" data-act="lgDel">${ic('ti-trash')}${tl('del')}</button>` : ''}
    <button type="button" class="bl" data-act="lgClose">${F.ro ? tl('close') : tl('cancel')}</button>${F.ro ? '' : `<button type="button" class="bd" data-act="lgSave" id="lgSave">${tl('save')}</button>`}`;
}
function onFormInput(ev) {
  if (!F || F.ro) return;
  const el = ev.target, id = el.id;
  if (id === 'lgTitle') F.title = el.value;
  else if (id === 'lgAmount') { F.amount = el.value; $('lgHint').textContent = hintText(); if (F.mode === 'equal') $('lgPeople').innerHTML = peopleHtml(); else $('lgLegend').textContent = legendText(); }
  else if (id === 'lgCur') { if (ev.type !== 'change') return; if (el.value === '__pay') { el.value = F.cur; openPay('currency'); return; } F.cur = el.value; paintForm(); }
  else if (id === 'lgPayer') { F.payer = el.value; if (F.mode === 'equal') $('lgPeople').innerHTML = peopleHtml(); }
  else if (id === 'lgDate') F.date = el.value;
  else if (id === 'lgActual') F.actual = el.value;
  else if (id === 'lgItem') F.item = el.value;
  else if (id === 'lgNote') F.note = el.value;
  else if (el.dataset.p) { if (el.checked) F.people.add(el.dataset.p); else F.people.delete(el.dataset.p); $('lgPeople').innerHTML = peopleHtml(); }
  else if (el.dataset.cp) { F.custom[el.dataset.cp] = el.value; $('lgLegend').textContent = legendText(); }
}
function formErr(msg) { const el = $('lgErr'); el.textContent = msg || ''; el.hidden = !msg; }
async function save() {
  const base = L.base, am = minorOf(F.amount, F.cur);
  if (!F.title.trim()) return formErr(tl('vTitle'));
  if (!am || am <= 0) return formErr(tl('vAmount'));
  const p = { title: F.title.trim(), amount_minor: am, currency: F.cur, paid_by: F.payer, paid_on: F.date || today(), split_mode: F.mode, note: F.note.trim(), item_id: F.item || null };
  if (F.id) p.id = F.id;
  if (F.mode === 'equal') { p.people = [...F.people]; if (!p.people.length) return formErr(tl('vPeople')); }
  else {
    p.shares = Object.keys(F.custom).map(id => ({ p: id, minor: minorOf(F.custom[id], F.cur) || 0 })).filter(s => s.minor > 0);
    if (!p.shares.length) return formErr(tl('vPeople'));
    if (customLeft() !== 0) return formErr(tl('vSum'));
  }
  if (F.cur !== base && num(F.actual)) { p.settle_minor = minorOf(F.actual, base); if (!p.settle_minor || p.settle_minor <= 0) return formErr(tl('vAmount')); }
  formErr(''); $('lgSave').disabled = true;
  try { await ED.write('expense_save', { p_trip: ED.tripId, p }); $('lgDlg').close(); F = null; ED.toast(tl('saved')); }
  catch (e) { const b = $('lgSave'); if (b) b.disabled = false; if (/split_paywall/.test(e.message)) openPay('save'); else formErr(ED.errMsg(e)); }
}

/* ---------- 付費說明、代稱 ---------- */
async function openPay(what) {
  payWhat = what; ED.log('split_paywall_viewed', { what });
  if (fullAccountOwner() && !quota) { try { quota = await ED.rpc('split_quota'); } catch (e) { quota = null; } }
  paintPay(); if (!$('lgPayDlg').open) $('lgPayDlg').showModal();
}
function paintPay() {
  const owner = fullAccountOwner();
  $('lgPayTitle').textContent = tl('payDlgTitle');
  $('lgPayBody').innerHTML = `<p class="lg-paytext">${esc(tl('payBody'))}</p>${owner ? '' : `<p class="hint">${esc(tl('payBodyMember'))}</p>`}`;
  $('lgPayFoot').innerHTML = `${owner ? `<button type="button" class="bd" data-act="lgNotify" id="lgNotifyBtn">${ic('ti-bell')}${quota && quota.notify ? tl('notified') : tl('notify')}</button>` : ''}<button type="button" class="bl" data-act="lgClose">${tl('close')}</button>`;
}
function openName(mode, id) {
  nameFor = { mode, id };
  const p = id ? P(id) : null;
  $('lgNameTitle').textContent = mode === 'add' ? tl('nameAddTitle') : tl('nameEditTitle');
  $('lgNameLabel').textContent = tl('nameLabel'); $('lgNameHint').textContent = tl('nameHint');
  $('lgNameInput').value = p ? p.label : ''; $('lgNameErr').hidden = true;
  $('lgNameFoot').innerHTML = `<button type="button" class="bl" data-act="lgClose">${tl('cancel')}</button><button type="button" class="bd" data-act="lgNameOk">${tl('nameOk')}</button>`;
  $('lgNameDlg').showModal(); $('lgNameInput').focus();
}

/* ---------- 複製結算文字、CSV ---------- */
function summaryText() {
  const tr = ED.data().trip, out = [];
  (L.groups || []).forEach(g => {
    const cur = g.currency;
    out.push(tl('txtTitle')(tr.title, cur), tl('txtTotal')(money(g.total, cur)));
    shownBalances(g).forEach(b => out.push(`${pname(P(b.p), false)} ${b.balance > 0 ? tl('toGet')(money(b.balance, cur)) : b.balance < 0 ? tl('toPay')(money(-b.balance, cur)) : tl('settled')}`));
    if (g.transfers.length) { out.push(tl('txtPay')); g.transfers.forEach(x => out.push(`${pname(P(x.from), false)} → ${pname(P(x.to), false)} ${money(x.amount_minor, cur)}`)); }
    else out.push(tl('txtDone'));
    out.push('');
  });
  out.push(tl('txtFoot'));
  return out.join('\n');
}
function csvText(d) {
  const q = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const maj = (m, c) => m == null ? '' : ED.toMajor(m, c), who = id => { const p = (d.people || []).find(x => x.id === id); return pname(p, true); };
  const rows = [tl('csvHead')];
  d.expenses.forEach(e => rows.push([e.paid_on, e.title, who(e.paid_by), maj(e.amount_minor, e.currency), e.currency, e.currency === d.base ? maj(e.amount_minor, e.currency) : maj(e.base_minor, d.base), d.base,
    e.shares.map(s => `${who(s.p)} ${maj(s.minor, e.currency)}`).join('；'), e.note || '']));
  rows.push([], tl('csvBal'));
  (d.groups || []).forEach(g => g.balances.forEach(b => { if (b.paid || b.share || b.sent || b.received) rows.push([who(b.p), maj(b.paid, g.currency), maj(b.share, g.currency), maj(b.sent, g.currency), maj(b.received, g.currency), maj(b.balance, g.currency), g.currency]); }));
  return '﻿' + rows.map(r => r.map(q).join(',')).join('\r\n');
}
function download(name, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- 動作 ---------- */
const quiet = p => p.then(() => true, () => false);   // ED.write 失敗時自己會提示，這裡只需要知道成不成功
async function act(name, el) {
  const d = el.dataset;
  switch (name) {
    case 'lgView': view = d.v === 'ledger' && visible() ? 'ledger' : 'trip'; ED.render(); if (view === 'ledger') window.scrollTo(0, 0); break;
    case 'lgSub': view = 'ledger'; sub = d.s === 'settle' ? 'settle' : 'list'; ED.render(); window.scrollTo(0, 0); break;
    case 'lgEnable': el.disabled = true; if (await quiet(ED.write('split_enable', { p_trip: ED.tripId }))) { quota = null; ED.toast(tl('enabled')); } else el.disabled = false; break;
    case 'lgAdd': if (on()) openForm(null, d.item || null); break;
    case 'lgEdit': { const e = L.expenses.find(x => x.id === d.id); if (e) openForm(e); break; }
    case 'lgMode': if (d.m === 'custom' && !full()) { openPay('custom'); break; }
      if (d.m === 'custom' && F.mode !== 'custom') { const q = equalParts(); F.custom = {}; q.ids.forEach(id => { F.custom[id] = String(ED.toMajor(q.out[id] || 0, F.cur)); }); }
      F.mode = d.m; paintForm(); break;
    case 'lgSave': await save(); break;
    case 'lgDel': ED.confirmBox(tl('delTitle'), tl('delBody'), tl('delOk'), async () => { if (await quiet(ED.write('expense_delete', { p_id: F.id }))) { $('lgDlg').close(); F = null; ED.toast(tl('deleted')); } }); break;
    case 'lgClose': el.closest('dialog').close(); break;
    case 'lgRate': { if (!full()) { openPay('rate'); break; } const v = num($('lgRate_' + d.c).value); if (v !== '' && !(+v > 0)) { ED.toast(ED.errMsg(new Error('invalid_rate'))); break; }
      if (await quiet(ED.write('fx_rate_set', { p_trip: ED.tripId, p_currency: d.c, p_rate: v === '' ? null : +v }))) ED.toast(tl('rateSaved')); break; }
    case 'lgMark': el.disabled = true; await quiet(ED.write('settlement_mark', { p_trip: ED.tripId, p_from: d.from, p_to: d.to, p_amount_minor: +d.amt, p_currency: d.c })); break;
    case 'lgUnmark': el.disabled = true; await quiet(ED.write('settlement_undo', { p_id: d.id })); break;
    case 'lgCopy': await ED.copyText(summaryText()); ED.toast(tl('copied')); break;
    case 'lgCsv': if (!full()) { openPay('csv'); break; }
      try { const x = await ED.rpc('split_export', { p_trip: ED.tripId }); download(`${ED.data().trip.title}-ledger.csv`, csvText(x)); } catch (e) { if (/split_paywall/.test(e.message)) openPay('csv'); else ED.toast(ED.errMsg(e)); } break;
    case 'lgGuestAdd': if (!full()) openPay('guest'); else openName('add'); break;
    case 'lgGuestRename': openName('rename', d.id); break;
    case 'lgGuestRemove': await quiet(ED.write('participant_remove', { p_id: d.id })); break;
    case 'lgNameOk': { const v = $('lgNameInput').value.trim(), er = $('lgNameErr');
      if (!v) { er.textContent = ED.errMsg(new Error('invalid_alias')); er.hidden = false; break; }
      try { await ED.rpc(nameFor.mode === 'add' ? 'participant_add' : 'participant_rename', nameFor.mode === 'add' ? { p_trip: ED.tripId, p_label: v } : { p_id: nameFor.id, p_label: v }); $('lgNameDlg').close(); refresh(); }
      catch (e) { er.textContent = ED.errMsg(e); er.hidden = false; } break; }
    case 'lgNotify': { if (!quota) break; const want = !quota.notify;
      try { await ED.rpc('split_paid_notify', { p_on: want, p_lang: ED.lang() }); quota.notify = want; sig = ''; if ($('lgPayDlg').open) paintPay(); ED.render(); ED.toast(want ? tl('notified') : tl('notifyOff')); } catch (e) { ED.toast(ED.errMsg(e)); } break; }
    case 'lgPay': openPay(d.what || ''); break;
  }
}
document.addEventListener('input', onFormInputGuard);
document.addEventListener('change', onFormInputGuard);
function onFormInputGuard(ev) {
  const el = ev.target;
  if (el.id === 'lgFPerson') { fPerson = el.value; render(); return; }
  if (el.id === 'lgFCur') { fCur = el.value; render(); return; }
  if (el.closest && el.closest('#lgBody')) onFormInput(ev);
}
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.id === 'lgNameInput') { ev.preventDefault(); act('lgNameOk', ev.target); } });

window.TS_LEDGER = { refresh, render, act, tabsHtml, cardHtml, asideHtml, itemLocked, on, lockedHint: () => tl('lockedHint') };
})();
