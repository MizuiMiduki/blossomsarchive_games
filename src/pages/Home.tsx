import { Component, createSignal, For, Show, createMemo, onSettled } from 'solid-js';
import { Link } from '../components/Link.tsx';
import confetti from 'canvas-confetti';
import { GAMES, GameCategory } from '../games/registry.ts';
import {
  PlayIcon,
  HeartIcon,
  SearchIcon,
  SunIcon,
  MoonIcon,
  VolumeIcon,
  VolumeXIcon,
  AwardIcon,
  GamepadIcon,
  SyncIcon,
  CheckIcon,
} from '../components/Icons.tsx';
import { LanguageSelector } from '../components/LanguageSelector.tsx';
import { t, getLang } from '../utils/i18n.ts';
import { getLocalizedGame } from '../utils/gameTranslations.ts';
import { sound } from '../utils/sound.ts';
import {
  loadAppData,
  saveAppData,
  toggleFavorite,
  exportBackupJson,
  importBackupJson,
  AppData,
} from '../utils/storage.ts';
import {
  createSyncUrl,
  createQrCodeDataUrl,
  deserializeFromSync,
  mergeIncomingData,
} from '../utils/sync.ts';
import AdSense from '../components/AdSense.tsx';
import { trackEvent } from '../utils/analytics.ts';

const HOME_TOP_AD_SLOT = import.meta.env.VITE_ADSENSE_SLOT_HOME_TOP;
const HOME_BOTTOM_AD_SLOT = import.meta.env.VITE_ADSENSE_SLOT_HOME_BOTTOM;

const BADGE_TRANSLATIONS: Record<string, Record<string, string>> = {
  人気: { en: 'Popular', ru: 'Популярное', ko: '인기', 'zh-CN': '热门', 'zh-TW': '熱門' },
  定番: { en: 'Classic', ru: 'Классика', ko: '정석', 'zh-CN': '经典', 'zh-TW': '經典' },
  名作: { en: 'Masterpiece', ru: 'Хит', ko: '명작', 'zh-CN': '名作', 'zh-TW': '名作' },
  パズル: { en: 'Puzzle', ru: 'Пазл', ko: '퍼즐', 'zh-CN': '益智', 'zh-TW': '益智' },
  爽快: { en: 'Fast-Paced', ru: 'Драйв', ko: '상쾌', 'zh-CN': '爽快', 'zh-TW': '爽快' },
  AI生成: { en: 'AI Gen', ru: 'ИИ', ko: 'AI 생성', 'zh-CN': 'AI生成', 'zh-TW': 'AI生成' },
  ローカルAI: { en: 'Local AI', ru: 'Лок. ИИ', ko: '로컬 AI', 'zh-CN': '本地AI', 'zh-TW': '本機AI' },
  体感AR: { en: 'Motion AR', ru: 'AR', ko: '체감 AR', 'zh-CN': '体感AR', 'zh-TW': '體感AR' },
  顔認識: { en: 'Face AR', ru: 'AR Лицо', ko: '얼굴 인식', 'zh-CN': '面部AR', 'zh-TW': '臉部AR' },
  空間AR: { en: 'Spatial AR', ru: 'AR 3D', ko: '공간 AR', 'zh-CN': '空间AR', 'zh-TW': '空間AR' },
  物理AR: { en: 'Physics AR', ru: 'Физика AR', ko: '물리 AR', 'zh-CN': '物理AR', 'zh-TW': '物理AR' },
  探索AR: { en: 'Explore AR', ru: 'Поиск AR', ko: '탐색 AR', 'zh-CN': '探索AR', 'zh-TW': '探索AR' },
  癒やし: { en: 'Relaxing', ru: 'Релакс', ko: '힐링', 'zh-CN': '治愈', 'zh-TW': '療癒' },
  会話AI: { en: 'Chat AI', ru: 'Чат ИИ', ko: '대화 AI', 'zh-CN': '对话AI', 'zh-TW': '對話AI' },
  心理戦AI: { en: 'Mind AI', ru: 'ИИ Психо', ko: '심리전 AI', 'zh-CN': '心理战AI', 'zh-TW': '心理戰AI' },
  思考力: { en: 'Logic', ru: 'Логика', ko: '사고력', 'zh-CN': '逻辑', 'zh-TW': '邏輯' },
  検定: { en: 'Test', ru: 'Тест', ko: '검정', 'zh-CN': '测验', 'zh-TW': '測驗' },
  リモート協力: { en: 'Co-op', ru: 'Кооп', ko: '협동', 'zh-CN': '联机合作', 'zh-TW': '連線合作' },
  リモート対戦: { en: 'Vs Online', ru: 'Онлайн', ko: '온라인 대전', 'zh-CN': '联机对战', 'zh-TW': '連線對戰' },
};

function getLocalizedBadge(badge: string | undefined): string {
  if (!badge) return '';
  const lang = getLang();
  if (lang === 'ja') return badge;
  return BADGE_TRANSLATIONS[badge]?.[lang] || badge;
}

export const Home: Component = () => {
  const [appData, setAppData] = createSignal<AppData>(loadAppData());
  const [searchQuery, setSearchQuery] = createSignal('');
  const [selectedCategory, setSelectedCategory] = createSignal<GameCategory | 'favorite'>('all');
  
  // モーダル管理
  const [showDataModal, setShowDataModal] = createSignal(false);
  const [modalTab, setModalTab] = createSignal<'qr' | 'json'>('qr');
  const [qrCodeDataUrl, setQrCodeDataUrl] = createSignal<string>('');
  const [syncUrlText, setSyncUrlText] = createSignal('');
  const [copyStatus, setCopyStatus] = createSignal(false);
  const [backupJsonText, setBackupJsonText] = createSignal('');
  const [importStatus, setImportStatus] = createSignal<string | null>(null);

  // URL経由の自動同期受信モーダル
  const [pendingSyncData, setPendingSyncData] = createSignal<Partial<AppData> | null>(null);

  // 起動時のURL同期チェック ＆ 最新セーブデータ同期
  onSettled(() => {
    setAppData(loadAppData());

    // 旧式ハッシュURL (#/game/...) からの自動リダイレクト対応
    if (window.location.hash.startsWith('#/')) {
      const cleanRoute = window.location.hash.slice(1);
      window.history.replaceState(null, '', cleanRoute);
    }

    let encoded: string | null = null;
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.has('sync')) {
      encoded = searchParams.get('sync');
    } else {
      const hash = window.location.hash;
      const syncIndex = hash.indexOf('sync=');
      if (syncIndex !== -1) {
        encoded = hash.slice(syncIndex + 5).split('&')[0];
      }
    }

    if (encoded) {
      const data = deserializeFromSync(encoded);
      if (data) {
        sound.playVictory();
        setPendingSyncData(data);
        // URLの同期パラメータを消去して履歴をクリーンに保つ
        window.history.replaceState(null, '', window.location.pathname);
      }
    }
  });

  // 同期データの受諾
  const acceptSync = () => {
    const incoming = pendingSyncData();
    if (!incoming) return;

    sound.playVictory();
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
    });

    const { merged } = mergeIncomingData(incoming);
    setAppData(merged);
    setPendingSyncData(null);
  };

  // ダークモード適用
  const toggleTheme = () => {
    sound.playPop(480);
    const current = appData();
    const nextDark = !current.settings.darkMode;
    const next = {
      ...current,
      settings: { ...current.settings, darkMode: nextDark },
    };
    saveAppData(next);
    setAppData(next);
    if (nextDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  // サウンドミュート切り替え
  const toggleSound = () => {
    const current = appData();
    const nextMuted = !current.settings.soundMuted;
    const next = {
      ...current,
      settings: { ...current.settings, soundMuted: nextMuted },
    };
    saveAppData(next);
    setAppData(next);
    sound.setMuted(nextMuted);
    sound.playPop(440);
  };

  // お気に入り切り替え
  const onToggleFav = (gameId: string, e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    sound.playPop(520);
    const wasFav = appData().favorites.includes(gameId);
    toggleFavorite(gameId);
    setAppData(loadAppData());
    trackEvent('favorite_toggle', { game_id: gameId, action: wasFav ? 'remove' : 'add' });
  };

  // フィルタリング処理
  const filteredGames = createMemo(() => {
    getLang(); // 言語シグナルを購読
    const query = searchQuery().toLowerCase().trim();
    const cat = selectedCategory();
    const favs = appData().favorites;

    return GAMES.filter((g) => {
      const loc = getLocalizedGame(g.id, g);
      const matchesSearch =
        !query ||
        g.title.toLowerCase().includes(query) ||
        g.titleJp.includes(query) ||
        g.description.includes(query) ||
        loc.title.toLowerCase().includes(query) ||
        loc.titleSub.toLowerCase().includes(query) ||
        loc.description.toLowerCase().includes(query);

      if (!matchesSearch) return false;

      if (cat === 'all') return true;
      if (cat === 'favorite') return favs.includes(g.id);
      return g.category === cat;
    });
  });

  // カテゴリタブの多言語リアクティブ対応
  const categoryTabs = createMemo(() => [
    { id: 'all' as const, label: `${t('catAll')} (${GAMES.length})` },
    { id: 'ar' as const, label: t('catAr') },
    { id: 'ai' as const, label: t('catAi') },
    { id: 'board' as const, label: t('catBoard') },
    { id: 'puzzle' as const, label: t('catPuzzle') },
    { id: 'card' as const, label: t('catCard') },
    { id: 'casual' as const, label: t('catCasual') },
    { id: 'action' as const, label: t('catAction') },
    { id: 'favorite' as const, label: appData().favorites.length > 0 ? `${t('catFavorite')} (${appData().favorites.length})` : t('catFavorite') },
  ]);

  // 日付シードで毎日同じ3本を選ぶ「今日のピックアップ」
  const dailyPicks = createMemo(() => {
    const now = new Date();
    const seed = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const picks: typeof GAMES = [];
    const used = new Set<number>();
    let n = seed;
    while (picks.length < Math.min(3, GAMES.length)) {
      n = (n * 1103515245 + 12345) & 0x7fffffff;
      const idx = n % GAMES.length;
      if (!used.has(idx)) {
        used.add(idx);
        picks.push(GAMES[idx]);
      }
    }
    return picks;
  });

  // 連続プレイ記録（ストリーク） & 本日のデイリーチャレンジ進捗
  const streakCount = () => appData().streak?.current || 0;
  const bestStreak = () => appData().streak?.best || 0;

  const DAILY_CHALLENGE_IDS = ['wordle-daily', 'sudoku', 'minesweeper', 'simon-memory'] as const;
  const dailyChallengeGames = createMemo(() =>
    DAILY_CHALLENGE_IDS.map((id) => GAMES.find((g) => g.id === id)).filter((g): g is (typeof GAMES)[number] => Boolean(g))
  );
  const isPlayedToday = (gameId: string) => {
    const last = appData().stats[gameId]?.lastPlayedAt || 0;
    if (!last) return false;
    const d = new Date(last);
    const now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  };
  const dailyCompletedCount = () => dailyChallengeGames().filter((g) => isPlayedToday(g.id)).length;

  // データ同期モーダルを開く
  const handleOpenDataModal = async () => {
    sound.playPop(440);
    const data = loadAppData();
    const url = createSyncUrl(data);
    setSyncUrlText(url);
    setBackupJsonText(exportBackupJson());
    setImportStatus(null);
    setCopyStatus(false);
    setShowDataModal(true);

    // QRコード生成
    const qr = await createQrCodeDataUrl(url);
    setQrCodeDataUrl(qr);
  };

  // 同期URLをクリップボードにコピー
  const handleCopySyncUrl = async () => {
    sound.playPop(520);
    try {
      await navigator.clipboard.writeText(syncUrlText());
      setCopyStatus(true);
      setTimeout(() => setCopyStatus(false), 2000);
    } catch {
      // fallback
    }
  };

  // バックアップJSONインポート
  const handleImportJson = () => {
    sound.playPop(480);
    const success = importBackupJson(backupJsonText());
    if (success) {
      setImportStatus(t('importSuccess'));
      setAppData(loadAppData());
      setTimeout(() => setShowDataModal(false), 1200);
    } else {
      setImportStatus(t('importInvalid'));
    }
  };

  return (
    <div class="min-h-screen bg-slate-50 dark:bg-slate-950 bg-ambient-portal text-slate-800 dark:text-slate-100 flex flex-col justify-between transition-colors duration-200">
      {/* 共通トップバー */}
      <header class="sticky top-0 z-30 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 transition-colors">
        <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 text-white dark:from-slate-100 dark:to-slate-300 dark:text-slate-900 flex items-center justify-center font-bold text-base shadow-sm ring-1 ring-slate-900/10 dark:ring-white/20 shrink-0">
              <GamepadIcon size={20} />
            </div>
            <div class="flex items-center min-w-0">
              <span class="font-extrabold text-base sm:text-xl tracking-tight text-slate-900 dark:text-white truncate">
                BlossomsArchive
              </span>
              <span class="hidden xs:inline-block sm:inline-block text-[10px] font-bold uppercase tracking-widest ml-1.5 px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 shrink-0">
                Games
              </span>
            </div>
          </div>

          <div class="flex items-center gap-1 sm:gap-2 shrink-0">
            <LanguageSelector />

            <button
              onClick={handleOpenDataModal}
              title={t('dataSync')}
              aria-label={t('dataSync')}
              class="px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all inline-flex items-center gap-1.5 shadow-2xs active:scale-95 cursor-pointer"
            >
              <SyncIcon size={14} />
              <span class="hidden sm:inline">{t('dataSync')}</span>
            </button>

            <button
              onClick={toggleSound}
              title={appData().settings.soundMuted ? t('soundUnmute') : t('soundMute')}
              aria-label={appData().settings.soundMuted ? t('soundUnmute') : t('soundMute')}
              class="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/90 transition-all active:scale-95 cursor-pointer"
            >
              <Show when={appData().settings.soundMuted} fallback={<VolumeIcon size={19} />}>
                <VolumeXIcon size={19} class="text-slate-400 dark:text-slate-500" />
              </Show>
            </button>

            <button
              onClick={toggleTheme}
              title={appData().settings.darkMode ? t('themeLight') : t('themeDark')}
              aria-label={appData().settings.darkMode ? t('themeLight') : t('themeDark')}
              class="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/90 transition-all active:scale-95 cursor-pointer"
            >
              <Show when={appData().settings.darkMode} fallback={<MoonIcon size={19} />}>
                <SunIcon size={19} class="text-amber-400" />
              </Show>
            </button>
          </div>
        </div>
      </header>

      {/* メインコンテンツ */}
      <main class="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 flex-1 w-full">
        {/* ヒーローセクション */}
        <section class="text-center pt-4 pb-6 sm:pt-8 sm:pb-10 relative">
          <div class="flex items-center justify-center gap-2 flex-wrap mb-5">
            <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 shadow-2xs text-[11px] font-semibold text-slate-600 dark:text-slate-300 backdrop-blur-sm">
              <span class="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
              <span>{GAMES.length} Web Mini-Games</span>
            </div>
            <Show when={streakCount() > 0}>
              <div
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 shadow-2xs text-[11px] font-bold text-amber-800 dark:text-amber-300 tabular-nums"
                title={getLang() === 'ja' ? `最高連続記録: ${bestStreak()}日` : `Best streak: ${bestStreak()} days`}
              >
                <AwardIcon size={13} class="text-amber-500" />
                <span>
                  {getLang() === 'ja' ? `連続 ${streakCount()}日目` : `${streakCount()}-day streak`}
                </span>
              </div>
            </Show>
          </div>

          <h1 class="text-3xl sm:text-5xl font-black text-slate-900 dark:text-white tracking-tight mb-3.5 leading-[1.15] text-balance">
            {t('heroTitle')}
          </h1>

          <p class="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto mb-8 leading-relaxed text-balance">
            {t('heroDesc')}
          </p>

          {/* 検索バー */}
          <div class="max-w-lg mx-auto relative mb-7">
            <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500 z-10">
              <SearchIcon size={18} />
            </div>
            <input
              id="game-search-input"
              name="game-search"
              type="text"
              value={searchQuery()}
              onInput={(e) => setSearchQuery(e.currentTarget.value)}
              placeholder={t('searchPlaceholder')}
              aria-label={t('searchPlaceholder')}
              class="w-full pl-11 pr-10 py-3.5 rounded-2xl bg-white/95 dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400/60 dark:focus:ring-slate-500/60 shadow-sm text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-all backdrop-blur-sm"
            />
            <Show when={searchQuery().trim().length > 0}>
              <button
                type="button"
                onClick={() => {
                  sound.playPop(420);
                  setSearchQuery('');
                }}
                aria-label="Clear search"
                class="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer z-10"
              >
                <span class="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-bold leading-none">
                  ×
                </span>
              </button>
            </Show>
          </div>

          {/* カテゴリタブ */}
          <div class="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap max-w-4xl mx-auto">
            <For each={categoryTabs()}>
              {(tab) => (
                <button
                  onClick={() => {
                    sound.playPop(460);
                    setSelectedCategory(tab.id);
                  }}
                  class={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer active:scale-95 ${
                    selectedCategory() === tab.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-sm ring-1 ring-slate-900/10 dark:ring-white/20'
                      : 'bg-white/85 dark:bg-slate-900/80 border border-slate-200/90 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              )}
            </For>
          </div>
        </section>

        {/* ヒーロー直下 AdSense 広告エリア */}
        <AdSense slot={HOME_TOP_AD_SLOT} class="my-6" />

        {/* 今日のピックアップ ＆ デイリー4問チャレンジ */}
        <Show when={!searchQuery().trim() && selectedCategory() === 'all'}>
          <section class="mb-6">
            <div class="flex items-center justify-between mb-2.5 px-1 gap-2 flex-wrap">
              <h2 class="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-amber-500" />
                <span>{getLang() === 'ja' ? '今日のデイリーチャレンジ' : 'Daily Challenge'}</span>
                <span class="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold tabular-nums">
                  {dailyCompletedCount()} / {dailyChallengeGames().length}
                </span>
              </h2>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
              <For each={dailyChallengeGames()}>
                {(dc) => {
                  const DcIcon = dc.icon;
                  const done = () => isPlayedToday(dc.id);
                  return (
                    <Link
                      href={`/game/${dc.id}`}
                      onClick={() => {
                        sound.playPop(500);
                        trackEvent('daily_challenge_click', { game_id: dc.id });
                      }}
                      class={`flex items-center gap-2.5 p-2.5 rounded-2xl border ba-card transition-all duration-150 hover:-translate-y-0.5 ${
                        done()
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/60 dark:border-emerald-900/40'
                          : 'bg-white/90 dark:bg-slate-900/85 border-amber-200/70 dark:border-amber-900/50 hover:border-amber-300 dark:hover:border-amber-700'
                      }`}
                    >
                      <div class={`w-9 h-9 rounded-xl ${dc.color} flex items-center justify-center shrink-0 shadow-2xs`}>
                        <DcIcon size={18} />
                      </div>
                      <div class="min-w-0 flex-1 text-left">
                        <div class="text-xs font-extrabold text-slate-900 dark:text-white truncate flex items-center gap-1">
                          <span class="truncate">{getLocalizedGame(dc.id, dc).title}</span>
                          <Show when={done()}>
                            <span class="text-emerald-600 dark:text-emerald-400 shrink-0">✓</span>
                          </Show>
                        </div>
                        <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {getLang() === 'ja' ? (done() ? '本日プレイ済み' : '今日の1問に挑戦') : done() ? 'Played today' : 'Play Daily'}
                        </div>
                      </div>
                    </Link>
                  );
                }}
              </For>
            </div>

            {/* 6種目総合 能力診断カード (回遊・連続プレイ促進) */}
            {(() => {
              const benchIds = ['reflex-test', 'cps-test', 'aim-trainer', 'math-sprint', 'flash-memory', 'number-touch'];
              const benchGames = benchIds
                .map((id) => GAMES.find((g) => g.id === id))
                .filter((g): g is NonNullable<typeof g> => !!g);
              const clearedCount = () =>
                benchGames.filter((g) => (appData().stats[g.id]?.playCount || 0) > 0).length;
              const overallRank = () => {
                const c = clearedCount();
                if (c === 6) return 'S';
                if (c >= 4) return 'A';
                if (c >= 2) return 'B';
                return 'C';
              };
              const shareBenchmark = async () => {
                const text =
                  getLang() === 'ja'
                    ? `【Blossoms Games 6種目総合診断】達成: ${clearedCount()}/6種目（総合ランク ${overallRank()}）！反射神経・連打・エイム・暗算・瞬間記憶・早押しに挑戦しよう！ https://games.blossomsarchive.com/`
                    : `Blossoms Games 6-Event Benchmark: ${clearedCount()}/6 completed (Rank ${overallRank()})! https://games.blossomsarchive.com/`;
                if (typeof navigator !== 'undefined' && navigator.share) {
                  try {
                    await navigator.share({ title: 'Blossoms Games Benchmark', text });
                    return;
                  } catch {
                    // fallback
                  }
                }
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  navigator.clipboard.writeText(text).catch(() => {});
                }
              };
              return (
                <div class="mb-5 p-3.5 rounded-3xl bg-white/90 dark:bg-slate-900/85 border border-slate-200/80 dark:border-slate-800 shadow-xs">
                  <div class="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
                    <div class="flex items-center gap-2">
                      <span class="w-2 h-2 rounded-full bg-indigo-500" />
                      <h2 class="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        {getLang() === 'ja' ? '6種目総合 能力診断' : '6-Event Benchmark'}
                      </h2>
                      <span class="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold tabular-nums">
                        {clearedCount()} / 6 · Rank {overallRank()}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={shareBenchmark}
                      class="px-2.5 py-1 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-bold cursor-pointer active:scale-95"
                    >
                      {getLang() === 'ja' ? '結果をシェア' : 'Share Rank'}
                    </button>
                  </div>
                  <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <For each={benchGames}>
                      {(bg) => {
                        const BgIcon = bg.icon;
                        const stat = () => appData().stats[bg.id];
                        const played = () => (stat()?.playCount || 0) > 0;
                        return (
                          <Link
                            href={`/game/${bg.id}`}
                            onClick={() => {
                              sound.playPop(500);
                              trackEvent('benchmark_card_click', { game_id: bg.id });
                            }}
                            class={`flex items-center gap-2 p-2 rounded-2xl border transition-all hover:-translate-y-0.5 ${
                              played()
                                ? 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                                : 'bg-white dark:bg-slate-900 border-indigo-200/60 dark:border-indigo-900/40'
                            }`}
                          >
                            <div class={`w-8 h-8 rounded-xl ${bg.color} flex items-center justify-center shrink-0`}>
                              <BgIcon size={16} />
                            </div>
                            <div class="min-w-0 flex-1 text-left">
                              <div class="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                                {getLocalizedGame(bg.id, bg).title}
                              </div>
                              <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                                {played()
                                  ? `Best: ${stat()!.highScore}`
                                  : getLang() === 'ja'
                                    ? '未プレイ → 挑戦'
                                    : 'Not played → Try'}
                              </div>
                            </div>
                          </Link>
                        );
                      }}
                    </For>
                  </div>
                </div>
              );
            })()}

            <div class="flex items-center justify-between mb-2.5 px-1">
              <h2 class="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-rose-500" />
                <span>{getLang() === 'ja' ? '今日のピックアップ' : "Today's Picks"}</span>
              </h2>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <For each={dailyPicks()}>
                {(pick) => {
                  const PickIcon = pick.icon;
                  return (
                    <Link
                      href={`/game/${pick.id}`}
                      onClick={() => {
                        sound.playPop(500);
                        trackEvent('daily_pick_click', { game_id: pick.id });
                      }}
                      class="flex items-center gap-3 p-3 rounded-2xl bg-white/90 dark:bg-slate-900/85 border border-amber-200/70 dark:border-amber-900/50 hover:border-amber-300 dark:hover:border-amber-700 ba-card transition-all duration-150 hover:-translate-y-0.5"
                    >
                      <div class={`w-10 h-10 rounded-xl ${pick.color} flex items-center justify-center shrink-0 shadow-2xs`}>
                        <PickIcon size={20} />
                      </div>
                      <div class="min-w-0 flex-1 text-left">
                        <div class="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {getLocalizedGame(pick.id, pick).title}
                        </div>
                        <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {getLocalizedGame(pick.id, pick).titleSub}
                        </div>
                      </div>
                    </Link>
                  );
                }}
              </For>
            </div>
          </section>
        </Show>

        {/* 検索・フィルタ結果件数バー */}
        <Show when={searchQuery().trim().length > 0 || selectedCategory() !== 'all'}>
          <div class="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-3 px-1">
            <span class="font-medium tabular-nums">
              {filteredGames().length} / {GAMES.length}
            </span>
            <button
              onClick={() => {
                sound.playPop(420);
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              class="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-2 cursor-pointer"
            >
              {t('catAll')}
            </button>
          </div>
        </Show>

        {/* ゲームカードグリッド */}
        <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 mt-2">
          <For
            each={filteredGames()}
            fallback={
              <div class="col-span-full py-16 px-4 text-center rounded-3xl bg-white/70 dark:bg-slate-900/60 border border-dashed border-slate-300 dark:border-slate-700">
                <div class="w-12 h-12 mx-auto mb-3 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                  <SearchIcon size={22} />
                </div>
                <p class="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">
                  {t('noGamesFound')}
                </p>
                <button
                  onClick={() => {
                    sound.playPop(440);
                    setSearchQuery('');
                    setSelectedCategory('all');
                  }}
                  class="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-white transition-all active:scale-95 cursor-pointer"
                >
                  {t('catAll')}
                </button>
              </div>
            }
          >
            {(game) => {
              const stats = () =>
                appData().stats[game.id] || {
                  highScore: 0,
                  playCount: 0,
                  clearCount: 0,
                  lastPlayedAt: 0,
                };
              const isFav = () => appData().favorites.includes(game.id);
              const GameIcon = game.icon;

              return (
                <article class="group ba-card bg-white/95 dark:bg-slate-900/90 backdrop-blur-xs rounded-2xl p-5 border border-slate-200/85 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between">
                  <div>
                    {/* アイコン & バッジ & お気に入り */}
                    <div class="flex items-start justify-between mb-4">
                      <div
                        class={`w-13 h-13 rounded-2xl ${game.color} flex items-center justify-center shadow-sm ring-1 ring-black/5 dark:ring-white/10 group-hover:scale-105 transition-transform duration-200`}
                      >
                        <GameIcon size={26} />
                      </div>

                      <div class="flex items-center gap-1.5">
                        <Show when={game.badge}>
                          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80">
                            {getLocalizedBadge(game.badge)}
                          </span>
                        </Show>
                        <button
                          onClick={(e) => onToggleFav(game.id, e)}
                          title={t('addToFav')}
                          aria-label={t('addToFav')}
                          class={`p-1.5 rounded-full transition-all duration-150 hover:scale-110 active:scale-90 cursor-pointer ${
                            isFav()
                              ? 'text-rose-500 bg-rose-50 dark:bg-rose-950/40'
                              : 'text-slate-300 dark:text-slate-600 hover:text-rose-500 hover:bg-rose-50/70 dark:hover:bg-rose-950/30'
                          }`}
                        >
                          <HeartIcon
                            size={18}
                            filled={isFav()}
                            class={isFav() ? 'text-rose-500' : ''}
                          />
                        </button>
                      </div>
                    </div>

                    {/* タイトル & 説明 */}
                    <h2 class="text-base font-extrabold tracking-tight text-slate-900 dark:text-white group-hover:text-slate-700 dark:group-hover:text-slate-100 transition-colors">
                      {getLocalizedGame(game.id, game).title}
                    </h2>
                    <div class="text-xs text-slate-600 dark:text-slate-400 font-medium mb-2">
                      {getLocalizedGame(game.id, game).titleSub}
                    </div>
                    <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2 mb-4">
                      {getLocalizedGame(game.id, game).description}
                    </p>
                  </div>

                  <div>
                    {/* スコア・戦績 */}
                    <div class="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 py-2.5 border-t border-slate-100 dark:border-slate-800/80 mb-3 tabular-nums">
                      <span class="flex items-center gap-1.5">
                        <AwardIcon size={14} class="text-amber-500 shrink-0" />
                        <span>
                          {t('highScore')}: <strong class="text-slate-800 dark:text-slate-200 font-bold">{stats().highScore}</strong>
                        </span>
                      </span>
                      <span class="text-slate-500 dark:text-slate-400 font-medium">
                        {t('playCount')}: {stats().playCount}{t('playTimes')}
                      </span>
                    </div>

                    {/* プレイボタン */}
                    <Link
                      href={`/game/${game.id}`}
                      onClick={() => sound.playPop(520)}
                      class="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all"
                    >
                      <PlayIcon size={14} />
                      <span>{t('playNow')}</span>
                    </Link>
                  </div>
                </article>
              );
            }}
          </For>
        </section>

        {/* AdSense 広告エリア */}
        <AdSense slot={HOME_BOTTOM_AD_SLOT} class="mt-10" />
      </main>

      {/* 端末同期 & データ管理モーダル */}
      <Show when={showDataModal()}>
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              sound.playPop(420);
              setShowDataModal(false);
            }
          }}
        >
          <div class="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200/80 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200">
            <h3 class="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <div class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                <SyncIcon size={18} class="text-slate-700 dark:text-slate-200" />
              </div>
              <span>{t('syncTitle')}</span>
            </h3>

            {/* モーダル内タブ（セグメントコントロール） */}
            <div class="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 mb-5 gap-1">
              <button
                onClick={() => setModalTab('qr')}
                class={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  modalTab() === 'qr'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                {t('syncQrTabRecommend')}
              </button>
              <button
                onClick={() => setModalTab('json')}
                class={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  modalTab() === 'json'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                {t('syncJsonTab')}
              </button>
            </div>

            {/* タブ1: QRコード同期 */}
            <Show when={modalTab() === 'qr'}>
              <div class="text-center flex flex-col items-center">
                <p class="text-xs text-slate-600 dark:text-slate-400 mb-4 leading-relaxed">
                  {t('qrInstruction')}
                </p>

                <Show when={qrCodeDataUrl()} fallback={<div class="w-48 h-48 bg-slate-100 dark:bg-slate-800 animate-pulse rounded-2xl mb-4" />}>
                  <div class="p-3 bg-white rounded-2xl shadow-sm border border-slate-200 mb-4">
                    <img src={qrCodeDataUrl()} alt="QR Code" class="w-48 h-48 block mx-auto" />
                  </div>
                </Show>

                <button
                  onClick={handleCopySyncUrl}
                  class="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs mb-3 transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Show when={copyStatus()} fallback={<span>{t('copySyncUrl')}</span>}>
                    <CheckIcon size={14} class="text-emerald-600 dark:text-emerald-400" />
                    <span>{t('copySyncUrlDone')}</span>
                  </Show>
                </button>
              </div>
            </Show>

            {/* タブ2: JSONバックアップ */}
            <Show when={modalTab() === 'json'}>
              <div>
                <p class="text-xs text-slate-600 dark:text-slate-400 mb-3 leading-relaxed">
                  {t('exportDesc')}
                </p>
                <textarea
                  rows={6}
                  value={backupJsonText()}
                  onInput={(e) => setBackupJsonText(e.currentTarget.value)}
                  placeholder={t('importPlaceholder')}
                  aria-label={t('importPlaceholder')}
                  class="w-full font-mono text-[11px] p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-400 mb-2"
                />
                <Show when={importStatus()}>
                  <div class="text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-2">{importStatus()}</div>
                </Show>
                <button
                  onClick={handleImportJson}
                  class="w-full py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white font-bold text-xs mb-3 active:scale-[0.98] transition-all cursor-pointer"
                >
                  {t('importJson')}
                </button>
              </div>
            </Show>

            <button
              onClick={() => {
                sound.playPop(420);
                setShowDataModal(false);
              }}
              class="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {t('close')}
            </button>
          </div>
        </div>
      </Show>

      {/* URLからの自動同期受信モーダル */}
      <Show when={pendingSyncData()}>
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div class="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200/80 dark:border-slate-800 text-center animate-in fade-in zoom-in-95 duration-200">
            <div class="w-14 h-14 mx-auto mb-3 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 shadow-inner">
              <SyncIcon size={24} />
            </div>
            <h3 class="text-lg font-black text-slate-900 dark:text-white mb-1">
              {t('syncFoundTitle')}
            </h3>
            <p class="text-xs text-slate-600 dark:text-slate-400 mb-5 leading-relaxed whitespace-pre-line">
              {t('syncFoundDesc')}
            </p>

            <div class="flex flex-col gap-2">
              <button
                onClick={acceptSync}
                class="w-full py-3 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white font-bold text-xs shadow-sm active:scale-[0.98] transition-all cursor-pointer"
              >
                {t('syncAccept')}
              </button>
              <button
                onClick={() => setPendingSyncData(null)}
                class="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                {t('cancel')}
              </button>
            </div>
          </div>
        </div>
      </Show>

      {/* フッター */}
      <footer class="border-t border-slate-200/80 dark:border-slate-800/80 bg-white/50 dark:bg-slate-950/50 backdrop-blur-sm py-7 text-center text-xs text-slate-500 dark:text-slate-400">
        <div class="flex items-center justify-center gap-1.5 mb-2">
          <GamepadIcon size={15} class="text-slate-500 dark:text-slate-400" />
          <a
            href="https://blossomsarchive.com/"
            class="font-bold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            BlossomsArchive Games
          </a>
        </div>
        <nav aria-label="BlossomsArchive Services" class="flex items-center justify-center gap-4 flex-wrap mb-2 text-[11px] font-semibold">
          <a
            href="https://blossomsarchive.com/"
            class="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {getLang() === 'ja' ? 'ブログ' : 'Blog'}
          </a>
          <span class="text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>
          <a
            href="https://tools.blossomsarchive.com/"
            onClick={() => trackEvent('cross_site_click', { target: 'tools' })}
            class="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {getLang() === 'ja' ? '無料Webツール' : 'Web Tools'}
          </a>
          <span class="text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>
          <a
            href="https://games.blossomsarchive.com/"
            class="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {getLang() === 'ja' ? 'ミニゲーム' : 'Mini-Games'}
          </a>
        </nav>
        <div class="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          ©2017 - {new Date().getFullYear()} BlossomsArchive
        </div>
      </footer>
    </div>
  );
};
