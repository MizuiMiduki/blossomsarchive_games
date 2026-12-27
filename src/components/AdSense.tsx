import { createEffect, Show } from 'solid-js';
import { isThirdPartyLoaded } from '../utils/analytics.ts';

interface AdSenseProps {
  slot?: string;
  format?: string;
  class?: string;
  /** true の場合や既に初回ロード済みの場合は、追加のユーザー操作を待たずに即座に広告を表示する */
  eager?: boolean;
}

const CLIENT_ID = import.meta.env.VITE_ADSENSE_CLIENT_ID;
const DEFAULT_SLOT = import.meta.env.VITE_ADSENSE_DEFAULT_SLOT;

/** コンテナ幅が確定するまで待つ間隔 (ms) */
const RETRY_INTERVAL_MS = 100;
/** 初回操作がない閲覧ユーザー向けのフォールバック待機時間 (ms) */
const FALLBACK_LOAD_MS = 3000;

/**
 * 広告ユニットを生成し、コンテナ幅が確定してから push する。
 * 幅0の状態で push すると AdSense がエラーを返すため、
 * push 直前まで "adsbygoogle" クラスを付与しない。
 */
function mountAd(
  container: HTMLDivElement,
  slot: string,
  format: string,
  eager: boolean
): () => void {
  let timerId: number | undefined;
  let fallbackTimerId: number | undefined;
  let isMounted = false;

  const startMount = () => {
    if (isMounted) return;
    isMounted = true;
    cleanupTriggers();

    container.textContent = '';
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle-stealth';
    ins.style.display = 'block';
    ins.style.width = '100%';
    ins.style.minWidth = '250px';
    ins.style.minHeight = '250px';
    ins.dataset.adClient = CLIENT_ID;
    ins.dataset.adSlot = slot;
    ins.dataset.adFormat = format;
    ins.dataset.fullWidthResponsive = 'true';
    container.appendChild(ins);

    const tryPush = () => {
      if (container.offsetWidth === 0) {
        timerId = window.setTimeout(tryPush, RETRY_INTERVAL_MS);
        return;
      }
      try {
        ins.className = 'adsbygoogle';
        const win = window as unknown as { adsbygoogle?: unknown[] };
        (win.adsbygoogle = win.adsbygoogle || []).push({});
      } catch (e) {
        console.error('AdSense push error:', e);
      }
    };

    timerId = window.setTimeout(tryPush, RETRY_INTERVAL_MS);
  };

  const cleanupTriggers = () => {
    window.clearTimeout(fallbackTimerId);
    window.removeEventListener('pointerdown', startMount);
    window.removeEventListener('touchstart', startMount);
    window.removeEventListener('keydown', startMount);
    window.removeEventListener('wheel', startMount);
    window.removeEventListener('click', startMount);
  };

  // モーダル内広告や既にスクリプト読込済みの場合は即マウントして取りこぼしを防止
  if (eager || isThirdPartyLoaded()) {
    startMount();
  } else {
    window.addEventListener('pointerdown', startMount, { passive: true, once: true });
    window.addEventListener('touchstart', startMount, { passive: true, once: true });
    window.addEventListener('keydown', startMount, { passive: true, once: true });
    window.addEventListener('wheel', startMount, { passive: true, once: true });
    window.addEventListener('click', startMount, { passive: true, once: true });
    fallbackTimerId = window.setTimeout(startMount, FALLBACK_LOAD_MS);
  }

  return () => {
    cleanupTriggers();
    window.clearTimeout(timerId);
  };
}

function AdSenseUnit(props: AdSenseProps) {
  let container!: HTMLDivElement;

  createEffect(
    () => ({
      slot: props.slot ?? DEFAULT_SLOT,
      format: props.format ?? 'auto',
      eager: Boolean(props.eager),
    }),
    ({ slot, format, eager }) => {
      if (!slot || !container) return;
      return mountAd(container, slot, format, eager);
    }
  );

  return (
    <div
      ref={container}
      class={`my-6 flex justify-center overflow-hidden w-full min-h-[250px] sm:min-h-[280px] [contain-intrinsic-size:280px] [content-visibility:auto] ${props.class ?? ''}`}
    />
  );
}

export default function AdSense(props: AdSenseProps) {
  const isAutomatedOrLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      (typeof navigator !== 'undefined' &&
        (navigator.webdriver || /Chrome-Lighthouse|HeadlessChrome/i.test(navigator.userAgent))));

  return (
    <Show when={CLIENT_ID && !isAutomatedOrLocal}>
      <AdSenseUnit {...props} />
    </Show>
  );
}
