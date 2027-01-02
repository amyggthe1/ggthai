import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import {
  commitPortfolioChange,
  encryptAndSaveToken,
  ghActionsUrl,
  loadGhConfig,
  searchYahooSymbols,
} from '../lib/vault';
import type { GarpGhConfig, SymbolSearchItem } from '../lib/types';

export type ManageModalMode = 'add' | 'remove' | 'setup';

export interface ManageStockModalProps {
  open: boolean;
  mode: ManageModalMode;
  portfolioId: string;
  portfolioName: string;
  existingTickers: string[];
  removeTicker?: string | null;
  onClose: () => void;
  onCommitted?: (info: { what: string; actionsUrl: string }) => void;
}

function guessRepoFromLocation(): { owner: string; repo: string } {
  const h = window.location.hostname;
  if (!h.endsWith('.github.io')) return { owner: '', repo: '' };
  const owner = h.split('.')[0];
  const seg = window.location.pathname.split('/').filter(Boolean)[0];
  return {
    owner,
    repo: seg && !seg.includes('.') ? seg : `${owner}.github.io`,
  };
}

export function ManageStockModal({
  open,
  mode,
  portfolioId,
  portfolioName,
  existingTickers,
  removeTicker,
  onClose,
  onCommitted,
}: ManageStockModalProps) {
  const [activeTab, setActiveTab] = useState<ManageModalMode>(mode);
  const [ghConfig, setGhConfig] = useState<GarpGhConfig | null>(null);
  const [checkingConfig, setCheckingConfig] = useState(false);

  // Add stock state
  const [tickerInput, setTickerInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [pickedSummary, setPickedSummary] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<SymbolSearchItem[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [searching, setSearching] = useState(false);

  // Remove stock state
  const [removeReason, setRemoveReason] = useState('');
  const [removePassword, setRemovePassword] = useState('');

  // Setup GitHub token state
  const [owner, setOwner] = useState('');
  const [repo, setRepo] = useState('');
  const [branch, setBranch] = useState('main');
  const [pat, setPat] = useState('');
  const [setupPassword, setSetupPassword] = useState('');

  // Submission status
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const searchSeq = useRef(0);
  const existingSet = new Set(existingTickers.map((t) => t.toUpperCase()));

  useEffect(() => {
    if (!open) return;
    setActiveTab(mode);
    setErrorMsg(null);
    setSuccessMsg(null);
    setTickerInput('');
    setNotesInput('');
    setAddPassword('');
    setPickedSummary(null);
    setSuggestions([]);
    setSuggestOpen(false);
    setActiveIdx(-1);
    setRemoveReason('');
    setRemovePassword('');
    setPat('');
    setSetupPassword('');

    let active = true;
    setCheckingConfig(true);
    loadGhConfig()
      .then((cfg) => {
        if (!active) return;
        setGhConfig(cfg);
        const guessed = guessRepoFromLocation();
        setOwner(cfg?.owner || guessed.owner);
        setRepo(cfg?.repo || guessed.repo);
        setBranch(cfg?.branch || 'main');
      })
      .finally(() => {
        if (active) setCheckingConfig(false);
      });
    return () => {
      active = false;
    };
  }, [open, mode]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  // Debounced symbol search for Add Stock
  useEffect(() => {
    if (!open || activeTab !== 'add') return;
    const q = tickerInput.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setSuggestOpen(false);
      return;
    }
    const mySeq = ++searchSeq.current;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchYahooSymbols(q);
        if (mySeq !== searchSeq.current) return;
        const filtered = res.filter((it) => Boolean(it.yahoo)).slice(0, 8);
        setSuggestions(filtered);
        setSuggestOpen(filtered.length > 0);
        setActiveIdx(-1);
      } catch {
        if (mySeq === searchSeq.current) {
          setSuggestions([]);
          setSuggestOpen(false);
        }
      } finally {
        if (mySeq === searchSeq.current) setSearching(false);
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [tickerInput, open, activeTab]);

  if (!open) return null;

  const pickSuggestion = (item: SymbolSearchItem) => {
    if (!item.yahoo) return;
    const sym = item.yahoo.toUpperCase();
    setSuggestOpen(false);
    setActiveIdx(-1);
    if (existingSet.has(sym)) {
      setErrorMsg(`${sym} is already in ${portfolioName}.`);
      return;
    }
    setErrorMsg(null);
    setTickerInput(sym);
    setPickedSummary(`${sym} · ${item.name}${item.exchange ? ` (${item.exchange})` : ''}`);
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const sym = tickerInput.trim().toUpperCase();
    if (!sym) {
      setErrorMsg('Enter or pick a Yahoo Finance symbol.');
      return;
    }
    if (!/^[A-Z0-9.\-^=]{1,15}$/.test(sym)) {
      setErrorMsg('Pick a suggestion, or type a valid ticker symbol (letters, digits, dots, dashes).');
      return;
    }
    if (existingSet.has(sym)) {
      setErrorMsg(`${sym} is already in ${portfolioName}.`);
      return;
    }
    if (!ghConfig) {
      setErrorMsg('Saving to GitHub is not set up yet. Open "Set up saving" first.');
      setActiveTab('setup');
      return;
    }
    if (!addPassword) {
      setErrorMsg('Enter the site password to unlock the GitHub token.');
      return;
    }

    setBusy(true);
    try {
      const cleanNotes = notesInput.trim();
      const { result, session } = await commitPortfolioChange<'added' | 'restored'>(
        portfolioId,
        (cfg) => {
          const existing = cfg.tickers.find((x) => x.ticker.toUpperCase() === sym);
          if (existing && existing.status !== 'removed') {
            throw new Error(`${sym} is already in the watchlist.`);
          }
          if (existing) {
            existing.status = 'active';
            delete existing.removed_reason;
            if (cleanNotes) existing.notes = cleanNotes;
            return 'restored';
          }
          cfg.tickers.push({
            ticker: sym,
            status: 'active',
            notes: cleanNotes,
            growth_override: null,
          });
          return 'added';
        },
        addPassword,
        `Add ${sym} to ${portfolioName} (from the dashboard)`
      );
      const what = `${sym} ${result === 'restored' ? 'restored to' : 'added to'} ${portfolioName}.`;
      onCommitted?.({ what, actionsUrl: ghActionsUrl(session) });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add stock.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const sym = (removeTicker || '').trim().toUpperCase();
    const reason = removeReason.trim();
    if (!sym) return;
    if (!reason) {
      setErrorMsg('Please enter a removal reason (stored in the portfolio file).');
      return;
    }
    if (!ghConfig) {
      setErrorMsg('Saving to GitHub is not set up yet. Open "Set up saving" first.');
      setActiveTab('setup');
      return;
    }
    if (!removePassword) {
      setErrorMsg('Enter the site password.');
      return;
    }

    setBusy(true);
    try {
      const { session } = await commitPortfolioChange(
        portfolioId,
        (cfg) => {
          const target = cfg.tickers.find((x) => x.ticker.toUpperCase() === sym);
          if (!target) {
            throw new Error(`${sym} is not in Bourse/config/portfolios/${portfolioId}.json.`);
          }
          target.status = 'removed';
          target.removed_reason = reason;
        },
        removePassword,
        `Remove ${sym} from ${portfolioName}: ${reason} (from the dashboard)`
      );
      onCommitted?.({
        what: `${sym} removed from ${portfolioName} (${reason}).`,
        actionsUrl: ghActionsUrl(session),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove stock.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await encryptAndSaveToken(owner, repo, branch, pat, setupPassword);
      setGhConfig(res.locked);
      setPat('');
      setSetupPassword('');
      setSuccessMsg(
        `Saving is set up for ${res.owner}/${res.repo} (${res.branch}). The encrypted token has been committed to Bourse/assets/github-token.js.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save encrypted token.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
      >
        {/* Modal Header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderBottomColor: 'var(--b-border)' }}
        >
          <div>
            <h2 id="manage-modal-title" className="text-base font-bold tracking-tight">
              {activeTab === 'add'
                ? `Add stock to ${portfolioName}`
                : activeTab === 'remove'
                  ? `Remove ${removeTicker} from ${portfolioName}`
                  : 'GitHub Saving Setup'}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--b-muted)' }}>
              Commits directly to{' '}
              <code className="font-mono-num">
                Bourse/config/portfolios/{portfolioId}.json
              </code>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1.5 rounded-lg transition-colors hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--b-muted)' }}
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs (Add / Setup, or Remove / Setup) */}
        <div
          className="flex items-center gap-1 px-5 pt-3 border-b text-xs font-semibold"
          style={{ borderBottomColor: 'var(--b-border)' }}
        >
          {mode !== 'remove' && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('add');
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors cursor-pointer"
              style={{
                borderBottomColor: activeTab === 'add' ? 'var(--b-accent)' : 'transparent',
                color: activeTab === 'add' ? 'var(--b-accent)' : 'var(--b-muted)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Add stock
            </button>
          )}
          {mode === 'remove' && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('remove');
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors cursor-pointer"
              style={{
                borderBottomColor: activeTab === 'remove' ? 'var(--b-tier1-text)' : 'transparent',
                color: activeTab === 'remove' ? 'var(--b-tier1-text)' : 'var(--b-muted)',
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove {removeTicker}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActiveTab('setup');
              setErrorMsg(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 border-b-2 transition-colors cursor-pointer"
            style={{
              borderBottomColor: activeTab === 'setup' ? 'var(--b-accent)' : 'transparent',
              color: activeTab === 'setup' ? 'var(--b-accent)' : 'var(--b-muted)',
            }}
          >
            <Settings className="w-3.5 h-3.5" />
            {ghConfig ? 'Saving configured · change token' : 'Set up saving (one time)'}
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4">
          {errorMsg && (
            <div
              className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium"
              style={{ background: 'var(--b-tier1-bg)', color: 'var(--b-tier1-text)' }}
              role="alert"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium"
              style={{ background: 'var(--b-tier4-bg)', color: 'var(--b-tier4-text)' }}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {!checkingConfig && !ghConfig && activeTab !== 'setup' && (
            <div
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-xs"
              style={{ background: 'var(--b-tier2-bg)', color: 'var(--b-tier2-text)' }}
            >
              <span>GitHub saving isn&apos;t set up yet. Lock a fine-grained PAT once first.</span>
              <button
                type="button"
                onClick={() => setActiveTab('setup')}
                className="shrink-0 px-2.5 py-1 rounded-lg font-semibold underline cursor-pointer"
              >
                Set up now
              </button>
            </div>
          )}

          {/* TAB 1: ADD STOCK */}
          {activeTab === 'add' && (
            <form onSubmit={handleAddSubmit} className="space-y-3.5" autoComplete="off">
              <div className="relative">
                <label className="block text-xs font-semibold mb-1" htmlFor="manage-add-ticker">
                  Ticker or company name
                </label>
                <div className="relative">
                  <Search
                    className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--b-muted)' }}
                  />
                  <input
                    id="manage-add-ticker"
                    type="text"
                    value={tickerInput}
                    onChange={(e) => {
                      setTickerInput(e.target.value);
                      setPickedSummary(null);
                    }}
                    onKeyDown={(e) => {
                      if (!suggestOpen || !suggestions.length) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setActiveIdx((i) => (i + 1) % suggestions.length);
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
                      } else if (e.key === 'Enter' && activeIdx >= 0) {
                        e.preventDefault();
                        pickSuggestion(suggestions[activeIdx]);
                      }
                    }}
                    placeholder="e.g. NVDA, Nvidia, BESI.AS, PNG.V"
                    spellCheck={false}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    style={{
                      background: 'var(--b-surface-alt)',
                      borderColor: 'var(--b-border)',
                      color: 'var(--b-text)',
                    }}
                    required
                  />
                </div>
                {searching && (
                  <p className="text-[11px] mt-1" style={{ color: 'var(--b-muted)' }}>
                    Searching symbols…
                  </p>
                )}
                {suggestOpen && suggestions.length > 0 && (
                  <ul
                    className="absolute z-20 left-0 right-0 mt-1 rounded-xl border shadow-lg max-h-56 overflow-y-auto p-1"
                    style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
                    role="listbox"
                  >
                    {suggestions.map((item, idx) => {
                      const inList = item.yahoo ? existingSet.has(item.yahoo.toUpperCase()) : false;
                      return (
                        <li
                          key={`${item.symbol}-${item.mic}-${idx}`}
                          role="option"
                          aria-selected={idx === activeIdx}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            pickSuggestion(item);
                          }}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors"
                          style={{
                            background: idx === activeIdx ? 'var(--b-accent-soft)' : 'transparent',
                          }}
                        >
                          <div className="min-w-0">
                            <span className="font-mono-num font-bold mr-2">{item.yahoo}</span>
                            <span className="truncate" style={{ color: 'var(--b-muted)' }}>
                              {item.name}
                            </span>
                          </div>
                          <span className="shrink-0 text-[11px]" style={{ color: 'var(--b-muted)' }}>
                            {inList ? (
                              <span style={{ color: 'var(--b-accent)' }}>in watchlist</span>
                            ) : (
                              [item.exchange, item.us ? '' : item.country].filter(Boolean).join(' · ')
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {pickedSummary && (
                  <p className="text-xs mt-1 font-medium" style={{ color: 'var(--b-tier4-text)' }}>
                    Ready to add: {pickedSummary}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="manage-add-notes">
                  Sustainability notes <span style={{ color: 'var(--b-muted)' }}>(optional)</span>
                </label>
                <input
                  id="manage-add-notes"
                  type="text"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Key thesis, growth durability, risks…"
                  className="w-full px-3 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  style={{
                    background: 'var(--b-surface-alt)',
                    borderColor: 'var(--b-border)',
                    color: 'var(--b-text)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="manage-add-pw">
                  Site password
                </label>
                <input
                  id="manage-add-pw"
                  type="password"
                  value={addPassword}
                  onChange={(e) => setAddPassword(e.target.value)}
                  placeholder="Required to decrypt the saved GitHub token"
                  autoComplete="current-password"
                  className="w-full px-3 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  style={{
                    background: 'var(--b-surface-alt)',
                    borderColor: 'var(--b-border)',
                    color: 'var(--b-text)',
                  }}
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--b-border)', color: 'var(--b-muted)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white transition-opacity disabled:opacity-50 cursor-pointer"
                  style={{ background: 'var(--b-accent)' }}
                >
                  {busy ? 'Committing to GitHub…' : 'Add to watchlist'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: REMOVE STOCK */}
          {activeTab === 'remove' && (
            <form onSubmit={handleRemoveSubmit} className="space-y-3.5" autoComplete="off">
              <p className="text-xs leading-relaxed" style={{ color: 'var(--b-muted)' }}>
                Marks <strong style={{ color: 'var(--b-text)' }}>{removeTicker}</strong> as{' '}
                <code className="font-mono-num">&quot;status&quot;: &quot;removed&quot;</code> in the
                portfolio file. History is preserved and nothing is deleted.
              </p>

              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="manage-rm-reason">
                  Removal reason <span style={{ color: 'var(--b-muted)' }}>(required)</span>
                </label>
                <input
                  id="manage-rm-reason"
                  type="text"
                  value={removeReason}
                  onChange={(e) => setRemoveReason(e.target.value)}
                  placeholder="e.g. thesis changed, growth decelerating, acquired"
                  className="w-full px-3 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  style={{
                    background: 'var(--b-surface-alt)',
                    borderColor: 'var(--b-border)',
                    color: 'var(--b-text)',
                  }}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" htmlFor="manage-rm-pw">
                  Site password
                </label>
                <input
                  id="manage-rm-pw"
                  type="password"
                  value={removePassword}
                  onChange={(e) => setRemovePassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full px-3 py-2 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  style={{
                    background: 'var(--b-surface-alt)',
                    borderColor: 'var(--b-border)',
                    color: 'var(--b-text)',
                  }}
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--b-border)', color: 'var(--b-muted)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white transition-opacity disabled:opacity-50 cursor-pointer"
                  style={{ background: '#DC2626' }}
                >
                  {busy ? 'Committing…' : `Remove ${removeTicker}`}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: GITHUB TOKEN SETUP */}
          {activeTab === 'setup' && (
            <form onSubmit={handleSetupSubmit} className="space-y-3" autoComplete="off">
              <p className="text-xs leading-relaxed" style={{ color: 'var(--b-muted)' }}>
                Encrypts your fine-grained GitHub token with your site password (AES-256-GCM,
                600,000 PBKDF2-SHA256 rounds) and commits only the encrypted ciphertext to{' '}
                <code className="font-mono-num">Bourse/assets/github-token.js</code>.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Owner</label>
                  <input
                    type="text"
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    placeholder="github-user"
                    className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono-num"
                    style={{
                      background: 'var(--b-surface-alt)',
                      borderColor: 'var(--b-border)',
                      color: 'var(--b-text)',
                    }}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Repository</label>
                  <input
                    type="text"
                    value={repo}
                    onChange={(e) => setRepo(e.target.value)}
                    placeholder="ggthai"
                    className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono-num"
                    style={{
                      background: 'var(--b-surface-alt)',
                      borderColor: 'var(--b-border)',
                      color: 'var(--b-text)',
                    }}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Branch</label>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="main"
                    className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono-num"
                    style={{
                      background: 'var(--b-surface-alt)',
                      borderColor: 'var(--b-border)',
                      color: 'var(--b-text)',
                    }}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Fine-grained GitHub token (Contents: Read &amp; write)
                </label>
                <input
                  type="password"
                  value={pat}
                  onChange={(e) => setPat(e.target.value)}
                  placeholder="github_pat_…"
                  autoComplete="off"
                  className="w-full px-3 py-2 rounded-xl border text-xs font-mono-num"
                  style={{
                    background: 'var(--b-surface-alt)',
                    borderColor: 'var(--b-border)',
                    color: 'var(--b-text)',
                  }}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Site password</label>
                <input
                  type="password"
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--b-surface-alt)',
                    borderColor: 'var(--b-border)',
                    color: 'var(--b-text)',
                  }}
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <a
                  href="https://github.com/settings/personal-access-tokens/new"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                  style={{ color: 'var(--b-accent)' }}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Create fine-grained token
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white transition-opacity disabled:opacity-50 cursor-pointer"
                  style={{ background: 'var(--b-accent)' }}
                >
                  {busy ? 'Encrypting & saving…' : 'Lock and save to GitHub'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default ManageStockModal;
