/**
 * Le lien avec le budget — bibliothèque pure (étape 6, docs/etude-courses.md
 * §18). Comète ne connaît pas Astra : elle décrit la dépense, le service du
 * socle (`core/lib/services.ts`) la transmet à qui sait l'enregistrer.
 */
import type { ExpenseRequest } from '../../../core/lib/services';
import type { Trip } from './types';

/** La catégorie demandée au budget — celle des catégories de départ d'Astra. */
export const BUDGET_CATEGORY = 'Courses';

/**
 * La référence d'une course côté budget. Le numéro de course plutôt que
 * l'identifiant en base : une restauration de sauvegarde régénère les
 * identifiants, mais garde les numéros — le lien survit donc à une
 * restauration.
 */
export function tripRef(trip: Pick<Trip, 'number'>): string {
  return `comete:course:${trip.number}`;
}

/** La dépense qui correspond à une course : son total, son jour, son magasin. */
export function expenseForTrip(trip: Pick<Trip, 'number' | 'day' | 'storeName' | 'totalCents'>): ExpenseRequest {
  return {
    ref: tripRef(trip),
    day: trip.day,
    label: trip.storeName ? `Courses — ${trip.storeName}` : 'Courses',
    amountCents: trip.totalCents,
    categoryName: BUDGET_CATEGORY,
    note: `Courses, course n° ${trip.number}`,
  };
}

/**
 * Une partie du paiement d'une course (02/12/2026) : 19,70 € sur la carte
 * Pluxee, le reste, 1 €, sur le compte en banque — la carte de titres-
 * restaurant ne couvre souvent pas tout le ticket. Sans `accountId` : le
 * compte principal.
 */
export interface TripPayment {
  accountId?: string;
  amountCents: number;
}

/**
 * Les références d'une course côté budget : la première partie garde celle
 * d'avant (« comete:course:4 »), pour que tout ce qui la cherche la trouve
 * encore (« dans le budget », le contenu de la course dans Budget) ; les
 * suivantes prennent « :2 », « :3 ». `MAX_PAYMENTS` borne ce qu'on retire.
 */
export const MAX_PAYMENTS = 4;
export function tripRefs(trip: Pick<Trip, 'number'>): string[] {
  return Array.from({ length: MAX_PAYMENTS }, (_, i) => (i === 0 ? tripRef(trip) : `${tripRef(trip)}:${i + 1}`));
}

/**
 * Le paiement en plusieurs parties, ramené au total de la course : les parties
 * après la première gardent leur montant, **la première prend le reste** —
 * c'est ce qu'on lit au ticket (« 1 € en carte bancaire, le reste en Pluxee »)
 * et le total ne peut jamais être dépassé ni manquer d'un centime.
 * Rend `null` si les autres parties couvrent déjà tout le total.
 */
export function splitPayments(totalCents: number, payments: readonly TripPayment[]): TripPayment[] | null {
  if (payments.length <= 1) return [{ ...(payments[0]?.accountId ? { accountId: payments[0].accountId } : {}), amountCents: totalCents }];
  const others = payments.slice(1).filter((p) => p.amountCents > 0);
  const rest = totalCents - others.reduce((sum, p) => sum + p.amountCents, 0);
  if (rest <= 0) return null;
  return [{ ...(payments[0].accountId ? { accountId: payments[0].accountId } : {}), amountCents: rest }, ...others];
}

/**
 * Les dépenses d'une course : une seule, comme avant, ou une par compte
 * quand elle a été payée en plusieurs fois. Un paiement impossible (les
 * autres parties dépassent le total) retombe sur une seule dépense, au
 * compte de la première partie : rien n'est perdu, on corrige dans Budget.
 */
export function expensesForTrip(
  trip: Pick<Trip, 'number' | 'day' | 'storeName' | 'totalCents'>,
  payments: readonly TripPayment[] = [],
): ExpenseRequest[] {
  const base = expenseForTrip(trip);
  const parts = splitPayments(trip.totalCents, payments) ?? splitPayments(trip.totalCents, payments.slice(0, 1))!;
  const refs = tripRefs(trip);
  return parts.slice(0, MAX_PAYMENTS).map((part, i) => ({
    ...base,
    ref: refs[i],
    amountCents: part.amountCents,
    ...(parts.length > 1 ? { note: `${base.note} — partie ${i + 1} sur ${parts.length}` } : {}),
    ...(part.accountId ? { accountId: part.accountId } : {}),
  }));
}

/**
 * Ce que « Terminer la course » demande au budget, gardé tel quel dans la
 * file hors ligne : un compte (30/10/2026), ou le paiement en parties
 * (02/12/2026). Une course mise en file avant le paiement en parties n'a que
 * `accountId` : elle se lit toujours.
 */
export interface TripBudget {
  accountId?: string;
  payments?: TripPayment[];
}

export function paymentsOf(budget: TripBudget): TripPayment[] {
  if (budget.payments && budget.payments.length > 0) return budget.payments;
  return budget.accountId ? [{ accountId: budget.accountId, amountCents: 0 }] : [];
}
