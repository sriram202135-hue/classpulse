import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSheetRowsAgainstRoster,
  extractDriveFolderId,
  extractSpreadsheetId,
  inferSyncSourceType,
  matchDriveFilesToRoster,
  matchSheetRowsToRoster,
} from './workspaceSync';
import { StudentRosterEntry } from '../types/classHub';

const SAMPLE_ROSTER: StudentRosterEntry[] = [
  { id: 'stu_01', classId: 'cs-2026-b', uid: 'u1', name: 'Aarav Mehta', rollNumber: 'CS26B01', joined: true },
  { id: 'stu_02', classId: 'cs-2026-b', uid: 'u2', name: 'Diya Nair', rollNumber: 'CS26B02', joined: true },
  { id: 'stu_03', classId: 'cs-2026-b', uid: 'u3', name: 'Kabir Verma', rollNumber: 'CS26B03', joined: true },
];

test('extractDriveFolderId and extractSpreadsheetId parse standard Google URLs', () => {
  assert.equal(
    extractDriveFolderId('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz?usp=sharing'),
    '1AbCdEfGhIjKlMnOpQrStUvWxYz',
  );
  assert.equal(
    extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1XyZ9876543210AbCdEfGh/edit#gid=0'),
    '1XyZ9876543210AbCdEfGh',
  );
  assert.equal(
    inferSyncSourceType('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz'),
    'drive_folder',
  );
  assert.equal(
    inferSyncSourceType('https://docs.google.com/spreadsheets/d/1XyZ9876543210AbCdEfGh/edit'),
    'google_sheet',
  );
  assert.equal(inferSyncSourceType('https://example.com/form'), 'none');
});

test('matchDriveFilesToRoster matches students by roll number, name, or college email and skips folders', () => {
  const matches = matchDriveFilesToRoster(
    [
      { id: 'f0', name: 'CS26B03_Folder', mimeType: 'application/vnd.google-apps.folder', webViewLink: 'https://drive.google.com/drive/folders/abc' },
      { id: 'f1', name: 'CS26B01_C_Lab_Record4.pdf', mimeType: 'application/pdf', size: '42000', webViewLink: 'https://drive.google.com/file/d/1/view' },
      { id: 'f2', name: 'Assignment_Final.pdf', mimeType: 'application/pdf', size: '51000', ownerName: 'Diya Nair', ownerEmail: 'diya.nair@college.edu' },
      { id: 'f3', name: 'Unrelated_Template.docx' },
    ],
    SAMPLE_ROSTER,
  );

  assert.equal(matches.length, 2);
  assert.equal(matches[0].student.rollNumber, 'CS26B01');
  assert.equal(matches[0].matchedBy, 'roll_number');
  assert.equal(matches[1].student.rollNumber, 'CS26B02');
});

test('matchSheetRowsToRoster skips header row and matches form response rows without file column', () => {
  const rows = [
    ['Timestamp', 'Email Address', 'Roll Number', 'Full Name'],
    ['2026-11-27 09:10:00', 'kabir@college.edu', 'CS26B03', 'Kabir Verma'],
    ['2026-11-27 09:12:00', 'aarav.mehta@college.edu', '', 'Aarav'],
  ];

  const matches = matchSheetRowsToRoster(rows, SAMPLE_ROSTER, 'https://docs.google.com/spreadsheets/d/12345678901/edit');
  assert.equal(matches.length, 2);
  assert.equal(matches[0].student.rollNumber, 'CS26B03');
  assert.equal(matches[1].student.rollNumber, 'CS26B01');
  assert.equal(matches[1].matchedBy, 'email');
});

test('analyzeSheetRowsAgainstRoster rejects rows missing an uploaded PDF/file when form has an upload column', () => {
  const rows = [
    ['Timestamp', 'Email Address', 'Roll Number', 'Full Name', 'Upload Signed PDF'],
    ['2026-11-27 09:10:00', 'kabir@college.edu', 'CS26B03', 'Kabir Verma', 'https://drive.google.com/open?id=1PdfFileId999'],
    ['2026-11-27 09:12:00', 'aarav.mehta@college.edu', 'CS26B01', 'Aarav Mehta', ''],
  ];

  const result = analyzeSheetRowsAgainstRoster(
    rows,
    SAMPLE_ROSTER,
    'https://docs.google.com/spreadsheets/d/12345678901/edit',
  );
  assert.equal(result.sheetHasFileColumn, true);
  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].student.rollNumber, 'CS26B03');
  assert.equal(result.matches[0].sourceLink, 'https://drive.google.com/open?id=1PdfFileId999');
  assert.equal(result.skippedWithoutFileStudents.length, 1);
  assert.equal(result.skippedWithoutFileStudents[0].rollNumber, 'CS26B01');
});

