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
    return { hasError: true, message: error.message || 'Terjadi kesalahan pada aplikasi.' };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'Akses database dibatasi atau sesi belum terverifikasi. Silakan login ulang atau cek koneksi.';
      }
      return (
        <div className="min-h-screen bg-[#FFF9F2] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl p-6 shadow-md border border-[#2B2130]/10 text-center">
            <h2 className="font-display font-bold text-xl text-[#2B2130]">Ada Kendala Singkat</h2>
            <p className="text-sm text-[#6E5F74] mt-2 break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#FF7F6B] text-white font-display font-bold text-sm"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
