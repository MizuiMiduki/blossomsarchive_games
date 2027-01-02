import { Component, createSignal, For, Show } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

const COLS = 5;
const ROWS = 6;
const TOTAL_CELLS = COLS * ROWS;

function getMemoryRank(maxCount: number): string {
  if (maxCount >= 12) return 'S+ 神域の瞬間記憶';
  if (maxCount >= 9) return 'S 驚異的瞬間記憶';
  if (maxCount >= 7) return 'A 優秀';
  if (maxCount >= 5) return 'B 平均的';
  return 'C これから';
}

export const FlashMemoryGame: Component = () => {
  const [phase, setPhase] = createSignal<'idle' | 'playing' | 'gameover'>('idle');
  const [count, setCount] = createSignal(4);
  const [lives, setLives] = createSignal(3);
  const [nextNum, setNextNum] = createSignal(1);
  const [hidden, setHidden] = createSignal(false);
  const [cells, setCells] = createSignal<number[]>([]); // 0 = empty, 1..N = number

  const instructions = [
    '画面に並んだ「1, 2, 3…」の数字の位置を瞬時に覚えて、1から順番にタップしてください。',
    '「1」をタップした瞬間に他の数字はすべて隠れます！記憶を頼りに残りのマスを順番通りに押しましょう。',
    'クリアするたびに数字が1つ増えます。ライフは3つです。',
  ];

  const setupRound = (numCount: number) => {
    const arr = Array(TOTAL_CELLS).fill(0);
    const indices = Array.from({ length: TOTAL_CELLS }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    for (let n = 1; n <= numCount; n++) {
      arr[indices[n - 1]] = n;
    }
    setCells(arr);
    setNextNum(1);
    setHidden(false);
  };

  const start = () => {
    sound.playPop(520);
    setCount(4);
    setLives(3);
    setPhase('playing');
    setupRound(4);
  };

  const restart = () => {
    setPhase('idle');
    setCount(4);
    setLives(3);
  };

  const handleCellClick = (idx: number) => {
    if (phase() !== 'playing') return;
    const val = cells()[idx];
    if (val === 0) return;

    if (val === nextNum()) {
      sound.playPop(480 + val * 30);
      if (val === 1 && count() > 1) {
        setHidden(true);
      }
      const next = cells().slice();
      next[idx] = 0;
      setCells(next);

      if (val === count()) {
        sound.playMatch(5);
        const nextCount = Math.min(20, count() + 1);
        setCount(nextCount);
        setupRound(nextCount);
      } else {
        setNextNum(val + 1);
      }
    } else {
      const rem = lives() - 1;
      setLives(rem);
      if (rem <= 0) {
        sound.playGameOver();
        setPhase('gameover');
      } else {
        sound.playPop(240);
        setupRound(count());
      }
    }
  };

  const bestReached = () => Math.max(0, count() - 1);
  const score = () => bestReached() * 100;

  return (
    <GameShell
      id="flash-memory"
      title="Flash Memory Test"
      score={score()}
      isGameOver={phase() === 'gameover'}
      gameOverTitle={`記録: ${bestReached()}個 (${getMemoryRank(bestReached())})`}
      gameOverMessage="また挑戦して瞬間空間記憶を鍛えよう！"
      shareSummary={`記録 ${bestReached()}個 (${getMemoryRank(bestReached())})`}
      onRestart={restart}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-between w-full max-w-md px-4 py-1.5 bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs font-bold tabular-nums">
          <span>数字の数: {count()}</span>
          <span class="text-rose-500">ライフ: {'❤️'.repeat(Math.max(0, lives()))}</span>
        </div>
      }
    >
      <div class="w-full max-w-lg flex flex-col items-center justify-center p-2 select-none">
        <Show when={phase() === 'idle'}>
          <div class="w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center shadow-xl">
            <div class="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-2">
              FLASH MEMORY TEST
            </div>
            <h2 class="text-2xl font-black text-slate-900 dark:text-white mb-2">瞬間記憶テスト</h2>
            <p class="text-xs text-slate-600 dark:text-slate-400 mb-6">「1」を押すと数字が隠れます。順番通りにすべて押せるかな？</p>
            <button
              onClick={start}
              class="px-8 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-black text-sm shadow-lg active:scale-95 transition-all cursor-pointer"
            >
              スタート
            </button>
          </div>
        </Show>

        <Show when={phase() === 'playing'}>
          <div class="w-full max-w-md grid grid-cols-5 grid-rows-6 gap-2 p-3 rounded-3xl bg-slate-950 border-4 border-slate-800 shadow-2xl" style={{ height: 'min(62dvh, 460px)' }}>
            <For each={cells()}>
              {(val, idx) => (
                <Show
                  when={val > 0}
                  fallback={<div class="w-full h-full rounded-xl" />}
                >
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleCellClick(idx());
                    }}
                    class={`w-full h-full rounded-xl border-2 font-black text-xl sm:text-2xl flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                      hidden()
                        ? 'bg-white border-slate-200 text-transparent'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-white'
                    }`}
                  >
                    {hidden() ? '' : val}
                  </button>
                </Show>
              )}
            </For>
          </div>
        </Show>
      </div>
    </GameShell>
  );
};
