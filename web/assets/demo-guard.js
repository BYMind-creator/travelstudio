/* Demo only: block remote collaboration/auth and keep navigation local. */
window.TS_AUTH={open(){window.alert('Demo 免登入；正式登入功能不在此測試。');}};
document.addEventListener('click',e=>{
 const target=e.target.closest('a,[data-act]');
 if(!target)return;
 const act=target.dataset.act;
 if(['invite','share','shareRead','copyPublic','report','anonDelete','anonExport','anonSettings'].includes(act)){
  e.preventDefault();e.stopImmediatePropagation();window.alert('此為本機體驗版；分享、協作及帳號功能未啟用。');return;
 }
 if(target.matches('a')&&/^(index|trip|editor)\.html(?:[?#]|$)/.test(target.getAttribute('href')||'')){
  e.preventDefault();e.stopImmediatePropagation();
 }
},true);
document.addEventListener('DOMContentLoaded',()=>{
 const b=document.createElement('div');b.setAttribute('role','note');
 b.textContent='免登入 DEMO · 資料僅保存在此瀏覽器，請勿輸入真實個資。';
 b.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:100;background:#344e41;color:white;text-align:center;padding:5px;font:12px sans-serif;pointer-events:none';
 document.body.appendChild(b);
});
