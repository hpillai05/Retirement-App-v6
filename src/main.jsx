import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../assets/meridian-template.jsx';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '../assets/base.css';
import '../assets/refinement.css';

class AppErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Meridian app render error:', error, errorInfo);
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: '100vh', padding: '48px 24px', background: '#f5f7f4', color: '#183329', fontFamily: 'system-ui, sans-serif' }}>
          <h1 style={{ margin: '0 0 12px', fontSize: '28px' }}>The planner could not load.</h1>
          <p style={{ maxWidth: '680px', lineHeight: 1.6 }}>Refresh the page or return to the planner. If the problem continues, open the browser console and share the error details.</p>
          <pre style={{ maxWidth: '900px', overflowX: 'auto', padding: '16px', borderRadius: '10px', background: '#183329', color: '#f4f7ea', whiteSpace: 'pre-wrap' }}>{this.state.error?.stack || String(this.state.error)}</pre>
        </main>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(<AppErrorBoundary><App /></AppErrorBoundary>);
