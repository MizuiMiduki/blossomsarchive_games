import { Component, createSignal, onCleanup, For, Show } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

interface Problem {
  text: string;
  answer: number;
}

function makeProblem(solved: number): Problem {
  const tier = Math.min(3, Math.floor(solved / 8));
  const ops = tier === 0 ? ['+', '-'] : ['+', '-', '×'];
  const op = ops[Math.floor(Math.random() * ops.length)];

  let a = 2 + Math.floor(Math.random() * (12 + tier * 10));
  let b = 2 + Math.floor(Math.random() * (10 + tier * 8));
  if (op === '×') {
    a = 2 + Math.floor(Math.random() * (8 + tier * 3));
    b = 2 + Math.floor(Math.random() * 9);
    return { text: `${a} × ${b}`, answer: a * b };
  }
  if (op === '-') {
    if (a < b) [a, b] = [b, a];
    return { text: `${a} - ${b}`, answer: a - b };
  }
  return { text: `${a} + ${b}`, answer: a + b };
}

function getMathRank(solved: number): string {
  if (solved >= 40) return 'S+ 計算マスター';
  if (solved >= 30) return 'S かなり速い';
  if (solved >= 20) return 'A 優秀';
  if (solved >= 12) return 'B 平均的';
  return 'C これから';
}

export const MathSprintGame: Component = () => {
  const [phase, setPhase] = createSignal<'idle' | 'playing' | 'done'>('idle');
  const [timeLeft, setTimeLeft] = createSignal(60);
  const [solved, setSolved] = createSignal(0);
  const [streak, setStreak] = createSignal(0);
  const [score, setScore] = createSignal(0);
  const [problem, setProblem] = createSignal<Problem>(makeProblem(0));
  const [input, setInput] = createSignal('');

  let timerId: number | null = null;

  const clearTimer = () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  onCleanup(clearTimer);

  const instructions = [
    '60秒間で次々と出題される四則演算（＋・－・×）をできるだけ多く解くスピード暗算ゲームです。',
    '連続正解するほどコンボボーナスが加算！PCはキーボード数字、スマホは画面下のテンキーで素早く入力できます。',
  ];

  const start = () => {
    clearTimer();
    setPhase('playing');
    setTimeLeft(60);
    setSolved(0);
    setStreak(0);
    setScore(0);
    setInput('');
    setProblem(makeProblem(0));

    timerId = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearTimer();
          setPhase('done');
          sound.playVictory();
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  };

  const restart = () => {
    clearTimer();
    setPhase('idle');
    setScore(0);
  };

  const submitAnswer = (val: string) => {
    if (phase() !== 'playing') return;
    const n = Number(val);
    if (!Number.isFinite(n)) return;

    if (n === problem().answer) {
      const nextSolved = solved() + 1;
      const nextStreak = streak() + 1;
      setSolved(nextSolved);
      setStreak(nextStreak);
      setScore((s) => s + 100 + Math.min(100, nextStreak * 10));
      setInput('');
      setProblem(makeProblem(nextSolved));
      sound.playPop(Math.min(860, 520 + nextStreak * 15));
    }
  };

  const pressKey = (k: string) => {
    if (phase() !== 'playing') return;
    if (k === 'C') {
      setInput('');
      return;
    }
    if (k === '⌫') {
      setInput((prev) => prev.slice(0, -1));
      return;
    }
    const next = (input() + k).slice(0, 5);
    setInput(next);
    if (Number(next) === problem().answer) {
      submitAnswer(next);
    }
  };

  if (typeof window !== 'undefined') {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase() !== 'playing') return;
      if (/^[0-9]$/.test(e.key)) pressKey(e.key);
      else if (e.key === 'Backspace') pressKey('⌫');
      else if (e.key === 'Escape') pressKey('C');
    };
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => window.removeEventListener('keydown', onKeyDown));
  }

  return (
    <GameShell
      id="math-sprint"
      title="Math Sprint"
      score={score()}
      isVictory={phase() === 'done'}
      victoryTitle={`${solved()}問正解 (${getMathRank(solved())})`}
      victoryMessage={`60秒スコア: ${score()}点`}
      shareSummary={phase() === 'done' ? `60秒で${solved()}問正解 (${getMathRank(solved())})` : undefined}
      onRestart={restart}
      instructions={instructions}
    >
      <div class="w-full max-w-md flex flex-col items-center justify-center gap-3 p-3 select-none">
        <Show when={phase() === 'idle'}>
          <div class="w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center shadow-xl">
            <div class="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-2">
              SPEED MATH SPRINT
            </div>
            <h2 class="text-2xl font-black text-slate-900 dark:text-white mb-2">60秒スピード暗算</h2>
            <p class="text-xs text-slate-600 dark:text-slate-400 mb-6">正解を入力した瞬間に自動で次の問題へ進みます！</p>
            <button
              onClick={() => {
                sound.playPop(520);
                start();
              }}
              class="px-8 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-lg active:scale-95 transition-all cursor-pointer"
            >
              スタート
            </button>
          </div>
        </Show>

        <Show when={phase() === 'playing'}>
          <div class="flex items-center justify-between w-full px-4 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold tabular-nums">
            <span>正解: {solved()}問</span>
            <span class="text-amber-500">コンボ: {streak()}</span>
            <span class={timeLeft() <= 10 ? 'text-rose-500 animate-pulse' : ''}>残り: {timeLeft()}s</span>
          </div>

          <div class="w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center shadow-xl">
            <div class="text-4xl sm:text-5xl font-black font-mono text-slate-900 dark:text-white mb-3">
              {problem().text} = ?
            </div>
            <div class="h-12 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-3xl font-black font-mono text-indigo-600 dark:text-indigo-400">
              {input() || ' '}
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2 w-full">
            <For each={['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫']}>
              {(k) => (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    pressKey(k);
                  }}
                  class="py-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-lg font-black text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 cursor-pointer shadow-2xs"
                >
                  {k}
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>
    </GameShell>
  );
};
