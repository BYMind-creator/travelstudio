/* Travel Studio 分享連結頁（手帳版型）
   閱讀網址 /t/<行程ID> 會轉到 trip.html?trip=<行程ID>。
   讀取：get_trip。非成員拿到的是資料庫遮蔽後的版本（沒有訂位代碼、付款、實際花費、提醒日、備忘、成員名單），
         所以這一頁不需要、也不應該自己再判斷哪些欄位能不能顯示。
   成員（旅伴）會多看到三樣：小錢包、時間衝突提醒、去了沒的標記。
   這一頁只讀不寫；唯一的寫入是已登入的非成員打開時記一筆 share_opened 事件。 */
(function () {
'use strict';
const TS_TEMPLATE_PHOTO_CREDITS={"https://commons.wikimedia.org/wiki/Special:FilePath/Centum_City%2C_Busan.jpg?width=960":{"id":"photo-1","author":"Chris Yunker","license":"CC BY-SA 2.0","caption":"釜山 Centum City 百貨外觀"},"https://commons.wikimedia.org/wiki/Special:FilePath/Tai_Kwun_from_Hongkong_-_Aug_2023.jpg?width=960":{"id":"photo-2","author":"HGShg","license":"CC BY-SA 4.0","caption":"香港大館建築群"},"https://commons.wikimedia.org/wiki/Special:FilePath/Myeongdong_street.jpg?width=960":{"id":"photo-3","author":"Izzatfikry99","license":"CC BY 4.0","caption":"明洞街景"},"https://commons.wikimedia.org/wiki/Special:FilePath/Ski_slopes_of_YongPyong_Resort%2C_2013-03-10.jpg?width=960":{"id":"photo-4","author":"Kalatpadai","license":"CC0 1.0","caption":"韓國龍平滑雪場（滑雪活動示意，非指定場地）"},"https://commons.wikimedia.org/wiki/Special:FilePath/Mount_Fuji_from_Oishi_Park.jpg?width=960":{"id":"photo-5","author":"Alpsdake","license":"CC BY-SA 4.0","caption":"大石公園望河口湖及富士山"},"https://commons.wikimedia.org/wiki/Special:FilePath/Koami_Shrine%2C_Nihonbashi-Koamich%C5%8D%2C_Tokyo_-_Feb_10%2C_2026.jpg?width=960":{"id":"photo-6","author":"Ken Marshall","license":"CC BY 4.0","caption":"東京小網神社"},"https://commons.wikimedia.org/wiki/Special:FilePath/Exterior_-_Tokyo_Station_Marunouchi_Building_-_DSC09896.JPG?width=960":{"id":"photo-7","author":"Daderot","license":"CC0 1.0","caption":"東京車站丸之內外觀（採買區域示意）"},"https://commons.wikimedia.org/wiki/Special:FilePath/Dotonbori_Street_at_Night.jpg?width=960":{"id":"photo-8","author":"Ethan Doyle White","license":"CC BY-SA 4.0","caption":"大阪道頓堀／心齋橋商圈街景（購物區域示意）"},"https://commons.wikimedia.org/wiki/Special:FilePath/Siam_Paragon_New.jpg?width=960":{"id":"photo-9","author":"TunTunWin","license":"CC BY 2.0","caption":"曼谷 Siam Paragon 外觀"},"https://commons.wikimedia.org/wiki/Special:FilePath/2010-02-18_Angping_Tree_House.jpg?width=960":{"id":"photo-10","author":"eazytraveler","license":"CC BY 2.0","caption":"安平樹屋"},"https://commons.wikimedia.org/wiki/Special:FilePath/Ankara_An%C4%B1tkabir.jpg?width=960":{"id":"photo-11","author":"Gulceacet","license":"CC BY-SA 4.0","caption":"安卡拉國父紀念館"},"https://commons.wikimedia.org/wiki/Special:FilePath/MevlanaMuseum.jpg?width=960":{"id":"photo-12","author":"Niels Elgaard Larsen","license":"CC BY-SA 3.0","caption":"孔亞梅夫拉納博物館"},"https://commons.wikimedia.org/wiki/Special:FilePath/Muhamed_Ali_Mosque.jpg?width=960":{"id":"photo-13","author":"Hesham Ebaid","license":"CC0 1.0","caption":"開羅穆罕默德·阿里清真寺"},"https://commons.wikimedia.org/wiki/Special:FilePath/Unfinished_Obelisk_at_Aswan.JPG?width=960":{"id":"photo-14","author":"Glenn Ashton","license":"CC BY-SA 3.0","caption":"亞斯文未完成的方尖碑"},"https://commons.wikimedia.org/wiki/Special:FilePath/Luxor_Temple_at_night.jpg?width=960":{"id":"photo-15","author":"Sandy Gamal","license":"CC BY-SA 4.0","caption":"路克索神殿夜間石柱"},"https://commons.wikimedia.org/wiki/Special:FilePath/Khan_El-Khalili.jpg?width=960":{"id":"photo-16","author":"Peter Astbury","license":"CC BY 3.0","caption":"開羅哈利利市集"}};
function templatePhotoCredit(url){const c=Object.hasOwn(TS_TEMPLATE_PHOTO_CREDITS,url||'')?TS_TEMPLATE_PHOTO_CREDITS[url]:null;return c?'<small style="display:block;font-size:10px;line-height:1.4;margin:4px 0;overflow-wrap:anywhere"><a href="/photo-credits.html#'+c.id+'" target="_blank" rel="noopener noreferrer">'+esc(c.author+' · '+c.license+' · '+c.caption)+'</a></small>':'';}

const CFG = window.TS_CONFIG, SH = window.TS_SHARE;
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stored = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const lang = stored('ts-lang', (navigator.language || 'zh').toLowerCase().startsWith('zh') ? 'zh' : 'en');
const QS = new URLSearchParams(location.search);
const tripId = QS.get('trip') || '';
const LAYOUT43 = QS.get('layout') === '43';   // 橫式 4:3 手帳頁
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeUrl = u => /^https:\/\/[^\s<>"]+$/i.test(u || '');
const parse = v => { const [y, m, d] = String(v).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const hhmm = s => s ? String(s).slice(0, 5) : '';
const toMin = s => { if (!s) return null; const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };

const T = {
  zh: {
    loading: '讀取行程中…', home: '回首頁',
    forbidden: '這份行程沒有公開，或連結已經失效。', failed: '讀不到這份行程，請稍後再試。',
    date: d => `${d.getMonth() + 1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）`,
    md: d => `${d.getMonth() + 1}/${d.getDate()}`,
    overview: '行程總覽', notes: '重要小紙條', wallet: '小錢包', membersOnly: '只有成員看得到',
    paid: '已付款', unpaid: '尚未支付（預估）', walletNote: '整團金額，都是預估；旅途中記的實際花費另外計算。',
    todoH: n => `還沒訂（${n}）`, bookedH: n => `已訂好（${n}）`, remind: d => `${d} 提醒`, noRemind: '未設提醒', noCode: '沒有代碼',
    conflictLabel: '時間衝突', conflict: (n, a, b) => `DAY ${n}「${a}」和「${b}」的時間太近`,
    went: '去了', skipped: '沒去', visitHint: '出發前一天起，可以在編輯行程裡標記每一站「去了」或「沒去」。',
    more: n => `還有 ${n} 項`, emptyDay: '這一天還沒排行程。',
    modes: { walk: '步行', train: '鐵路／捷運', bus: '公車', taxi: '計程車／叫車', flight: '飛機', boat: '船' },
    leg: (m, n) => (m ? `${m}約 ${n} 分` : `車程約 ${n} 分`), legNote: '車程是 AI 預估的，出發前請用地圖確認。',
    qrWide: '掃描看完整行程', qrNarrow1: '給朋友掃描', qrNarrow2: '一起看這份行程', credit: '以 Travel Studio 製作',
    strip: '你是這份行程的旅伴', edit: '編輯行程', full: '看完整行程', print: '列印／PDF', useTpl: '用這份開始', report: '檢舉這份行程',
    privacy: '隱私權政策', terms: '服務條款', privacyUrl: 'privacy.html', termsUrl: 'terms.html',
    coverAlt: '封面照片', dayAlt: n => `DAY ${n} 照片`, noPhoto: '沒有照片', qrAlt: '這份行程的 QR code',
    periods: ['上午', '下午', '晚上'],
    ls: '橫式 4:3', portrait: '回直式', lsHint: '橫式頁適合電腦、平板、列印或截圖分享；用手機看請把手機轉橫。',
    lsBar: n => `橫式 4:3 手帳頁 · 共 ${n} 頁`, lsDays: (a, b) => a === b ? `DAY ${a}` : `DAY ${a}–${b}`, lsMore: n => `還有 ${n} 項`, lsMoreDays: n => `還有 ${n} 天`, lsMoreNotes: n => `還有 ${n} 則`
  },
  en: {
    loading: 'Loading trip…', home: 'Back to home',
    forbidden: 'This trip is not shared, or the link is no longer valid.', failed: 'Could not load this trip. Please try again later.',
    date: d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'short' }),
    md: d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    overview: 'Overview', notes: 'Important notes', wallet: 'Wallet', membersOnly: 'Members only',
    paid: 'Paid', unpaid: 'Unpaid (est.)', walletNote: 'Whole-group amounts, all estimates. Actual spending is tracked separately.',
    todoH: n => `To book (${n})`, bookedH: n => `Booked (${n})`, remind: d => `Remind ${d}`, noRemind: 'No reminder', noCode: 'No code',
    conflictLabel: 'Time conflict', conflict: (n, a, b) => `DAY ${n}: “${a}” and “${b}” are too close`,
    went: 'Went', skipped: 'Skipped', visitHint: 'From the day before departure, mark each stop as went or skipped in the editor.',
    more: n => `${n} more`, emptyDay: 'Nothing planned for this day yet.',
    modes: { walk: 'Walk', train: 'Train / metro', bus: 'Bus', taxi: 'Taxi / ride-hail', flight: 'Flight', boat: 'Boat' },
    leg: (m, n) => (m ? `${m}, about ${n} min` : `About ${n} min travel`), legNote: 'Travel times are AI estimates. Check them on a map before you go.',
    qrWide: 'Scan to open this trip', qrNarrow1: 'Let a friend scan', qrNarrow2: 'to see this trip', credit: 'Made with Travel Studio',
    strip: 'You are a member of this trip', edit: 'Edit trip', full: 'View full trip', print: 'Print / PDF', useTpl: 'Start with this', report: 'Report this trip',
    privacy: 'Privacy', terms: 'Terms', privacyUrl: 'privacy-en.html', termsUrl: 'terms-en.html',
    coverAlt: 'Cover photo', dayAlt: n => `Photo for day ${n}`, noPhoto: 'No photo', qrAlt: 'QR code for this trip',
    periods: ['Morning', 'Afternoon', 'Evening'],
    ls: 'Landscape 4:3', portrait: 'Portrait view', lsHint: 'Landscape pages suit computers, tablets, printing or screenshots. On a phone, turn it sideways.',
    lsBar: n => `Landscape 4:3 pages · ${n} in total`, lsDays: (a, b) => a === b ? `DAY ${a}` : `DAY ${a}–${b}`, lsMore: n => `${n} more`, lsMoreDays: n => `${n} more days`, lsMoreNotes: n => `${n} more notes`
  }
};
const t = k => T[lang][k];

const svg = (body, size, sw) => `<svg width="${size || 20}" height="${size || 20}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw || 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  check: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="1.5" y="1.5" width="17" height="17" rx="4" stroke="currentColor" stroke-width="1.8"/><path d="M5.5 10.5l3 3 6-7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  note: svg('<path d="M13 20l7-7"/><path d="M13 20v-6a1 1 0 0 1 1-1h6V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h7z"/>'),
  pin: svg('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', 22),
  tack: svg('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>'),
  wallet: svg('<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>', 22),
  lock: svg('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', 13, 2.2),
  users: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>', 18),
  place: svg('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', 32, 1.6),
  food: svg('<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>', 32, 1.6),
  activity: svg('<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>', 32, 1.6),
  lodging: svg('<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>', 32, 1.6),
  transport: svg('<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>', 32, 1.6)
};

function fail(msg) {
  const el = $('tp'); el.removeAttribute('aria-busy');
  el.innerHTML = `<p class="tp-msg">${esc(msg)}<br><a href="index.html">${esc(t('home'))}</a></p>`;
}

/* ---------- 金額與人數（算法與編輯器一致） ---------- */
function partySize(d) {
  const p = d.trip.party_size;
  if (p && /^\d+$/.test(p)) return +p;
  if (p === '7-9') return 8; if (p === '10+') return 10;
  return Math.max(1, (d.members || []).length);
}
function digits(cur) { try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits; } catch (e) { return 2; } }
function money(minor, cur) { return `${cur} ${(minor / Math.pow(10, digits(cur))).toLocaleString('en-US', { maximumFractionDigits: digits(cur) })}`; }

/* ---------- 時間衝突（與編輯器同一套規則：相鄰兩站；中間有交通卡用交通卡的分鐘數，沒有就用這一站自己的車程 extra.leg_min） ---------- */
function conflictsOf(list) {
  const out = []; let prev = null, transport = 0, legs = 0;
  list.forEach(i => {
    if (i.kind === 'transport') { transport += +(i.extra && i.extra.duration) || 0; return; }
    if (i.kind === 'lodging' || i.kind === 'note') return;
    legs += +(i.extra && i.extra.leg_min) || 0;
    if (!i.start_time) return;
    if (prev && prev.end_time) {
      const gap = toMin(i.start_time) - toMin(prev.end_time), need = transport || legs;
      const key = `${hhmm(prev.end_time)}-${hhmm(i.start_time)}-${need}`;
      if ((gap < need || (gap === 0 && need === 0)) && !(i.extra && i.extra.ignore_conflict === key)) out.push({ prev, cur: i });
    }
    prev = i; transport = 0; legs = 0;
  });
  return out;
}
/* ---------- 車程（v35）：寫在站自己的卡片上＝從上一站過來。當天前面有一站才顯示 ---------- */
const LEG_KINDS = ['place', 'food', 'activity', 'lodging'];
function legsOf(list) {
  const out = new Map(); let seen = false;
  list.forEach(i => {
    if (!LEG_KINDS.includes(i.kind)) return;
    const ex = i.extra || {}, m = +ex.leg_min || 0;
    if (seen && m) out.set(i.id, { text: t('leg')(t('modes')[ex.leg_mode] || '', m), est: ex.leg_est === true });
    seen = true;
  });
  return out;
}

/* ---------- 各區塊 ---------- */
function stampHtml(d) {
  const nm = d.place && d.place.name_en ? String(d.place.name_en).toUpperCase() : '';
  if (!nm || nm.length > 14 || !/^[A-Z .'-]+$/.test(nm)) return '';
  return `<div class="tp-stamp" aria-hidden="true"><span>TRAVEL</span><b${nm.length > 6 ? ' class="sm"' : ''}>${esc(nm)}</b><span>${parse(d.trip.start_date).getFullYear()}</span></div>`;
}
function dayTitle(day) {
  const s = (day.subtitle || '').trim();
  if (!s) return esc(t('date')(parse(day.date)));
  const k = s.indexOf('｜');
  return k > 0 ? `<em>${esc(s.slice(0, k))}</em>｜${esc(s.slice(k + 1))}` : esc(s);
}
// 上午 05:00–11:59、下午 12:00–17:59、晚上 18:00–04:59。沒填時間的卡片跟著前一張；第一張有時間的卡片之前的不標時段。
// 整天都沒填時間就不分段。回傳 [{ item, idx, head }]，head 是這張卡片前面要插入的時段標籤（0／1／2）或 null。
function periodOf(s) { const m = toMin(s); return m == null ? null : m < 300 ? 2 : m < 720 ? 0 : m < 1080 ? 1 : 2; }
function withPeriods(list) {
  if (!list.some(i => i.start_time)) return list.map((item, idx) => ({ item, idx, head: null }));
  let cur = null;
  return list.map((item, idx) => {
    const p = periodOf(item.start_time);
    const head = p != null && p !== cur ? p : null;
    if (p != null) cur = p;
    return { item, idx, head };
  });
}
function periodLi(p, hidden) { return `<li class="pd${hidden ? ' more' : ''}">${esc(t('periods')[p])}</li>`; }
function itemLi(i, idx, member, leg) {
  const cls = [i.kind === 'note' ? 'note' : '', idx >= 5 ? 'more' : '', member && i.visit_status === 'skipped' ? 'skip' : ''].filter(Boolean).join(' ');
  const tm = i.start_time ? `<span class="tm">${esc(hhmm(i.start_time))}</span>` : '';
  const vs = !member ? '' : i.visit_status === 'went' ? `<span class="vs">${esc(t('went'))}</span>` : i.visit_status === 'skipped' ? `<span class="vs no">${esc(t('skipped'))}</span>` : '';
  return `<li${cls ? ` class="${cls}"` : ''}><span class="mk">${i.kind === 'note' ? ICON.note : ICON.check}</span><span class="tx">${tm}${esc(i.title)}${leg ? `<span class="lgm">${esc(leg.text)}</span>` : ''}</span>${vs}</li>`;
}
function dayHtml(day, list, member, fullUrl) {
  const n = day.day_index, hasSub = !!(day.subtitle || '').trim();
  const head = `<div class="hd"><span class="tag">DAY ${n}</span><h2>${dayTitle(day)}</h2>${hasSub ? `<span class="dt">${esc(t('date')(parse(day.date)))}</span>` : ''}</div>`;
  if (!list.length) return `<section class="tp-card tp-day">${head}<p class="empty">${esc(t('emptyDay'))}</p></section>`;
  const withPhoto = list.find(i => safeUrl(i.extra && i.extra.photo_url));
  const kind = (list.find(i => i.kind !== 'note') || list[0]).kind;
  const photo = withPhoto
    ? `<img class="ph" src="${esc(withPhoto.extra.photo_url)}" alt="${esc(t('dayAlt')(n))}" data-kind="${esc(kind)}" loading="lazy" referrerpolicy="no-referrer">`
    : `<div class="ph none" role="img" aria-label="${esc(t('noPhoto'))}">${ICON[kind] || ICON.place}</div>`;
  const more = list.length > 5 ? `<p class="tp-more more-wrap"><a href="${esc(fullUrl)}#day=${n}">${esc(t('more')(list.length - 5))}</a></p>` : '';
  const legs = legsOf(list);
  const lis = withPeriods(list).map(({ item, idx, head }) => (head != null ? periodLi(head, idx >= 5) : '') + itemLi(item, idx, member, legs.get(item.id))).join('');
  return `<section class="tp-card tp-day">${head}${photo}${templatePhotoCredit(withPhoto?.extra?.photo_url)}<ul>${lis}</ul>${more}</section>`;
}
function walletHtml(d) {
  const items = d.items, party = partySize(d);
  const base = d.trip.base_currency || (items.find(i => i.currency) || {}).currency || null;
  let est = 0, paid = 0;
  items.forEach(i => {
    if (base && i.currency !== base) return;
    const v = i.est_max_minor != null ? i.est_max_minor : i.est_min_minor;
    if (v != null) est += i.cost_basis === 'group' ? v : v * party;
    if (i.paid_minor) paid += i.paid_minor;
  });
  const todo = items.filter(i => i.booking_status === 'todo').sort((a, b) => String(a.remind_on || '9').localeCompare(String(b.remind_on || '9')));
  const booked = items.filter(i => i.booking_status === 'booked');
  const hasAmt = !!base && (est > 0 || paid > 0);
  if (!hasAmt && !todo.length && !booked.length) return '';
  return `<section class="tp-wallet" aria-label="${esc(t('wallet'))}"><div class="in">
    <div class="hd"><h2>${ICON.wallet}${esc(t('wallet'))}</h2><span class="tp-lock">${ICON.lock}${esc(t('membersOnly'))}</span></div>
    ${hasAmt ? `<div class="amt"><div><span>${esc(t('paid'))}</span><b>${esc(money(paid, base))}</b></div><div><span>${esc(t('unpaid'))}</span><b>${esc(money(Math.max(0, est - paid), base))}</b></div></div>` : ''}
    ${todo.length ? `<div><h3 class="todo">${esc(t('todoH')(todo.length))}</h3><ul>${todo.map(i => `<li><span>${esc(i.title)}</span><span class="r">${esc(i.remind_on ? t('remind')(t('md')(parse(i.remind_on))) : t('noRemind'))}</span></li>`).join('')}</ul></div>` : ''}
    ${booked.length ? `<div><h3 class="done">${esc(t('bookedH')(booked.length))}</h3><ul>${booked.map(i => `<li><span>${esc(i.title)}</span><span class="${i.booking_code ? 'code' : 'r'}">${esc(i.booking_code || t('noCode'))}</span></li>`).join('')}</ul></div>` : ''}
    ${hasAmt ? `<p class="ft">${esc(t('walletNote'))}</p>` : ''}
  </div></section>`;
}
// 「類別：內容」→ 類別加粗。只認全形冒號、半形冒號加空白、或純中文類別加半形冒號，網址（https://）與時間（10:30）不會被拆開。
function splitNote(n) {
  const s = String(n);
  const m = /^([^\s:：]{1,8})：\s*(.+)$/.exec(s) || /^([^\s:：]{1,12}):\s+(.+)$/.exec(s) || /^([\u4e00-\u9fff]{1,8}):(.+)$/.exec(s);
  return m && !/^\d+$/.test(m[1]) ? [m[1], m[2]] : null;
}
function notesHtml(d, days, byDay, member) {
  const rows = [];
  if (member) days.forEach(day => conflictsOf(byDay(day.id)).forEach(c =>
    rows.push(`<li class="sys"><b>${esc(t('conflictLabel'))}：</b>${esc(t('conflict')(day.day_index, c.prev.title, c.cur.title))} <span class="tp-lock">${ICON.lock}${esc(t('membersOnly'))}</span></li>`)));
  (d.trip.share_notes || []).forEach(n => {
    const m = splitNote(n);
    rows.push(m ? `<li><b>${esc(m[0])}${lang === 'zh' ? '：' : ': '}</b>${esc(m[1])}</li>` : `<li>${esc(n)}</li>`);
  });
  if (!rows.length) return '';
  return `<section class="tp-notes"><div class="tape" aria-hidden="true"></div><h2>${ICON.tack}${esc(t('notes'))}</h2><ul>${rows.join('')}</ul></section>`;
}

// 照片讀不到（網址失效、圖床停了）時不留破圖：每天的照片換成圖示色塊；封面整塊拿掉，郵戳移回標題旁。
function watchPhotos(root) {
  const dayFail = img => {
    const ph = document.createElement('div');
    ph.className = 'ph none'; ph.setAttribute('role', 'img'); ph.setAttribute('aria-label', t('noPhoto'));
    ph.innerHTML = ICON[img.dataset.kind] || ICON.place;
    img.replaceWith(ph);
  };
  const heroFail = img => {
    const hero = img.closest('.tp-hero'), head = root.querySelector('.tp-head'), stamp = hero && hero.querySelector('.tp-stamp');
    if (!hero) return;
    if (stamp && head) { head.appendChild(stamp); head.classList.add('has-stamp'); }
    hero.remove();
  };
  root.querySelectorAll('.tp-day img.ph').forEach(img => img.addEventListener('error', () => dayFail(img), { once: true }));
  const cover = root.querySelector('.tp-hero img');
  if (cover) {
    cover.addEventListener('error', () => heroFail(cover), { once: true });
    if (cover.complete && cover.naturalWidth === 0) heroFail(cover);   // 監聽之前就已經失敗
  }
}

function render(d) {
  const tr = d.trip, member = !!d.role;
  const days = (d.days || []).slice().sort((a, b) => a.day_index - b.day_index);
  const byDay = id => (d.items || []).filter(i => i.day_id === id).sort((a, b) => a.sort - b.sort);
  const enc = encodeURIComponent(tripId);
  const fullUrl = `editor.html?trip=${enc}${member ? '' : '&mode=read'}`;
  const cover = safeUrl(tr.cover_url) ? tr.cover_url : ((d.items || []).map(i => i.extra && i.extra.photo_url).find(safeUrl) || null);
  const stamp = stampHtml(d);
  const sub = (tr.share_subtitle || '').trim() || SH.subtitle(lang, days.length, tr.party_size);
  const qr = SH && SH.qrSvg ? SH.qrSvg(SH.readUrl(tripId)) : '';

  document.title = `${tr.title} · Travel Studio`;
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  document.body.dataset.theme = tr.share_theme || 'paper';
  if (LAYOUT43) return renderSheets(d, days, byDay, cover, stamp, sub, qr, fullUrl);
  const el = $('tp'); el.removeAttribute('aria-busy');
  el.innerHTML = `<div class="tp-grid">
  <div class="tp-main">
    <header class="tp-head${!cover && stamp ? ' has-stamp' : ''}">
      <h1${tr.title.length > 9 ? ' class="long"' : ''}>${esc(tr.title)}</h1>
      <p class="tp-ribbon">${esc(sub)}</p>
      ${!cover ? stamp : ''}
    </header>
    ${cover ? `<div class="tp-hero"><div class="frame"><img src="${esc(cover)}" alt="${esc(t('coverAlt'))}" referrerpolicy="no-referrer"></div><div class="tape" aria-hidden="true"></div>${stamp}</div>` : ''}
    ${member ? `<div class="tp-strip"><span>${ICON.users}${esc(t('strip'))}</span><a href="editor.html?trip=${enc}">${esc(t('edit'))}</a></div>` : ''}
    <div class="tp-days">${member && !(d.items || []).some(i => i.visit_status && i.visit_status !== 'unknown') ? `<p class="tp-hint">${esc(t('visitHint'))}</p>` : ''}${days.map(day => dayHtml(day, byDay(day.id), member, fullUrl)).join('')}${days.some(day => [...legsOf(byDay(day.id)).values()].some(l => l.est)) ? `<p class="tp-hint tp-legnote">${esc(t('legNote'))}</p>` : ''}</div>
  </div>
  <aside class="tp-side">
    <section class="tp-card tp-ov"><div class="hd">${ICON.pin}<h2 class="tp-pill">${esc(t('overview'))}</h2></div>
      <ul>${days.map(day => `<li><span class="d">DAY ${day.day_index}</span><span class="s">${esc((day.subtitle || '').trim() || t('date')(parse(day.date)))}</span></li>`).join('')}</ul></section>
    ${member ? walletHtml(d) : ''}
    ${notesHtml(d, days, byDay, member)}
    ${qr ? `<section class="tp-card tp-qr" aria-label="${esc(t('qrAlt'))}"><div class="code" role="img" aria-label="${esc(t('qrAlt'))}">${qr}</div>
      <div class="tx"><p class="t1 wide">${esc(t('qrWide'))}</p><p class="t1 narrow">${esc(t('qrNarrow1'))}</p><p class="t2 narrow">${esc(t('qrNarrow2'))}</p><p class="cr">${esc(t('credit'))}</p></div></section>` : ''}
    <nav class="tp-acts">
      ${!member && tr.origin === 'platform' ? `<a class="pri" href="index.html?tpl=${enc}">${esc(t('useTpl'))}</a>` : ''}
      ${member ? `<a class="pri" href="editor.html?trip=${enc}">${esc(t('edit'))}</a>` : `<a href="${esc(fullUrl)}">${esc(t('full'))}</a>`}
      <button type="button" id="tpPrint">${esc(t('print'))}</button>
      <a href="trip.html?trip=${enc}&amp;layout=43" id="tpLs">${esc(t('ls'))}</a>
      ${member ? '' : `<a class="quiet" href="${esc(fullUrl)}#report">${esc(t('report'))}</a>`}
    </nav>
    <p class="tp-legal"><a href="${t('privacyUrl')}">${esc(t('privacy'))}</a> · <a href="${t('termsUrl')}">${esc(t('terms'))}</a></p>
  </aside></div>`;
  $('tpPrint').addEventListener('click', () => window.print());
  watchPhotos(el);
}

/* ---------- 橫式 4:3 手帳頁 ----------
   第 1 頁：標題、副標、封面、總覽、重要小紙條、QR；之後每頁 4 天（2×2），每天最多 7 項，其餘「還有 N 項」。
   只放可公開的內容：不放小錢包、時間衝突、去了沒（成員截圖轉傳也不會外流）。 */
function sheetDay(day, list, fullUrl) {
  if (!day) return '<section class="ls-day empty-slot" aria-hidden="true"></section>';
  const n = day.day_index, hasSub = !!(day.subtitle || '').trim();
  const withPhoto = list.find(i => safeUrl(i.extra && i.extra.photo_url));
  const shown = withPeriods(list).filter(x => x.idx < 7);
  const lis = shown.map(({ item, head }) => (head != null ? periodLi(head) : '') +
    `<li${item.kind === 'note' ? ' class="note"' : ''}><span class="mk"></span><span class="tx">${item.start_time ? `<span class="tm">${esc(hhmm(item.start_time))}</span>` : ''}${esc(item.title)}</span></li>`).join('');
  const more = list.length > 7 ? `<li class="more"><a href="${esc(fullUrl)}#day=${n}">${esc(t('lsMore')(list.length - 7))}</a></li>` : '';
  return `<section class="ls-day"><div class="hd"><span class="tag">DAY ${n}</span><h2>${dayTitle(day)}</h2>${hasSub ? `<span class="dt">${esc(t('date')(parse(day.date)))}</span>` : ''}</div>
    <div class="body">${withPhoto ? `<img class="ph" src="${esc(withPhoto.extra.photo_url)}" alt="${esc(t('dayAlt')(n))}" referrerpolicy="no-referrer">` : ''}${templatePhotoCredit(withPhoto?.extra?.photo_url)}<ul>${list.length ? lis + more : `<li class="note"><span class="tx">${esc(t('emptyDay'))}</span></li>`}</ul></div></section>`;
}
function renderSheets(d, days, byDay, cover, stamp, sub, qr, fullUrl) {
  const tr = d.trip, enc = encodeURIComponent(tripId);
  const chunks = []; for (let i = 0; i < days.length; i += 4) chunks.push(days.slice(i, i + 4));
  const total = 1 + chunks.length;
  const foot = k => `<div class="ls-foot"><span>${esc(t('credit'))}</span><span>${k} / ${total}</span></div>`;
  const ov = days.slice(0, 10).map(day => `<li><span class="d">DAY ${day.day_index}</span><span class="s">${esc((day.subtitle || '').trim() || t('date')(parse(day.date)))}</span></li>`).join('')
    + (days.length > 10 ? `<li><span class="s">${esc(t('lsMoreDays')(days.length - 10))}</span></li>` : '');
  const notes = (tr.share_notes || []);
  const noteLis = notes.slice(0, 5).map(n => { const m = splitNote(n); return m ? `<li><b>${esc(m[0])}${lang === 'zh' ? '：' : ': '}</b>${esc(m[1])}</li>` : `<li>${esc(n)}</li>`; }).join('')
    + (notes.length > 5 ? `<li>${esc(t('lsMoreNotes')(notes.length - 5))}</li>` : '');
  const first = `<section class="ls-sheet ls-first" aria-label="1 / ${total}"><div class="ls-cover">
    <div class="ls-left"><h1${tr.title.length > 9 ? ' class="long"' : ''}>${esc(tr.title)}</h1><p class="ls-ribbon">${esc(sub)}</p>
      <div class="ls-photo">${cover ? `<img src="${esc(cover)}" alt="${esc(t('coverAlt'))}" referrerpolicy="no-referrer">` : ICON.place}</div>${stamp}</div>
    <div class="ls-right"><div class="ls-box"><h2>${esc(t('overview'))}</h2><ul>${ov}</ul></div>
      ${noteLis ? `<div class="ls-box ls-notes"><h2>${esc(t('notes'))}</h2><ul>${noteLis}</ul></div>` : ''}
      ${qr ? `<div class="ls-qr"><div class="code" role="img" aria-label="${esc(t('qrAlt'))}">${qr}</div><p><b>${esc(t('qrWide'))}</b>Travel Studio</p></div>` : ''}</div>
  </div>${foot(1)}</section>`;
  const rest = chunks.map((c, k) => `<section class="ls-sheet" aria-label="${k + 2} / ${total}"><div class="ls-head"><h1>${esc(tr.title)}</h1><span>${esc(t('lsDays')(c[0].day_index, c[c.length - 1].day_index))}</span></div>
    <div class="ls-days">${[0, 1, 2, 3].map(j => sheetDay(c[j], c[j] ? byDay(c[j].id) : [], fullUrl)).join('')}</div>${foot(k + 2)}</section>`).join('');
  const el = $('tp'); el.removeAttribute('aria-busy'); el.classList.add('ls');
  el.innerHTML = `<div class="ls-bar"><span>${esc(t('lsBar')(total))}</span><span class="acts"><a href="trip.html?trip=${enc}" id="lsBack">${esc(t('portrait'))}</a><button type="button" id="lsPrint" class="pri">${esc(t('print'))}</button></span><p class="ls-hint">${esc(t('lsHint'))}</p></div>${first}${rest}`;
  $('lsPrint').addEventListener('click', () => window.print());
  // 照片讀不到：每天的照片拿掉，封面換成圖示
  el.querySelectorAll('.ls-day img.ph').forEach(img => img.addEventListener('error', () => img.remove(), { once: true }));
  const cv = el.querySelector('.ls-photo img');
  if (cv) { const f = () => { cv.insertAdjacentHTML('afterend', ICON.place); cv.remove(); }; cv.addEventListener('error', f, { once: true }); if (cv.complete && cv.naturalWidth === 0) f(); }
}

async function init() {
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  $('tpMsg').textContent = t('loading');
  if (!UUID.test(tripId)) return fail(t('forbidden'));
  try {
    const { data: s } = await sb.auth.getSession();
    const { data, error } = await sb.rpc('get_trip', { p_trip: tripId });
    if (error) return fail(/forbidden/.test(error.message || '') ? t('forbidden') : t('failed'));
    await window.TS_PHOTOS.prepare(sb,data,s?.session?.user.id);
    const display = v => window.TS_PHOTOS.display(v,s?.session?.user.id);
    data.trip.cover_url = display(data.trip.cover_url);
    for (const i of data.items || []) if (i.extra) i.extra.photo_url = display(i.extra.photo_url);
    render(data);
    if (s && s.session && !data.role) sb.rpc('log_event', { p_name: 'share_opened', p_trip: tripId, p_props: { page: 'trip' } }).then(() => {}, () => {});
  } catch (e) { fail(t('failed')); }
}
init();
})();
