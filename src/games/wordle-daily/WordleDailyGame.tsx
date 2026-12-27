import { Component, createSignal, For, Show, onSettled, onCleanup } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';
import { createSeededRandom, getTodayDateKey, hashStringToSeed } from '../../utils/seededRandom.ts';
import { ShareIcon } from '../../components/Icons.tsx';

// 定番の5文字英単語リスト（日替わり & ランダム両対応）
const WORD_LIST = [
  'APPLE', 'BLOOM', 'BRAIN', 'BRAVE', 'BRUSH', 'CHAIR', 'CHARM', 'CHESS', 'CLEAN', 'CLEAR',
  'CLOUD', 'CORAL', 'CRANE', 'CRAFT', 'CREAM', 'CROWN', 'DANCE', 'DREAM', 'DRIVE', 'EARTH',
  'FAITH', 'FIELD', 'FLAME', 'FLASH', 'FLOAT', 'FLORA', 'FOCUS', 'FRAME', 'FRESH', 'FRUIT',
  'GLASS', 'GLOBE', 'GRACE', 'GRAIN', 'GRAND', 'GRASS', 'GREEN', 'GUIDE', 'HAPPY', 'HEART',
  'HONEY', 'HOUSE', 'IDEAL', 'IMAGE', 'INDEX', 'JUICE', 'KNIFE', 'LIGHT', 'LOTUS', 'LUCKY',
  'MAGIC', 'MAPLE', 'MATCH', 'METAL', 'MUSIC', 'NIGHT', 'NOBLE', 'OCEAN', 'OLIVE', 'ORBIT',
  'PAINT', 'PANEL', 'PAPER', 'PARTY', 'PEACE', 'PEARL', 'PETAL', 'PHONE', 'PIANO', 'PLANT',
  'PLATE', 'POWER', 'PRIDE', 'PRIME', 'PRINT', 'PRIZE', 'QUEEN', 'QUICK', 'QUIET', 'RADIO',
  'REACH', 'RIVER', 'ROBOT', 'ROUND', 'ROYAL', 'SCALE', 'SCORE', 'SENSE', 'SHADE', 'SHAPE',
  'SHARE', 'SHELL', 'SHINE', 'SHORE', 'SIGHT', 'SKILL', 'SLEEP', 'SMART', 'SMILE', 'SMOKE',
  'SOUND', 'SPACE', 'SPARK', 'SPEED', 'SPICE', 'SPORT', 'STAGE', 'START', 'STEAM', 'STEEL',
  'STONE', 'STORM', 'STORY', 'STYLE', 'SUGAR', 'SUNNY', 'SWEET', 'TABLE', 'TASTE', 'THEME',
  'THINK', 'TIGER', 'TITLE', 'TOWER', 'TRACK', 'TRAIN', 'TREND', 'TRUST', 'UNITY', 'VALUE',
  'VOICE', 'WATER', 'WHEEL', 'WHITE', 'WORLD', 'YOUTH', 'ZEBRA',
];

const KEY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

type LetterState = 'correct' | 'present' | 'absent' | 'empty';

function evaluateGuess(guess: string, target: string): LetterState[] {
  const result: LetterState[] = Array(5).fill('absent');
  const remaining: Record<string, number> = {};

  for (let i = 0; i < 5; i++) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
    } else {
      remaining[target[i]] = (remaining[target[i]] || 0) + 1;
    }
  }

  for (let i = 0; i < 5; i++) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    if (remaining[ch] && remaining[ch] > 0) {
      result[i] = 'present';
      remaining[ch] -= 1;
    }
  }

  return result;
}

function getDailyWord(): string {
  const rng = createSeededRandom(hashStringToSeed(`wordle-daily-${getTodayDateKey()}`));
  return WORD_LIST[Math.floor(rng() * WORD_LIST.length)];
}

export const WordleDailyGame: Component = () => {
  const [isDaily, setIsDaily] = createSignal(true);
  const [target, setTarget] = createSignal(getDailyWord());
  const [guesses, setGuesses] = createSignal<string[]>([]);
  const [current, setCurrent] = createSignal('');
  const [statusMsg, setStatusMsg] = createSignal('');
  const [isVictory, setIsVictory] = createSignal(false);
  const [isGameOver, setIsGameOver] = createSignal(false);
  const [copiedEmoji, setCopiedEmoji] = createSignal(false);

  const instructions = [
    '6回以内に隠された5文字の英単語を当てるワードパズルです。',
    '緑（正解）：文字と位置の両方が一致しています。',
    '黄（惜しい）：文字は含まれていますが位置が違います。',
    '灰（ハズレ）：その文字は含まれていません。',
    '「今日の1問」は全ユーザー共通。クリア後は絵文字グリッドで結果をSNSシェアできます！',
  ];

  const startNewGame = (daily: boolean) => {
    setIsDaily(daily);
    const nextTarget = daily
      ? getDailyWord()
      : WORD_LIST[Math.floor(Math.random() * WORD_LIST.length)];
    setTarget(nextTarget);
    setGuesses([]);
    setCurrent('');
    setStatusMsg('');
    setIsVictory(false);
    setIsGameOver(false);
    setCopiedEmoji(false);
  };

  const letterStatesMap = () => {
    const map: Record<string, LetterState> = {};
    const priority: Record<LetterState, number> = {
      correct: 3,
      present: 2,
      absent: 1,
      empty: 0,
    };
    const tgt = target();
    for (const g of guesses()) {
      const evals = evaluateGuess(g, tgt);
      for (let i = 0; i < 5; i++) {
        const ch = g[i];
        const prev = map[ch] || 'empty';
        if (priority[evals[i]] > priority[prev]) {
          map[ch] = evals[i];
        }
      }
    }
    return map;
  };

  const submitGuess = () => {
    if (isVictory() || isGameOver()) return;
    const guess = current().trim().toUpperCase();
    if (guess.length !== 5) {
      sound.playPop(300);
      setStatusMsg('5文字入力してください');
      return;
    }

    const nextGuesses = [...guesses(), guess];
    setGuesses(nextGuesses);
    setCurrent('');
    setStatusMsg('');

    if (guess === target()) {
      sound.playVictory();
      setIsVictory(true);
    } else if (nextGuesses.length >= 6) {
      sound.playGameOver();
      setIsGameOver(true);
      setStatusMsg(`正解: ${target()}`);
    } else {
      sound.playPop(520);
    }
  };

  const handleKey = (key: string) => {
    if (isVictory() || isGameOver()) return;
    if (key === 'ENTER') {
      submitGuess();
    } else if (key === 'BACK' || key === 'BACKSPACE') {
      sound.playPop(400);
      setCurrent((prev) => prev.slice(0, -1));
      setStatusMsg('');
    } else if (/^[A-Z]$/.test(key) && current().length < 5) {
      sound.playPop(480);
      setCurrent((prev) => prev + key);
      setStatusMsg('');
    }
  };

  const copyEmojiResult = async () => {
    const tgt = target();
    const rows = guesses().map((g) =>
      evaluateGuess(g, tgt)
        .map((st) => (st === 'correct' ? '🟩' : st === 'present' ? '🟨' : '⬛'))
        .join('')
    );
    const label = isDaily() ? getTodayDateKey() : 'Random';
    const scoreStr = isVictory() ? `${guesses().length}/6` : 'X/6';
    const text = `Daily Word (${label}) ${scoreStr}\n${rows.join('\n')}\nhttps://games.blossomsarchive.com/game/wordle-daily/`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedEmoji(true);
      setTimeout(() => setCopiedEmoji(false), 2000);
    } catch {}
  };

  onSettled(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toUpperCase();
      if (k === 'ENTER' || k === 'BACKSPACE' || /^[A-Z]$/.test(k)) {
        handleKey(k);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => window.removeEventListener('keydown', onKeyDown));
  });

  const score = () => (isVictory() ? (7 - guesses().length) * 100 : 0);

  return (
    <GameShell
      id="wordle-daily"
      title="Daily Word"
      score={score()}
      isVictory={isVictory()}
      isGameOver={isGameOver()}
      victoryTitle={`クリア！ (${guesses().length}/6)`}
      victoryMessage={`正解: ${target()}`}
      gameOverTitle="残念！"
      gameOverMessage={`正解は「${target()}」でした`}
      onRestart={() => startNewGame(isDaily())}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-center gap-2 text-xs">
          <button
            onClick={() => {
              sound.playPop(500);
              startNewGame(true);
            }}
            class={`px-3 py-1 rounded-xl border font-bold transition-all active:scale-95 cursor-pointer ${
              isDaily()
                ? 'bg-emerald-600 text-white border-emerald-700'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            今日の1問
          </button>
          <button
            onClick={() => {
              sound.playPop(500);
              startNewGame(false);
            }}
            class={`px-3 py-1 rounded-xl border font-bold transition-all active:scale-95 cursor-pointer ${
              !isDaily()
                ? 'bg-indigo-600 text-white border-indigo-700'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            ランダム連続
          </button>
          <Show when={guesses().length > 0}>
            <button
              onClick={copyEmojiResult}
              class="px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1 active:scale-95 cursor-pointer"
            >
              <ShareIcon size={13} />
              <span>{copiedEmoji() ? 'コピー完了!' : '結果コピー'}</span>
            </button>
          </Show>
        </div>
      }
    >
      <div class="w-full max-w-md flex flex-col items-center justify-center gap-3 p-2 select-none">
        {/* ステータスメッセージ */}
        <div class="h-5 text-xs font-bold text-rose-600 dark:text-rose-400">
          <Show when={statusMsg()}>
            <span>{statusMsg()}</span>
          </Show>
        </div>

        {/* 6×5 ワードグリッド */}
        <div class="grid grid-rows-6 gap-1.5 w-full max-w-[300px] sm:max-w-[330px]">
          <For each={[0, 1, 2, 3, 4, 5]}>
            {(rowIdx) => {
              const rowWord = () => {
                if (rowIdx < guesses().length) return guesses()[rowIdx];
                if (rowIdx === guesses().length) return current();
                return '';
              };
              const isSubmitted = () => rowIdx < guesses().length;
              const evals = () => (isSubmitted() ? evaluateGuess(rowWord(), target()) : []);

              return (
                <div class="grid grid-cols-5 gap-1.5">
                  <For each={[0, 1, 2, 3, 4]}>
                    {(colIdx) => {
                      const ch = () => rowWord()[colIdx] || '';
                      const state = () => (isSubmitted() ? evals()[colIdx] : 'empty');
                      const cls = () => {
                        if (state() === 'correct') return 'bg-emerald-500 border-emerald-600 text-white';
                        if (state() === 'present') return 'bg-amber-500 border-amber-600 text-white';
                        if (state() === 'absent') return 'bg-slate-500 dark:bg-slate-700 border-slate-600 text-white';
                        if (ch()) return 'bg-white dark:bg-slate-800 border-slate-400 dark:border-slate-500 text-slate-900 dark:text-white';
                        return 'bg-white/80 dark:bg-slate-900/80 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white';
                      };
                      return (
                        <div class={`aspect-square rounded-xl border-2 flex items-center justify-center text-2xl font-black transition-all ${cls()}`}>
                          {ch()}
                        </div>
                      );
                    }}
                  </For>
                </div>
              );
            }}
          </For>
        </div>

        {/* オンスクリーンキーボード */}
        <div class="flex flex-col gap-1.5 w-full max-w-[440px] mt-1">
          <For each={KEY_ROWS}>
            {(row) => (
              <div class="flex items-center justify-center gap-1">
                <For each={row}>
                  {(k) => {
                    const isWide = k === 'ENTER' || k === 'BACK';
                    const st = () => letterStatesMap()[k] || 'empty';
                    const keyCls = () => {
                      if (st() === 'correct') return 'bg-emerald-500 text-white border-emerald-600';
                      if (st() === 'present') return 'bg-amber-500 text-white border-amber-600';
                      if (st() === 'absent') return 'bg-slate-400 dark:bg-slate-800 text-white/90 dark:text-slate-500 border-slate-500/40 dark:border-slate-700';
                      return 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700';
                    };
                    return (
                      <button
                        type="button"
                        onClick={() => handleKey(k)}
                        class={`${
                          isWide ? 'px-2.5 sm:px-3.5 text-[10px] sm:text-xs' : 'w-8 sm:w-9 text-xs sm:text-sm'
                        } h-10 sm:h-11 rounded-lg border font-bold transition-all active:scale-95 cursor-pointer ${keyCls()}`}
                      >
                        {k === 'BACK' ? '⌫' : k}
                      </button>
                    );
                  }}
                </For>
              </div>
            )}
          </For>
        </div>
      </div>
    </GameShell>
  );
};
