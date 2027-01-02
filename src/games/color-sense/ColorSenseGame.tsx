import { Component, createSignal, onCleanup, For } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

function getEyeRank(lvl: number): string {
  if (lvl >= 35) return 'S+ 鷹の目';
  if (lvl >= 26) return 'S デザイナー級';
  if (lvl >= 18) return 'A 鋭い色彩感覚';
  if (lvl >= 10) return 'B 標準的';
  return 'C これから';
}

export const ColorSenseGame: Component = () => {
  const [level, setLevel] = createSignal(1);
  const [timeLeft, setTimeLeft] = createSignal(45);
  const [isGameOver, setIsGameOver] = createSignal(false);
  const [gridSize, setGridSize] = createSignal(2);
  const [baseColor, setBaseColor] = createSignal('rgb(99, 102, 241)');
  const [oddColor, setOddColor] = createSignal('rgb(130, 132, 255)');
  const [oddIdx, setOddIdx] = createSignal(0);

  let timerId: number | null = null;

  const clearTimer = () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  onCleanup(clearTimer);

  const instructions = [
    '並んだカラータイルの中から「1つだけ微妙に色が違うマス」を見つけ出してタップしてください。',
    'レベルが上がるほどマス目が増え、色の差がどんどん繊細になっていきます！',
    '制限時間は45秒（間違えると-3秒ペナルティ）。どこまで見分けられるか挑戦しましょう。',
  ];

  const generateRound = (lvl: number) => {
    const size = Math.min(7, 2 + Math.floor((lvl - 1) / 3));
    const total = size * size;
    const r = 45 + Math.floor(Math.random() * 165);
    const g = 45 + Math.floor(Math.random() * 165);
    const b = 45 + Math.floor(Math.random() * 165);

    const delta = Math.max(6, Math.round(52 - lvl * 1.4));
    const sign = Math.random() < 0.5 ? 1 : -1;
    const clamp = (v: number) => Math.max(0, Math.min(255, v));

    setGridSize(size);
    setBaseColor(`rgb(${r}, ${g}, ${b})`);
    setOddColor(`rgb(${clamp(r + sign * delta)}, ${clamp(g + sign * delta)}, ${clamp(b + sign * delta)})`);
    setOddIdx(Math.floor(Math.random() * total));
  };

  const start = () => {
    clearTimer();
    setLevel(1);
    setTimeLeft(45);
    setIsGameOver(false);
    generateRound(1);

    timerId = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearTimer();
          sound.playGameOver();
          setIsGameOver(true);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  };

  start();

  const handleTileClick = (idx: number) => {
    if (isGameOver()) return;
    if (idx === oddIdx()) {
      const nextLvl = level() + 1;
      sound.playPop(Math.min(880, 480 + nextLvl * 12));
      setLevel(nextLvl);
      generateRound(nextLvl);
    } else {
      sound.playPop(220);
      setTimeLeft((t) => {
        const next = Math.max(0, t - 3);
        if (next === 0) {
          clearTimer();
          sound.playGameOver();
          setIsGameOver(true);
        }
        return next;
      });
    }
  };

  const score = () => (level() - 1) * 100;

  return (
    <GameShell
      id="color-sense"
      title="Color Sense Test"
      score={score()}
      isGameOver={isGameOver()}
      gameOverTitle={`Lv.${level()} (${getEyeRank(level())})`}
      gameOverMessage={`見分けた回数: ${level() - 1}回`}
      shareSummary={`Lv.${level()} (${getEyeRank(level())})`}
      onRestart={start}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-between w-full max-w-md px-4 py-1.5 bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs font-bold shadow-2xs tabular-nums">
          <span>レベル: {level()}</span>
          <span class={timeLeft() <= 10 ? 'text-rose-500 animate-pulse' : 'text-slate-700 dark:text-slate-200'}>
            残り時間: {timeLeft()}s
          </span>
        </div>
      }
    >
      <div class="w-full max-w-[440px] sm:max-w-[540px] max-h-[calc(100dvh-165px)] aspect-square p-3 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl select-none">
        <div
          class="w-full h-full grid gap-1.5 sm:gap-2"
          style={{
            'grid-template-columns': `repeat(${gridSize()}, minmax(0, 1fr))`,
            'grid-template-rows': `repeat(${gridSize()}, minmax(0, 1fr))`,
          }}
        >
          <For each={Array.from({ length: gridSize() * gridSize() }, (_, i) => i)}>
            {(idx) => (
              <button
                type="button"
                onClick={() => handleTileClick(idx)}
                style={{ 'background-color': idx === oddIdx() ? oddColor() : baseColor() }}
                aria-label={`Color tile ${idx + 1}`}
                class="w-full h-full rounded-xl transition-transform active:scale-95 cursor-pointer shadow-2xs"
              />
            )}
          </For>
        </div>
      </div>
    </GameShell>
  );
};
