(() => {
  'use strict';
  const id = 'G-C91W80LP88';
  const key = 'lifeguardian.website.analytics.v1';
  const disabled = 'ga-disable-' + id;
  const prefix = 'lgsite';
  const panel = document.querySelector('#analytics-choice');
  if (!panel) return;
  const preferences = document.querySelector('#analytics-preferences');
  const status = document.querySelector('#analytics-status');
  let loaded = false;
  let choice = null;
  const remember = value => {
    try { localStorage.setItem(key, value); return localStorage.getItem(key) === value; }
    catch { return false; }
  };
  const stored = () => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  window[disabled] = true;

  const root = '/lifeguardian-site/';
  const guides = ['aging-parents-living-alone', 'parent-falls-alone', 'care-without-cameras',
    'phone-inactivity-alert', 'android-fall-detection', 'living-alone-checklist',
    'medical-alert-alternatives', 'long-distance-caregiving', 'android-emergency-sos',
    'privacy-friendly-safety-apps', 'older-adult-falls-alone', 'loss-of-consciousness-while-alone'];
  const publicPaths = new Set([root, root + 'privacy.html', root + 'guides/',
    ...guides.map(slug => root + 'guides/' + slug + '/')]);
  const publicOrigins = new Set(['https://medium.com', 'https://www.ageinplacetech.com',
    'https://ageinplacetech.com', 'https://www.facebook.com', 'https://l.facebook.com',
    'https://m.facebook.com', 'https://facebook.com', 'https://www.youtube.com',
    'https://youtube.com', 'https://www.tiktok.com', 'https://x.com', 'https://t.co',
    'https://www.google.com', 'https://www.bing.com']);
  const publicFragments = new Set(['#top', '#main', '#protection', '#setup', '#guides',
    '#questions', '#film', '#download', '#inactivity', '#sos', '#website-analytics',
    '#read', '#sensitivity', '#timing', '#sleep']);

  function canonicalPath(path) {
    return path.endsWith('/index.html') ? path.slice(0, -'index.html'.length) : path;
  }

  function campaignFor(url, path) {
    const fields = [...url.searchParams];
    const incoming = new Map(fields);
    if (incoming.size !== fields.length) return null;
    const source = incoming.get('utm_source');
    if (!fields.length) return incoming;
    if (path === root && source === 'ageinplacetech' &&
        fields.every(([k, v]) => ({utm_source: 'ageinplacetech', utm_medium: 'referral',
          utm_campaign: 'press_release_20261119'})[k] === v)) return incoming;
    if (incoming.size !== 4) return null;
    const medium = incoming.get('utm_medium');
    const campaign = incoming.get('utm_campaign');
    const content = incoming.get('utm_content');
    if (path === root + 'guides/' && source === 'medium' && medium === 'referral' &&
        campaign === 'senior_safety' && content === 'older_adult_falls_alone') return incoming;
    if (guides.includes(content) && path === root + 'guides/' + content + '/' &&
        ['facebook', 'x', 'youtube', 'tiktok'].includes(source) &&
        medium === 'social' && campaign === 'safety_health') return incoming;
    return null;
  }

  function safeFragment(hash, path) {
    if (!hash || publicFragments.has(hash)) return true;
    // Article anchor names contain only the fixed prefix and a small section number.
    return path.startsWith(root + 'guides/') && /^#(?:part|ref)-[1-9][0-9]?$/.test(hash);
  }

  function safeReferrer(value) {
    if (!value) return '';
    try {
      const from = new URL(value);
      if (from.username || from.password || !/^https?:$/.test(from.protocol)) return null;
      if (from.origin === location.origin) {
        const path = canonicalPath(from.pathname);
        if (path === '/' && !from.search && !from.hash) return from.origin + '/';
        if (publicPaths.has(path) && safeFragment(from.hash, path) && campaignFor(from, path))
          return from.origin + path;
      } else if (publicOrigins.has(from.origin) && from.pathname === '/' && !from.hash && !from.search) {
        return from.origin + '/';
      }
    } catch { /* Ambiguous referrers cannot be safely forwarded. */ }
    return null;
  }

  const here = new URL(location.href);
  const path = canonicalPath(here.pathname);
  const fields = campaignFor(here, path);
  const referrer = safeReferrer(document.referrer);
  // The vendor script can inspect the real document. Fail closed when that
  // document could expose an unverified URL, even with explicit event parameters.
  const eligible = publicPaths.has(path) && fields !== null &&
    referrer !== null && safeFragment(here.hash, path);
  const page = new URL(path, here.origin);
  for (const [name, value] of fields || []) page.searchParams.set(name, value);
  const context = {
    page_location: page.href, page_referrer: referrer || '',
    page_title: path.endsWith('/privacy.html') ? 'LifeGuardian Privacy Policy' :
      path === root ? 'LifeGuardian Website' : document.title
  };
  for (const [field, value] of fields || []) {
    const destination = field === 'utm_campaign' ? 'campaign_name' : field.replace('utm_', 'campaign_');
    context[destination] = value;
  }
  function canMeasure() {
    return eligible && safeFragment(location.hash, path);
  }
  // Run before the vendor script registers any history listeners.
  window.addEventListener('hashchange', () => {
    if (!canMeasure()) window[disabled] = true;
  });
  const tag = function () { window.dataLayer.push(arguments); };
  function start() {
    if (!canMeasure()) return;
    window[disabled] = false;
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = tag;
    const ads = {ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'};
    tag('consent', 'default', {...ads, analytics_storage: 'denied'});
    tag('consent', 'update', {...ads, analytics_storage: 'granted'});
    tag('js', new Date());
    tag('config', id, {
      ...context, send_page_view: false, allow_google_signals: false,
      allow_ad_personalization_signals: false, cookie_prefix: prefix,
      cookie_domain: 'none', cookie_path: '/lifeguardian-site/',
      cookie_flags: 'SameSite=Lax;Secure'
    });
    tag('event', 'page_view', {...context, send_to: id});
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
  }
  function clearCookies() {
    const names = new Set([prefix + '_ga', prefix + '_ga_' + id.slice(2)]);
    for (const item of document.cookie.split(';')) {
      const name = item.split('=')[0].trim();
      if (/^lgsite_ga(?:_[A-Z0-9]+)?$/.test(name)) names.add(name);
    }
    for (const name of names) {
      for (const path of ['/lifeguardian-site/', '/lifeguardian-site', '/']) {
        document.cookie = name + '=; Max-Age=0; Path=' + path + '; SameSite=Lax; Secure';
      }
    }
  }
  function sync() {
    choice = stored();
    if (choice === 'accepted') start();
    else {
      window[disabled] = true;
      clearCookies();
      // A loaded third-party runtime cannot be unloaded reliably in place.
      // Replace the document after disabling it, without sending consent pings.
      if (loaded) location.reload();
    }
    panel.hidden = choice === 'accepted' || choice === 'rejected';
    preferences.setAttribute('aria-expanded', String(!panel.hidden));
  }
  function choose(value) {
    if (value === 'rejected') {
      window[disabled] = true;
      clearCookies();
    }
    const saved = remember(value);
    if (!saved) {
      window[disabled] = true;
      choice = null;
      status.textContent = 'Your browser could not save this choice. Analytics is off.';
      return;
    }
    sync();
    preferences.focus();
  }
  panel.querySelector('[data-analytics-accept]').addEventListener('click', () => choose('accepted'));
  panel.querySelector('[data-analytics-reject]').addEventListener('click', () => choose('rejected'));
  preferences.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    preferences.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) panel.querySelector('button').focus();
  });
  document.addEventListener('click', event => {
    if (choice !== 'accepted' || stored() !== 'accepted' || window[disabled] || !loaded || !canMeasure()) return;
    const anchor = event.target.closest?.('a[href]');
    if (!anchor) return;
    if (event.defaultPrevented) return;
    const url = new URL(anchor.href);
    if (url.origin !== 'https://play.google.com' || url.pathname !== '/store/apps/details' ||
        url.searchParams.get('id') !== 'com.zplstudio.lifeguardian') return;
    tag('event', 'google_play_download_click', {...context, send_to: id});
  });
  window.addEventListener('storage', event => { if (event.key === key || event.key === null) sync(); });
  window.addEventListener('pageshow', sync);
  sync();
})();
