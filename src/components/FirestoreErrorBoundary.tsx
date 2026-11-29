import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class FirestoreErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected workspace error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white border border-rose-200 rounded-xl p-6 max-w-xl mx-auto my-6 space-y-3 shadow-sm">
          <div className="flex items-center gap-2 text-rose-700 font-display font-bold text-base">
            <AlertTriangle className="w-5 h-5" />
            <span>Workspace Error Recovery</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            Try Again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
