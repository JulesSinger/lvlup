import { useEffect, useState } from 'react';
import type { ExpenseAccount } from '../../../core/lib/services';
import type { TripPayment } from '../lib/budgetLink';
import { formatDay } from '../lib/day';
import { centsToInput, parseEurosToCents } from '../lib/money';
import type { Trip } from '../lib/types';
import { EMPTY_PAYMENT, PaymentFields, readPayment, type PaymentState } from './PaymentFields';

interface Props {
  trip: Trip;
  /** La course est-elle déjà dans le budget ? Ses dépenses seront alors refaites. */
  inBudget: boolean;
  accounts: readonly ExpenseAccount[];
  onCancel: () => void;
  /** Rejette en cas d'échec : la fenêtre reste ouverte et remplie. */
  onConfirm: (totalCents: number, payment: { accountId?: string; payments?: TripPayment[] }) => Promise<void>;
}

/**
 * Corriger une course déjà terminée (02/12/2026) : le total du ticket, et
 * avec quoi elle a été payée — une course mise d'un bloc sur Pluxee alors
 * qu'un euro est parti de la carte bancaire. Budget suit : ses écritures de
 * la course sont refaites, rien n'est ajouté à côté.
 */
export function TripPaymentDialog({ trip, inBudget, accounts, onCancel, onConfirm }: Props) {
  const [total, setTotal] = useState(centsToInput(trip.totalCents));
  const [payment, setPayment] = useState<PaymentState>(EMPTY_PAYMENT);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const totalCents = parseEurosToCents(total);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  async function submit() {
    if (totalCents === null) {
      setError('Indique le total payé, comme sur le ticket (par exemple 20,70).');
      return;
    }
    const paid = inBudget ? readPayment(payment, accounts, totalCents) : {};
    if (paid.error) {
      setError(paid.error);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onConfirm(totalCents, paid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.');
      setSaving(false);
    }
  }

  return (
    <div className="overlay">
      <div className="modal courses-close-dialog" role="dialog" aria-modal="true" aria-label="Modifier la course">
        <div className="modal-head">
          <span className="modal-title">
            Course du {formatDay(trip.day)}
            {trip.storeName ? ` · ${trip.storeName}` : ''}
          </span>
          <button className="btn btn-ghost btn-sm" onClick={onCancel} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div className="field">
            <label htmlFor="courses-trip-total">Total payé (€)</label>
            <input
              id="courses-trip-total"
              type="text"
              inputMode="decimal"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              autoFocus
            />
          </div>
          {inBudget && accounts.length > 1 && (
            <>
              <PaymentFields accounts={accounts} totalCents={totalCents} state={payment} onChange={setPayment} />
              <p className="field-hint">Les dépenses de cette course dans Budget sont refaites avec ce paiement.</p>
            </>
          )}
          {inBudget && accounts.length <= 1 && <p className="field-hint">La dépense dans Budget suit le nouveau total.</p>}
          {error && <div className="notice error">{error}</div>}
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onCancel}>
            Annuler
          </button>
          <button className="btn btn-primary" onClick={() => void submit()} disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  );
}
