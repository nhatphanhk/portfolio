'use client';

import { useEffect, useEffectEvent } from 'react';

export function useSaveShortcut(save: () => void, enabled: boolean) {
  const trigger = useEffectEvent(save);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      if (enabled && !event.repeat) trigger();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
