import React, { useEffect, useState } from 'react';
import logosIcon from '../assets/logos.png';

interface OverlayState {
  visible: boolean;
  label: string;
}

type Listener = (state: OverlayState) => void;

const activeTokens = new Map<string, string>();
const listeners = new Set<Listener>();
let showTimer: number | null = null;
let overlayVisible = false;
let seq = 0;

function currentLabel(): string {
  const values = Array.from(activeTokens.values());
  return values.length > 0 ? values[values.length - 1] : '正在加载…';
}

function broadcast() {
  const snap: OverlayState = {
    visible: overlayVisible,
    label: currentLabel(),
  };
  listeners.forEach((fn) => fn(snap));
}

/**
 * Shows the translucent boot-style full-screen loading mask when an async operation takes > delayMs.
 * Returns a token that must be passed to endGlobalLoading(token) in a finally block.
 */
export function beginGlobalLoading(label = '正在加载文档…', delayMs = 140): string {
  seq += 1;
  const tok = `gl_${Date.now()}_${seq}`;
  activeTokens.set(tok, label);
  if (overlayVisible) {
    broadcast();
    return tok;
  }
  if (showTimer === null) {
    if (delayMs <= 0) {
      overlayVisible = true;
      broadcast();
    } else {
      showTimer = window.setTimeout(() => {
        showTimer = null;
        if (activeTokens.size > 0) {
          overlayVisible = true;
          broadcast();
        }
      }, delayMs);
    }
  }
  return tok;
}

export function endGlobalLoading(token: string | null | undefined): void {
  if (!token) return;
  activeTokens.delete(token);
  if (activeTokens.size === 0) {
    if (showTimer !== null) {
      window.clearTimeout(showTimer);
      showTimer = null;
    }
    if (overlayVisible) {
      overlayVisible = false;
      broadcast();
    }
  } else if (overlayVisible) {
    broadcast();
  }
}

export const GlobalLoadingOverlay: React.FC = () => {
  const [state, setState] = useState<OverlayState>(() => ({
    visible: overlayVisible,
    label: currentLabel(),
  }));

  useEffect(() => {
    const fn: Listener = (next) => setState(next);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);

  if (!state.visible) return null;

  return (
    <div
      className="logos-loading-overlay"
      role="status"
      aria-live="polite"
      aria-label={state.label}
    >
      <div className="logos-boot-emblem">
        <span className="logos-boot-ring" />
        <span className="logos-boot-ring inner" />
        <img src={logosIcon} alt="Logos" />
      </div>
      <div className="logos-boot-label">{state.label}</div>
    </div>
  );
};
