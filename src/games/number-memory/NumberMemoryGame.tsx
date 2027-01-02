import { Component, createSignal, onCleanup, Show } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

type Phase = 'idle' | 'memorize' | 'input' | 'wrong';

function getRank(digits: number): string {
  if (digits >= 12) return 'S+ 超人記憶';
  if (digits >= 10) return 'S 驚異的';
  if (digits >= 8) return 'A 優秀';
  if (digits >= 6) return 'B 平均的';
  return 'C これから';
}

export const NumberMemoryGame: Component = () => {
  const [phase, setPhase] = createSignal<Phase>('idle');
  const [level, setLevel] = createSignal(1);
  const [targetNum, setTargetNum] = createSignal('');
  const [guess, setGuess] = createSignal('');
  const [progress, setProgress] = createSignal(100);
  const [bestDigits, setBestDigits] = createSignal(0);

  let timerId: number | null = null;
  let inputRef: HTMLInputElement | undefined;

  const clearTimer = () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  onCleanup(clearTimer);

  const instructions = [
    '画面に表示される数字を制限時間内に記憶し、数字が消えたら正確に入力してください。',
    '正解するたびに桁数が1桁ずつ増えていきます（1桁 → 2桁 → 3桁…）。',
    '1回でも間違えると終了！あなたの瞬間記憶の限界桁数をテストしましょう。',
  ];

  const generateDigits = (len: number): string => {
    let s = '';
    for (let i = 0; i < len; i++) {
      s += String(i === 0 && len > 1 ? 1 + Math.floor(Math.random() * 9) : Math.floor(Math.random() * 10));
    }
    return s;
  };

  const startRound = (lvl: number) => {
    clearTimer();
    const num = generateDigits(lvl);
    setLevel(lvl);
    setTargetNum(num);
    setGuess('');
    setProgress(100);
    setPhase('memorize');

    const totalMs = 1500 + lvl * 450;
    const startedAt = performance.now();
    timerId = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const pct = Math.max(0, 100 - (elapsed / totalMs) * 100);
      setProgress(pct);
      if (pct <= 0) {
        clearTimer();
        setPhase('input');
        sound.playPop(500);
        setTimeout(() => inputRef?.focus(), 30);
      }
    }, 30);
  };

  const restart = () => {
    clearTimer();
    setBestDigits(0);
    setLevel(1);
    setPhase('idle');
  };

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    if (phase() !== 'input') return;
    const val = guess().trim();
    if (!val) return;

    if (val === targetNum()) {
      sound.playMatch(4);
      setBestDigits(level());
      startRound(level() + 1);
    } else {
      sound.playGameOver();
      setPhase('wrong');
    }
  };

  const score = () => bestDigits() * 100;

  return (
    <GameShell
      id="number-memory"
      title="Number Memory"
      score={score()}
      isGameOver={phase() === 'wrong'}
      gameOverTitle={`記録: ${bestDigits()}桁 (${getRank(bestDigits())})`}
      gameOverMessage={`正解: ${targetNum()} / 入力: ${guess()}`}
      shareSummary={`記録 ${bestDigits()}桁 (${getRank(bestDigits())})`}
      onRestart={restart}
      instructions={instructions}
    >
      <div class="w-full max-w-md flex flex-col items-center justify-center gap-4 p-4 select-none">
        <Show when={phase() === 'idle'}>
          <div class="w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center shadow-xl">
            <div class="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-2">
              NUMBER MEMORY TEST
            </div>
            <h2 class="text-2xl font-black text-slate-900 dark:text-white mb-2">瞬間数字記憶テスト</h2>
            <p class="text-xs text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
              表示される数字を覚えて入力しよう。1問ごとに桁数が1つ増えます。
            </p>
            <button
              onClick={() => {
                sound.playPop(520);
                startRound(1);
              }}
              class="px-8 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-black text-sm shadow-lg active:scale-95 transition-all cursor-pointer"
            >
              スタート
            </button>
          </div>
        </Show>

        <Show when={phase() === 'memorize'}>
          <div class="w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center shadow-xl">
            <div class="text-xs font-bold text-slate-500 dark:text-slate-400 mb-3">
              レベル {level()}（{level()}桁）
            </div>
            <div class="text-4xl sm:text-5xl font-black font-mono tracking-widest text-slate-900 dark:text-white mb-6 break-all">
              {targetNum()}
            </div>
            <div class="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                class="h-full bg-indigo-500 transition-none"
                style={{ width: `${progress()}%` }}
              />
            </div>
          </div>
        </Show>

        <Show when={phase() === 'input'}>
          <form
            onSubmit={handleSubmit}
            class="w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center shadow-xl flex flex-col gap-4"
          >
            <div class="text-xs font-bold text-slate-500 dark:text-slate-400">
              覚えた {level()}桁 の数字を入力してください
            </div>
            <input
              ref={inputRef}
              id="number-memory-input"
              name="number-memory"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              value={guess()}
              onInput={(e) => setGuess(e.currentTarget.value)}
              placeholder="数字を入力..."
              aria-label="覚えた数字を入力"
              class="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-center text-2xl font-black font-mono tracking-widest text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              class="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm shadow-md active:scale-95 transition-all cursor-pointer"
            >
              回答する
            </button>
          </form>
        </Show>
      </div>
    </GameShell>
  );
};
