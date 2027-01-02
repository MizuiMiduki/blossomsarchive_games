import { Component, createSignal, onCleanup, For, Show } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

type Phase = 'idle' | 'waiting' | 'ready' | 'early' | 'result' | 'done';

const TOTAL_ROUNDS = 5;

function getRank(avgMs: number): { label: string; color: string } {
  if (avgMs < 200) return { label: 'S+ 超反応', color: 'text-amber-500' };
  if (avgMs < 240) return { label: 'S プロ級', color: 'text-emerald-500' };
  if (avgMs < 280) return { label: 'A かなり速い', color: 'text-sky-500' };
  if (avgMs < 330) return { label: 'B 平均的', color: 'text-indigo-500' };
  return { label: 'C のんびり', color: 'text-slate-500' };
}

export const ReflexTestGame: Component = () => {
  const [phase, setPhase] = createSignal<Phase>('idle');
  const [times, setTimes] = createSignal<number[]>([]);
  const [lastMs, setLastMs] = createSignal(0);

  let waitTimer: number | null = null;
  let readyAt = 0;

  const instructions = [
    '画面が赤（待機中）から緑（今すぐタップ！）に変わった瞬間にタップ／クリックする反射神経テストです。',
    '全5ラウンドの平均反応速度（ms）とランクを計測します。',
    '緑に変わる前に押すとお手つきになるので注意！',
  ];

  const clearWaitTimer = () => {
    if (waitTimer !== null) {
      window.clearTimeout(waitTimer);
      waitTimer = null;
    }
  };

  const startRound = () => {
    clearWaitTimer();
    setPhase('waiting');
    const delay = 1400 + Math.random() * 2800;
    waitTimer = window.setTimeout(() => {
      readyAt = performance.now();
      setPhase('ready');
      sound.playPop(780);
    }, delay);
  };

  const restart = () => {
    clearWaitTimer();
    setTimes([]);
    setLastMs(0);
    setPhase('idle');
  };

  const handlePadClick = () => {
    const p = phase();
    if (p === 'idle' || p === 'early' || p === 'result') {
      sound.playPop(480);
      startRound();
      return;
    }

    if (p === 'waiting') {
      clearWaitTimer();
      sound.playPop(240);
      setPhase('early');
      return;
    }

    if (p === 'ready') {
      const ms = Math.max(1, Math.round(performance.now() - readyAt));
      sound.playPop(660);
      setLastMs(ms);
      const next = [...times(), ms];
      setTimes(next);
      if (next.length >= TOTAL_ROUNDS) {
        setPhase('done');
      } else {
        setPhase('result');
      }
    }
  };

  onCleanup(clearWaitTimer);

  const avgMs = () => {
    const arr = times();
    if (arr.length === 0) return 0;
    return Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
  };

  // スコアは速いほど高得点 (例: 200ms -> 800点)
  const score = () => (avgMs() > 0 ? Math.max(100, Math.round(1000 - avgMs())) : 0);

  const padStyle = () => {
    switch (phase()) {
      case 'waiting':
        return 'bg-rose-600 hover:bg-rose-600 text-white border-rose-500';
      case 'ready':
        return 'bg-emerald-500 hover:bg-emerald-500 text-white border-emerald-400';
      case 'early':
        return 'bg-amber-500 text-white border-amber-400';
      case 'result':
        return 'bg-sky-600 hover:bg-sky-500 text-white border-sky-500';
      default:
        return 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white border-slate-700';
    }
  };

  return (
    <GameShell
      id="reflex-test"
      title="Reflex Test"
      score={score()}
      isVictory={phase() === 'done'}
      victoryTitle={`平均 ${avgMs()} ms (${getRank(avgMs()).label})`}
      victoryMessage={`最速: ${times().length > 0 ? Math.min(...times()) : 0} ms`}
      shareSummary={avgMs() > 0 ? `平均 ${avgMs()} ms (${getRank(avgMs()).label})` : undefined}
      onRestart={restart}
      instructions={instructions}
    >
      <div class="w-full max-w-2xl flex flex-col items-center justify-center gap-4 p-3 select-none">
        {/* 進捗インジケーター */}
        <div class="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
          <span>ラウンド {Math.min(times().length + (phase() === 'done' ? 0 : 1), TOTAL_ROUNDS)} / {TOTAL_ROUNDS}</span>
          <Show when={avgMs() > 0}>
            <span class="px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800">
              平均 {avgMs()} ms
            </span>
          </Show>
        </div>

        {/* メイン計測パッド */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            handlePadClick();
          }}
          class={`w-full h-[300px] sm:h-[380px] rounded-3xl border-4 shadow-2xl flex flex-col items-center justify-center gap-2 transition-colors duration-75 active:scale-[0.99] cursor-pointer ${padStyle()}`}
        >
          <Show when={phase() === 'idle'}>
            <div class="text-3xl sm:text-4xl font-black tracking-tight">タップしてスタート</div>
            <div class="text-xs sm:text-sm opacity-80">緑色に変わった瞬間にタップ！</div>
          </Show>
          <Show when={phase() === 'waiting'}>
            <div class="text-3xl sm:text-4xl font-black tracking-tight">待って…</div>
            <div class="text-xs sm:text-sm opacity-80">緑に変わったらすぐタップ</div>
          </Show>
          <Show when={phase() === 'ready'}>
            <div class="text-4xl sm:text-6xl font-black tracking-tight">今だ！！</div>
          </Show>
          <Show when={phase() === 'early'}>
            <div class="text-3xl sm:text-4xl font-black">お手つき！</div>
            <div class="text-xs sm:text-sm opacity-90">タップしてもう一度</div>
          </Show>
          <Show when={phase() === 'result'}>
            <div class="text-5xl sm:text-7xl font-black tabular-nums">{lastMs()} ms</div>
            <div class="text-xs sm:text-sm opacity-90 mt-1">タップして次のラウンドへ</div>
          </Show>
          <Show when={phase() === 'done'}>
            <div class="text-4xl sm:text-6xl font-black tabular-nums">{avgMs()} ms</div>
            <div class={`text-base font-extrabold mt-1 bg-white/90 px-3 py-1 rounded-full ${getRank(avgMs()).color}`}>
              {getRank(avgMs()).label}
            </div>
          </Show>
        </button>

        {/* 各ラウンド記録 */}
        <Show when={times().length > 0}>
          <div class="flex items-center justify-center gap-2 flex-wrap tabular-nums">
            <For each={times()}>
              {(ms, idx) => (
                <div class="px-3 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 shadow-2xs">
                  #{idx() + 1}: {ms} ms
                </div>
              )}
            </For>
          </div>
        </Show>
      </div>
    </GameShell>
  );
};
