import type { ExpenseAccount } from '../../../core/lib/services';
import type { TripPayment } from '../lib/budgetLink';
import { formatEuros, parseEurosToCents } from '../lib/money';

/**
 * « Payé avec » et, si besoin, une partie payée avec un autre compte
 * (02/12/2026) : Pluxee ne couvre pas toujours tout le ticket. Partagé par
 * « Terminer la course » et « Modifier le paiement » d'une course passée.
 */
export interface PaymentState {
  /** Le compte choisi ; `null` = le premier (le principal), tant qu'on n'a rien touché. */
  accountId: string | null;
  split: boolean;
  otherId: string | null;
  otherAmount: string;
}

export const EMPTY_PAYMENT: PaymentState = { accountId: null, split: false, otherId: null, otherAmount: '' };

const mainId = (state: PaymentState, accounts: readonly ExpenseAccount[]) => state.accountId ?? accounts[0]?.id ?? '';

function otherOf(state: PaymentState, accounts: readonly ExpenseAccount[]) {
  const main = mainId(state, accounts);
  const others = accounts.filter((a) => a.id !== main);
  const id = state.otherId !== null && others.some((a) => a.id === state.otherId) ? state.otherId : (others[0]?.id ?? '');
  return { others, id };
}

/**
 * Ce que l'état veut dire pour le budget : le compte seul, ou les parties
 * (la première prend le reste). `error` si l'autre partie ne tient pas.
 */
export function readPayment(
  state: PaymentState,
  accounts: readonly ExpenseAccount[],
  totalCents: number,
): { accountId?: string; payments?: TripPayment[]; error?: string } {
  if (accounts.length < 2) return {};
  const main = mainId(state, accounts);
  const base = main ? { accountId: main } : {};
  if (!state.split) return base;
  const part = parseEurosToCents(state.otherAmount);
  if (part === null || part <= 0) return { error: 'Indique ce que tu as payé avec l’autre compte (par exemple 1,00).' };
  if (part >= totalCents) return { error: 'La partie payée avec l’autre compte doit être plus petite que le total.' };
  const other = otherOf(state, accounts).id;
  return {
    ...base,
    payments: [
      { ...(main ? { accountId: main } : {}), amountCents: totalCents - part },
      { ...(other ? { accountId: other } : {}), amountCents: part },
    ],
  };
}

interface Props {
  accounts: readonly ExpenseAccount[];
  totalCents: number | null;
  state: PaymentState;
  onChange: (state: PaymentState) => void;
}

export function PaymentFields({ accounts, totalCents, state, onChange }: Props) {
  if (accounts.length < 2) return null;
  const main = mainId(state, accounts);
  const other = otherOf(state, accounts);
  const part = parseEurosToCents(state.otherAmount);
  const mainAccount = accounts.find((a) => a.id === main);
  return (
    <div className="field">
      <label>Payé avec</label>
      <div className="courses-pay-with" role="group" aria-label="Payé avec">
        {accounts.map((account) => (
          <button
            key={account.id || 'principal'}
            type="button"
            className={`courses-pay-chip${main === account.id ? ' on' : ''}`}
            aria-pressed={main === account.id}
            onClick={() => onChange({ ...state, accountId: account.id })}
          >
            <span aria-hidden="true">{account.emoji}</span> {account.name}
          </button>
        ))}
      </div>
      {!state.split ? (
        <button type="button" className="courses-split-toggle" onClick={() => onChange({ ...state, split: true })}>
          ＋ Payer une partie avec un autre compte
        </button>
      ) : (
        <div className="courses-split" role="group" aria-label="Une partie avec un autre compte">
          <div className="courses-split-head">
            <span>Une partie avec</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange({ ...state, split: false })}>
              Retirer
            </button>
          </div>
          <div className="courses-pay-with">
            {other.others.map((account) => (
              <button
                key={account.id || 'principal'}
                type="button"
                className={`courses-pay-chip${other.id === account.id ? ' on' : ''}`}
                aria-pressed={other.id === account.id}
                onClick={() => onChange({ ...state, otherId: account.id })}
              >
                <span aria-hidden="true">{account.emoji}</span> {account.name}
              </button>
            ))}
          </div>
          <input
            type="text"
            inputMode="decimal"
            aria-label="Montant payé avec l’autre compte (€)"
            placeholder="Montant (€)"
            value={state.otherAmount}
            onChange={(e) => onChange({ ...state, otherAmount: e.target.value })}
          />
          {totalCents !== null && part !== null && part > 0 && part < totalCents && (
            <span className="field-hint">
              Le reste, {formatEuros(totalCents - part)}, avec {mainAccount?.name ?? 'le compte principal'}.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
