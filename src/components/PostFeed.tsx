import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FolderSync,
  MapPin,
  Maximize2,
  MessageCircle,
  Pencil,
  Pin,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  ClassPost,
  PostCategory,
  PostEngagementSummary,
  PostReceipt,
} from '../types/classHub';
import { markFormLinkOpened } from '../utils/formProgress';
import { buildWhatsAppShareUrl } from '../utils/whatsappParser';
import { CompletionRing } from './CompletionRing';
import { ConfirmDialogModal } from './ConfirmDialogModal';

interface PostFeedProps {
  title: string;
  category: PostCategory;
  posts: ClassPost[];
  isAdminView: boolean;
  summariesByPostId: Map<string, PostEngagementSummary>;
  myReceiptsByPostId: Map<string, PostReceipt>;
  onOpenReceipts: (post: ClassPost) => void;
  onOpenStudentDetail: (post: ClassPost) => void;
  onPreviewImage: (imageUrl: string, caption: string) => void;
  onCreateNew: (category: PostCategory) => void;
  onEditPost: (post: ClassPost) => void;
  onDeletePost: (postId: string) => void | Promise<void>;
}

function getCategoryLabels(category: PostCategory, requiresSubmission: boolean) {
  switch (category) {
    case 'form':
      return {
        doneLabel: 'Completed Form',
        seenOnlyLabel: 'Seen (Not Filled)',
        newButton: 'New Google Form',
        emptyButton: 'Add First Google Form',
        studentTodo: 'Fill Form & Confirm',
        studentDone: 'Completed · View',
      };
    case 'event':
      return {
        doneLabel: 'Registered',
        seenOnlyLabel: 'Seen (Not Registered)',
        newButton: 'New Event',
        emptyButton: 'Add First Event',
        studentTodo: 'Open & Register',
        studentDone: 'Registered · View',
      };
    case 'notice':
      return {
        doneLabel: 'Acknowledged',
        seenOnlyLabel: 'Seen Only',
        newButton: 'New Notice',
        emptyButton: 'Post First Notice',
        studentTodo: requiresSubmission ? 'Open & Confirm' : 'Open & Acknowledge',
        studentDone: 'Acknowledged · View',
      };
    default:
      return {
        doneLabel: 'Submitted',
        seenOnlyLabel: 'Seen Only',
        newButton: 'New Task',
        emptyButton: 'Create First Task',
        studentTodo: 'Open & Submit',
        studentDone: 'Submitted · View',
      };
  }
}

export const PostFeed: React.FC<PostFeedProps> = ({
  title,
  category,
  posts,
  isAdminView,
  summariesByPostId,
  myReceiptsByPostId,
  onOpenReceipts,
  onOpenStudentDetail,
  onPreviewImage,
  onCreateNew,
  onEditPost,
  onDeletePost,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'urgent' | 'pending'>('all');
  const [pendingDeletePost, setPendingDeletePost] = useState<ClassPost | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((post) => {
      if (post.category !== category) return false;
      if (filterMode === 'urgent' && post.priority !== 'urgent') return false;
      if (filterMode === 'pending') {
        if (isAdminView) {
          const sum = summariesByPostId.get(post.id);
          if (!sum || (sum.seenOnlyCount === 0 && sum.notSeenCount === 0)) return false;
        } else {
          const rec = myReceiptsByPostId.get(post.id);
          if (rec?.status === 'submitted') return false;
        }
      }
      if (!q) return true;
      return (
        post.title.toLowerCase().includes(q) ||
        post.subject.toLowerCase().includes(q) ||
        post.description.toLowerCase().includes(q)
      );
    });
  }, [posts, category, filterMode, search, isAdminView, summariesByPostId, myReceiptsByPostId]);

  const baseLabels = getCategoryLabels(category, true);

  return (
    <section className="space-y-5">
      {/* Filter, Search & Contextual Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#0A110E]/90 backdrop-blur-md border border-emerald-950/75 rounded-lg w-fit">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'urgent', label: 'Urgent' },
              { id: 'pending', label: isAdminView ? 'Has Pending' : 'Action Needed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filterMode === tab.id
                  ? 'bg-[#12211B] text-emerald-300 border border-emerald-500/25'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full md:w-auto">
          <div className="w-full sm:w-64">
            <label htmlFor={`search-${category}`} className="sr-only">
              Search {title}
            </label>
            <input
              id={`search-${category}`}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${title.toLowerCase()}...`}
              className="w-full px-3 py-2 text-sm bg-[#0A110E]/90 border border-emerald-950/75 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
            />
          </div>
          {isAdminView && (
            <button
              type="button"
              onClick={() => onCreateNew(category)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-medium text-zinc-100 bg-[#0A110E] border border-emerald-900/70 hover:bg-emerald-950/50 rounded-lg transition-colors whitespace-nowrap shrink-0 w-fit"
            >
              <Plus className="w-4 h-4 text-emerald-400" />
              {baseLabels.newButton}
            </button>
          )}
        </div>
      </div>

      {/* Posts List */}
      {filteredPosts.length === 0 ? (
        <div className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-zinc-400">
            No items found in {title.toLowerCase()}.
          </p>
          {isAdminView && (
            <button
              type="button"
              onClick={() => onCreateNew(category)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {baseLabels.emptyButton}
            </button>
          )}
        </div>
      ) : (
        <div className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl divide-y divide-emerald-950/70">
          {filteredPosts.map((post, idx) => {
            const summary = summariesByPostId.get(post.id);
            const myReceipt = myReceiptsByPostId.get(post.id);
            const labels = getCategoryLabels(post.category, post.requiresSubmission);
            const submittedPct =
              summary && summary.totalStudents > 0
                ? Math.round((summary.submittedCount / summary.totalStudents) * 100)
                : 0;
            const seenOnlyPct =
              summary && summary.totalStudents > 0
                ? Math.round((summary.seenOnlyCount / summary.totalStudents) * 100)
                : 0;
            const whatsappShareUrl = buildWhatsAppShareUrl(post);

            return (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: idx * 0.03 }}
                className="p-5 sm:p-6 space-y-4 hover:bg-emerald-950/20 transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex items-start gap-4 min-w-0 flex-1">
                    {post.imageUrl && (
                      <button
                        type="button"
                        onClick={() => onPreviewImage(post.imageUrl, post.title)}
                        aria-label={`Preview attached image for ${post.title}`}
                        className="group relative w-20 h-20 sm:w-24 sm:h-24 rounded-lg overflow-hidden border border-emerald-900/70 bg-[#050A08] shrink-0"
                      >
                        <img
                          src={post.imageUrl}
                          alt={post.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                        <span className="absolute bottom-1 right-1 p-1 bg-black/75 rounded text-zinc-200">
                          <Maximize2 className="w-3 h-3" />
                        </span>
                      </button>
                    )}

                    <div className="space-y-2 min-w-0 flex-1">
                      {/* Clean unboxed metadata line */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
                        {post.pinned && (
                          <span className="inline-flex items-center gap-1 font-medium text-zinc-200">
                            <Pin className="w-3 h-3 text-emerald-400" />
                            Pinned
                          </span>
                        )}
                        {post.pinned && <span aria-hidden="true">·</span>}
                        {post.priority === 'urgent' && (
                          <>
                            <span className="inline-flex items-center gap-1 font-medium text-rose-400">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Urgent
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        {post.priority === 'important' && (
                          <>
                            <span className="font-medium text-amber-400">Important</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{post.subject || 'General'}</span>
                        {post.uploadedByMentorOrRep && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                              <FolderSync className="w-3.5 h-3.5" />
                              {post.uploadedByLabel || 'Uploaded by Mentor / Rep'}
                            </span>
                          </>
                        )}
                        {(post.requireVerification || post.category === 'form') && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {post.uploadedByMentorOrRep ? 'PDF / Proof check' : 'Verification required'}
                            </span>
                          </>
                        )}
                        {post.collegeAccessOnly && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-zinc-300">College mail access</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          Posted by {post.authorName} ({post.authorRole})
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-zinc-50">
                        {post.title}
                      </h3>

                      <p className="text-sm text-zinc-300 leading-relaxed max-w-3xl">
                        {post.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono tabular-nums text-zinc-400 pt-1">
                        {post.dueOrEventAt && <span>{post.dueOrEventAt}</span>}
                        {post.venue && (
                          <span className="inline-flex items-center gap-1 font-sans">
                            <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                            {post.venue}
                          </span>
                        )}
                        {post.formUrl && (
                          <a
                            href={post.formUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => markFormLinkOpened(post.id)}
                            className="inline-flex items-center gap-1 font-sans font-medium text-emerald-300 hover:text-emerald-200 underline underline-offset-4"
                          >
                            {post.category === 'event' ? 'Registration Form' : 'Open Google Form'}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <a
                          href={whatsappShareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-sans font-medium text-emerald-400 hover:text-emerald-300"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Share to WhatsApp
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Right Action Column */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    {isAdminView && summary && (
                      <div className="hidden sm:block">
                        <CompletionRing
                          percentage={summary.submissionRate}
                          size={44}
                          label={`${post.title} ${labels.doneLabel}`}
                        />
                      </div>
                    )}

                    {isAdminView ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenReceipts(post)}
                          aria-label={`View receipts for ${post.title}`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-100 bg-[#101C17] hover:bg-[#172821] border border-emerald-900/70 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Users className="w-3.5 h-3.5 text-emerald-400" />
                          {post.category === 'event' ? 'Registrations' : 'View Receipts'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditPost(post)}
                          aria-label={`Edit ${post.title}`}
                          className="p-2 text-zinc-400 hover:text-zinc-50 hover:bg-emerald-950/60 rounded-lg transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeletePost(post)}
                          aria-label={`Delete ${post.title}`}
                          className="p-2 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenStudentDetail(post)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          myReceipt?.status === 'submitted'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
                            : 'bg-emerald-400 text-[#04130D] hover:bg-emerald-300'
                        }`}
                      >
                        {myReceipt?.status === 'submitted' ? labels.studentDone : labels.studentTodo}
                      </button>
                    )}
                  </div>
                </div>

                {/* Engagement Receipt Summary Bar */}
                {isAdminView && summary ? (
                  <div className="pt-3 border-t border-emerald-950/70 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {summary.submittedCount} {labels.doneLabel}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                          <Eye className="w-3.5 h-3.5" />
                          {summary.seenOnlyCount} {labels.seenOnlyLabel}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-zinc-500">
                          <Clock className="w-3.5 h-3.5" />
                          {summary.notSeenCount} Not Seen
                        </span>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-zinc-400">
                        {summary.seenTotalCount}/{summary.totalStudents} seen · {summary.submissionRate}% {labels.doneLabel.toLowerCase()}
                      </span>
                    </div>

                    <div
                      className="h-1.5 w-full bg-[#12211B] rounded-md overflow-hidden flex"
                      aria-hidden="true"
                    >
                      <div
                        className="bg-emerald-400 h-full transition-all"
                        style={{ width: `${submittedPct}%` }}
                      />
                      <div
                        className="bg-amber-500 h-full transition-all"
                        style={{ width: `${seenOnlyPct}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-emerald-950/70 flex items-center justify-between text-xs">
                    {myReceipt?.status === 'submitted' ? (
                      <span className="inline-flex flex-wrap items-center gap-1.5 text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Confirmed ({labels.doneLabel})
                        {myReceipt.syncedFromDrive ? ' · Synced by Mentor/Rep' : ''}
                        {myReceipt.submittedByFriend && myReceipt.verificationStatus === 'pending'
                          ? ' · Submitted by Friend · Awaiting Mentor Approval'
                          : ''}
                        {myReceipt.verificationStatus === 'approved' && !myReceipt.syncedFromDrive
                          ? myReceipt.submittedByFriend
                            ? ' · Friend Submission Approved'
                            : ' · Proof Approved'
                          : ''}
                        {myReceipt.verificationStatus === 'rejected' ? (
                          <span className="inline-flex items-center gap-1 text-rose-400 ml-1">
                            · <AlertTriangle className="w-3 h-3" /> Re-upload Requested
                          </span>
                        ) : null}
                        {myReceipt.verificationFileName ? ` (${myReceipt.verificationFileName})` : ''}
                        {myReceipt.friendSubmissionNote
                          ? ` · Friend Note: "${myReceipt.friendSubmissionNote}"`
                          : ''}
                        {myReceipt.submissionNote ? ` · "${myReceipt.submissionNote}"` : ''}
                      </span>
                    ) : myReceipt?.status === 'seen' ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                        <Eye className="w-3.5 h-3.5" />
                        Seen · {post.uploadedByMentorOrRep ? 'Awaiting Drive/Sheet PDF sync or proof upload' : post.category === 'form' ? 'Open form & upload proof to confirm' : post.category === 'event' ? 'Not registered yet' : post.requireVerification ? 'Pending verification upload' : post.requiresSubmission ? 'Pending submission' : 'Pending acknowledgement'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-zinc-500">
                        <Clock className="w-3.5 h-3.5" />
                        Unopened — click to read and confirm
                      </span>
                    )}
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      <ConfirmDialogModal
        isOpen={Boolean(pendingDeletePost)}
        title="Delete Post?"
        message={
          pendingDeletePost
            ? `Are you sure you want to delete "${pendingDeletePost.title}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Yes, Delete"
        confirming={deletingPost}
        onCancel={() => {
          if (!deletingPost) setPendingDeletePost(null);
        }}
        onConfirm={async () => {
          if (!pendingDeletePost) return;
          setDeletingPost(true);
          try {
            await onDeletePost(pendingDeletePost.id);
            setPendingDeletePost(null);
          } finally {
            setDeletingPost(false);
          }
        }}
      />
    </section>
  );
};

