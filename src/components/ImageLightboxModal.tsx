import React from 'react';
import { X } from 'lucide-react';

interface ImageLightboxModalProps {
  imageUrl: string | null;
  caption?: string;
  onClose: () => void;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  imageUrl,
  caption,
  onClose,
}) => {
  if (!imageUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={caption || 'Attached image preview'}
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full bg-[#0A110E] border border-emerald-950/80 rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-emerald-950/75 flex items-center justify-between gap-4">
          <div className="text-sm font-medium text-zinc-100 truncate">
            {caption || 'Image Attachment'}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image preview"
            className="p-2 text-zinc-400 hover:text-zinc-50 hover:bg-[#13221C] rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 flex items-center justify-center bg-[#040807] max-h-[80vh] overflow-auto">
          <img
            src={imageUrl}
            alt={caption || 'Attached class update image'}
            className="max-w-full max-h-[72vh] object-contain rounded-lg"
          />
        </div>
      </div>
    </div>
  );
};
