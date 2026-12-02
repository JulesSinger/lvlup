# Courses — étude du cinquième module

*Étude de conception, écrite avant le code — même exercice que `docs/etude-nutrition.md`.
Objectif : savoir ce que fait le marché, ce qu'Atlas permet de construire sous sa contrainte
« gratuit à vie », et surtout comment se relier — ou non — à Astra, avant d'écrire une ligne.
Les décisions qui reviennent à Jules sont regroupées en fin de document (§11).*

Demande de Jules (25/09/2026) : « faire ma liste de courses, pouvoir choisir si certains
éléments sont répétitifs à chaque course ou d'autres ponctuels, pouvoir dire combien ça m'a
coûté pour chaque course. Peut-être faire un lien avec le module de gestion de budget ? »

---

## 1. Ce qui existe déjà, et sur quoi ce module s'appuie

Comme les quatre modules précédents, celui-ci hérite **gratuitement** du socle : comptes, Row
Level Security, synchronisation entre appareils, réglages, sauvegarde par module, hébergement.
Il suit la mécanique d'ajout de `CLAUDE.md` §3.

**Ce qui tombe à point :**

- **La file hors ligne est commune** depuis l'étape 7 de Cérès (`core/data/outbox.ts`). Cocher
  un article au sous-sol d'un supermarché, sans réseau, est exactement le cas pour lequel elle a
  été remontée au socle : ce module s'y branche sans chantier du socle.
- **Astra connaît déjà les courses.** Sa catégorie de départ « Courses » existe, et son import
  BoursoBank y range automatiquement la rubrique « Vie quotidienne / Alimentation »
  (`modules/budget/lib/boursobankImport.ts`). Autrement dit, **chaque paiement en supermarché
  arrive déjà dans Astra par le relevé bancaire** — c'est le fait qui décide du lien entre les
  deux modules (§7).

**Ce qui ne se réutilise pas** (`conventions.test.ts` interdit tout import entre modules) : le
scanner de code-barres de Cérès, sa recherche d'aliments, la manipulation des montants d'Astra
(`lib/amount.ts`). Ces quelques lignes se recopient ; le scanner, lui, est trop lourd pour être
dupliqué (§8).

**Ce qui est neuf dans le projet :** une liste qui **se remplit toute seule**. Rien dans Atlas
ne remet aujourd'hui un élément en attente parce qu'un cycle s'est terminé — c'est le cœur de
la demande (§3).

---

## 2. Le marché

| Application | Point fort | Modèle (2026) | Ce qu'on en retient |
|---|---|---|---|
| **Listonic** | retient les achats fréquents (« 70 % d'une liste est récurrente »), prix par article et total estimé, tri par rayon | gratuit avec publicité | la récurrence et le tri par rayon sont le standard |
| **Bring!** | une icône par article, listes partagées, import d'ingrédients depuis des sites de recettes | gratuit avec publicité | visuel, facile à adopter |
| **AnyList** | recettes vers liste, partage soigné | 10 à 15 $/an | les recettes, plus tard peut-être |
| **OurGroceries** | la synchro la plus rapide entre membres d'un foyer | gratuit avec pub, ou 20 $ une fois | la liste à deux est *la* fonctionnalité du marché |
| **Rappels d'Apple** (iOS 17 et plus) | une liste « Courses » triée par rayon toute seule, partagée | gratuit, déjà sur l'iPhone | **le vrai concurrent** pour un utilisateur d'iPhone : Atlas doit apporter autre chose |
| **Applis de drive** (Leclerc, Carrefour…) | liste liée au catalogue et aux prix de l'enseigne | gratuites, une seule enseigne | pratique, mais enfermé chez un magasin |

**Ce que tout le monde fait :** partager la liste à plusieurs, retenir les articles fréquents,
trier par rayon.

**Ce que presque personne ne fait :** suivre **ce que chaque course a réellement coûté**.
Listonic estime un total *avant* d'acheter, à partir de prix saisis à la main ; aucune app ne
relie proprement la course faite au paiement. C'est la place qu'Atlas peut occuper, parce qu'il
a déjà Astra à côté.

---

## 3. Le cœur de la demande : habituel ou ponctuel

La mécanique proposée, en une phrase : **une course terminée remet d'elle-même les articles
habituels sur la liste suivante.**

- **Un catalogue** : les articles qu'on achète, chacun marqué **habituel** (lait, pain,
  café — « à chaque course ») ou **ponctuel** (piles, cadeau d'anniversaire).
- **La liste** : ce qu'il faut acheter maintenant, triée par rayon.
- **En magasin**, on coche.
- **« Terminer la course »** demande le montant payé et le magasin, puis :
  - les articles **cochés** sont archivés dans la course (ce qu'on a acheté ce jour-là) ;
  - les **ponctuels** achetés disparaissent de la liste ;
  - les **habituels** achetés y reviennent aussitôt, décochés, pour la prochaine fois ;
  - les articles **non cochés** restent sur la liste (rupture de stock, oubli).

**Variante à trancher (§11) :** un habituel « à chaque course » suffit pour le lait ; il ne
suffit pas pour la lessive, qu'on n'achète qu'une fois sur trois. Deux façons d'aller plus loin :
une fréquence en nombre de courses (« toutes les 3 courses »), ou en jours (« tous les 15
jours »). La V1 peut démarrer avec « à chaque course » seulement, et ajouter la fréquence sans
migration lourde (une colonne).

---

## 4. Le périmètre proposé pour la V1

| Question | Réponse proposée |
|---|---|
| Une liste | **Une seule**, triée par rayon (une par magasin : question §11) |
| Un article | nom, rayon, quantité (texte libre : « 2 », « 1 kg »), note, habituel ou ponctuel |
| Ajouter | champ de saisie avec les articles déjà connus proposés dès la frappe |
| Rayons | une liste fixe (fruits et légumes, crèmerie, boucherie, épicerie, surgelés, boissons, hygiène, entretien…), **devinée d'après le nom** et corrigeable |
| En magasin | cocher et décocher, les cochés descendent en bas de leur rayon |
| Terminer la course | montant, magasin (proposé d'après les précédents), date |
| Historique | la liste des courses faites, avec ce qui a été acheté |
| Chiffres | dépense par mois, panier moyen, par magasin |
| **Hors V1** | partage à deux, prix par article, recettes, lien avec Astra, code-barres |

---

## 5. Le modèle de données

Tables préfixées par le nom technique `courses`, toutes avec `user_id`, leurs quatre politiques
RLS et un index sur `user_id` (`CLAUDE.md` §5).

| Table | Rôle | Colonnes principales |
|---|---|---|
| `courses_items` | le catalogue | nom, rayon (CHECK), `recurring` (habituel), quantité par défaut |
| `courses_list` | ce qui est à acheter maintenant | article, quantité, note, `checked` |
| `courses_trips` | une course faite | jour, magasin, **montant en centimes entiers** (comme Astra, jamais de flottant), note |
| `courses_trip_items` | ce qui a été acheté | nom et quantité **figés** au moment de la course |

- **Figer ce qui a été acheté**, comme les entrées de Cérès : renommer ou supprimer un article
  du catalogue ne réécrit pas l'historique.
- **Les rayons** en tableau TypeScript `as const`, avec un test qui le compare au CHECK de la
  migration (discipline de `TIER_KINDS`, `CLAUDE.md` §5).
- **Le total d'un mois n'est jamais stocké**, toujours recalculé depuis les courses — même
  principe que le total du mois d'Astra.

---

## 6. Les bibliothèques pures, testées avant tout écran

- `lib/aisles.ts` : deviner le rayon d'après le nom (« yaourt » → crèmerie), sans accents ni
  majuscules, et trier la liste par rayon.
- `lib/trip.ts` : **la clôture d'une course** — à partir de la liste et des articles cochés,
  calculer ce qui est archivé, ce qui disparaît, ce qui revient. C'est la règle du §3, et la
  plus importante à tester.
- `lib/stats.ts` : dépense par mois, panier moyen, par magasin.

---

## 7. Le lien avec Astra

C'est la question que pose Jules, et elle a une réponse moins évidente qu'il n'y paraît.

**Option 1 — la course crée une dépense dans Astra. Déconseillée.** L'import du relevé
BoursoBank amène déjà ce même paiement, rangé en « Courses ». Créer une écriture de plus le
ferait **compter deux fois**, et le total du mois d'Astra mentirait. Ce serait aussi un import
direct d'un module vers un autre, interdit par `conventions.test.ts`.

**Option 2 — pas de lien technique. Recommandée pour la V1.** Chaque module garde ce qu'il sait
le mieux :

- Astra reste **la vérité bancaire** : ce qui est sorti du compte, par catégorie ;
- les courses apportent **ce que la banque ignore** : ce qu'on a acheté, le coût de chaque
  course, le panier moyen, la comparaison entre magasins.

Les deux totaux de « Courses » peuvent légitimement différer (une course payée en liquide, un
passage chez le boucher qu'on ne note pas), et c'est acceptable tant que personne ne les
additionne.

**Option 3 — un rapprochement en lecture seule, plus tard.** Dans Astra, une ligne « Courses »
importée afficherait « correspond à la course du 12/09, Carrefour, 23 articles » ; dans
Courses, on lirait « la banque dit 84,20 € ». Aucune écriture croisée, donc aucun double
comptage. Mais un module ne peut pas lire les données d'un autre : il faut **un mécanisme du
socle**, par exemple un champ déclaratif dans `AtlasModule` par lequel un module expose des
données en lecture, que le socle transmet sans en connaître le contenu (le même principe que
`LandingPreview`). C'est un vrai chantier d'architecture, qui servirait à d'autres liens plus
tard (Cérès ↔ Zénith, par exemple). À décider une fois la V1 utilisée.

---

## 8. Ce qui va bloquer, ou coûter

| Obstacle | Gravité | Réponse |
|---|---|---|
| **Le partage à deux** | la première fonctionnalité du marché | Une liste commune à deux comptes demande de revoir le RLS (aujourd'hui, chaque ligne n'appartient qu'à un compte) et de la synchro en direct (Supabase Realtime, compris dans l'offre gratuite). C'est aussi la première fonctionnalité « sociale » d'Atlas, que la règle n°2 de `CLAUDE.md` écarte pour l'instant. Un vrai chantier, à décider (§11) |
| **Le hors-ligne en magasin** | réel | Couvert par la file commune (`core/data/outbox.ts`) : cocher, ajouter, terminer la course survivent à une coupure |
| **Les prix par article** | saisie fastidieuse | Hors V1. Piste gratuite pour plus tard : **Open Prices**, un projet d'Open Food Facts qui recense des prix relevés par ses contributeurs |
| **Le double comptage avec Astra** | piège | Évité en ne créant jamais d'écriture dans Astra (§7) |
| **Le code-barres** | coût | Le scanner de Cérès ne peut pas être importé (règle entre modules). Pour s'en servir ici, il faudrait **le remonter au socle** ; sinon, s'en passer — une liste de courses se tape plus vite qu'elle ne se scanne |
| **La concurrence des Rappels d'Apple** | produit | Sur la liste seule, Atlas ne fera pas mieux qu'une app déjà installée sur l'iPhone. L'intérêt tient au **coût des courses** et, plus tard, au lien avec Astra |

Aucun service payant n'est nécessaire.

---

## 9. Nommer le module — à trancher ensemble

Nom technique proposé : **`courses`** (dossier, tables `courses_*`, classes `.courses-*`).

Pour le nom affiché, dans la famille céleste (Atlas, Zénith, Astra, Orbite, Cérès) :

- **Comète** *(proposition)* — un astre qui **revient périodiquement**, exactement comme les
  articles habituels qui reviennent sur la liste.
- **Pléiades** — un amas d'étoiles, comme une liste d'articles.
- **Luna** — le cycle, la course de la semaine.

---

## 10. Découpage du chantier

| Étape | Contenu | Résultat |
|---|---|---|
| 1 | Migration, contrat et ses deux implémentations, module signet, tests exigés par `conventions.test.ts` | le module existe, vide |
| 2 | Bibliothèques pures : rayons, clôture d'une course, statistiques | la règle est juste |
| 3 | Écran de la liste : ajouter, habituel/ponctuel, rayons, cocher | **la V1 est atteinte** |
| 4 | Terminer la course, historique | on sait ce que coûte une course |
| 5 | Hors-ligne, sur la file du socle | la règle n°3 tient en magasin |
| 6 | Statistiques : par mois, panier moyen, par magasin | on voit l'évolution |
| 7 | Lien avec Astra, si décidé (§7, option 3) | — |

---

## 11. Questions ouvertes à trancher ensemble

*Tranchées depuis : voir §12.*

1. **Le nom** : Comète, Pléiades, Luna, ou autre ?
2. **Partage à deux** : faut-il une liste commune avec quelqu'un d'autre ? (gros chantier, §8)
3. **Lien avec Astra** : aucun pour l'instant (recommandé), ou prévoir le rapprochement en
   lecture seule plus tard ?
4. **Une seule liste, ou une par magasin** ?
5. **Le coût** : le total de la course suffit-il, ou veux-tu aussi le prix de chaque article ?
6. **Hors-ligne** : dans la V1, ou juste après ? (La file existe déjà ; il n'y a que le
   branchement à faire.)
7. **Récurrence** : « à chaque course » suffit, ou faut-il une fréquence (toutes les N courses,
   tous les N jours) ?

---

## 12. Décisions prises avec Jules (25/09/2026)

| Question (§11) | Décision | Conséquence |
|---|---|---|
| 1. Nom | **Comète** | `label: 'Comète'` ; nom technique `courses` |
| 2. Partage à deux | **Non** | le RLS reste « une ligne, un compte », comme partout dans Atlas |
| 3. Lien avec Astra | **Oui** | d'abord consigné comme un rapprochement en lecture seule ; **reconfirmé le 26/09/2026 sous la forme d'une dépense créée par course** (option 1), le double comptage avec un relevé importé étant assumé — voir §18 |
| 4. Listes | **Une seule liste**, mais **le magasin de chaque course** | une table des magasins ; chaque course en désigne un |
| 5. Coût | **Le prix de chaque article** | voir ci-dessous : prix par ligne, total proposé, estimation avant d'acheter |
| 6. Hors-ligne | **Pas de mode sans réseau** | l'étape 5 du découpage disparaît. Conséquence assumée : sans réseau, cocher ou terminer une course échoue avec un message, et le formulaire reste rempli. Le branchement sur la file du socle reste possible plus tard, sans migration |
| 7. Récurrence | **Plusieurs options** : à chaque course, toutes les 2, 3, 4… courses | voir ci-dessous |

### Le prix de chaque article

- En magasin ou au retour, chaque ligne cochée peut recevoir **son prix** (celui payé pour la
  quantité achetée, en centimes entiers).
- **Le total de la course est proposé** comme la somme des prix saisis, mais reste modifiable :
  **le ticket fait foi**. Une promotion au total, ou un article oublié, ne doit pas forcer à
  tout ressaisir.
- **Les prix sont figés** dans l'historique (`courses_trip_items`), avec le magasin de la course :
  on en tire l'historique du prix d'un article, **par magasin**, sans table supplémentaire.
- Cela ouvre, sans rien stocker de plus, **l'estimation avant d'acheter** (le total probable de la
  liste, d'après les derniers prix connus dans ce magasin) — la fonctionnalité de Listonic, avec de
  vrais prix plutôt que des prix inventés.

### La récurrence, en nombre de courses

Un article porte une récurrence : **aucune** (ponctuel), **1** (à chaque course), **2**, **3**,
**4**… courses. Les courses sont numérotées dans l'ordre. Un article habituel acheté à la course
n° *k* revient sur la liste pour la course n° *k + N* : à la clôture de la course n° *j*, il y
est remis si `(j + 1) − k ≥ N`. Un habituel pas encore acheté du tout est simplement sur la liste.
Cette règle vit dans `lib/trip.ts`, testée avant tout écran (§6).

### Modèle révisé (remplace §5)

| Table | Rôle | Colonnes principales |
|---|---|---|
| `courses_items` | le catalogue | nom, rayon (CHECK), `recurrence` (entier ≥ 1, ou nul = ponctuel), quantité par défaut, numéro de la dernière course où il a été acheté |
| `courses_stores` | les magasins | nom |
| `courses_list` | la liste en cours | article, quantité, note, `checked`, prix saisi (facultatif) |
| `courses_trips` | une course faite | numéro, jour, magasin, **total en centimes entiers** (celui du ticket) |
| `courses_trip_items` | ce qui a été acheté | nom, quantité, rayon et **prix figés** |

### Découpage révisé (remplace §10)

| Étape | Contenu | Résultat |
|---|---|---|
| 1 ✅ | Migration, contrat et ses deux implémentations, module signet | le module existe, vide — **livré le 25/09/2026**, voir §13 |
| 2 ✅ | Bibliothèques pures : rayons, clôture d'une course et récurrence, prix et estimation, statistiques | la règle est juste — livré le 25/09/2026, voir §14 |
| 3 ✅ | Écran de la liste : ajouter, récurrence, rayons, cocher, prix | **la V1 est atteinte** — livré le 25/09/2026, voir §15 |
| 4 ✅ | Terminer la course (magasin, total proposé), historique | on sait ce que coûte une course — livré le 25/09/2026, voir §16 |
| 5 ✅ | Statistiques : par mois, panier moyen, par magasin, prix d'un article dans le temps | on voit l'évolution — livré le 25/09/2026, voir §17 |
| 6 ✅ | Le lien avec Astra : mécanisme du socle, puis ~~rapprochement en lecture seule~~ **une dépense par course** (décision du 26/09/2026) | la course arrive au budget — livré le 26/09/2026, voir §18 |

---

## 13. Étape 1 : le module existe (25/09/2026)

- **Migration** `supabase/2026-09-25-courses-tables.sql` : les cinq tables du modèle révisé
  (§12), RLS complet, et une **fonction `courses_close_trip`** qui applique la clôture d'une
  course **en une seule transaction**. Terminer une course écrit à cinq endroits (la course, ce
  qui a été acheté, le catalogue, la liste — retirer et remettre) : faites une par une depuis le
  navigateur, ces écritures pourraient s'arrêter au milieu, et une course enregistrée dont la
  liste n'a pas été vidée serait terminée une seconde fois. Avec la fonction, tout passe ou rien
  ne passe. Elle tourne avec les droits de l'appelant (`security invoker`), donc sous le RLS.
  C'est aussi ce qui compense l'absence de mode hors ligne (décision §12) : une coupure ne laisse
  jamais une course à moitié écrite.
- **Numéro de course unique par compte** (`courses_trips_number_key`) : une même clôture envoyée
  deux fois (double clic, réseau qui hésite) est refusée plutôt que de créer deux courses.
- **Le plan de clôture est calculé côté application** (`ClosePlan`, écrit à l'étape 2 par
  `lib/trip.ts`) ; le stockage ne fait que l'appliquer, sans connaître la règle de récurrence —
  même séparation que `reviewCard` d'Orbite ou les valeurs figées de Cérès.
- **Jamais deux fois un article sur la liste** : un habituel à remettre qui y est déjà (pas coché
  cette fois) n'est pas ajouté une seconde fois — dans la fonction SQL comme dans la version
  locale.
- **Contrat** `CoursesStore` et ses deux implémentations, `LocalCourses` (toute la clôture en une
  seule écriture du stockage local, l'équivalent de la transaction) et `SupabaseCourses`
  (clôture par `rpc('courses_close_trip')`, restauration qui reconstitue les liens entre
  tables).
- **Module inscrit au registre**, avec un signet et un aperçu sur la page d'accueil ; rayons en
  tableau `as const`, comparés par un test aux deux contraintes de la migration.

**Migration à appliquer** dans Supabase Studio avant d'utiliser Comète en mode comptes.

---

## 14. Étape 2 : les règles, testées avant tout écran (25/09/2026)

Cinq bibliothèques pures, 47 tests, aucun écran.

- **`lib/trip.ts` — la clôture et la récurrence**, la règle centrale (§3, §12). `isDue` : un
  habituel acheté à la course n° *k* avec une récurrence *N* est dû pour la course n° *k + N* ;
  jamais acheté, il est toujours dû ; un ponctuel ne l'est jamais. `buildClosePlan` calcule tout
  ce que « terminer la course » écrit : lignes cochées archivées avec leurs prix et retirées,
  lignes non cochées laissées, habituels remis s'ils sont dus à la **course suivante**, jamais
  en double. Le total du ticket l'emporte sur la somme des prix. **Une course sans rien de coché
  est refusée** : elle serait vide, et ferait en plus avancer l'horloge de la récurrence pour
  rien. `RECURRENCE_CHOICES` : ponctuel, puis toutes les 1, 2, 3, 4, 6 ou 8 courses.
- **`lib/aisles.ts` — les rayons.** `guessAisle` devine le rayon d'après le nom, sans accents ni
  majuscules, au pluriel comme au singulier, **sur des mots entiers** (« thé » ne reconnaît pas
  « thon ») et **le mot-clé le plus long l'emporte** (« lait de coco » va en épicerie, « eau de
  Javel » en entretien, « légumes surgelés » en surgelés). Ce n'est qu'une proposition, corrigée
  d'un geste. `groupByAisle` range la liste dans l'ordre d'un parcours de magasin : dans un rayon,
  ce qui reste à prendre d'abord, puis ce qui est déjà dans le panier.
- **`lib/prices.ts` — les prix.** Historique d'un article (par magasin), dernier prix connu dans ce
  magasin ou à défaut ailleurs (en le disant), **estimation de la liste** avant d'y aller, qui
  compte à part les articles sans prix connu. Un prix est celui **d'une ligne** — la quantité est
  un texte libre (« 2 », « 1 kg ») qu'on ne sait pas diviser : l'estimation est juste pour les
  habituels, qu'on achète à peu près pareil à chaque fois.
- **`lib/stats.ts` — les chiffres.** Dépense par mois (un mois sans course vaut zéro, il n'est pas
  sauté), panier moyen, par magasin (regroupé par nom figé : un magasin supprimé depuis reste
  compté).
- **`lib/money.ts` — euros et centimes**, sans flottant, recopié de la logique d'Astra plutôt
  qu'importé (règle entre modules).

---

## 15. Étape 3 : la liste, la V1 (25/09/2026)

**L'écran** (`CoursesScreen`) : un champ d'ajout en tête, un résumé (à prendre, dans le panier,
prix du panier, reste estimé), puis la liste **par rayon**, dans l'ordre d'un parcours de magasin.

- **Ajouter** (`components/AddItemBar.tsx`) : taper un nom puis Entrée. Le rayon se devine
  (`guessAisle`) ; un nom déjà au catalogue reprend l'article existant, à la casse et aux accents
  près (`lib/catalog.ts`, `findItemByName`), et **un article déjà sur la liste n'y est jamais mis
  deux fois** — défaut trouvé par la suite de bout en bout : retaper « PILES aa » ajoutait une
  seconde ligne. Au focus, les articles connus sont proposés, les habituels dus d'abord
  (`suggestItems`) : le raccourci pour refaire la liste de la semaine.
- **En magasin** (`components/ListLine.tsx`) : une case large, pensée pour un pouce. Cochée, la
  ligne se barre, descend en bas de son rayon, et **un petit champ attend son prix**, avec le
  dernier prix payé en indice. Un prix illisible est signalé en rouge, pas enregistré. Cocher et
  saisir un prix s'affichent **tout de suite**, sans attendre le serveur ; en cas d'échec, l'écran
  revient en arrière et l'erreur s'affiche (pas de mode hors ligne, décision §12).
- **Modifier un article** (`components/ItemEditor.tsx`) : ce qui vaut pour cette fois (quantité,
  note) et ce qui vaut toujours (nom, rayon, **récurrence** — ponctuel, ou toutes les 1, 2, 3, 4,
  6, 8 courses —, quantité habituelle, reprise quand l'article revient). « Retirer de la liste »
  garde l'article au catalogue ; « Supprimer l'article » l'efface (les courses passées le gardent,
  figé).
- **Le résumé** : « 6 à prendre · 2 dans le panier », le **panier** (somme des prix saisis, et
  combien n'en ont pas), et le **reste à prendre estimé** d'après les prix des courses passées.
  Ce dernier ne porte que sur les lignes non cochées : l'appliquer à toute la liste ne faisait,
  à la première course, que répéter les prix tout juste tapés — repéré à l'œil sur une capture.

« Terminer la course » (magasin, total, archivage, retour des habituels) arrive à l'étape 4 : la
règle est prête (`buildClosePlan`, étape 2), il ne manque que l'écran.

---

## 16. Étape 4 : terminer la course, l'historique (25/09/2026)

**« Terminer la course »** apparaît dans le résumé dès qu'un article est dans le panier
(`components/CloseTripDialog.tsx`). La fenêtre récapitule (« 3 articles dans le panier · 1 reste
sur la liste pour la prochaine fois ») et demande :

- **le magasin** : les magasins déjà utilisés en pastilles, le plus fréquenté choisi par défaut
  (`storesByUse`), ou un autre à taper — créé à l'enregistrement, et repris s'il existe déjà à
  la casse près (`findStoreByName`) ;
- **le total payé**, proposé comme la somme des prix saisis, avec en indice « Somme des prix
  saisis : 11,37 € (1 article sans prix). Le ticket fait foi. » Sans total lisible, la course est
  refusée avec une explication ;
- la **date** (aujourd'hui par défaut) et une **note**.

Le plan est calculé par `buildClosePlan` (étape 2) et appliqué d'un bloc (`courses_close_trip`,
étape 1). Un compte rendu s'affiche ensuite : « Course enregistrée : 12,50 € chez Leclerc.
1 habituel remis sur la liste. » Si le magasin tout juste créé est enregistré mais que la
clôture échoue, il sera simplement repris au nouvel essai.

**L'onglet « Courses (n) »** (`components/TripsView.tsx`) : la plus récente d'abord, avec le jour,
le magasin, le nombre d'articles et le total ; toucher une course déplie ce qui a été acheté,
avec les rayons et les prix figés, et « Supprimer cette course ». Supprimer une course ne touche
ni la liste ni l'horloge de la récurrence : c'est l'historique qu'on corrige, pas le passé qu'on
rejoue.

**Vérifié sur trois courses d'affilée** dans la suite de bout en bout : le lait (à chaque course)
revient après chacune ; la lessive (toutes les 3 courses), achetée à la n° 1, n'est pas revenue
après la n° 2 et revient après la n° 3, pour la n° 4.

**Un vrai défaut trouvé en faisant les captures**, et que la suite laissait passer : après un
ajout avec Entrée, la liste de suggestions restait ouverte et **recouvrait l'article tout juste
ajouté**, impossible à cocher. Elle se referme désormais après chaque ajout et revient dès qu'on
tape ; une vérification le contrôle. Une autre vérification (la suggestion d'un article retiré)
lisait la suggestion en deux temps et pouvait la manquer sous la charge des suites en parallèle :
elle attend désormais le bon texte en une seule fois.

---

## 17. Étape 5 : les chiffres (25/09/2026)

Un troisième onglet, **« Chiffres »** (`components/StatsView.tsx`), tout recalculé depuis les
courses enregistrées — rien n'est stocké à part :

- **Ce mois-ci** (total et nombre de courses) et **le panier moyen** (sur toutes les courses) ;
- **par mois** : les douze derniers mois en barres, le total arrondi à l'euro au-dessus de chacune,
  le mois en cours mis en avant, un mois sans course compté à zéro plutôt que sauté ;
- **par magasin** : courses, total, panier moyen, le plus fréquenté d'abord ;
- **le prix d'un article** : un menu des articles qui ont au moins un prix (`pricedItems`), le
  dernier prix et son magasin, la fourchette, l'**évolution en pourcentage** depuis le premier prix
  (`priceSummary`), une courbe, et la liste des prix avec leur date et leur magasin.

**L'évolution d'un prix compare le premier et le dernier prix payés, tous magasins confondus** :
un changement de magasin peut l'expliquer autant qu'une hausse, d'où le magasin affiché à côté de
chaque prix. Et comme le prix est celui d'une ligne (§14), l'écran le rappelle : « pas un prix au
kilo ».

Graphiques dessinés à la main en SVG, sans bibliothèque ni emprunt aux autres modules. Sur
téléphone, les étiquettes grossissent et la colonne « panier moyen » du tableau par magasin
s'efface pour que rien ne déborde.

**Il ne reste que l'étape 6, le lien avec Astra**, dont la forme est à reconfirmer (§12).

---

## 18. Étape 6 : chaque course devient une dépense d'Astra (26/09/2026)

**La décision de Jules**, qui remplace le rapprochement en lecture seule consigné en §12 :
« j'utilise peu l'import bancaire, et même si je l'utilise, au pire je peux enlever juste cette
ligne ». Chaque course terminée **crée donc une dépense dans Astra**. Le double comptage avec un
relevé importé ensuite est assumé : Jules supprime alors l'une des deux lignes.

### Un mécanisme du socle : les services entre modules

Un module n'a pas le droit d'importer un autre module (`conventions.test.ts`). D'où un nouveau
mécanisme, **`core/lib/services.ts`**, sur le même principe que `SettingsSection` ou
`LandingPreview` :

- le socle définit **la forme** d'un service — ici `ExpenseService` : `record`, `remove`,
  `recorded` — sans aucune implémentation ;
- un module **déclare** ce qu'il fournit dans sa fiche : Astra déclare
  `provides: { expenses: createExpenseService(budgetStore) }` ;
- le socle **rassemble** ces déclarations (`collectServices`, une fois pour toutes dans
  `App.tsx`) et les passe à l'écran de chaque module (`ModuleScreenProps.services`) ;
- un module qui s'en sert **supporte son absence** : sans Astra dans le registre, Comète
  n'affiche simplement ni la case ni le repère.

Ce mécanisme servira à d'autres liens entre modules (Cérès ↔ Zénith, par exemple).

### Sans doublon, même envoyé deux fois

Chaque dépense porte une **référence stable**, `comete:course:<numéro>`, rangée côté Astra dans
`import_key` — la colonne qui rend déjà l'import bancaire rejouable, avec son index unique : même
garantie, **aucune migration**. Le numéro de course plutôt que l'identifiant en base, parce
qu'une restauration de sauvegarde régénère les identifiants mais garde les numéros. Les
empreintes bancaires n'ont jamais de préfixe « module: », les deux ne peuvent pas se confondre,
et le service ne touche jamais une écriture importée (testé).

### Ce qui se voit

- **En terminant la course**, une case « Ajouter la dépense au budget (Astra, catégorie
  Courses) », **cochée par défaut** ; le compte rendu dit « Ajoutée au budget. ». La décocher
  sert le jour où le relevé bancaire a déjà amené ce paiement.
- **Dans Astra**, une dépense « Courses — Leclerc » du montant du ticket, au jour de la course,
  avec la note « Comète, course n° 3 », rangée dans la catégorie **« Courses »** si elle existe
  (trouvée sans casse ni accents), sinon **« à classer »** — jamais une catégorie devinée.
- **Dans l'historique** de Comète, « Dans le budget (Astra) ✓ », ou un bouton **« Ajouter au
  budget »** pour une course terminée sans, ou dont l'envoi a échoué : la course est enregistrée
  quoi qu'il arrive, et la référence rend l'envoi rejouable sans doublon.
- **Supprimer une course retire aussi sa dépense** d'Astra (la confirmation le dit). La dépense
  est retirée d'abord : si ce retrait échoue, la course reste et l'on peut réessayer ; dans
  l'autre ordre, la dépense resterait orpheline.

### Vérifié

Des deux côtés dans la suite de bout en bout : après trois courses envoyées, une supprimée, une
terminée sans envoi puis envoyée après coup et supprimée à son tour, **Astra montre exactement
les dépenses des deux courses restantes** (−12,50 € et −2,50 €), « à classer » faute de
catégorie « Courses » dans ce compte de test. C'est la seule vérification de la suite de Comète
qui entre dans l'écran d'un autre module : c'est l'objet même du lien.

**Le découpage de §12 est terminé.**

---

## Sources

- Comparatifs 2026 : [Listonic contre OurGroceries](https://listonic.com/compare-apps/listonic-vs-our-groceries),
  [NerdWallet, meilleures applis de liste de courses](https://www.nerdwallet.com/finance/learn/best-grocery-list-apps),
  [Listonic, Bring!, AnyList et OurGroceries testés](https://smartcartfamily.com/en/blog/grocery-apps-comparison)
- [Fonctionnalités de Listonic](https://listonic.com/fr/fonctionnalites) (articles fréquents,
  prix et total estimé) ; [Listonic contre Bring!](https://listonic.com/comparez-applis/listonic-vs-bring)
- Prix relevés en septembre 2026, susceptibles d'évoluer

## 19. Hors ligne, au fond du magasin (09/11/2026)

*Demande de Jules : « quand je vais en courses à Auchan je n'ai plus de connexion, et je ne peux
plus accéder ni mettre à jour ma liste ». La décision du 25/09/2026 (§12 : pas de mode sans
réseau en V1) tombe : le magasin est précisément l'endroit où le réseau manque.*

**Lire.** Chaque chargement réussi garde une copie de Courses sur l'appareil
(`courses.offline.v1` : articles, liste, magasins, courses, ce qui y a été acheté). Sans réseau —
ou avec un réseau qui traîne : au-delà de 8 s —, l'écran montre cette copie, avec un bandeau
« Hors ligne — ta liste telle qu'elle était à 17 h 40 ». Seulement avec un compte ; oubliée à la
déconnexion (`forgetDevice`).

**Écrire.** Toutes les écritures de l'écran passent par `courseWriter` (même motif que Tâches et
Nutrition, sur la file du socle, clé `courses.outbox.v1`) : ajouter un article, cocher, noter un
prix, modifier, retirer, créer un magasin, **terminer la course**. Sans réseau, ou au-delà de 6 s,
l'écriture est gardée et partira au retour du réseau (événement `online`, retour de l'app au
premier plan, ou « Envoyer »). L'écran montre toujours le serveur **plus** la file
(`applyPending`, pur et testé) : rien de ce qui a été fait ne disparaît.

**Sans doublon.** Un article, une ligne ou un magasin reçoivent leur identifiant de l'app avant
le premier envoi (`createItem(input, id)`, `addEntry(…, id)`, `createStore(name, id)`) : rejoués,
ils ne doublent rien. Une course terminée est reconnue au retour par son numéro, son jour, son
total et son magasin ; si son numéro a été pris entre-temps (une course terminée sur un autre
appareil), elle prend le suivant ; son plan est ajusté à la liste du moment (une ligne déjà
retirée, un habituel déjà revenu feraient refuser toute la clôture). Sa dépense au budget part
avec elle. Dès que la file n'est pas vide, tout y passe dans l'ordre : une coche récente n'est
jamais écrasée par une plus ancienne. Le vidage attend les envois lents encore en route.

**Au socle.** Deux défauts trouvés en chemin, qui touchaient aussi Tâches et Nutrition :
`requireUserId` interrogeait le serveur et, sans réseau, rendait « Session expirée » — une erreur
qui n'était pas une panne de réseau, donc jamais mise en file ; il prend désormais la session de
l'appareil. Et les réglages d'Atlas (modules affichés, ordre) sont gardés sur l'appareil
(`atlas.settings.v1`) : sans réseau, Atlas s'ouvre tel qu'on l'a rangé, sans message d'erreur.

**Limites.** Une ligne d'habituel remise sur la liste par une course terminée hors ligne n'a
qu'un identifiant provisoire jusqu'au retour du réseau : la cocher avant ne se garde pas. Supprimer
une course de l'historique, la reclasser ou l'ajouter au budget demandent le réseau. Ouvrir l'app
pour la première fois sans réseau demande qu'elle ait déjà été ouverte avec (le cache du service
worker et la copie de la liste).

**Après une mise en ligne (02/12/2026).** Retour de Jules à Auchan : écran noir en rouvrant l'app
sans réseau. Le service worker avait remplacé la page gardée par celle d'une nouvelle version, sans
le code qui va avec. Désormais le build liste tous ses fichiers (`precache.json`), et une nouvelle
page ne remplace l'ancienne qu'une fois tous ses fichiers gardés ; sinon l'ancienne reste, entière.
Il suffit donc d'avoir ouvert Atlas une fois avec du réseau depuis la dernière mise en ligne.

## 20. Les modèles de liste (28/11/2026)

**La demande de Jules** : « dans les courses, je n'ai pas la possibilité d'avoir des templates tout
faits d'une liste ? Je choisis mon template prérempli avec tous ces aliments, et je peux en rajouter
ponctuellement. » Le contexte : sa semaine type de repas (Recettes §22) demande chaque semaine les
mêmes courses. Deux chemins existaient déjà — les articles habituels (« à chaque course ») et
« Courses de la semaine » depuis le menu de Recettes — ; il a choisi des modèles dans Courses.

### Ce qui est construit

- **Un modèle** (`ListTemplate`) : un nom, une icône, et des lignes (`TemplateLine`), chacune un
  article du catalogue avec sa quantité pour ce modèle (« 500 g », « 2 pots de 30 cl ») et une note.
  Plusieurs modèles possibles (« Semaine type », « Raclette », « Apéro »).
- **« 📋 Modèles »** sous le champ d'ajout, et les trois premiers modèles en raccourci : un toucher
  ouvre l'aperçu.
- **Remplir la liste** (`templatePlan`, `lib/templates.ts`) : l'aperçu liste les articles, cochés ;
  on décoche ce qu'on a encore. **Une seule ligne par article**, comme partout : un article déjà sur
  la liste voit sa quantité complétée (« 1 pot + 2 pots ») et repasse « à prendre » s'il était dans
  le panier ; sans quantité à ajouter, il reste tel quel. Le compte rendu dit ce qui a été ajouté et
  complété ; le ponctuel s'ajoute ensuite comme d'habitude.
- **Créer** un modèle vide (il s'ouvre pour qu'on le remplisse), ou **depuis la liste actuelle** —
  le plus rapide : faire sa liste une fois, puis l'enregistrer.
- **Modifier** : le nom, l'icône, la quantité de chaque article, en ajouter (un article connu est
  repris au pluriel près, un nouveau entre au catalogue dans son rayon deviné), en retirer.
  **Supprimer** : en deux temps, sans toucher à la liste.
- **Le connecteur** : `courses_modeles`, `courses_modele_creer`, `_modifier`, `_supprimer`,
  `_appliquer` (`docs/connecteur-claude.md` §8).

### Les choix

- **Appliquer passe par la file hors ligne** (`courseWriter`, §19) : on remplit sa liste avec un
  modèle même au fond du magasin. Les modèles voyagent dans la copie hors ligne (`courses.offline.v1`,
  deux champs de plus, lus à vide sur une copie d'avant). **Modifier un modèle se fait en ligne** :
  c'est un geste à tête reposée, comme les listes de Tâches.
- **Une ligne pointe un article du catalogue**, pas un nom : supprimer l'article la retire
  (`on delete cascade`), le renommer la suit, et sa récurrence et ses prix restent les siens.
- **Jamais automatique** : un modèle ne remplit la liste que quand on le demande, comme Recettes →
  Courses (§18 de l'étude de Recettes).
- Pas de lien avec la semaine type de Recettes : un modèle est figé, tandis que « Courses de la
  semaine » suit le menu. Les deux coexistent.

### Le modèle de données

Migration `2026-11-28-courses-templates.sql` : `courses_templates` (nom 1 à 80 caractères, icône,
position) et `courses_template_lines` (modèle et article en `on delete cascade`, quantité ≤ 30 et note
≤ 200 — les bornes de la liste), RLS et double authentification. La sauvegarde les emporte ; une
sauvegarde d'avant se restaure sans eux, et une base sans la migration garde une liste qui marche
(les modèles se lisent à part).

**À faire par Jules** : appliquer la migration **avant de fusionner** (sans elle, créer un modèle
échoue ; la liste, elle, marche), puis redéployer `atlas-mcp`.

## 21. Une course payée sur deux comptes (02/12/2026)

Retour de Jules après une course à Auchan : 20,70 €, dont 19,70 € avec la
carte Pluxee et 1 € avec la carte bancaire — la carte de titres-restaurant
ne couvre pas tout le ticket. « Terminer la course » ne proposait qu'un
compte.

- Sous « Payé avec », **« ＋ Payer une partie avec un autre compte »** : on
  choisit l'autre compte et ce qu'on y a payé ; **le compte de « Payé avec »
  prend le reste**, calculé et affiché (« Le reste, 19,70 €, avec Pluxee »).
  C'est ce qu'on lit au ticket, et la somme ne peut ni dépasser ni manquer
  d'un centime. Une partie égale ou plus grande que le total est refusée.
- Budget reçoit **une écriture par compte**. La première garde la référence
  d'avant (`comete:course:<n>`) : « Dans le Budget » et le contenu de la
  course dans Budget la trouvent toujours ; la seconde prend `:2`
  (`tripRefs`, `expensesForTrip` dans `lib/budgetLink.ts`, purs et testés).
  Le rapprochement du relevé (`budget/lib/moduleMatch.ts`) reconnaît aussi
  `…:2` : le 1 € venu de la banque ne sera pas compté deux fois.
- Supprimer la course retire toutes ses parties.
- La file hors ligne garde la demande telle quelle (`TripBudget`) ; une course
  mise en file avant ce changement n'a que `accountId`, elle se lit toujours.
  Aucune migration.
- Le connecteur : `courses_enregistrer_ticket` prend `autre_montant` et
  `autre_compte` ; `courses_supprimer_course` retire toutes les parties.

Le contenu de la course reste montré sous la première partie seulement.

### 21.1 Corriger une course déjà terminée

Retour de Jules le même jour : sa course du 30/11, mise d'un bloc sur Pluxee,
ne se corrigeait pas — et sa dépense dans Budget non plus. Dans l'historique,
**« Modifier le total ou le paiement »** (`TripPaymentDialog`) : le total du
ticket (`updateTripTotal`, au contrat et dans ses deux implémentations) et le
même « Payé avec » que pour terminer une course (`PaymentFields`, partagé).
Le total d'abord, puis Budget : les écritures de la course (`tripRefs`) sont
retirées et refaites, rien n'est ajouté à côté. Si Budget échoue entre les
deux, la course reste juste et « Ajouter au budget » la renvoie. Une course
qui n'était pas dans Budget ne fait que changer de total. Pas de file hors
ligne : on corrige à tête reposée.
