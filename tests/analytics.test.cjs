const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync(new URL('../analytics.js', 'file:'+__filename),'utf8');
const pref='lifeguardian.website.analytics.v1';
function browser(storage=new Map(), href='https://zpl04.github.io/lifeguardian-site/?utm_source=ageinplacetech',
    referrer='') {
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
  vm.runInNewContext(code,{window,document:doc,location,URL,URLSearchParams,
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  return {scripts,handlers,window,cookies,storage,reloads:()=>reloads,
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
  assert.deepEqual(b.events(),['page_view','google_play_download_click']);
  const configs=b.window.dataLayer.filter(x=>x[0]==='config');
  assert.equal(configs.length,1);
  const args=configs[0][2];
  assert.equal(args.send_page_view,false);
  assert.equal(args.page_location,'https://zpl04.github.io/lifeguardian-site/?utm_source=ageinplacetech');
  assert.equal(args.page_referrer,'');
});
test('withdrawal disables the loaded tag before reload and suppresses later clicks',()=>{
  const b=browser(new Map([[pref,'accepted']]));
  b.handlers['[data-analytics-reject]click']();
  b.click(play);
  assert.equal(b.window['ga-disable-G-C91W80LP88'],true);
  assert.deepEqual(b.events(),['page_view']);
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
const context=b=>b.window.dataLayer.find(x=>x[0]==='event' && x[1]==='page_view')[2];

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
