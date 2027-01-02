import { Component, createSignal, onCleanup, For, Show } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';
import { createSeededRandom, getTodayDateKey, hashStringToSeed } from '../../utils/seededRandom.ts';

const PADS = [
  { id: 0, label: 'ROSE', pitch: 392, idle: 'bg-rose-500/85 hover:bg-rose-500 border-rose-400', active: 'bg-rose-300 ring-4 ring-rose-300/70 scale-[0.98]' },
  { id: 1, label: 'SKY', pitch: 493.88, idle: 'bg-sky-500/85 hover:bg-sky-500 border-sky-400', active: 'bg-sky-300 ring-4 ring-sky-300/70 scale-[0.98]' },
  { id: 2, label: 'MINT', pitch: 587.33, idle: 'bg-emerald-500/85 hover:bg-emerald-500 border-emerald-400', active: 'bg-emerald-300 ring-4 ring-emerald-300/70 scale-[0.98]' },
  { id: 3, label: 'GOLD', pitch: 659.25, idle: 'bg-amber-500/85 hover:bg-amber-500 border-amber-400', active: 'bg-amber-300 ring-4 ring-amber-300/70 scale-[0.98]' },
];

export const SimonMemoryGame: Component = () => {
  const [isDaily, setIsDaily] = createSignal(false);
  const [sequence, setSequence] = createSignal<number[]>([]);
  const [inputIdx, setInputIdx] = createSignal(0);
  const [activePad, setActivePad] = createSignal<number | null>(null);
  const [isPlayingBack, setIsPlayingBack] = createSignal(false);
  const [isStarted, setIsStarted] = createSignal(false);
  const [isGameOver, setIsGameOver] = createSignal(false);
  const [score, setScore] = createSignal(0);

  let timers: number[] = [];
  let dailyRng: (() => number) | null = null;

  const clearTimers = () => {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  };

  onCleanup(clearTimers);

  const instructions = [
    '4色のパネルが光る順番を記憶し、同じ順番でタップして再現する名作記憶ゲームです。',
    'ラウンドが進むごとに記憶する数が増え、再生テンポも少しずつ速くなります。',
    '「今日の1問」モードでは全ユーザー共通のシーケンスに挑戦できます！',
  ];

  const nextPadValue = (): number => {
    const rng = dailyRng || Math.random;
    return Math.floor(rng() * 4);
  };

  const playSequence = (seq: number[]) => {
    clearTimers();
    setIsPlayingBack(true);
    setActivePad(null);
    const stepMs = Math.max(280, 560 - seq.length * 18);

    seq.forEach((padId, i) => {
      const t1 = window.setTimeout(() => {
        setActivePad(padId);
        sound.playPop(PADS[padId].pitch);
      }, 320 + i * stepMs);

      const t2 = window.setTimeout(() => {
        setActivePad(null);
      }, 320 + i * stepMs + Math.floor(stepMs * 0.6));

      timers.push(t1, t2);
    });

    const endTimer = window.setTimeout(() => {
      setIsPlayingBack(false);
    }, 340 + seq.length * stepMs);
    timers.push(endTimer);
  };

  const startRound = (prevSeq: number[]) => {
    const nextSeq = [...prevSeq, nextPadValue()];
    setSequence(nextSeq);
    setInputIdx(0);
    playSequence(nextSeq);
  };

  const startGame = (daily: boolean = isDaily()) => {
    clearTimers();
    setIsDaily(daily);
    dailyRng = daily
      ? createSeededRandom(hashStringToSeed(`simon-${getTodayDateKey()}`))
      : null;
    setIsStarted(true);
    setIsGameOver(false);
    setScore(0);
    startRound([]);
  };

  const handlePadPress = (padId: number) => {
    if (!isStarted() || isPlayingBack() || isGameOver()) return;

    setActivePad(padId);
    const t = window.setTimeout(() => setActivePad(null), 160);
    timers.push(t);

    const seq = sequence();
    const idx = inputIdx();
    if (seq[idx] === padId) {
      sound.playPop(PADS[padId].pitch);
      if (idx + 1 >= seq.length) {
        setScore(seq.length * 100);
        const nextTimer = window.setTimeout(() => startRound(seq), 500);
        timers.push(nextTimer);
      } else {
        setInputIdx(idx + 1);
      }
    } else {
      sound.playGameOver();
      setIsGameOver(true);
    }
  };

  return (
    <GameShell
      id="simon-memory"
      title="Simon Memory"
      score={score()}
      isGameOver={isGameOver()}
      onRestart={() => startGame(isDaily())}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-center gap-2 text-xs">
          <button
            onClick={() => {
              sound.playPop(500);
              startGame(false);
            }}
            class={`px-3 py-1 rounded-xl border font-bold active:scale-95 ${
              !isDaily()
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-slate-900'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            フリープレイ
          </button>
          <button
            onClick={() => {
              sound.playPop(540);
              startGame(true);
            }}
            class={`px-3 py-1 rounded-xl border font-bold active:scale-95 ${
              isDaily()
                ? 'bg-amber-500 text-white border-amber-600'
                : 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700/70'
            }`}
          >
            今日の1問
          </button>
        </div>
      }
    >
      <div class="w-full max-w-[440px] sm:max-w-[520px] flex flex-col items-center gap-4 p-2 select-none">
        <div class="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums h-5">
          <Show
            when={isStarted()}
            fallback={<span>スタートボタンを押して開始</span>}
          >
            <span>
              {isPlayingBack()
                ? `順番を覚えてください… (${sequence().length})`
                : `入力中: ${inputIdx()} / ${sequence().length}`}
            </span>
          </Show>
        </div>

        <div class="w-full aspect-square max-h-[calc(100dvh-230px)] grid grid-cols-2 gap-3 p-3 rounded-3xl bg-slate-900 border-4 border-slate-800 shadow-2xl">
          <For each={PADS}>
            {(pad) => (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handlePadPress(pad.id);
                }}
                class={`rounded-2xl border-2 transition-all duration-100 flex items-center justify-center font-black text-white/90 text-sm tracking-widest cursor-pointer ${
                  activePad() === pad.id ? pad.active : pad.idle
                }`}
              >
                {pad.label}
              </button>
            )}
          </For>
        </div>

        <Show when={!isStarted()}>
          <button
            onClick={() => startGame(isDaily())}
            class="px-8 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-black text-sm shadow-lg active:scale-95 transition-all cursor-pointer"
          >
            スタート
          </button>
        </Show>
      </div>
    </GameShell>
  );
};
