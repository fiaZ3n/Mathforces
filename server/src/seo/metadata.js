const SITE_NAME = 'Mathforces';
const DEFAULT_DESCRIPTION = 'Practice challenging mathematics, explore Olympiad problems, join contests, and build your problem-solving skills with Mathforces.';

export function getSiteUrl() {
  const configured = process.env.SITE_URL || process.env.PUBLIC_SITE_URL || process.env.CLIENT_URL || 'https://mathforces.fahmida.tech';
  return configured.replace(/\/+$/, '');
}

function pageFor(pathname) {
  if (pathname === '/') return { title: 'Mathforces — Think bigger. Go beyond.', description: DEFAULT_DESCRIPTION, index: true, type: 'website' };
  if (pathname === '/terms') return { title: 'Terms of Service | Mathforces', description: 'Read the terms governing use of the Mathforces mathematics learning and competition platform.', index: true };
  if (pathname === '/privacy') return { title: 'Privacy Policy | Mathforces', description: 'Learn how Mathforces handles account information and protects your privacy.', index: true };
  if (pathname === '/community-guidelines') return { title: 'Community Guidelines | Mathforces', description: 'The community standards for participating in Mathforces.', index: true };
  if (pathname === '/app/questions') return { title: 'Mathematics Problem Library | Mathforces', description: 'Browse mathematics problems by topic and difficulty, practice proofs, and build problem-solving skills.', index: true };
  if (/^\/app\/questions\/[a-f\d]{24}$/i.test(pathname)) return { title: 'Mathematics Problem | Mathforces', description: 'Explore a mathematics problem and develop a rigorous solution.', index: true };
  if (pathname === '/app/contests') return { title: 'Mathematics Contests & Examinations | Mathforces', description: 'Discover upcoming, running and completed mathematics contests on Mathforces.', index: true };
  if (/^\/app\/contests\/[^/]+$/.test(pathname)) return { title: 'Mathematics Contest | Mathforces', description: 'Contest details, schedule, rules and mathematical challenges on Mathforces.', index: true };
  if (pathname === '/app/olympiad') return { title: 'Olympiad Problem Archive | Mathforces', description: 'Explore mathematics Olympiad problems and archived examination resources on Mathforces.', index: true };
  if (pathname === '/app/olympiad/numina') return { title: 'NuminaMath Problem Collection | Mathforces', description: 'Explore public competition-style mathematics problems from the NuminaMath collection.', index: true };
  if (pathname === '/app/olympiad/imc') return { title: 'IMC Past Papers Archive | Mathforces', description: 'Browse International Mathematics Competition past papers and archived examination resources.', index: true };
  if (pathname === '/login' || pathname === '/register') return { title: `${pathname === '/login' ? 'Sign in' : 'Create an account'} | Mathforces`, description: 'Access your Mathforces mathematics workspace.', index: false };
  if (pathname.startsWith('/app/') || pathname === '/complete-profile' || pathname.startsWith('/verify-') || pathname.startsWith('/confirm-')) return { title: 'Mathforces Workspace', description: 'Your personal mathematics workspace on Mathforces.', index: false };
  return { title: 'Page not found | Mathforces', description: DEFAULT_DESCRIPTION, index: false };
}

const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function buildSeoHead(pathname = '/', overrides = {}) {
  const siteUrl = getSiteUrl();
  const page = { ...pageFor(pathname), ...overrides };
  const canonical = `${siteUrl}${pathname === '/' ? '/' : pathname}`;
  const image = `${siteUrl}/assets/space-hero.webp`;
  const robots = page.index ? 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1' : 'noindex,nofollow';
  const structuredData = overrides.structuredData || (pathname === '/' ? {
    '@context': 'https://schema.org', '@graph': [
      { '@type': 'Organization', '@id': `${siteUrl}/#organization`, name: SITE_NAME, url: `${siteUrl}/`, logo: image, description: DEFAULT_DESCRIPTION },
      { '@type': 'WebSite', '@id': `${siteUrl}/#website`, name: SITE_NAME, url: `${siteUrl}/`, publisher: { '@id': `${siteUrl}/#organization` }, inLanguage: 'en' },
      { '@type': 'EducationalOrganization', name: SITE_NAME, url: `${siteUrl}/`, description: DEFAULT_DESCRIPTION }
    ]
  } : null);
  return [
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}">`,
    `<meta name="robots" content="${robots}">`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    `<meta property="og:type" content="${page.type || 'website'}">`,
    `<meta property="og:site_name" content="Mathforces">`,
    `<meta property="og:title" content="${esc(page.title)}">`,
    `<meta property="og:description" content="${esc(page.description)}">`,
    `<meta property="og:url" content="${esc(canonical)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    `<meta property="og:image:width" content="1672">`,
    `<meta property="og:image:height" content="941">`,
    `<meta property="og:image:alt" content="Mathforces mathematics platform astronaut artwork">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(page.title)}">`,
    `<meta name="twitter:description" content="${esc(page.description)}">`,
    `<meta name="twitter:image" content="${esc(image)}">`,
    structuredData ? `<script id="${overrides.structuredData ? 'mf-route-jsonld' : 'mf-home-jsonld'}" type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>` : ''
  ].filter(Boolean).join('\n  ');
}

export function isIndexablePath(pathname) {
  return pageFor(pathname).index;
}
