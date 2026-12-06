import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileCheck2,
  FolderSync,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ClassPost,
  EngagementState,
  PostEngagementSummary,
} from '../types/classHub';
import { formatReminderMessage } from '../utils/classAnalytics';
import { buildWhatsAppShareUrl } from '../utils/whatsappParser';

interface ReceiptDrawerProps {
  post: ClassPost | null;
  summary: PostEngagementSummary | null;
  workspaceEmail?: string | null;
  onSyncWorkspace?: (postId: string) => Promise<{
    matchedCount: number;
    sourceLabel: string;
    totalScanned: number;
    skippedWithoutFileNames?: string[];
  }>;
  onConnectCollegeAccount?: () => Promise<{ email: string }>;
  onReviewVerification?: (
    postId: string,
    studentUid: string,
    decision: 'approved' | 'rejected',
    note: string,
  ) => Promise<void>;
  onPushPending?: (postId: string) => Promise<{ sent: number; totalSubscribers: number; isPreview: boolean }>;
  onPreviewImage: (imageUrl: string, caption: string) => void;
  onClose: () => void;
  onNotify: (message: string) => void;
}

type FilterTab = 'all' | EngagementState;

function formatShortTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ReceiptDrawer: React.FC<ReceiptDrawerProps> = ({
  post,
  summary,
  workspaceEmail,
  onSyncWorkspace,
  onConnectCollegeAccount,
  onReviewVerification,
  onPushPending,
  onPreviewImage,
  onClose,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [rejectTargetUid, setRejectTargetUid] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const filteredRows = useMemo(() => {
    if (!summary) return [];
    const q = search.trim().toLowerCase();
    return summary.rows.filter((row) => {
      if (activeTab !== 'all' && row.state !== activeTab) return false;
      if (!q) return true;
      return (
        row.studentName.toLowerCase().includes(q) ||
        row.rollNumber.toLowerCase().includes(q)
      );
    });
  }, [summary, activeTab, search]);

  if (!post || !summary) return null;

  const doneLabel =
    post.category === 'form'
      ? 'Completed Form'
      : post.category === 'event'
        ? 'Registered'
        : post.requiresSubmission
          ? 'Submitted'
          : 'Acknowledged';

  const seenOnlyLabel =
    post.category === 'form'
      ? 'Seen (Not Filled)'
      : post.category === 'event'
        ? 'Seen (Not Registered)'
        : 'Seen Only';

  const pendingRows = summary.rows.filter((r) => r.state !== 'submitted');
  const whatsappReminderUrl = buildWhatsAppShareUrl(post, pendingRows);

  const handleCopyReminder = async () => {
    const text = formatReminderMessage(post, summary.rows, true);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API may be restricted in headless contexts
    }
    const pendingTotal = summary.seenOnlyCount + summary.notSeenCount;
    onNotify(
      pendingTotal > 0
        ? `Reminder list copied for ${pendingTotal} pending students.`
        : 'All students have already completed this item.',
    );
  };

  const handleSyncDriveOrSheet = async () => {
    if (!onSyncWorkspace) return;
    setSyncing(true);
    try {
      const res = await onSyncWorkspace(post.id);
      const skipped = res.skippedWithoutFileNames || [];
      const skippedSuffix =
        skipped.length > 0
          ? ` Skipped ${skipped.length} without PDF/file upload (${skipped.slice(0, 3).join(', ')}${skipped.length > 3 ? '...' : ''}).`
          : '';
      onNotify(
        res.matchedCount > 0
          ? `Verified ${res.matchedCount} uploaded submission(s) from ${res.sourceLabel}.${skippedSuffix}`
          : skipped.length > 0
            ? `Checked ${res.totalScanned} entries in ${res.sourceLabel}: ${skipped.length} student(s) had no PDF/file attached (${skipped.slice(0, 3).join(', ')}).`
            : `Checked ${res.totalScanned} entries in ${res.sourceLabel} — no new uploaded files matched.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to sync Google Drive / Sheet.');
    } finally {
      setSyncing(false);
    }
  };

  const handleConnectCollege = async () => {
    if (!onConnectCollegeAccount) return;
    try {
      const res = await onConnectCollegeAccount();
      onNotify(`Connected college Google Workspace account (${res.email}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not connect college Google account.');
    }
  };

  const handlePushPending = async () => {
    if (!onPushPending) return;
    setPushing(true);
    try {
      const res = await onPushPending(post.id);
      if (res.isPreview) {
        onNotify('Instant reminder alert dispatched in preview mode.');
      } else {
        onNotify(
          res.totalSubscribers > 0
            ? `Background push sent to ${res.sent} subscribed device(s).`
            : 'No devices subscribed to background push yet — ask classmates to enable Alerts.',
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to send push alert.');
    } finally {
      setPushing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Engagement receipts for ${post.title}`}
    >
      <div className="w-full max-w-2xl bg-[#0A110E] h-full border-l border-emerald-950/80 flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-5 border-b border-emerald-950/75 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-medium text-zinc-400">
              {post.category === 'event'
                ? 'Event Registration Tracker'
                : post.category === 'form'
                  ? 'Google Form Completion Tracker'
                  : 'Receipt Analytics'}{' '}
              · {post.subject || 'Class Update'} · Posted by {post.authorName} ({post.authorRole})
            </div>
            <h2 className="text-lg font-semibold text-zinc-50 mt-1 truncate">
              {post.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt drawer"
            className="p-2 text-zinc-400 hover:text-zinc-50 hover:bg-emerald-950/60 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-4 divide-x divide-emerald-950/75 border-b border-emerald-950/75 bg-[#050A08]">
          <div className="px-4 py-3.5">
            <div className="text-xs text-zinc-400">Class Roster</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-zinc-50 mt-0.5">
              {summary.totalStudents}
            </div>
          </div>
          <div className="px-4 py-3.5">
            <div className="text-xs text-emerald-400 font-medium">{doneLabel}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-emerald-400 mt-0.5">
              {summary.submittedCount}
            </div>
          </div>
          <div className="px-4 py-3.5">
            <div className="text-xs text-amber-400 font-medium">{seenOnlyLabel}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-amber-400 mt-0.5">
              {summary.seenOnlyCount}
            </div>
          </div>
          <div className="px-4 py-3.5">
            <div className="text-xs text-zinc-400">Not Seen</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-zinc-200 mt-0.5">
              {summary.notSeenCount}
            </div>
          </div>
        </div>

        {/* Filter & Reminder Actions Toolbar */}
        <div className="px-6 py-4 border-b border-emerald-950/75 flex flex-col gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#050A08] border border-emerald-950/75 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'all', label: `All (${summary.totalStudents})` },
                { id: 'seen_only', label: `${seenOnlyLabel} (${summary.seenOnlyCount})` },
                { id: 'not_seen', label: `Not Seen (${summary.notSeenCount})` },
                { id: 'submitted', label: `${doneLabel} (${summary.submittedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-[#12211B] text-emerald-300 border border-emerald-500/25'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex-1 min-w-[200px]">
              <label htmlFor="receipt-search" className="sr-only">
                Filter students by name or roll number
              </label>
              <input
                id="receipt-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student name or roll number..."
                className="w-full px-3 py-1.5 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(post.syncSourceUrl || post.uploadedByMentorOrRep) && onSyncWorkspace && (
                <>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void handleSyncDriveOrSheet()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-300 bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/35 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <FolderSync className="w-3.5 h-3.5 shrink-0" />
                    {syncing ? 'Syncing...' : 'Sync Drive / Sheet'}
                  </button>

                  {onConnectCollegeAccount && (
                    <button
                      type="button"
                      onClick={() => void handleConnectCollege()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-zinc-200 bg-[#101C17] hover:bg-[#172821] border border-emerald-900/70 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {workspaceEmail ? `Account: ${workspaceEmail}` : 'Connect College Mail'}
                    </button>
                  )}
                </>
              )}

              {onPushPending && (
                <button
                  type="button"
                  disabled={pushing}
                  onClick={() => void handlePushPending()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-100 bg-[#101C17] hover:bg-[#172821] border border-emerald-900/70 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <BellRing className="w-3.5 h-3.5 text-emerald-400" />
                  {pushing ? 'Sending...' : 'Push Alert to Pending'}
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleCopyReminder()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-100 bg-[#101C17] hover:bg-[#172821] border border-emerald-900/70 rounded-lg transition-colors whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5 text-emerald-400" />
                Copy Reminder List
              </button>

              <a
                href={whatsappReminderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp Reminder
              </a>
            </div>
          </div>
        </div>

        {/* Student Table */}
        <div className="flex-1 overflow-y-auto">
          {filteredRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              No students match the selected filter.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#050A08] border-b border-emerald-950/75 text-xs font-medium text-zinc-400">
                <tr>
                  <th className="py-2.5 px-6">Student</th>
                  <th className="py-2.5 px-4">Roll No.</th>
                  <th className="py-2.5 px-4">Status &amp; Verification</th>
                  <th className="py-2.5 px-6 text-right">Last Activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-950/60 text-sm">
                {filteredRows.map((row) => {
                  const hasVerification = Boolean(row.verificationFileUrl);
                  const hasFriendSubmission = Boolean(
                    row.submittedByFriend || row.friendSubmissionNote,
                  );
                  const isImage = row.verificationFileUrl.startsWith('data:image/');

                  return (
                    <tr key={row.rosterId} className="hover:bg-emerald-950/20 transition-colors">
                      <td className="py-3 px-6">
                        <div className="font-medium text-zinc-100">{row.studentName}</div>
                        {row.submissionNote && (
                          <div className="text-xs text-zinc-400 mt-0.5 truncate max-w-xs">
                            Note: {row.submissionNote}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-zinc-400">
                        {row.rollNumber}
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-1.5">
                          {row.state === 'submitted' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              {doneLabel}
                            </span>
                          )}
                          {row.state === 'seen_only' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              {seenOnlyLabel}
                            </span>
                          )}
                          {row.state === 'not_seen' && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              Not Seen
                            </span>
                          )}

                          {row.syncedFromDrive && (
                            <div className="inline-flex items-center gap-1 text-[11px] text-emerald-300 font-medium block">
                              <FolderSync className="w-3 h-3 shrink-0" />
                              Synced via Drive / Sheet
                            </div>
                          )}

                          {(hasVerification || hasFriendSubmission) && (
                            <div className="space-y-1.5">
                              {hasFriendSubmission && (
                                <div className="p-2 bg-emerald-500/8 border border-emerald-500/25 rounded-lg space-y-1 max-w-xs">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                                      <UserCheck className="w-3 h-3 shrink-0" />
                                      Submitted by Friend
                                    </span>
                                    {!hasVerification &&
                                      row.verificationStatus === 'approved' &&
                                      !row.syncedFromDrive && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                                          <ShieldCheck className="w-3 h-3" />
                                          Approved
                                        </span>
                                      )}
                                    {!hasVerification && row.verificationStatus === 'rejected' && (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400">
                                        <AlertTriangle className="w-3 h-3" />
                                        Re-upload Requested
                                      </span>
                                    )}
                                  </div>
                                  {row.friendSubmissionNote && (
                                    <p className="text-[11px] text-zinc-200 leading-snug">
                                      &ldquo;{row.friendSubmissionNote}&rdquo;
                                    </p>
                                  )}
                                </div>
                              )}

                              {hasVerification && (
                                <div className="flex flex-wrap items-center gap-2">
                                  {isImage ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onPreviewImage(
                                          row.verificationFileUrl,
                                          `${row.studentName} (${row.rollNumber}) · ${row.verificationFileName || 'Verification'}`,
                                        )
                                      }
                                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 hover:text-emerald-200 underline underline-offset-4 whitespace-nowrap"
                                    >
                                      <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                                      View Verification
                                    </button>
                                  ) : row.verificationFileUrl.startsWith('http') ? (
                                    <a
                                      href={row.verificationFileUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 hover:text-emerald-200 underline underline-offset-4 whitespace-nowrap"
                                    >
                                      <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                                      {row.verificationFileName || 'Open Proof'}
                                    </a>
                                  ) : (
                                    <a
                                      href={row.verificationFileUrl}
                                      download={row.verificationFileName || 'verification.pdf'}
                                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 hover:text-emerald-200 underline underline-offset-4 whitespace-nowrap"
                                    >
                                      <Download className="w-3.5 h-3.5 shrink-0" />
                                      {row.verificationFileName || 'Download PDF'}
                                    </a>
                                  )}

                                  {row.verificationStatus === 'approved' && !row.syncedFromDrive && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                                      <ShieldCheck className="w-3 h-3" />
                                      Approved
                                    </span>
                                  )}
                                  {row.verificationStatus === 'rejected' && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400">
                                      <AlertTriangle className="w-3 h-3" />
                                      Re-upload Requested
                                    </span>
                                  )}
                                </div>
                              )}

                              {row.verificationReviewNote && (
                                <div className="text-[11px] text-rose-300">
                                  Note: {row.verificationReviewNote}
                                </div>
                              )}

                              {onReviewVerification && row.studentUid && !row.syncedFromDrive && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                  {row.verificationStatus !== 'approved' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void onReviewVerification(post.id, row.studentUid, 'approved', '');
                                        setRejectTargetUid(null);
                                        onNotify(`Verification approved for ${row.studentName}.`);
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-emerald-300 bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 rounded transition-colors whitespace-nowrap"
                                    >
                                      <ShieldCheck className="w-3 h-3" />
                                      Approve
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectTargetUid((prev) =>
                                        prev === row.studentUid ? null : row.studentUid,
                                      );
                                      setRejectNote(row.verificationReviewNote || '');
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded transition-colors whitespace-nowrap"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    Request Re-upload
                                  </button>
                                </div>
                              )}

                              {rejectTargetUid === row.studentUid && onReviewVerification && (
                                <div className="flex items-center gap-1.5 pt-1">
                                  <input
                                    type="text"
                                    value={rejectNote}
                                    onChange={(e) => setRejectNote(e.target.value)}
                                    placeholder="Reason (e.g., blurry screenshot)..."
                                    className="w-40 px-2 py-1 text-[11px] bg-[#060B09] border border-rose-800/60 rounded text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-400"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void onReviewVerification(
                                        post.id,
                                        row.studentUid,
                                        'rejected',
                                        rejectNote || 'Please upload a clearer verification file.',
                                      );
                                      setRejectTargetUid(null);
                                      setRejectNote('');
                                      onNotify(`Re-upload requested from ${row.studentName}.`);
                                    }}
                                    className="px-2 py-1 text-[11px] font-semibold bg-rose-500 text-white hover:bg-rose-400 rounded whitespace-nowrap"
                                  >
                                    Send
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-6 text-right font-mono tabular-nums text-xs text-zinc-400 whitespace-nowrap">
                        {row.state === 'submitted'
                          ? formatShortTime(row.submittedAt)
                          : row.state === 'seen_only'
                            ? formatShortTime(row.seenAt)
                            : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

