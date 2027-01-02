import { Component, createSignal, createEffect, onSettled, onCleanup, Show, For, createMemo } from 'solid-js';
import { Link } from './Link.tsx';
import AdSense from './AdSense.tsx';
import type { JSX } from '@solidjs/web';
import confetti from 'canvas-confetti';
import {
  ArrowLeftIcon,
  RotateCcwIcon,
  MaximizeIcon,
  InfoIcon,
  VolumeIcon,
  VolumeXIcon,
  MoonIcon,
  SunIcon,
  AwardIcon,
  GamepadIcon,
  TrophyIcon,
  ShareIcon,
} from './Icons.tsx';
import { sound } from '../utils/sound.ts';
import { useModalBackButton } from '../utils/backHandler.ts';
import { trackEvent } from '../utils/analytics.ts';
import { t, getLang, getDefaultInstructions } from '../utils/i18n.ts';
import { LanguageSelector } from './LanguageSelector.tsx';
import { getLocalizedGame } from '../utils/gameTranslations.ts';
import { GAMES } from '../games/registry.ts';
import {
  loadAppData,
  saveAppData,
  recordGameStart,
  updateHighScore,
  recordGamePlay,
  getGameStats,
} from '../utils/storage.ts';

interface GameShellProps {
  id: string;
  title: string;
  instructions: string[];
  score?: number;
  isGameOver?: boolean;
  isVictory?: boolean;
  gameOverTitle?: string;
  gameOverMessage?: string;
  victoryTitle?: string;
  victoryMessage?: string;
  onRestart: () => void;
  onNextStage?: () => void;
  nextStageLabel?: string;
  shareSummary?: string;
  children: JSX.Element;
  extraControls?: JSX.Element;
}

export const GameShell: Component<GameShellProps> = (props) => {
  const [showHelp, setShowHelp] = createSignal(false);
  useModalBackButton(showHelp, () => setShowHelp(false));
  const [isMuted, setIsMuted] = createSignal(sound.getMuted());
  const [isDark, setIsDark] = createSignal(
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );
  const [isNewRecord, setIsNewRecord] = createSignal(false);
  const [liveRecordToast, setLiveRecordToast] = createSignal(false);
  const [stats, setStats] = createSignal(getGameStats(props.id));
  const [viewportHeight, setViewportHeight] = createSignal<string>('100dvh');
  const [shareCopied, setShareCopied] = createSignal(false);
  const [isWideScreen, setIsWideScreen] = createSignal(
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false
  );

  if (typeof window !== 'undefined') {
    const onResizeWide = () => setIsWideScreen(window.innerWidth >= 1280);
    window.addEventListener('resize', onResizeWide);
    onCleanup(() => window.removeEventListener('resize', onResizeWide));
  }

  let containerRef: HTMLDivElement | undefined;

  const localizedMeta = () =>
    getLocalizedGame(props.id, {
      title: props.title,
      titleJp: props.title,
      description: '',
    });

  // 回遊率アップ用: 同カテゴリ優先のおすすめゲーム3件
  const recommendedGames = createMemo(() => {
    const current = GAMES.find((g) => g.id === props.id);
    const sameCat = GAMES.filter((g) => g.id !== props.id && current && g.category === current.category);
    const others = GAMES.filter((g) => g.id !== props.id && (!current || g.category !== current.category));
    return [...sameCat, ...others].slice(0, 3);
  });

  const HELP_AD_SLOT = import.meta.env.VITE_ADSENSE_SLOT_HELP;
  const GAME_OVER_AD_SLOT = import.meta.env.VITE_ADSENSE_SLOT_GAME_OVER;

  const handleShare = async () => {
    sound.playPop(520);
    trackEvent('share_click', { game_id: props.id, score: props.score ?? 0, is_victory: Boolean(props.isVictory) });
    const gameTitle = localizedMeta().title;
    const title = `${gameTitle} - BlossomsArchive Games`;
    const summaryLine = props.shareSummary ? ` - ${props.shareSummary}` : '';
    const scoreText = !props.shareSummary && props.score !== undefined ? ` [${t('score')}: ${props.score}]` : '';
    const resultText = !props.shareSummary && props.isVictory ? ` ${t('victory')}` : '';
    const text = `${gameTitle}${summaryLine}${scoreText}${resultText}\n#BlossomsArchiveGames\n`;
    const url = typeof window !== 'undefined' ? window.location.href : '';

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title,
          text,
          url,
        });
        return;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    let copied = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(`${text}${url}`);
        copied = true;
      } catch {}
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = `${text}${url}`;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        copied = true;
      } catch {}
    }

    if (copied) {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    }
  };

  const toggleSound = () => {
    const next = !isMuted();
    setIsMuted(next);
    sound.setMuted(next);
    sound.playPop(520);
  };

  const toggleTheme = () => {
    sound.playPop(480);
    const nextDark = !isDark();
    setIsDark(nextDark);
    const data = loadAppData();
    saveAppData({
      ...data,
      settings: { ...data.settings, darkMode: nextDark },
    });
    if (nextDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const toggleFullscreen = () => {
    sound.playPop(500);
    if (!document.fullscreenElement) {
      containerRef?.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // ゲームオーバーまたは勝利時のスコア記録 & 演出
  const handleGameEnd = (isVictory: boolean) => {
    if (props.score !== undefined) {
      const res = recordGamePlay(props.id, props.score, isVictory);
      setIsNewRecord(res.isNewHighScore);
      setStats(getGameStats(props.id));
    }
    trackEvent(isVictory ? 'game_victory' : 'game_over', {
      game_id: props.id,
      score: props.score ?? 0,
    });
    if (isVictory || isNewRecord()) {
      sound.playVictory();
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#fb7185', '#f43f5e', '#fbbf24', '#38bdf8', '#a855f7'],
      });
    } else {
      sound.playGameOver();
    }
  };

  let prevGameOver = false;
  let prevVictory = false;

  // ゲーム開始・マウント時にプレイ回数を加算
  onSettled(() => {
    recordGameStart(props.id);
    setStats(getGameStats(props.id));
    trackEvent('game_start', { game_id: props.id });
  });

  // ビューポート追従 & キーボード押し上げ防止 & クリーンアップ
  if (typeof window !== 'undefined') {
    const updateViewport = () => {
      if (window.visualViewport) {
        setViewportHeight(`${window.visualViewport.height}px`);
      } else {
        setViewportHeight(`${window.innerHeight}px`);
      }
    };

    updateViewport();
    window.visualViewport?.addEventListener('resize', updateViewport);

    // モバイル仮想キーボード表示時にヘッダーが画面外へ押し上げられるのを防止
    const handleFocusIn = (e: FocusEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        requestAnimationFrame(() => {
          window.scrollTo(0, 0);
        });
      }
    };
    window.addEventListener('focusin', handleFocusIn);

    // ゲーム画面表示中は外側の余計なバウンス・スクロールを抑止
    document.body.classList.add('overflow-hidden');

    onCleanup(() => {
      window.visualViewport?.removeEventListener('resize', updateViewport);
      window.removeEventListener('focusin', handleFocusIn);
      document.body.classList.remove('overflow-hidden');
    });
  }

  // リアルタイムハイスコア自動保存
  createEffect(
    () => props.score,
    (score) => {
      if (score !== undefined && score > 0) {
        if (updateHighScore(props.id, score)) {
          if (!isNewRecord()) {
            setLiveRecordToast(true);
            setTimeout(() => setLiveRecordToast(false), 2200);
          }
          setIsNewRecord(true);
          setStats(getGameStats(props.id));
        }
      }
    }
  );

  // ゲームオーバー / 勝利状態のリアクティブ検知
  createEffect(
    () => ({ isGameOver: Boolean(props.isGameOver), isVictory: Boolean(props.isVictory) }),
    ({ isGameOver, isVictory }) => {
      if (isVictory && !prevVictory) {
        prevVictory = true;
        handleGameEnd(true);
      } else if (isGameOver && !prevGameOver) {
        prevGameOver = true;
        handleGameEnd(false);
      } else if (!isGameOver && !isVictory) {
        prevGameOver = false;
        prevVictory = false;
        setIsNewRecord(false);
      }
    }
  );

  // リスタート処理
  const handleRestart = () => {
    recordGameStart(props.id);
    setStats(getGameStats(props.id));
    prevGameOver = false;
    prevVictory = false;
    setIsNewRecord(false);
    props.onRestart();
  };

  return (
    <div
      ref={containerRef}
      style={{ height: viewportHeight() }}
      class="fixed inset-0 w-full flex flex-col items-center justify-between bg-slate-50 dark:bg-slate-950 bg-ambient-portal text-slate-800 dark:text-slate-100 p-1.5 sm:p-3 pt-[max(0.4rem,env(safe-area-inset-top))] pb-[max(0.4rem,env(safe-area-inset-bottom))] pl-[max(0.4rem,env(safe-area-inset-left))] pr-[max(0.4rem,env(safe-area-inset-right))] select-none overflow-hidden overscroll-none"
    >
      {/* 上部ヘッダーコントロール */}
      <header class="w-full max-w-5xl shrink-0 flex items-center justify-between gap-2 py-1.5 px-2.5 sm:px-3.5 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl rounded-2xl border border-slate-200/85 dark:border-slate-800/85 shadow-sm mb-1.5 relative z-30">
        <Link
          href="/"
          onClick={() => sound.playPop(400)}
          class="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-all p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 shrink-0"
        >
          <ArrowLeftIcon size={18} />
          <span class="hidden sm:inline">{t('backToList')}</span>
        </Link>

        <div class="text-center min-w-0 flex-1 px-1">
          <h1 class="text-xs sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
            {localizedMeta().title}
          </h1>
          <Show when={props.score !== undefined}>
            <div class="flex items-center justify-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
              <span class="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-slate-800/90">
                {t('score')}: <strong class="text-slate-900 dark:text-white font-bold">{props.score}</strong>
              </span>
              <span class="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-50/90 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">
                {t('highScore')}: <strong class="font-bold">{stats().highScore}</strong>
              </span>
            </div>
          </Show>
        </div>

        <div class="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <LanguageSelector />
          <button
            onClick={() => {
              sound.playPop(450);
              setShowHelp(true);
            }}
            title={`${localizedMeta().title} ${t('howToPlay')}`}
            aria-label={t('howToPlay')}
            class="p-1.5 sm:p-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95 cursor-pointer"
          >
            <InfoIcon size={18} />
          </button>
          <button
            onClick={toggleSound}
            title={isMuted() ? t('soundUnmute') : t('soundMute')}
            aria-label={isMuted() ? t('soundUnmute') : t('soundMute')}
            class="p-1.5 sm:p-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95 cursor-pointer"
          >
            <Show when={isMuted()} fallback={<VolumeIcon size={18} />}>
              <VolumeXIcon size={18} class="text-slate-400 dark:text-slate-500" />
            </Show>
          </button>
          <button
            onClick={toggleTheme}
            title={isDark() ? t('themeLight') : t('themeDark')}
            aria-label={isDark() ? t('themeLight') : t('themeDark')}
            class="p-1.5 sm:p-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95 cursor-pointer"
          >
            <Show when={isDark()} fallback={<MoonIcon size={18} />}>
              <SunIcon size={18} class="text-amber-400" />
            </Show>
          </button>
          <button
            onClick={handleShare}
            title={t('shareResult')}
            aria-label={t('shareResult')}
            class="p-1.5 sm:p-2 hidden sm:flex text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95 cursor-pointer"
          >
            <ShareIcon size={18} />
          </button>
          <button
            onClick={() => {
              sound.playPop(420);
              handleRestart();
            }}
            title={t('retryStage')}
            aria-label={t('retryStage')}
            class="p-1.5 sm:p-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95 cursor-pointer"
          >
            <RotateCcwIcon size={18} />
          </button>
          <button
            onClick={toggleFullscreen}
            title={getLang() === 'ja' ? '全画面表示' : 'Fullscreen'}
            aria-label="Fullscreen"
            class="p-1.5 sm:p-2 hidden sm:flex text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-95 cursor-pointer"
          >
            <MaximizeIcon size={18} />
          </button>
        </div>
      </header>

      {/* ゲームコンテンツ本体: ビューポート高さを最大限に活用しつつ、縦長パネル時はヘッダー被りせずスクロール可能に */}
      <main
        class="w-full flex-1 flex flex-col items-center relative min-h-0 overflow-y-auto py-2"
        style={{ 'justify-content': 'safe center' }}
      >
        {props.children}
      </main>

      {/* PC大画面専用サイド広告枠（1280px未満では未マウント＆未ロード） */}
      <Show when={isWideScreen()}>
        <aside
          aria-label="Advertisement"
          class="fixed top-1/2 -translate-y-1/2 z-20 pointer-events-auto"
          style={{ right: '16px', width: '250px' }}
        >
          <AdSense eager class="my-0 w-full" />
        </aside>
      </Show>

      {/* 画面下の追加コントロール */}
      <Show when={props.extraControls}>
        <div class="w-full max-w-4xl shrink-0 mt-1 flex items-center justify-center">
          {props.extraControls}
        </div>
      </Show>

      {/* フッターコピーライト */}
      <footer class="hidden sm:block mt-0.5 text-[9px] text-slate-400 dark:text-slate-500 text-center select-none shrink-0">
        ©2017 - {new Date().getFullYear()} BlossomsArchive
      </footer>

      {/* 遊び方・ルールモーダル */}
      <Show when={showHelp()}>
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              sound.playPop(440);
              setShowHelp(false);
            }
          }}
        >
          <div class="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200/80 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200 max-h-[85vh] overflow-y-auto">
            <h3 class="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5 mb-3">
              <div class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                <InfoIcon class="text-slate-700 dark:text-slate-200" size={18} />
              </div>
              <span class="truncate">{localizedMeta().title} {t('howToPlay')}</span>
            </h3>

            {/* ゲーム概要説明 */}
            <div class="bg-slate-50 dark:bg-slate-800/75 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-700/60 mb-4">
              <div class="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-1">
                {t('gameOverview')}
              </div>
              <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {localizedMeta().description}
              </p>
            </div>

            {/* 操作・ルール手順リスト */}
            <div class="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-2">
              {t('rulesHeader')}
            </div>
            <ul class="space-y-2.5 text-sm text-slate-700 dark:text-slate-300 mb-5">
              {(() => {
                const lang = getLang();
                const meta = localizedMeta();
                const customInstructions = meta.instructions && meta.instructions.length > 0 ? meta.instructions : null;
                const items = customInstructions || (lang === 'ja' ? props.instructions : getDefaultInstructions(lang));
                return items.map((item, idx) => (
                  <li class="flex items-start gap-2.5">
                    <span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-900/5 dark:bg-slate-100/10 text-slate-700 dark:text-slate-200 text-[11px] font-bold shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <span class="text-xs leading-relaxed">{item}</span>
                  </li>
                ));
              })()}
            </ul>
            <AdSense slot={HELP_AD_SLOT} eager class="my-3 min-h-[100px]" />
            <button
              onClick={() => {
                sound.playPop(480);
                setShowHelp(false);
              }}
              class="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-bold text-xs shadow-sm transition-all active:scale-[0.98] cursor-pointer"
            >
              {t('close')}
            </button>
          </div>
        </div>
      </Show>

      {/* ゲームオーバー / 勝利モーダル */}
      <Show when={props.isGameOver || props.isVictory}>
        <div class="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div class="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200/80 dark:border-slate-800 text-center animate-in fade-in zoom-in-95 duration-200 max-h-[85vh] overflow-y-auto">
            <div
              class={`w-16 h-16 mx-auto mb-3 rounded-2xl flex items-center justify-center shadow-inner ${
                props.isVictory
                  ? 'bg-gradient-to-br from-amber-100 to-rose-100 dark:from-amber-950/60 dark:to-rose-950/50 ring-1 ring-amber-300/60 dark:ring-amber-700/50'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Show when={props.isVictory} fallback={<GamepadIcon size={32} class="text-slate-500 dark:text-slate-400" />}>
                <TrophyIcon size={32} class="text-amber-500 animate-spin-slow" />
              </Show>
            </div>

            <h2 class="text-2xl font-black tracking-tight text-slate-900 dark:text-white mb-1">
              {props.isVictory
                ? props.victoryTitle || t('victory')
                : props.gameOverTitle || t('gameOver')}
            </h2>

            <p class="text-xs text-slate-600 dark:text-slate-400 mb-4 leading-relaxed">
              {props.isVictory
                ? props.victoryMessage || t('clearMessage')
                : props.gameOverMessage || t('playAgain')}
            </p>

            <Show when={props.score !== undefined}>
              <div class="bg-slate-50 dark:bg-slate-800/75 rounded-2xl p-4 mb-5 border border-slate-200/80 dark:border-slate-700/80 tabular-nums">
                <div class="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t('finalScore')}</div>
                <div class="text-4xl font-black text-slate-900 dark:text-white tracking-tight my-1">
                  {props.score}
                </div>
                <Show when={isNewRecord()}>
                  <div class="inline-flex items-center gap-1 text-xs font-bold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-3 py-0.5 rounded-full mt-1 border border-amber-300/60 dark:border-amber-700/50">
                    <AwardIcon size={14} />
                    {t('newRecord')}
                  </div>
                </Show>
                <div class="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{t('highScore')}: <strong class="text-slate-700 dark:text-slate-200">{stats().highScore}</strong></span>
                  <span>{t('playCount')}: <strong class="text-slate-700 dark:text-slate-200">{stats().playCount}{t('playTimes')}</strong></span>
                </div>
              </div>
            </Show>

            <div class="flex flex-col gap-2.5">
              <Show when={props.isVictory && props.onNextStage}>
                <button
                  onClick={() => {
                    sound.playPop(520);
                    props.onNextStage!();
                  }}
                  class="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold shadow-lg transition-all active:scale-[0.98] flex items-center justify-center gap-2 text-sm cursor-pointer"
                >
                  <span>{props.nextStageLabel || t('nextStage')}</span>
                </button>
              </Show>
              <button
                onClick={handleShare}
                class="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold shadow-2xs transition-all active:scale-[0.98] flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                <ShareIcon size={16} />
                <span>{shareCopied() ? t('shareCopied') : t('shareResult')}</span>
              </button>
              <button
                onClick={() => {
                  sound.playPop(520);
                  handleRestart();
                }}
                class="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-bold shadow-sm transition-all active:scale-[0.98] flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                <RotateCcwIcon size={16} />
                {t('retryStage')}
              </button>
              <Link
                href="/"
                onClick={() => sound.playPop(400)}
                class="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-xs"
              >
                {t('backToList')}
              </Link>
            </div>

            {/* 回遊率向上: おすすめゲーム */}
            <Show when={recommendedGames().length > 0}>
              <div class="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800 text-left">
                <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 text-center">
                  {getLang() === 'ja' ? '次におすすめのゲーム' : 'Try Next'}
                </div>
                <div class="grid grid-cols-3 gap-2">
                  <For each={recommendedGames()}>
                    {(rec) => {
                      const RecIcon = rec.icon;
                      return (
                        <Link
                          href={`/game/${rec.id}`}
                          onClick={() => {
                            sound.playPop(500);
                            trackEvent('recommended_game_click', { from_game: props.id, to_game: rec.id });
                          }}
                          class="flex flex-col items-center gap-1 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 transition-all active:scale-95 text-center"
                        >
                          <div class={`w-9 h-9 rounded-xl ${rec.color} flex items-center justify-center shadow-2xs`}>
                            <RecIcon size={18} />
                          </div>
                          <span class="text-[10px] font-bold text-slate-700 dark:text-slate-200 leading-tight line-clamp-1">
                            {getLocalizedGame(rec.id, rec).title}
                          </span>
                        </Link>
                      );
                    }}
                  </For>
                </div>
              </div>
            </Show>

            {/* ゲーム終了時 AdSense 広告 */}
            <AdSense slot={GAME_OVER_AD_SLOT} eager class="mt-4 min-h-[120px]" />
          </div>
        </div>
      </Show>

      {/* 共有完了トースト通知 */}
      <Show when={shareCopied()}>
        <div class="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white dark:bg-slate-100/95 dark:text-slate-900 backdrop-blur-md px-4 py-2.5 rounded-full shadow-2xl border border-slate-700/80 dark:border-slate-300 text-xs font-bold animate-in fade-in zoom-in-95 duration-150 flex items-center gap-1.5">
          <span>✓</span>
          <span>{t('shareCopied')}</span>
        </div>
      </Show>

      {/* リアルタイム自己ベスト更新トースト */}
      <Show when={liveRecordToast() && !props.isGameOver && !props.isVictory}>
        <div class="fixed top-18 left-1/2 -translate-x-1/2 z-30 pointer-events-none bg-amber-500/95 text-white backdrop-blur-md px-3.5 py-1.5 rounded-full shadow-lg text-[11px] font-extrabold animate-in fade-in zoom-in-95 duration-150 flex items-center gap-1">
          <AwardIcon size={13} />
          <span>{t('newRecord')}</span>
        </div>
      </Show>
    </div>
  );
};
