import { Component, createSignal, onSettled, onCleanup } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

const CANVAS_W = 480;
const CANVAS_H = 560;
const PADDLE_W = 92;
const PADDLE_H = 14;
const BALL_R = 7;

const ROW_COLORS = ['#fb7185', '#f59e0b', '#10b981', '#38bdf8', '#818cf8', '#a855f7'];

export const BrickBreakerGame: Component = () => {
  const [score, setScore] = createSignal(0);
  const [lives, setLives] = createSignal(3);
  const [stage, setStage] = createSignal(1);
  const [isGameOver, setIsGameOver] = createSignal(false);
  const [isVictory, setIsVictory] = createSignal(false);

  let canvasRef: HTMLCanvasElement | undefined;
  let rafId = 0;

  let paddleX = (CANVAS_W - PADDLE_W) / 2;
  let ballX = CANVAS_W / 2;
  let ballY = CANVAS_H - 60;
  let vx = 3.2;
  let vy = -3.8;
  let launched = false;
  let bricks: Brick[] = [];
  let particles: Particle[] = [];
  let floaters: FloatingText[] = [];
  let trail: { x: number; y: number }[] = [];
  let combo = 0;
  let keys = { left: false, right: false };

  const instructions = [
    'パドルでボールを跳ね返し、すべてのブロックを破壊する爽快ブロック崩しです。',
    'PCはマウス移動または左右矢印キー（スペースで発射）、スマホは画面を左右にドラッグ＆タップで操作できます。',
    '連続でブロックを壊すとコンボボーナス！ステージが進むごとにスピードと耐久ブロックが増えます。',
  ];

  const createBricks = (stg: number): Brick[] => {
    const rows = Math.min(7, 4 + stg);
    const cols = 8;
    const pad = 8;
    const marginX = 20;
    const bw = (CANVAS_W - marginX * 2 - pad * (cols - 1)) / cols;
    const bh = 20;
    const list: Brick[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hp = stg >= 2 && r === 0 ? 2 : 1;
        list.push({
          x: marginX + c * (bw + pad),
          y: 52 + r * (bh + pad),
          w: bw,
          h: bh,
          hp,
          color: ROW_COLORS[r % ROW_COLORS.length],
        });
      }
    }
    return list;
  };

  const resetBall = (stg: number) => {
    launched = false;
    combo = 0;
    trail = [];
    paddleX = (CANVAS_W - PADDLE_W) / 2;
    ballX = CANVAS_W / 2;
    ballY = CANVAS_H - 50;
    const speedBoost = 1 + (stg - 1) * 0.1;
    vx = (Math.random() < 0.5 ? -1 : 1) * 3.1 * speedBoost;
    vy = -3.9 * speedBoost;
  };

  const spawnBurst = (x: number, y: number, color: string) => {
    for (let i = 0; i < 12; i++) {
      const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.4;
      const spd = 1.5 + Math.random() * 3.2;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1,
        color,
        size: 2.5 + Math.random() * 2.5,
      });
    }
  };

  const initStage = (stg: number, resetScore: boolean) => {
    if (resetScore) {
      setScore(0);
      setLives(3);
    }
    setStage(stg);
    setIsGameOver(false);
    setIsVictory(false);
    bricks = createBricks(stg);
    resetBall(stg);
  };

  const restart = () => {
    sound.playPop(460);
    initStage(1, true);
  };

  const nextStage = () => {
    sound.playMatch(5);
    initStage(stage() + 1, false);
  };

  onSettled(() => {
    initStage(1, true);
    const ctx = canvasRef?.getContext('2d');

    const update = () => {
      if (!isGameOver() && !isVictory()) {
        if (keys.left) paddleX = Math.max(8, paddleX - 6.5);
        if (keys.right) paddleX = Math.min(CANVAS_W - PADDLE_W - 8, paddleX + 6.5);

        if (!launched) {
          ballX = paddleX + PADDLE_W / 2;
          ballY = CANVAS_H - 48;
        } else {
          ballX += vx;
          ballY += vy;

          if (ballX - BALL_R < 0) {
            ballX = BALL_R;
            vx = Math.abs(vx);
            sound.playPop(420);
          } else if (ballX + BALL_R > CANVAS_W) {
            ballX = CANVAS_W - BALL_R;
            vx = -Math.abs(vx);
            sound.playPop(420);
          }
          if (ballY - BALL_R < 0) {
            ballY = BALL_R;
            vy = Math.abs(vy);
            sound.playPop(460);
          }

          // パドル反射
          const py = CANVAS_H - 36;
          if (
            vy > 0 &&
            ballY + BALL_R >= py &&
            ballY - BALL_R <= py + PADDLE_H &&
            ballX >= paddleX - 4 &&
            ballX <= paddleX + PADDLE_W + 4
          ) {
            const hitRatio = (ballX - (paddleX + PADDLE_W / 2)) / (PADDLE_W / 2);
            const speed = Math.hypot(vx, vy);
            const angle = hitRatio * (Math.PI / 3);
            vx = speed * Math.sin(angle);
            vy = -Math.abs(speed * Math.cos(angle));
            ballY = py - BALL_R;
            combo = 0;
            sound.playPop(540);
          }

          trail.push({ x: ballX, y: ballY });
          if (trail.length > 8) trail.shift();

          // ブロック衝突
          for (const b of bricks) {
            if (b.hp <= 0) continue;
            if (
              ballX + BALL_R > b.x &&
              ballX - BALL_R < b.x + b.w &&
              ballY + BALL_R > b.y &&
              ballY - BALL_R < b.y + b.h
            ) {
              b.hp -= 1;
              combo += 1;
              const basePts = b.hp === 0 ? 100 : 40;
              const pts = basePts + Math.min(200, (combo - 1) * 20);
              setScore((s) => s + pts);
              sound.playPop(Math.min(920, (b.hp === 0 ? 600 : 480) + combo * 25));
              spawnBurst(b.x + b.w / 2, b.y + b.h / 2, b.color);
              floaters.push({
                x: b.x + b.w / 2,
                y: b.y + b.h / 2,
                text: combo > 1 ? `+${pts} (${combo}x!)` : `+${pts}`,
                life: 1,
                color: combo > 2 ? '#fbbf24' : '#ffffff',
              });
              const overlapX = Math.min(ballX + BALL_R - b.x, b.x + b.w - (ballX - BALL_R));
              const overlapY = Math.min(ballY + BALL_R - b.y, b.y + b.h - (ballY - BALL_R));
              if (overlapX < overlapY) vx = -vx;
              else vy = -vy;
              break;
            }
          }

          if (bricks.every((b) => b.hp <= 0)) {
            sound.playVictory();
            setIsVictory(true);
          }

          // ミス判定
          if (ballY - BALL_R > CANVAS_H) {
            const rem = lives() - 1;
            setLives(rem);
            if (rem <= 0) {
              sound.playGameOver();
              setIsGameOver(true);
            } else {
              sound.playPop(280);
              resetBall(stage());
            }
          }
        }
      }

      if (ctx) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        // ブロック描画
        for (const b of bricks) {
          if (b.hp <= 0) continue;
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.roundRect(b.x, b.y, b.w, b.h, 6);
          ctx.fill();
          if (b.hp > 1) {
            ctx.strokeStyle = 'rgba(255,255,255,0.75)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }

        // パドル
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.roundRect(paddleX, CANVAS_H - 36, PADDLE_W, PADDLE_H, 7);
        ctx.fill();

        // ボール軌跡トレイル
        for (let i = 0; i < trail.length; i++) {
          const t = trail[i];
          const alpha = ((i + 1) / trail.length) * 0.35;
          const r = BALL_R * ((i + 1) / trail.length) * 0.9;
          ctx.fillStyle = `rgba(251, 113, 133, ${alpha})`;
          ctx.beginPath();
          ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
          ctx.fill();
        }

        // ボール
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(ballX, ballY, BALL_R, 0, Math.PI * 2);
        ctx.fill();

        // パーティクル更新・描画
        particles = particles.filter((p) => p.life > 0.03);
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.08;
          p.life -= 0.035;
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // フローティングスコア
        floaters = floaters.filter((f) => f.life > 0.03);
        for (const f of floaters) {
          f.y -= 0.8;
          f.life -= 0.025;
          ctx.globalAlpha = Math.max(0, f.life);
          ctx.fillStyle = f.color;
          ctx.font = 'bold 12px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(f.text, f.x, f.y);
        }
        ctx.globalAlpha = 1;

        if (!launched && !isGameOver() && !isVictory()) {
          ctx.fillStyle = 'rgba(248, 250, 252, 0.75)';
          ctx.font = 'bold 14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('タップ / クリックで発射', CANVAS_W / 2, CANVAS_H / 2 + 40);
        }
      }

      rafId = requestAnimationFrame(update);
    };

    rafId = requestAnimationFrame(update);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd') keys.right = true;
      if (e.key === ' ') launched = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd') keys.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    onCleanup(() => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    });
  });

  const handlePointerMove = (e: PointerEvent) => {
    if (!canvasRef) return;
    const rect = canvasRef.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    paddleX = Math.max(8, Math.min(CANVAS_W - PADDLE_W - 8, x - PADDLE_W / 2));
  };

  return (
    <GameShell
      id="brick-breaker"
      title="Brick Breaker"
      score={score()}
      isGameOver={isGameOver()}
      isVictory={isVictory()}
      onRestart={restart}
      onNextStage={nextStage}
      nextStageLabel={`ステージ ${stage() + 1} へ進む →`}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-between w-full max-w-md px-4 py-1.5 bg-white/90 dark:bg-slate-900/90 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs font-bold shadow-2xs">
          <span>ステージ: {stage()}</span>
          <span class="text-rose-500">ライフ: {'❤️'.repeat(Math.max(0, lives()))}</span>
        </div>
      }
    >
      <div class="w-full max-w-[460px] sm:max-w-[520px] max-h-[calc(100dvh-165px)] aspect-[6/7] rounded-3xl overflow-hidden shadow-2xl border-4 border-slate-800 bg-slate-950 select-none touch-none">
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          onPointerMove={handlePointerMove}
          onPointerDown={(e) => {
            handlePointerMove(e);
            if (!launched) launched = true;
          }}
          class="w-full h-full block cursor-pointer"
        />
      </div>
    </GameShell>
  );
};
