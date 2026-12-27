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

  const sites = new Map([
    ['https://zpl04.github.io', '/lifeguardian-site/'],
    ['https://lifeguardian-site.pages.dev', '/']
  ]);
  const root = sites.get(location.origin);
  // Development, preview and arbitrary domains are outside production measurement.
  if (!root) {
    const preferences = document.querySelector('#analytics-preferences');
    if (preferences) preferences.hidden = true;
    return;
  }
  const privacyPath = root + (root === '/' ? 'privacy' : 'privacy.html');
  const guides = ['aging-parents-living-alone', 'parent-falls-alone', 'care-without-cameras',
    'phone-inactivity-alert', 'android-fall-detection', 'living-alone-checklist',
    'medical-alert-alternatives', 'long-distance-caregiving', 'android-emergency-sos',
    'privacy-friendly-safety-apps', 'older-adult-falls-alone', 'loss-of-consciousness-while-alone'];
  const publicPaths = new Set([root, privacyPath, root + 'guides/',
    ...guides.map(slug => root + 'guides/' + slug + '/')]);
  const publicOrigins = new Set(['https://medium.com', 'https://www.ageinplacetech.com',
    'https://ageinplacetech.com', 'https://www.facebook.com', 'https://l.facebook.com',
    'https://m.facebook.com', 'https://facebook.com', 'https://www.youtube.com',
    'https://youtube.com', 'https://www.tiktok.com', 'https://x.com', 'https://t.co',
    'https://www.google.com', 'https://www.google.co.uk', 'https://www.google.ca',
    'https://www.google.com.au', 'https://www.google.de', 'https://www.google.fr',
    'https://www.google.co.jp', 'https://www.google.co.in', 'https://www.bing.com',
    'https://chatgpt.com']);
  const publicFragments = new Set(['#top', '#main', '#protection', '#setup', '#guides',
    '#questions', '#film', '#download', '#inactivity', '#sos', '#website-analytics',
    '#read', '#sensitivity', '#timing', '#sleep']);

  function canonicalPath(path) {
    if (root === '/' && path === '/privacy.html') return privacyPath;
    return path.endsWith('/index.html') ? path.slice(0, -'index.html'.length) : path;
  }

  function campaignFor(url, path, stripDecorations = false) {
    if (url.search.length > 1600) return null;
    const pairs = [...url.searchParams];
    const incoming = new Map(pairs);
    if (incoming.size !== pairs.length) return null;
    // These click IDs are removed from the real page URL before Google loads.
    // They are never accepted in document.referrer, which this page cannot rewrite.
    if (stripDecorations) {
      for (const name of ['fbclid', 'gclid']) {
        if (!incoming.has(name)) continue;
        if (!/^[A-Za-z0-9_-]{1,512}$/.test(incoming.get(name))) return null;
        incoming.delete(name);
      }
    }
    if ([...incoming.keys()].some(name =>
      !['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].includes(name))) return null;

    const source = incoming.get('utm_source');
    const medium = incoming.get('utm_medium');
    const campaign = incoming.get('utm_campaign');
    const content = incoming.get('utm_content');
    if (!incoming.size) return incoming;
    if (incoming.size === 1 && source === 'chatgpt.com') return incoming;
    if (path === root && source === 'developer_test' && medium === 'manual' &&
        campaign === 'ga4_verify_20261226' && content === undefined) return incoming;
    if (path === root && source === 'ageinplacetech' &&
        (medium === undefined || medium === 'referral') &&
        (campaign === undefined || campaign === 'press_release_20261119') &&
        content === undefined) return incoming;
    if (path === root + 'guides/' && source === 'medium' && medium === 'referral' &&
        campaign === 'senior_safety' && (content === undefined || content === 'older_adult_falls_alone'))
      return incoming;

    const article = guides.find(slug => path === root + 'guides/' + slug + '/');
    if (article && ['facebook', 'x', 'youtube', 'tiktok'].includes(source) &&
        medium === 'social' && campaign === 'safety_health' &&
        (content === undefined || content === article)) return incoming;
    return null;
  }

  function cleanSearch(fields) {
    const query = new URLSearchParams([...fields]).toString();
    return query ? '?' + query : '';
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
        if (!publicPaths.has(path) || !safeFragment(from.hash, path)) return null;
        const fields = campaignFor(from, path);
        if (fields && from.search === cleanSearch(fields)) return from.origin + path;
      } else if (publicOrigins.has(from.origin) && from.pathname === '/' && !from.hash && !from.search) {
        return from.origin + '/';
      }
    } catch { /* Ambiguous referrers cannot be safely forwarded. */ }
    return null;
  }

  const here = new URL(location.href);
  const path = canonicalPath(here.pathname);
  const fields = publicPaths.has(path) ? campaignFor(here, path, true) : null;
  const referrer = safeReferrer(document.referrer);
  // The vendor script can inspect the real document. Fail closed when that
  // document could expose an unverified URL, even with explicit event parameters.
  const eligible = publicPaths.has(path) && fields !== null &&
    referrer !== null && safeFragment(here.hash, path);
  const page = new URL(path, here.origin);
  page.search = fields ? cleanSearch(fields) : '';
  const context = {
    page_location: page.href, page_referrer: referrer || '',
    page_title: path === privacyPath ? 'LifeGuardian Privacy Policy' :
      path === root ? 'LifeGuardian Website' : document.title
  };
  for (const [field, value] of fields || []) {
    const destination = field === 'utm_campaign' ? 'campaign_name' : field.replace('utm_', 'campaign_');
    context[destination] = value;
  }
  function canMeasure() {
    if (!eligible) return false;
    const actual = new URL(location.href);
    return actual.origin === here.origin && actual.pathname === here.pathname &&
      (actual.search === page.search || (!loaded && actual.search === here.search)) &&
      safeFragment(actual.hash, path);
  }
  // Run before the vendor script registers any history listeners.
  window.addEventListener('hashchange', () => {
    if (!canMeasure()) window[disabled] = true;
  });
  const tag = function () { window.dataLayer.push(arguments); };
  function start() {
    if (!canMeasure()) return;
    if (loaded) return;
    const actual = new URL(location.href);
    if (actual.search !== page.search) {
      actual.search = page.search;
      try {
        history.replaceState(history.state, '', actual.href);
      } catch { return; }
      if (location.href !== actual.href) return;
    }
    window[disabled] = false;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = tag;
    const ads = {ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'};
    tag('consent', 'default', {...ads, analytics_storage: 'denied'});
    tag('consent', 'update', {...ads, analytics_storage: 'granted'});
    tag('js', new Date());
    tag('config', id, {
      ...context, send_page_view: true, allow_google_signals: false,
      allow_ad_personalization_signals: false, cookie_prefix: prefix,
      cookie_domain: 'none', cookie_path: root,
      cookie_flags: 'SameSite=Lax;Secure'
    });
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
      for (const path of (root === '/' ? ['/'] : [root, root.slice(0, -1), '/'])) {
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
