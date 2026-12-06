import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateSubmissionReadiness } from './formProgress';
import { validateSubmissionReceipt } from './validation';

test('validateSubmissionReceipt requires file when requireVerification is true on non-mentor post', () => {
  const missing = validateSubmissionReceipt({
    requireVerification: true,
    uploadedByMentorOrRep: false,
    verificationFileName: '',
    verificationFileUrl: '',
    submissionNote: 'Completed',
  });
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.verification);

  const attached = validateSubmissionReceipt({
    requireVerification: true,
    uploadedByMentorOrRep: false,
    verificationFileName: 'form-receipt.jpg',
    verificationFileUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD',
    submissionNote: '',
  });
  assert.equal(attached.valid, true);
  assert.deepEqual(attached.errors, {});
});

test('validateSubmissionReceipt blocks form completion when form link has not been opened', () => {
  const unopened = validateSubmissionReceipt({
    category: 'form',
    formUrl: 'https://docs.google.com/forms/d/e/test/viewform',
    formOpened: false,
    requireVerification: false,
    uploadedByMentorOrRep: false,
    verificationFileName: 'proof.png',
    verificationFileUrl: 'data:image/png;base64,iVBORw0KGgoAAAANS',
    submissionNote: '',
  });
  assert.equal(unopened.valid, false);
  assert.ok(unopened.errors.formOpened);

  const openedNoProof = validateSubmissionReceipt({
    category: 'form',
    formUrl: 'https://docs.google.com/forms/d/e/test/viewform',
    formOpened: true,
    requireVerification: false,
    uploadedByMentorOrRep: false,
    verificationFileName: '',
    verificationFileUrl: '',
    submissionNote: 'Clicked submit without uploading',
  });
  assert.equal(openedNoProof.valid, false);
  assert.ok(openedNoProof.errors.verification);
});

test('validateSubmissionReceipt supports friend-submission message with >= 5 chars', () => {
  const shortNote = validateSubmissionReceipt({
    category: 'form',
    formUrl: 'https://docs.google.com/forms/d/e/test/viewform',
    formOpened: true,
    requireVerification: true,
    uploadedByMentorOrRep: false,
    verificationFileName: '',
    verificationFileUrl: '',
    submittedByFriend: true,
    friendSubmissionNote: 'Diya',
    submissionNote: '',
  });
  assert.equal(shortNote.valid, false);
  assert.ok(shortNote.errors.friendSubmissionNote);

  const validFriendNote = validateSubmissionReceipt({
    category: 'form',
    formUrl: 'https://docs.google.com/forms/d/e/test/viewform',
    formOpened: true,
    requireVerification: true,
    uploadedByMentorOrRep: false,
    verificationFileName: '',
    verificationFileUrl: '',
    submittedByFriend: true,
    friendSubmissionNote: 'Submitted by Diya Nair (CS26B02)',
    submissionNote: '',
  });
  assert.equal(validFriendNote.valid, true);
  assert.deepEqual(validFriendNote.errors, {});
});

test('validateSubmissionReceipt blocks empty student submission on mentor/rep synced post unless already syncedFromDrive', () => {
  const mentorUnsynced = validateSubmissionReceipt({
    category: 'form',
    formUrl: 'https://docs.google.com/forms/d/e/test/viewform',
    formOpened: true,
    requireVerification: false,
    uploadedByMentorOrRep: true,
    syncedFromDrive: false,
    verificationFileName: '',
    verificationFileUrl: '',
    submissionNote: '',
  });
  assert.equal(mentorUnsynced.valid, false);
  assert.ok(mentorUnsynced.errors.verification);

  const mentorSynced = validateSubmissionReceipt({
    category: 'form',
    formUrl: 'https://docs.google.com/forms/d/e/test/viewform',
    formOpened: true,
    requireVerification: false,
    uploadedByMentorOrRep: true,
    syncedFromDrive: true,
    verificationFileName: '',
    verificationFileUrl: '',
    submissionNote: '',
  });
  assert.equal(mentorSynced.valid, true);

  const optionalTask = validateSubmissionReceipt({
    category: 'task',
    requireVerification: false,
    uploadedByMentorOrRep: false,
    verificationFileName: '',
    verificationFileUrl: '',
    submissionNote: 'Submitted #14',
  });
  assert.equal(optionalTask.valid, true);
});

test('evaluateSubmissionReadiness reports missing steps until form is opened and proof or friend message is provided', () => {
  const locked = evaluateSubmissionReadiness({
    category: 'form',
    formUrl: 'https://docs.google.com/forms/d/e/test/viewform',
    formOpened: false,
    requireVerification: false,
    uploadedByMentorOrRep: false,
    verificationFileName: '',
    verificationFileUrl: '',
    submittedByFriend: false,
    friendSubmissionNote: '',
  });
  assert.equal(locked.canSubmit, false);
  assert.equal(locked.missingSteps.length, 2);

  const onlyOpened = evaluateSubmissionReadiness({
    category: 'form',
    formUrl: 'https://docs.google.com/forms/d/e/test/viewform',
    formOpened: true,
    requireVerification: false,
    uploadedByMentorOrRep: false,
    verificationFileName: '',
    verificationFileUrl: '',
    submittedByFriend: false,
    friendSubmissionNote: '',
  });
  assert.equal(onlyOpened.canSubmit, false);
  assert.equal(onlyOpened.missingSteps.length, 1);

  const unlockedWithFriend = evaluateSubmissionReadiness({
    category: 'form',
    formUrl: 'https://docs.google.com/forms/d/e/test/viewform',
    formOpened: true,
    requireVerification: false,
    uploadedByMentorOrRep: false,
    verificationFileName: '',
    verificationFileUrl: '',
    submittedByFriend: true,
    friendSubmissionNote: 'Submitted by friend Diya Nair (CS26B02)',
  });
  assert.equal(unlockedWithFriend.canSubmit, true);
  assert.equal(unlockedWithFriend.missingSteps.length, 0);
});

