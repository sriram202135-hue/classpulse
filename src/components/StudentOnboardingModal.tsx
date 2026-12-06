import React, { useState } from 'react';
import { validateStudentInput } from '../utils/validation';

interface StudentOnboardingModalProps {
  isOpen: boolean;
  defaultName: string;
  onComplete: (name: string, rollNumber: string) => Promise<void>;
}

export const StudentOnboardingModal: React.FC<StudentOnboardingModalProps> = ({
  isOpen,
  defaultName,
  onComplete,
}) => {
  const [name, setName] = useState(defaultName);
  const [rollNumber, setRollNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateStudentInput({ name, rollNumber });
    if (!check.valid) {
      setError(Object.values(check.errors)[0]);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onComplete(name, rollNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save student profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Complete your student profile"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-[#0A110E] border border-emerald-950/80 rounded-xl p-6 space-y-4 shadow-2xl"
        noValidate
      >
        <div>
          <h2 className="text-lg font-semibold text-zinc-50">Join Class Roster</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Enter your name and roll number so your Class Reps and Mentors see your read, form, and event registration receipts accurately.
          </p>
        </div>

        {error && (
          <div className="p-3 text-xs text-rose-300 bg-rose-950/50 border border-rose-800/60 rounded-lg">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="onboard-name" className="block text-xs font-medium text-zinc-300 mb-1">
            Full Name
          </label>
          <input
            id="onboard-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Aarav Mehta"
            className="w-full px-3 py-2 text-sm bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
          />
        </div>

        <div>
          <label htmlFor="onboard-roll" className="block text-xs font-medium text-zinc-300 mb-1">
            Roll Number
          </label>
          <input
            id="onboard-roll"
            type="text"
            value={rollNumber}
            onChange={(e) => setRollNumber(e.target.value)}
            placeholder="e.g., CS26B01"
            className="w-full px-3 py-2 text-sm font-mono bg-[#060B09] border border-emerald-950/80 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 px-4 text-sm font-semibold text-[#04130D] bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-lg transition-colors"
        >
          {saving ? 'Joining...' : 'Join Class Hub'}
        </button>
      </form>
    </div>
  );
};
