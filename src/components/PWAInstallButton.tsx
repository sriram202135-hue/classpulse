import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onInstalled?: () => void;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  onInstalled,
  compact = false,
}) => {
  const { canInstallNative, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (canInstallNative) {
      const outcome = await install();
      if (outcome === 'accepted') {
        onInstalled?.();
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install ClassPulse app"
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-100 bg-[#0A110E]/90 border border-emerald-950/80 hover:border-emerald-800 hover:bg-emerald-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0'
            : 'w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-lg transition-colors whitespace-nowrap'
        }
      >
        <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>Install App</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Install ClassPulse on your device"
        >
          <div className="w-full max-w-md bg-[#0A110E] border border-emerald-950/80 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-emerald-950/75 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-zinc-50">Install ClassPulse App</h3>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install instructions"
                className="p-1.5 text-zinc-400 hover:text-zinc-50 hover:bg-emerald-950/60 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-zinc-300 leading-relaxed">
              {isIOS ? (
                <div className="space-y-2.5">
                  <p className="text-zinc-200 font-medium">
                    Install on iPhone or iPad (Safari):
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-zinc-300">
                    <li>
                      Tap the <Share className="inline w-3.5 h-3.5 text-emerald-400 mx-0.5" />{' '}
                      <span className="font-medium text-zinc-100">Share</span> button in Safari.
                    </li>
                    <li>
                      Scroll and choose{' '}
                      <span className="font-medium text-zinc-100">Add to Home Screen</span>.
                    </li>
                    <li>
                      Tap <span className="font-medium text-zinc-100">Add</span> to launch
                      ClassPulse as a full-screen app with push alerts.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-zinc-200 font-medium">
                    Install on Android or Desktop Chrome / Edge:
                  </p>
                  <ol className="list-decimal list-inside space-y-1.5 text-zinc-300">
                    <li>
                      Open the browser menu (<span className="font-mono text-zinc-100">⋮</span>) or
                      click the <span className="font-medium text-zinc-100">Install</span> icon in
                      the address bar.
                    </li>
                    <li>
                      Select{' '}
                      <span className="font-medium text-zinc-100">Install ClassPulse</span> /{' '}
                      <span className="font-medium text-zinc-100">Add to Home Screen</span>.
                    </li>
                  </ol>
                </div>
              )}

              <div className="p-3 bg-[#050A08] border border-emerald-950/75 rounded-lg text-[11px] text-zinc-400">
                Once installed, enable <span className="text-emerald-300 font-medium">Alerts</span>{' '}
                to receive instant class notifications even when ClassPulse is closed.
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
