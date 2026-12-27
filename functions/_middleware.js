const production = 'https://lifeguardian-site.pages.dev';
const github = 'https://zpl04.github.io/lifeguardian-site/';
const crawlerFiles = new Set(['/robots.txt', '/sitemap.xml']);

function pagePath(path) {
  return path === '/' || path === '/privacy' ||
    /^\/guides\/(?:[a-z0-9-]+\/)?$/.test(path);
}

function privateResponse(response) {
  const result = new Response(response.body, response);
  result.headers.set('X-Robots-Tag', 'noindex, follow');
  return result;
}

function updatePage(body, path) {
  const publicUrl = production + path;
  const relativePath = path === '/privacy' ? 'privacy.html' : path.slice(1);
  const legacyUrl = github + relativePath;
  const canonicals = [...body.matchAll(/<link rel="canonical" href="([^"]+)"/g)];
  // A default 200 fallback must not turn a nonexistent article into an indexable page.
  if (canonicals.length !== 1 || canonicals[0][1] !== legacyUrl) return null;
  return body
    .replace('rel="canonical" href="' + legacyUrl + '"', 'rel="canonical" href="' + publicUrl + '"')
    .replace('property="og:url" content="' + legacyUrl + '"', 'property="og:url" content="' + publicUrl + '"')
    .replaceAll('property="og:image" content="' + github + 'assets/', 'property="og:image" content="' + production + '/assets/')
    .replace(/("(?:mainEntityOfPage|image)"\s*:\s*")([^"]+)(")/g, (match, before, value, after) => {
      if (value === legacyUrl) return before + publicUrl + after;
      if (value.startsWith(github + 'assets/')) return before + production + '/' + value.slice(github.length) + after;
      return match;
    })
    .replace(/(href="(?:\.\.\/)*privacy)\.html(?=["#])/g, '$1');
}

function updateSitemap(body) {
  const seen = new Set();
  const updated = body.replace(/<loc>([^<]+)<\/loc>/g, (match, url) => {
    if (!url.startsWith(github)) return match;
    const relativePath = url.slice(github.length);
    const path = relativePath === 'privacy.html' ? '/privacy' : '/' + relativePath;
    if (!pagePath(path)) return match;
    seen.add(path);
    return '<loc>' + production + path + '</loc>';
  });
  return seen.size === 15 && !updated.includes('<loc>' + github) ? updated : null;
}

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  if (url.origin !== production) return privateResponse(await context.next());
  if (!crawlerFiles.has(url.pathname) && !pagePath(url.pathname)) return privateResponse(await context.next());
  if (request.method !== 'GET' && request.method !== 'HEAD') return privateResponse(await context.next());

  // Rewritten metadata has its own representation. Only fetch a complete copy.
  const headers = new Headers(request.headers);
  for (const name of ['If-None-Match', 'If-Modified-Since', 'Range', 'If-Range']) headers.delete(name);
  const response = await context.next(new Request(request, { method: 'GET', headers }));
  if (response.status !== 200) return privateResponse(response);
  const priorRobots = response.headers.get('X-Robots-Tag');
  if (priorRobots && priorRobots.toLowerCase().trim() !== 'noindex, follow') return privateResponse(response);
  const original = await response.text();
  const updated = url.pathname === '/robots.txt'
    ? original.trimEnd() + '\nSitemap: ' + production + '/sitemap.xml\n'
    : url.pathname === '/sitemap.xml' ? updateSitemap(original)
      : updatePage(original, url.pathname);
  const resultHeaders = new Headers(response.headers);
  for (const name of ['Content-Length', 'Content-Encoding', 'ETag', 'Last-Modified', 'Content-MD5']) resultHeaders.delete(name);
  if (updated === null) resultHeaders.set('X-Robots-Tag', 'noindex, follow');
  else resultHeaders.delete('X-Robots-Tag');
  resultHeaders.set('Cache-Control', 'public, max-age=0, must-revalidate');
  return new Response(request.method === 'HEAD' ? null : updated ?? original, { status: 200, headers: resultHeaders });
}
