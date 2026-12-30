import { Component } from 'react'

/**
 * 渲染错误边界：捕获子树渲染错误，避免整个页面白屏；
 * 同时把错误挂在 window.__lastRenderError 供调试。
 */
class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    if (typeof window !== 'undefined') {
      window.__lastRenderError = { message: error && error.message, at: Date.now() }
    }
  }

  render() {
    const { error } = this.state
    if (error) {
      if (typeof this.props.fallback === 'function') return this.props.fallback(error)
      return (
        <div className="card p-4">
          <div className="text-sm font-semibold text-expense mb-1">该区块渲染失败</div>
          <div className="text-xs text-slate-500 break-all">
            {String(error && error.message) || '未知错误'}
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export default ErrorBoundary