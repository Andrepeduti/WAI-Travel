import { useRef, type MouseEvent } from 'react';

/**
 * Permite rolar um container horizontal arrastando com o mouse (no toque o navegador já rola).
 * Uso: const drag = useDragScroll<HTMLDivElement>(); <div ref={drag.ref} {...drag.handlers} className="overflow-x-auto ...">
 */
export function useDragScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const state = useRef({ down: false, startX: 0, startLeft: 0 });

  const onMouseDown = (e: MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    state.current = { down: true, startX: e.clientX, startLeft: el.scrollLeft };
    el.style.cursor = 'grabbing';
    el.style.scrollSnapType = 'none'; // sem snap durante o arraste
  };

  const end = () => {
    const el = ref.current;
    if (!el || !state.current.down) return;
    state.current.down = false;
    el.style.cursor = '';
    el.style.scrollSnapType = '';
  };

  const onMouseMove = (e: MouseEvent) => {
    const el = ref.current;
    if (!el || !state.current.down) return;
    e.preventDefault();
    el.scrollLeft = state.current.startLeft - (e.clientX - state.current.startX);
  };

  return {
    ref,
    handlers: { onMouseDown, onMouseMove, onMouseUp: end, onMouseLeave: end },
  };
}
