const OVERLAY_BASE_Z = 2000;
const OVERLAY_STEP = 10;
const OVERLAY_SELECTOR =
  '.modal-backdrop, .modal-overlay, .doc-ctx-menu, .custom-select-popover, .custom-select-sheet-backdrop';

let currentTopZ = OVERLAY_BASE_Z;
const activeOverlays = new Map<HTMLElement, number>();
let observerInstalled = false;

function isManagedFixedOverlay(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (!el.matches(OVERLAY_SELECTOR)) return false;
  // Leave inline position:absolute dropdown menus inside local toolbars untouched.
  const pos = window.getComputedStyle(el).position;
  return pos === 'fixed';
}

function pruneDisconnected() {
  for (const el of Array.from(activeOverlays.keys())) {
    if (!el.isConnected) {
      activeOverlays.delete(el);
    }
  }
  if (activeOverlays.size === 0) {
    currentTopZ = OVERLAY_BASE_Z;
  }
}

export function bringOverlayToFront(el: HTMLElement | null | undefined): number {
  if (!el || !el.isConnected) return currentTopZ;
  pruneDisconnected();
  const nextZ = Math.max(currentTopZ, OVERLAY_BASE_Z) + OVERLAY_STEP;
  currentTopZ = nextZ;
  activeOverlays.set(el, nextZ);
  el.style.setProperty('z-index', String(nextZ), 'important');
  return nextZ;
}

export function nextOverlayZIndex(): number {
  pruneDisconnected();
  const nextZ = Math.max(currentTopZ, OVERLAY_BASE_Z) + OVERLAY_STEP;
  currentTopZ = nextZ;
  return nextZ;
}

function registerSubtree(node: Node) {
  if (!(node instanceof Element)) return;
  const candidates: HTMLElement[] = [];
  if (isManagedFixedOverlay(node)) candidates.push(node);
  node.querySelectorAll(OVERLAY_SELECTOR).forEach((child) => {
    if (isManagedFixedOverlay(child)) candidates.push(child);
  });
  for (const el of candidates) {
    if (!activeOverlays.has(el)) {
      bringOverlayToFront(el);
    }
  }
}

export function installOverlayStackObserver() {
  if (observerInstalled || typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    return;
  }
  observerInstalled = true;
  // Register any overlays that may already exist before observer boot.
  registerSubtree(document.body);

  const observer = new MutationObserver((mutations) => {
    let removedAny = false;
    for (const m of mutations) {
      if (m.removedNodes.length > 0) {
        removedAny = true;
      }
      if (m.addedNodes.length > 0) {
        m.addedNodes.forEach((n) => registerSubtree(n));
      }
    }
    if (removedAny) {
      pruneDisconnected();
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
}
