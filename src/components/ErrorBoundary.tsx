import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070709] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#111114] border border-zinc-800 rounded-xl p-6 space-y-4">
            <h1 className="text-lg font-semibold text-zinc-50">Something went wrong</h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              The application encountered an error while syncing class data. Please reload the page to try again.
            </p>
            <div className="bg-[#09090B] border border-zinc-800 rounded-lg p-3 text-xs font-mono text-zinc-300 break-words">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-semibold text-[#09090B] bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors whitespace-nowrap"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
