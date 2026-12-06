import React, { useEffect, useState } from 'react';
import { FolderSync, ImagePlus, Link2, MessageSquareText, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';
import { ClassPost, PostCategory, PostPriority, SyncSourceType } from '../types/classHub';
import { compressImageFileToDataUrl } from '../utils/imageCompress';
import { PostInput, validatePostInput } from '../utils/validation';
import { inferSyncSourceType } from '../utils/workspaceSync';
import { parseWhatsAppMessage } from '../utils/whatsappParser';

type SubmissionMode = 'simple' | 'verification' | 'mentor_sync' | 'notice_only';

interface PostComposerModalProps {
  isOpen: boolean;
  editingPost: ClassPost | null;
  defaultCategory?: PostCategory;
  onSave: (input: PostInput, editingPostId?: string) => Promise<void>;
  onClose: () => void;
}

export const PostComposerModal: React.FC<PostComposerModalProps> = ({
  isOpen,
  editingPost,
  defaultCategory = 'task',
  onSave,
  onClose,
}) => {
  const [category, setCategory] = useState<PostCategory>(defaultCategory);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [dueOrEventAt, setDueOrEventAt] = useState('');
  const [venue, setVenue] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [priority, setPriority] = useState<PostPriority>('normal');
  const [description, setDescription] = useState('');
  const [submissionMode, setSubmissionMode] = useState<SubmissionMode>(
    defaultCategory === 'notice'
      ? 'notice_only'
      : defaultCategory === 'task' || defaultCategory === 'form'
        ? 'verification'
        : 'simple',
  );
  const [uploadedByLabel, setUploadedByLabel] = useState('Uploaded by Mentor / Rep');
  const [syncSourceUrl, setSyncSourceUrl] = useState('');
  const [collegeAccessOnly, setCollegeAccessOnly] = useState(true);
  const [pinned, setPinned] = useState(false);

  const [showWhatsAppImport, setShowWhatsAppImport] = useState(false);
  const [whatsAppRaw, setWhatsAppRaw] = useState('');
  const [imageProcessing, setImageProcessing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingPost) {
      setCategory(editingPost.category);
      setTitle(editingPost.title);
      setSubject(editingPost.subject);
      setDueOrEventAt(editingPost.dueOrEventAt);
      setVenue(editingPost.venue);
      setFormUrl(editingPost.formUrl || '');
      setImageUrl(editingPost.imageUrl || '');
      setPriority(editingPost.priority);
      setDescription(editingPost.description);
      if (editingPost.uploadedByMentorOrRep) {
        setSubmissionMode('mentor_sync');
      } else if (!editingPost.requiresSubmission) {
        setSubmissionMode('notice_only');
      } else if (editingPost.requireVerification) {
        setSubmissionMode('verification');
      } else {
        setSubmissionMode('simple');
      }
      setUploadedByLabel(editingPost.uploadedByLabel || 'Uploaded by Mentor / Rep');
      setSyncSourceUrl(editingPost.syncSourceUrl || '');
      setCollegeAccessOnly(Boolean(editingPost.collegeAccessOnly));
      setPinned(editingPost.pinned);
    } else {
      setCategory(defaultCategory);
      setTitle('');
      setSubject('');
      setDueOrEventAt('');
      setVenue('');
      setFormUrl('');
      setImageUrl('');
      setPriority(defaultCategory === 'task' || defaultCategory === 'form' ? 'important' : 'normal');
      setDescription('');
      setSubmissionMode(
        defaultCategory === 'notice'
          ? 'notice_only'
          : defaultCategory === 'task' || defaultCategory === 'form'
            ? 'verification'
            : 'simple',
      );
      setUploadedByLabel('Uploaded by Mentor / Rep');
      setSyncSourceUrl('');
      setCollegeAccessOnly(true);
      setPinned(defaultCategory === 'notice');
    }
    setShowWhatsAppImport(false);
    setWhatsAppRaw('');
    setErrors({});
  }, [isOpen, editingPost, defaultCategory]);

  if (!isOpen) return null;

  const handleParseWhatsApp = () => {
    if (!whatsAppRaw.trim()) return;
    const parsed = parseWhatsAppMessage(whatsAppRaw);
    setCategory(parsed.category);
    setTitle(parsed.title);
    setDescription(parsed.description);
    setPriority(parsed.priority);
    if (parsed.dueOrEventAt) setDueOrEventAt(parsed.dueOrEventAt);
    if (parsed.venue) setVenue(parsed.venue);
    if (parsed.formUrl) setFormUrl(parsed.formUrl);
    setSubmissionMode(
      !parsed.requiresSubmission
        ? 'notice_only'
        : parsed.category === 'task' || parsed.category === 'form'
          ? 'verification'
          : 'simple',
    );
    setShowWhatsAppImport(false);
    setErrors({});
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageProcessing(true);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.imageUrl;
      return next;
    });
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setImageUrl(compressed);
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        imageUrl: err instanceof Error ? err.message : 'Unable to attach image.',
      }));
    } finally {
      setImageProcessing(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isMentorSync = submissionMode === 'mentor_sync';
    const inferredType: SyncSourceType = isMentorSync
      ? inferSyncSourceType(syncSourceUrl) || 'drive_folder'
      : 'none';
    const effectiveSyncType: SyncSourceType =
      isMentorSync && syncSourceUrl.trim()
        ? inferredType === 'none'
          ? 'drive_folder'
          : inferredType
        : 'none';

    const payload: PostInput = {
      category,
      title,
      description,
      priority,
      dueOrEventAt,
      venue,
      subject,
      imageUrl,
      formUrl,
      requiresSubmission: submissionMode !== 'notice_only',
      requireVerification: submissionMode === 'verification',
      uploadedByMentorOrRep: isMentorSync,
      uploadedByLabel: isMentorSync ? uploadedByLabel.trim() || 'Uploaded by Mentor / Rep' : '',
      syncSourceType: isMentorSync ? effectiveSyncType : 'none',
      syncSourceUrl: isMentorSync ? syncSourceUrl.trim() : '',
      collegeAccessOnly: isMentorSync ? collegeAccessOnly : false,
      pinned,
    };
    const check = validatePostInput(payload);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    setSaving(true);
    try {
      await onSave(payload, editingPost?.id);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Unable to save update.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={editingPost ? 'Edit class update' : 'Publish class update'}
    >
      <div className="w-full max-w-xl bg-[#0A110E] border border-emerald-950/80 rounded-xl overflow-hidden max-h-[92vh] flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-emerald-950/75 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-zinc-50">
            {editingPost ? 'Edit Class Update' : 'Publish Class Update'}
          </h2>
          <div className="flex items-center gap-2">
            {!editingPost && (
              <button
                type="button"
                onClick={() => setShowWhatsAppImport((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  showWhatsAppImport
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-[#060B09] text-zinc-200 border-emerald-950/80 hover:bg-emerald-950/50'
                }`}
              >
                <MessageSquareText className="w-3.5 h-3.5 text-emerald-400" />
                Paste from WhatsApp
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close post composer"
              className="p-2 text-zinc-400 hover:text-zinc-50 hover:bg-emerald-950/60 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto" noValidate>
          {errors.form && (
            <div className="p-3 text-xs text-rose-300 bg-rose-950/50 border border-rose-800/60 rounded-lg">
              {errors.form}
            </div>
          )}

          {/* WhatsApp Smart Import Drawer */}
          {showWhatsAppImport && (
            <div className="p-4 bg-[#050A08] border border-emerald-500/30 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-emerald-300 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Paste forwarded WhatsApp message
                </span>
                <span className="text-[11px] text-zinc-500">
                  Extracts title, category, schedule, venue &amp; Google Form link
                </span>
              </div>
              <textarea
                rows={4}
                value={whatsAppRaw}
                onChange={(e) => setWhatsAppRaw(e.target.value)}
                placeholder={'Example:\n*Urgent Placement Google Form*\nDue: Fri, Nov 27 · 18:00\nFill here: https://docs.google.com/forms/d/e/...'}
                className="w-full px-3 py-2 text-xs bg-[#0D1612] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowWhatsAppImport(false)}
                  className="px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleParseWhatsApp}
                  className="px-3.5 py-1.5 text-xs font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors"
                >
                  Auto-Fill Fields
                </button>
              </div>
            </div>
          )}

          <div>
            <span className="block text-xs font-medium text-zinc-300 mb-1.5">Category</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#050A08] border border-emerald-950/75 rounded-lg">
              {(
                [
                  { id: 'task', label: 'Task Reminder' },
                  { id: 'form', label: 'Google Form' },
                  { id: 'event', label: 'Event Detail' },
                  { id: 'notice', label: 'Important Info' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setCategory(item.id);
                    if (!editingPost) {
                      setSubmissionMode(
                        item.id === 'notice'
                          ? 'notice_only'
                          : item.id === 'task' || item.id === 'form'
                            ? 'verification'
                            : 'simple',
                      );
                    }
                  }}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    category === item.id
                      ? 'bg-[#12211B] text-emerald-300 border border-emerald-500/30'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="post-title" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Title
            </label>
            <input
              id="post-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Operating Systems Lab Record #4"
              className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
            />
            {errors.title && <p className="text-xs text-rose-400 mt-1">{errors.title}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="post-subject" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Subject or Tag
              </label>
              <input
                id="post-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Operating Systems"
                className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label htmlFor="post-priority" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Priority
              </label>
              <select
                id="post-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PostPriority)}
                className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
              >
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="post-schedule" className="block text-xs font-medium text-zinc-300 mb-1.5">
                {category === 'task' || category === 'form' ? 'Due Date & Time' : 'Date & Time'}
              </label>
              <input
                id="post-schedule"
                type="text"
                value={dueOrEventAt}
                onChange={(e) => setDueOrEventAt(e.target.value)}
                placeholder="e.g., Thu, Nov 26 · 17:00"
                className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
              />
              {errors.dueOrEventAt && (
                <p className="text-xs text-rose-400 mt-1">{errors.dueOrEventAt}</p>
              )}
            </div>

            <div>
              <label htmlFor="post-venue" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Venue or Location {category === 'event' ? '(required)' : '(optional)'}
              </label>
              <input
                id="post-venue"
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="e.g., Main Auditorium · Block C"
                className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
              />
              {errors.venue && <p className="text-xs text-rose-400 mt-1">{errors.venue}</p>}
            </div>
          </div>

          {/* Google Form / Registration Link */}
          <div>
            <label htmlFor="post-form-url" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Google Form or Registration URL{' '}
              {category === 'form' ? '(required)' : '(optional)'}
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
              <input
                id="post-form-url"
                type="url"
                value={formUrl}
                onChange={(e) => setFormUrl(e.target.value)}
                placeholder="https://docs.google.com/forms/d/e/..."
                className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
              />
            </div>
            {errors.formUrl && <p className="text-xs text-rose-400 mt-1">{errors.formUrl}</p>}
          </div>

          <div>
            <label htmlFor="post-description" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Details &amp; Instructions
            </label>
            <textarea
              id="post-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write clear instructions for your classmates..."
              className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
            />
          </div>

          {/* Image Attachment Uploader */}
          <div className="p-3.5 bg-[#050A08] border border-emerald-950/75 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-zinc-200">
                  Image Attachment (Poster, Notice Photo, or Task Sheet)
                </div>
                <div className="text-[11px] text-zinc-500">
                  Automatically compressed so it syncs fast for everyone
                </div>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-100 bg-[#101C17] hover:bg-[#172821] border border-emerald-900/70 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0">
                <ImagePlus className="w-3.5 h-3.5 text-emerald-400" />
                {imageProcessing ? 'Processing...' : imageUrl ? 'Replace Image' : 'Attach Image'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleImageChange(e)}
                  className="sr-only"
                />
              </label>
            </div>

            {errors.imageUrl && <p className="text-xs text-rose-400">{errors.imageUrl}</p>}

            {imageUrl && (
              <div className="relative w-fit">
                <img
                  src={imageUrl}
                  alt="Attached preview"
                  className="h-28 w-auto rounded-lg border border-emerald-900/70 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  aria-label="Remove attached image"
                  className="absolute -top-2 -right-2 p-1.5 bg-[#0A110E] text-zinc-200 hover:text-rose-400 border border-emerald-900/80 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Submission & Verification Mode */}
          <div className="space-y-3 pt-1">
            <div>
              <span className="block text-xs font-medium text-zinc-300 mb-1.5">
                Submission &amp; Sync Mode
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'simple',
                      title: 'Simple Confirmation Button',
                      desc: 'Students tap one button to confirm — no file upload needed.',
                    },
                    {
                      id: 'verification',
                      title: 'Require Verification Upload',
                      desc: 'Students must upload a screenshot or PDF proof before submitting.',
                    },
                    {
                      id: 'mentor_sync',
                      title: 'Mentor / Rep Drive or Sheet Sync',
                      desc: 'Verifies uploaded PDFs/files via Drive or Sheet sync — students stay locked unless verified or proof uploaded.',
                    },
                    {
                      id: 'notice_only',
                      title: 'Notice / Read Acknowledgement',
                      desc: 'Read-only broadcast with simple Seen / Acknowledged tracking.',
                    },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setSubmissionMode(mode.id)}
                    className={`text-left p-3 rounded-xl border transition-colors ${
                      submissionMode === mode.id
                        ? 'bg-emerald-500/10 border-emerald-500/45 text-zinc-50'
                        : 'bg-[#050A08] border-emerald-950/75 text-zinc-300 hover:border-emerald-900'
                    }`}
                  >
                    <div className="text-xs font-semibold text-zinc-100">{mode.title}</div>
                    <div className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                      {mode.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {submissionMode === 'mentor_sync' && (
              <div className="p-4 bg-[#050A08] border border-emerald-500/35 rounded-xl space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <FolderSync className="w-4 h-4 shrink-0" />
                  <span>Mentor / Rep Google Drive or Sheet Auto-Sync</span>
                </div>

                <div>
                  <label
                    htmlFor="post-uploaded-by-label"
                    className="block text-xs font-medium text-zinc-300 mb-1"
                  >
                    Uploaded / Managed By (Mentor or Rep Label)
                  </label>
                  <input
                    id="post-uploaded-by-label"
                    type="text"
                    value={uploadedByLabel}
                    onChange={(e) => setUploadedByLabel(e.target.value)}
                    placeholder="e.g., Uploaded by Class Mentor or Class Rep"
                    className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                  />
                  {errors.uploadedByLabel && (
                    <p className="text-xs text-rose-400 mt-1">{errors.uploadedByLabel}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="post-sync-url"
                    className="block text-xs font-medium text-zinc-300 mb-1"
                  >
                    Google Drive Folder URL or Google Form Response Sheet URL (optional)
                  </label>
                  <input
                    id="post-sync-url"
                    type="url"
                    value={syncSourceUrl}
                    onChange={(e) => setSyncSourceUrl(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/... or https://docs.google.com/spreadsheets/d/..."
                    className="w-full px-3 py-2 text-sm font-mono bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                  />
                  <p className="text-[11px] text-zinc-400 mt-1">
                    For Google Forms with PDF uploads, paste the Form&apos;s linked Google Sheet URL (Responses &rarr; Link to Sheets) or Drive uploads folder URL — Sync checks for an uploaded file before marking Submitted.
                  </p>
                  {errors.syncSourceUrl && (
                    <p className="text-xs text-rose-400 mt-1">{errors.syncSourceUrl}</p>
                  )}
                </div>

                <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={collegeAccessOnly}
                    onChange={(e) => setCollegeAccessOnly(e.target.checked)}
                    className="rounded border-emerald-800 bg-[#060B09] text-emerald-400 focus:ring-emerald-400"
                  />
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>College Google mail access only (sync using college account)</span>
                </label>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="rounded border-emerald-800 bg-[#060B09] text-emerald-400 focus:ring-emerald-400"
              />
              Pin to Overview
            </label>
          </div>

          <div className="pt-4 border-t border-emerald-950/75 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-zinc-300 bg-[#060B09] border border-emerald-950/80 hover:bg-emerald-950/50 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || imageProcessing}
              className="px-4 py-2 text-sm font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {saving ? 'Saving...' : editingPost ? 'Save Changes' : 'Publish Update'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
