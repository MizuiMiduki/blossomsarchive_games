import { Component, createSignal, For, Show } from 'solid-js';
import { GameShell } from '../../components/GameShell.tsx';
import { sound } from '../../utils/sound.ts';
import { createSeededRandom, getTodayDateKey, hashStringToSeed } from '../../utils/seededRandom.ts';
import { UndoIcon } from '../../components/Icons.tsx';

type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
interface Card {
  suit: Suit;
  rank: number; // 1..13
}

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
const SUIT_SYM: Record<Suit, { icon: string; red: boolean }> = {
  spades: { icon: '♠', red: false },
  hearts: { icon: '♥', red: true },
  diamonds: { icon: '♦', red: true },
  clubs: { icon: '♣', red: false },
};
const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

interface State {
  free: (Card | null)[];
  found: Card[][];
  cols: Card[][];
}

type Selection =
  | { zone: 'free'; idx: number }
  | { zone: 'col'; idx: number }
  | null;

export const PetalFreeCellGame: Component = () => {
  const [isDaily, setIsDaily] = createSignal(false);
  const [state, setState] = createSignal<State>({ free: [null, null, null, null], found: [[], [], [], []], cols: [] });
  const [history, setHistory] = createSignal<State[]>([]);
  const [selected, setSelected] = createSignal<Selection>(null);
  const [moves, setMoves] = createSignal(0);
  const [isVictory, setIsVictory] = createSignal(false);

  const instructions = [
    '52枚すべてのカードが最初から見えている頭脳派ソリティア「フリーセル」です。',
    '左上の4つの「フリーセル」に一時的に1枚ずつカードを避難できます。',
    '場札は「赤と黒を交互に・降順（K→Q→…→A）」で重ねられ、右上の組札へスート別にA→Kの昇順で集めるとクリア！',
    '「今日の1問」では全ユーザー共通の初期配置に挑戦できます。',
  ];

  const deal = (daily: boolean = isDaily()) => {
    const rng = daily
      ? createSeededRandom(hashStringToSeed(`freecell-${getTodayDateKey()}`))
      : Math.random;
    const deck: Card[] = [];
    for (const suit of SUITS) {
      for (let rank = 1; rank <= 13; rank++) deck.push({ suit, rank });
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const cols: Card[][] = Array.from({ length: 8 }, () => []);
    deck.forEach((card, i) => cols[i % 8].push(card));

    setState({ free: [null, null, null, null], found: [[], [], [], []], cols });
    setHistory([]);
    setSelected(null);
    setMoves(0);
    setIsVictory(false);
  };

  deal(false);

  const cloneState = (s: State): State => ({
    free: s.free.map((c) => (c ? { ...c } : null)),
    found: s.found.map((f) => f.map((c) => ({ ...c }))),
    cols: s.cols.map((col) => col.map((c) => ({ ...c }))),
  });

  const canPlaceFoundation = (card: Card, fIdx: number, s: State): boolean => {
    if (card.suit !== SUITS[fIdx]) return false;
    const f = s.found[fIdx];
    return f.length === 0 ? card.rank === 1 : f[f.length - 1].rank === card.rank - 1;
  };

  const canPlaceCascade = (card: Card, target: Card[]): boolean => {
    if (target.length === 0) return true;
    const top = target[target.length - 1];
    return SUIT_SYM[card.suit].red !== SUIT_SYM[top.suit].red && card.rank === top.rank - 1;
  };

  const commit = (next: State) => {
    setHistory((h) => [...h, cloneState(state())]);
    setState(next);
    setMoves((m) => m + 1);
    setSelected(null);
    const total = next.found.reduce((acc, f) => acc + f.length, 0);
    if (total === 52) {
      sound.playVictory();
      setIsVictory(true);
    }
  };

  const getSelectedCard = (): Card | null => {
    const sel = selected();
    if (!sel) return null;
    if (sel.zone === 'free') return state().free[sel.idx];
    const col = state().cols[sel.idx];
    return col.length > 0 ? col[col.length - 1] : null;
  };

  const removeSelectedCard = (s: State, sel: NonNullable<Selection>): Card | null => {
    if (sel.zone === 'free') {
      const c = s.free[sel.idx];
      s.free[sel.idx] = null;
      return c;
    }
    return s.cols[sel.idx].pop() || null;
  };

  const tryAutoToFoundation = (zone: 'free' | 'col', idx: number): boolean => {
    const s = cloneState(state());
    const card = zone === 'free' ? s.free[idx] : s.cols[idx][s.cols[idx].length - 1];
    if (!card) return false;
    const fIdx = SUITS.indexOf(card.suit);
    if (canPlaceFoundation(card, fIdx, s)) {
      removeSelectedCard(s, { zone, idx });
      s.found[fIdx].push(card);
      sound.playPop(620);
      commit(s);
      return true;
    }
    return false;
  };

  const onFreeClick = (idx: number) => {
    const sel = selected();
    const s = state();
    if (!sel) {
      if (s.free[idx]) {
        sound.playPop(480);
        setSelected({ zone: 'free', idx });
      }
      return;
    }
    if (sel.zone === 'free' && sel.idx === idx) {
      if (!tryAutoToFoundation('free', idx)) setSelected(null);
      return;
    }
    if (!s.free[idx]) {
      const next = cloneState(s);
      const card = removeSelectedCard(next, sel);
      if (card) {
        next.free[idx] = card;
        sound.playPop(520);
        commit(next);
      }
    } else {
      setSelected({ zone: 'free', idx });
    }
  };

  const onFoundationClick = (fIdx: number) => {
    const sel = selected();
    const card = getSelectedCard();
    if (!sel || !card) return;
    if (canPlaceFoundation(card, fIdx, state())) {
      const next = cloneState(state());
      const moved = removeSelectedCard(next, sel);
      if (moved) {
        next.found[fIdx].push(moved);
        sound.playPop(640);
        commit(next);
      }
    }
  };

  const onColClick = (colIdx: number) => {
    const sel = selected();
    const s = state();
    if (!sel) {
      if (s.cols[colIdx].length > 0) {
        sound.playPop(480);
        setSelected({ zone: 'col', idx: colIdx });
      }
      return;
    }
    if (sel.zone === 'col' && sel.idx === colIdx) {
      if (!tryAutoToFoundation('col', colIdx)) setSelected(null);
      return;
    }

    // Supermove: 連番の降順・赤黒交互の列を、空きフリーセル＋空き列の上限までまとめて移動
    if (sel.zone === 'col') {
      const srcCol = s.cols[sel.idx];
      const dstCol = s.cols[colIdx];
      const emptyFree = s.free.filter((c) => c === null).length;
      const emptyCols = s.cols.filter((c, i) => c.length === 0 && i !== colIdx).length;
      const maxMovable = (emptyFree + 1) * Math.pow(2, emptyCols);

      // srcCol の末尾から有効な連番シーケンスの長さを探索
      let seqLen = 1;
      for (let i = srcCol.length - 1; i > 0; i--) {
        const below = srcCol[i];
        const above = srcCol[i - 1];
        if (SUIT_SYM[below.suit].red !== SUIT_SYM[above.suit].red && below.rank === above.rank - 1) {
          seqLen++;
        } else {
          break;
        }
      }

      // dstCol の末尾に繋げられる最長接尾辞を探す
      let moveCount = 0;
      for (let k = Math.min(seqLen, maxMovable); k >= 1; k--) {
        const leadCard = srcCol[srcCol.length - k];
        if (canPlaceCascade(leadCard, dstCol)) {
          moveCount = k;
          break;
        }
      }

      if (moveCount > 0) {
        const next = cloneState(s);
        const moving = next.cols[sel.idx].splice(next.cols[sel.idx].length - moveCount, moveCount);
        next.cols[colIdx].push(...moving);
        sound.playPop(540);
        commit(next);
        return;
      }
    }

    const card = getSelectedCard();
    if (card && canPlaceCascade(card, s.cols[colIdx])) {
      const next = cloneState(s);
      const moved = removeSelectedCard(next, sel);
      if (moved) {
        next.cols[colIdx].push(moved);
        sound.playPop(520);
        commit(next);
      }
    } else if (s.cols[colIdx].length > 0) {
      setSelected({ zone: 'col', idx: colIdx });
    } else {
      setSelected(null);
    }
  };

  // 安全に組札へ送れるカードを自動回収
  const autoCollect = () => {
    const next = cloneState(state());
    let movedAny = false;
    let progress = true;
    while (progress) {
      progress = false;
      for (let i = 0; i < 4; i++) {
        const c = next.free[i];
        if (c) {
          const fIdx = SUITS.indexOf(c.suit);
          if (canPlaceFoundation(c, fIdx, next)) {
            next.free[i] = null;
            next.found[fIdx].push(c);
            movedAny = true;
            progress = true;
          }
        }
      }
      for (let cIdx = 0; cIdx < 8; cIdx++) {
        const col = next.cols[cIdx];
        const c = col[col.length - 1];
        if (c) {
          const fIdx = SUITS.indexOf(c.suit);
          if (canPlaceFoundation(c, fIdx, next)) {
            col.pop();
            next.found[fIdx].push(c);
            movedAny = true;
            progress = true;
          }
        }
      }
    }
    if (movedAny) {
      sound.playMatch(4);
      commit(next);
    }
  };

  const undo = () => {
    const h = history();
    if (h.length === 0) return;
    sound.playPop(420);
    setState(h[h.length - 1]);
    setHistory(h.slice(0, -1));
    setSelected(null);
  };

  const score = () => state().found.reduce((acc, f) => acc + f.length * 20, 0);

  return (
    <GameShell
      id="petal-freecell"
      title="FreeCell"
      score={score()}
      isVictory={isVictory()}
      onRestart={() => deal(isDaily())}
      instructions={instructions}
      extraControls={
        <div class="flex items-center justify-between gap-2 w-full max-w-2xl px-2 text-xs">
          <div class="flex items-center gap-1.5">
            <button
              onClick={() => {
                sound.playPop(520);
                const next = !isDaily();
                setIsDaily(next);
                deal(next);
              }}
              class={`px-2.5 py-1 rounded-xl border font-bold active:scale-95 ${
                isDaily()
                  ? 'bg-amber-500 text-white border-amber-600'
                  : 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700/70'
              }`}
            >
              今日の1問
            </button>
            <button
              onClick={undo}
              disabled={history().length === 0}
              class="px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1 disabled:opacity-40 active:scale-95"
            >
              <UndoIcon size={13} />
              <span>戻す</span>
            </button>
            <button
              onClick={autoCollect}
              class="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold active:scale-95"
            >
              自動回収
            </button>
          </div>
          <span class="font-mono text-slate-600 dark:text-slate-300">手数: <strong>{moves()}</strong></span>
        </div>
      }
    >
      <div class="w-full max-w-3xl h-full flex flex-col gap-2.5 p-2 sm:p-3 rounded-3xl bg-emerald-900 dark:bg-emerald-950 border-4 border-emerald-800/80 shadow-2xl overflow-y-auto select-none">
        {/* 上段: フリーセル4 + 組札4 */}
        <div class="grid grid-cols-8 gap-1.5 sm:gap-2 shrink-0">
          <For each={state().free}>
            {(card, idx) => {
              const isSel = () => selected()?.zone === 'free' && selected()?.idx === idx();
              return (
                <button
                  onClick={() => onFreeClick(idx())}
                  class={`aspect-[5/7] rounded-lg border-2 flex flex-col items-center justify-center p-1 transition-all ${
                    isSel() ? 'ring-2 ring-amber-400 scale-105' : ''
                  } ${
                    card
                      ? `bg-white border-slate-300 shadow-md ${SUIT_SYM[card.suit].red ? 'text-rose-600' : 'text-slate-900'}`
                      : 'bg-emerald-800/40 border-emerald-600/70 text-emerald-400/50'
                  }`}
                >
                  <Show when={card} fallback={<span class="text-[10px] font-bold">FREE</span>}>
                    {(c) => (
                      <>
                        <span class="text-xs sm:text-sm font-black leading-none">{RANKS[c().rank]}</span>
                        <span class="text-sm sm:text-base leading-none">{SUIT_SYM[c().suit].icon}</span>
                      </>
                    )}
                  </Show>
                </button>
              );
            }}
          </For>

          <For each={state().found}>
            {(f, idx) => {
              const top = () => (f.length > 0 ? f[f.length - 1] : null);
              const sym = SUIT_SYM[SUITS[idx()]];
              return (
                <button
                  onClick={() => onFoundationClick(idx())}
                  class={`aspect-[5/7] rounded-lg border-2 flex flex-col items-center justify-center p-1 transition-all ${
                    top()
                      ? `bg-white border-slate-300 shadow-md ${sym.red ? 'text-rose-600' : 'text-slate-900'}`
                      : 'bg-emerald-800/40 border-emerald-600/70'
                  }`}
                >
                  <Show
                    when={top()}
                    fallback={<span class={`text-lg font-bold ${sym.red ? 'text-rose-300/60' : 'text-emerald-300/60'}`}>{sym.icon}</span>}
                  >
                    {(c) => (
                      <>
                        <span class="text-xs sm:text-sm font-black leading-none">{RANKS[c().rank]}</span>
                        <span class="text-sm sm:text-base leading-none">{sym.icon}</span>
                      </>
                    )}
                  </Show>
                </button>
              );
            }}
          </For>
        </div>

        {/* 下段: 8列のカスケード */}
        <div class="grid grid-cols-8 gap-1 sm:gap-2 flex-1 min-h-0 items-start pt-1">
          <For each={state().cols}>
            {(col, colIdx) => {
              const isColSel = () => selected()?.zone === 'col' && selected()?.idx === colIdx();
              return (
                <div
                  onClick={() => onColClick(colIdx())}
                  class="flex flex-col items-center min-h-[120px] cursor-pointer"
                >
                  <Show
                    when={col.length > 0}
                    fallback={<div class="w-full aspect-[5/7] rounded-lg border-2 border-dashed border-emerald-700/60 bg-emerald-950/20" />}
                  >
                    <For each={col}>
                      {(card, cIdx) => {
                        const isLast = () => cIdx() === col.length - 1;
                        const sym = SUIT_SYM[card.suit];
                        return (
                          <div
                            style={{ 'margin-top': cIdx() === 0 ? '0px' : '-68%' }}
                            class={`w-full aspect-[5/7] rounded-lg bg-white border shadow-sm p-1 flex flex-col justify-between transition-transform ${
                              sym.red ? 'text-rose-600' : 'text-slate-900'
                            } ${isLast() && isColSel() ? 'ring-2 ring-amber-400 -translate-y-1 z-10 border-amber-400' : 'border-slate-300'}`}
                          >
                            <div class="text-[10px] sm:text-xs font-black leading-none flex items-center justify-between">
                              <span>{RANKS[card.rank]}</span>
                              <span>{sym.icon}</span>
                            </div>
                            <div class="text-center text-sm sm:text-lg leading-none self-center">{sym.icon}</div>
                          </div>
                        );
                      }}
                    </For>
                  </Show>
                </div>
              );
            }}
          </For>
        </div>
      </div>
    </GameShell>
  );
};
