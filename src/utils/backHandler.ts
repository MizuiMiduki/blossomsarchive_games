import { createEffect, onCleanup } from 'solid-js';

/**
 * Android等の「戻る」ボタン（popstate）でモーダルを閉じられるようにするフック
 */
export function useModalBackButton(isOpen: () => boolean, onClose: () => void) {
  let pushed = false;

  const onPopState = () => {
    if (pushed && isOpen()) {
      pushed = false;
      onClose();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', onPopState);
    onCleanup(() => {
      window.removeEventListener('popstate', onPopState);
    });
  }

  createEffect(
    isOpen,
    (open) => {
      if (typeof window === 'undefined') return;
      if (open && !pushed) {
        pushed = true;
        window.history.pushState({ ...(window.history.state || {}), __baModal: true }, '');
      } else if (!open && pushed) {
        pushed = false;
        if (window.history.state?.__baModal) {
          window.history.back();
        }
      }
    }
  );
}
