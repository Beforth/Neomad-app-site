import { useState } from 'react';
import { motion } from 'motion/react';
import { KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';
import { PasswordInput } from '@/components/ui/password-input';
import { changePassword, normalizeFetchError } from '../lib/api';

/**
 * Shown instead of the app while the account still has the password an admin
 * gave it (e.g. staff import). The user must pick their own before going on.
 */
export default function SetPassword() {
  const { user, token, passwordChanged, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 6) return setError('Password must be at least 6 characters.');
    if (next !== confirm) return setError('The new passwords do not match.');
    if (next === current) return setError('Choose a password different from the one you were given.');
    if (!token) return logout();
    setError('');
    setSaving(true);
    try {
      await changePassword(token, current, next);
      passwordChanged();
    } catch (err: unknown) {
      setError(normalizeFetchError(err, 'Could not set password'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-muted px-4 py-10">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm rounded-xl border bg-card text-card-foreground shadow-[0_1px_2px_rgb(0_0_0/0.03)] p-6">
        <div className="mb-5">
          <div className="mb-3 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <KeyRound size={20} />
          </div>
          <h2 className="text-lg font-semibold tracking-tight">Set your password</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Welcome{user?.username ? `, ${user.username}` : ''}. You signed in with a temporary password; choose your own to continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <Alert variant="danger" title={error} />}
          <div className="space-y-1.5">
            <Label htmlFor="sp-current">Temporary password</Label>
            <PasswordInput id="sp-current" value={current} onChange={(e) => setCurrent(e.target.value)}
              required autoComplete="current-password" autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp-new">New password</Label>
            <PasswordInput id="sp-new" value={next} onChange={(e) => setNext(e.target.value)}
              placeholder="At least 6 characters" required autoComplete="new-password" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp-confirm">Confirm new password</Label>
            <PasswordInput id="sp-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)}
              required autoComplete="new-password" />
          </div>
          <Button type="submit" className="w-full" loading={saving}>Set password</Button>
          <Button type="button" variant="ghost" className="w-full" onClick={logout}>Sign out</Button>
        </form>
      </motion.div>
    </div>
  );
}
