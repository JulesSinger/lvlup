import type { FoodKind, Typology } from '../lib/typology';
import type {
  ClosePlan,
  Item,
  ItemInput,
  ListEntry,
  ListEntryPatch,
  ListTemplate,
  Store,
  TemplateLine,
  TemplateLinePatch,
  TemplatePatch,
  Trip,
  TripItem,
} from '../lib/types';

/**
 * La part du module dans une sauvegarde. Le socle n'en connaît pas la
 * forme : il se contente d'assembler les sections que les modules lui
 * donnent (voir `core/data/backup.ts`).
 */
export interface CoursesBackup {
  items: Item[];
  stores: Store[];
  list: ListEntry[];
  trips: Trip[];
  tripItems: TripItem[];
  /** Les modèles de liste (§20) ; absents d'une sauvegarde d'avant le 28/11/2026. */
  templates?: ListTemplate[];
  templateLines?: TemplateLine[];
}

/** Contrat de stockage du module courses (Comète). */
export interface CoursesStore {
  listItems(): Promise<Item[]>;
  /**
   * `id` choisi par l'app (hors ligne, 09/11/2026) : rejouer la création ne
   * crée pas un second article, elle rend celui déjà là.
   */
  createItem(input: ItemInput, id?: string): Promise<Item>;
  updateItem(id: string, patch: Partial<ItemInput>): Promise<void>;
  /** Retire aussi l'article de la liste en cours ; l'historique le garde, figé. */
  deleteItem(id: string): Promise<void>;

  listStores(): Promise<Store[]>;
  createStore(name: string, id?: string): Promise<Store>;
  renameStore(id: string, name: string): Promise<void>;
  /** Les courses passées gardent le nom figé du magasin. */
  deleteStore(id: string): Promise<void>;

  /** La liste en cours. */
  listEntries(): Promise<ListEntry[]>;
  /** `id` choisi par l'app : rejouable sans doublon, comme `createItem`. */
  addEntry(itemId: string, quantity?: string, note?: string, id?: string): Promise<ListEntry>;
  updateEntry(id: string, patch: ListEntryPatch): Promise<void>;
  removeEntry(id: string): Promise<void>;

  /** Les courses faites, de la plus récente à la plus ancienne. */
  listTrips(): Promise<Trip[]>;
  /** Ce qui a été acheté, toutes courses confondues. */
  listTripItems(): Promise<TripItem[]>;
  /**
   * Termine une course d'un bloc : tout le plan s'applique, ou rien
   * (transaction côté Supabase). Un numéro de course déjà pris est refusé —
   * une même course ne peut pas être enregistrée deux fois.
   */
  closeTrip(plan: ClosePlan): Promise<Trip>;
  /**
   * Règle la typologie d'une ligne de course sans article du catalogue
   * (`null` : revenir à la devinette). Pour une ligne qui a un article, on
   * règle l'article (`updateItem`) : toutes ses courses le suivent.
   */
  classifyTripItem(id: string, typology: Typology | null, foodKind: FoodKind | null): Promise<void>;
  /**
   * Corrige le total d'une course terminée (02/12/2026) — le ticket fait foi,
   * même après coup. Rien d'autre ne change : ni la liste, ni la récurrence.
   */
  updateTripTotal(id: string, totalCents: number): Promise<Trip>;
  /** Supprime une course et ce qui y a été acheté ; la liste n'est pas touchée. */
  deleteTrip(id: string): Promise<void>;

  /**
   * Les modèles de liste (docs/etude-courses.md §20). Écrits à tête reposée,
   * hors de la file hors ligne ; seul les appliquer passe par la liste, donc
   * par la file (`courseWriter`).
   */
  listTemplates(): Promise<ListTemplate[]>;
  listTemplateLines(): Promise<TemplateLine[]>;
  createTemplate(name: string, emoji?: string, id?: string): Promise<ListTemplate>;
  updateTemplate(id: string, patch: TemplatePatch): Promise<void>;
  /** Ses lignes partent avec lui ; la liste en cours n'est pas touchée. */
  deleteTemplate(id: string): Promise<void>;
  addTemplateLine(templateId: string, itemId: string, quantity?: string, note?: string, id?: string): Promise<TemplateLine>;
  updateTemplateLine(id: string, patch: TemplateLinePatch): Promise<void>;
  removeTemplateLine(id: string): Promise<void>;

  /** Sa section de la sauvegarde — le socle ne fait que l'assembler. */
  exportData(): Promise<CoursesBackup>;
  importData(data: CoursesBackup): Promise<void>;
}
