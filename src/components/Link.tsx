import { Component } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { getLang } from '../utils/i18n.ts';

export interface LinkProps extends JSX.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  class?: string;
  children: JSX.Element;
  onClick?: (e: MouseEvent) => void;
}

export const Link: Component<LinkProps> = (props) => {
  const getLocalizedHref = () => {
    const lang = getLang();
    const href = props.href;
    if (!href.startsWith('/') || href.startsWith('//')) {
      return href;
    }

    const match = href.match(/^([^?#]*)(.*)$/);
    const rawPath = match ? match[1] : href;
    const suffix = match ? match[2] : '';

    let localizedPath = rawPath;
    if (lang !== 'ja' && !rawPath.startsWith(`/${lang}/`) && rawPath !== `/${lang}`) {
      localizedPath = rawPath === '/' ? `/${lang}/` : `/${lang}${rawPath}`;
    }

    if (localizedPath !== '/' && !localizedPath.endsWith('/') && !/\.[a-zA-Z0-9]+$/.test(localizedPath)) {
      localizedPath += '/';
    }

    return `${localizedPath}${suffix}`;
  };

  const handleClick = (e: MouseEvent) => {
    if (props.onClick) {
      props.onClick(e);
    }
    // ページ遷移時にブラウザをフルリロードして広告・メモリ・状態を確実に再初期化
    if (!e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      window.location.href = getLocalizedHref();
    }
  };

  return (
    <a {...props} href={getLocalizedHref()} onClick={handleClick}>
      {props.children}
    </a>
  );
};
