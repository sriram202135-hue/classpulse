import React from 'react';
import { Bell, BellRing, CheckCheck, ExternalLink, X } from 'lucide-react';
import { ClassPost } from '../types/classHub';

interface NotificationDrawerProps {
  isOpen: boolean;
  posts: ClassPost[];
  unreadIds: string[];
  permission: NotificationPermission;
  pushSubscribed?: boolean;
  onEnableBrowserAlerts: () => Promise<NotificationPermission | 'unsupported'>;
  onMarkRead: (postId: string) => void;
  onMarkAllRead: () => void;
  onSelectPost: (post: ClassPost) => void;
  onClose: () => void;
  onNotify: (message: string) => void;
}

function getCategoryTag(category: ClassPost['category']): string {
  switch (category) {
    case 'task':
      return 'Task Reminder';
    case 'form':
      return 'Google Form';
    case 'event':
      return 'Event Detail';
    case 'notice':
      return 'Important Info';
  }
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  posts,
  unreadIds,
  permission,
  pushSubscribed = false,
  onEnableBrowserAlerts,
  onMarkRead,
  onMarkAllRead,
  onSelectPost,
  onClose,
  onNotify,
}) => {
  if (!isOpen) return null;
  const unreadSet = new Set(unreadIds);

  const handleEnableAlerts = async () => {
    const result = await onEnableBrowserAlerts();
    if (result === 'granted') {
      onNotify('Desktop & browser notifications enabled for all class updates.');
    } else if (result === 'denied') {
      onNotify('Browser notifications are blocked in your browser settings.');
    } else if (result === 'unsupported') {
      onNotify('Browser notifications are unavailable here; in-app alerts stay active.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Class notifications"
    >
      <div className="w-full max-w-md bg-[#0A110E] h-full border-l border-emerald-950/80 flex flex-col">
        <div className="px-6 py-5 border-b border-emerald-950/75 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-emerald-400" />
            <div>
              <h2 className="text-base font-semibold text-zinc-50">Class Notifications</h2>
              <p className="text-xs text-zinc-400 mt-0.5 font-mono tabular-nums">
                {unreadIds.length} unread across {posts.length} updates
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notification center"
            className="p-2 text-zinc-400 hover:text-zinc-50 hover:bg-emerald-950/60 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Browser Alert Opt-in Banner */}
        <div className="px-6 py-4 bg-[#050A08] border-b border-emerald-950/75 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-zinc-100 flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              {pushSubscribed ? 'Background Push Active' : 'Instant Message Alerts'}
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              {pushSubscribed
                ? 'OS push notifications active — alerts arrive even when ClassPulse is closed.'
                : permission === 'granted'
                  ? 'Browser push alerts active for every new class update.'
                  : permission === 'denied'
                    ? 'Browser alerts blocked — enable in site settings if desired.'
                    : 'Enable alerts so classmates receive updates even when the app is closed.'}
            </p>
          </div>
          {permission !== 'granted' && (
            <button
              type="button"
              onClick={() => void handleEnableAlerts()}
              className="px-3 py-1.5 text-xs font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Enable Alerts
            </button>
          )}
        </div>

        {/* Mark All Read Toolbar */}
        <div className="px-6 py-3 border-b border-emerald-950/75 flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">Recent Class Broadcasts</span>
          {unreadIds.length > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark all read
            </button>
          )}
        </div>

        {/* Feed */}
        <div className="flex-1 overflow-y-auto divide-y divide-emerald-950/70">
          {posts.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              No class announcements yet.
            </div>
          ) : (
            posts.map((post) => {
              const isUnread = unreadSet.has(post.id);
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => {
                    onMarkRead(post.id);
                    onSelectPost(post);
                    onClose();
                  }}
                  className={`w-full text-left px-6 py-4 transition-colors hover:bg-emerald-950/30 space-y-1.5 ${
                    isUnread ? 'bg-emerald-500/[0.05]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={isUnread ? 'text-emerald-300 font-medium' : 'text-zinc-400'}>
                      {isUnread ? 'New · ' : ''}
                      {getCategoryTag(post.category)}
                      {post.subject ? ` · ${post.subject}` : ''}
                    </span>
                    <span className="font-mono tabular-nums text-zinc-500 shrink-0">
                      {post.dueOrEventAt || 'Active'}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-zinc-100 flex items-center justify-between gap-2">
                    <span className="truncate">{post.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                  </div>
                  <div className="text-xs text-zinc-400">
                    Posted by {post.authorName} ({post.authorRole})
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
