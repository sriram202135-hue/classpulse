import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FolderSync,
  Lock,
  MapPin,
  Maximize2,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { ClassPost, PostReceipt } from '../types/classHub';
import {
  evaluateSubmissionReadiness,
  hasOpenedFormLink,
  markFormLinkOpened,
} from '../utils/formProgress';
import { processVerificationFile } from '../utils/imageCompress';
import { BLUEPRINT_LIMITS, validateSubmissionReceipt } from '../utils/validation';

interface PostDetailModalProps {
  post: ClassPost | null;
  myReceipt?: PostReceipt;
  onMarkSeen: (postId: string) => Promise<void>;
  onSubmitReceipt: (
    postId: string,
    note: string,
    verification?: {
      fileName: string;
      fileUrl: string;
      formOpened?: boolean;
      submittedByFriend?: boolean;
      friendSubmissionNote?: string;
    },
  ) => Promise<void>;
  onPreviewImage: (imageUrl: string, caption: string) => void;
  onClose: () => void;
  onNotify: (message: string) => void;
}

function formatSubmissionError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message.trim();
  if (msg.startsWith('{')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          return 'Permission denied saving your receipt. Please refresh or re-sign in and try again.';
        }
        return parsed.error;
      }
    } catch {
      // Ignore JSON parse fallback
    }
  }
  return msg || fallback;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  post,
  myReceipt,
  onMarkSeen,
  onSubmitReceipt,
  onPreviewImage,
  onClose,
  onNotify,
}) => {
  const [note, setNote] = useState('');
  const [verificationFileName, setVerificationFileName] = useState('');
  const [verificationFileUrl, setVerificationFileUrl] = useState('');
  const [formOpened, setFormOpened] = useState(false);
  const [submittedByFriend, setSubmittedByFriend] = useState(false);
  const [friendSubmissionNote, setFriendSubmissionNote] = useState('');
  const [uploadingVerification, setUploadingVerification] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activePostIdRef = useRef<string | null>(null);
  const hasLocalDraftRef = useRef(false);
  const markedSeenPostIdsRef = useRef<Set<string>>(new Set());

  const postId = post?.id ?? null;

  useEffect(() => {
    if (!postId) {
      activePostIdRef.current = null;
      hasLocalDraftRef.current = false;
      setNote('');
      setVerificationFileName('');
      setVerificationFileUrl('');
      setFormOpened(false);
      setSubmittedByFriend(false);
      setFriendSubmissionNote('');
      setUploadingVerification(false);
      setVerificationError(null);
      setSubmitting(false);
      return;
    }

    const isNewPostOpened = activePostIdRef.current !== postId;
    if (isNewPostOpened) {
      activePostIdRef.current = postId;
      hasLocalDraftRef.current = false;
      setNote(myReceipt?.submissionNote || '');
      setVerificationFileName(myReceipt?.verificationFileName || '');
      setVerificationFileUrl(myReceipt?.verificationFileUrl || '');
      setFormOpened(hasOpenedFormLink(postId) || myReceipt?.status === 'submitted');
      setSubmittedByFriend(Boolean(myReceipt?.submittedByFriend));
      setFriendSubmissionNote(myReceipt?.friendSubmissionNote || '');
      setUploadingVerification(false);
      setVerificationError(null);
      setSubmitting(false);
    } else if (!hasLocalDraftRef.current && myReceipt) {
      // Hydrate from incoming receipt only when user has not staged local edits/uploads
      setNote(myReceipt.submissionNote || '');
      setVerificationFileName(myReceipt.verificationFileName || '');
      setVerificationFileUrl(myReceipt.verificationFileUrl || '');
      setSubmittedByFriend(Boolean(myReceipt.submittedByFriend));
      setFriendSubmissionNote(myReceipt.friendSubmissionNote || '');
      if (myReceipt.status === 'submitted') {
        setFormOpened(true);
      }
    }

    if (!myReceipt && !markedSeenPostIdsRef.current.has(postId)) {
      markedSeenPostIdsRef.current.add(postId);
      void onMarkSeen(postId);
    }
  }, [postId, myReceipt, onMarkSeen]);

  if (!post) return null;

  const isSubmitted = myReceipt?.status === 'submitted';
  const isMentorSync = Boolean(post.uploadedByMentorOrRep);
  const isSyncedFromDrive = Boolean(myReceipt?.syncedFromDrive);
  const readiness = evaluateSubmissionReadiness({
    category: post.category,
    formUrl: post.formUrl,
    formOpened,
    requireVerification: post.requireVerification,
    uploadedByMentorOrRep: isMentorSync,
    syncedFromDrive: isSyncedFromDrive,
    verificationFileName,
    verificationFileUrl,
    submittedByFriend,
    friendSubmissionNote,
    isAlreadySubmitted: isSubmitted,
  });

  const showVerificationUpload =
    !isSyncedFromDrive &&
    (readiness.needsProofOrFriendNote ||
      Boolean(verificationFileUrl) ||
      submittedByFriend);
  const isImageProof = verificationFileUrl.startsWith('data:image/');
  const reviewStatus =
    myReceipt?.verificationStatus ||
    (verificationFileUrl || myReceipt?.submittedByFriend ? 'pending' : 'none');

  const categoryLabel =
    post.category === 'task'
      ? 'Task Reminder'
      : post.category === 'form'
        ? 'Google Form'
        : post.category === 'event'
          ? 'Class Event'
          : 'Important Notice';

  const doneWord =
    post.category === 'form'
      ? 'Form Completed'
      : post.category === 'event'
        ? 'Registered'
        : post.requiresSubmission
          ? 'Submitted'
          : 'Acknowledged';

  const actionButtonLabel = isSubmitted
    ? 'Update Submission'
    : post.category === 'form'
      ? 'Mark Form Completed'
      : post.category === 'event'
        ? 'Confirm Registration'
        : post.requiresSubmission
          ? 'Mark Submitted'
          : 'Acknowledge';

  const handleOpenFormLink = () => {
    markFormLinkOpened(post.id);
    setFormOpened(true);
    setVerificationError(null);
  };

  const handleVerificationFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingVerification(true);
    setVerificationError(null);
    try {
      const processed = await processVerificationFile(file);
      hasLocalDraftRef.current = true;
      setVerificationFileName(processed.fileName);
      setVerificationFileUrl(processed.fileUrl);
    } catch (err) {
      setVerificationError(
        formatSubmissionError(err, 'Unable to process verification file.'),
      );
    } finally {
      setUploadingVerification(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingVerification || submitting) return;

    const check = validateSubmissionReceipt({
      category: post.category,
      formUrl: post.formUrl,
      formOpened,
      isAlreadySubmitted: isSubmitted,
      requireVerification: post.requireVerification,
      uploadedByMentorOrRep: isMentorSync,
      syncedFromDrive: isSyncedFromDrive,
      verificationFileName,
      verificationFileUrl,
      submittedByFriend,
      friendSubmissionNote,
      submissionNote: note,
    });
    if (!check.valid) {
      setVerificationError(
        check.errors.formOpened ||
          check.errors.friendSubmissionNote ||
          check.errors.verification ||
          check.errors.submissionNote ||
          'Please complete the required steps first.',
      );
      return;
    }

    setVerificationError(null);
    setSubmitting(true);
    try {
      await onSubmitReceipt(post.id, note, {
        fileName: verificationFileName,
        fileUrl: verificationFileUrl,
        formOpened,
        submittedByFriend,
        friendSubmissionNote,
      });
      hasLocalDraftRef.current = false;
      onNotify(
        submittedByFriend && !verificationFileUrl
          ? 'Friend submission note sent to your Mentor / Class Rep for direct approval.'
          : post.category === 'form'
            ? 'Google Form completion & proof recorded for your Class Reps & Mentors.'
            : post.category === 'event'
              ? 'Event registration confirmed and recorded.'
              : post.requiresSubmission
                ? verificationFileUrl
                  ? 'Task submission & verification uploaded.'
                  : 'Marked as submitted and recorded.'
                : 'Acknowledged and recorded.',
      );
    } catch (err) {
      setVerificationError(
        formatSubmissionError(err, 'Unable to save submission receipt.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${post.title}`}
    >
      <div className="w-full max-w-xl bg-[#0A110E] border border-emerald-950/80 rounded-xl overflow-hidden max-h-[92vh] flex flex-col shadow-2xl">
        <div className="px-6 py-5 border-b border-emerald-950/75 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="text-xs text-zinc-400">
              {categoryLabel}
              {post.subject ? ` · ${post.subject}` : ''}
              {` · Posted by ${post.authorName} (${post.authorRole})`}
            </div>
            <h2 className="text-lg font-semibold text-zinc-50 mt-1">{post.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close announcement details"
            className="p-2 text-zinc-400 hover:text-zinc-50 hover:bg-emerald-950/60 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
          noValidate
        >
          <div className="p-6 space-y-5 overflow-y-auto flex-1">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-zinc-300">
              {post.dueOrEventAt && <span>Schedule: {post.dueOrEventAt}</span>}
              {post.venue && (
                <span className="inline-flex items-center gap-1 font-sans">
                  <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                  {post.venue}
                </span>
              )}
            </div>

            {post.imageUrl && (
              <button
                type="button"
                onClick={() => onPreviewImage(post.imageUrl, post.title)}
                className="group relative block w-full rounded-xl overflow-hidden border border-emerald-950/75 bg-[#050A08] text-left"
              >
                <img
                  src={post.imageUrl}
                  alt={post.title}
                  className="w-full max-h-60 object-cover group-hover:opacity-90 transition-opacity"
                />
                <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-black/80 text-zinc-100 border border-emerald-900/70 rounded-md">
                  <Maximize2 className="w-3 h-3 text-emerald-400" />
                  View Full Image
                </span>
              </button>
            )}

            <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">
              {post.description || 'No additional instructions provided.'}
            </p>

            {post.formUrl && (
              <div
                className={`p-4 bg-[#050A08] border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  readiness.formOpenedSatisfied
                    ? 'border-emerald-500/40'
                    : 'border-amber-500/40'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-200">
                    <span>
                      {post.category === 'event' ? 'Event Registration Form' : 'Official Google Form Link'}
                    </span>
                    {readiness.formOpenedSatisfied ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Form Opened
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-amber-400">
                        Step 1 · Open form before submitting
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-mono text-zinc-500 truncate mt-0.5">
                    {post.formUrl}
                  </div>
                </div>
                <a
                  href={post.formUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleOpenFormLink}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Open Form
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {isMentorSync && (
              <div className="p-4 bg-emerald-500/8 border border-emerald-500/30 rounded-xl space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-300">
                  <FolderSync className="w-4 h-4 shrink-0" />
                  <span>{post.uploadedByLabel || 'Uploaded by Mentor / Rep'}</span>
                  {isSyncedFromDrive && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified in Drive / Form Sheet
                    </span>
                  )}
                  {post.collegeAccessOnly && (
                    <span className="text-[11px] font-normal text-zinc-300">
                      · College Google mail access only
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {isSyncedFromDrive
                    ? 'Your uploaded PDF/file has been verified directly from the Mentor / Rep Google Drive folder or Form Response Sheet.'
                    : 'Your Mentor or Class Rep checks PDF uploads via Google Drive / Form Sheet sync. Until Drive/Sheet sync verifies your upload, Mark Completed stays locked unless you attach your PDF / confirmation screenshot or leave a friend-submission note below.'}
                </p>
              </div>
            )}

            <div className="pt-4 border-t border-emerald-950/75 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm font-medium text-zinc-100">Your Receipt Status</div>
                <div className="flex flex-wrap items-center gap-3">
                  {reviewStatus === 'approved' && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Approved by Mentor / Rep
                    </span>
                  )}
                  {reviewStatus === 'pending' && myReceipt?.submittedByFriend && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300">
                      <UserCheck className="w-3.5 h-3.5" />
                      Friend Submission · Awaiting Mentor Approval
                    </span>
                  )}
                  {reviewStatus === 'rejected' && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Re-upload Requested
                    </span>
                  )}
                  {isSubmitted ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      {doneWord}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                      <Eye className="w-4 h-4" />
                      Seen · Pending Confirmation
                    </span>
                  )}
                </div>
              </div>

              {reviewStatus === 'rejected' && myReceipt?.verificationReviewNote && (
                <div className="p-3 bg-rose-950/40 border border-rose-700/50 rounded-lg text-xs text-rose-200">
                  <span className="font-semibold">Admin Review Note:</span>{' '}
                  {myReceipt.verificationReviewNote}
                </div>
              )}

              {/* Verification Upload & Friend-Submission Area */}
              {showVerificationUpload && (
                <div className="p-4 bg-[#050A08] border border-emerald-900/60 rounded-xl space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                      <div className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                          Upload Verification{' '}
                          <span
                            className={
                              readiness.needsProofOrFriendNote
                                ? 'text-emerald-300'
                                : 'text-zinc-400 font-normal'
                            }
                          >
                            {readiness.needsProofOrFriendNote
                              ? '(Required unless submitted by a friend)'
                              : '(Optional)'}
                          </span>
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Attach a submission screenshot (PNG, JPG, WebP) or confirmation PDF (&le; 180 KB) for your Class Reps &amp; Mentors.
                      </p>
                    </div>

                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0 w-fit">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingVerification
                        ? 'Processing...'
                        : verificationFileUrl
                          ? 'Replace File'
                          : 'Upload Verification'}
                      <input
                        id="student-verification-file"
                        type="file"
                        accept="image/*,.pdf,application/pdf"
                        onChange={(e) => void handleVerificationFileChange(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {verificationFileUrl && (
                    <div className="flex items-center justify-between gap-3 p-2.5 bg-[#0A110E] border border-emerald-900/70 rounded-lg">
                      <div className="flex items-center gap-3 min-w-0">
                        {isImageProof ? (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewImage(
                                verificationFileUrl,
                                `${post.title} · ${verificationFileName}`,
                              )
                            }
                            className="w-14 h-11 rounded overflow-hidden border border-emerald-900/70 bg-[#040807] shrink-0"
                          >
                            <img
                              src={verificationFileUrl}
                              alt={`Verification preview: ${verificationFileName}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ) : (
                          <div className="w-10 h-10 rounded bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
                            <FileCheck2 className="w-4 h-4 text-emerald-400" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-emerald-300 truncate">
                            {verificationFileName}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {isImageProof ? 'Image screenshot ready' : 'PDF verification attached'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isImageProof && (
                          <a
                            href={verificationFileUrl}
                            download={verificationFileName || 'verification.pdf'}
                            className="p-1.5 text-zinc-300 hover:text-emerald-300 hover:bg-emerald-950/60 rounded-lg transition-colors"
                            aria-label="Download attached PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            hasLocalDraftRef.current = true;
                            setVerificationFileName('');
                            setVerificationFileUrl('');
                          }}
                          aria-label="Remove verification file"
                          className="p-1.5 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Friend / Classmate Proxy Submission Option */}
                  <div className="pt-3 border-t border-emerald-950/75 space-y-2.5">
                    <label
                      htmlFor="submitted-by-friend-checkbox"
                      className="flex items-start gap-2.5 text-xs text-zinc-200 cursor-pointer select-none"
                    >
                      <input
                        id="submitted-by-friend-checkbox"
                        type="checkbox"
                        checked={submittedByFriend}
                        onChange={(e) => {
                          hasLocalDraftRef.current = true;
                          setSubmittedByFriend(e.target.checked);
                          setVerificationError(null);
                        }}
                        className="mt-0.5 rounded border-emerald-800 bg-[#060B09] text-emerald-400 focus:ring-emerald-400"
                      />
                      <span>
                        <span className="font-medium text-zinc-100">
                          My friend / classmate submitted this for me
                        </span>
                        <span className="block text-[11px] text-zinc-400 mt-0.5">
                          Leave a note with their name &amp; roll number so your Mentor or Class Rep can verify and approve directly without a file upload.
                        </span>
                      </span>
                    </label>

                    {submittedByFriend && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="friend-submission-note"
                          className="block text-xs font-medium text-emerald-300"
                        >
                          Message for Mentor / Class Rep (Friend&apos;s Name, Roll No. &amp; Reason)
                        </label>
                        <textarea
                          id="friend-submission-note"
                          rows={2}
                          maxLength={BLUEPRINT_LIMITS.friendSubmissionNoteMax}
                          value={friendSubmissionNote}
                          onChange={(e) => {
                            hasLocalDraftRef.current = true;
                            setFriendSubmissionNote(e.target.value);
                            setVerificationError(null);
                          }}
                          placeholder="e.g., Submitted by Diya Nair (CS26B02) while I was in lab duty — please approve."
                          className="w-full px-3 py-2 text-xs bg-[#0A110E] border border-emerald-800/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                        />
                        <div className="flex items-center justify-between text-[11px] text-zinc-500">
                          <span>
                            {friendSubmissionNote.trim().length < BLUEPRINT_LIMITS.friendSubmissionNoteMin
                              ? `Enter at least ${BLUEPRINT_LIMITS.friendSubmissionNoteMin} characters`
                              : 'Ready for direct Mentor / Class Rep approval'}
                          </span>
                          <span className="font-mono tabular-nums">
                            {friendSubmissionNote.length}/{BLUEPRINT_LIMITS.friendSubmissionNoteMax}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="student-submission-note"
                  className="block text-xs font-medium text-zinc-300 mb-1.5"
                >
                  {post.category === 'event'
                    ? 'Team Name or Registration ID (optional)'
                    : post.category === 'form'
                      ? 'Confirmation Note (optional)'
                      : 'Submission Note or Reference Link (optional)'}
                </label>
                <input
                  id="student-submission-note"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.submissionNoteMax}
                  value={note}
                  onChange={(e) => {
                    hasLocalDraftRef.current = true;
                    setNote(e.target.value);
                  }}
                  placeholder={
                    post.category === 'event'
                      ? 'e.g., Registered · Team Alpha'
                      : 'e.g., Filled response #24 or Portal reference ID'
                  }
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-emerald-950/75 bg-[#070D0A] shrink-0 space-y-2.5">
            {!readiness.canSubmit && !verificationError && (
              <div className="flex items-start gap-2 text-xs text-amber-300">
                <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>
                  Required before submitting: {readiness.missingSteps.join(' · ')}
                </span>
              </div>
            )}
            {verificationError && (
              <p role="alert" className="text-xs text-rose-400 font-medium">
                {verificationError}
              </p>
            )}
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-zinc-300 bg-[#060B09] border border-emerald-950/80 hover:bg-emerald-950/50 rounded-lg transition-colors whitespace-nowrap"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={!readiness.canSubmit || submitting || uploadingVerification}
                className="px-4 py-2 text-sm font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
              >
                {uploadingVerification
                  ? 'Processing File...'
                  : submitting
                    ? 'Submitting...'
                    : actionButtonLabel}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};


