import { Component, Show, createSignal, onCleanup } from 'solid-js';

interface QrCodeViewerProps {
  src: string;
  alt?: string;
  caption?: string;
}

/**
 * スマホカメラでも読み取りやすい大型QRコード表示 + タップで全画面拡大モーダル
 */
export const QrCodeViewer: Component<QrCodeViewerProps> = (props) => {
  const [zoomed, setZoomed] = createSignal(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setZoomed(true)}
        class="flex flex-col items-center gap-1.5 p-3 bg-white rounded-2xl border border-slate-200 shadow-sm active:scale-95 transition-all cursor-pointer"
        aria-label="QRコードを拡大表示"
      >
        <img
          src={props.src}
          alt={props.alt || 'P2P QR Code'}
          class="block"
          style={{ width: '240px', height: '240px', 'image-rendering': 'pixelated' }}
        />
        <span class="text-[11px] font-bold text-slate-600">
          {props.caption || 'タップで大きく拡大表示'}
        </span>
      </button>

      <Show when={zoomed()}>
        <div
          class="fixed inset-0 z-50 bg-slate-950/60 flex flex-col items-center justify-center p-4"
          onClick={() => setZoomed(false)}
          role="dialog"
          aria-modal="true"
          aria-label="QRコード拡大表示"
        >
          <div
            class="bg-white p-4 rounded-3xl shadow-2xl flex flex-col items-center gap-3 max-w-sm w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={props.src}
              alt={props.alt || 'P2P QR Code Zoomed'}
              class="w-full aspect-square block"
              style={{ 'image-rendering': 'pixelated' }}
            />
            <p class="text-xs font-bold text-slate-700 text-center">
              スマホのカメラを向けて読み取ってください
            </p>
            <button
              type="button"
              onClick={() => setZoomed(false)}
              class="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold text-sm cursor-pointer"
            >
              閉じる
            </button>
          </div>
        </div>
      </Show>
    </>
  );
};

interface QrCameraScannerProps {
  onScan: (value: string) => void;
  buttonClass?: string;
}

/**
 * ブラウザ標準 BarcodeDetector を使ったゼロ依存カメラQRスキャナー (対応ブラウザのみ表示)
 */
export const QrCameraScanner: Component<QrCameraScannerProps> = (props) => {
  const isSupported = typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
  const [scanning, setScanning] = createSignal(false);
  const [scanError, setScanError] = createSignal('');
  let videoEl: HTMLVideoElement | undefined;
  let stream: MediaStream | null = null;
  let timerId: number | undefined;

  const stopScan = () => {
    if (timerId !== undefined) {
      window.clearInterval(timerId);
      timerId = undefined;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    setScanning(false);
  };

  onCleanup(stopScan);

  const startScan = async () => {
    setScanError('');
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      setScanning(true);
      requestAnimationFrame(() => {
        if (videoEl && stream) {
          videoEl.srcObject = stream;
          videoEl.play().catch(() => {});
        }
      });

      // @ts-expect-error BarcodeDetector is not in all TS lib DOM definitions yet
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      timerId = window.setInterval(async () => {
        if (!videoEl || videoEl.readyState < 2) return;
        try {
          const codes = await detector.detect(videoEl);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            const val = String(codes[0].rawValue);
            stopScan();
            props.onScan(val);
          }
        } catch {
          // ignore frame detection error
        }
      }, 250);
    } catch {
      stopScan();
      setScanError('カメラを起動できませんでした。権限を確認するかコードを貼り付けてください。');
    }
  };

  return (
    <Show when={isSupported}>
      <div class="w-full">
        <button
          type="button"
          onClick={startScan}
          class={props.buttonClass || 'w-full py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'}
        >
          📷 カメラでQRコードを読み取る
        </button>
        <Show when={scanError()}>
          <p class="text-[11px] text-rose-500 mt-1 text-center">{scanError()}</p>
        </Show>
        <Show when={scanning()}>
          <div class="fixed inset-0 z-50 bg-slate-950/60 flex flex-col items-center justify-center p-4">
            <div class="w-full max-w-sm bg-slate-900 rounded-3xl p-4 flex flex-col items-center gap-3 border border-slate-700">
              <video ref={videoEl} playsinline muted class="w-full rounded-2xl bg-black aspect-square object-cover" />
              <p class="text-xs text-slate-200 font-bold">枠内に相手のQRコードを映してください</p>
              <button
                type="button"
                onClick={stopScan}
                class="w-full py-2.5 rounded-xl bg-rose-600 text-white font-bold text-sm cursor-pointer"
              >
                キャンセル
              </button>
            </div>
          </div>
        </Show>
      </div>
    </Show>
  );
};
