import { Component, createSignal, onCleanup, For, Show } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

type DurationSec = 5 | 10 | 30;

function getCpsRank(cps: number): string {
  if (cps >= 12) return 'S+ 神速連打';
  if (cps >= 9.5) return 'S 超高速';
  if (cps >= 7.5) return 'A 速い';
  if (cps >= 5.5) return 'B 平均的';
  return 'C ウォームアップ';
}

export const CpsTestGame: Component = () => {
  const [duration, setDuration] = createSignal<DurationSec>(5);
  const [phase, setPhase] = createSignal<'idle' | 'running' | 'done'>('idle');
  const [clicks, setClicks] = createSignal(0);
  const [timeLeft, setTimeLeft] = createSignal(5);

  let timerId: number | null = null;
  let startedAt = 0;

  const clearTimer = () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  onCleanup(clearTimer);

  const instructions = [
    '制限時間（5秒 / 10秒 / 30秒）内に、中央のボタンをできるだけ速く連打して 1秒あたりのクリック数（CPS）を計測します。',
    '最初の1タップでタイマーがスタートします。自己ベスト更新を目指しましょう！',
  ];

  const reset = (dur: DurationSec = duration()) => {
    clearTimer();
    setDuration(dur);
    setPhase('idle');
    setClicks(0);
    setTimeLeft(dur);
  };

  const handleTap = () => {
    const p = phase();
    if (p === 'done') return;

    if (p === 'idle') {
      setPhase('running');
      setClicks(1);
      startedAt = performance.now();
      sound.playPop(540);
      timerId = window.setInterval(() => {
        const elapsed = (performance.now() - startedAt) / 1000;
        const rem = Math.max(0, duration() - elapsed);
        setTimeLeft(Number(rem.toFixed(1)));
        if (rem <= 0) {
          clearTimer();
          setPhase('done');
          sound.playVictory();
        }
      }, 50);
      return;
    }

    setClicks((c) => c + 1);
    sound.playPop(580 + Math.min(240, clicks() * 3));
  };

  const cps = () => {
    if (phase() === 'idle') return 0;
    const elapsed = phase() === 'done' ? duration() : Math.max(0.1, duration() - timeLeft());
    return Number((clicks() / elapsed).toFixed(2));
  };

  const score = () => Math.round(cps() * 100);

  return (
    <GameShell
      id="cps-test"
      title="CPS Click Test"
      score={score()}
      isVictory={phase() === 'done'}
      victoryTitle={`${cps()} CPS (${getCpsRank(cps())})`}
      victoryMessage={`${duration()}秒間で ${clicks()} 回クリック！`}
      shareSummary={phase() === 'done' ? `${cps()} CPS / ${duration()}s (${getCpsRank(cps())})` : undefined}
      onRestart={() => reset()}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-center gap-2 text-xs">
          <For each={[5, 10, 30] as DurationSec[]}>
            {(sec) => (
              <button
                onClick={() => {
                  sound.playPop(480);
                  reset(sec);
                }}
                class={`px-3 py-1 rounded-xl border font-bold active:scale-95 ${
                  duration() === sec
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-slate-900'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {sec}秒
              </button>
            )}
          </For>
        </div>
      }
    >
      <div class="w-full max-w-lg flex flex-col items-center justify-center gap-4 p-3 select-none">
        <div class="flex items-center justify-between w-full px-4 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold tabular-nums shadow-2xs">
          <span>クリック: {clicks()}</span>
          <span>速度: {cps()} CPS</span>
          <span>残り: {timeLeft().toFixed(1)}s</span>
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            handleTap();
          }}
          class="w-full rounded-3xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white border-4 border-slate-700 shadow-2xl flex flex-col items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
          style={{ height: '300px' }}
        >
          <Show when={phase() === 'idle'}>
            <div class="text-3xl sm:text-4xl font-black">連打スタート！</div>
            <div class="text-xs sm:text-sm text-slate-400">{duration()}秒間できるだけ速くタップ</div>
          </Show>
          <Show when={phase() === 'running'}>
            <div class="text-4xl sm:text-5xl font-black tabular-nums">{clicks()}</div>
            <div class="text-sm font-bold text-rose-400 tabular-nums">{cps()} CPS</div>
          </Show>
          <Show when={phase() === 'done'}>
            <div class="text-4xl sm:text-5xl font-black tabular-nums">{cps()} CPS</div>
            <div class="text-sm font-bold text-amber-400">{getCpsRank(cps())}</div>
          </Show>
        </button>
      </div>
    </GameShell>
  );
};
