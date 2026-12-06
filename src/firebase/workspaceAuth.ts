import { getApps, initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { DriveFileEntry } from '../utils/workspaceSync';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

const WORKSPACE_APP_NAME = 'classpulseWorkspaceAuth';

function getWorkspaceAuthInstance() {
  const existing = getApps().find((a) => a.name === WORKSPACE_APP_NAME);
  const workspaceApp = existing ?? initializeApp(firebaseConfig, WORKSPACE_APP_NAME);
  return getAuth(workspaceApp);
}

// Strict in-memory token cache (never stored in localStorage or sessionStorage)
let cachedWorkspaceToken: string | null = null;
let cachedWorkspaceEmail: string | null = null;

export function getWorkspaceConnectionInfo(): {
  connected: boolean;
  email: string | null;
} {
  return {
    connected: Boolean(cachedWorkspaceToken),
    email: cachedWorkspaceEmail,
  };
}

export function clearWorkspaceToken() {
  cachedWorkspaceToken = null;
  cachedWorkspaceEmail = null;
  try {
    const wAuth = getWorkspaceAuthInstance();
    if (wAuth.currentUser) {
      void signOut(wAuth);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function connectCollegeWorkspaceAccount(
  preferredDomain?: string,
): Promise<{ accessToken: string; email: string }> {
  const wAuth = getWorkspaceAuthInstance();
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  const customParams: Record<string, string> = {
    prompt: 'select_account consent',
  };
  if (preferredDomain && preferredDomain.trim()) {
    customParams.hd = preferredDomain.trim().replace(/^@+/, '').toLowerCase();
  }
  provider.setCustomParameters(customParams);

  const result = await signInWithPopup(wAuth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Google Drive / Sheets permission token.');
  }

  cachedWorkspaceToken = credential.accessToken;
  cachedWorkspaceEmail = (result.user.email || '').trim().toLowerCase() || null;

  return {
    accessToken: cachedWorkspaceToken,
    email: cachedWorkspaceEmail || 'Connected Google Account',
  };
}

export async function getActiveWorkspaceToken(): Promise<string | null> {
  return cachedWorkspaceToken;
}

export async function fetchDriveFolderFiles(
  folderId: string,
  accessToken: string,
): Promise<DriveFileEntry[]> {
  const q = encodeURIComponent(
    `'${folderId}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`,
  );
  const fields = encodeURIComponent(
    'files(id,name,mimeType,size,owners(displayName,emailAddress),lastModifyingUser(displayName,emailAddress),modifiedTime,webViewLink)',
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (response.status === 401 || response.status === 403) {
    cachedWorkspaceToken = null;
    throw new Error(
      'Drive access denied. Connect your college Google account (@college mail) that owns or has access to this folder.',
    );
  }
  if (!response.ok) {
    throw new Error(`Google Drive sync failed (${response.status}). Check the folder URL and try again.`);
  }

  const data = (await response.json()) as {
    files?: Array<{
      id?: string;
      name?: string;
      mimeType?: string;
      size?: string;
      owners?: Array<{ displayName?: string; emailAddress?: string }>;
      lastModifyingUser?: { displayName?: string; emailAddress?: string };
      modifiedTime?: string;
      webViewLink?: string;
    }>;
  };

  return (data.files || []).map((f) => {
    const owner = f.lastModifyingUser || f.owners?.[0];
    return {
      id: String(f.id || ''),
      name: String(f.name || ''),
      mimeType: f.mimeType,
      size: f.size,
      ownerName: owner?.displayName,
      ownerEmail: owner?.emailAddress,
      modifiedTime: f.modifiedTime,
      webViewLink: f.webViewLink,
    };
  });
}

export async function fetchGoogleSheetRows(
  spreadsheetId: string,
  accessToken: string,
): Promise<string[][]> {
  // Fetch spreadsheet metadata first to determine the actual first sheet tab title
  const metaResp = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.title`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (metaResp.status === 401 || metaResp.status === 403) {
    cachedWorkspaceToken = null;
    throw new Error(
      'Google Sheet access denied. Connect the college Google account with view access to this response sheet.',
    );
  }
  if (!metaResp.ok) {
    throw new Error(`Could not open Google Sheet (${metaResp.status}). Verify the spreadsheet URL.`);
  }

  const meta = (await metaResp.json()) as {
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  const firstSheetTitle = meta.sheets?.[0]?.properties?.title || 'Form Responses 1';
  const safeRange = encodeURIComponent(`'${firstSheetTitle.replace(/'/g, "''")}'!A1:Z500`);

  const valuesResp = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${safeRange}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!valuesResp.ok) {
    throw new Error(`Unable to read sheet responses (${valuesResp.status}).`);
  }

  const valuesData = (await valuesResp.json()) as { values?: string[][] };
  return Array.isArray(valuesData.values) ? valuesData.values : [];
}
