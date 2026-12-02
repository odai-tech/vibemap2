import { useEffect, useId, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Flag, X } from 'lucide-react';
import { REPORT_REASONS, type ReportReason } from '@shared/types';
import { useStore, toast } from '@/state/store';
import { closeReport, submitReport } from '@/state/actions';
import { GhostButton, GradientButton } from '@/components/ui/bits';

const REASON_LABELS: Record<ReportReason, string> = {
  spam: 'Spam or scam',
  harassment: 'Harassment or abuse',
  unsafe: 'Unsafe meetup or threat',
  fake: 'Fake event or impersonation',
  other: 'Something else',
};

export function ReportDialog() {
  const draft = useStore((s) => s.reportDraft);
  const [reason, setReason] = useState<ReportReason>('spam');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (draft) {
      setReason('spam');
      setDetails('');
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [draft]);

  if (!draft) return null;

  const submit = async () => {
    setBusy(true);
    try {
      await submitReport(reason, details.trim());
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Report failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => {
        if (ref.current) ref.current.returnValue = '';
        closeReport();
      }}
      onClick={(e) => {
        if (e.target === ref.current) closeReport();
      }}
      className="m-auto w-[min(420px,calc(100vw-2rem))] rounded-3xl glass-strong p-5 text-frost backdrop:bg-black/65 backdrop:backdrop-blur-xs shadow-2xl"
    >
      <div className="flex items-center justify-between mb-2">
        <span className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-rose-300">
          <Flag size={13} /> Trust &amp; Safety
        </span>
        <button
          type="button"
          onClick={closeReport}
          aria-label="Close report dialog"
          className="w-7 h-7 rounded-full glass flex items-center justify-center text-mist hover:text-frost cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <h3 id={titleId} className="font-display font-bold text-lg leading-snug">
        Report {draft.label}
      </h3>
      <p className="text-xs text-mist mt-1 mb-3">
        {draft.targetType === 'pin'
          ? 'Reporting a pin immediately hides it from your map.'
          : 'Reports help keep VibeMap welcoming and safe.'}
      </p>

      <div className="space-y-1.5 mb-3">
        {REPORT_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setReason(r)}
            className={clsx(
              'w-full text-left rounded-xl px-3.5 py-2.5 text-sm font-medium border cursor-pointer transition-colors',
              reason === r ? 'bg-rose-500/15 border-rose-400/50 text-rose-200' : 'glass text-mist hover:text-frost',
            )}
          >
            {REASON_LABELS[r]}
          </button>
        ))}
      </div>

      <textarea
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        maxLength={400}
        rows={2}
        placeholder="Optional context…"
        aria-label="Additional details"
        className="w-full bg-ink/55 border border-line rounded-xl px-3.5 py-2.5 text-sm text-frost placeholder-faint outline-none focus:border-rose-400/50 resize-none"
      />

      <div className="mt-4 flex gap-2 justify-end">
        <GhostButton onClick={closeReport} className="!py-2.5">
          Cancel
        </GhostButton>
        <GradientButton onClick={() => void submit()} loading={busy} className="!py-2.5">
          Submit report
        </GradientButton>
      </div>
    </dialog>
  );
}
