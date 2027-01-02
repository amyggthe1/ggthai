import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useBourse } from '../context/BourseContext';
import { loadPasswordConfig } from '../lib/auth';

export default function PasswordGate() {
  const { unlock } = useBourse();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [configMsg, setConfigMsg] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    if (!(window.crypto && crypto.subtle)) {
      setConfigMsg('Unavailable in this browser.');
      return;
    }
    loadPasswordConfig()
      .then((cfg) => {
        if (!active) return;
        if (!cfg) {
          setConfigMsg('No password set.');
        } else {
          setReady(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }
      })
      .catch(() => {
        if (active) setConfigMsg('No password set.');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const ok = await unlock(password);
      if (!ok) {
        setError('Wrong password');
        inputRef.current?.select();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ background: 'var(--b-bg)', color: 'var(--b-text)' }}
    >
      <form
        onSubmit={handleSubmit}
        autoComplete="on"
        className="w-full max-w-[320px] rounded-2xl border p-6 shadow-xs space-y-3"
        style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
      >
        {configMsg && (
          <p className="text-xs" style={{ color: 'var(--b-muted)' }}>
            {configMsg}
          </p>
        )}

        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            id="gate-pw"
            type="password"
            autoComplete="current-password"
            placeholder="Password"
            aria-label="Password"
            value={password}
            disabled={!ready || submitting}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError('');
            }}
            className="flex-1 min-w-0 px-3.5 py-2 text-sm rounded-xl border outline-none transition-colors focus:ring-2 focus:ring-blue-500/30"
            style={{
              background: 'var(--b-surface-alt)',
              borderColor: 'var(--b-border)',
              color: 'var(--b-text)',
            }}
          />
          <button
            type="submit"
            disabled={!ready || submitting}
            className="px-4 py-2 text-sm font-semibold rounded-xl text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            style={{ background: 'var(--b-accent)' }}
          >
            {submitting ? '…' : 'OK'}
          </button>
        </div>

        <p
          id="gate-err"
          role="alert"
          className="text-xs min-h-[16px]"
          style={{ color: 'var(--b-tier1-text)' }}
        >
          {error}
        </p>
      </form>
    </div>
  );
}
