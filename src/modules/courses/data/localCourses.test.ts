import { beforeEach, describe, expect, it } from 'vitest';
import type { ClosePlan } from '../lib/types';
import { LocalCourses } from './localCourses';

/**
 * Le module s'appuie sur localStorage ; en environnement Node on en fournit
 * une version minimale plutôt que de tirer tout un DOM — même motif que
 * `modules/nutrition/data/localNutrition.test.ts`.
 */
const memory = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
} as Storage;

describe('LocalCourses', () => {
  let store: LocalCourses;

  beforeEach(() => {
    memory.clear();
    store = new LocalCourses();
  });

  it('crée un article ponctuel par défaut, rayon « autre »', async () => {
    const item = await store.createItem({ name: 'Piles' });
    expect(item).toMatchObject({ aisle: 'autre', recurrence: null, defaultQuantity: '', lastTripNumber: null });
  });

  it('ajoute, coche et prixe une ligne de la liste', async () => {
    const lait = await store.createItem({ name: 'Lait', aisle: 'cremerie', recurrence: 1 });
    const entry = await store.addEntry(lait.id, '2');
    await store.updateEntry(entry.id, { checked: true, priceCents: 238 });
    expect(await store.listEntries()).toEqual([{ ...entry, checked: true, priceCents: 238 }]);
  });

  it('supprimer un article le retire de la liste mais garde l’historique, figé', async () => {
    const lait = await store.createItem({ name: 'Lait' });
    await store.addEntry(lait.id);
    await store.closeTrip(plan({ items: [{ itemId: lait.id, name: 'Lait', aisle: 'cremerie', quantity: '1', priceCents: 119 }] }));
    await store.deleteItem(lait.id);
    expect(await store.listEntries()).toEqual([]);
    const [bought] = await store.listTripItems();
    expect(bought).toMatchObject({ itemId: null, name: 'Lait', priceCents: 119 });
  });

  it('supprimer un magasin garde son nom figé sur les courses passées', async () => {
    const shop = await store.createStore('Carrefour');
    await store.closeTrip(plan({ trip: { storeId: shop.id, storeName: 'Carrefour' } }));
    await store.deleteStore(shop.id);
    const [trip] = await store.listTrips();
    expect(trip).toMatchObject({ storeId: null, storeName: 'Carrefour' });
  });

  it('terminer une course applique tout le plan d’un bloc', async () => {
    const lait = await store.createItem({ name: 'Lait', recurrence: 1, defaultQuantity: '2' });
    const piles = await store.createItem({ name: 'Piles' });
    const eLait = await store.addEntry(lait.id, '2');
    const ePiles = await store.addEntry(piles.id);

    const trip = await store.closeTrip(
      plan({
        items: [
          { itemId: lait.id, name: 'Lait', aisle: 'cremerie', quantity: '2', priceCents: 238 },
          { itemId: piles.id, name: 'Piles', aisle: 'autre', quantity: '', priceCents: 599 },
        ],
        purchasedItemIds: [lait.id, piles.id],
        removeEntryIds: [eLait.id, ePiles.id],
        addItemIds: [lait.id],
      }),
    );

    expect(trip.number).toBe(1);
    expect((await store.listTripItems()).map((t) => t.tripId)).toEqual([trip.id, trip.id]);
    expect((await store.listItems()).map((i) => i.lastTripNumber)).toEqual([1, 1]);
    // Le lait (habituel) revient, avec sa quantité par défaut ; les piles non.
    const list = await store.listEntries();
    expect(list.map((e) => [e.itemId, e.quantity, e.checked])).toEqual([[lait.id, '2', false]]);
  });

  it('ne remet jamais deux fois un article sur la liste', async () => {
    const lait = await store.createItem({ name: 'Lait', recurrence: 1 });
    await store.addEntry(lait.id); // pas coché : il reste sur la liste
    await store.closeTrip(plan({ addItemIds: [lait.id] }));
    expect(await store.listEntries()).toHaveLength(1);
  });

  it('refuse d’enregistrer deux fois la même course (même numéro)', async () => {
    await store.closeTrip(plan());
    await expect(store.closeTrip(plan())).rejects.toThrow();
    expect(await store.listTrips()).toHaveLength(1);
  });

  it('liste les courses de la plus récente à la plus ancienne ; en supprimer une emporte ses articles', async () => {
    await store.closeTrip(plan({ items: [{ itemId: null, name: 'Pain', aisle: 'boulangerie', quantity: '', priceCents: null }] }));
    const second = await store.closeTrip(plan({ trip: { number: 2 } }));
    expect((await store.listTrips()).map((t) => t.number)).toEqual([2, 1]);
    const first = (await store.listTrips())[1];
    await store.deleteTrip(first.id);
    expect((await store.listTrips()).map((t) => t.id)).toEqual([second.id]);
    expect(await store.listTripItems()).toEqual([]);
  });

  it('corrige le total d’une course terminée, sans rien toucher d’autre', async () => {
    const trip = await store.closeTrip(plan());
    const fixed = await store.updateTripTotal(trip.id, 2070);
    expect(fixed).toEqual({ ...trip, totalCents: 2070 });
    expect((await store.listTrips())[0].totalCents).toBe(2070);
    await expect(store.updateTripTotal(trip.id, -1)).rejects.toThrow();
  });

  it('la sauvegarde fait l’aller-retour sans rien perdre', async () => {
    const lait = await store.createItem({ name: 'Lait', recurrence: 3 });
    await store.createStore('Leclerc');
    await store.addEntry(lait.id, '1');
    await store.closeTrip(plan({ items: [{ itemId: lait.id, name: 'Lait', aisle: 'cremerie', quantity: '1', priceCents: 119 }] }));
    const backup = await store.exportData();
    memory.clear();
    await store.importData(backup);
    expect(await store.exportData()).toEqual(backup);
  });

  it('préserve les sections des autres modules dans le blob local partagé', async () => {
    localStorage.setItem('palier.v1', JSON.stringify({ nutritionFoods: [{ id: 'x' }] }));
    await store.createItem({ name: 'Lait' });
    const raw = JSON.parse(localStorage.getItem('palier.v1') ?? '{}');
    expect(raw.nutritionFoods).toEqual([{ id: 'x' }]);
    expect(raw.coursesItems).toHaveLength(1);
  });

  it('garde la typologie choisie d’un article, et règle une ligne sans article (docs/etude-courses-typologies.md)', async () => {
    const kit = await store.createItem({ name: 'Kit de préparation', aisle: 'epicerie_salee' });
    expect(kit).toMatchObject({ typology: null, foodKind: null });
    await store.updateItem(kit.id, { typology: 'alimentation', foodKind: 'plaisir' });
    expect((await store.listItems()).find((i) => i.id === kit.id)).toMatchObject({ typology: 'alimentation', foodKind: 'plaisir' });
    await store.closeTrip(plan({ items: [{ itemId: null, name: 'Abattant WC', aisle: 'autre', quantity: '1', priceCents: 2390 }] }));
    const line = (await store.listTripItems()).find((t) => t.name === 'Abattant WC')!;
    await store.classifyTripItem(line.id, 'maison', 'plaisir');
    expect((await store.listTripItems()).find((t) => t.id === line.id)).toMatchObject({ typology: 'maison', foodKind: null });
  });
});

/** Un plan de clôture minimal, à compléter par cas. */
function plan(overrides: { trip?: Partial<ClosePlan['trip']> } & Partial<Omit<ClosePlan, 'trip'>> = {}): ClosePlan {
  return {
    items: [],
    purchasedItemIds: [],
    removeEntryIds: [],
    addItemIds: [],
    ...overrides,
    trip: { number: 1, day: '2026-09-25', storeId: null, storeName: '', totalCents: 0, note: '', ...overrides.trip },
  };
}

describe('LocalCourses, hors ligne (09/11/2026)', () => {
  beforeEach(() => memory.clear());

  it('un article, une ligne ou un magasin créés avec leur id se rejouent sans doublon', async () => {
    const store = new LocalCourses();
    const item = await store.createItem({ name: 'Lait' }, 'item-1');
    expect(await store.createItem({ name: 'Lait' }, 'item-1')).toEqual(item);
    const entry = await store.addEntry('item-1', '2', '', 'entry-1');
    expect(await store.addEntry('item-1', '2', '', 'entry-1')).toEqual(entry);
    const shop = await store.createStore('Auchan', 'store-1');
    expect(await store.createStore('Auchan', 'store-1')).toEqual(shop);
    expect(await store.listItems()).toHaveLength(1);
    expect(await store.listEntries()).toHaveLength(1);
    expect(await store.listStores()).toHaveLength(1);
  });

  it('les modèles de liste : lignes ordonnées, un article supprimé en sort, le modèle supprimé emporte ses lignes (§20)', async () => {
    const store = new LocalCourses();
    const lait = await store.createItem({ name: 'Lait' });
    const oeufs = await store.createItem({ name: 'Œufs' });
    const semaine = await store.createTemplate('  Semaine type ', '🍝');
    expect(semaine).toMatchObject({ name: 'Semaine type', emoji: '🍝', position: 0 });
    const raclette = await store.createTemplate('Raclette');
    expect(raclette.position).toBe(1);
    await expect(store.createTemplate('  ')).rejects.toThrow('nom');

    await store.addTemplateLine(semaine.id, lait.id, '1 L');
    const l2 = await store.addTemplateLine(semaine.id, oeufs.id, '6');
    expect(l2.position).toBe(1);
    await expect(store.addTemplateLine('inconnu', lait.id)).rejects.toThrow('modèle');
    await store.updateTemplateLine(l2.id, { quantity: '12' });
    await store.updateTemplate(semaine.id, { name: 'Ma semaine' });
    expect((await store.listTemplates()).map((t) => t.name)).toEqual(['Ma semaine', 'Raclette']);
    expect((await store.listTemplateLines()).map((l) => l.quantity)).toEqual(['1 L', '12']);

    await store.deleteItem(lait.id);
    expect((await store.listTemplateLines()).map((l) => l.itemId)).toEqual([oeufs.id]);
    const backup = await store.exportData();
    expect(backup.templates).toHaveLength(2);
    await store.deleteTemplate(semaine.id);
    expect(await store.listTemplateLines()).toEqual([]);
    await store.importData(backup);
    expect(await store.listTemplateLines()).toHaveLength(1);
    // Une sauvegarde d'avant les modèles se restaure sans eux.
    await store.importData({ ...backup, templates: undefined, templateLines: undefined });
    expect(await store.listTemplates()).toEqual([]);
  });
});
