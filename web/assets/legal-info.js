/* 營運資訊、聯絡我們、資料處理地區及供應商三個頁面：從 config.js 的 OPERATOR 填值。
   頁面上 data-op="欄位" 的元素會換成設定值；沒有設定的顯示「待公布」。 */
(function () {
  'use strict';
  const C = window.TS_CONFIG || {}, O = C.OPERATOR || {};
  const en = (document.documentElement.lang || '').startsWith('en');
  const TBA = en ? 'To be announced' : '待公布';
  const v = k => String(O[k] || '').trim();
  const pick = (k) => (en && v(k + '_EN')) || v(k);
  const email = String(C.CONTACT_EMAIL || '').trim();
  const realEmail = email && !/example\.(com|org|net)$/i.test(email) ? email : '';
  const providers = Array.isArray(C.AUTH_PROVIDERS) ? C.AUTH_PROVIDERS : [];
  const aiProviders = Array.isArray(C.AI_PROVIDERS) ? C.AI_PROVIDERS : [];
  const fill = {
    name: pick('LEGAL_NAME'), tax: v('TAX_ID'), address: pick('ADDRESS'),
    region: v('DATA_REGION'), mail: v('EMAIL_PROVIDER'), mailRegion: v('EMAIL_PROVIDER_REGION'), aiRegion: v('AI_REGION'),
    backup: v('BACKUP_DAYS') ? (en ? `Up to ${v('BACKUP_DAYS')} days` : `最長 ${v('BACKUP_DAYS')} 日`) : '',
    logs: v('LOG_DAYS') ? (en ? `Up to ${v('LOG_DAYS')} days` : `最長 ${v('LOG_DAYS')} 日`) : '',
    reply: v('REPLY_DAYS') ? (en ? `within ${v('REPLY_DAYS')} business days of receipt` : `收到後 ${v('REPLY_DAYS')} 個工作天內`) : '',
    analytics: v('ANALYTICS') || (en ? 'None in use' : '目前未使用任何流量分析工具')
  };
  document.querySelectorAll('[data-op]').forEach(el => {
    const k = el.dataset.op;
    if (k === 'email') {
      if (realEmail) { const a = document.createElement('a'); a.href = 'mailto:' + realEmail; a.textContent = realEmail; el.replaceChildren(a); }
      else { el.textContent = TBA; el.classList.add('tba'); }
      return;
    }
    const val = fill[k];
    el.textContent = val || TBA;
    el.classList.toggle('tba', !val);
  });
  // 依實際開放的登入方式顯示供應商列；人機驗證有設定金鑰才顯示；分析工具沒啟用就不列供應商；AI 服務只列 AI_PROVIDERS 裡的
  document.querySelectorAll('[data-auth]').forEach(el => { el.hidden = !providers.includes(el.dataset.auth); });
  document.querySelectorAll('[data-if="turnstile"]').forEach(el => { el.hidden = !String(C.TURNSTILE_SITE_KEY || '').trim(); });
  document.querySelectorAll('[data-if="analytics"]').forEach(el => { el.hidden = !v('ANALYTICS'); });
  document.querySelectorAll('[data-if="email-login"]').forEach(el => { el.hidden = !providers.includes('email'); });
  document.querySelectorAll('[data-ai]').forEach(el => { el.hidden = !aiProviders.includes(el.dataset.ai); });
})();
