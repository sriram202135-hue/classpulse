import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  confirming?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmDialogModal: React.FC<ConfirmDialogModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Yes, Delete',
  cancelLabel = 'Cancel',
  tone = 'danger',
  confirming = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirming) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, confirming, onCancel]);

  if (!isOpen) return null;

  const isWarning = tone === 'warning';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
    >
      <div className="w-full max-w-md bg-[#0A110E] border border-emerald-950/80 rounded-xl overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-emerald-950/75 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`p-1.5 rounded-lg border shrink-0 ${
                isWarning
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </span>
            <h3 id="confirm-dialog-title" className="text-base font-semibold text-zinc-50 truncate">
              {title}
            </h3>
          </div>
          <button
            type="button"
            disabled={confirming}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="p-1.5 text-zinc-400 hover:text-zinc-50 hover:bg-[#13221C] disabled:opacity-50 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p id="confirm-dialog-message" className="text-sm text-zinc-300 leading-relaxed">
            {message}
          </p>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-emerald-950/75">
            <button
              type="button"
              disabled={confirming}
              onClick={onCancel}
              className="px-4 py-2 text-sm font-medium text-zinc-300 bg-[#0D1612] border border-emerald-900/70 hover:bg-[#13221C] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={confirming}
              onClick={() => void onConfirm()}
              className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 ${
                isWarning
                  ? 'bg-amber-400 hover:bg-amber-300 text-[#1A1204]'
                  : 'bg-rose-500 hover:bg-rose-400 text-zinc-950'
              }`}
            >
              {confirming ? 'Working...' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
