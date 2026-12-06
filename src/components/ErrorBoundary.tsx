import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || '予期しないエラーが発生しました',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in Chat App:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center bg-[#E3EAF4] p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-lg text-center border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900 mb-2">接続エラーが発生しました</h2>
            <p className="text-sm text-slate-600 mb-5 break-words">
              データの読み込み中に問題が発生しました。ページを再読み込みしてお試しください。
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-[#06C755] text-white font-semibold text-sm hover:bg-[#05b34c] transition-colors cursor-pointer"
            >
              再読み込みする
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
