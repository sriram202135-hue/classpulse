import { StudentRosterEntry, SyncSourceType } from '../types/classHub';

export interface DriveFileEntry {
  id: string;
  name: string;
  mimeType?: string;
  size?: string;
  ownerName?: string;
  ownerEmail?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SyncedStudentMatch {
  student: StudentRosterEntry;
  sourceLabel: string;
  sourceLink: string;
  matchedBy: 'roll_number' | 'student_name' | 'email';
}

export interface SheetSyncAnalysis {
  matches: SyncedStudentMatch[];
  skippedWithoutFileStudents: StudentRosterEntry[];
  sheetHasFileColumn: boolean;
}

export function extractDriveFolderId(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url) return null;
  const folderMatch = url.match(/drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?)?folders\/([a-zA-Z0-9_-]{10,})/i);
  if (folderMatch) return folderMatch[1];
  const openMatch = url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/i);
  if (openMatch && /drive\.google\.com/i.test(url)) return openMatch[1];
  return null;
}

export function extractSpreadsheetId(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url) return null;
  const sheetMatch = url.match(/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{10,})/i);
  return sheetMatch ? sheetMatch[1] : null;
}

export function inferSyncSourceType(rawUrl: string): SyncSourceType {
  if (extractSpreadsheetId(rawUrl)) return 'google_sheet';
  if (extractDriveFolderId(rawUrl)) return 'drive_folder';
  return 'none';
}

function normalizeCompact(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function tokenizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
}

const FILE_COLUMN_HEADER_PATTERN =
  /pdf|file|upload|attach|document|certificate|screenshot|proof|drive|submission|record|report/i;
const DRIVE_OR_FILE_URL_PATTERN =
  /https?:\/\/(?:drive\.google\.com|docs\.google\.com\/(?:document|file)|storage\.googleapis\.com)\S*/i;
const FILE_NAME_OR_URL_PATTERN =
  /(?:https?:\/\/\S+|\.(?:pdf|png|jpe?g|webp|docx?|zip)\b)/i;

function findFileColumnIndexes(headerRow: string[]): number[] {
  const indexes: number[] = [];
  for (let i = 0; i < headerRow.length; i++) {
    const col = (headerRow[i] || '').trim();
    if (col && FILE_COLUMN_HEADER_PATTERN.test(col)) {
      indexes.push(i);
    }
  }
  return indexes;
}

function extractUploadedFileFromRow(
  cells: string[],
  fileColumnIndexes: number[],
): string | null {
  for (const colIdx of fileColumnIndexes) {
    const val = (cells[colIdx] || '').trim();
    if (!val) continue;
    const urlMatch = val.match(/https?:\/\/\S+/i);
    if (urlMatch) return urlMatch[0].replace(/[),]+$/, '');
    if (FILE_NAME_OR_URL_PATTERN.test(val)) return val;
  }
  for (const cell of cells) {
    const val = (cell || '').trim();
    const driveMatch = val.match(DRIVE_OR_FILE_URL_PATTERN);
    if (driveMatch) return driveMatch[0].replace(/[),]+$/, '');
  }
  return null;
}

function doesTextMatchStudent(
  haystack: string,
  email: string,
  student: StudentRosterEntry,
): 'roll_number' | 'student_name' | 'email' | null {
  const compactHaystack = normalizeCompact(haystack);
  const compactRoll = normalizeCompact(student.rollNumber);
  if (compactRoll.length >= 4 && compactHaystack.includes(compactRoll)) {
    return 'roll_number';
  }

  const compactName = normalizeCompact(student.name);
  if (compactName.length >= 4 && compactHaystack.includes(compactName)) {
    return 'student_name';
  }

  const nameTokens = tokenizeWords(student.name).filter((t) => t.length >= 3);
  if (nameTokens.length >= 2) {
    const wordsSet = new Set(tokenizeWords(haystack));
    if (nameTokens.every((tok) => wordsSet.has(tok))) {
      return 'student_name';
    }
  }

  if (email) {
    const compactEmail = normalizeCompact(email.split('@')[0] || '');
    if (compactRoll.length >= 4 && compactEmail.includes(compactRoll)) {
      return 'email';
    }
    if (nameTokens.length >= 2 && nameTokens.every((tok) => compactEmail.includes(tok))) {
      return 'email';
    }
  }

  return null;
}

export function matchDriveFilesToRoster(
  files: DriveFileEntry[],
  roster: StudentRosterEntry[],
): SyncedStudentMatch[] {
  const matchesByRosterId = new Map<string, SyncedStudentMatch>();

  for (const file of files) {
    if (file.mimeType === 'application/vnd.google-apps.folder') continue;
    if (file.size === '0') continue;

    const combinedText = `${file.name} ${file.ownerName || ''}`;
    const email = file.ownerEmail || '';
    for (const student of roster) {
      if (matchesByRosterId.has(student.id)) continue;
      const matchedBy = doesTextMatchStudent(combinedText, email, student);
      if (matchedBy) {
        matchesByRosterId.set(student.id, {
          student,
          sourceLabel: file.name,
          sourceLink: file.webViewLink || '',
          matchedBy,
        });
      }
    }
  }

  return Array.from(matchesByRosterId.values());
}

export function analyzeSheetRowsAgainstRoster(
  rows: string[][],
  roster: StudentRosterEntry[],
  sheetUrl = '',
): SheetSyncAnalysis {
  const hasHeader =
    rows.length > 1 && /timestamp|email|roll|name/i.test(rows[0].join(' '));
  const headerRow = hasHeader ? rows[0] : [];
  const dataRows = hasHeader ? rows.slice(1) : rows;
  const fileColumnIndexes = findFileColumnIndexes(headerRow);
  const anyRowHasDriveLink = dataRows.some((cells) =>
    cells.some((c) => DRIVE_OR_FILE_URL_PATTERN.test(c || '')),
  );
  const sheetHasFileColumn = fileColumnIndexes.length > 0 || anyRowHasDriveLink;

  const matchesByRosterId = new Map<string, SyncedStudentMatch>();
  const skippedByRosterId = new Map<string, StudentRosterEntry>();

  for (let rowIdx = 0; rowIdx < dataRows.length; rowIdx++) {
    const cells = dataRows[rowIdx];
    const rowText = cells.filter((c) => !c.includes('@')).join(' ');
    const emailCell = cells.find((c) => c.includes('@')) || '';
    const uploadedFileRef = extractUploadedFileFromRow(cells, fileColumnIndexes);

    for (const student of roster) {
      if (matchesByRosterId.has(student.id)) continue;
      const matchedBy = doesTextMatchStudent(rowText, emailCell, student);
      if (!matchedBy) continue;

      if (sheetHasFileColumn && !uploadedFileRef) {
        skippedByRosterId.set(student.id, student);
        continue;
      }

      skippedByRosterId.delete(student.id);
      const isUrl = Boolean(uploadedFileRef && /^https?:\/\//i.test(uploadedFileRef));
      matchesByRosterId.set(student.id, {
        student,
        sourceLabel:
          uploadedFileRef && !isUrl
            ? uploadedFileRef
            : uploadedFileRef
              ? `Form PDF/File (Row #${rowIdx + 1})`
              : `Sheet Row #${rowIdx + 1}`,
        sourceLink: isUrl && uploadedFileRef ? uploadedFileRef : sheetUrl,
        matchedBy,
      });
    }
  }

  return {
    matches: Array.from(matchesByRosterId.values()),
    skippedWithoutFileStudents: Array.from(skippedByRosterId.values()),
    sheetHasFileColumn,
  };
}

export function matchSheetRowsToRoster(
  rows: string[][],
  roster: StudentRosterEntry[],
  sheetUrl = '',
): SyncedStudentMatch[] {
  return analyzeSheetRowsAgainstRoster(rows, roster, sheetUrl).matches;
}
