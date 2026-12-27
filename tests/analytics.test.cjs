const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync(new URL('../analytics.js', 'file:'+__filename),'utf8');
const pref='lifeguardian.website.analytics.v1';
function browser(storage=new Map(), href='https://zpl04.github.io/lifeguardian-site/?utm_source=ageinplacetech',
    referrer='', storageFails=false, historyFails=false) {
  const scripts=[], handlers={}, cookies=[];
  let reloads=0;
  const location=new URL(href);
  location.reload=()=>reloads++;
  function el(name) {return {addEventListener(type,fn){handlers[name+type]=fn;},setAttribute(){},focus(){}};}
  const panel=el('panel');
  panel.querySelector=sel=>el(sel);
  const doc={...el('doc'),querySelector:sel=>sel==='#analytics-choice'?panel:el(sel),
    referrer,createElement:()=>({}),
    head:{append:s=>scripts.push(s.src)},get cookie(){return 'lgsite_ga=existing';},set cookie(x){cookies.push(x);}};
  const window=el('win');
  const history={state:{saved:true},replaceState(state,_,href){
    assert.deepEqual(state,{saved:true});
    if(historyFails)throw new Error('blocked');
    location.href=href;
  }};
  vm.runInNewContext(code,{window,document:doc,location,history,URL,URLSearchParams,
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>{if(storageFails)throw new Error('blocked');return storage.set(k,v)}}});
  return {scripts,handlers,window,cookies,storage,location,reloads:()=>reloads,
    events:()=>Array.from(window.dataLayer||[]).filter(x=>x[0]==='event').map(x=>x[1]),
    click:href=>handlers.docclick({target:{closest:()=>({href})}})};
}
const play='https://play.google.com/store/apps/details?id=com.zplstudio.lifeguardian';
test('default and persistent rejection never insert the Google script',()=>{
  const b=browser();
  b.click(play);
  assert.equal(b.scripts.length,0);
  b.handlers['[data-analytics-reject]click']();
  assert.equal(b.storage.get(pref),'rejected');
  assert.equal(browser(b.storage).scripts.length,0);
});
test('accept sends one sanitized view and only the intended Play event',()=>{
  const b=browser();
  b.handlers['[data-analytics-accept]click']();
  b.handlers.winpageshow();
  b.click(play.replace('lifeguardian','another'));
  b.click(play);
  assert.equal(b.scripts.length,1);
  assert.deepEqual(b.events(),['google_play_download_click']);
  const configs=b.window.dataLayer.filter(x=>x[0]==='config');
  assert.equal(configs.length,1);
  const args=configs[0][2];
  assert.equal(args.send_page_view,true);
  assert.equal(args.page_location,'https://zpl04.github.io/lifeguardian-site/?utm_source=ageinplacetech');
  assert.equal(args.page_referrer,'');
});
test('withdrawal disables the loaded tag before reload and suppresses later clicks',()=>{
  const b=browser(new Map([[pref,'accepted']]));
  b.handlers['[data-analytics-reject]click']();
  b.click(play);
  assert.equal(b.window['ga-disable-G-C91W80LP88'],true);
  assert.deepEqual(b.events(),[]);
  assert.equal(b.reloads(),1);
  assert.ok(b.cookies.some(x=>x.startsWith('lgsite_ga=; Max-Age=0')));
  assert.equal(browser(b.storage).scripts.length,0);
});
test('unknown queries and detailed external referrers block the tag even with consent',()=>{
  const accepted=new Map([[pref,'accepted']]);
  assert.equal(browser(accepted,'https://zpl04.github.io/lifeguardian-site/?email=test').scripts.length,0);
  assert.equal(browser(accepted,'https://zpl04.github.io/lifeguardian-site/#private').scripts.length,0);
  assert.equal(browser(accepted,undefined,'https://example.org/private?q=secret').scripts.length,0);
});

const root='https://zpl04.github.io/lifeguardian-site/';
const accepted=new Map([[pref,'accepted']]);
const medium=root+'guides/?utm_source=medium&utm_medium=referral&utm_campaign=senior_safety&utm_content=older_adult_falls_alone';
const context=b=>b.window.dataLayer.find(x=>x[0]==='config')[2];

test('direct, Medium and known article referrers preserve one view and safe attribution',()=>{
  assert.equal(context(browser(accepted,root)).page_location,root);
  const b=browser(accepted,medium,'https://medium.com/');
  assert.equal(context(b).campaign_source,'medium');
  assert.equal(context(b).campaign_name,'senior_safety');
  assert.equal(context(b).page_location,medium);
  assert.equal(context(b).page_referrer,'https://medium.com/');
  const article=root+'guides/older-adult-falls-alone/';
  assert.equal(context(browser(accepted,article,'https://zpl04.github.io/')).page_referrer,'https://zpl04.github.io/');
  assert.equal(context(browser(accepted,article,medium)).page_referrer,root+'guides/');
  assert.equal(context(browser(accepted,root,article)).page_referrer,article);
});

test('four platform campaign links and the historical press-release values',()=>{
  const slug='parent-falls-alone';
  for (const source of ['facebook','x','youtube','tiktok']) {
    const url=root+'guides/'+slug+'/?utm_source='+source+'&utm_medium=social&utm_campaign=safety_health&utm_content='+slug;
    assert.equal(context(browser(accepted,url)).campaign_source,source);
    assert.equal(browser(accepted,url+'&utm_source='+source).scripts.length,0);
    assert.equal(browser(accepted,url.replace('='+slug,'=different')).scripts.length,0);
  }
  const press=root+'?utm_source=ageinplacetech&utm_medium=referral&utm_campaign=press_release_20261119';
  assert.equal(context(browser(accepted,press)).campaign_name,'press_release_20261119');
});

test('only public page paths and anchors may be measured',()=>{
  assert.equal(context(browser(accepted,root+'#film')).page_location,root);
  assert.equal(context(browser(accepted,root+'guides/parent-falls-alone/#part-2')).page_location,root+'guides/parent-falls-alone/');
  for (const url of [root+'guide/private/',root+'?unknown=1',medium+'&email=test',
    medium.replace('senior_safety','lg_v5r3_launch'),root+'#private-address'])
    assert.equal(browser(accepted,url).scripts.length,0);
  assert.equal(browser(accepted,root,root+'guides/?email=test').scripts.length,0);
  assert.equal(browser(accepted,root,'https://medium.com/private?value=test').scripts.length,0);
});

test('fixed test campaign, ChatGPT, optional content and verified search origin',()=>{
  const dev=root+'?utm_source=developer_test&utm_medium=manual&utm_campaign=ga4_verify_20261226';
  assert.equal(context(browser(accepted,dev)).campaign_name,'ga4_verify_20261226');
  assert.equal(context(browser(accepted,root+'?utm_source=chatgpt.com','https://chatgpt.com/')).campaign_source,'chatgpt.com');
  for(const origin of ['https://www.google.co.uk','https://www.google.ca','https://www.google.com.au'])
    assert.equal(context(browser(accepted,root,origin+'/')).page_referrer,origin+'/');
  assert.equal(context(browser(accepted,medium.replace('&utm_content=older_adult_falls_alone',''))).campaign_content,undefined);
  const social=root+'guides/parent-falls-alone/?utm_source=x&utm_medium=social&utm_campaign=safety_health';
  assert.equal(context(browser(accepted,social)).campaign_source,'x');
  assert.equal(context(browser(accepted,social)).campaign_content,undefined);
  for(const unsafe of [dev+'&utm_content=personal',dev+'&gtm_debug=1',dev+'&_dbg=1',
    dev.replace('manual','private'),root+'?utm_source=google',root+'?utm_source=chatgpt.com&utm_campaign=private'])
    assert.equal(browser(accepted,unsafe).scripts.length,0);
});

test('known click IDs require real URL cleanup before loading; anchor and consent are preserved',()=>{
  const tagged=medium+'&fbclid=local_TEST&gclid=local-test#read';
  const b=browser(new Map(),tagged);
  assert.equal(b.location.href,tagged);
  assert.equal(b.scripts.length,0);
  b.handlers['[data-analytics-accept]click']();
  assert.equal(b.location.href,medium+'#read');
  assert.equal(context(b).page_location,medium);
  assert.equal(b.scripts.length,1);
  assert.equal(browser(accepted,tagged,'',false,true).scripts.length,0);
  assert.equal(browser(accepted,medium,tagged).scripts.length,0);
  for(const query of ['fbclid=%2Bphone','fbclid=a&fbclid=b','gclid='+ 'x'.repeat(513),
    'utm_source=%65mail%40example.com','utm_source='+ 'x'.repeat(1800), 'token=local','extra=12.34%2C45.67'])
    assert.equal(browser(accepted,root+'?'+query).scripts.length,0);
});

test('storage failure, cross-tab sync and unsafe fragment stop measurement',()=>{
  const unavailable=browser(new Map(),root,'',true);
  unavailable.handlers['[data-analytics-accept]click']();
  assert.equal(unavailable.scripts.length,0);
  const shared=new Map();
  const a=browser(shared,root), b=browser(shared,root);
  a.handlers['[data-analytics-accept]click']();
  b.handlers.winstorage({key:pref});
  assert.equal(b.scripts.length,1);
  b.location.hash='private-value'; b.handlers.winhashchange();
  b.click(play);assert.deepEqual(b.events(),[]);
  a.handlers['[data-analytics-reject]click']();
  b.handlers.winstorage({key:pref});
  assert.equal(b.window['ga-disable-G-C91W80LP88'],true);
  assert.equal(b.reloads(),1);
});

test('Cloudflare mirrors consent, campaign paths, cookie scope and Play events',()=>{
  const cf='https://lifeguardian-site.pages.dev/';
  const agree=new Map([[pref,'accepted']]);
  const url=cf+'?utm_source=developer_test&utm_medium=manual&utm_campaign=ga4_verify_20261226';
  const b=browser(agree,url);
  assert.equal(b.scripts.length,1);
  assert.equal(context(b).page_location,url);
  assert.equal(context(b).cookie_path,'/');
  b.click(play);
  assert.deepEqual(b.events(),['google_play_download_click']);
  assert.equal(browser(new Map(),url).scripts.length,0);
  const article=cf+'guides/older-adult-falls-alone/';
  assert.equal(context(browser(agree,article+'?utm_source=x&utm_medium=social&utm_campaign=safety_health',cf)).campaign_source,'x');
  assert.equal(context(browser(agree,cf+'privacy.html')).page_location,cf+'privacy');
  assert.equal(context(browser(agree,cf+'privacy')).page_location,cf+'privacy');
  const dirty=cf+'?utm_source=chatgpt.com&fbclid=LOCAL_DEMO#film';
  const clean=browser(agree,dirty);
  assert.equal(clean.location.href,cf+'?utm_source=chatgpt.com#film');
  assert.equal(browser(agree,cf+'?unknown=1').scripts.length,0);
  assert.equal(browser(agree,cf,'https://www.google.com/private?q=personal').scripts.length,0);
});
test('production analytics is closed to previews, spoofed hosts, HTTP and development',()=>{
  for(const url of [
    'https://123.lifeguardian-site.pages.dev/',
    'https://other.pages.dev/',
    'https://lifeguardian-site.pages.dev.example.org/',
    'http://lifeguardian-site.pages.dev/',
    'http://127.0.0.1:8766/lifeguardian-site/',
    'https://lifeguardian-site.pages.dev/lifeguardian-site/',
    'https://zpl04.github.io/',
    'https://lifeguardian-site.pages.dev/private/'
  ]) assert.equal(browser(new Map([[pref,'accepted']]),url).scripts.length,0,url);
});
