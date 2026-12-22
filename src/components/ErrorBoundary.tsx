import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let message = 'Something went wrong. Please reload the page.';
    if (error.message.includes('Quota exceeded')) {
      message = 'Daily database limit reached. Please try again tomorrow after midnight Pacific.';
    } else if (error.message.includes('Missing or insufficient permissions')) {
      message = 'Access denied for this action. Please sign in with the right account or renew your plan.';
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error) {
    console.error('Application Error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF5EE] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E8DDD0] rounded-2xl p-6 text-center shadow-sm">
            <h1 className="font-display text-xl font-semibold text-[#241610]">Unable to load view</h1>
            <p className="mt-2 text-sm text-[#6E584B]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#2B1810] text-white text-sm font-medium hover:bg-[#3D2418] transition-colors"
            >
              Reload Cafe-QR
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
