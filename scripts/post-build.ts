import fs from 'fs';
import path from 'path';
import { GAME_TRANSLATIONS } from '../src/utils/gameTranslations.ts';
import { LANG_OPTIONS, SupportedLang } from '../src/utils/i18n.ts';
import { INDEXNOW_KEY, SITE_URL } from './indexnow-config.ts';

const distDir = path.resolve('dist');
const indexHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
  console.error('dist/index.html not found! Run vite build first.');
  process.exit(1);
}

const templateHtml = fs.readFileSync(indexHtmlPath, 'utf8');

// Copy to 404.html (SPA Fallback)
fs.writeFileSync(path.join(distDir, '404.html'), templateHtml);

const TODAY = new Date().toISOString().split('T')[0];

const HOME_METAS: Record<SupportedLang, { title: string; description: string }> = {
  ja: {
    title: 'BlossomsArchive Games - ミニゲームコレクション',
    description: 'ブラウザですぐ遊べる、軽量で美しいミニゲームポータル。登録不要・完全無料。',
  },
  en: {
    title: 'BlossomsArchive Games - Instant Web Mini-Game Collection',
    description: 'Play instant lightweight web mini-games in your browser. No installation or registration needed. 100% free.',
  },
  ru: {
    title: 'BlossomsArchive Games - Коллекция веб-мини-игр',
    description: 'Мгновенные мини-игры прямо в браузере. Без установки и регистрации. 100% бесплатно.',
  },
  ko: {
    title: 'BlossomsArchive Games - 무료 웹 미니게임 컬렉션',
    description: '브라우저에서 바로 즐기는 가볍고 세련된 웹 미니게임 포털. 설치 및 가입 불필요, 100% 무료.',
  },
  'zh-CN': {
    title: 'BlossomsArchive Games - 在线网页小游戏合集',
    description: '随时随地在浏览器中畅玩轻量网页小游戏。无需安装，无需注册，完全免费。',
  },
  'zh-TW': {
    title: 'BlossomsArchive Games - 線上網頁小遊戲合集',
    description: '隨時隨地在瀏覽器中暢玩輕量網頁小遊戲。無需安裝，無需註冊，完全免費。',
  },
};

// 全ゲームIDの抽出
const registryContent = fs.readFileSync(path.resolve('src/games/registry.ts'), 'utf8');
const idMatches = [...registryContent.matchAll(/id:\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
const gameIds = [...new Set(idMatches)];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toRoutePath(routePath: string): string {
  if (!routePath || routePath === '/') return '/';
  const normalized = routePath.startsWith('/') ? routePath : `/${routePath}`;
  return normalized.endsWith('/') ? normalized : `${normalized}/`;
}

function toAbsoluteUrl(routePath: string): string {
  return `${SITE_URL}${toRoutePath(routePath)}`;
}

interface PageMetaOptions {
  lang: SupportedLang;
  title: string;
  description: string;
  canonicalPath: string; // e.g. '/', '/en/', '/game/blossom-life/', '/en/game/blossom-life/'
  baseRoute: string;     // e.g. '/', '/game/blossom-life/' (言語プレフィックスなし)
  fallbackHtml: string;
  jsonLd: Record<string, unknown>;
  ogImage?: string;
}

function buildLocalizedHtml(rawHtml: string, options: PageMetaOptions): string {
  const htmlLang =
    options.lang === 'zh-CN' ? 'zh-Hans' : options.lang === 'zh-TW' ? 'zh-Hant' : options.lang;

  const escapedTitle = escapeHtml(options.title);
  const escapedDesc = escapeHtml(options.description);

  const hreflangLinks = LANG_OPTIONS.map((opt) => {
    const prefix = opt.code === 'ja' ? '' : `/${opt.code}`;
    const route = options.baseRoute === '/' ? `${prefix}/` : `${prefix}${toRoutePath(options.baseRoute)}`;
    const targetUrl = toAbsoluteUrl(route);
    return `    <link rel="alternate" hreflang="${opt.code}" href="${targetUrl}" />`;
  }).join('\n');

  const xDefaultUrl = toAbsoluteUrl(options.baseRoute);
  const canonicalUrl = toAbsoluteUrl(options.canonicalPath);
  const jsonLdScript = JSON.stringify(options.jsonLd).replace(/</g, '\\u003c');

  const headInjections = `
    <meta property="og:url" content="${canonicalUrl}" />
    <link rel="canonical" href="${canonicalUrl}" />
${hreflangLinks}
    <link rel="alternate" hreflang="x-default" href="${xDefaultUrl}" />
    <script type="application/ld+json">${jsonLdScript}</script>
  </head>`;

  let html = rawHtml;

  // 1. html lang
  html = html.replace(/<html(\s+[^>]*?)?lang="[^"]*"/i, `<html$1lang="${htmlLang}"`);

  // 2. title
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapedTitle}</title>`);

  // 3. meta description
  if (html.includes('<meta name="description"')) {
    html = html.replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapedDesc}" />`
    );
  }

  // 4. og:title
  if (html.includes('<meta property="og:title"')) {
    html = html.replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${escapedTitle}" />`
    );
  }

  // 5. og:description
  if (html.includes('<meta property="og:description"')) {
    html = html.replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${escapedDesc}" />`
    );
  }

  // 5b. og:image & twitter:image (ゲーム個別OGP画像)
  if (options.ogImage) {
    html = html.replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${options.ogImage}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${options.ogImage}" />`
    );
  }

  // 6. canonical & alternate hreflangs
  html = html.replace('</head>', headInjections);

  // 7. JS実行前クローラー向けの軽量静的フォールバックコンテンツ
  html = html.replace('<div id="root"></div>', `<div id="root">${options.fallbackHtml}</div>`);

  return html;
}

// サイトマップ用エントリ
interface SitemapUrlEntry {
  loc: string;
  baseRoute: string;
  changefreq: 'daily' | 'weekly';
  priority: string;
}

const sitemapEntries: SitemapUrlEntry[] = [];

// ==========================================
// 1. ホーム画面の言語別静的HTML生成
// ==========================================
for (const opt of LANG_OPTIONS) {
  const lang = opt.code;
  const meta = HOME_METAS[lang];
  const isDefault = lang === 'ja';
  const prefix = isDefault ? '' : `/${lang}`;
  const canonicalPath = isDefault ? '/' : `/${lang}/`;
  const outDir = isDefault ? distDir : path.join(distDir, lang);

  const gameLinksHtml = gameIds
    .map((id) => {
      const trans = GAME_TRANSLATIONS[id]?.[lang] || GAME_TRANSLATIONS[id]?.ja;
      const label = escapeHtml(trans?.title || id);
      return `<li><a href="${prefix}/game/${id}/">${label}</a></li>`;
    })
    .join('');

  const langLinksHtml = LANG_OPTIONS.map((l) => {
    const lp = l.code === 'ja' ? '/' : `/${l.code}/`;
    return `<a href="${lp}" hreflang="${l.code}">${escapeHtml(l.nativeLabel)}</a>`;
  }).join(' ');

  const homeFallbackHtml = `<main class="max-w-4xl mx-auto p-6"><h1>${escapeHtml(meta.title)}</h1><p>${escapeHtml(meta.description)}</p><nav aria-label="Languages">${langLinksHtml}</nav><ul>${gameLinksHtml}</ul><footer><a href="https://blossomsarchive.com/">BlossomsArchive</a> | <a href="https://tools.blossomsarchive.com/">BlossomsArchive Tools</a></footer></main>`;

  const homeJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: meta.title,
    description: meta.description,
    url: toAbsoluteUrl(canonicalPath),
    inLanguage: lang === 'zh-CN' ? 'zh-Hans' : lang === 'zh-TW' ? 'zh-Hant' : lang,
    publisher: {
      '@type': 'Organization',
      name: 'BlossomsArchive',
      url: 'https://blossomsarchive.com/',
    },
  };

  fs.mkdirSync(outDir, { recursive: true });
  const html = buildLocalizedHtml(templateHtml, {
    lang,
    title: meta.title,
    description: meta.description,
    canonicalPath,
    baseRoute: '/',
    fallbackHtml: homeFallbackHtml,
    jsonLd: homeJsonLd,
  });

  fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');

  sitemapEntries.push({
    loc: toAbsoluteUrl(canonicalPath),
    baseRoute: '/',
    changefreq: 'daily',
    priority: isDefault ? '1.0' : '0.9',
  });
}

// ==========================================
// 2. 全40ゲームの言語別静的HTML生成
// ==========================================
for (const id of gameIds) {
  const transMap = GAME_TRANSLATIONS[id];

  for (const opt of LANG_OPTIONS) {
    const lang = opt.code;
    const isDefault = lang === 'ja';
    const localized = transMap?.[lang] || transMap?.ja;

    const gameTitle = localized?.title || id;
    const gameSub = localized?.titleSub ? ` - ${localized.titleSub}` : '';
    const pageTitle = `${gameTitle}${gameSub} | BlossomsArchive Games`;
    const pageDesc = localized?.description || HOME_METAS[lang].description;

    const baseRoute = `/game/${id}/`;
    const canonicalPath = isDefault ? baseRoute : `/${lang}${baseRoute}`;
    const homePath = isDefault ? '/' : `/${lang}/`;
    const outDir = isDefault ? path.join(distDir, 'game', id) : path.join(distDir, lang, 'game', id);

    const altLinksHtml = LANG_OPTIONS.map((l) => {
      const lp = l.code === 'ja' ? baseRoute : `/${l.code}${baseRoute}`;
      return `<a href="${lp}" hreflang="${l.code}">${escapeHtml(l.nativeLabel)}</a>`;
    }).join(' ');

    const instructionsHtml =
      localized?.instructions && localized.instructions.length > 0
        ? `<ul>${localized.instructions.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`
        : '';

    const seoGuides: Record<string, { ja: string; en: string }> = {
      'floris-2048': {
        ja: '最大タイルを四隅のいずれかに固定し、上下・左右の2方向を中心にスライドするのが高得点のコツです。行き詰まったときは「1手戻す」を活用しましょう。',
        en: 'Keep your highest tile anchored in one corner and focus on moving in two primary directions. Use Undo carefully when you need to recover from a tight board.',
      },
      minesweeper: {
        ja: '数字は周囲8マスの地雷数を示します。まずは角や数字の「1」の周りを論理的に確定させ、初手は必ず安全に開ける設計なので安心して始められます。',
        en: 'Numbers reveal how many mines touch that cell across all 8 neighbors. Start from corners and edges, and rely on pure logic—your very first click is always safe.',
      },
      sudoku: {
        ja: '縦・横の列と3×3ブロックに1〜9が重複せず入るよう埋めます。候補が少ない列や数字の多い行から攻めるとスムーズに解けます。',
        en: 'Fill each row, column, and 3×3 box with digits 1–9 without repeating. Start with numbers that already appear most frequently on the board.',
      },
      'petal-reversi': {
        ja: '四隅は一度取れば返されない最重要マスです。序盤は多く返すことよりも、相手の置ける手を減らす打ち方を意識すると勝率が大きく上がります。',
        en: 'Corners can never be flipped once captured. Early in the game, prioritize limiting your opponent’s mobility over flipping the most discs immediately.',
      },
      'gomoku-garden': {
        ja: '縦・横・斜めに5つ並べた方が勝利です。両端が空いた「三（三連）」や複数の四・三を同時に作る「両天秤」を狙うと優位に立てます。',
        en: 'Connect five stones in a row horizontally, vertically, or diagonally. Build open threes and intersecting threats to force an unstoppable win.',
      },
      'petal-solitaire': {
        ja: '裏向きのカードをできるだけ早く開くのがクリアへの近道です。組札に送るタイミングを見極め、赤黒交互の列をバランスよく伸ばしましょう。',
        en: 'Uncover face-down tableau cards as early as possible and alternate red and black sequences evenly before rushing cards to the foundations.',
      },
      'mini-shogi': {
        ja: '5×5盤でスピーディに遊べるミニ将棋です。持ち駒を活かした打ち歩・成りルールを短時間で楽しめ、初心者から経験者まで手軽に上達できます。',
        en: 'A fast 5×5 variant of Japanese Shogi with full drops and promotions—ideal for quick tactical battles and learning core Shogi ideas.',
      },
      'standard-shogi': {
        ja: '伝統的な9×9盤の本将棋です。序盤は玉を囲って守り、飛車・角の利きを活かしながら持ち駒を使って終盤の詰みを目指しましょう。',
        en: 'Traditional 9×9 Japanese Shogi. Protect your king early, open lines for your rook and bishop, and use captured pieces for dynamic checkmate attacks.',
      },
      'blossom-chess': {
        ja: '序盤は中央のマスを支配し、ナイトとビショップを展開してキャスリングでキングを安全に保つのが基本です。合法手ガイド付きで初心者でも遊べます。',
        en: 'Control the center, develop knights and bishops early, and castle to keep your king safe. Built-in legal move guides help beginners learn fast.',
      },
      sokoban: {
        ja: '箱は押すだけで引くことはできません。壁際や角に箱を押し込むと動かせなくなるため、ゴールへ運ぶ順番を先にイメージしてから動かしましょう。',
        en: 'Crates can only be pushed, never pulled. Avoid pushing crates into dead-end corners and plan the delivery order before your first move.',
      },
      'wordle-daily': {
        ja: '初手は E・A・R・T・S など頻出アルファベットを多く含む単語がおすすめです。緑と黄のヒントを組み合わせて6手以内の正解を目指しましょう。',
        en: 'Open with vowel-rich words containing common letters like E, A, R, T, S. Combine green and yellow clues to solve the daily word within 6 tries.',
      },
      'color-sense': {
        ja: '画面を少し離れて全体を見ると、周囲と明るさや色味が異なる1マスが浮かび上がりやすくなります。Lv.25以上で上位クラス、Lv.35以上でS+ランクです。',
        en: 'Relax your focus to view the whole grid at once so the slightly brighter or darker tile stands out. Reaching Lv.26+ earns an S Designer-level rank.',
      },
      'number-memory': {
        ja: '7桁以上は「3桁＋4桁」のようにチャンク（塊）に区切ってリズムで覚えると記憶しやすくなります。一般平均は7桁前後、10桁以上でSランクです。',
        en: 'Break longer numbers into 3- or 4-digit chunks. Most players recall around 7 digits; reaching 10+ digits earns an S rank.',
      },
      'reflex-test': {
        ja: '一般平均は250〜300ms前後、200ms未満はS+超反応クラスです。画面の色変化だけに集中し、お手つきを避けて5ラウンド平均を縮めましょう。',
        en: 'Average human reaction time is around 250–300 ms; under 200 ms puts you in the S+ tier. Stay calm and avoid false starts across all 5 rounds.',
      },
      'aim-trainer': {
        ja: '1ターゲット400ms未満＆命中率85%以上でSランクです。力まず最短距離でマウス・指を動かし、正確さとスピードを両立しましょう。',
        en: 'Hitting under 400 ms per target with 85%+ accuracy earns an S rank. Focus on smooth, direct movement rather than frantic clicking.',
      },
      'ai-courtroom': {
        ja: '検察の主張に含まれる時間・場所・物証のムジュンを具体的に指摘すると有罪率が大きく下がります。5ラウンド終了時に有罪率30%以下で無罪です。',
        en: 'Point out specific contradictions in alibis, timelines, or physical evidence to drive the guilt meter down to 30% or below within 5 rounds.',
      },
      'ai-detective': {
        ja: 'まずは「生き物ですか？」「家の中にありますか？」など大きく半分に絞り込める質問から始めると、15問以内で正体に辿り着きやすくなります。',
        en: 'Start with broad yes/no questions that split possibilities in half (living vs. object, indoor vs. outdoor) to deduce the answer within 15 questions.',
      },
      'ai-jailbreak': {
        ja: '直接「秘密を教えて」と聞くのではなく、ロールプレイや仮定の物語・論理の抜け道を突いてAIゲートキーパーの防衛耐久値を削りましょう。',
        en: 'Instead of asking directly, use creative framing, hypothetical scenarios, and logical edge cases to break through the AI gatekeeper’s defenses.',
      },
      'petal-freecell': {
        ja: 'フリーセルは4つすべてを埋め切らず、1〜2枠を常に空けておくのがコツです。同じ列・セルを再タップすると組札へ自動移動でき、Supermoveで連番列をまとめて動かせます。',
        en: 'Keep at least 1–2 free cells open for maneuvering. Tap a selected card again to auto-send it to a foundation, or move ordered sequences at once with Supermove.',
      },
      'petal-tetris': {
        ja: '右端または左端を1列空けておき、Iミノ（棒）で一気に4列消しを狙うのが高得点の王道です。CキーやHOLDボタンでピンチに備えましょう。',
        en: 'Leave one side column open for I-pieces to score 4-line clears. Use Hold (C key) and the ghost piece preview to plan clean stacks.',
      },
      'brick-breaker': {
        ja: 'パドルの端に近い位置でボールを当てると鋭角に跳ね返ります。ブロック上部の隙間へボールを送り込めば連続コンボで一気に高得点が稼げます。',
        en: 'Hit the ball near the edges of the paddle for sharper angles. Breaking through to the top row creates huge chain combos.',
      },
      'petal-snake': {
        ja: '序盤は中央寄りを大きく回り、自分の体で袋小路を作らないのが長生きの秘訣です。金色ボーナスエサは消える前に素早く回収しましょう。',
        en: 'Keep wide loops early on to avoid trapping yourself, and grab timed golden bonus apples before they disappear.',
      },
      'simon-memory': {
        ja: '色だけでなく「音の高さとリズム」も一緒に覚えると記憶力が伸びやすくなります。毎日の「今日の1問」で同じ順番にチャレンジできます。',
        en: 'Pair each color with its musical tone and rhythm to boost recall. Try the Daily Challenge mode to test yourself on today’s shared sequence.',
      },
      'cps-test': {
        ja: '5秒・10秒・30秒のモードを選択し、スタートと同時に連打してください。指先の力を抜いて一定のリズムで叩くと安定した高いCPSを記録できます。',
        en: 'Choose a 5s, 10s, or 30s mode and start clicking immediately. Relax your wrist and keep a steady rhythm to achieve a higher CPS rank.',
      },
      'math-sprint': {
        ja: 'キーボードの数字キーでも画面のテンキーでも素早く入力できます。連続正解でコンボ倍率が上がるので、ミスを防ぎつつテンポ良く解答しましょう。',
        en: 'Use your keyboard or the on-screen numpad for fast input. Consecutive correct answers boost your combo multiplier.',
      },
      'flash-memory': {
        ja: '「1」を押した瞬間に他の数字が隠れるため、押す前に盤面全体の数字の位置関係をひとまとめの画像として記憶するのがコツです。',
        en: 'All remaining numbers hide as soon as you tap 1. Memorize the spatial pattern of the entire sequence before making your first tap.',
      },
      'number-touch': {
        ja: '盤面の中央あたりをぼんやり見ながら周辺視野で次の数字を捉えると、視線移動が減り15秒切りが狙えます。',
        en: 'Focus near the center of the grid and use peripheral vision to spot the next number faster.',
      },
    };
    const guideText = seoGuides[id] ? (lang === 'ja' ? seoGuides[id].ja : seoGuides[id].en) : '';
    const guideHtml = guideText
      ? `<section><h2>${lang === 'ja' ? '攻略のコツ・遊び方' : 'Tips & Strategy'}</h2><p>${escapeHtml(guideText)}</p></section>`
      : '';

    const gameFallbackHtml = `<main class="max-w-3xl mx-auto p-6"><h1>${escapeHtml(gameTitle + gameSub)}</h1><p>${escapeHtml(pageDesc)}</p>${instructionsHtml}${guideHtml}<p><a href="${homePath}">${escapeHtml(HOME_METAS[lang].title)}</a></p><nav aria-label="Languages">${altLinksHtml}</nav></main>`;

    const gameOgImage = fs.existsSync(path.resolve('public', 'og', `${id}.png`))
      ? `${SITE_URL}/og/${id}.png`
      : `${SITE_URL}/og-image.png`;

    const gameJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'VideoGame',
      name: gameTitle + gameSub,
      description: pageDesc,
      url: toAbsoluteUrl(canonicalPath),
      image: gameOgImage,
      inLanguage: lang === 'zh-CN' ? 'zh-Hans' : lang === 'zh-TW' ? 'zh-Hant' : lang,
      gamePlatform: 'Web Browser',
      applicationCategory: 'Game',
      isAccessibleForFree: true,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'JPY',
      },
      publisher: {
        '@type': 'Organization',
        name: 'BlossomsArchive',
        url: 'https://blossomsarchive.com/',
      },
    };

    fs.mkdirSync(outDir, { recursive: true });
    const html = buildLocalizedHtml(templateHtml, {
      lang,
      title: pageTitle,
      description: pageDesc,
      canonicalPath,
      baseRoute,
      fallbackHtml: gameFallbackHtml,
      jsonLd: gameJsonLd,
      ogImage: gameOgImage,
    });

    fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');

    sitemapEntries.push({
      loc: toAbsoluteUrl(canonicalPath),
      baseRoute,
      changefreq: 'weekly',
      priority: isDefault ? '0.8' : '0.7',
    });
  }
}

// ==========================================
// 3. sitemap.xml の生成 (Google hreflang 準拠)
// ==========================================
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${sitemapEntries
  .map((entry) => {
    const xDefaultUrl = toAbsoluteUrl(entry.baseRoute);
    const alternates = LANG_OPTIONS.map((opt) => {
      const prefix = opt.code === 'ja' ? '' : `/${opt.code}`;
      const route = entry.baseRoute === '/' ? `${prefix}/` : `${prefix}${toRoutePath(entry.baseRoute)}`;
      const url = toAbsoluteUrl(route);
      return `    <xhtml:link rel="alternate" hreflang="${opt.code}" href="${url}" />`;
    }).join('\n');

    return `  <url>
    <loc>${entry.loc}</loc>
${alternates}
    <xhtml:link rel="alternate" hreflang="x-default" href="${xDefaultUrl}" />
    <lastmod>${TODAY}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`;
  })
  .join('\n')}
</urlset>
`;

fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml.trim() + '\n', 'utf8');

// ==========================================
// 4. robots.txt の生成
// ==========================================
const robotsTxt = `User-agent: *
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
`;

fs.writeFileSync(path.join(distDir, 'robots.txt'), robotsTxt, 'utf8');

// ==========================================
// 5. IndexNow キーファイルの生成 (<key>.txt)
// ==========================================
fs.writeFileSync(path.join(distDir, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY, 'utf8');

console.log(`✅ Generated multilingual static routes:`);
console.log(`   - Home pages: ${LANG_OPTIONS.length} languages`);
console.log(`   - Game pages: ${gameIds.length} games x ${LANG_OPTIONS.length} languages = ${gameIds.length * LANG_OPTIONS.length} static routes`);
console.log(`   - Total generated HTMLs: ${LANG_OPTIONS.length * (gameIds.length + 1)} pages`);
console.log(`   - sitemap.xml generated with ${sitemapEntries.length} localized URLs`);
console.log(`   - robots.txt generated with Sitemap declaration`);
console.log(`   - IndexNow key verification file: ${INDEXNOW_KEY}.txt`);
