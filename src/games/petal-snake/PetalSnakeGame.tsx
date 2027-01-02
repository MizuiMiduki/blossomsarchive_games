import { Component, createSignal, onSettled, onCleanup } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

const GRID = 20;
const CANVAS_SIZE = 480;
const CELL = CANVAS_SIZE / GRID;

type Point = { x: number; y: number };
type Dir = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export const PetalSnakeGame: Component = () => {
  const [score, setScore] = createSignal(0);
  const [isGameOver, setIsGameOver] = createSignal(false);

  let canvasRef: HTMLCanvasElement | undefined;
  let rafId = 0;
  let snake: Point[] = [
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ];
  let dir: Dir = 'RIGHT';
  let nextDir: Dir = 'RIGHT';
  let food: Point = { x: 15, y: 10 };
  let bonusFood: (Point & { ttl: number }) | null = null;
  let particles: Particle[] = [];
  let lastStep = 0;
  let pointerStart: { x: number; y: number } | null = null;

  const instructions = [
    'ネオンの光をまとったスネークを操り、赤いエサを食べてどんどん長く成長させましょう。',
    'PCは「矢印キー」または「WASD」、スマホは「画面スワイプ」や下の「十字ボタン」で操作できます。',
    'ときどき出現する金色エサ（制限時間あり）を食べると高得点ボーナス！壁や自分の体にぶつかるとゲームオーバーです。',
  ];

  const randomFreeCell = (exclude: Point[]): Point => {
    for (let i = 0; i < 200; i++) {
      const p = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
      if (!exclude.some((e) => e.x === p.x && e.y === p.y)) return p;
    }
    return { x: 0, y: 0 };
  };

  const spawnBurst = (gx: number, gy: number, color: string) => {
    const cx = gx * CELL + CELL / 2;
    const cy = gy * CELL + CELL / 2;
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
      const spd = 1.4 + Math.random() * 2.6;
      particles.push({ x: cx, y: cy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 1, color });
    }
  };

  const setDirection = (d: Dir) => {
    if (d === 'UP' && dir !== 'DOWN') nextDir = 'UP';
    else if (d === 'DOWN' && dir !== 'UP') nextDir = 'DOWN';
    else if (d === 'LEFT' && dir !== 'RIGHT') nextDir = 'LEFT';
    else if (d === 'RIGHT' && dir !== 'LEFT') nextDir = 'RIGHT';
  };

  const restart = () => {
    sound.playPop(460);
    snake = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    dir = 'RIGHT';
    nextDir = 'RIGHT';
    food = randomFreeCell(snake);
    bonusFood = null;
    particles = [];
    setScore(0);
    setIsGameOver(false);
    lastStep = performance.now();
  };

  onSettled(() => {
    restart();
    const ctx = canvasRef?.getContext('2d');

    const loop = (now: number) => {
      const interval = Math.max(70, 145 - Math.floor(score() / 150) * 6);
      if (!isGameOver() && now - lastStep >= interval) {
        lastStep = now;
        dir = nextDir;
        const head = { ...snake[0] };
        if (dir === 'UP') head.y -= 1;
        else if (dir === 'DOWN') head.y += 1;
        else if (dir === 'LEFT') head.x -= 1;
        else if (dir === 'RIGHT') head.x += 1;

        const hitWall = head.x < 0 || head.x >= GRID || head.y < 0 || head.y >= GRID;
        const hitSelf = snake.some((s) => s.x === head.x && s.y === head.y);

        if (hitWall || hitSelf) {
          sound.playGameOver();
          setIsGameOver(true);
        } else {
          snake.unshift(head);

          if (head.x === food.x && head.y === food.y) {
            setScore((s) => s + 30);
            sound.playPop(620);
            spawnBurst(food.x, food.y, '#fb7185');
            food = randomFreeCell(snake);
            if (!bonusFood && Math.random() < 0.25) {
              bonusFood = { ...randomFreeCell([...snake, food]), ttl: 45 };
            }
          } else if (bonusFood && head.x === bonusFood.x && head.y === bonusFood.y) {
            setScore((s) => s + 120);
            sound.playMatch(5);
            spawnBurst(bonusFood.x, bonusFood.y, '#fbbf24');
            bonusFood = null;
          } else {
            snake.pop();
          }

          if (bonusFood) {
            bonusFood.ttl -= 1;
            if (bonusFood.ttl <= 0) bonusFood = null;
          }
        }
      }

      if (ctx) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

        // グリッド線
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
        ctx.lineWidth = 1;
        for (let i = 1; i < GRID; i++) {
          ctx.beginPath();
          ctx.moveTo(i * CELL, 0);
          ctx.lineTo(i * CELL, CANVAS_SIZE);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i * CELL);
          ctx.lineTo(CANVAS_SIZE, i * CELL);
          ctx.stroke();
        }

        // 通常エサ
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.36, 0, Math.PI * 2);
        ctx.fill();

        // ボーナスエサ
        if (bonusFood) {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(bonusFood.x * CELL + CELL / 2, bonusFood.y * CELL + CELL / 2, CELL * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }

        // スネーク本体
        snake.forEach((seg, idx) => {
          const isHead = idx === 0;
          ctx.fillStyle = isHead ? '#34d399' : idx % 2 === 0 ? '#10b981' : '#059669';
          ctx.beginPath();
          ctx.roundRect(seg.x * CELL + 2, seg.y * CELL + 2, CELL - 4, CELL - 4, isHead ? 7 : 5);
          ctx.fill();
        });

        // パーティクル
        particles = particles.filter((p) => p.life > 0.04);
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          p.life -= 0.04;
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w') { e.preventDefault(); setDirection('UP'); }
      else if (e.key === 'ArrowDown' || e.key === 's') { e.preventDefault(); setDirection('DOWN'); }
      else if (e.key === 'ArrowLeft' || e.key === 'a') { e.preventDefault(); setDirection('LEFT'); }
      else if (e.key === 'ArrowRight' || e.key === 'd') { e.preventDefault(); setDirection('RIGHT'); }
    };
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  return (
    <GameShell
      id="petal-snake"
      title="Neon Snake"
      score={score()}
      isGameOver={isGameOver()}
      onRestart={restart}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-center gap-2 text-xs">
          <button onClick={() => setDirection('LEFT')} class="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold active:scale-95">◀</button>
          <button onClick={() => setDirection('UP')} class="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold active:scale-95">▲</button>
          <button onClick={() => setDirection('DOWN')} class="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold active:scale-95">▼</button>
          <button onClick={() => setDirection('RIGHT')} class="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold active:scale-95">▶</button>
        </div>
      }
    >
      <div class="w-full max-w-[460px] sm:max-w-[540px] max-h-[calc(100dvh-165px)] aspect-square rounded-3xl overflow-hidden shadow-2xl border-4 border-slate-800 bg-slate-950 select-none touch-none">
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          onPointerDown={(e) => {
            pointerStart = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            if (!pointerStart) return;
            const dx = e.clientX - pointerStart.x;
            const dy = e.clientY - pointerStart.y;
            pointerStart = null;
            if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
            if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? 'RIGHT' : 'LEFT');
            else setDirection(dy > 0 ? 'DOWN' : 'UP');
          }}
          class="w-full h-full block"
        />
      </div>
    </GameShell>
  );
};
