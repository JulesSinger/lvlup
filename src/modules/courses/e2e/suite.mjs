/**
 * Suite e2e du module courses (Courses).
 *
 * Étapes 3 à 6 (docs/etude-courses.md §12) : la liste de courses, la
 * clôture d'une course, les chiffres et le lien avec le Budget. Un vrai parcours — ajouter (rayon deviné), reprendre
 * un article connu sans doublon, régler une récurrence, cocher, noter un
 * prix, retirer, puis trois courses terminées d'affilée pour vérifier que
 * chaque habituel revient à son tour — plus le rendu téléphone.
 */

/**
 * Texte d'un élément, espaces normalisées : les milliers s'affichent avec
 * l'espace fine insécable du français.
 */
/**
 * Rouvre Atlas sur la liste des modules, par un vrai rechargement. Depuis le
 * 30/09/2026, Atlas rouvre le dernier module ouvert (et l'adresse le garde) :
 * on passe donc l'adresse à `#/`, la liste, avant de recharger.
 */
const toHub = async (page) => {
  await page.evaluate(() => history.replaceState(null, '', '#/'));
  await page.reload();
};

async function text(locator) {
  return ((await locator.textContent()) ?? '').replace(/\s/g, ' ');
}

async function openComete(page, BASE) {
  await page.goto(BASE);
  await toHub(page);
  await page.waitForSelector('.hub-picker-card');
  await page.getByRole('button', { name: /Courses/ }).click();
  await page.waitForSelector('.courses-add');
}

async function addItem(page, name) {
  await page.getByLabel('Ajouter un article').fill(name);
  await page.getByLabel('Ajouter un article').press('Enter');
  await page.waitForFunction(
    (n) => [...document.querySelectorAll('.courses-line-name')].some((el) => el.textContent === n),
    name,
  );
}

export async function run({ browser, check, BASE }) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const page = await context.newPage();

  await page.goto(BASE);
  await toHub(page);
  await page.waitForSelector('.hub-picker-card');
  const card = page.getByRole('button', { name: /Courses/ });
  check('La carte Courses apparaît sur l’écran de choix', await card.isVisible());
  check('La carte Courses dit ce que fait le module', (await card.textContent())?.includes('le magasin') ?? false);
  await card.click();
  await page.waitForSelector('.courses-add');
  check('Une liste vide invite à ajouter et explique les habituels', (await page.locator('.courses-empty').textContent())?.includes('habituels') ?? false);

  // --- Ajouter : le rayon se devine -------------------------------------------
  await addItem(page, 'Lait demi-écrémé');
  await addItem(page, 'Tomates');
  await addItem(page, 'Piles AA');
  const aisles = await page.locator('.courses-aisle-title').allTextContents();
  check(
    'La liste est rangée par rayon, dans l’ordre d’un parcours de magasin',
    JSON.stringify(aisles) === JSON.stringify(['Fruits et légumes', 'Crèmerie', 'Autre']),
    aisles.join(' | '),
  );
  check('Le champ se vide après un ajout', (await page.getByLabel('Ajouter un article').inputValue()) === '');
  check(
    'Les suggestions se referment après un ajout (elles recouvriraient l’article ajouté)',
    (await page.locator('.courses-suggestions').count()) === 0,
  );

  // --- Récurrence et quantité ---------------------------------------------------
  await page.locator('.courses-line-main', { hasText: 'Lait demi-écrémé' }).click();
  await page.waitForSelector('.courses-item-editor');
  await page.locator('#courses-recurrence').selectOption('1');
  await page.locator('#courses-default-quantity').fill('2');
  await page.locator('#courses-quantity').fill('2');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.waitForSelector('.courses-item-editor', { state: 'detached' });
  check(
    'La ligne affiche sa quantité et sa récurrence',
    (await page.locator('.courses-line', { hasText: 'Lait' }).locator('.courses-line-meta').textContent()) === '2 · à chaque course',
  );

  // Un nom déjà connu reprend l'article existant, sans doublon au catalogue.
  await page.locator('.courses-line-main', { hasText: 'Piles AA' }).click();
  await page.getByRole('button', { name: 'Retirer de la liste' }).click();
  await page.waitForSelector('.courses-item-editor', { state: 'detached' });
  check('« Retirer de la liste » enlève la ligne', (await page.locator('.courses-line', { hasText: 'Piles' }).count()) === 0);
  await page.getByLabel('Ajouter un article').fill('pil');
  // Attendre la suggestion avec son texte en une fois : la trouver puis la
  // relire laisse une fenêtre où elle peut se refermer (délai de fermeture
  // au changement de focus), sous la charge des suites en parallèle.
  const suggested = await page
    .waitForFunction(() => document.querySelector('.courses-suggestion')?.textContent?.includes('Piles AA'), null, { timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  check('Un article retiré reste connu et se propose à la frappe', suggested);
  await page.locator('.courses-suggestion').first().dispatchEvent('mousedown');
  await page.waitForSelector('.courses-line:has-text("Piles AA")');
  await page.getByLabel('Ajouter un article').fill('PILES aa');
  await page.getByLabel('Ajouter un article').press('Enter');
  await page.waitForTimeout(300);
  check('Retaper le nom d’un article déjà sur la liste (casse différente) n’ajoute pas de seconde ligne', (await page.locator('.courses-line', { hasText: 'Piles' }).count()) === 1);
  await page.getByLabel('Ajouter un article').fill('');

  // --- En magasin : cocher, noter un prix ---------------------------------------
  const lait = page.locator('.courses-line', { hasText: 'Lait' });
  await lait.getByRole('checkbox').click();
  check('Cocher met l’article dans le panier', (await lait.getAttribute('class'))?.includes('checked') ?? false);
  check('Un article coché attend son prix', await lait.locator('.courses-price').isVisible());
  await lait.locator('.courses-price').fill('2,38');
  await lait.locator('.courses-price').press('Enter');
  await page.waitForFunction(() => document.querySelector('.courses-summary-basket')?.textContent?.includes('2,38'));
  check('Le panier additionne les prix saisis', (await text(page.locator('.courses-summary-basket'))).includes('Panier : 2,38 €'));

  const tomates = page.locator('.courses-line', { hasText: 'Tomates' });
  await tomates.getByRole('checkbox').click();
  await tomates.locator('.courses-price').fill('abc');
  await tomates.locator('.courses-price').press('Enter');
  check('Un prix illisible est signalé, pas enregistré', (await tomates.locator('.courses-price').getAttribute('class'))?.includes('invalid') ?? false);
  check('Le panier compte ce qui n’a pas de prix', (await text(page.locator('.courses-summary-basket'))).includes('(1 sans prix)'));
  await tomates.getByRole('checkbox').click();
  check('Décocher retire du panier', !((await tomates.getAttribute('class'))?.includes('checked') ?? true));
  check('Le résumé compte ce qui reste à prendre', (await text(page.locator('.courses-summary'))).includes('2 à prendre · 1 dans le panier'));

  await toHub(page);
  await page.waitForSelector('.hub-picker-card');
  await page.getByRole('button', { name: /Courses/ }).click();
  await page.waitForSelector('.courses-line');
  check(
    'La liste, les coches et les prix survivent à un rechargement',
    (await page.locator('.courses-line.checked', { hasText: 'Lait' }).count()) === 1 &&
      (await page.locator('.courses-line', { hasText: 'Lait' }).locator('.courses-price').inputValue()) === '2,38',
  );

  // --- Supprimer un article du catalogue ----------------------------------------
  await page.locator('.courses-line-main', { hasText: 'Piles AA' }).click();
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Supprimer l’article' }).click();
  await page.waitForSelector('.courses-item-editor', { state: 'detached' });
  await page.getByLabel('Ajouter un article').fill('pil');
  await page.waitForTimeout(200);
  check('Un article supprimé disparaît de la liste et des suggestions', (await page.locator('.courses-suggestion').count()) === 0 && (await page.locator('.courses-line', { hasText: 'Piles' }).count()) === 0);
  await page.getByLabel('Ajouter un article').fill('');

  // --- Terminer la course (étape 4) --------------------------------------------
  // État à ce stade : Lait (habituel, à chaque course) coché à 2,38 € ; Tomates (ponctuel) non coché.
  await addItem(page, 'Lessive');
  await page.locator('.courses-line-main', { hasText: 'Lessive' }).click();
  await page.locator('#courses-recurrence').selectOption('3');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.waitForSelector('.courses-item-editor', { state: 'detached' });
  const lessive = page.locator('.courses-line', { hasText: 'Lessive' });
  await lessive.getByRole('checkbox').click();
  await lessive.locator('.courses-price').fill('8,99');
  await lessive.locator('.courses-price').press('Enter');
  await page.locator('.courses-line', { hasText: 'Tomates' }).getByRole('checkbox').click();
  await page.waitForFunction(() => document.querySelector('.courses-summary-basket')?.textContent?.includes('11,37'));

  await page.getByRole('button', { name: 'Terminer la course' }).click();
  await page.waitForSelector('.courses-close-dialog');
  check('La fenêtre récapitule le panier', (await page.locator('.courses-close-recap').textContent())?.includes('3 articles dans le panier') ?? false);
  check('Le total est proposé d’après les prix saisis', (await page.locator('#courses-close-total').inputValue()) === '11,37');
  check(
    'Elle dit ce qui n’a pas de prix, et que le ticket fait foi',
    (await text(page.locator('.courses-close-dialog .field-hint'))).includes('(1 article sans prix). Le ticket fait foi.'),
  );
  check(
    'La dépense part au budget par défaut (case cochée)',
    await page.getByLabel('Ajouter la dépense au Budget (catégorie Courses)').isChecked(),
  );
  await page.getByLabel('Magasin').fill('Leclerc');
  await page.locator('#courses-close-total').fill('12,50');
  await page.locator('.courses-close-dialog').getByRole('button', { name: 'Terminer la course' }).click();
  await page.waitForSelector('.courses-close-dialog', { state: 'detached' });
  check(
    'La course est enregistrée avec le total du ticket, et le dit — ajout au budget compris',
    (await text(page.locator('.courses-notice'))).includes('Course enregistrée : 12,50 € chez Leclerc. 1 habituel remis sur la liste. Ajoutée au budget.'),
    await text(page.locator('.courses-notice')),
  );
  const names = await page.locator('.courses-line-name').allTextContents();
  check('L’habituel « à chaque course » revient sur la liste, décoché', JSON.stringify(names) === JSON.stringify(['Lait demi-écrémé']) && (await page.locator('.courses-line.checked').count()) === 0, names.join(' | '));
  check('Il revient avec sa quantité habituelle', (await page.locator('.courses-line-meta').first().textContent())?.startsWith('2') ?? false);
  check('Sans rien dans le panier, pas de bouton « Terminer la course »', (await page.getByRole('button', { name: 'Terminer la course' }).count()) === 0);

  await page.getByRole('tab', { name: /Courses/ }).click();
  await page.waitForSelector('.courses-trip');
  check('L’historique montre la course, son magasin et son total', (await text(page.locator('.courses-trip-head').first())).includes('Leclerc · 3 articles') && (await text(page.locator('.courses-trip-total').first())) === '12,50 €');
  await page.locator('.courses-trip-head').first().click();
  check('Déplier une course montre ce qui a été acheté, avec les prix figés', (await page.locator('.courses-trip-item').count()) === 3 && (await text(page.locator('.courses-trip-item', { hasText: 'Lait' }))).includes('2,38 €'));

  // Deuxième course : le magasin se propose, le dernier prix aussi.
  await page.getByRole('tab', { name: 'Liste' }).click();
  const lait2 = page.locator('.courses-line', { hasText: 'Lait' });
  await lait2.getByRole('checkbox').click();
  const hint = ((await lait2.locator('.courses-price').getAttribute('placeholder')) ?? '').replace(/\s/g, ' ');
  check('Le dernier prix payé s’affiche en indice', hint === '2,38 €', hint);
  await page.getByRole('button', { name: 'Terminer la course' }).click();
  await page.waitForSelector('.courses-close-dialog');
  check('Le magasin habituel est choisi par défaut', (await page.getByRole('radio', { name: 'Leclerc' }).getAttribute('aria-checked')) === 'true');
  await page.locator('.courses-close-dialog').getByRole('button', { name: 'Terminer la course' }).click();
  check('Sans total, la course est refusée avec une explication', (await page.locator('.courses-close-dialog .notice.error').textContent())?.includes('total payé') ?? false);
  await page.locator('#courses-close-total').fill('2,50');
  await page.locator('.courses-close-dialog').getByRole('button', { name: 'Terminer la course' }).click();
  await page.waitForSelector('.courses-close-dialog', { state: 'detached' });
  check('Après la course n° 2, la lessive (toutes les 3 courses) n’est pas encore revenue', (await page.locator('.courses-line', { hasText: 'Lessive' }).count()) === 0);

  // Troisième course : la lessive, achetée à la n° 1, revient pour la n° 4.
  await page.locator('.courses-line', { hasText: 'Lait' }).getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Terminer la course' }).click();
  await page.locator('#courses-close-total').fill('2,40');
  await page.locator('.courses-close-dialog').getByRole('button', { name: 'Terminer la course' }).click();
  await page.waitForSelector('.courses-close-dialog', { state: 'detached' });
  check('Après la course n° 3, la lessive revient à son tour', (await page.locator('.courses-line', { hasText: 'Lessive' }).count()) === 1);
  check('Le compte rendu compte les deux habituels remis', (await text(page.locator('.courses-notice'))).includes('2 habituels remis sur la liste.'));

  await page.getByRole('tab', { name: /Courses/ }).click();
  check('L’onglet compte les courses', (await page.getByRole('tab', { name: /Courses/ }).textContent()) === 'Courses (3)');
  await page.locator('.courses-trip-head').first().click();
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Supprimer cette course' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.courses-trip').length === 2);
  check('Supprimer une course la retire de l’historique', (await page.locator('.courses-trip').count()) === 2);
  await page.getByRole('tab', { name: 'Liste' }).click();

  // --- Chiffres (étape 5) --------------------------------------------------------
  // Restent deux courses, toutes deux ce mois-ci chez Leclerc : 12,50 € et 2,50 €.
  await page.getByRole('tab', { name: 'Chiffres' }).click();
  await page.waitForSelector('.courses-stats');
  const keys = await page.locator('.courses-stats-key').allTextContents();
  check('Ce mois-ci : le total et le nombre de courses', (keys[0] ?? '').replace(/\s/g, ' ').includes('15,00 €2 courses'), keys[0]);
  check('Le panier moyen, et sur combien de courses', (keys[1] ?? '').replace(/\s/g, ' ').includes('7,50 €sur 2 courses'), keys[1]);
  check('La barre du mois en cours porte son total, arrondi à l’euro', (await text(page.locator('.courses-chart-month.current .courses-chart-value'))) === '15 €');
  check(
    'Le tableau par magasin compte les courses, le total et le panier moyen',
    (await text(page.locator('.courses-stats-table tbody tr').first())) === 'Leclerc215,00 €7,50 €',
    await text(page.locator('.courses-stats-table tbody tr').first()),
  );
  const tracked = await page.locator('.courses-stats-select option').allTextContents();
  check('Seuls les articles avec un prix se suivent, par ordre alphabétique', JSON.stringify(tracked) === JSON.stringify(['Lait demi-écrémé', 'Lessive']), tracked.join(' | '));
  check('Le dernier prix d’un article et son magasin', (await text(page.locator('.courses-price-summary'))).includes('Dernier prix 2,38 € chez Leclerc'));
  const typologyBlock = page.locator('[aria-label="Par typologie"]');
  check('Les chiffres disent en quoi part l’argent, par typologie', (await text(typologyBlock)).includes('Alimentation') && (await text(typologyBlock)).includes('Essentiel'));
  await typologyBlock.getByRole('radio', { name: 'Tout' }).click();
  check('… sur la période choisie', (await typologyBlock.getByRole('radio', { name: 'Tout' }).getAttribute('aria-checked')) === 'true');
  await page.locator('.courses-stats-select').selectOption({ label: 'Lessive' });
  check('Changer d’article change son historique', (await text(page.locator('.courses-price-summary'))).includes('8,99 €'));
  await page.getByRole('tab', { name: 'Liste' }).click();

  // --- Le lien avec le budget (étape 6) -------------------------------------------
  // Restent les courses n° 1 (12,50 €) et n° 2 (2,50 €), envoyées au budget ; la n° 3 a été supprimée.
  await page.getByRole('tab', { name: /Courses/ }).click();
  await page.locator('.courses-trip-head').first().click();
  await page.waitForSelector('.courses-trip-budget');
  check('L’historique dit qu’une course est dans le budget', (await page.locator('.courses-trip-budget').textContent()) === 'Dans le Budget ✓');

  // Une course terminée sans l'envoyer, puis envoyée après coup.
  await page.getByRole('tab', { name: 'Liste' }).click();
  await page.locator('.courses-line', { hasText: 'Lait' }).getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Terminer la course' }).click();
  await page.getByLabel('Ajouter la dépense au Budget (catégorie Courses)').uncheck();
  await page.locator('#courses-close-total').fill('3,10');
  await page.locator('.courses-close-dialog').getByRole('button', { name: 'Terminer la course' }).click();
  await page.waitForSelector('.courses-close-dialog', { state: 'detached' });
  check('Case décochée : la course n’est pas envoyée, et le compte rendu n’en parle pas', !(await text(page.locator('.courses-notice'))).includes('budget'));
  await page.getByRole('tab', { name: /Courses/ }).click();
  await page.locator('.courses-trip-head').first().click();
  const sendLater = page.getByRole('button', { name: 'Ajouter au budget' });
  check('Une course absente du budget propose de l’y ajouter', await sendLater.isVisible());
  await sendLater.click();
  await page.waitForSelector('.courses-trip-budget');
  check('Ajoutée après coup, elle est dans le budget', (await page.locator('.courses-trip-budget').textContent()) === 'Dans le Budget ✓');
  await page.locator('.courses-trip-head').first().click();
  page.once('dialog', (d) => void d.accept());
  await page.locator('.courses-trip-head').first().click();
  await page.getByRole('button', { name: 'Supprimer cette course' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.courses-trip').length === 2);

  // De l'autre côté : Budget a reçu les dépenses, et perdu celles des courses supprimées.
  // (Seule vérification qui entre dans un autre module : c'est l'objet même du lien.)
  await page.getByRole('button', { name: 'Tous les modules' }).click();
  await page.waitForSelector('.hub-picker-card');
  await page.getByRole('button', { name: /Budget/ }).click();
  await page.waitForSelector('.budget-tab');
  const budgetRows = page.locator('.budget-entry-row', { hasText: 'Courses — Leclerc' });
  await budgetRows.first().waitFor({ timeout: 10000 }).catch(() => {});
  const amounts = (await budgetRows.locator('.budget-row-amount').allTextContents()).map((t) => t.replace(/\s/g, ' ')).sort();
  check(
    'Budget a les dépenses des courses restantes, avec leur montant — pas celles des courses supprimées',
    JSON.stringify(amounts) === JSON.stringify(['-12,50 €', '-2,50 €']),
    amounts.join(' | '),
  );
  check(
    'Sans catégorie « Courses » créée dans Budget, la dépense y est « à classer »',
    (await budgetRows.first().locator('.budget-row-category').textContent()) === 'À classer',
  );

  // Le contenu des courses dans Budget (docs/etude-courses-typologies.md) : la part qui les contient le montre.
  await page.locator('.budget-pie-legend-item', { hasText: 'À classer' }).first().click();
  const content = page.locator('.budget-shopping');
  await content.waitFor({ timeout: 10000 }).catch(() => {});
  check('Toucher la part des courses montre leur contenu, par typologie', (await text(content)).includes('Le contenu de tes courses'));
  check('… l’alimentation et l’entretien y sont, devinés d’après les articles', (await text(content)).includes('Alimentation') && (await text(content)).includes('Entretien'));
  await content.locator('.budget-shopping-trips summary').click();
  check('… avec les courses détaillées', (await text(content.locator('.budget-shopping-trips summary'))).includes('2 courses détaillées'));
  // La course qui contient la lessive : on les déplie l'une après l'autre.
  const lessiveLine = content.locator('.budget-shopping-lines li', { hasText: 'Lessive' });
  for (const button of await content.locator('.budget-shopping-trip').all()) {
    await button.click();
    await content.locator('.budget-shopping-lines').waitFor();
    if ((await lessiveLine.count()) > 0) break;
  }
  check('Une course se déplie sur ses lignes, classées', (await lessiveLine.count()) === 1 && (await lessiveLine.locator('select').inputValue()) === 'entretien');
  await lessiveLine.locator('select').selectOption('maison');
  await content.locator('.budget-shopping-row', { hasText: 'Maison et équipement' }).waitFor({ timeout: 5000 }).catch(() => {});
  check('Reclasser une ligne change le contenu aussitôt', await content.locator('.budget-shopping-row', { hasText: 'Maison et équipement' }).isVisible());
  check(
    '… et reclasse l’article dans Courses (ses autres courses suivent)',
    await page.evaluate(() => (JSON.parse(localStorage.getItem('palier.v1') ?? '{}').coursesItems ?? []).find((i) => i.name === 'Lessive')?.typology === 'maison'),
  );
  await page.getByRole('button', { name: 'Tous les modules' }).click();
  await page.waitForSelector('.hub-picker-card');
  await page.getByRole('button', { name: /Courses/ }).click();
  await page.waitForSelector('.courses-add');

  await page.getByRole('button', { name: 'Tous les modules' }).click();
  await page.waitForSelector('.hub-picker-card');
  check('Retour aux modules ramène sur l’écran de choix', await page.locator('.hub-picker').isVisible());
  await context.close();

  // --- Téléphone ------------------------------------------------------------------
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mp = await mobile.newPage();
  await openComete(mp, BASE);
  await addItem(mp, 'Papier toilette triple épaisseur, lot de douze rouleaux');
  await addItem(mp, 'Café moulu');
  await mp.locator('.courses-line', { hasText: 'Café' }).getByRole('checkbox').click();
  check(
    'Liste sans débordement horizontal sur téléphone, même avec un nom long et un prix',
    await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  );
  check('La barre du haut passe en icônes seules sur téléphone', !(await mp.locator('.courses-topbar-label').first().isVisible()));
  await mp.getByRole('button', { name: 'Terminer la course' }).click();
  await mp.waitForSelector('.courses-close-dialog');
  check(
    'Fenêtre « Terminer la course » sans débordement sur téléphone',
    await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  );
  await mp.getByLabel('Magasin').fill('Intermarché du centre-ville');
  await mp.locator('#courses-close-total').fill('4,20');
  await mp.locator('.courses-close-dialog').getByRole('button', { name: 'Terminer la course' }).click();
  await mp.waitForSelector('.courses-close-dialog', { state: 'detached' });
  await mp.getByRole('tab', { name: /Courses/ }).click();
  await mp.locator('.courses-trip-head').first().click();
  check(
    'Historique déplié sans débordement sur téléphone',
    await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  );
  await mp.getByRole('tab', { name: 'Chiffres' }).click();
  await mp.waitForSelector('.courses-stats');
  check(
    'Chiffres sans débordement sur téléphone',
    await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  );
  await mp.getByRole('tab', { name: 'Liste' }).click();
  await addItem(mp, 'Café moulu');
  await mp.locator('.courses-line-main', { hasText: 'Café' }).click();
  await mp.waitForSelector('.courses-item-editor');
  check(
    'Fenêtre d’un article sans débordement sur téléphone',
    await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  );
  await mobile.close();

  // --- « Payé avec » : une course payée avec la carte Pluxee (Budget, comptes, 2026-10-30) ---
  {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await openComete(p, BASE);
    await p.evaluate(() => {
      const snap = JSON.parse(localStorage.getItem('palier.v1') || '{}');
      snap.budgetAccounts = [
        { id: 'acc-pluxee', name: 'Pluxee', emoji: '🍽️', isDefault: false, balanceCents: null, balanceDay: null, balanceSetAt: null, position: 0 },
      ];
      localStorage.setItem('palier.v1', JSON.stringify(snap));
    });
    await openComete(p, BASE);
    await addItem(p, 'Baguette');
    await p.locator('.courses-line', { hasText: 'Baguette' }).getByRole('checkbox').click();
    await p.getByRole('button', { name: 'Terminer la course' }).click();
    await p.waitForSelector('.courses-close-dialog');
    await p.waitForSelector('.courses-pay-chip');
    const chips = await p.locator('.courses-pay-chip').allTextContents();
    check('Deux comptes au budget : « Payé avec » propose les deux, le principal choisi', chips.length === 2 && (await p.locator('.courses-pay-chip.on').textContent())?.includes('Compte courant'), chips.join(' | '));
    await p.locator('.courses-pay-chip', { hasText: 'Pluxee' }).click();
    await p.getByLabel('Magasin').fill('Boulangerie');
    await p.locator('#courses-close-total').fill('3,20');
    await p.locator('.courses-close-dialog').getByRole('button', { name: 'Terminer la course' }).click();
    await p.waitForSelector('.courses-close-dialog', { state: 'detached' });
    check('Le compte rendu dit le compte', (await text(p.locator('.courses-notice'))).includes('payée avec Pluxee'), await text(p.locator('.courses-notice')));
    const spent = await p.evaluate(() => JSON.parse(localStorage.getItem('palier.v1') || '{}').budgetEntries ?? []);
    check(
      'La dépense est au budget, sur le compte Pluxee',
      spent.length === 1 && spent[0].accountId === 'acc-pluxee' && spent[0].amountCents === -320,
      JSON.stringify(spent),
    );
    check('Aucune erreur JavaScript (payé avec)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // --- Payée sur deux comptes : 19,70 € Pluxee, 1 € en banque (2026-12-02) ---
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await openComete(p, BASE);
    await p.evaluate(() => {
      const snap = JSON.parse(localStorage.getItem('palier.v1') || '{}');
      snap.budgetAccounts = [
        { id: 'acc-pluxee', name: 'Pluxee', emoji: '🍽️', isDefault: false, balanceCents: null, balanceDay: null, balanceSetAt: null, position: 0 },
      ];
      localStorage.setItem('palier.v1', JSON.stringify(snap));
    });
    await openComete(p, BASE);
    await addItem(p, 'Lardons');
    await p.locator('.courses-line', { hasText: 'Lardons' }).getByRole('checkbox').click();
    await p.getByRole('button', { name: 'Terminer la course' }).click();
    await p.waitForSelector('.courses-pay-chip');
    await p.locator('.courses-pay-chip', { hasText: 'Pluxee' }).click();
    await p.getByLabel('Magasin').fill('Auchan');
    await p.locator('#courses-close-total').fill('20,70');
    await p.getByRole('button', { name: '＋ Payer une partie avec un autre compte' }).click();
    const split = p.getByRole('group', { name: 'Une partie avec un autre compte' });
    check('L’autre compte proposé est celui qui n’est pas choisi', (await split.locator('.courses-pay-chip.on').textContent())?.includes('Compte courant'));
    await p.getByLabel('Montant payé avec l’autre compte (€)').fill('25');
    await p.locator('.courses-close-dialog').getByRole('button', { name: 'Terminer la course' }).click();
    check('Une partie plus grande que le total est refusée', (await text(p.locator('.courses-close-dialog .notice.error'))).includes('plus petite que le total'));
    await p.getByLabel('Montant payé avec l’autre compte (€)').fill('1');
    check('Le reste se calcule', (await text(split.locator('.field-hint'))).includes('19,70'), await text(split.locator('.field-hint')));
    check('Fenêtre sans débordement sur téléphone (deux comptes)', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await p.locator('.courses-close-dialog').getByRole('button', { name: 'Terminer la course' }).click();
    await p.waitForSelector('.courses-close-dialog', { state: 'detached' });
    const spent = await p.evaluate(() => JSON.parse(localStorage.getItem('palier.v1') || '{}').budgetEntries ?? []);
    const parts = spent.map((e) => [e.accountId ?? null, e.amountCents]).sort((x, y) => x[1] - y[1]);
    check(
      'Deux dépenses au budget : 19,70 € sur Pluxee, 1 € sur le compte principal',
      spent.length === 2 && JSON.stringify(parts) === JSON.stringify([['acc-pluxee', -1970], [null, -100]]),
      JSON.stringify(parts),
    );
    check('Le compte rendu dit les deux parties', (await text(p.locator('.courses-notice'))).includes('avec Pluxee'), await text(p.locator('.courses-notice')));
    await p.getByRole('tab', { name: /Courses/ }).click();
    await p.locator('.courses-trip-head', { hasText: 'Auchan' }).click();
    check('L’historique la dit dans le Budget', (await p.locator('.courses-trip-budget').count()) >= 1);
    // Corriger après coup (2026-12-02) : le total, et le paiement sur deux comptes.
    await p.getByRole('button', { name: 'Modifier le total ou le paiement' }).click();
    const fixDialog = p.getByRole('dialog', { name: 'Modifier la course' });
    await fixDialog.waitFor();
    await fixDialog.locator('#courses-trip-total').fill('21');
    await fixDialog.locator('.courses-pay-chip', { hasText: 'Pluxee' }).first().click();
    await fixDialog.getByRole('button', { name: '＋ Payer une partie avec un autre compte' }).click();
    await fixDialog.getByLabel('Montant payé avec l’autre compte (€)').fill('1,50');
    await fixDialog.getByRole('button', { name: 'Enregistrer' }).click();
    await fixDialog.waitFor({ state: 'detached' });
    const refixed = await p.evaluate(() => JSON.parse(localStorage.getItem('palier.v1') || '{}'));
    const fixedParts = (refixed.budgetEntries ?? []).map((e) => [e.accountId ?? null, e.amountCents]).sort((x, y) => x[1] - y[1]);
    check(
      'Corrigée après coup : Budget refait, 19,50 € sur Pluxee et 1,50 € sur le principal, sans doublon',
      JSON.stringify(fixedParts) === JSON.stringify([['acc-pluxee', -1950], [null, -150]]),
      JSON.stringify(fixedParts),
    );
    check('Le total de la course suit', (refixed.coursesTrips ?? []).some((t) => t.totalCents === 2100), JSON.stringify((refixed.coursesTrips ?? []).map((t) => t.totalCents)));
    check('Le compte rendu dit la correction', (await text(p.locator('.courses-notice'))).includes('corrigée'), await text(p.locator('.courses-notice')));
    if (!(await p.getByRole('button', { name: 'Supprimer cette course' }).isVisible())) await p.locator('.courses-trip-head', { hasText: 'Auchan' }).click();
    p.once('dialog', (d) => d.accept());
    await p.getByRole('button', { name: 'Supprimer cette course' }).click();
    await p.waitForFunction(() => (JSON.parse(localStorage.getItem('palier.v1') || '{}').budgetEntries ?? []).length === 0, null, { timeout: 5000 }).catch(() => {});
    const left = await p.evaluate(() => (JSON.parse(localStorage.getItem('palier.v1') || '{}').budgetEntries ?? []).length);
    check('Supprimer la course retire ses deux dépenses', left === 0, String(left));
    check('Aucune erreur JavaScript (deux comptes)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // --- Sans réseau, au fond du magasin (2026-11-09) ----------------------------
  // En mode local, rien ne passe par le réseau ; couper la connexion du navigateur
  // fait tout de même passer chaque écriture par la file (navigator.onLine), qui
  // part dès le retour du réseau — le chemin de l'écran, de bout en bout.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await openComete(p, BASE);
    await addItem(p, 'Lait');
    const outbox = () => p.evaluate(() => JSON.parse(localStorage.getItem('courses.outbox.v1') || '[]').length);
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('palier.v1') || '{}'));

    await ctx.setOffline(true);
    await p.locator('.courses-line', { hasText: 'Lait' }).getByRole('checkbox').click();
    await addItem(p, 'Pain');
    check('Sans réseau, la coche se voit tout de suite', await p.locator('.courses-line', { hasText: 'Lait' }).getByRole('checkbox').isChecked());
    check('… et l’article ajouté aussi', (await p.locator('.courses-line-name', { hasText: 'Pain' }).count()) === 1);
    check('Rien n’est perdu : trois écritures attendent sur le téléphone', (await outbox()) === 3, String(await outbox()));
    check('Un bandeau dit ce qui attend', (await text(p.locator('.courses-offline'))).includes('3 modifications en attente'));
    const before = await saved();
    check('Rien n’est encore écrit dans les données', (before.coursesList ?? []).length === 1 && !(before.coursesList ?? [])[0].checked);

    // Terminer la course sans réseau : gardée, elle partira avec le reste.
    await p.getByRole('button', { name: 'Terminer la course' }).click();
    await p.waitForSelector('.courses-close-dialog');
    await p.getByLabel('Magasin').fill('Auchan');
    await p.locator('#courses-close-total').fill('4,20');
    await p.locator('.courses-close-dialog').getByRole('button', { name: 'Terminer la course' }).click();
    await p.waitForSelector('.courses-close-dialog', { state: 'detached' });
    check('La course terminée sans réseau est gardée, et le compte rendu le dit', (await text(p.locator('.courses-notice'))).includes('gardée sur le téléphone'));
    check('La liste ne garde que ce qui n’était pas dans le panier', (await p.locator('.courses-line').count()) === 1 && (await p.locator('.courses-line-name', { hasText: 'Pain' }).count()) === 1);

    await ctx.setOffline(false);
    await p.waitForFunction(() => (JSON.parse(localStorage.getItem('courses.outbox.v1') || '[]').length === 0), null, { timeout: 10000 }).catch(() => {});
    const after = await saved();
    check('Le réseau revenu, tout part : la file est vide', (await outbox()) === 0, String(await outbox()));
    check('La course est enregistrée, une seule fois', (after.coursesTrips ?? []).length === 1 && after.coursesTrips[0].totalCents === 420, JSON.stringify(after.coursesTrips));
    check('Le magasin créé sans réseau existe', (after.coursesStores ?? []).some((st) => st.name === 'Auchan'));
    check('Le pain attend la prochaine course', (after.coursesList ?? []).length === 1);
    await p.waitForFunction(() => !document.querySelector('.courses-offline'), null, { timeout: 5000 }).catch(() => {});
    check('Le bandeau disparaît', (await p.locator('.courses-offline').count()) === 0);
    check('Aucune erreur JavaScript (hors ligne)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // --- Les modèles de liste (§20, 2026-11-28) ------------------------------------
  {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await openComete(p, BASE);
    const dialog = p.locator('.courses-templates');
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('palier.v1') || '{}'));

    await addItem(p, 'Lardons');
    await addItem(p, 'Crème fraîche');
    await p.getByRole('button', { name: /^📋 Modèles/ }).click();
    await p.waitForSelector('.courses-templates');
    check('Sans modèle, la fenêtre explique ce qu’est un modèle', (await text(dialog.locator('.courses-templates-empty'))).includes('liste toute faite'));
    await dialog.getByLabel('Nouveau modèle').fill('Semaine type');
    await dialog.getByRole('button', { name: 'Depuis la liste actuelle (2)' }).click();
    await p.waitForFunction(() => document.querySelector('.courses-template-row')?.textContent?.includes('2 articles'));
    check('La liste en cours devient un modèle', (await text(dialog.locator('.courses-template-row'))).includes('Semaine type'));

    // Le modifier : une quantité, un article du catalogue, un article nouveau.
    await dialog.getByRole('button', { name: 'Modifier Semaine type' }).click();
    await dialog.getByLabel('Quantité de Lardons').fill('500 g');
    await dialog.getByLabel('Quantité de Lardons').press('Enter');
    await dialog.getByLabel('Article à ajouter au modèle').fill('Œufs');
    await dialog.getByLabel('Quantité', { exact: true }).fill('6');
    await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await p.waitForFunction(() => document.querySelectorAll('.courses-template-line').length === 3);
    await dialog.getByLabel('Article à ajouter au modèle').fill('lardon');
    check('Un article déjà dans le modèle n’y entre pas deux fois (au pluriel près)', await dialog.getByRole('button', { name: 'Ajouter', exact: true }).isDisabled());
    await dialog.getByLabel('Article à ajouter au modèle').fill('');
    const data = await saved();
    check(
      'Le modèle est gardé, avec ses quantités, et l’article nouveau entre au catalogue',
      (data.coursesTemplates ?? []).length === 1 &&
        (data.coursesTemplateLines ?? []).map((l) => l.quantity).join('|') === '500 g||6' &&
        (data.coursesItems ?? []).some((i) => i.name === 'Œufs'),
      JSON.stringify(data.coursesTemplateLines),
    );

    // Vider la liste, puis la remplir avec le modèle — sauf ce qu'on a encore.
    await dialog.getByRole('button', { name: 'Fermer' }).click();
    for (const name of ['Lardons', 'Crème fraîche']) {
      await p.locator('.courses-line', { hasText: name }).locator('.courses-line-name').click();
      await p.getByRole('button', { name: 'Retirer de la liste' }).click();
      await p.waitForFunction((n) => ![...document.querySelectorAll('.courses-line-name')].some((el) => el.textContent === n), name);
    }
    await addItem(p, 'Œufs');
    check('Le modèle se propose en raccourci sous le champ d’ajout', await p.getByRole('button', { name: 'Remplir avec Semaine type' }).isVisible());
    await p.getByRole('button', { name: 'Remplir avec Semaine type' }).click();
    await p.waitForSelector('.courses-template-apply');
    check('Le raccourci ouvre l’aperçu du modèle', (await text(dialog.locator('.modal-title'))).includes('Remplir avec « Semaine type »'));
    check('L’aperçu dit ce qui est déjà sur la liste', (await text(dialog.locator('.courses-template-check', { hasText: 'Œufs' }))).includes('déjà sur la liste'));
    await dialog.locator('.courses-template-check', { hasText: 'Crème' }).getByRole('checkbox').uncheck();
    await dialog.getByRole('button', { name: 'Ajouter à la liste (2)' }).click();
    await p.waitForSelector('.courses-templates', { state: 'detached' });
    check('Le compte rendu dit ce qui a été ajouté et complété', (await text(p.locator('.courses-notice'))).includes('« Semaine type » : 1 article ajouté, 1 complété'), await text(p.locator('.courses-notice')));
    const after = await saved();
    const lines = (after.coursesList ?? []).map((e) => `${(after.coursesItems ?? []).find((i) => i.id === e.itemId)?.name}:${e.quantity}`).sort();
    check('Les lardons arrivent avec leur quantité, les œufs ne sont pas doublés, la crème décochée reste dehors', JSON.stringify(lines) === JSON.stringify(['Lardons:500 g', 'Œufs:6']), JSON.stringify(lines));
    await addItem(p, 'Pain');
    check('On ajoute ensuite le ponctuel comme d’habitude', (await p.locator('.courses-line').count()) === 3);

    // Le supprimer : la liste n'est pas touchée.
    await p.getByRole('button', { name: /^📋 Modèles/ }).click();
    await dialog.getByRole('button', { name: 'Modifier Semaine type' }).click();
    await dialog.getByRole('button', { name: 'Supprimer le modèle' }).click();
    await dialog.getByRole('button', { name: 'Oui, supprimer' }).click();
    await p.waitForSelector('.courses-templates-empty');
    check('Supprimer un modèle ne touche pas à la liste', (await p.locator('.courses-line').count()) === 3 && ((await saved()).coursesTemplateLines ?? []).length === 0);
    check('Aucune erreur JavaScript (modèles)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}
