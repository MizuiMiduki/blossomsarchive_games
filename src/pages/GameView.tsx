import { Component, Show, Loading } from 'solid-js';
import { useParams } from '@solidjs/router';
import { Link } from '../components/Link.tsx';
import { GAMES } from '../games/registry.ts';
import { GamepadIcon } from '../components/Icons.tsx';

export const GameView: Component = () => {
  const params = useParams();
  const game = () => GAMES.find((g) => g.id === params.id);

  return (
    <Show
      when={game()}
      fallback={
        <div class="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-slate-50 dark:bg-slate-950 bg-ambient-portal">
          <div class="max-w-sm w-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-3xl p-8 border border-slate-200/80 dark:border-slate-800 shadow-xl animate-in fade-in zoom-in-95">
            <div class="w-16 h-16 mx-auto mb-4 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shadow-inner">
              <GamepadIcon size={32} />
            </div>
            <h2 class="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-2">
              ゲームが見つかりませんでした
            </h2>
            <p class="text-xs text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
              指定されたゲームは存在しないか、現在準備中です。
            </p>
            <Link
              href="/"
              class="inline-flex items-center justify-center w-full px-5 py-3 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-bold text-xs shadow-sm hover:bg-slate-800 dark:hover:bg-white transition-all active:scale-[0.98]"
            >
              ゲーム一覧へ戻る
            </Link>
          </div>
        </div>
      }
    >
      {(item) => {
        const target = item();
        const Comp = target.component;
        return (
          <Loading
            fallback={
              <div class="min-h-screen flex flex-col items-center justify-center p-4 text-center bg-slate-50 dark:bg-slate-950 bg-ambient-portal text-slate-600 dark:text-slate-300">
                <div class="w-10 h-10 border-3 border-slate-200 dark:border-slate-800 border-t-slate-900 dark:border-t-slate-100 rounded-full animate-spin mb-3"></div>
                <p class="text-xs font-semibold tracking-wide">読み込み中...</p>
              </div>
            }
          >
            <Comp />
          </Loading>
        );
      }}
    </Show>
  );
};
