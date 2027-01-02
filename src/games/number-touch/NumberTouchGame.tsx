import { Component, createSignal, For, Show, onCleanup } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

function getTouchRank(sec: number): string {
  if (sec <= 12) return 'S+ 神速の周辺視野';
  if (sec <= 16) return 'S 超高速';
  if (sec <= 22) return 'A 優秀';
  if (sec <= 30) return 'B 平均的';
  return 'C これから';
}

export const NumberTouchGame: Component = () => {
  const [phase, setPhase] = createSignal<'idle' | 'playing' | 'done'>('idle');
  const [numbers, setNumbers] = createSignal<number[]>([]);
  const [nextNum, setNextNum] = createSignal(1);
  const [elapsedMs, setElapsedMs] = createSignal(0);
  const [mistakes, setMistakes] = createSignal(0);

  let startTime = 0;
  let rafId: number | null = null;

  const stopTimer = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  onCleanup(stopTimer);

  const tick = () => {
    if (phase() !== 'playing') return;
    setElapsedMs(performance.now() - startTime);
    rafId = requestAnimationFrame(tick);
  };

  const start = () => {
    stopTimer();
    const arr = Array.from({ length: 25 }, (_, i) => i + 1);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    setNumbers(arr);
    setNextNum(1);
    setElapsedMs(0);
    setMistakes(0);
    startTime = performance.now();
    setPhase('playing');
    sound.playPop(520);
    rafId = requestAnimationFrame(tick);
  };

  const tapNumber = (n: number) => {
    if (phase() !== 'playing') return;
    if (n === nextNum()) {
      sound.playPop(440 + n * 16);
      if (n === 25) {
        stopTimer();
        setElapsedMs(performance.now() - startTime);
        setPhase('done');
        sound.playVictory();
      } else {
        setNextNum(n + 1);
      }
    } else if (n > nextNum()) {
      setMistakes((m) => m + 1);
      sound.playPop(200);
    }
  };

  const sec = () => Number((elapsedMs() / 1000).toFixed(2));
  const score = () => (phase() === 'done' ? Math.max(100, Math.round(60000 / Math.max(1, elapsedMs() / 100)) - mistakes() * 20) : 0);

  const instructions = [
    '5×5のマスにランダムに並んだ「1」から「25」までの数字を、順番にできるだけ速くタップしてください。',
    '視点を中央に置いて周辺視野で次の数字を探すのがタイム短縮のコツです（シュルツ・テーブル）。',
  ];

  return (
    <GameShell
      id="number-touch"
      title="1-25 Number Touch"
      score={score()}
      isVictory={phase() === 'done'}
      victoryTitle={`記録: ${sec()}秒 (${getTouchRank(sec())})`}
      victoryMessage={`ミス回数: ${mistakes()}回`}
      shareSummary={phase() === 'done' ? `1〜25早押し ${sec()}秒 (${getTouchRank(sec())})` : undefined}
      onRestart={start}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-between w-full max-w-md px-4 py-1.5 bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs font-bold tabular-nums">
          <span>次: {phase() === 'done' ? '完了!' : nextNum()}</span>
          <span>タイム: {sec().toFixed(2)}s</span>
          <span>ミス: {mistakes()}</span>
        </div>
      }
    >
      <div class="w-full max-w-md flex flex-col items-center justify-center p-2 select-none">
        <Show when={phase() === 'idle'}>
          <div class="w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center shadow-xl">
            <div class="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-2">
              SCHULTE TABLE 1-25
            </div>
            <h2 class="text-2xl font-black text-slate-900 dark:text-white mb-2">1〜25 早押しテスト</h2>
            <p class="text-xs text-slate-600 dark:text-slate-400 mb-6">周辺視野と反応速度を鍛える定番25マスタイムアタック！</p>
            <button
              onClick={start}
              class="px-8 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-black text-sm shadow-lg active:scale-95 transition-all cursor-pointer"
            >
              スタート
            </button>
          </div>
        </Show>

        <Show when={phase() !== 'idle'}>
          <div class="w-full aspect-square grid grid-cols-5 gap-1.5 p-2.5 rounded-3xl bg-slate-950 border-4 border-slate-800 shadow-2xl" style={{ 'max-height': 'min(62dvh, 420px)' }}>
            <For each={numbers()}>
              {(n) => {
                const cleared = () => n < nextNum() || phase() === 'done';
                return (
                  <button
                    type="button"
                    disabled={cleared()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      tapNumber(n);
                    }}
                    class={`w-full h-full rounded-xl border font-black text-lg sm:text-xl flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                      cleared()
                        ? 'bg-emerald-950/60 border-emerald-700/50 text-emerald-300 opacity-50'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
                    }`}
                  >
                    {n}
                  </button>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </GameShell>
  );
};
