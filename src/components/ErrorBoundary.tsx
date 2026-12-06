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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#181411] p-4">
          <div className="max-w-md w-full bg-[#211c18] border border-[#c9402b]/60 rounded-xl p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-[#f4efe4]">
              Something went wrong
            </h2>
            <p className="text-xs text-[#cfc5b2] mt-2 mb-4 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#c9402b] hover:bg-[#d84c36] text-[#f4efe4] text-xs font-semibold cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
