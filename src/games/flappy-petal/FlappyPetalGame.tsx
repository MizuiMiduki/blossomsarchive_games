import { Component, createSignal, onSettled, onCleanup } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';

const W = 440;
const H = 560;
const BIRD_X = 110;
const BIRD_R = 14;
const GRAVITY = 0.36;
const JUMP_V = -6.8;
const PIPE_W = 58;
const PIPE_GAP = 142;

interface Pipe {
  x: number;
  gapY: number;
  passed: boolean;
}

export const FlappyPetalGame: Component = () => {
  const [score, setScore] = createSignal(0);
  const [isGameOver, setIsGameOver] = createSignal(false);

  let canvasRef: HTMLCanvasElement | undefined;
  let rafId = 0;

  let started = false;
  let birdY = H / 2;
  let birdV = 0;
  let pipes: Pipe[] = [];
  let petals: { x: number; y: number; r: number; s: number }[] = Array.from({ length: 18 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 2 + Math.random() * 3,
    s: 0.6 + Math.random() * 1.2,
  }));

  const instructions = [
    'タップまたはスペースキー1つで、桜の花びらを羽ばたかせて柱の隙間をくぐり抜けるワンタップアクションです。',
    'タイミングよく連打して高度を保ち、連続通過でスコアを伸ばしましょう！',
  ];

  const spawnPipe = (xPos: number): Pipe => ({
    x: xPos,
    gapY: 110 + Math.random() * (H - 220 - PIPE_GAP),
    passed: false,
  });

  const restart = () => {
    sound.playPop(460);
    started = false;
    birdY = H / 2;
    birdV = 0;
    pipes = [spawnPipe(W + 120), spawnPipe(W + 340)];
    setScore(0);
    setIsGameOver(false);
  };

  const flap = () => {
    if (isGameOver()) return;
    if (!started) started = true;
    birdV = JUMP_V;
    sound.playPop(560);
  };

  onSettled(() => {
    restart();
    const ctx = canvasRef?.getContext('2d');

    const loop = () => {
      if (!isGameOver()) {
        if (started) {
          birdV += GRAVITY;
          birdY += birdV;

          for (const p of pipes) {
            p.x -= 2.8;
            if (!p.passed && p.x + PIPE_W < BIRD_X) {
              p.passed = true;
              setScore((s) => s + 1);
              sound.playMatch(4);
            }
          }

          if (pipes.length > 0 && pipes[0].x + PIPE_W < -20) {
            pipes.shift();
            pipes.push(spawnPipe(pipes[pipes.length - 1].x + 220));
          }

          // 衝突判定
          if (birdY - BIRD_R < 0 || birdY + BIRD_R > H) {
            sound.playGameOver();
            setIsGameOver(true);
          } else {
            for (const p of pipes) {
              if (BIRD_X + BIRD_R - 2 > p.x && BIRD_X - BIRD_R + 2 < p.x + PIPE_W) {
                if (birdY - BIRD_R + 2 < p.gapY || birdY + BIRD_R - 2 > p.gapY + PIPE_GAP) {
                  sound.playGameOver();
                  setIsGameOver(true);
                  break;
                }
              }
            }
          }
        }
      }

      if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(1, '#1e293b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // 背景の花びら
        ctx.fillStyle = 'rgba(251, 113, 133, 0.25)';
        for (const pt of petals) {
          pt.x -= pt.s;
          pt.y += pt.s * 0.4;
          if (pt.x < -10) pt.x = W + 10;
          if (pt.y > H + 10) pt.y = -10;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // 柱
        for (const p of pipes) {
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.roundRect(p.x, 0, PIPE_W, p.gapY, [0, 0, 10, 10]);
          ctx.fill();
          ctx.beginPath();
          ctx.roundRect(p.x, p.gapY + PIPE_GAP, PIPE_W, H - (p.gapY + PIPE_GAP), [10, 10, 0, 0]);
          ctx.fill();
        }

        // キャラクター（桜バード）
        ctx.save();
        ctx.translate(BIRD_X, birdY);
        ctx.rotate(Math.max(-0.5, Math.min(0.8, birdV * 0.08)));
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(0, 0, BIRD_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(5, -4, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(6.5, -4, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(BIRD_R - 2, -2);
        ctx.lineTo(BIRD_R + 9, 2);
        ctx.lineTo(BIRD_R - 2, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        if (!started && !isGameOver()) {
          ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('タップ / スペースでスタート', W / 2, H / 2 + 60);
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        flap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    });
  });

  return (
    <GameShell
      id="flappy-petal"
      title="Flappy Petal"
      score={score()}
      isGameOver={isGameOver()}
      onRestart={restart}
      instructions={instructions}
    >
      <div class="w-full max-w-[440px] sm:max-w-[500px] max-h-[calc(100dvh-145px)] aspect-[11/14] rounded-3xl overflow-hidden shadow-2xl border-4 border-slate-800 bg-slate-950 select-none touch-none">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={(e) => {
            e.preventDefault();
            flap();
          }}
          class="w-full h-full block cursor-pointer"
        />
      </div>
    </GameShell>
  );
};
