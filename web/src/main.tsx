import React from 'react';
import ReactDOM from 'react-dom/client';
import 'katex/dist/katex.min.css';
import 'prosemirror-view/style/prosemirror.css';
import './styles.css';
import './styles/design-system-v24.css';
import './styles/mongolian.css';
import './toolbox/hostBridge';
import { installOverlayStackObserver } from './utils/overlayStack';
import { App } from './App';
import { DialogProvider } from './components/DialogContext';
import { I18nProvider, translateText } from './i18n';

installOverlayStackObserver();

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || translateText('界面渲染异常', 'UI render exception') };
  }
  componentDidCatch(error: Error) {
    console.error('Logos RootErrorBoundary caught:', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            background: '#f8fafc',
            color: '#0f172a',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: 460,
              width: '100%',
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: 14,
              padding: 22,
              boxShadow: '0 10px 30px rgba(37, 99, 235, 0.08)',
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
              {translateText('Logos 界面遇到异常渲染数据', 'Logos encountered an unexpected render error')}
            </div>
            <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.6, marginBottom: 14 }}>
              {translateText('已阻止界面继续白屏。错误信息：', 'Blank screen prevented. Error: ')}
              <code style={{ color: '#1d4ed8' }}>{this.state.message}</code>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  padding: '8px 14px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#2563eb',
                  color: '#ffffff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {translateText('重新加载应用', 'Reload App')}
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                style={{
                  padding: '8px 14px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                  cursor: 'pointer',
                }}
              >
                {translateText('尝试恢复视图', 'Restore View')}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <I18nProvider>
        <DialogProvider>
          <App />
        </DialogProvider>
      </I18nProvider>
    </RootErrorBoundary>
  </React.StrictMode>,
);
