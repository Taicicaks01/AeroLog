import { Component } from 'react';
// Mencegah satu tab yang error membuat seluruh aplikasi blank.
export default class ErrorBoundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.err) this.setState({ err: null }); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="empty"><div className="drop" style={{ textAlign: 'left' }}>
        <h1>Terjadi error di tampilan ini</h1>
        <pre style={{ whiteSpace: 'pre-wrap', color: 'var(--bad)', fontSize: 12 }}>{String(this.state.err?.stack || this.state.err)}</pre>
        <button className="btn" onClick={() => this.setState({ err: null })}>Coba lagi</button>
      </div></div>
    );
  }
}
