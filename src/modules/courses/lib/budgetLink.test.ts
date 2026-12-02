import { describe, expect, it } from 'vitest';
import { expenseForTrip, expensesForTrip, splitPayments, tripRef, tripRefs } from './budgetLink';

describe('tripRef', () => {
  it('une référence stable, fondée sur le numéro de course et préfixée par le module', () => {
    expect(tripRef({ number: 12 })).toBe('comete:course:12');
  });
});

describe('expenseForTrip', () => {
  it('le total, le jour et le magasin de la course, dans la catégorie Courses', () => {
    expect(expenseForTrip({ number: 3, day: '2026-09-26', storeName: 'Leclerc', totalCents: 4780 })).toEqual({
      ref: 'comete:course:3',
      day: '2026-09-26',
      label: 'Courses — Leclerc',
      amountCents: 4780,
      categoryName: 'Courses',
      note: 'Courses, course n° 3',
    });
  });

  it('sans magasin, un libellé simple', () => {
    expect(expenseForTrip({ number: 1, day: '2026-09-26', storeName: '', totalCents: 100 }).label).toBe('Courses');
  });
});

describe('paiement en plusieurs parties (02/12/2026)', () => {
  const trip = { number: 4, day: '2026-11-30', storeName: 'Auchan', totalCents: 2070 };

  it('un seul compte : une seule dépense, la référence d\'avant', () => {
    expect(expensesForTrip(trip, [{ accountId: 'pluxee', amountCents: 2070 }])).toEqual([{ ...expenseForTrip(trip), accountId: 'pluxee' }]);
    expect(expensesForTrip(trip)).toEqual([expenseForTrip(trip)]);
  });

  it('deux comptes : la première partie prend le reste, chaque partie sa référence et son compte', () => {
    const parts = expensesForTrip(trip, [{ accountId: 'pluxee', amountCents: 0 }, { amountCents: 100 }]);
    expect(parts.map((p) => [p.ref, p.amountCents, p.accountId])).toEqual([
      ['comete:course:4', 1970, 'pluxee'],
      ['comete:course:4:2', 100, undefined],
    ]);
    expect(parts[1].note).toBe('Courses, course n° 4 — partie 2 sur 2');
    expect(parts.reduce((s, p) => s + p.amountCents, 0)).toBe(2070);
  });

  it('une partie qui couvre tout le total est refusée, et retombe sur une seule dépense', () => {
    expect(splitPayments(2070, [{ amountCents: 0 }, { accountId: 'x', amountCents: 2070 }])).toBeNull();
    expect(expensesForTrip(trip, [{ accountId: 'pluxee', amountCents: 0 }, { amountCents: 5000 }])).toEqual([{ ...expenseForTrip(trip), accountId: 'pluxee' }]);
  });

  it('une partie à zéro est ignorée', () => {
    expect(splitPayments(2070, [{ amountCents: 0 }, { accountId: 'x', amountCents: 0 }])).toEqual([{ amountCents: 2070 }]);
  });

  it('les références à retirer couvrent toutes les parties', () => {
    expect(tripRefs({ number: 4 }).slice(0, 2)).toEqual(['comete:course:4', 'comete:course:4:2']);
  });
});
