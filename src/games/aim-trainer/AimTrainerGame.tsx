import { Component, createSignal, Show } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

const TOTAL_TARGETS = 25;

function getAimRank(avgMs: number, acc: number): string {
  if (avgMs < 320 && acc >= 90) return 'S+ 神エイム';
  if (avgMs < 400 && acc >= 85) return 'S プロ級';
  if (avgMs < 500) return 'A 高精度';
  if (avgMs < 650) return 'B 平均的';
  return 'C 練習中';
}

export const AimTrainerGame: Component = () => {
  const [phase, setPhase] = createSignal<'idle' | 'playing' | 'done'>('idle');
  const [remaining, setRemaining] = createSignal(TOTAL_TARGETS);
  const [hits, setHits] = createSignal(0);
  const [clicks, setClicks] = createSignal(0);
  const [targetPos, setTargetPos] = createSignal<{ x: number; y: number }>({ x: 50, y: 50 });
  const [avgMs, setAvgMs] = createSignal(0);

  let startedAt = 0;

  const instructions = [
    'フィールド内に出現する25個のターゲットを、できるだけ速く正確にクリック／タップしましょう。',
    '終了時に「1ターゲットあたりの平均時間（ms）」と「命中率（%）」を計測します。',
    'PCのマウス練習やスマホのタップ精度トレーニングに最適です！',
  ];

  const moveTarget = () => {
    setTargetPos({
      x: 12 + Math.random() * 76,
      y: 14 + Math.random() * 72,
    });
  };

  const start = () => {
    sound.playPop(520);
    setPhase('playing');
    setRemaining(TOTAL_TARGETS);
    setHits(0);
    setClicks(0);
    setAvgMs(0);
    startedAt = performance.now();
    moveTarget();
  };

  const restart = () => {
    setPhase('idle');
    setRemaining(TOTAL_TARGETS);
    setHits(0);
    setClicks(0);
    setAvgMs(0);
  };

  const handleMiss = () => {
    if (phase() !== 'playing') return;
    setClicks((c) => c + 1);
    sound.playPop(240);
  };

  const handleHit = (e: MouseEvent | PointerEvent) => {
    e.stopPropagation();
    if (phase() !== 'playing') return;
    sound.playPop(680);
    const nextHits = hits() + 1;
    setHits(nextHits);
    setClicks((c) => c + 1);
    const rem = remaining() - 1;
    setRemaining(rem);

    if (rem <= 0) {
      const totalMs = performance.now() - startedAt;
      setAvgMs(Math.round(totalMs / TOTAL_TARGETS));
      sound.playVictory();
      setPhase('done');
    } else {
      moveTarget();
    }
  };

  const accuracy = () => (clicks() === 0 ? 100 : Math.round((hits() / clicks()) * 100));
  const score = () =>
    phase() === 'done' && avgMs() > 0
      ? Math.max(100, Math.round((1000 - avgMs()) * (accuracy() / 100) * 2))
      : hits() * 20;

  return (
    <GameShell
      id="aim-trainer"
      title="Aim Trainer"
      score={score()}
      isVictory={phase() === 'done'}
      victoryTitle={`平均 ${avgMs()} ms (${getAimRank(avgMs(), accuracy())})`}
      victoryMessage={`命中率: ${accuracy()}% (${TOTAL_TARGETS}ターゲット)`}
      shareSummary={phase() === 'done' ? `平均 ${avgMs()} ms / 命中率 ${accuracy()}% (${getAimRank(avgMs(), accuracy())})` : undefined}
      onRestart={restart}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-between w-full max-w-md px-4 py-1.5 bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs font-bold shadow-2xs tabular-nums">
          <span>残り: {remaining()}</span>
          <span>命中率: {accuracy()}%</span>
        </div>
      }
    >
      <div
        onPointerDown={handleMiss}
        class="w-full max-w-2xl lg:max-w-3xl h-[380px] sm:h-[480px] max-h-[calc(100dvh-170px)] rounded-3xl bg-slate-950 border-4 border-slate-800 shadow-2xl relative overflow-hidden select-none touch-none cursor-crosshair"
      >
        <Show when={phase() === 'idle'}>
          <div class="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white">
            <div class="text-xs font-bold uppercase tracking-widest text-rose-400 mb-2">AIM TRAINER</div>
            <h2 class="text-2xl sm:text-3xl font-black mb-2">25ターゲット・エイム練習</h2>
            <p class="text-xs text-slate-400 mb-6">的が25回連続で出現します。正確かつ最速で撃ち抜こう！</p>
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                start();
              }}
              class="px-8 py-3 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white font-black text-sm shadow-lg active:scale-95 transition-all cursor-pointer"
            >
              スタート
            </button>
          </div>
        </Show>

        <Show when={phase() === 'playing'}>
          <button
            type="button"
            onPointerDown={handleHit}
            style={{
              left: `${targetPos().x}%`,
              top: `${targetPos().y}%`,
              transform: 'translate(-50%, -50%)',
            }}
            aria-label="Target"
            class="absolute w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-rose-500 border-4 border-white shadow-lg flex items-center justify-center active:scale-90 cursor-pointer"
          >
            <span class="w-4 h-4 rounded-full bg-white" />
          </button>
        </Show>
      </div>
    </GameShell>
  );
};
