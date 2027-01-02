import { Component, Show, createSignal, createEffect, onCleanup } from 'solid-js';
import { Portal } from '@solidjs/web';
import { ZeroTrustP2P, getCustomIceConfig, saveCustomIceConfig } from '../utils/p2p.ts';
import { useModalBackButton } from '../utils/backHandler.ts';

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
  useModalBackButton(zoomed, () => setZoomed(false));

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
          style={{ width: '168px', height: '168px', 'image-rendering': 'pixelated' }}
        />
        <span class="text-[11px] font-bold text-slate-600">
          {props.caption || 'タップで大きく拡大表示'}
        </span>
      </button>

      <Show when={zoomed()}>
        <Portal>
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
        </Portal>
      </Show>
    </>
  );
};

interface P2pQrShareBlockProps {
  code: string;
  isOffer?: boolean;
  title?: string;
  copyLabel?: string;
  onCopy?: (text: string) => void;
}

/**
 * P2P招待・応答コード用の「自動QR生成 + 拡大 + 共有 + コピー」共通ブロック
 */
export const P2pQrShareBlock: Component<P2pQrShareBlockProps> = (props) => {
  const [qrUrl, setQrUrl] = createSignal('');
  const [copied, setCopied] = createSignal(false);

  createEffect(
    () => props.code,
    (raw) => {
      if (!raw) {
        setQrUrl('');
        return;
      }
      const payload = props.isOffer ? ZeroTrustP2P.buildInviteUrl(raw) : raw;
      ZeroTrustP2P.toQrCode(payload).then((url) => setQrUrl(url));
    }
  );

  const targetText = () => (props.isOffer ? ZeroTrustP2P.buildInviteUrl(props.code) : props.code);

  const handleCopy = () => {
    if (props.onCopy) {
      props.onCopy(props.code);
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(props.code).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: props.title || 'Blossoms Games P2P対戦招待',
          text: targetText(),
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    handleCopy();
  };

  return (
    <div class="flex flex-col items-center gap-2 w-full">
      <Show when={qrUrl()}>
        <QrCodeViewer
          src={qrUrl()}
          alt={props.isOffer ? 'P2P招待QR' : 'P2P応答QR'}
          caption={props.isOffer ? 'タップで拡大 (スマホ標準カメラで自動参加)' : '相手にこのQRを見せる (タップで拡大)'}
        />
      </Show>
      <div class="grid grid-cols-2 gap-2 w-full">
        <button
          type="button"
          onClick={handleShare}
          class="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer active:scale-95"
        >
          📤 {props.isOffer ? '招待リンクを送る' : '応答を送る'}
        </button>
        <button
          type="button"
          onClick={handleCopy}
          class="py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer active:scale-95"
        >
          {copied() ? 'コピー済！' : props.copyLabel || '📋 コピー'}
        </button>
      </div>
    </div>
  );
};

interface P2pCodeInputBlockProps {
  value: string;
  onInput: (val: string) => void;
  onSubmit: () => void;
  placeholder: string;
  ariaLabel: string;
  submitLabel: string;
  disabled?: boolean;
}

/**
 * P2Pコード入力用の「カメラQRスキャン + 1タップ貼付 + 送信」共通ブロック
 */
export const P2pCodeInputBlock: Component<P2pCodeInputBlockProps> = (props) => {
  const [pasteErr, setPasteErr] = createSignal('');

  const handlePaste = async () => {
    setPasteErr('');
    try {
      const text = await navigator.clipboard.readText();
      if (text) props.onInput(text.trim());
    } catch {
      setPasteErr('貼付の権限がありません。手動で貼り付けてください。');
    }
  };

  return (
    <div class="flex flex-col gap-2 w-full">
      <QrCameraScanner
        onScan={(val) => {
          props.onInput(val);
          props.onSubmit();
        }}
      />
      <div class="flex gap-1.5 w-full">
        <input
          type="text"
          placeholder={props.placeholder}
          aria-label={props.ariaLabel}
          value={props.value}
          onInput={(e) => props.onInput(e.currentTarget.value)}
          class="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-xs font-mono"
        />
        <button
          type="button"
          onClick={handlePaste}
          class="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          貼付
        </button>
        <button
          type="button"
          onClick={props.onSubmit}
          disabled={props.disabled}
          class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs cursor-pointer active:scale-95"
        >
          {props.submitLabel}
        </button>
      </div>
      <Show when={pasteErr()}>
        <p class="text-[11px] text-rose-500">{pasteErr()}</p>
      </Show>
    </div>
  );
};

/**
 * オンライン（別回線・4G/5G）対戦用にユーザー自身のSTUN/TURNサーバーを設定する折りたたみパネル
 */
export const CustomIceSettings: Component = () => {
  const initial = getCustomIceConfig();
  const [urls, setUrls] = createSignal(initial?.urls || '');
  const [username, setUsername] = createSignal(initial?.username || '');
  const [credential, setCredential] = createSignal(initial?.credential || '');
  const [savedNotice, setSavedNotice] = createSignal('');

  const handleSave = () => {
    saveCustomIceConfig({
      urls: urls().trim(),
      username: username().trim() || undefined,
      credential: credential().trim() || undefined,
    });
    setSavedNotice(urls().trim() ? '設定を保存しました（次回接続から有効）' : 'ローカル専用に戻しました');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleReset = () => {
    setUrls('');
    setUsername('');
    setCredential('');
    saveCustomIceConfig(null);
    setSavedNotice('ローカル専用（同一Wi-Fi）に戻しました');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  return (
    <details class="w-full mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-left">
      <summary class="text-[11px] font-bold text-slate-500 dark:text-slate-400 cursor-pointer select-none">
        ⚙️ 4G/別回線用: 自前STUN/TURN設定（上級者向け）
      </summary>
      <div class="flex flex-col gap-1.5 mt-2 text-[11px]">
        <input
          type="text"
          placeholder="STUN/TURN URL (例: turn:example.com:3478)"
          value={urls()}
          onInput={(e) => setUrls(e.currentTarget.value)}
          class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
        />
        <div class="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            placeholder="Username (任意)"
            value={username()}
            onInput={(e) => setUsername(e.currentTarget.value)}
            class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
          />
          <input
            type="password"
            placeholder="Credential (任意)"
            value={credential()}
            onInput={(e) => setCredential(e.currentTarget.value)}
            class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
          />
        </div>
        <div class="flex gap-1.5">
          <button
            type="button"
            onClick={handleSave}
            class="flex-1 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold cursor-pointer"
          >
            保存
          </button>
          <button
            type="button"
            onClick={handleReset}
            class="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold cursor-pointer"
          >
            リセット
          </button>
        </div>
        <Show when={savedNotice()}>
          <p class="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">{savedNotice()}</p>
        </Show>
      </div>
    </details>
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
  useModalBackButton(scanning, stopScan);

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
      let isDetecting = false;
      let handled = false;
      timerId = window.setInterval(async () => {
        if (handled || isDetecting || !videoEl || videoEl.readyState < 2) return;
        isDetecting = true;
        try {
          const codes = await detector.detect(videoEl);
          if (!handled && codes && codes.length > 0 && codes[0].rawValue) {
            handled = true;
            const val = String(codes[0].rawValue);
            stopScan();
            props.onScan(val);
          }
        } catch {
          // ignore frame detection error
        } finally {
          isDetecting = false;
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
          <Portal>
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
          </Portal>
        </Show>
      </div>
    </Show>
  );
};
