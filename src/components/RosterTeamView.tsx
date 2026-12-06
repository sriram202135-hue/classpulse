import React, { useEffect, useMemo, useState } from 'react';
import { FolderSync, LogOut, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import {
  AdminDirectoryEntry,
  AdminRole,
  ClassProfile,
  MAX_CLASS_REPS,
  StudentRosterEntry,
} from '../types/classHub';
import { getAdminTeamCapacity } from '../utils/classAnalytics';
import { ConfirmDialogModal } from './ConfirmDialogModal';

interface RosterTeamViewProps {
  classProfile: ClassProfile;
  adminDirectory: AdminDirectoryEntry[];
  roster: StudentRosterEntry[];
  isAdminView: boolean;
  workspaceConnected?: boolean;
  workspaceEmail?: string | null;
  onConnectCollegeDrive?: () => Promise<{ email: string }>;
  onDisconnectCollegeDrive?: () => void;
  onUpdateProfile: (
    className: string,
    semester: string,
    sectionCode: string,
    allowedEmailDomain?: string,
  ) => Promise<void>;
  onAddAdmin: (name: string, email: string, role: AdminRole) => Promise<void>;
  onRemoveAdmin: (inviteId: string) => Promise<void>;
  onAddStudent: (name: string, rollNumber: string) => Promise<void>;
  onRemoveStudent: (studentId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const RosterTeamView: React.FC<RosterTeamViewProps> = ({
  classProfile,
  adminDirectory,
  roster,
  isAdminView,
  workspaceConnected = false,
  workspaceEmail = null,
  onConnectCollegeDrive,
  onDisconnectCollegeDrive,
  onUpdateProfile,
  onAddAdmin,
  onRemoveAdmin,
  onAddStudent,
  onRemoveStudent,
  onNotify,
}) => {
  const [className, setClassName] = useState(classProfile.className);
  const [semester, setSemester] = useState(classProfile.semester);
  const [sectionCode, setSectionCode] = useState(classProfile.sectionCode);
  const [allowedEmailDomain, setAllowedEmailDomain] = useState(classProfile.allowedEmailDomain || '');

  useEffect(() => {
    setClassName(classProfile.className);
    setSemester(classProfile.semester);
    setSectionCode(classProfile.sectionCode);
    setAllowedEmailDomain(classProfile.allowedEmailDomain || '');
  }, [
    classProfile.className,
    classProfile.semester,
    classProfile.sectionCode,
    classProfile.allowedEmailDomain,
  ]);

  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminRole, setAdminRole] = useState<AdminRole>('class_rep');
  const [adminError, setAdminError] = useState<string | null>(null);

  const [stuName, setStuName] = useState('');
  const [stuRoll, setStuRoll] = useState('');
  const [stuError, setStuError] = useState<string | null>(null);
  const [rosterSearch, setRosterSearch] = useState('');
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'remove_admin'; entry: AdminDirectoryEntry }
    | { type: 'remove_student'; student: StudentRosterEntry }
    | null
  >(null);
  const [confirmingAction, setConfirmingAction] = useState(false);

  const capacity = useMemo(() => getAdminTeamCapacity(adminDirectory), [adminDirectory]);

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.rollNumber.toLowerCase().includes(q),
    );
  }, [roster, rosterSearch]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateProfile(className, semester, sectionCode, allowedEmailDomain);
    onNotify('Class details updated.');
  };

  const handleConnectCollege = async () => {
    if (!onConnectCollegeDrive) return;
    setConnectingDrive(true);
    try {
      const res = await onConnectCollegeDrive();
      onNotify(`Connected College Workspace account (${res.email}) for Drive & Sheet sync.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to connect College Google account.');
    } finally {
      setConnectingDrive(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    try {
      await onAddAdmin(adminName, adminEmail, adminRole);
      setAdminName('');
      setAdminEmail('');
      onNotify(
        adminRole === 'class_rep'
          ? 'Class Representative added to Admin Team.'
          : 'Class Mentor added to Admin Team.',
      );
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to add coordinator.');
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setStuError(null);
    try {
      await onAddStudent(stuName, stuRoll);
      setStuName('');
      setStuRoll('');
      onNotify('Student added to class roster.');
    } catch (err) {
      setStuError(err instanceof Error ? err.message : 'Unable to add student.');
    }
  };

  return (
    <section className="space-y-6">
      {/* Class Profile Settings */}
      {isAdminView && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-zinc-50">Class Identity</h2>
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap"
            >
              Save Class Details
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="cfg-class-name" className="block text-xs font-medium text-zinc-300 mb-1">
                Class Name
              </label>
              <input
                id="cfg-class-name"
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label htmlFor="cfg-semester" className="block text-xs font-medium text-zinc-300 mb-1">
                Semester / Term
              </label>
              <input
                id="cfg-semester"
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label htmlFor="cfg-section" className="block text-xs font-medium text-zinc-300 mb-1">
                Section Code
              </label>
              <input
                id="cfg-section"
                type="text"
                value={sectionCode}
                onChange={(e) => setSectionCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label htmlFor="cfg-domain" className="block text-xs font-medium text-zinc-300 mb-1">
                College Mail Domain (optional)
              </label>
              <input
                id="cfg-domain"
                type="text"
                value={allowedEmailDomain}
                onChange={(e) => setAllowedEmailDomain(e.target.value)}
                placeholder="e.g., college.edu"
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>
        </form>
      )}

      {/* College Google Workspace Sync Account */}
      {isAdminView && onConnectCollegeDrive && (
        <div className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-sm font-semibold text-zinc-50 flex items-center gap-2">
              <FolderSync className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>College Google Drive &amp; Form Sheet Sync</span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {workspaceConnected && workspaceEmail
                ? `Connected as ${workspaceEmail} (in-memory session). Used only for Mentor/Rep Drive folders and response sheets.`
                : 'Connect your college Google account (@college mail) separately without changing your main ClassPulse Admin login.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={connectingDrive}
              onClick={() => void handleConnectCollege()}
              className="px-3.5 py-2 text-xs font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {connectingDrive
                ? 'Connecting...'
                : workspaceConnected
                  ? 'Switch College Mail'
                  : 'Connect College Mail'}
            </button>
            {workspaceConnected && onDisconnectCollegeDrive && (
              <button
                type="button"
                onClick={() => {
                  onDisconnectCollegeDrive();
                  onNotify('College Google Workspace token cleared.');
                }}
                aria-label="Disconnect college Google account"
                className="p-2 text-zinc-400 hover:text-zinc-100 bg-[#050A08] border border-emerald-950/80 rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Admin Team: 4 Class Reps + Class Mentors */}
      <div className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-emerald-950/75 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-zinc-50">
              Admin Team (Class Reps &amp; Class Mentors)
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Anyone listed here unlocks Admin publishing and receipt analytics when signing in with their Google email.
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-emerald-400 whitespace-nowrap">
            {capacity.classRepsUsed}/{MAX_CLASS_REPS} Class Reps · {capacity.mentorsCount} Class Mentors
          </div>
        </div>

        {isAdminView && (
          <form
            onSubmit={handleAddAdmin}
            className="p-6 bg-[#050A08] border-b border-emerald-950/75 space-y-3"
            noValidate
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label htmlFor="adm-name" className="block text-xs font-medium text-zinc-300 mb-1">
                  Full Name
                </label>
                <input
                  id="adm-name"
                  type="text"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="e.g., Priya Nair"
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="adm-email" className="block text-xs font-medium text-zinc-300 mb-1">
                  Google Email
                </label>
                <input
                  id="adm-email"
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="name@college.edu"
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="adm-role" className="block text-xs font-medium text-zinc-300 mb-1">
                  Role
                </label>
                <select
                  id="adm-role"
                  value={adminRole}
                  onChange={(e) => setAdminRole(e.target.value as AdminRole)}
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                >
                  <option value="class_rep" disabled={capacity.classRepsRemaining === 0}>
                    Class Rep ({capacity.classRepsRemaining} slots left)
                  </option>
                  <option value="mentor">Class Mentor</option>
                </select>
              </div>

              <div className="sm:col-span-2 flex items-end">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Add Admin
                </button>
              </div>
            </div>
            {adminError && <p className="text-xs text-rose-400">{adminError}</p>}
          </form>
        )}

        <div className="divide-y divide-emerald-950/60">
          {adminDirectory.map((entry) => (
            <div
              key={entry.id}
              className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#0F1B16]/70 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2">
                  <span className="text-sm font-medium text-zinc-100">{entry.name}</span>
                  <span className="text-xs text-emerald-400">
                    · {entry.role === 'mentor' ? 'Class Mentor' : 'Class Rep'}
                  </span>
                </div>
                <div className="text-xs font-mono text-zinc-400 mt-0.5 truncate">
                  {entry.email}
                </div>
              </div>

              {isAdminView && entry.email.toLowerCase() !== 's.sriram202135@gmail.com' && (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ type: 'remove_admin', entry })}
                  aria-label={`Remove ${entry.name} from admin team`}
                  className="p-2 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/50 rounded-lg transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Student Roster */}
      <div className="bg-[#0A110E]/85 backdrop-blur-md border border-emerald-950/75 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-emerald-950/75 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-50">Student Roster</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Used to track exactly who has not opened an announcement, form, or event yet.
            </p>
          </div>
          <div className="w-full sm:w-64">
            <label htmlFor="roster-search" className="sr-only">
              Search student roster
            </label>
            <input
              id="roster-search"
              type="search"
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
              placeholder="Search student or roll no..."
              className="w-full px-3 py-1.5 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
            />
          </div>
        </div>

        {isAdminView && (
          <form
            onSubmit={handleAddStudent}
            className="p-6 bg-[#050A08] border-b border-emerald-950/75 space-y-3"
            noValidate
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label htmlFor="stu-name" className="block text-xs font-medium text-zinc-300 mb-1">
                  Student Name
                </label>
                <input
                  id="stu-name"
                  type="text"
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="e.g., Arjun Krishnan"
                  className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="stu-roll" className="block text-xs font-medium text-zinc-300 mb-1">
                  Roll Number
                </label>
                <input
                  id="stu-roll"
                  type="text"
                  value={stuRoll}
                  onChange={(e) => setStuRoll(e.target.value)}
                  placeholder="e.g., CS26B13"
                  className="w-full px-3 py-2 text-sm font-mono bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="sm:col-span-3 flex items-end">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-zinc-100 bg-[#0D1612] border border-emerald-900/70 hover:bg-[#13221C] rounded-lg transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  Add Student
                </button>
              </div>
            </div>
            {stuError && <p className="text-xs text-rose-400">{stuError}</p>}
          </form>
        )}

        <table className="w-full text-left border-collapse">
          <thead className="bg-[#050A08] border-b border-emerald-950/75 text-xs font-medium text-zinc-400">
            <tr>
              <th className="py-2.5 px-6">Student</th>
              <th className="py-2.5 px-4">Roll No.</th>
              <th className="py-2.5 px-4">Account Status</th>
              {isAdminView && <th className="py-2.5 px-6 text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-emerald-950/60 text-sm">
            {filteredRoster.length === 0 ? (
              <tr>
                <td colSpan={isAdminView ? 4 : 3} className="py-8 text-center text-zinc-500">
                  No students in roster yet.
                </td>
              </tr>
            ) : (
              filteredRoster.map((student) => (
                <tr key={student.id} className="hover:bg-[#0F1B16]/70 transition-colors">
                  <td className="py-3 px-6 font-medium text-zinc-100">{student.name}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-xs text-zinc-400">
                    {student.rollNumber}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {student.joined ? (
                      <span className="text-emerald-400 font-medium">Active Account</span>
                    ) : (
                      <span className="text-zinc-500">Pre-listed · Awaiting Sign-In</span>
                    )}
                  </td>
                  {isAdminView && (
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'remove_student', student })}
                        aria-label={`Remove ${student.name} from roster`}
                        className="p-1.5 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialogModal
        isOpen={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'remove_admin'
            ? 'Remove Admin Team Member?'
            : 'Remove Student from Roster?'
        }
        message={
          confirmAction?.type === 'remove_admin'
            ? `Are you sure you want to remove "${confirmAction.entry.name}" (${confirmAction.entry.email}) from the Admin Team?`
            : confirmAction?.type === 'remove_student'
              ? `Are you sure you want to remove "${confirmAction.student.name}" (${confirmAction.student.rollNumber}) from the student roster?`
              : ''
        }
        confirmLabel="Yes, Remove"
        confirming={confirmingAction}
        onCancel={() => {
          if (!confirmingAction) setConfirmAction(null);
        }}
        onConfirm={async () => {
          if (!confirmAction) return;
          setConfirmingAction(true);
          try {
            if (confirmAction.type === 'remove_admin') {
              await onRemoveAdmin(confirmAction.entry.id);
            } else {
              await onRemoveStudent(confirmAction.student.id);
            }
            setConfirmAction(null);
          } finally {
            setConfirmingAction(false);
          }
        }}
      />
    </section>
  );
};
