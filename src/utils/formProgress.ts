export const OPENED_FORMS_STORAGE_KEY = 'classpulse_opened_forms_v1';

export function getOpenedFormIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OPENED_FORMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function hasOpenedFormLink(postId: string): boolean {
  if (!postId) return false;
  return getOpenedFormIds().includes(postId);
}

export function markFormLinkOpened(postId: string): void {
  if (typeof window === 'undefined' || !postId) return;
  try {
    const existing = getOpenedFormIds();
    if (existing.includes(postId)) return;
    window.localStorage.setItem(
      OPENED_FORMS_STORAGE_KEY,
      JSON.stringify([...existing, postId].slice(-100)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export interface SubmissionReadinessInput {
  category: 'task' | 'event' | 'notice' | 'form';
  formUrl: string;
  formOpened: boolean;
  requireVerification: boolean;
  uploadedByMentorOrRep?: boolean;
  syncedFromDrive?: boolean;
  verificationFileName: string;
  verificationFileUrl: string;
  submittedByFriend: boolean;
  friendSubmissionNote: string;
  isAlreadySubmitted?: boolean;
}

export interface SubmissionReadinessResult {
  needsFormOpen: boolean;
  formOpenedSatisfied: boolean;
  needsProofOrFriendNote: boolean;
  hasUploadedFile: boolean;
  hasFriendMessage: boolean;
  proofSatisfied: boolean;
  canSubmit: boolean;
  missingSteps: string[];
}

export function evaluateSubmissionReadiness(
  input: SubmissionReadinessInput,
): SubmissionReadinessResult {
  const needsFormOpen = Boolean(input.formUrl && input.formUrl.trim());
  const formOpenedSatisfied =
    !needsFormOpen || Boolean(input.formOpened) || Boolean(input.isAlreadySubmitted);

  const needsProofOrFriendNote =
    !input.syncedFromDrive &&
    (Boolean(input.requireVerification) ||
      input.category === 'form' ||
      Boolean(input.uploadedByMentorOrRep));

  const hasUploadedFile = Boolean(
    input.verificationFileName.trim() && input.verificationFileUrl.trim(),
  );
  const hasFriendMessage =
    Boolean(input.submittedByFriend) && input.friendSubmissionNote.trim().length >= 5;

  const proofSatisfied = !needsProofOrFriendNote || hasUploadedFile || hasFriendMessage;

  const missingSteps: string[] = [];
  if (!formOpenedSatisfied) {
    missingSteps.push('Open the form link first');
  }
  if (!proofSatisfied) {
    missingSteps.push(
      input.submittedByFriend
        ? 'Enter a friend-submission message (min 5 chars) or upload proof'
        : 'Upload a screenshot/PDF or tick the friend-submission option',
    );
  }

  return {
    needsFormOpen,
    formOpenedSatisfied,
    needsProofOrFriendNote,
    hasUploadedFile,
    hasFriendMessage,
    proofSatisfied,
    canSubmit: formOpenedSatisfied && proofSatisfied,
    missingSteps,
  };
}
