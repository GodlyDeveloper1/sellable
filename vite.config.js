import { defineConfig } from 'vite';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
// Absolute URL for canonical / Open Graph / sitemap. On Vercel this is the production domain automatically.
const SITE = (process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : 'http://localhost:3000')).replace(/\/$/, '');
const pages = readdirSync(root).filter((f) => f.endsWith('.html'));
const part = (n) => readFileSync(resolve(root, 'partials', n + '.html'), 'utf8');

// Shared nav + footer are stitched into every page at build time, so they're in the HTML
// (no flash, crawlable). Each page marks its own nav link with <body data-page="...">.
function shell() {
  return {
    name: 'sellable-shell',
    transformIndexHtml(html) {
      const page = (html.match(/data-page="([^"]+)"/) || [])[1] || '';
      const app = /data-shell="app"/.test(html); // app pages get the sidebar / tab bar shell
      return html
        .replace('<!--@nav-->', part(app ? 'app-nav' : 'nav').replaceAll(`data-nav="${page}"`, `data-nav="${page}" aria-current="page"`))
        .replace('<!--@foot-->', part(app ? 'app-foot' : 'foot'))
        .replace('<!--@head-->', part('head'))
        .replaceAll('%SITE%', SITE);
    },
    // agents.md, llms.txt, robots.txt and sitemap.xml carry absolute URLs, so they're built here too
    generateBundle() {
      for (const f of readdirSync(resolve(root, 'templates')))
        this.emitFile({ type: 'asset', fileName: f, source: readFileSync(resolve(root, 'templates', f), 'utf8').replaceAll('%SITE%', SITE) });
      const urls = pages.filter((f) => f !== '404.html').map((f) => `  <url><loc>${SITE}/${f === 'index.html' ? '' : f.replace('.html', '')}</loc></url>`);
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n` });
    },
  };
}

export default defineConfig({
  define: { 'process.env.NODE_DEBUG': 'false' },
  plugins: [shell()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: Object.fromEntries(pages.map((f) => [f.replace('.html', ''), resolve(root, f)])) },
  },
});
