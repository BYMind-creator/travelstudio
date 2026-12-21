// Build-time configuration for the isolated Beta deployment only.
// No-op on other projects. Never commit credentials or write a secret into web/.
import fs from 'node:fs';
const url=process.env.TS_BETA_SUPABASE_URL;
const key=process.env.TS_BETA_PUBLISHABLE_KEY;
if (!url && !key) process.exit(0);
if (url !== 'https://mjxsqadrlzxwswooyljf.supabase.co' || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key||'')) {
  throw new Error('Invalid isolated Beta URL or publishable key');
}
const path=new URL('../web/assets/config.js',import.meta.url);
const existing=fs.readFileSync(path,'utf8');
if (!existing.includes('YOUR-PROJECT-REF') || !existing.includes('YOUR-SUPABASE-ANON-KEY')) throw new Error('Expected unconfigured source');
fs.writeFileSync(path,existing+'\n/* Isolated Beta only */\nObject.assign(window.TS_CONFIG, '+JSON.stringify({SUPABASE_URL:url,SUPABASE_ANON_KEY:key,AUTH_PROVIDERS:process.env.TS_BETA_GOOGLE_LOGIN==='1'?['google','email']:['email'],AI_PROVIDERS:[],BETA:true})+');\n');
