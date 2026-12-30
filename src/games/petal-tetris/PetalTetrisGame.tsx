import { Component, createSignal, onSettled, onCleanup, For } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

const COLS = 10;
const ROWS = 20;

const SHAPES: { shape: number[][]; color: string }[] = [
  { shape: [[1, 1, 1, 1]], color: 'bg-sky-400 border-sky-300' }, // I
  { shape: [[1, 1], [1, 1]], color: 'bg-amber-400 border-amber-300' }, // O
  { shape: [[0, 1, 0], [1, 1, 1]], color: 'bg-purple-500 border-purple-400' }, // T
  { shape: [[0, 1, 1], [1, 1, 0]], color: 'bg-emerald-500 border-emerald-400' }, // S
  { shape: [[1, 1, 0], [0, 1, 1]], color: 'bg-rose-500 border-rose-400' }, // Z
  { shape: [[1, 0, 0], [1, 1, 1]], color: 'bg-indigo-500 border-indigo-400' }, // J
  { shape: [[0, 0, 1], [1, 1, 1]], color: 'bg-orange-500 border-orange-400' }, // L
];

interface Piece {
  shape: number[][];
  color: string;
  x: number;
  y: number;
}

function rotateMatrix(mat: number[][]): number[][] {
  const rows = mat.length;
  const cols = mat[0].length;
  const res = Array.from({ length: cols }, () => Array(rows).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      res[c][rows - 1 - r] = mat[r][c];
    }
  }
  return res;
}

export const PetalTetrisGame: Component = () => {
  const [board, setBoard] = createSignal<(string | null)[][]>(
    Array.from({ length: ROWS }, () => Array(COLS).fill(null))
  );
  const [active, setActive] = createSignal<Piece | null>(null);
  const [nextIdx, setNextIdx] = createSignal(Math.floor(Math.random() * SHAPES.length));
  const [score, setScore] = createSignal(0);
  const [lines, setLines] = createSignal(0);
  const [isGameOver, setIsGameOver] = createSignal(false);

  let timerId: number | null = null;

  const instructions = [
    '落ちてくる7種類のブロックを回転・移動させて横一列に揃えて消す落ち物パズルです。',
    'PCは「← / →」で移動、「↑」で回転、「↓」でソフトドロップ、「スペース」で一気に落とす（ハードドロップ）ができます。',
    'スマホは画面下のコントロールボタンで快適に操作できます。',
  ];

  const collides = (grid: (string | null)[][], shape: number[][], px: number, py: number): boolean => {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = px + c;
        const ny = py + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && grid[ny][nx] !== null) return true;
      }
    }
    return false;
  };

  const spawnPiece = (grid: (string | null)[][]) => {
    const idx = nextIdx();
    const def = SHAPES[idx];
    setNextIdx(Math.floor(Math.random() * SHAPES.length));
    const px = Math.floor((COLS - def.shape[0].length) / 2);
    const piece: Piece = { shape: def.shape, color: def.color, x: px, y: 0 };
    if (collides(grid, piece.shape, piece.x, piece.y)) {
      sound.playGameOver();
      setIsGameOver(true);
      setActive(null);
    } else {
      setActive(piece);
    }
  };

  const lockPiece = () => {
    const cur = active();
    if (!cur) return;
    const grid = board().map((r) => [...r]);
    for (let r = 0; r < cur.shape.length; r++) {
      for (let c = 0; c < cur.shape[r].length; c++) {
        if (cur.shape[r][c] && cur.y + r >= 0) {
          grid[cur.y + r][cur.x + c] = cur.color;
        }
      }
    }

    let cleared = 0;
    const kept = grid.filter((row) => {
      if (row.every((cell) => cell !== null)) {
        cleared++;
        return false;
      }
      return true;
    });
    while (kept.length < ROWS) kept.unshift(Array(COLS).fill(null));

    if (cleared > 0) {
      const pts = [0, 100, 300, 500, 800][cleared] || cleared * 200;
      setScore((s) => s + pts);
      setLines((l) => l + cleared);
      sound.playMatch(cleared + 1);
    } else {
      sound.playPop(380);
    }

    setBoard(kept);
    spawnPiece(kept);
  };

  const move = (dx: number, dy: number): boolean => {
    const cur = active();
    if (!cur || isGameOver()) return false;
    if (!collides(board(), cur.shape, cur.x + dx, cur.y + dy)) {
      setActive({ ...cur, x: cur.x + dx, y: cur.y + dy });
      return true;
    }
    if (dy > 0) lockPiece();
    return false;
  };

  const rotate = () => {
    const cur = active();
    if (!cur || isGameOver()) return;
    const nextShape = rotateMatrix(cur.shape);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(board(), nextShape, cur.x + kick, cur.y)) {
        sound.playPop(520);
        setActive({ ...cur, shape: nextShape, x: cur.x + kick });
        return;
      }
    }
  };

  const hardDrop = () => {
    const cur = active();
    if (!cur || isGameOver()) return;
    let ny = cur.y;
    while (!collides(board(), cur.shape, cur.x, ny + 1)) {
      ny++;
    }
    setScore((s) => s + (ny - cur.y) * 2);
    setActive({ ...cur, y: ny });
    lockPiece();
  };

  const restart = () => {
    sound.playPop(460);
    const empty = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    setBoard(empty);
    setScore(0);
    setLines(0);
    setIsGameOver(false);
    spawnPiece(empty);
  };

  onSettled(() => {
    restart();
    timerId = window.setInterval(() => {
      if (!isGameOver()) move(0, 1);
    }, 520);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isGameOver()) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1, 0); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); move(1, 0); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); move(0, 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); rotate(); }
      else if (e.key === ' ') { e.preventDefault(); hardDrop(); }
    };
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      if (timerId) clearInterval(timerId);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  const displayCell = (r: number, c: number): string | null => {
    const cur = active();
    if (cur) {
      const lr = r - cur.y;
      const lc = c - cur.x;
      if (lr >= 0 && lr < cur.shape.length && lc >= 0 && lc < cur.shape[0].length && cur.shape[lr][lc]) {
        return cur.color;
      }
    }
    return board()[r][c];
  };

  return (
    <GameShell
      id="petal-tetris"
      title="Falling Blocks"
      score={score()}
      isGameOver={isGameOver()}
      onRestart={restart}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-center gap-2 w-full max-w-md text-xs">
          <button onClick={() => move(-1, 0)} class="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold active:scale-95">◀</button>
          <button onClick={() => move(0, 1)} class="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold active:scale-95">▼</button>
          <button onClick={rotate} class="px-3.5 py-2 rounded-xl bg-indigo-600 text-white font-bold active:scale-95">↻ 回転</button>
          <button onClick={hardDrop} class="px-3.5 py-2 rounded-xl bg-rose-500 text-white font-bold active:scale-95">⤓ 落下</button>
          <button onClick={() => move(1, 0)} class="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold active:scale-95">▶</button>
        </div>
      }
    >
      <div class="flex items-start justify-center gap-3 p-1 max-h-[calc(100dvh-165px)] select-none">
        <div class="h-[min(calc(100dvh-180px),580px)] aspect-[1/2] bg-slate-950 p-1.5 rounded-2xl border-4 border-slate-800 shadow-2xl grid grid-cols-10 grid-rows-20 gap-[1px]">
          <For each={Array.from({ length: ROWS * COLS }, (_, i) => i)}>
            {(idx) => {
              const r = Math.floor(idx / COLS);
              const c = idx % COLS;
              const color = () => displayCell(r, c);
              return (
                <div class={`w-full h-full rounded-[3px] border ${color() || 'bg-slate-900/70 border-slate-800/40'}`} />
              );
            }}
          </For>
        </div>

        <div class="flex flex-col gap-2 w-24 shrink-0">
          <div class="p-2.5 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-center shadow-2xs">
            <div class="text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">NEXT</div>
            <div class="inline-grid gap-0.5 p-1.5 bg-slate-950 rounded-xl">
              <For each={SHAPES[nextIdx()].shape}>
                {(row) => (
                  <div class="flex gap-0.5 justify-center">
                    <For each={row}>
                      {(cell) => (
                        <div class={`w-3.5 h-3.5 rounded-[2px] ${cell ? SHAPES[nextIdx()].color : 'bg-transparent'}`} />
                      )}
                    </For>
                  </div>
                )}
              </For>
            </div>
          </div>
          <div class="p-2.5 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-center shadow-2xs tabular-nums">
            <div class="text-[10px] font-bold text-slate-500 dark:text-slate-400">LINES</div>
            <div class="text-lg font-black text-slate-900 dark:text-white">{lines()}</div>
          </div>
        </div>
      </div>
    </GameShell>
  );
};
