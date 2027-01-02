import { TestContext } from '../test-utils.ts';
import fs from 'fs';
import path from 'path';
import { GAMES } from '../../src/games/registry.ts';
import { LANG_OPTIONS } from '../../src/utils/i18n.ts';

export async function runRoutingE2eTests(): Promise<TestContext> {
  const ctx = new TestContext('E2E - Production Routing, Multilingual Static Entrypoints & Canonical Link Integrity');

  const distDir = path.resolve('dist');
  if (!fs.existsSync(distDir)) {
    console.log('    ℹ️ dist/ not built yet. Skipping E2E static file tests until build is completed.');
    return ctx;
  }

  // 1. トップページ & SPA フォールバック (404.html)
  const indexHtml = path.join(distDir, 'index.html');
  const fallback404 = path.join(distDir, '404.html');
  ctx.assert(fs.existsSync(indexHtml), 'dist/index.html exists and is accessible');
  ctx.assert(fs.existsSync(fallback404), 'dist/404.html exists for SPA client-side fallback');

  // 2. 全55ゲームの静的ルート
  let missingGameRoutes: string[] = [];
  for (const game of GAMES) {
    const p = path.join(distDir, 'game', game.id, 'index.html');
    if (!fs.existsSync(p)) missingGameRoutes.push(game.id);
  }
  ctx.assertEqual(missingGameRoutes.length, 0, `All 55 games have dedicated static entrypoints in dist/game/<id>/index.html`);

  // 3. 多言語静的ルートの網羅性 (6言語 x 55ゲーム + 6ホーム = 336ファイル)
  let totalLocalizedPages = 0;
  for (const opt of LANG_OPTIONS) {
    const lang = opt.code;
    const isDefault = lang === 'ja';
    const homeHtml = isDefault ? path.join(distDir, 'index.html') : path.join(distDir, lang, 'index.html');
    ctx.assert(fs.existsSync(homeHtml), `Home page exists for language ${lang}`);
    if (fs.existsSync(homeHtml)) totalLocalizedPages++;

    for (const game of GAMES) {
      const gameHtml = isDefault
        ? path.join(distDir, 'game', game.id, 'index.html')
        : path.join(distDir, lang, 'game', game.id, 'index.html');
      if (fs.existsSync(gameHtml)) totalLocalizedPages++;
    }
  }
  ctx.assertEqual(totalLocalizedPages, 336, 'All 336 multilingual static route pages exist in production build');

  // 4. HTML メタデータの E2E 整合性検証
  const sampleEnGameHtml = fs.readFileSync(path.join(distDir, 'en', 'game', 'blossom-life', 'index.html'), 'utf8');
  ctx.assert(sampleEnGameHtml.includes('lang="en"'), 'English static page contains lang="en" attribute');
  ctx.assert(sampleEnGameHtml.includes('href="https://games.blossomsarchive.com/en/game/blossom-life/"'), 'English static page has correct canonical URL with trailing slash');
  ctx.assert(sampleEnGameHtml.includes('property="og:url" content="https://games.blossomsarchive.com/en/game/blossom-life/"'), 'English static page contains matching og:url');
  ctx.assert(sampleEnGameHtml.includes('application/ld+json') && sampleEnGameHtml.includes('"@type":"VideoGame"'), 'English game page contains VideoGame JSON-LD structured data');
  ctx.assert(sampleEnGameHtml.includes('hreflang="ja"'), 'English static page has alternate hreflang links');
  ctx.assert(sampleEnGameHtml.includes('hreflang="x-default"'), 'English static page includes x-default fallback');

  const jaHomeHtml = fs.readFileSync(indexHtml, 'utf8');
  ctx.assert(jaHomeHtml.includes('hreflang="ja" href="https://games.blossomsarchive.com/"'), 'Japanese home hreflang includes trailing slash');
  ctx.assert(jaHomeHtml.includes('application/ld+json') && jaHomeHtml.includes('"@type":"WebSite"'), 'Japanese home contains WebSite JSON-LD structured data');

  const fallback404Html = fs.readFileSync(fallback404, 'utf8');
  ctx.assert(!fallback404Html.includes('rel="canonical"'), 'dist/404.html does not inherit homepage canonical tag');

  ctx.assert(jaHomeHtml.includes('property="og:image" content="https://games.blossomsarchive.com/og-image.png"'), 'Homepage contains og:image meta tag');
  ctx.assert(jaHomeHtml.includes('rel="manifest" href="/manifest.webmanifest"'), 'Homepage links to PWA manifest');
  ctx.assert(fs.existsSync(path.join(distDir, 'og-image.png')), 'dist/og-image.png exists');
  ctx.assert(fs.existsSync(path.join(distDir, 'manifest.webmanifest')), 'dist/manifest.webmanifest exists');
  ctx.assert(fs.existsSync(path.join(distDir, 'icon-192.png')) && fs.existsSync(path.join(distDir, 'icon-512.png')), 'PWA icons exist in dist/');

  const sudokuHtml = fs.readFileSync(path.join(distDir, 'game', 'sudoku', 'index.html'), 'utf8');
  ctx.assert(sudokuHtml.includes('攻略のコツ・遊び方'), 'Classic game static HTML includes SEO strategy guide');
  ctx.assert(sudokuHtml.includes('https://games.blossomsarchive.com/og/sudoku.png'), 'Game page references its dedicated OGP image');
  ctx.assert(fs.existsSync(path.join(distDir, 'og', 'sudoku.png')), 'Per-game OGP image exists in dist/og/');

  const sitemapXml = fs.readFileSync(path.join(distDir, 'sitemap.xml'), 'utf8');
  const sitemapLocs = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  const nonTrailingLocs = sitemapLocs.filter((loc) => !loc.endsWith('/'));
  ctx.assertEqual(nonTrailingLocs.length, 0, 'All sitemap.xml <loc> URLs end with a trailing slash');

  return ctx;
}
