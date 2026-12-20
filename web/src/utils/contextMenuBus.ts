/**
 * Global mutually-exclusive context menu coordinator.
 * Opening any context menu automatically closes every previously open menu.
 */
type Closer = () => void;

const closers = new Map<string, Closer>();
let activeId = '';

export function registerContextMenu(id: string, closeFn: Closer): () => void {
  closers.set(id, closeFn);
  return () => {
    if (closers.get(id) === closeFn) {
      closers.delete(id);
    }
    if (activeId === id) activeId = '';
  };
}

export function claimContextMenu(id: string): void {
  closers.forEach((fn, key) => {
    if (key !== id) {
      try {
        fn();
      } catch {
        // ignore stale closers
      }
    }
  });
  activeId = id;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos:ctx-open', { detail: { id } }));
  }
}

export function closeAllContextMenus(exceptId = ''): void {
  closers.forEach((fn, key) => {
    if (key !== exceptId) {
      try {
        fn();
      } catch {
        // ignore stale closers
      }
    }
  });
  if (!exceptId) activeId = '';
}
