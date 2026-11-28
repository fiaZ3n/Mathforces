import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const entries = [
  ['/', 'Mathforces — The only way to learn mathematics is to do mathematics', 'Solve mathematical problems, compete in online contests and exams, share proofs, and grow with the Mathforces learning community.'],
  ['/terms', 'Terms of Service', 'Read the rules for using Mathforces, participating in contests, publishing contributions, and interacting with the community.'],
  ['/privacy', 'Privacy Policy', 'Learn what information Mathforces collects, how account and profile data is used, and how you can manage your privacy.'],
  ['/community-guidelines', 'Community Guidelines', 'Guidelines for respectful mathematical discussion, original work, fair contests, and safe community participation.'],
  ['/login', 'Sign in', 'Sign in to your Mathforces account and continue solving, learning, and competing.'],
  ['/register', 'Create an account', 'Join Mathforces to practice mathematics, participate in events, contribute learning resources, and track progress.'],
];

function setMeta(attribute, key, content) {
  let node = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!node) { node = document.createElement('meta'); node.setAttribute(attribute, key); document.head.appendChild(node); }
  node.setAttribute('content', content);
}

export default function SeoManager() {
  const location = useLocation();
  useEffect(() => {
    const path = location.pathname;
    const entry = entries.find(([route]) => route === path) || (path.startsWith('/app')
      ? ['app', 'Mathforces workspace', 'Your Mathforces workspace for problems, contests, exams, discussions, results, and mathematical progress.']
      : ['other', 'Mathforces', 'Explore mathematical problems, contests, exams, and community learning on Mathforces.']);
    const [route, title, description] = entry;
    const publicIndexable = route === '/' || route === '/terms' || route === '/privacy' || route === '/community-guidelines';
    const siteUrl = (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/$/, '');
    const canonical = `${siteUrl}${path === '/' ? '/' : path}`;
    document.title = title;
    setMeta('name', 'description', description);
    setMeta('name', 'robots', publicIndexable ? 'index,follow,max-image-preview:large' : 'noindex,nofollow');
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:site_name', 'Mathforces');
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', canonical);
    setMeta('property', 'og:image', `${siteUrl}/assets/space-hero.webp`);
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', description);
    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
    link.href = canonical;
  }, [location.pathname]);
  return null;
}
