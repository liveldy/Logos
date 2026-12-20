/**
 * Reliable cross-platform clipboard copy helper for Web, Desktop WebView2, and Android WebView.
 * Falls back cleanly to a synchronous hidden textarea + execCommand('copy') when navigator.clipboard
 * is unavailable, blocked by permissions/gesture timeout, or inside a non-HTTPS/WebView context.
 */
export async function copyTextReliable(rawText: string): Promise<boolean> {
  const text = rawText ?? '';
  if (typeof window === 'undefined') return false;

  // 1) Optional native Android/Desktop bridge hook if exposed
  try {
    const w = window as any;
    if (typeof w.LogosAndroid?.copyToClipboard === 'function') {
      w.LogosAndroid.copyToClipboard(text);
      return true;
    }
    if (typeof w.AndroidBridge?.copyText === 'function') {
      w.AndroidBridge.copyText(text);
      return true;
    }
  } catch {
    // ignore native bridge error and try web APIs
  }

  // 2) Try synchronous legacy execCommand FIRST on touch/Android WebView where async clipboard rejects often,
  //    or as fallback after navigator.clipboard fails.
  const tryExecCommand = (): boolean => {
    try {
      const prevActive = document.activeElement as HTMLElement | null;
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'true');
      ta.setAttribute('aria-hidden', 'true');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '-9999px';
      ta.style.width = '1px';
      ta.style.height = '1px';
      ta.style.padding = '0';
      ta.style.border = 'none';
      ta.style.outline = 'none';
      ta.style.opacity = '0.01';
      ta.style.fontSize = '16px';
      ta.style.pointerEvents = 'none';
      document.body.appendChild(ta);

      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, text.length);

      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      document.body.removeChild(ta);
      if (prevActive && typeof prevActive.focus === 'function' && prevActive !== document.body) {
        try {
          prevActive.focus({ preventScroll: true });
        } catch {
          // ignore restore failure
        }
      }
      return ok;
    } catch {
      return false;
    }
  };

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return tryExecCommand();
    }
  }

  if (tryExecCommand()) {
    return true;
  }

  // Last-resort attempt via clipboard API even if isSecureContext was misreported
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}
