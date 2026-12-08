// Prüfung im Browser gegen die Test-Instanz nach dem Smoke-Test: Bildschirmfotos und Fehler der Konsole.
//   node ui-check.mjs http://net:8080
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://net:8080';
const OUT = '/work/shots';
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1400, height: 950 }, locale: 'de-CH', timezoneId: 'Europe/Zurich' });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const problems = [];
page.on('pageerror', (e) => problems.push(`Fehler auf der Seite: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') problems.push(`Konsole: ${m.text()}`);
});

const shot = async (name, full = false) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  console.log(`Bild ${name}`);
};
const api = (method, path, body) =>
  page.evaluate(
    async ([m, p, b]) => {
      const res = await fetch(`/api${p}`, {
        method: m,
        headers: { 'x-patchwork': '1', ...(b ? { 'content-type': 'application/json' } : {}) },
        body: b ? JSON.stringify(b) : undefined,
      });
      const text = await res.text();
      return { status: res.status, data: text ? JSON.parse(text) : null };
    },
    [method, path, body],
  );

async function login(username, password) {
  await page.goto(`${BASE}/login`);
  await page.fill('#login-user', username);
  await page.fill('#login-pass', password);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

/** Notiz bzw. Antwort senden, Status bleibt (Status beim Senden, Entscheid vom 04.11.2026) */
async function sendKeepingStatus(label = 'Notiz speichern') {
  await page.getByRole('button', { name: label }).click();
  await page.getByRole('menuitem', { name: /^bleibt «/ }).click();
}

async function step(name, fn) {
  try {
    await fn();
  } catch (err) {
    problems.push(`${name}: ${err.message.split('\n')[0]}`);
    await page.screenshot({ path: `${OUT}/fehler-${name}.png` }).catch(() => undefined);
  }
}

await login('ada@test.local', 'geheim-geheim');

await step('eingang', async () => {
  await page.goto(`${BASE}/inbox`);
  await page.getByRole('button', { name: '+ Neu' }).waitFor();
  await shot('01-eingang');
  await page.getByRole('button', { name: '+ Neu' }).click();
  await page.locator('#new-channel').waitFor();
  await shot('02-neuer-vorgang');
  await page.keyboard.press('Escape');
});

await step('vorgang', async () => {
  await page.goto(`${BASE}/items/PW-1`);
  await page.locator('.timeline').waitFor();
  await shot('03-vorgang', true);
  // «?» beim Typ erklärt Störung und Aufgabe (Darüberfahren und Tastatur)
  const tip = page.locator('.side .type-label .help-text');
  if (await tip.isVisible()) throw new Error('Erklärung zum Typ ohne Darüberfahren sichtbar');
  await page.locator('.side .type-label .help-icon').hover();
  await tip.waitFor({ state: 'visible' });
  const text = await tip.innerText();
  // Leitfrage und Beispiele aus Verwaltung → Allgemein, «Typ wählen» (Entscheid vom 16.11.2026)
  if (!text.includes('Störung: Ging bisher, geht nicht mehr (z.B. Drucker druckt nicht mehr') || !text.includes('Aufgabe: Etwas Neues oder Anderes (z.B.')) {
    throw new Error(`Erklärung zum Typ: ${text}`);
  }
  await page.locator('.side').screenshot({ path: `${OUT}/83-typ-erklaerung.png` });
  console.log('Bild 83-typ-erklaerung');
  await page.mouse.move(0, 0);
  await tip.waitFor({ state: 'hidden' });
  await page.locator('.side .type-label .help-icon').focus();
  await tip.waitFor({ state: 'visible' });
  await page.locator('.side .type-label .help-icon').blur();
});

await step('bild-einfuegen', async () => {
  await page.getByRole('button', { name: 'Intern', exact: true }).click();
  // Screenshot aus der Zwischenablage einfügen
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 260;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(0, 0, 900, 260);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = '34px sans-serif';
    ctx.fillText('Testbild aus der Zwischenablage (900 × 260)', 30, 140);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const data = new DataTransfer();
    data.items.add(new File([blob], 'image.png', { type: 'image/png' }));
    const editor = document.querySelector('.composer .ProseMirror');
    editor.focus();
    editor.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await page.locator('.composer .ProseMirror img[data-ref^="upload:"]').waitFor();
  await page.locator('.composer .ProseMirror').press('End');
  await page.keyboard.type('Notiz mit eingefügtem Bild');
  await page.locator('.composer').screenshot({ path: `${OUT}/04-antwortfeld-mit-bild.png` });
  console.log('Bild 04-antwortfeld-mit-bild');
  await sendKeepingStatus();
  await page.locator('.timeline .message.note img.text-image').first().waitFor();
  await page.locator('.timeline .message.note').first().screenshot({ path: `${OUT}/05-notiz-mit-bild.png` });
  console.log('Bild 05-notiz-mit-bild');
});

await step('originalmail', async () => {
  await page.locator('section.original').getByRole('button', { name: 'Originalmail' }).click();
  await page.locator('.dialog .headers').waitFor();
  await shot('06-originalmail');
  await page.keyboard.press('Escape');
});

await step('mails-im-verlauf', async () => {
  await page.goto(`${BASE}/items/PW-1`);
  const line = page.locator('.timeline .mail-line').filter({ hasText: 'Eingangsbestätigung' }).first();
  await line.waitFor();
  const text = (await line.innerText()).replace(/\s+/g, ' ');
  if (!/Mail «Eingangsbestätigung» an \S/.test(text)) throw new Error(`Mail-Zeile: ${text}`);
  if (!(await page.locator('.timeline .mail-line').filter({ hasText: 'Mail «Abgeschlossen»' }).count())) throw new Error('Mail «Abgeschlossen» fehlt im Verlauf');
  await line.screenshot({ path: `${OUT}/30-mail-zeile.png` });
  console.log('Bild 30-mail-zeile');
  await line.getByRole('button', { name: 'ansehen' }).click();
  await page.locator('.dialog .headers').waitFor();
  const footer = page.locator('.dialog .mail-html td[style*="border-top"]').last();
  await footer.waitFor();
  const footerSize = await footer.evaluate((el) => getComputedStyle(el).fontSize);
  if (footerSize !== '12px') throw new Error(`Fusszeile im Modal ${footerSize} statt 12px`);
  for (const label of ['Status', 'An', 'Betreff']) {
    if (!(await page.locator('.dialog .headers dt', { hasText: new RegExp(`^${label}$`) }).count())) throw new Error(`Kopf ohne ${label}`);
  }
  await page.locator('.dialog').screenshot({ path: `${OUT}/31-mail-modal.png` });
  console.log('Bild 31-mail-modal');
  // Dunkles Farbschema: die Mail bleibt hell wie versendet
  await page.emulateMedia({ colorScheme: 'dark' });
  const background = await page.locator('.dialog .own-mail').evaluate((el) => getComputedStyle(el).backgroundColor);
  if (background !== 'rgb(255, 255, 255)') throw new Error(`Mail im dunklen Farbschema mit Hintergrund ${background}`);
  await page.locator('.dialog').screenshot({ path: `${OUT}/34-mail-modal-dunkel.png` });
  console.log('Bild 34-mail-modal-dunkel');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.keyboard.press('Escape');
  await page.locator('.dialog').waitFor({ state: 'detached' });
  // Öffentliche Antwort: «Mail ansehen» in der Kopfzeile
  const reply = page.locator('.timeline .message.reply').filter({ has: page.getByRole('button', { name: 'Mail ansehen' }) }).first();
  await reply.getByRole('button', { name: 'Mail ansehen' }).click();
  await page.locator('.dialog .headers').waitFor();
  const title = await page.locator('.dialog').innerText();
  if (!title.includes('Mail «Öffentliche Antwort»')) throw new Error('Modal der Antwort ohne Titel «Öffentliche Antwort»');
  await page.locator('.dialog').screenshot({ path: `${OUT}/32-antwort-mail.png` });
  console.log('Bild 32-antwort-mail');
  await page.keyboard.press('Escape');
  await shot('33-verlauf-mit-mails', true);
});

await step('notiz-zeit', async () => {
  // Admin setzt eine interne Notiz auf gestern 09:30; sie zeigt «Zeit angepasst» mit der ursprünglichen Zeit
  await page.goto(`${BASE}/items/PW-1`);
  await page.locator('.timeline').waitFor();
  await page.getByRole('button', { name: 'Intern', exact: true }).click();
  await page.locator('.composer .ProseMirror').click();
  await page.keyboard.type('Telefonat von gestern nachgetragen');
  await sendKeepingStatus();
  const note = page.locator('.timeline .message.note', { hasText: 'Telefonat von gestern nachgetragen' });
  await note.waitFor();
  await note.getByRole('button', { name: 'Zeit anpassen' }).click();
  const input = page.locator('#note-time');
  await input.waitFor();
  const yesterday = await page.evaluate(() => {
    const d = new Date(Date.now() - 86_400_000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:30`;
  });
  await input.fill(yesterday);
  await page.locator('.dialog').screenshot({ path: `${OUT}/65-notiz-zeit-dialog.png` });
  console.log('Bild 65-notiz-zeit-dialog');
  await page.locator('.dialog').getByRole('button', { name: 'Speichern', exact: true }).click();
  await page.locator('.toast', { hasText: 'Zeit der Notiz angepasst' }).waitFor();
  const marker = note.locator('.time-changed');
  await marker.waitFor();
  const title = (await marker.getAttribute('title')) ?? '';
  if (!title.startsWith('Ursprünglich') || !title.includes('Ada Admin')) throw new Error(`Hinweis «Zeit angepasst»: ${title}`);
  const time = (await note.locator('.time').first().innerText()).trim();
  if (!time.endsWith('09:30')) throw new Error(`Zeit der Notiz nach dem Anpassen: ${time}`);
  await note.screenshot({ path: `${OUT}/66-notiz-zeit-angepasst.png` });
  console.log('Bild 66-notiz-zeit-angepasst');
});

await step('im-namen', async () => {
  // Admin schreibt eine interne Notiz im Namen von Ivan: Autor Ivan, beim Darüberfahren «erfasst von Ada Admin»
  await page.goto(`${BASE}/items/PW-1`);
  await page.locator('.timeline').waitFor();
  await page.getByRole('button', { name: 'Intern', exact: true }).click();
  const as = page.locator('.composer select[aria-label="Im Namen von"]');
  if ((await as.inputValue()) !== '') throw new Error('«Als» steht nicht auf mir selbst');
  await as.selectOption({ label: 'Ivan IT' });
  await page.locator('.composer .ProseMirror').click();
  await page.keyboard.type('Im Namen von Ivan nachgetragen');
  await page.locator('.composer').screenshot({ path: `${OUT}/85-im-namen.png` });
  console.log('Bild 85-im-namen');
  await sendKeepingStatus();
  const note = page.locator('.timeline .message.note', { hasText: 'Im Namen von Ivan nachgetragen' });
  await note.waitFor();
  const name = note.locator('.entry-head .name');
  if ((await name.innerText()).trim() !== 'Ivan IT') throw new Error(`Autor der Notiz: ${await name.innerText()}`);
  if ((await name.getAttribute('title')) !== 'erfasst von Ada Admin') throw new Error(`Vermerk: ${await name.getAttribute('title')}`);
  if (!(await note.getByRole('button', { name: 'Bearbeiten' }).count())) throw new Error('Erfassender Admin kann die Notiz nicht bearbeiten');
  if ((await as.inputValue()) !== '') throw new Error('«Als» nach dem Senden nicht zurück auf mir selbst');
  await note.screenshot({ path: `${OUT}/86-im-namen-verlauf.png` });
  console.log('Bild 86-im-namen-verlauf');
});

await step('notiz-oeffentlich', async () => {
  // Eigene Notiz öffentlich machen (Entscheid vom 25.11.2026): Rückfrage, danach eine öffentliche Antwort an ihrer Stelle
  await page.goto(`${BASE}/items/PW-1`);
  await page.locator('.timeline').waitFor();
  await page.getByRole('button', { name: 'Intern', exact: true }).click();
  await page.locator('.composer .ProseMirror').click();
  await page.keyboard.type('Doch für den Melder bestimmt');
  await sendKeepingStatus();
  const note = page.locator('.timeline .message.note', { hasText: 'Doch für den Melder bestimmt' });
  await note.waitFor();
  await note.getByRole('button', { name: 'Öffentlich machen' }).click();
  const dialog = page.locator('.dialog', { hasText: 'Notiz öffentlich machen?' });
  await dialog.waitFor();
  await dialog.screenshot({ path: `${OUT}/87-notiz-oeffentlich-rueckfrage.png` });
  console.log('Bild 87-notiz-oeffentlich-rueckfrage');
  await dialog.getByRole('button', { name: 'Öffentlich machen' }).click();
  await page.locator('.toast', { hasText: 'Notiz öffentlich gemacht' }).waitFor();
  const reply = page.locator('.timeline .message.reply', { hasText: 'Doch für den Melder bestimmt' });
  await reply.waitFor();
  if (await reply.getByRole('button', { name: 'Öffentlich machen' }).count()) throw new Error('Antwort bietet «Öffentlich machen» an');
  await reply.screenshot({ path: `${OUT}/88-notiz-oeffentlich-verlauf.png` });
  console.log('Bild 88-notiz-oeffentlich-verlauf');
});

await step('kennung-im-text', async () => {
  // «PW-1» im Text wird zum Link; ein Klick öffnet den Vorgang in der App, ohne die Seite neu zu laden
  const other = (await api('GET', '/items?view=incidents')).data.items.find((i) => i.number !== 1);
  await page.goto(`${BASE}/items/${other.prefix}-${other.number}`);
  await page.locator('.timeline').waitFor();
  await page.getByRole('button', { name: 'Intern', exact: true }).click();
  await page.locator('.composer .ProseMirror').click();
  await page.keyboard.type('Gleiche Ursache wie PW-1');
  await sendKeepingStatus();
  const note = page.locator('.timeline .message.note', { hasText: 'Gleiche Ursache wie PW-1' }).first();
  const link = note.locator('a.item-ref', { hasText: 'PW-1' });
  await link.waitFor();
  if ((await link.getAttribute('target')) !== null) throw new Error('Link auf einen Vorgang öffnet einen neuen Tab');
  await note.screenshot({ path: `${OUT}/88-kennung-im-text.png` });
  console.log('Bild 88-kennung-im-text');
  await page.evaluate(() => (window.__sameDocument = true));
  await link.click();
  await page.waitForURL((url) => url.pathname === '/items/PW-1');
  if (!(await page.evaluate(() => window.__sameDocument === true))) throw new Error('Klick auf den Link lädt die Seite neu');
  await page.locator('.timeline').waitFor();
});

await step('vorschau', async () => {
  // Anhänge der Antwort «Mit Anhängen …» aus dem Smoke-Test öffnen sich im Fenster statt als Download
  await page.goto(`${BASE}/items/PW-1`);
  const message = page.locator('.timeline .message.reply', { hasText: 'Mit Anhängen' }).first();
  await message.waitFor();
  await message.screenshot({ path: `${OUT}/44-anhaenge.png` });
  console.log('Bild 44-anhaenge');
  const downloads = [];
  const onDownload = (d) => downloads.push(d.suggestedFilename());
  page.on('download', onDownload);
  const dialog = page.locator('.dialog');
  const close = async () => {
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  };

  await message.locator('a.attachment', { hasText: 'setup.log' }).click();
  await dialog.locator('pre.text-preview', { hasText: 'mit Grüssen' }).waitFor();
  if (!(await dialog.getByRole('link', { name: 'Herunterladen' }).count())) throw new Error('«Herunterladen» fehlt');
  await dialog.screenshot({ path: `${OUT}/45-vorschau-text.png` });
  console.log('Bild 45-vorschau-text');
  await close();

  await message.locator('a.attachment', { hasText: 'bild.png' }).click();
  const image = dialog.locator('img.preview-image');
  await image.waitFor();
  await page.waitForFunction((img) => img.complete && img.naturalWidth > 0, await image.elementHandle());
  await close();

  await message.locator('a.attachment', { hasText: 'Weitergeleitet.eml' }).click();
  await dialog.locator('.headers', { hasText: 'Weitergeleitete Mail' }).waitFor();
  await dialog.locator('.mail-body', { hasText: 'Inhalt der weitergeleiteten Mail' }).waitFor();
  await dialog.getByRole('link', { name: /innen\.txt/ }).waitFor();
  await dialog.screenshot({ path: `${OUT}/46-vorschau-mail.png` });
  console.log('Bild 46-vorschau-mail');
  await close();
  page.off('download', onDownload);
  if (downloads.length) throw new Error(`Heruntergeladen statt Vorschau: ${downloads.join(', ')}`);

  // PDF im Betrachter des Browsers (im Browser ohne Oberfläche gibt es keinen, deshalb nur der Rahmen)
  await message.locator('a.attachment', { hasText: 'Rechnung.pdf' }).click();
  await dialog.locator('iframe.pdf').waitFor();
  await close();

  // Anhang der Originalmail im zweiten Fenster
  await page.locator('section.original').getByRole('button', { name: 'Originalmail' }).click();
  await dialog.locator('.headers').waitFor();
  await dialog.getByRole('link', { name: /Fehlermeldung/ }).click();
  await page.locator('.dialog pre.text-preview', { hasText: 'Timeout' }).waitFor();
  await shot('47-vorschau-aus-originalmail');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // Eingebettetes Bild einer Outlook-Mail in der Meldung, in der Antwort an seiner Stelle; nicht noch einmal als Anhang
  const inbox = (await api('GET', '/items?view=inbox')).data.items;
  const withImage = inbox.find((i) => i.title.startsWith('Bild im Span'));
  if (!withImage) throw new Error('Vorgang «Bild im Span» fehlt');
  await page.goto(`${BASE}/items/${withImage.prefix}-${withImage.number}`);
  const shown = page.locator('section.original .prose img');
  await shown.waitFor();
  await page.waitForFunction((img) => img.complete && img.naturalWidth > 0, await shown.elementHandle());
  if (await page.locator('section.original a.attachment').count()) throw new Error('Eingebettetes Bild zusätzlich als Anhang');
  const reply = page.locator('.timeline .message.reply', { hasText: 'Hier das neue Bild' });
  await reply.locator('.prose img').waitFor();
  const listed = (await reply.locator('a.attachment .name').allInnerTexts()).join(', ');
  if (listed !== 'Protokoll.log') throw new Error(`Anhänge der Antwort: ${listed}`);
  await shot('48-eingebettete-bilder', true);
});

await step('listen', async () => {
  await page.goto(`${BASE}/incidents`);
  await page.locator('table.table').waitFor();
  await shot('07-liste-stoerungen');
  await page.goto(`${BASE}/tasks/done`).catch(() => undefined);
});

await step('filter', async () => {
  // Störungen nach Priorität filtern; die Auswahl bleibt nach dem Neuladen
  await page.goto(`${BASE}/incidents`);
  const bar = page.locator('.list-filters');
  await bar.waitFor();
  const priority = bar.locator('select[aria-label="Priorität"]');
  await priority.selectOption('high');
  await page.waitForTimeout(600);
  const rows = await page.locator('table.table tbody tr').allInnerTexts();
  if (!rows.length || rows.some((r) => !r.includes('Hoch'))) throw new Error(`Filter Priorität: ${rows.length} Zeilen, nicht alle «Hoch»`);
  // Filter stehen in der Adresse (ersetzt, kein Schritt für «Zurück»)
  const urlIs = async (path, search, what) =>
    page.waitForURL((url) => url.pathname === path && url.search === search, { timeout: 5000 }).catch(() => {
      throw new Error(`${what}: ${new URL(page.url()).pathname}${new URL(page.url()).search} statt ${path}${search}`);
    });
  await urlIs('/incidents', '?priority=high', 'Filter in der Adresse');
  await page.reload();
  await bar.waitFor();
  if ((await priority.inputValue()) !== 'high') throw new Error('Filter nach dem Neuladen nicht mehr gesetzt');
  await shot('56-filter');
  // Link mit Filter geht vor und wird gemerkt; ohne Filter in der Adresse erscheinen die gemerkten darin
  const assignee = (await api('GET', '/auth/me')).data.user.id;
  await page.goto(`${BASE}/incidents/resolved?assignee=${assignee}&priority=nicht-gueltig`);
  await urlIs('/incidents/resolved', `?assignee=${assignee}`, 'Link mit Filter');
  if ((await bar.locator('select[aria-label="Zuständig"]').inputValue()) !== assignee) throw new Error('Filter aus dem Link nicht gesetzt');
  await page.goto(`${BASE}/incidents`);
  await urlIs('/incidents', '?priority=high', 'Gemerkter Filter (offen)');
  await page.locator('.segmented a', { hasText: 'Gelöst' }).click();
  await urlIs('/incidents/resolved', `?assignee=${assignee}`, 'Gemerkter Filter (gelöst)');
  await bar.getByRole('button', { name: 'Filter zurücksetzen' }).click();
  await urlIs('/incidents/resolved', '', 'Zurückgesetzt');
  await page.goto(`${BASE}/incidents`);
  await urlIs('/incidents', '?priority=high', 'Gemerkter Filter (offen) nach Wechsel');
  await bar.getByRole('button', { name: 'Filter zurücksetzen' }).click();
  await page.waitForTimeout(400);
  if ((await page.locator('table.table tbody tr').count()) <= rows.length - 1) throw new Error('Zurücksetzen zeigt nicht wieder alle');
  // Sortieren per Spaltenkopf: aufsteigend, absteigend, dann wieder die Reihenfolge der Ansicht
  const title = page.locator('th.sort', { hasText: 'Titel' });
  await title.click();
  await page.locator('th[aria-sort="ascending"]', { hasText: 'Titel' }).waitFor();
  await shot('57-sortiert');
  await title.click();
  await page.locator('th[aria-sort="descending"]', { hasText: 'Titel' }).waitFor();
  await title.click();
  await page.waitForTimeout(300);
  if (await page.locator('th[aria-sort]').count()) throw new Error('Sortierung nach dem dritten Klick nicht aufgehoben');
  // «Nur meine» bei offenen Störungen: mir zugewiesene und offene ohne Zuständige, mit Hinweis; bei gelösten ohne
  const mineToggle = page.locator('label.mine');
  const mineTitle = await mineToggle.getAttribute('title');
  if (mineTitle !== 'Dir zugewiesen und offene ohne Zuständige') throw new Error(`Hinweis bei «Nur meine»: ${mineTitle}`);
  const me = (await api('GET', '/auth/me')).data.user;
  const open = (await api('GET', '/items?view=incidents')).data.items;
  const expected = open.filter((i) => !i.assignee || i.assignee.id === me.id).length;
  if (!open.some((i) => !i.assignee)) throw new Error('Keine offene Störung ohne Zuständige zum Prüfen');
  await mineToggle.locator('input').check();
  await page.waitForTimeout(600);
  const mineRows = await page.locator('table.table tbody tr').count();
  await mineToggle.locator('input').uncheck();
  if (mineRows !== expected) throw new Error(`«Nur meine» zeigt ${mineRows} statt ${expected} Störungen`);
  await page.goto(`${BASE}/incidents/resolved`);
  await page.locator('.list-filters').waitFor();
  if (await page.locator('label.mine').getAttribute('title')) throw new Error('Hinweis bei «Nur meine» auch unter «Gelöst»');
  // Board und abgeschlossene Aufgaben haben die Filterleiste ebenso
  for (const path of ['/tasks', '/tasks/done', '/inbox', '/incidents/resolved']) {
    await page.goto(`${BASE}${path}`);
    await page.locator('.list-filters select[aria-label="Meldeweg"]').waitFor();
    // Im Eingang gibt es weder Zuständig noch Priorität (seit 13.11.2026)
    const hasAssignee = (await page.locator('.list-filters select[aria-label="Zuständig"]').count()) > 0;
    if (hasAssignee === (path === '/inbox')) throw new Error(`Filter «Zuständig» unter ${path} ${hasAssignee ? 'vorhanden' : 'fehlt'}`);
    // Im Eingang gibt es «Nur meine» nicht (seit 03.11.2026)
    const hasMine = (await page.locator('label.mine').count()) > 0;
    if (hasMine === (path === '/inbox')) throw new Error(`«Nur meine» unter ${path} ${hasMine ? 'vorhanden' : 'fehlt'}`);
  }
});

await step('alte-adressen', async () => {
  // Frühere deutsche Adressen (Lesezeichen, Links in versendeten Mails) führen auf die englischen
  const cases = [
    ['/eingang', '/inbox', ''],
    ['/aufgaben?vorgang=1', '/tasks', '?item=PW-1'],
    ['/tasks?item=1', '/tasks', '?item=PW-1'],
    ['/v/1', '/items/PW-1', ''],
    ['/items/1', '/items/PW-1', ''],
    ['/portal/v/1', '/items/PW-1', ''],
    ['/admin/ausgehende-mails?status=nicht-versendet', '/admin/outgoing-mails', '?status=withheld'],
    ['/admin/eingehende-mails?ergebnis=fehler&herkunft=simuliert', '/admin/incoming-mails', '?result=failed&origin=simulated'],
    ['/admin/status', '/admin/statuses', ''],
  ];
  for (const [old, path, search] of cases) {
    await page.goto(`${BASE}${old}`);
    await page.waitForURL((url) => url.pathname === path && url.search === search, { timeout: 5000 }).catch(() => {
      throw new Error(`${old} führt auf ${new URL(page.url()).pathname}${new URL(page.url()).search} statt ${path}${search}`);
    });
  }
  await page.keyboard.press('Escape');
});

await step('verwaltung', async () => {
  await page.goto(`${BASE}/admin/channels`);
  await page.locator('.channel-row').first().waitFor();
  await shot('08-meldewege');
  await page.locator('.channel-row .icon-picker button').first().click();
  await shot('09-symbolauswahl');
  await page.goto(`${BASE}/admin/general`);
  await page.locator('#portal-access').waitFor();
  // Adresse des Portals, sobald gespeichert ist, dass mehr als niemand es nutzen darf
  const portal = (await api('GET', '/settings/portal')).data;
  const address = page.locator('.portal-url');
  if (portal.access === 'none') {
    if (await address.count()) throw new Error('Portal aus, Adresse trotzdem sichtbar');
  } else if ((await address.innerText()) !== portal.url || !portal.url.endsWith('/portal')) {
    throw new Error(`Adresse des Portals: ${await address.innerText()}`);
  }
  await page.selectOption('#portal-access', 'selected');
  await shot('10-portal-einstellung', true);
  await page.goto(`${BASE}/admin/incoming-mails`);
  await page.locator('tbody tr.clickable').first().waitFor();
  await shot('11-eingehende-mails');
  await page.locator('tbody tr.clickable').first().click();
  await page.locator('.dialog .headers').waitFor();
  await shot('12-eingehende-mail-detail');
  await page.keyboard.press('Escape');
});

await step('logo', async () => {
  // Ohne eigenes Logo: Patchwork-Logo (Signet und Schriftzug), unabhängig vom eingestellten Namen
  const loaded = (selector) => page.locator(selector).evaluate((img) => img.complete && img.naturalWidth > 0);
  await page.goto(`${BASE}/inbox`);
  await page.locator('.header .brand [role="img"][aria-label="Patchwork"]').waitFor();
  if (!(await loaded('.header .brand img[src="/logo.svg"]'))) throw new Error('Logo nicht geladen');
  await page.locator('header.header').screenshot({ path: `${OUT}/67-logo-kopfzeile.png` });
  console.log('Bild 67-logo-kopfzeile');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.locator('header.header').screenshot({ path: `${OUT}/68-logo-dunkel.png` });
  console.log('Bild 68-logo-dunkel');
  await page.emulateMedia({ colorScheme: 'light' });
  // Schmaler Bildschirm: nur das Signet
  await page.setViewportSize({ width: 500, height: 900 });
  if (await page.locator('.header .brand img[src="/logo.svg"]').isVisible()) throw new Error('Schmal: Schriftzug noch sichtbar');
  if (!(await page.locator('.header .brand img[src="/favicon.svg"]').isVisible())) throw new Error('Schmal: Signet fehlt');
  await page.locator('header.header').screenshot({ path: `${OUT}/69-logo-schmal.png` });
  console.log('Bild 69-logo-schmal');
  await page.setViewportSize({ width: 1400, height: 950 });
  // Eigenes Logo ersetzt Signet und Schriftzug
  const status = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 60;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, 240, 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('Firma AG', 40, 40);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const form = new FormData();
    form.append('file', new File([blob], 'logo.png', { type: 'image/png' }));
    return (await fetch('/api/settings/logo', { method: 'POST', headers: { 'x-patchwork': '1' }, body: form })).status;
  });
  if (status !== 204) throw new Error(`Logo hochladen: HTTP ${status}`);
  await page.reload();
  await page.locator('.header .brand img.custom[alt]').waitFor();
  if (await page.locator('.header .brand img[src="/logo.svg"]').count()) throw new Error('Eigenes Logo: Patchwork-Logo noch da');
  if (!(await loaded('.header .brand img.custom'))) throw new Error('Eigenes Logo nicht geladen');
  await page.locator('header.header').screenshot({ path: `${OUT}/70-eigenes-logo.png` });
  console.log('Bild 70-eigenes-logo');
  await api('DELETE', '/settings/logo');
  await page.reload();
  await page.locator('.header .brand img[src="/logo.svg"]').waitFor();
});

await step('status', async () => {
  await page.goto(`${BASE}/admin/statuses`);
  await page.locator('.vue-flow__node').first().waitFor();
  await shot('16-status', true);
  // Pfeil ziehen: in der Karte «Aufgabe» von «Backlog» nach «Geplant»
  const statuses = (await api('GET', '/statuses')).data;
  const id = (key) => statuses.find((s) => s.type === 'task' && s.key === key).id;
  const source = page.locator(`.vue-flow__node[data-id="${id('backlog')}"] .vue-flow__handle.source:not(.start-handle)`);
  // Ablegen irgendwo auf dem Ziel, hier im rechten Teil des Kästchens
  const target = page.locator(`.vue-flow__node[data-id="${id('planned')}"]`);
  await source.scrollIntoViewIfNeeded();
  const a = await source.boundingBox();
  const b = await target.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.75, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  const flow = (await api('GET', '/statuses/flow')).data;
  if (!flow.transitions.some((t) => t.fromId === id('backlog') && t.toId === id('planned'))) {
    throw new Error('Pfeil wurde nicht gespeichert');
  }
  // Eingeschränkter Ablauf mit Pfeilen: Darstellung der Karte «Aufgabe»
  await api('PUT', '/statuses/flow', {
    type: 'task',
    restrict: true,
    transitions: [
      { fromId: id('backlog'), toId: id('planned') },
      { fromId: id('planned'), toId: id('in_progress') },
      { fromId: id('in_progress'), toId: id('done') },
      { fromId: id('done'), toId: id('in_progress') },
    ],
  });
  await page.reload();
  await page.locator('.vue-flow__edge').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(800);
  const drawn = await page.locator('.type-card').nth(1).locator('.vue-flow__edge').count();
  if (drawn !== 4) throw new Error(`${drawn} statt 4 Pfeile gezeichnet`);
  const curved = await page.locator('.type-card').nth(1).locator('.vue-flow__edge-path[d*=" Q "]').count();
  if (curved !== 2) throw new Error(`${curved} statt 2 gebogene Pfeile (Hin- und Rückweg)`);
  await page.locator('.type-card').nth(1).screenshot({ path: `${OUT}/18-status-mit-pfeilen.png` });
  console.log('Bild 18-status-mit-pfeilen');
  // Störung: typische Hin- und Rückwege
  const INCIDENT_KEYS = { new: 'new', in_progress: 'in_progress', waiting: 'waiting', done: 'resolved' };
  const inc = (role) => statuses.find((s) => s.type === 'incident' && s.key === INCIDENT_KEYS[role]).id;
  const pair = (x, y) => [{ fromId: inc(x), toId: inc(y) }, { fromId: inc(y), toId: inc(x) }];
  await api('PUT', '/statuses/flow', {
    type: 'incident',
    restrict: false,
    transitions: [{ fromId: inc('new'), toId: inc('in_progress') }, ...pair('in_progress', 'waiting'), ...pair('in_progress', 'done'), { fromId: inc('waiting'), toId: inc('done') }],
  });
  await page.reload();
  await page.locator('.vue-flow__edge').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(800);
  await page.locator('.type-card').nth(0).screenshot({ path: `${OUT}/17-status-stoerung.png` });
  console.log('Bild 17-status-stoerung');
  // aufräumen
  await api('PUT', '/statuses/flow', { type: 'task', restrict: false, transitions: [] });
  await api('PUT', '/statuses/flow', { type: 'incident', restrict: false, transitions: [] });
  // Lösch-Dialog eines Ziel-Status: «Gelöst» ist «Automatisch schliessen in»
  await page.reload();
  await page.locator('.vue-flow__node').first().waitFor();
  const resolved = statuses.find((s) => s.type === 'incident' && s.key === 'resolved');
  await page.getByRole('button', { name: `${resolved.label} löschen` }).click();
  await page.locator('#remove-target-close').waitFor();
  await page.locator('.dialog').screenshot({ path: `${OUT}/20-loeschen-ziel.png` });
  console.log('Bild 20-loeschen-ziel');
  const blockedDelete = await page.locator('.dialog').getByRole('button', { name: 'Löschen' }).isDisabled();
  if (!blockedDelete) throw new Error('«Löschen» ohne Ersatz für das Ziel nicht gesperrt');
  await page.keyboard.press('Escape');
  // Klick auf ein Schild springt zum Feld
  await page.locator('.type-card').nth(1).locator('.target-badge', { hasText: 'nach Antwort' }).click();
  await page.waitForTimeout(400);
  const focused = await page.evaluate(() => document.activeElement?.id ?? '');
  if (!focused.includes('reply')) throw new Error(`Schild springt nicht zum Feld (Fokus: ${focused})`);
  // Startpfeil ziehen: auf «Erledigt» (abgeschlossen) wirkungslos, auf «Geplant» setzt er «Neuer Vorgang erhält»
  const dragStart = async (toKey) => {
    const handle = page.locator('.type-card').nth(1).locator('.vue-flow__handle.start-handle');
    await handle.scrollIntoViewIfNeeded();
    const from = await handle.boundingBox();
    const to = await page.locator(`.vue-flow__node[data-id="${id(toKey)}"]`).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(800);
    return (await api('GET', '/statuses/targets')).data.task.start;
  };
  // Start der Aufgaben ist (wieder, seit 23.10.2026) «Backlog»
  if ((await dragStart('done')) !== id('backlog')) throw new Error('Startpfeil auf abgeschlossenem Status angenommen');
  if ((await dragStart('planned')) !== id('planned')) throw new Error('Startpfeil auf «Geplant» nicht übernommen');
  await page.locator('.type-card').nth(1).screenshot({ path: `${OUT}/24-startpfeil-geplant.png` });
  console.log('Bild 24-startpfeil-geplant');
  if ((await dragStart('backlog')) !== id('backlog')) throw new Error('Startpfeil zurück auf «Backlog» nicht übernommen');
  await page.locator('.type-card').nth(1).screenshot({ path: `${OUT}/21-ziele-aufgabe.png` });
  console.log('Bild 21-ziele-aufgabe');
});

await step('typwechsel', async () => {
  const tasks = (await api('GET', '/items?view=board')).data.items;
  const task = tasks.find((t) => t.prefix === 'PW' && t.status) ?? tasks[0];
  await page.goto(`${BASE}/items/${task.prefix}-${task.number}`);
  await page.locator('.type-switch').waitFor();
  await page.locator('.type-switch').getByRole('button', { name: 'Störung' }).click();
  await page.locator('#type-change-status').waitFor();
  await page.locator('.dialog').screenshot({ path: `${OUT}/22-typwechsel.png` });
  console.log('Bild 22-typwechsel');
  await page.keyboard.press('Escape');
  await page.locator('.dialog').waitFor({ state: 'detached' });

  // Zur Aufgabe: Status-Dialog ohne Vorauswahl und ohne Ablehnen-Status, erst nach der Wahl wird der Typ gesetzt
  const statuses = (await api('GET', '/statuses')).data;
  const incident = (await api('GET', '/items?view=incidents')).data.items[0];
  await page.goto(`${BASE}/items/${incident.prefix}-${incident.number}`);
  await page.locator('.type-switch').getByRole('button', { name: 'Aufgabe' }).click();
  const select = page.locator('#type-change-status');
  await select.waitFor();
  if ((await select.inputValue()) !== '') throw new Error('Status beim Typ «Aufgabe» vorgewählt');
  const options = await select.locator('option').allInnerTexts();
  const rejectLabel = statuses.find((s) => s.type === 'task' && s.key === 'rejected').label;
  if (options.some((o) => o.startsWith(rejectLabel))) throw new Error('Ablehnen-Status zur Wahl');
  if (!(await page.locator('.dialog').getByRole('button', { name: 'Typ ändern' }).isDisabled())) throw new Error('«Typ ändern» ohne Status möglich');
  await page.locator('.dialog').screenshot({ path: `${OUT}/49-zur-aufgabe.png` });
  console.log('Bild 49-zur-aufgabe');
  await select.selectOption({ label: 'Geplant' });
  await page.locator('.dialog').getByRole('button', { name: 'Typ ändern' }).click();
  await page.locator('.dialog').waitFor({ state: 'detached' });
  await page.locator('.title-row', { hasText: 'Geplant' }).waitFor();

  // Aus dem Eingang ebenso
  await page.goto(`${BASE}/inbox`);
  await page.locator('tbody tr').first().getByRole('button', { name: 'Aufgabe' }).click();
  await page.locator('#type-change-status').waitFor();
  if ((await page.locator('#type-change-status').inputValue()) !== '') throw new Error('Status im Eingang vorgewählt');
  await page.locator('.dialog').screenshot({ path: `${OUT}/50-eingang-zur-aufgabe.png` });
  console.log('Bild 50-eingang-zur-aufgabe');
  await page.keyboard.press('Escape');
});

await step('regel-status', async () => {
  await page.goto(`${BASE}/admin/rules`);
  await page.getByRole('button', { name: '+ Regel' }).click();
  await page.selectOption('#rule-type', 'task');
  const select = page.locator('#rule-status');
  await select.waitFor();
  if ((await select.inputValue()) !== '') throw new Error('Status der Regel vorgewählt');
  await page.locator('.actions-grid').screenshot({ path: `${OUT}/51-regel-status.png` });
  console.log('Bild 51-regel-status');
  await page.keyboard.press('Escape');
});

await step('zeitregel', async () => {
  await page.goto(`${BASE}/admin/rules`);
  await page.getByRole('button', { name: '+ Regel' }).click();
  await page.getByRole('button', { name: 'nach Zeit' }).click();
  await page.waitForTimeout(300);
  if (await page.locator('.dialog').count()) await page.locator('.dialog').screenshot({ path: `${OUT}/23-zeitregel.png` });
  else await page.screenshot({ path: `${OUT}/23-zeitregel.png`, fullPage: true });
  console.log('Bild 23-zeitregel');
  await page.keyboard.press('Escape');
});

await step('vorlagen', async () => {
  await page.goto(`${BASE}/admin/mail-templates`);
  await page.locator('nav.list .entry', { hasText: 'Zugewiesen' }).click();
  const editor = page.locator('section.editor .ProseMirror');
  await editor.waitFor();
  // Platzhalter an der Cursorposition: ans Ende des Textes
  await editor.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' ');
  await page.locator('section.editor .placeholders').getByRole('button', { name: 'Zuständig Vorname', exact: true }).click();
  await page.waitForTimeout(400);
  const tokens = await page.locator('section.editor .placeholder-token').count();
  if (tokens < 3) throw new Error(`nur ${tokens} hervorgehobene Platzhalter`);
  const text = await editor.innerText();
  if (!text.includes('{{Zuständig Vorname}}')) throw new Error('Platzhalter nicht eingefügt');
  await page.locator('section.editor').screenshot({ path: `${OUT}/25-vorlage-zugewiesen.png` });
  console.log('Bild 25-vorlage-zugewiesen');
  await page.getByRole('button', { name: 'Änderungen verwerfen' }).click();
  // Vorschau «Zugewiesen» (Gestaltung vom 06.11.2026): Eckdaten, Anfang der Beschreibung, Knopf «Vorgang öffnen»
  const frame = page.frameLocator('iframe.preview-frame');
  // Die Vorschau zieht kurz nach dem Verwerfen nach, ohne den eingefügten Platzhalter
  await frame.getByText(/zugewiesen\.\s+Ivan/).waitFor({ state: 'detached' });
  await frame.getByText('Typ · Priorität').waitFor();
  await frame.getByText('Seit heute Morgen druckt').waitFor();
  if (!(await frame.locator('td[bgcolor="#2f5bea"]', { hasText: 'Vorgang öffnen' }).count())) throw new Error('kein Knopf «Vorgang öffnen»');
  await page.locator('.preview').screenshot({ path: `${OUT}/25b-vorschau-zugewiesen.png` });
  console.log('Bild 25b-vorschau-zugewiesen');
  // Öffentliche Antwort: Kopfzeile mit dem Namen, Text als Zitat, Knopf «Meldung online ansehen»
  await page.locator('nav.list .entry', { hasText: 'Öffentliche Antwort' }).click();
  await frame.getByText('hat geantwortet:').waitFor();
  if (!(await frame.locator('td[bgcolor="#2f5bea"]', { hasText: 'Meldung online ansehen' }).count())) throw new Error('kein Knopf «Meldung online ansehen»');
  await page.locator('.preview').screenshot({ path: `${OUT}/25c-vorschau-antwort.png` });
  console.log('Bild 25c-vorschau-antwort');
  // Link-Zeile: Link mit dem Ziel {{Link}} bleibt im Editor erhalten
  await page.locator('nav.list .entry', { hasText: 'Link-Zeile (Melder)' }).click();
  await page.locator('section.editor .ProseMirror a').waitFor();
  const href = await page.locator('section.editor .ProseMirror a').first().getAttribute('href');
  if (href !== '{{Link}}') throw new Error(`Link-Ziel im Editor: ${href}`);
});

await step('mail-import', async () => {
  // Mails importieren (Entscheid vom 10.11.2026): Ablegen per Ziehen wie aus Outlook, Vorschau, Import, Ergebnis
  await page.goto(`${BASE}/inbox`);
  await page.getByRole('button', { name: 'Mail importieren' }).waitFor();
  const subject = `Bildschirm flackert (UI-Import ${Date.now().toString(36)})`;
  const eml = [
    'From: Ina Import <ui-import@test.local>',
    'To: ivan@test.local',
    `Subject: ${subject}`,
    'Date: Mon, 09 Nov 2026 18:42:00 +0100',
    `Message-ID: <ui-import-${Date.now()}@test.local>`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    'Seit gestern flackert der Bildschirm.',
  ].join('\r\n');
  const drag = (type) =>
    page.evaluate(
      ([kind, text]) => {
        const data = new DataTransfer();
        data.items.add(new File([text], 'Bildschirm.eml', { type: 'message/rfc822' }));
        document.querySelector('.inbox-page').dispatchEvent(new DragEvent(kind, { dataTransfer: data, bubbles: true, cancelable: true }));
      },
      [type, eml],
    );
  await drag('dragenter');
  await drag('dragover');
  await page.locator('.drop-hint').waitFor();
  await shot('114-mail-import-ziehen');
  await drag('drop');
  const dialog = page.locator('.dialog', { hasText: 'Mails importieren' });
  await dialog.getByText(subject).waitFor();
  if (!(await dialog.getByText('Neuer Vorgang im Eingang').count())) throw new Error('Ziel «Neuer Vorgang im Eingang» fehlt');
  await dialog.screenshot({ path: `${OUT}/115-mail-import-vorschau.png` });
  console.log('Bild 115-mail-import-vorschau');
  await dialog.getByRole('button', { name: '1 Mail importieren' }).click();
  await dialog.getByText(/im Eingang angelegt/).waitFor();
  await dialog.screenshot({ path: `${OUT}/116-mail-import-ergebnis.png` });
  console.log('Bild 116-mail-import-ergebnis');
  await dialog.locator('.foot').getByRole('button', { name: 'Schliessen' }).click();
  await page.locator('table.table', { hasText: subject }).waitFor();
});

await step('textbaustein', async () => {
  await page.goto(`${BASE}/admin/snippets`);
  await page.getByRole('button', { name: '+ Textbaustein' }).click();
  const editor = page.locator('.dialog .ProseMirror');
  await editor.waitFor();
  await editor.click();
  await page.keyboard.type('Guten Tag ');
  await page.locator('.dialog .placeholders').getByRole('button', { name: /Melder Vorname/ }).click();
  await page.waitForTimeout(300);
  await page.locator('.dialog').screenshot({ path: `${OUT}/26-textbaustein.png` });
  console.log('Bild 26-textbaustein');
  await page.keyboard.press('Escape');
});

await step('benutzer-namen', async () => {
  await page.goto(`${BASE}/admin/users`);
  // Spalte «Zuletzt aktiv» neben der letzten Anmeldung; Ada ist gerade aktiv
  await page.locator('th', { hasText: 'Zuletzt aktiv' }).waitFor();
  const adaRow = page.locator('tbody tr', { hasText: 'ada@test.local' });
  const cells = await adaRow.locator('td').allInnerTexts();
  const headers = await page.locator('thead th').allInnerTexts();
  const active = cells[headers.findIndex((h) => h.trim() === 'Zuletzt aktiv')]?.trim();
  if (!active || active === '–') throw new Error(`«Zuletzt aktiv» bei Ada leer: ${active}`);
  await shot('64-benutzer-zuletzt-aktiv');
  // Rolle und Suche in der Adresse, nach dem Neuladen wieder gesetzt; «Benutzer» im Menü setzt zurück
  await page.locator('.page-head .segmented button', { hasText: 'Alle' }).click();
  await page.locator('input[type="search"][placeholder="Suchen"]').fill('ada');
  await page.waitForURL((url) => url.search === '?role=all&q=ada', { timeout: 5000 }).catch(() => {
    throw new Error(`Benutzer: Adresse ${new URL(page.url()).search} statt ?role=all&q=ada`);
  });
  await page.reload();
  await page.locator('tbody tr', { hasText: 'ada@test.local' }).waitFor();
  if (!(await page.locator('.page-head .segmented button.active', { hasText: 'Alle' }).count())) throw new Error('Benutzer: «Alle» nach dem Neuladen nicht gewählt');
  if ((await page.locator('input[type="search"][placeholder="Suchen"]').inputValue()) !== 'ada') throw new Error('Benutzer: Suche nach dem Neuladen leer');
  await page.locator('nav.admin-nav a[href="/admin/users"]').click();
  await page.waitForURL((url) => url.pathname === '/admin/users' && url.search === '', { timeout: 5000 });
  await page.waitForTimeout(400);
  if ((await page.locator('input[type="search"][placeholder="Suchen"]').inputValue()) !== '') throw new Error('Benutzer: Suche nach Klick im Menü nicht leer');
  if (!(await page.locator('.page-head .segmented button.active', { hasText: 'Admin & IT' }).count())) throw new Error('Benutzer: nach Klick im Menü nicht «Admin & IT»');
  await page.getByRole('button', { name: '+ Benutzer' }).click();
  await page.locator('#u-name').fill('Muster, Anna');
  await page.waitForTimeout(200);
  const first = await page.locator('#u-first').inputValue();
  const last = await page.locator('#u-last').inputValue();
  if (first !== 'Anna' || last !== 'Muster') throw new Error(`Vorbelegung: ${first} / ${last}`);
  await page.locator('.dialog').screenshot({ path: `${OUT}/27-benutzer-namen.png` });
  console.log('Bild 27-benutzer-namen');
  await page.keyboard.press('Escape');
});

await step('als-benutzer', async () => {
  const ivan = (await api('GET', '/admin/users')).data.find((u) => u.email.startsWith('ivan-'));
  // Ein zweiter Tab mit einem Vorgang: Er muss den Wechsel bemerken und neu laden
  const other = await context.newPage();
  await other.goto(`${BASE}/items/PW-1`);
  await other.locator('.timeline').waitFor();
  await page.goto(`${BASE}/admin/users`);
  await page.locator('tbody tr', { hasText: ivan.email }).click();
  // Ungespeicherte Änderung: Rückfrage; Escape schliesst nur die Rückfrage, der Dialog bleibt mit der Änderung
  await page.locator('#u-name').fill(`${ivan.name} geändert`);
  await page.getByRole('button', { name: 'Als dieser Benutzer arbeiten' }).click();
  await page.getByText('Ungespeicherte Änderungen').waitFor();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  if ((await page.locator('#u-name').inputValue()) !== `${ivan.name} geändert`) throw new Error('Escape hat den Bearbeiten-Dialog geschlossen');
  await page.locator('#u-name').fill(ivan.name);
  await page.getByRole('button', { name: 'Als dieser Benutzer arbeiten' }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/inbox'));
  await page.locator('.impersonation').waitFor();
  await other.locator('.impersonation').waitFor({ timeout: 10000 });
  console.log('Zweiter Tab zeigt den Balken');
  await other.close();
  // Balken und Kopfzeile kleben beim Scrollen oben
  await page.goto(`${BASE}/items/PW-1`);
  await page.locator('.timeline').waitFor();
  await page.mouse.wheel(0, 2500);
  await page.waitForTimeout(500);
  const top = await page.locator('.impersonation').boundingBox();
  if (!top || top.y > 1) throw new Error(`Balken klebt nicht oben (y = ${top?.y})`);
  await shot('28-als-benutzer');
  await page.getByRole('button', { name: /Zurück zu/ }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/admin/users'));
  if (await page.locator('.impersonation').count()) throw new Error('Balken nach der Rückkehr noch sichtbar');

  // Melderin: ohne Portal nur ein Hinweis, mit Portal öffnet «Als dieser Benutzer arbeiten» das Portal mit dem Balken
  const anna = (await api('GET', '/admin/users')).data.find((u) => u.email.startsWith('anna-'));
  const { url: _url, ...portalBefore } = (await api('GET', '/settings/portal')).data;
  const openAnna = async () => {
    await page.goto(`${BASE}/admin/users?role=standard&q=${encodeURIComponent(anna.email)}`);
    await page.locator('tbody tr', { hasText: anna.email }).click();
    await page.locator('#u-name').waitFor();
  };
  await api('PUT', '/settings/portal', { access: 'none', emails: [], groupDn: '' });
  await openAnna();
  await page.locator('.portal-refused').waitFor();
  if (await page.getByRole('button', { name: 'Als dieser Benutzer arbeiten' }).count()) throw new Error('Knopf trotz Portal aus');
  await shot('98-melderin-ohne-portal', true);
  await api('PUT', '/settings/portal', { access: 'all', emails: [], groupDn: '' });
  await openAnna();
  await page.getByRole('button', { name: 'Als dieser Benutzer arbeiten' }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/portal'));
  await page.locator('.impersonation', { hasText: 'Meldungen und Antworten im Portal' }).waitFor();
  await page.locator('.portal-header').waitFor();
  await shot('99-als-melderin-im-portal');
  await page.getByRole('button', { name: /Zurück zu/ }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/admin/users'));
  if (await page.locator('.impersonation').count()) throw new Error('Balken nach der Rückkehr aus dem Portal noch sichtbar');
  await api('PUT', '/settings/portal', portalBefore);
});

await step('board', async () => {
  await page.goto(`${BASE}/tasks`);
  await page.locator('.column').first().waitFor();
  // Karten im Backlog (Start-Status) leicht ausgegraut wie die erledigten: Titel in derselben Farbe
  const backlog = page.locator('.board-card.backlog .card-title').first();
  await backlog.waitFor();
  const color = (locator) => locator.evaluate((el) => getComputedStyle(el).color);
  const done = await color(page.locator('.board-card.done .card-title').first());
  const open = await color(page.locator('.board-card:not(.backlog):not(.done) .card-title').first());
  if ((await color(backlog)) !== done || done === open) throw new Error(`Backlog nicht ausgegraut (${await color(backlog)}, erledigt ${done}, offen ${open})`);
  if ((await page.locator('.column').first().locator('.board-card:not(.backlog)').count()) > 0) throw new Error('Nicht alle Karten im Backlog ausgegraut');
  await shot('19-board');
});

await step('aufgaben-neu', async () => {
  // Vorbelegung «Intern» für Aufgaben
  const channels = (await api('GET', '/channels')).data;
  const internalChannel = channels.find((c) => c.label === 'Intern');
  if (!internalChannel || internalChannel.icon !== 'alert') throw new Error('Meldeweg «Intern» mit Glocke fehlt');
  await api('PUT', '/channels/defaults', { incident: null, task: internalChannel.id });
  await page.goto(`${BASE}/admin/channels`);
  await page.getByRole('heading', { name: 'Vorbelegung beim Erfassen' }).waitFor();
  await shot('35-meldewege-vorbelegung', true);

  await page.goto(`${BASE}/tasks`);
  await page.locator('.column').first().waitFor();
  // Spalten leicht in der Farbe des Status, nicht einfach grau
  const backgrounds = await page.locator('.column').evaluateAll((cols) => cols.map((c) => getComputedStyle(c).backgroundColor));
  if (new Set(backgrounds).size < 2) throw new Error(`Spalten ohne Statusfarbe: ${backgrounds.join(', ')}`);
  // «+» nur in offenen Spalten; öffnet «Neue Aufgabe» mit dem Status der Spalte und «Intern» vorbelegt
  const openColumn = page.locator('.column').filter({ has: page.locator('button.add') }).nth(1);
  const statusLabel = (await openColumn.locator('.column-head .badge').innerText()).trim();
  if (await page.locator('.column').filter({ hasText: 'letzte 5 Tage' }).locator('button.add').count()) throw new Error('«+» in abgeschlossener Spalte');
  await openColumn.locator('button.add').click();
  await page.locator('#new-status').waitFor();
  const chosenStatus = await page.locator('#new-status').evaluate((s) => s.options[s.selectedIndex].text);
  if (chosenStatus !== statusLabel) throw new Error(`Status im Dialog «${chosenStatus}» statt «${statusLabel}»`);
  const chosenChannel = await page.locator('#new-channel').evaluate((s) => s.options[s.selectedIndex].text);
  if (chosenChannel !== 'Intern') throw new Error(`Meldeweg im Dialog «${chosenChannel}» statt «Intern»`);
  await page.fill('#new-title', 'Neue Aufgabe aus der Spalte');
  const yesterday = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Zurich' }).format(new Date(Date.now() - 86_400_000));
  await page.fill('#new-due', yesterday);
  // Melder ohne Vorbelegung und Pflicht (Entscheid vom 11.11.2026): ohne Wahl ein Hinweis, «Ich» trägt Ada ein
  const newDialog = page.locator('.dialog', { hasText: 'Neue Aufgabe' });
  if (!(await newDialog.locator('.picker .current').innerText()).includes('Bitte wählen')) throw new Error('Melder vorbelegt');
  await newDialog.getByRole('button', { name: 'Erfassen' }).click();
  await newDialog.locator('.error-box', { hasText: 'Bitte den Melder wählen.' }).waitFor();
  await newDialog.getByRole('button', { name: 'Ich', exact: true }).click();
  if (!(await newDialog.locator('.picker .current').innerText()).includes('Ada Admin')) throw new Error('«Ich» trägt nicht Ada ein');
  await newDialog.locator('.error-box').waitFor({ state: 'detached' });
  await page.locator('.dialog').screenshot({ path: `${OUT}/36-neue-aufgabe-spalte.png` });
  console.log('Bild 36-neue-aufgabe-spalte');
  // Nach dem Erstellen bleibt man auf dem Board; die Meldung bietet «Öffnen»
  await page.getByRole('button', { name: 'Erfassen' }).click();
  const created = page.locator('.toast', { hasText: 'erstellt' });
  await created.waitFor();
  if (!page.url().endsWith('/tasks')) throw new Error(`Nach dem Erstellen auf ${page.url()} statt auf dem Board`);
  await page.locator('.board-card', { hasText: 'Neue Aufgabe aus der Spalte' }).waitFor();
  await page.screenshot({ path: `${OUT}/40-erstellt-meldung.png` });
  console.log('Bild 40-erstellt-meldung');
  // «Öffnen» zeigt die Aufgabe im Fenster (Standard); weiter geht es auf ihrer Seite
  await created.getByRole('link', { name: 'Öffnen' }).click();
  await page.waitForURL(/\/tasks\?item=PW-\d+$/);
  const number = Number(new URL(page.url()).searchParams.get('item').replace(/^PW-/, ''));
  await page.locator('.dialog.huge .composer').waitFor();
  await page.goto(`${BASE}/items/PW-${number}`);

  // Aufgabe: Antwortfeld standardmässig «Intern», Fälligkeit überfällig in der Seitenleiste
  await page.locator('.composer').waitFor();
  const active = (await page.locator('.composer .segmented button.active').innerText()).trim();
  if (!active.includes('Intern')) throw new Error(`Antwortfeld bei Aufgaben auf «${active}» statt «Intern»`);
  await page.locator('.due-hint.overdue').waitFor();
  // Abgrenzung zwischen Checklisten und Antworten
  await page.locator('.section-divider', { hasText: 'Verlauf' }).waitFor();
  // Checkliste: Abhaken erscheint im Verlauf
  await api('POST', `/items/${number}/checklists`, { title: 'Schritte' });
  const list = (await api('GET', `/items/${number}`)).data.checklists[0].id;
  await api('POST', `/checklists/${list}/items`, { text: 'Erster Schritt' });
  await api('POST', `/checklists/${list}/items`, { text: 'Zweiter Schritt' });
  await page.reload();
  await page.locator('.checklists input[type="checkbox"]').first().check();
  await page.locator('.timeline .events', { hasText: 'Punkt «Erster Schritt» abgehakt' }).waitFor();
  // Stummschalten ist ausgeblendet
  if (await page.getByText('Benachrichtigungen für mich stummschalten').count()) throw new Error('Stummschalten noch sichtbar');
  // Erwähnen: «@» öffnet die Auswahl der IT, die Notiz zeigt die Erwähnung hervorgehoben
  const editor = page.locator('.composer .ProseMirror');
  await editor.click();
  await page.keyboard.type('Bitte @Iv');
  const popup = page.locator('.mention-popup');
  await popup.waitFor();
  await page.screenshot({ path: `${OUT}/41-erwaehnen-auswahl.png` });
  console.log('Bild 41-erwaehnen-auswahl');
  await page.keyboard.press('Enter');
  await page.keyboard.type('übernehmen');
  if (!(await editor.locator('.mention').count())) throw new Error('Erwähnung im Editor fehlt');
  await sendKeepingStatus();
  const mentioned = page.locator('.timeline .message.note .mention').first();
  await mentioned.waitFor();
  if (!(await mentioned.innerText()).startsWith('@Ivan')) throw new Error(`Erwähnung im Verlauf: ${await mentioned.innerText()}`);
  await shot('37-aufgabe-intern-faellig', true);

  // Board-Karte: Fortschrittsbalken mit Zahl und überfällige Fälligkeit
  await page.goto(`${BASE}/tasks`);
  const card = page.locator('.board-card', { hasText: 'Neue Aufgabe aus der Spalte' });
  await card.waitFor();
  if ((await card.locator('.checklist-progress .count').innerText()).trim() !== '1/2') throw new Error('Fortschritt nicht «1/2»');
  // Der Balken füllt die Breite der Karte
  const [barWidth, cardWidth] = await card.evaluate((el) => [el.querySelector('.checklist-progress').getBoundingClientRect().width, el.clientWidth]);
  if (barWidth < cardWidth - 40) throw new Error(`Fortschrittsbalken ${Math.round(barWidth)} px bei Karte ${cardWidth} px`);
  // Alter oben ganz rechts, Fälligkeit unter dem Titel, Symbole unten bei Melder und Zuständig, Zeilen ohne Umbruch
  if (!(await card.locator('.card-due .due.due-overdue').count())) throw new Error('Fälligkeit nicht unter dem Titel oder nicht als überfällig');
  const [titleBottom, dueTop] = await card.evaluate((el) => [el.querySelector('.card-title').getBoundingClientRect().bottom, el.querySelector('.card-due').getBoundingClientRect().top]);
  if (dueTop < titleBottom) throw new Error('Fälligkeit nicht unter dem Titel');
  if (!/^(gerade eben|\d+ (Min\.|Std\.|Tage?))$/.test((await card.locator('.card-top .age').innerText()).trim())) throw new Error('Alter nicht oben auf der Karte');
  const ageGap = await card.locator('.card-top').evaluate((el) => el.getBoundingClientRect().right - el.querySelector('.age').getBoundingClientRect().right);
  if (Math.abs(ageGap) > 1) throw new Error(`Alter nicht ganz rechts (${Math.round(ageGap)} px Abstand)`);
  if (/gerade eben|\d+ (Min\.|Std\.|Tag)/.test(await card.locator('.card-foot').innerText())) throw new Error('Alter noch unten auf der Karte');
  if (!(await card.locator('.card-top .age').getAttribute('title')).startsWith('Erstellt am ')) throw new Error('Alter ohne Datum beim Darüberfahren');
  for (const row of ['.card-top', '.card-foot']) {
    const height = await card.locator(row).evaluate((el) => el.getBoundingClientRect().height);
    if (height > 28) throw new Error(`Karte: Zeile ${row} bricht um (${Math.round(height)} px)`);
  }
  // Engster Fall: schmales Fenster (Spalten 260 px) mit «Niedrig»; Nummer, Priorität und Alter (ganz rechts) bleiben auf
  // einer Zeile
  const cardNumber = Number((await card.locator('.card-top .number').innerText()).replace(/\D/g, ''));
  await api('PATCH', `/items/${cardNumber}`, { priority: 'low' });
  await page.setViewportSize({ width: 700, height: 950 });
  await page.reload();
  await card.locator('.card-top .prio-low').waitFor();
  const columnWidth = await page.locator('.column').first().evaluate((el) => el.getBoundingClientRect().width);
  if (columnWidth > 261) throw new Error(`Spalte im schmalen Fenster ${Math.round(columnWidth)} px statt 260 px`);
  const top = await card.locator('.card-top').evaluate((el) => {
    const rect = (sel) => el.querySelector(sel).getBoundingClientRect();
    const middle = (r) => r.top + r.height / 2;
    const [row, number, age, prio] = [el.getBoundingClientRect(), rect('.number'), rect('.age'), rect('.prio')];
    return {
      numberHeight: number.height,
      ageOffset: Math.abs(middle(age) - middle(number)),
      prioOffset: Math.abs(middle(prio) - middle(number)),
      prioBeforeAge: prio.right <= age.left,
      overflow: age.right - row.right,
    };
  });
  if (top.numberHeight > 20 || top.ageOffset > 3 || top.prioOffset > 3 || !top.prioBeforeAge || Math.abs(top.overflow) > 1) {
    throw new Error(`Schmale Karte: Nummer, Priorität und Alter nicht auf einer Zeile (${JSON.stringify(top)})`);
  }
  await card.screenshot({ path: `${OUT}/84-karte-schmal.png` });
  console.log('Bild 84-karte-schmal');
  await page.setViewportSize({ width: 1400, height: 950 });
  await api('PATCH', `/items/${cardNumber}`, { priority: 'normal' });
  await page.reload();
  await card.waitFor();
  // Kommentare: die Notiz mit der Erwähnung
  const comments = card.locator('.card-foot .meta-icon[title$="Kommentar"], .card-foot .meta-icon[title$="Kommentare"]');
  if ((await comments.innerText()).trim() !== '1') throw new Error(`Kommentare auf der Karte: ${await comments.innerText()}`);
  await card.screenshot({ path: `${OUT}/38-karte.png` });
  console.log('Bild 38-karte');
  // Beschreibung: Symbol mit Vorschau als Text (Aufgabe aus dem Smoke-Test)
  const described = page.locator('.board-card', { hasText: 'Erwähnen' }).first();
  const preview = await described.locator('.card-foot .meta-icon[aria-label="Hat eine Beschreibung"]').getAttribute('title');
  if (preview !== 'Ablauf Zuerst sichern') throw new Error(`Vorschau der Beschreibung: ${preview}`);
  await described.screenshot({ path: `${OUT}/42-karte-beschreibung.png` });
  console.log('Bild 42-karte-beschreibung');
  await shot('39-board-farben');
  await api('PUT', '/channels/defaults', { incident: null, task: null });
});

await step('liste-board', async () => {
  // Offene Störungen: Liste (Standard) oder Board, pro Benutzer auf dem Server gespeichert
  await page.goto(`${BASE}/incidents`);
  await page.locator('table.table').waitFor();
  const toggle = page.getByRole('group', { name: 'Ansicht', exact: true });
  await toggle.getByRole('button', { name: 'Board' }).click();
  await page.locator('.column').first().waitFor();
  await page.locator('.column', { hasText: 'letzte 5 Tage' }).first().waitFor();
  if (await page.locator('.list-filters select[aria-label="Status"]').count()) throw new Error('Status-Filter im Board der Störungen');
  await page.reload();
  await page.locator('.column').first().waitFor();
  if ((await api('GET', '/me/preferences')).data.layout.incidents !== 'board') throw new Error('Board der Störungen nicht gespeichert');
  // Innerhalb einer Spalte nach Priorität: keine «Niedrig» vor einer «Hoch»
  const prios = await page.locator('.column').first().locator('.board-card .card-top').allInnerTexts();
  const rank = (t) => (t.includes('Hoch') ? 0 : t.includes('Niedrig') ? 2 : 1);
  if (prios.some((t, i) => i > 0 && rank(t) < rank(prios[i - 1]))) throw new Error(`Störungen im Board nicht nach Priorität: ${prios.join(' | ')}`);
  await shot('60-stoerungen-board');
  await toggle.getByRole('button', { name: 'Liste' }).click();
  await page.locator('table.table').waitFor();
  // Gelöste: immer eine Liste, ohne Umschalter
  await page.goto(`${BASE}/incidents/resolved`);
  await page.locator('table.table').waitFor();
  if (await page.getByRole('group', { name: 'Ansicht', exact: true }).count()) throw new Error('Umschalter bei den gelösten Störungen');

  // Aufgaben: Board (Standard) oder Liste nach Status; Navigation «Offen | Erledigt | Abgelehnt»
  await page.goto(`${BASE}/tasks`);
  await page.locator('.column').first().waitFor();
  const nav = await page.locator('.page-head .segmented').first().innerText();
  if (!nav.startsWith('Offen')) throw new Error(`Navigation der Aufgaben: ${nav}`);
  await toggle.getByRole('button', { name: 'Liste' }).click();
  await page.locator('table.table').waitFor();
  await page.locator('.list-filters select[aria-label="Status"]').waitFor();
  await shot('61-aufgaben-liste');
  await toggle.getByRole('button', { name: 'Board' }).click();
  await page.locator('.column').first().waitFor();
});

await step('fenster', async () => {
  // Einstellungen im Benutzermenü: Standard überall «Fenster»; Störungen auf «Seite» umstellen
  await page.goto(`${BASE}/tasks`);
  // Die Hinweisbalken laden nach und schieben die Kopfzeile nach unten; ein Klick in diesem Moment geht daneben.
  // Deshalb öffnen, bis der Eintrag sichtbar ist.
  const settingsLink = page.getByRole('link', { name: 'Einstellungen' });
  for (let attempt = 0; attempt < 3 && !(await settingsLink.isVisible()); attempt++) {
    await page.locator('.user-btn').click();
    await settingsLink.waitFor({ timeout: 3000 }).catch(() => undefined);
  }
  await settingsLink.click();
  await page.waitForURL(/\/settings$/);
  await page.getByRole('heading', { name: 'Vorgang öffnen als' }).waitFor();
  for (const area of ['Vorgänge im Eingang', 'Störungen', 'Aufgaben']) {
    const active = await page.getByRole('group', { name: area, exact: true }).locator('button.active').innerText();
    if (active.trim() !== 'Fenster') throw new Error(`Standard für «${area}»: ${active.trim()} statt Fenster`);
  }
  await page.getByRole('group', { name: 'Störungen', exact: true }).getByRole('button', { name: 'Seite' }).click();
  await page.locator('.toast', { hasText: 'Gespeichert' }).waitFor();
  await shot('62-einstellungen');

  // Klick auf eine Karte öffnet das Fenster über dem Board, die Adresse trägt den Vorgang
  await page.goto(`${BASE}/tasks`);
  const card = page.locator('.board-card').first();
  await card.waitFor();
  const ref = (await card.locator('.card-top .mono').innerText()).trim();
  await card.click();
  await page.waitForURL(/\/tasks\?item=PW-\d+$/);
  const dialog = page.locator('.dialog.huge');
  await dialog.locator('.timeline').waitFor();
  if (!(await dialog.locator('.head h2').innerText()).includes(ref)) throw new Error('Fenster zeigt einen anderen Vorgang');
  if (!(await page.locator('.column').count())) throw new Error('Board unter dem Fenster fehlt');
  await shot('63-vorgang-fenster');
  // Die Seite dahinter scrollt nicht mit, weder über dem Fenster noch daneben
  for (const [x, y] of [[700, 500], [5, 500]]) {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 3000);
    await page.waitForTimeout(300);
  }
  const behind = await page.evaluate(() => window.scrollY);
  if (behind !== 0) throw new Error(`Seite hinter dem Fenster gescrollt: ${behind} px`);
  // Das Fenster passt in den Bildschirm, die Kopfzeile bleibt stehen, nur der Inhalt scrollt (Entscheid vom 06.11.2026)
  const frame = await dialog.boundingBox();
  const viewport = page.viewportSize();
  if (frame.y < 0 || frame.y + frame.height > viewport.height) throw new Error(`Fenster ragt über den Bildschirm: ${JSON.stringify(frame)}`);
  const head = await dialog.locator(':scope > .head').boundingBox();
  if (head.y < frame.y || head.y > frame.y + 2) throw new Error('Kopfzeile des Fensters weggescrollt');
  const scroll = await dialog.locator(':scope > .body').evaluate((b) => ({ top: b.scrollTop, tall: b.scrollHeight > b.clientHeight }));
  if (scroll.tall && scroll.top === 0) throw new Error('Inhalt des Fensters scrollt nicht');
  await shot('63b-vorgang-fenster-gescrollt');
  // «Zurück» im Browser schliesst das Fenster, das Board bleibt
  await page.goBack();
  await page.waitForURL((url) => url.pathname === '/tasks' && !url.search);
  await dialog.waitFor({ state: 'detached' });
  // Escape im Antwortfeld schliesst nicht (Entwurf), ausserhalb schon; ein Klick daneben auch nicht
  await card.click();
  await dialog.locator('.composer .ProseMirror').click();
  await page.keyboard.type('Entwurf');
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 300);
  await page.waitForTimeout(300);
  if (!(await dialog.count())) throw new Error('Fenster durch Escape im Antwortfeld oder Klick daneben geschlossen');
  await dialog.locator('.head h2').click();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  // Neuladen öffnet es wieder; «Als Seite öffnen» wechselt zur Seite
  await card.click();
  await page.waitForURL(/item=/);
  await page.reload();
  await dialog.locator('.timeline').waitFor();
  await dialog.getByRole('link', { name: 'Als Seite öffnen' }).click();
  await page.waitForURL(/\/items\/PW-\d+$/);
  await page.locator('.timeline').waitFor();
  if (await page.locator('.dialog.huge').count()) throw new Error('Fenster nach «Als Seite öffnen» noch offen');
  // Die Einstellung gilt je Typ: Störungen öffnen jetzt als Seite
  await page.goto(`${BASE}/incidents`);
  await page.locator('table.table tbody tr').first().click();
  await page.waitForURL(/\/items\/PW-\d+$/);
  // Nach dem Schliessen scrollt die Seite wieder
  await page.goto(`${BASE}/tasks`);
  await card.click();
  await dialog.locator('.timeline').waitFor();
  await page.goBack();
  await dialog.waitFor({ state: 'detached' });
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(300);
  if ((await page.evaluate(() => window.scrollY)) === 0) throw new Error('Seite scrollt nach dem Schliessen des Fensters nicht mehr');
  await api('PUT', '/me/preferences', { open: { incident: 'modal' } });
});

await step('testbetrieb-je-typ', async () => {
  // Drei Blöcke: Generell keine Mails, Störungen nur an ausgewählte IT, Aufgaben alle
  const circles = (staff, others, staffEmails = []) => ({ staff, others, staffEmails, otherEmails: [] });
  await api('PUT', '/settings/mail', {
    general: circles('none', 'none'),
    incident: circles('selected', 'none', ['ada@test.local']),
    task: circles('all', 'all'),
  });
  await page.goto(`${BASE}/admin/outgoing-mails`);
  const blocks = page.locator('section.block h3');
  await blocks.first().waitFor();
  const labels = (await blocks.allInnerTexts()).map((t) => t.trim());
  if (labels.join('|') !== 'Generell|Störungen|Aufgaben') throw new Error(`Blöcke: ${labels.join(', ')}`);
  if ((await page.locator('#tm-incident-staff').inputValue()) !== 'selected') throw new Error('Störungen nicht «nur an ausgewählte»');
  // Hinweis oben immer allgemein, die Übersicht je Block steht neben «Speichern»
  const banner = (await page.locator('.test-mode[role="status"]').innerText()).trim();
  if (!banner.startsWith('Testbetrieb: Es werden nicht alle Mails versendet.')) throw new Error(`Hinweis oben: ${banner}`);
  const summary = (await page.locator('.card', { has: page.locator('section.block') }).locator('.row .faint').innerText()).trim();
  if (summary !== 'Generell: keine Mails. Störungen: nur an ausgewählte IT-Mitarbeitende. Aufgaben: alle Mails.') {
    throw new Error(`Übersicht neben «Speichern»: ${summary}`);
  }
  await page.locator('.card', { has: page.locator('section.block') }).screenshot({ path: `${OUT}/87-testbetrieb-je-typ.png` });
  console.log('Bild 87-testbetrieb-je-typ');
  // Ändern über die Oberfläche: Generell an alle IT-Mitarbeitenden
  await page.locator('#tm-general-staff').selectOption('all');
  await page.locator('.card', { has: page.locator('section.block') }).getByRole('button', { name: 'Speichern', exact: true }).click();
  await page.locator('.toast', { hasText: 'Testbetrieb gespeichert' }).waitFor();
  if ((await api('GET', '/settings/mail')).data.general.staff !== 'all') throw new Error('Generell nicht gespeichert');
  // Antwortfeld: Vermerk nach dem Block des Vorgangs (Störung ja, Aufgabe nein)
  const incident = (await api('GET', '/items?view=incidents')).data.items[0];
  await page.goto(`${BASE}/items/${incident.prefix}-${incident.number}`);
  await page.getByRole('button', { name: 'Öffentlich', exact: true }).click();
  await page.locator('.composer .test-mode').waitFor();
  const task = (await api('GET', '/items?view=tasks')).data.items[0];
  await page.goto(`${BASE}/items/${task.prefix}-${task.number}`);
  await page.getByRole('button', { name: 'Öffentlich', exact: true }).click();
  await page.locator('.composer .faint.small').first().waitFor();
  if (await page.locator('.composer .test-mode').count()) throw new Error('Vermerk zum Testbetrieb bei einer Aufgabe, obwohl Aufgaben an alle gehen');
  await api('PUT', '/settings/mail', { general: circles('all', 'all'), incident: circles('all', 'all'), task: circles('all', 'all') });
});

await step('testbetrieb-je-ausloeser', async () => {
  // Störungen an niemanden ausser öffentlichen Antworten, Aufgaben an alle ohne Eingangsbestätigung
  const circles = (staff, others, triggers = {}) => ({ staff, others, staffEmails: [], otherEmails: [], triggers });
  await api('PUT', '/settings/mail', {
    general: circles('all', 'all'),
    incident: circles('none', 'none', { reply: 'all' }),
    task: circles('all', 'all', { confirmation: 'none' }),
  });
  await page.goto(`${BASE}/admin/outgoing-mails`);
  const block = (b) => page.locator(`section.block[data-block="${b}"]`);
  await block('incident').waitFor();
  // Aufgeklappt nur, wo ein Auslöser abweicht
  if (await block('general').locator('details.triggers').evaluate((d) => d.open)) throw new Error('Generell ohne Abweichung aufgeklappt');
  if (!(await block('incident').locator('details.triggers').evaluate((d) => d.open))) throw new Error('Störungen nicht aufgeklappt');
  const incidentSummary = (await block('incident').locator('details.triggers summary').innerText()).trim();
  if (incidentSummary !== 'Je Auslöser: 1 abweichend') throw new Error(`Störungen: ${incidentSummary}`);
  if ((await page.locator('#tm-incident-reply').inputValue()) !== 'all') throw new Error('Öffentliche Antwort nicht «an alle»');
  // Nur Auslöser, die im Block vorkommen
  if (await page.locator('#tm-incident-dueReminder').count()) throw new Error('«Fällig» bei Störungen');
  if (!(await page.locator('#tm-task-dueReminder').count())) throw new Error('«Fällig» fehlt bei Aufgaben');
  if (!(await page.locator('#tm-general-welcome').count()) || (await page.locator('#tm-general-done').count())) {
    throw new Error('Auslöser bei Generell falsch');
  }
  // «Abgelehnt» nur bei Typen mit Ablehnen-Status
  const targets = (await api('GET', '/statuses/targets')).data;
  for (const type of ['incident', 'task']) {
    const shown = (await page.locator(`#tm-${type}-rejected`).count()) > 0;
    if (shown !== !!targets[type].reject) throw new Error(`«Abgelehnt» bei ${type} ${shown ? 'ohne' : 'trotz'} Ablehnen-Status`);
  }
  if (targets.incident.reject || !targets.task.reject) console.log('Hinweis: Ablehnen-Status nicht wie üblich nur bei Aufgaben');
  const summary = (await page.locator('.card', { has: page.locator('section.block') }).locator('.row .faint').innerText()).trim();
  const expected =
    'Generell: alle Mails. Störungen: keine Mails, abweichend Öffentliche Antwort an alle. ' +
    'Aufgaben: alle Mails, abweichend Eingangsbestätigung an niemanden.';
  if (summary !== expected) throw new Error(`Übersicht neben «Speichern»: ${summary}`);
  // Über die Oberfläche: «Zugewiesen» nur an ausgewählte, die Auswahl der IT erscheint im Block
  await page.locator('#tm-incident-assigned').selectOption('selected');
  await block('incident').locator('.choices', { hasText: 'Ausgewählte für Auslöser' }).first().waitFor();
  await block('incident').screenshot({ path: `${OUT}/92-testbetrieb-je-ausloeser.png` });
  console.log('Bild 92-testbetrieb-je-ausloeser');
  await page.locator('.card', { has: page.locator('section.block') }).getByRole('button', { name: 'Speichern', exact: true }).click();
  await page.locator('.toast', { hasText: 'Testbetrieb gespeichert' }).waitFor();
  const saved = (await api('GET', '/settings/mail')).data.incident.triggers;
  if (JSON.stringify(saved) !== JSON.stringify({ reply: 'all', assigned: 'selected' })) throw new Error(`Gespeichert: ${JSON.stringify(saved)}`);
  // Antwortfeld einer Störung: kein Vermerk, die öffentliche Antwort geht an alle
  const incident = (await api('GET', '/items?view=incidents')).data.items[0];
  await page.goto(`${BASE}/items/${incident.prefix}-${incident.number}`);
  await page.getByRole('button', { name: 'Öffentlich', exact: true }).click();
  await page.locator('.composer .faint.small').first().waitFor();
  if (await page.locator('.composer .test-mode').count()) throw new Error('Vermerk im Antwortfeld, obwohl die Antwort an alle geht');
  await api('PUT', '/settings/mail', { general: circles('all', 'all'), incident: circles('all', 'all'), task: circles('all', 'all') });
});

await step('tooltips-mails', async () => {
  // «?» je Auslöser im Testbetrieb und in der Spalte «Art»: an wen und wann, bei Mails einer Regel mit dem Stand
  await page.goto(`${BASE}/admin/outgoing-mails`);
  const block = page.locator('section.block[data-block="incident"]');
  await block.waitFor();
  const details = block.locator('details.triggers');
  if (!(await details.evaluate((d) => d.open))) await details.locator('summary').click();
  const triggers = await block.locator('.trigger').count();
  const helps = await block.locator('.trigger .help-icon').count();
  if (!triggers || helps !== triggers) throw new Error(`Auslöser ${triggers}, davon mit «?» ${helps}`);
  const reminder = block.locator('.trigger', { hasText: 'Erinnerung' });
  const tip = reminder.locator('.help-text');
  if (await tip.isVisible()) throw new Error('Erklärung ohne Darüberfahren sichtbar');
  await reminder.locator('.help-icon').hover();
  await tip.waitFor({ state: 'visible' });
  const text = await tip.innerText();
  if (!text.includes('Melder per Mail erinnern') || !/Derzeit keine aktive Regel|Aktive Regel/.test(text)) {
    throw new Error(`Erklärung «Erinnerung»: ${text}`);
  }
  await shot('100-tooltip-erinnerung');
  // Liste: Name der Benachrichtigung statt «Automatisch», «?» öffnet die Mail nicht und bleibt im Fenster
  const row = page.locator('table.table tbody tr', { has: page.locator('.kind .help-icon') }).first();
  await row.waitFor();
  const label = (await row.locator('.kind .badge').innerText()).trim();
  if (label === 'Automatisch') throw new Error('Spalte «Art» zeigt «Automatisch»');
  await row.locator('.kind .help-icon').hover();
  const rowTip = row.locator('.kind .help-text');
  await rowTip.waitFor({ state: 'visible' });
  const box = await rowTip.boundingBox();
  const viewport = page.viewportSize();
  if (!box || box.x < 0 || box.x + box.width > viewport.width || box.y + box.height > viewport.height) {
    throw new Error(`Erklärung in der Liste ausserhalb des Fensters: ${JSON.stringify(box)}`);
  }
  await shot('101-tooltip-liste');
  await row.locator('.kind .help-icon').click();
  if (await page.locator('[role="dialog"]').count()) throw new Error('Klick auf «?» öffnet die Mail');
});

await step('ausgehende-mails-massenaktionen', async () => {
  // Entscheid vom 13.11.2026: Wiederholungen einstellbar, Zustellversuche in der Mail, Massenaktionen mit Auswahl
  const defaults = { retries: 10, firstDelayMinutes: 1, doubling: true, maxDelayMinutes: 60 };
  await api('PUT', '/admin/outgoing-mails/retry-settings', defaults);
  await page.goto(`${BASE}/admin/outgoing-mails`);
  const card = page.locator('.retry-settings');
  const plan = card.locator('.plan');
  await plan.waitFor();
  const expectedPlan =
    'Wiederholungen nach 1, 2, 4, 8, 16 und 32 Minuten, danach 4-mal alle 60 Minuten. Die letzte kommt etwa 5 Stunden nach dem ersten Versuch.';
  if ((await plan.innerText()).trim() !== expectedPlan) throw new Error(`Ablauf: ${await plan.innerText()}`);
  await card.screenshot({ path: `${OUT}/117-wiederholungen.png` });
  console.log('Bild 117-wiederholungen');
  // Ändern: der Satz folgt sofort, ohne Verdoppeln ist die Obergrenze gesperrt
  await page.locator('#retry-count').fill('3');
  await page.locator('#retry-first').fill('5');
  await card.getByLabel('Abstand jedes Mal verdoppeln').uncheck();
  if (!(await card.getByLabel('Höchster Abstand in Minuten').isDisabled())) throw new Error('Obergrenze ohne Verdoppeln nicht gesperrt');
  const fixedPlan = '3 Wiederholungen alle 5 Minuten. Die letzte kommt 15 Minuten nach dem ersten Versuch.';
  if ((await plan.innerText()).trim() !== fixedPlan) throw new Error(`Ablauf nach Änderung: ${await plan.innerText()}`);
  await card.getByRole('button', { name: 'Speichern' }).click();
  await page.locator('.toast', { hasText: 'Gespeichert' }).waitFor();
  const saved = (await api('GET', '/admin/outgoing-mails/retry-settings')).data;
  if (JSON.stringify(saved) !== JSON.stringify({ retries: 3, firstDelayMinutes: 5, doubling: false, maxDelayMinutes: 60 })) {
    throw new Error(`Gespeichert: ${JSON.stringify(saved)}`);
  }
  await api('PUT', '/admin/outgoing-mails/retry-settings', defaults);

  // Auswahl: Klick auf das Kästchen öffnet die Mail nicht, die Leiste erscheint
  await page.getByRole('button', { name: 'Versendet', exact: true }).click();
  const rows = page.locator('tbody tr.clickable');
  await rows.nth(1).waitFor();
  await rows.nth(0).locator('td.pick input').check();
  await rows.nth(1).locator('td.pick input').check();
  if (await page.locator('[role="dialog"]').count()) throw new Error('Kästchen öffnet die Mail');
  const bar = page.locator('.bulk-bar');
  if ((await bar.locator('.bulk-count').innerText()).trim() !== '2 Mails ausgewählt') throw new Error('Leiste: nicht 2 ausgewählt');
  await shot('118-ausgehende-mails-auswahl');
  // Zwei Mails als ZIP
  const [download] = await Promise.all([page.waitForEvent('download'), bar.getByRole('button', { name: 'Als .eml herunterladen' }).click()]);
  if (!/^Ausgehende Mails \d{4}-\d{2}-\d{2}\.zip$/.test(download.suggestedFilename())) throw new Error(`ZIP: ${download.suggestedFilename()}`);
  // «Erneut senden» überspringt versendete Mails
  await bar.getByRole('button', { name: 'Erneut senden' }).click();
  await page.locator('.toast', { hasText: '0 Mails wieder in der Versand-Queue, 2 übersprungen (nicht fehlgeschlagen)' }).waitFor();
  if (await bar.count()) throw new Error('Leiste bleibt nach der Aktion');
  // Alle der Liste auswählen und wieder aufheben
  await page.getByLabel('Alle Mails der Liste auswählen').check();
  const all = await rows.count();
  if ((await bar.locator('.bulk-count').innerText()).trim() !== `${all} Mails ausgewählt`) throw new Error('Alle auswählen: Anzahl falsch');
  await bar.getByRole('button', { name: 'Auswahl aufheben' }).click();
  if (await bar.count()) throw new Error('Auswahl nicht aufgehoben');

  // Zustellversuche in der Mail: fehlgeschlagene Mail aus dem Smoke-Test mit mehreren Versuchen
  await page.getByRole('button', { name: 'Fehler und unterwegs', exact: true }).click();
  const failed = (await api('GET', '/admin/outgoing-mails?status=failed')).data.find((m) => m.attemptLog.length > 1);
  if (!failed) throw new Error('Keine fehlgeschlagene Mail mit mehreren Versuchen');
  await rows.filter({ hasText: failed.subject }).first().locator('td').nth(4).click();
  const dialog = page.locator('.dialog');
  const attempts = dialog.locator('dt', { hasText: 'Zustellversuche' });
  await attempts.waitFor();
  const lines = dialog.locator('ol.attempts > li');
  if ((await lines.count()) < failed.attemptLog.length) throw new Error('Nicht alle Versuche in der Mail');
  const text = await dialog.locator('ol.attempts').innerText();
  if (!text.includes('Fehler') || !/automatisch|erneut gesendet von/.test(text)) throw new Error(`Versuche: ${text}`);
  // Gleich formatiert wie die übrigen Angaben (Farbe der Bezeichnung, Einzug)
  const statusLabel = dialog.locator('dt', { hasText: 'Status' }).first();
  const color = (l) => l.evaluate((el) => getComputedStyle(el).color);
  if ((await color(attempts)) !== (await color(statusLabel))) throw new Error('«Zustellversuche» anders gefärbt als «Status»');
  const left = async (l) => (await l.boundingBox()).x;
  const statusValue = statusLabel.locator('xpath=following-sibling::dd[1]');
  const attemptsValue = attempts.locator('xpath=following-sibling::dd[1]');
  if (Math.abs((await left(attemptsValue)) - (await left(statusValue))) > 1) throw new Error('Zustellversuche eingerückt');
  await dialog.screenshot({ path: `${OUT}/119-zustellversuche.png` });
  console.log('Bild 119-zustellversuche');
  await page.keyboard.press('Escape');
});

await step('ausgehende-mails-reihenfolge', async () => {
  // Entscheid vom 13.11.2026: Mails eines Postfachs gehen in der Reihenfolge hinaus; die neuere wartet auf die ältere
  const address = `ui-reihenfolge-${Date.now()}@test.local`;
  const created = await api('POST', '/admin/mailboxes', {
    name: 'UI Reihenfolge',
    address,
    active: true,
    isDefault: false,
    imapHost: 'localhost',
    imapPort: 13143,
    imapSecure: false,
    imapFolder: 'INBOX',
    smtpHost: 'localhost',
    smtpPort: 1,
    smtpSecurity: 'none',
    authType: 'password',
    username: address,
    password: 'x',
  });
  if (created.status !== 201) throw new Error(`Postfach: HTTP ${created.status}`);
  const box = created.data;
  const incident = (await api('GET', '/items?view=incidents')).data.items[0];
  const ref = `${incident.prefix}-${incident.number}`;
  const original = (await api('GET', `/items/${ref}`)).data.mailbox?.id ?? null;
  await api('PATCH', `/items/${ref}`, { mailboxId: box.id });
  const reply = (text) =>
    page.evaluate(
      async ([r, t]) => {
        const form = new FormData();
        form.append('kind', 'reply');
        form.append('body', t);
        return (await fetch(`/api/items/${r}/entries`, { method: 'POST', headers: { 'x-patchwork': '1' }, body: form })).status;
      },
      [ref, text],
    );
  const ofBox = async () => (await api('GET', '/admin/outgoing-mails')).data.filter((m) => m.fromAddress === address);
  const waitFor = async (check, what) => {
    for (let i = 0; i < 30; i++) {
      const found = check(await ofBox());
      if (found) return found;
      await page.waitForTimeout(1000);
    }
    throw new Error(what);
  };
  try {
    await reply('Erste Antwort, der Server ist nicht erreichbar');
    const first = await waitFor((mails) => mails.find((m) => m.status === 'failed'), 'Erste Mail nicht fehlgeschlagen');
    await reply('Zweite Antwort, sie wartet auf die erste');
    const second = await waitFor((mails) => mails.find((m) => m.status === 'waiting'), 'Zweite Mail wartet nicht');
    await page.goto(`${BASE}/admin/outgoing-mails`);
    await page.getByRole('button', { name: 'Fehler und unterwegs', exact: true }).click();
    const row = page.locator('tbody tr.clickable', { has: page.locator('.badge', { hasText: 'wartet' }) }).first();
    await row.waitFor();
    await shot('121-ausgehende-mails-wartet');
    await row.locator('td').nth(4).click();
    const dialog = page.locator('.dialog');
    const line = dialog.locator('ol.attempts li.next').first();
    await line.waitFor();
    const text = (await line.innerText()).trim();
    // Auf die älteste offene Mail des Postfachs (je nach Vorgang auch eine Benachrichtigung an die Zuständige)
    if (!text.startsWith('Wartet auf die Mail «') || !first.subject) throw new Error(`Hinweis: ${text}`);
    if (await dialog.getByRole('button', { name: 'Erneut senden' }).count()) throw new Error('«Erneut senden» bei einer wartenden Mail');
    await dialog.screenshot({ path: `${OUT}/122-mail-wartet.png` });
    console.log('Bild 122-mail-wartet');
    await page.keyboard.press('Escape');
    // Im Verlauf des Vorgangs: Vermerk «wartet» bei der Antwort
    await page.goto(`${BASE}/items/${ref}`);
    await page.locator('.timeline', { hasText: 'wartet' }).first().waitFor();
    if (!second.id) throw new Error('Zweite Mail ohne ID');
  } finally {
    // Aufräumen: aufgeben, bis keine Mail des Postfachs mehr offen ist
    for (let i = 0; i < 30; i++) {
      const mails = await ofBox();
      const failed = mails.filter((m) => m.status === 'failed' && !m.dismissedAt);
      if (failed.length) await api('POST', '/admin/outgoing-mails/bulk/dismiss', { ids: failed.map((m) => m.id) });
      if (mails.every((m) => m.status !== 'queued' && m.status !== 'waiting') && !failed.length) break;
      await page.waitForTimeout(1000);
    }
    await api('PATCH', `/items/${ref}`, { mailboxId: original });
    await api('DELETE', `/admin/mailboxes/${box.id}`);
  }
});

await step('eingang-ohne-prioritaet', async () => {
  // Entscheid vom 13.11.2026: Im Eingang (ohne Typ) gibt es weder Priorität noch Zuständig
  await page.goto(`${BASE}/inbox`);
  const head = page.locator('table.table thead');
  await head.waitFor();
  const columns = (await head.locator('th').allInnerTexts()).map((t) => t.trim());
  if (columns.some((c) => c.startsWith('Priorität') || c.startsWith('Zuständig'))) throw new Error(`Spalten im Eingang: ${columns.join(', ')}`);
  const filters = page.locator('.list-filters');
  if ((await filters.getByLabel('Priorität').count()) || (await filters.getByLabel('Zuständig').count())) {
    throw new Error('Filter Priorität oder Zuständig im Eingang');
  }
  await shot('123-eingang-ohne-prioritaet');
  const item = (await api('GET', '/items?view=inbox')).data.items[0];
  if (!item) throw new Error('Kein Vorgang im Eingang');
  await page.goto(`${BASE}/items/${item.prefix}-${item.number}`);
  const priority = page.locator('#item-priority');
  await priority.waitFor();
  if (!(await priority.isDisabled()) || !(await page.locator('#item-assignee').isDisabled())) throw new Error('Priorität oder Zuständig wählbar');
  if (!(await page.getByRole('button', { name: 'Mir zuweisen' }).isDisabled())) throw new Error('«Mir zuweisen» wählbar');
  if ((await priority.locator('option:checked').innerText()).trim() !== '–') throw new Error('Priorität im Eingang nicht leer');
  const hints = page.locator('.field .hint', { hasText: 'Erst einen Typ wählen' });
  if ((await hints.count()) !== 2) throw new Error(`Hinweis «Erst einen Typ wählen»: ${await hints.count()}-mal`);
  await page.locator('aside.side').screenshot({ path: `${OUT}/124-vorgang-ohne-typ.png` });
  console.log('Bild 124-vorgang-ohne-typ');
});

await step('typ-waehlen', async () => {
  // Entscheid vom 16.11.2026: Leitfrage in jedem Knopf, Beispiele beim Darüberfahren, pflegbar unter Verwaltung → Allgemein
  await page.goto(`${BASE}/inbox`);
  const incident = page.locator('tbody tr').first().locator('button.type-btn').first();
  await incident.waitFor();
  const label = (await incident.innerText()).replace(/\s+/g, ' ').trim();
  if (label !== 'Störung Ging bisher, geht nicht mehr') throw new Error(`Knopf im Eingang: ${label}`);
  // Die Leitfrage ist ganz sichtbar (nicht abgeschnitten, weder unten noch mit «…»)
  const clipped = (button) =>
    button.evaluate((el) => {
      const hint = el.querySelector('.type-hint');
      return el.scrollHeight > el.clientHeight + 1 || !hint || hint.scrollWidth > hint.clientWidth + 1;
    });
  if (await clipped(incident)) throw new Error('Leitfrage im Knopf des Eingangs abgeschnitten');
  const title = await incident.getAttribute('title');
  if (!title?.includes('Zum Beispiel:') || !title.includes('– Drucker druckt nicht mehr')) throw new Error(`Beispiele beim Darüberfahren: ${title}`);
  await page.locator('tbody tr').first().screenshot({ path: `${OUT}/125-eingang-typ-knoepfe.png` });
  console.log('Bild 125-eingang-typ-knoepfe');
  // Im Vorgang ebenso
  const item = (await api('GET', '/items?view=inbox')).data.items[0];
  await page.goto(`${BASE}/items/${item.prefix}-${item.number}`);
  const taskButton = page.locator('.type-switch button', { hasText: 'Aufgabe' });
  await taskButton.waitFor();
  if (!(await taskButton.innerText()).includes('Etwas Neues oder Anderes')) throw new Error('Leitfrage im Knopf des Vorgangs fehlt');
  if (await clipped(taskButton)) throw new Error('Leitfrage im Knopf des Vorgangs abgeschnitten');
  await page.locator('.side .type-switch').screenshot({ path: `${OUT}/128-vorgang-typ-knoepfe.png` });
  console.log('Bild 128-vorgang-typ-knoepfe');
  // Verwaltung: ändern, dann im Eingang sichtbar
  await page.goto(`${BASE}/admin/general`);
  const card = page.locator('.type-guide');
  await card.locator('#guide-task-hint').waitFor();
  await card.locator('#guide-task-hint').fill('Etwas Neues bestellen');
  await card.locator('#guide-task-examples').fill('Zugang\n\nZugang\nMonitor');
  await card.getByRole('button', { name: 'Speichern' }).click();
  await page.locator('.toast', { hasText: 'Gespeichert' }).waitFor();
  if ((await card.locator('#guide-task-examples').inputValue()) !== 'Zugang\nMonitor') throw new Error('Beispiele nicht bereinigt');
  await card.screenshot({ path: `${OUT}/126-typ-waehlen.png` });
  console.log('Bild 126-typ-waehlen');
  await page.goto(`${BASE}/inbox`);
  await page.locator('button.type-btn', { hasText: 'Etwas Neues bestellen' }).first().waitFor();
  // Vorgabe wiederherstellen
  await api('PUT', '/settings/type-guide', {
    incident: { hint: 'Ging bisher, geht nicht mehr', examples: ['Drucker druckt nicht mehr', 'Kein Zugriff aufs Netzlaufwerk', 'Outlook startet nicht'] },
    task: { hint: 'Etwas Neues oder Anderes', examples: ['Zugang für eine neue Mitarbeiterin', 'Software installieren', 'Neues Gerät bestellen'] },
  });
  // Auswertung «Typ korrigiert» (Smoke-Test hat Korrekturen hinterlassen)
  await page.goto(`${BASE}/reports`);
  const section = page.locator('section.type-corrections');
  await section.waitFor();
  if (!(await section.locator('table.by-person tbody tr').count())) throw new Error('Typ korrigiert: keine Zeile je Person');
  await section.screenshot({ path: `${OUT}/127-typ-korrigiert.png` });
  console.log('Bild 127-typ-korrigiert');
});

await step('simulieren', async () => {
  const none = { staff: 'none', others: 'none', staffEmails: [], otherEmails: [] };
  await api('PUT', '/settings/mail', { general: none, incident: none, task: none });
  await page.goto(`${BASE}/admin/outgoing-mails`);
  await page.locator('tbody tr.clickable').first().waitFor();
  await page.locator('tbody tr.clickable').first().click();
  // Ansicht wie versendet: Fusszeile klein mit Trennlinie (Formatierung der Vorlage bleibt)
  const footer = page.locator('.mail-html td[style*="border-top"]').last();
  await footer.waitFor();
  const footerSize = await footer.evaluate((el) => getComputedStyle(el).fontSize);
  if (footerSize !== '12px') throw new Error(`Fusszeile in der Ansicht ${footerSize} statt 12px`);
  await page.locator('.dialog').screenshot({ path: `${OUT}/29-ausgehende-mail.png` });
  console.log('Bild 29-ausgehende-mail');
  await page.getByRole('button', { name: 'Antwort simulieren' }).click();
  await page.locator('#sim-sender').waitFor();
  await shot('13-antwort-simulieren');
  await page.keyboard.press('Escape');

  // Aus einer echten Mail im Eingang: Originalmail → «Als simulierte Mail …», vorbelegt, als Antwort auf einen Vorgang
  const inbox = (await api('GET', '/items?view=inbox')).data.items.filter((i) => i.source === 'mail' && !i.discarded);
  const real = inbox[0];
  if (!real) throw new Error('Keine echte Mail im Eingang');
  await page.goto(`${BASE}/items/${real.prefix}-${real.number}`);
  await page.locator('section.original').getByRole('button', { name: 'Originalmail' }).click();
  await page.getByRole('button', { name: 'Als simulierte Mail …' }).click();
  await page.locator('#sim-subject').waitFor();
  if ((await page.locator('#sim-subject').inputValue()) !== real.title) throw new Error('Betreff nicht aus der echten Mail vorbelegt');
  if (!(await page.locator('#sim-address').inputValue())) throw new Error('Absender nicht vorbelegt');
  await page.fill('#sim-item', 'VPN');
  await page.locator('.dialog .result').first().click();
  await page.locator('.dialog .chosen').waitFor();
  if (!(await page.getByLabel(/Original verwerfen/).isChecked())) throw new Error('«Original verwerfen» nicht vorgewählt');
  await page.locator('.dialog').screenshot({ path: `${OUT}/43-als-simulierte-mail.png` });
  console.log('Bild 43-als-simulierte-mail');
  await page.locator('.dialog').getByRole('button', { name: 'Simulieren' }).click();
  await page.locator('.toast', { hasText: 'Simulierte Mail' }).waitFor();
  await page.locator('.badge', { hasText: 'Verworfen' }).waitFor();
  const live = { staff: 'all', others: 'all', staffEmails: [], otherEmails: [] };
  await api('PUT', '/settings/mail', { general: live, incident: live, task: live });
});

await step('zusammenfuehren', async () => {
  // Zwei Vorgänge desselben Melders: «Zusammenführen …» schlägt den anderen vor, danach steht alles im bleibenden
  const channel = (await api('GET', '/channels')).data[0].id;
  const create = async (title, description) => {
    const res = await api('POST', '/items', { type: 'incident', title, description, channelId: channel });
    if (res.status !== 201) throw new Error(`Erfassen: HTTP ${res.status}`);
    return res.data.number;
  };
  const first = await create('Beamer Sitzungszimmer', 'Der Beamer zeigt kein Bild.');
  const second = await create('Nochmals Beamer', 'Das HDMI-Kabel habe ich schon getauscht.');
  await page.goto(`${BASE}/items/PW-${second}`);
  await page.locator('.side').getByRole('button', { name: 'Zusammenführen …' }).click();
  const dialog = page.locator('.dialog');
  const proposal = dialog.locator('button.result', { hasText: `PW-${first}` }).first();
  await proposal.waitFor();
  await proposal.click();
  await dialog.locator('.outcome', { hasText: `PW-${second} wird in PW-${first} übernommen und geschlossen` }).waitFor();
  await dialog.screenshot({ path: `${OUT}/93-zusammenfuehren.png` });
  console.log('Bild 93-zusammenfuehren');
  await dialog.getByRole('button', { name: 'Zusammenführen', exact: true }).click();
  await page.locator('.toast', { hasText: `PW-${second} in PW-${first} zusammengeführt` }).waitFor();
  await page.locator('.side .link-row', { hasText: 'Duplikat von' }).waitFor();
  if (await page.locator('.side').getByRole('button', { name: 'Zusammenführen …' }).count()) throw new Error('«Zusammenführen …» beim Duplikat');
  await page.goto(`${BASE}/items/PW-${first}`);
  const merged = page.locator('.timeline .message', { hasText: `zusammengeführt aus PW-${second}` });
  await merged.waitFor();
  if (!(await merged.innerText()).includes('HDMI-Kabel')) throw new Error('Übernommene Meldung fehlt');
  await shot('94-zusammengefuehrt', true);
  // «+ Verknüpfen» führt nicht zusammen: keine Duplikat-Arten, nur der Hinweis auf «Zusammenführen …»
  await page.locator('.side').getByRole('button', { name: '+ Verknüpfen' }).click();
  const roles = await page.locator('#link-role option').allInnerTexts();
  if (roles.length !== 3 || roles.some((r) => r.includes('Duplikat'))) throw new Error(`Arten bei «+ Verknüpfen»: ${roles.join(' | ')}`);
  await page.locator('.dialog .hint', { hasText: 'Zusammenführen …' }).waitFor();
  await page.keyboard.press('Escape');
});

await step('wiederkehrend', async () => {
  // Neue wiederkehrende Aufgabe im Tab Aufgaben: Rhythmus, Vorschau mit Titel, dann «Jetzt anlegen»
  await page.goto(`${BASE}/tasks/recurring`);
  await page.getByRole('link', { name: 'Wiederkehrend' }).waitFor();
  await page.getByRole('button', { name: '+ Wiederkehrende Aufgabe' }).click();
  const dialog = page.locator('.dialog');
  await dialog.locator('#rec-title').fill('Patchday {{Monat}} {{Jahr}}');
  await dialog.getByRole('combobox', { name: 'Art', exact: true }).selectOption('monthlyWeekday');
  await dialog.getByRole('combobox', { name: 'Woche im Monat', exact: true }).selectOption('2');
  await dialog.getByRole('combobox', { name: 'Wochentag', exact: true }).selectOption('2');
  await dialog.locator('#rec-lead').fill('3');
  await dialog.locator('#rec-assignee').selectOption({ index: 1 });
  // Ohne Vorbelegung steht «Bitte wählen …» (ohne Wert) an erster Stelle
  if ((await dialog.locator('#rec-channel').evaluate((el) => el.selectedIndex)) === 0) await dialog.locator('#rec-channel').selectOption({ index: 1 });
  await dialog.getByRole('button', { name: '+ Checkliste' }).click();
  await dialog.getByRole('textbox', { name: 'Titel der Checkliste 1' }).fill('Ablauf');
  await dialog.getByRole('textbox', { name: 'Punkte der Checkliste 1' }).fill('Server\nClients');
  // Vorschau: fünf Termine, alle an einem Dienstag, mit ausgefülltem Titel
  const upcoming = dialog.locator('.upcoming li');
  await page.waitForFunction(() => {
    const items = [...document.querySelectorAll('.dialog .upcoming li')];
    return items.length === 5 && items.every((li) => li.textContent.startsWith('Di '));
  });
  const first = await upcoming.first().innerText();
  if (!/Patchday \S+ \d{4}/.test(first) || first.includes('{{')) throw new Error(`Vorschau: ${first}`);
  await upcoming.last().scrollIntoViewIfNeeded();
  await shot('95-wiederkehrend-dialog');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await page.locator('.toast', { hasText: 'Wiederkehrende Aufgabe gespeichert' }).waitFor();
  const row = page.locator('table.table tbody tr', { hasText: 'Patchday {{Monat}} {{Jahr}}' });
  await row.waitFor();
  if (!(await row.innerText()).includes('Jeden Monat am zweiten Dienstag')) throw new Error(`Zeile: ${await row.innerText()}`);
  await shot('96-wiederkehrend-liste');
  // Jetzt anlegen: die Aufgabe des nächsten Termins, mit Verweis zurück
  await row.click();
  await dialog.getByRole('button', { name: 'Jetzt anlegen' }).click();
  const toast = page.locator('.toast', { hasText: 'angelegt' });
  await toast.waitFor();
  const ref = (await toast.innerText()).match(/PW-\d+/)?.[0];
  if (!ref) throw new Error(`Meldung: ${await toast.innerText()}`);
  await page.goto(`${BASE}/items/${ref}`);
  const link = page.locator('.side .recurring a', { hasText: 'Patchday {{Monat}} {{Jahr}}' });
  await link.waitFor();
  await page.locator('.timeline .events', { hasText: 'aus der wiederkehrenden Aufgabe' }).waitFor();
  await page.locator('.checklist', { hasText: 'Ablauf' }).waitFor();
  await shot('97-wiederkehrend-aufgabe', true);
  await link.click();
  await page.locator('.dialog .recent', { hasText: ref }).waitFor();
});

await step('helpspot-import', async () => {
  // Seite «HelpSpot-Import» mit den Daten aus dem Smoke-Test (nachgebauter HelpSpot, zwei übernommene Tickets)
  await page.goto(`${BASE}/admin/helpspot`);
  await page.getByRole('heading', { name: 'HelpSpot-Import', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Zuordnungen' }).waitFor();
  if ((await page.locator('tr[data-hs-type="Changes"] select').inputValue()) !== 'task') throw new Error('Changes nicht als Aufgabe zugeordnet');
  if (!(await page.locator('table.runs tbody tr').count())) throw new Error('Verlauf der Importe fehlt');
  if ((await page.locator('#hs-key').inputValue()) !== '') throw new Error('Schlüssel im Feld sichtbar');
  // Umfang: Standard nur geschlossene Tickets; der Verlauf zeigt den Umfang je Lauf
  const scope = page.getByRole('group', { name: 'Umfang des Imports' });
  if ((await scope.getByRole('button', { name: 'Nur geschlossene Tickets' }).getAttribute('aria-pressed')) !== 'true') {
    throw new Error('Umfang nicht «nur geschlossene» vorgewählt');
  }
  await page.locator('table.runs td', { hasText: 'geschlossene und offene' }).first().waitFor();
  await page.locator('table.runs td', { hasText: 'offene ausgelassen' }).first().waitFor();
  // Kopien aus der Parallelphase: das im Smoke-Test übersprungene Paar, je Paar die Wahl, welcher Vorgang bleibt
  const pair = page.locator('table.copies tbody tr').first();
  await pair.waitFor();
  const options = await pair.locator('select option').allInnerTexts();
  if (!/^HS-\d+ bleibt$/.test(options[0]) || !/^PW-\d+ bleibt$/.test(options[1]) || options[2] !== 'nicht bereinigen') {
    throw new Error(`Wahl beim Paar: ${options.join(' / ')}`);
  }
  await shot('89-helpspot-import', true);
  // Übernommener Vorgang: Hinweis auf HelpSpot, Einträge «aus HelpSpot»
  await page.goto(`${BASE}/items/HS-12401`);
  await page.locator('.helpspot-origin').waitFor();
  if (!(await page.locator('.helpspot-origin').innerText()).includes('Problem Solved')) throw new Error('Status aus HelpSpot fehlt');
  await page.locator('.timeline .message', { hasText: 'Öffentlich · aus HelpSpot' }).first().waitFor();
  await page.locator('.timeline .message', { hasText: 'Intern · aus HelpSpot' }).first().waitFor();
  if (await page.locator('.timeline .message.note').getByRole('button', { name: 'Bearbeiten' }).count()) {
    throw new Error('Übernommene Notiz lässt sich bearbeiten');
  }
  // Änderungen aus HelpSpot: «aus HelpSpot» im Kopf der Karte, je Änderung eine Zeile im Wortlaut von HelpSpot
  const changes = page.locator('.timeline .events', { hasText: 'aus HelpSpot' }).first();
  await changes.waitFor();
  const lines = (await changes.locator('li').allInnerTexts()).map((t) => t.trim());
  if (!lines.includes('Status changed from "Active" to "Problem Solved"') || lines.some((l) => /in HelpSpot geändert|;/.test(l))) {
    throw new Error(`Änderungen aus HelpSpot: ${lines.join(' | ')}`);
  }
  await shot('90-helpspot-vorgang', true);
});

await step('mail-abruf', async () => {
  // Mail-Abruf eines Postfachs ausschalten: Hinweis auf der Karte und oben für Admins, «Jetzt abrufen» gesperrt; danach
  // wieder ein
  await page.goto(`${BASE}/admin/mailboxes`);
  const card = page.locator('.mailbox').first();
  await card.getByRole('button', { name: 'Abruf ausschalten' }).click();
  await card.locator('.badge', { hasText: 'Abruf aus' }).waitFor();
  if (!(await card.getByRole('button', { name: 'Jetzt abrufen' }).isDisabled())) throw new Error('«Jetzt abrufen» trotz ausgeschaltetem Abruf');
  await page.goto(`${BASE}/admin/mailboxes`);
  await page.locator('.alert', { hasText: 'Mail-Abruf ausgeschaltet' }).waitFor();
  await shot('91-mail-abruf-aus');
  // Im Dialog: Häkchen «Mails abrufen»
  await page.locator('.mailbox').first().getByRole('button', { name: 'Bearbeiten' }).click();
  if (await page.locator('.dialog').getByLabel('Mails abrufen').isChecked()) throw new Error('«Mails abrufen» im Dialog angehakt');
  await page.keyboard.press('Escape');
  await page.locator('.dialog').waitFor({ state: 'detached' });
  await page.locator('.mailbox').first().getByRole('button', { name: 'Abruf einschalten' }).click();
  await page.locator('.mailbox').first().getByRole('button', { name: 'Abruf ausschalten' }).waitFor();
});

await step('abrufprotokoll', async () => {
  // Entscheid vom 13.11.2026: aufklappbar in der Karte, neueste zuerst, Filter «Nur Fehler»
  await page.goto(`${BASE}/admin/mailboxes`);
  const card = page.locator('.mailbox').first();
  await card.getByRole('button', { name: 'Jetzt abrufen' }).click();
  await page.locator('.toast', { hasText: 'Abruf ausgeführt' }).waitFor();
  const log = card.locator('details.poll-log');
  if (await log.evaluate((d) => d.open)) throw new Error('Abrufprotokoll ist von Anfang an aufgeklappt');
  await log.locator('summary').click();
  const lines = log.locator('ol.polls > li');
  await lines.first().waitFor();
  const newest = (await lines.first().innerText()).trim();
  if (!newest.includes('Jetzt abrufen von Ada Admin')) throw new Error(`Neuester Abruf: ${newest}`);
  if ((await lines.count()) > 10) throw new Error('Mehr als 10 Zeilen ohne «Weitere anzeigen»');
  await card.screenshot({ path: `${OUT}/120-abrufprotokoll.png` });
  console.log('Bild 120-abrufprotokoll');
  // Weitere anzeigen (der Smoke-Test hat viele Abrufe hinterlassen)
  const moreButton = log.getByRole('button', { name: 'Weitere anzeigen' });
  if (await moreButton.count()) {
    const before = await lines.count();
    await moreButton.click();
    await page.waitForFunction(([sel, n]) => document.querySelectorAll(sel).length > n, ['.mailbox details.poll-log ol.polls > li', before]);
  }
  // Nur Fehler: entweder keine oder nur Zeilen mit Fehlermeldung
  await log.getByLabel('Nur Fehler').check();
  await page.waitForTimeout(500);
  await log.locator('.empty, ol.polls > li').first().waitFor();
  const shown = await lines.count();
  if (shown && (await log.locator('ol.polls > li .error-detail').count()) !== shown) throw new Error('«Nur Fehler» zeigt Abrufe ohne Fehler');
  await log.getByLabel('Nur Fehler').uncheck();
  await lines.first().waitFor();
});

await step('auswertung', async () => {
  await page.goto(`${BASE}/reports`);
  await page.locator('canvas').first().waitFor();
  await page.waitForTimeout(1200);
  await shot('14-auswertung', true);
  // Ansichten: Kennzahlen und Karten je Störungen und Aufgaben, Wahl bleibt nach dem Neuladen
  const view = async (label, facts, card) => {
    await page.locator('.page-head .segmented').getByRole('button', { name: label, exact: true }).click();
    await page.locator('.fact').filter({ hasText: facts }).first().waitFor();
    await page.locator('h2').filter({ hasText: card }).first().waitFor();
    await page.waitForTimeout(1200);
  };
  await view('Störungen', 'Erste Antwort', 'Dauer bis «Gelöst» je Priorität');
  if (await page.locator('h2').filter({ hasText: 'Überfällige Aufgaben' }).count()) throw new Error('Störungen: Karte der Aufgaben sichtbar');
  await shot('72-auswertung-stoerungen', true);
  await view('Aufgaben', 'Durchlaufzeit', 'Überfällige Aufgaben');
  if (!(await page.locator('h2').filter({ hasText: 'nach Zuständigem (ohne «Backlog»)' }).count())) throw new Error('Aufgaben: Zuständige ohne Backlog fehlt');
  await shot('73-auswertung-aufgaben', true);
  await page.reload();
  await page.locator('.fact').filter({ hasText: 'Durchlaufzeit' }).first().waitFor();
  await view('Alle', 'Zeit bis zur Zuordnung', 'Neue und abgeschlossene Vorgänge');
});

await step('willkommen', async () => {
  // Neues IT-Konto: nach dem Speichern die Frage nach der Willkommens-Mail
  await page.goto(`${BASE}/admin/users`);
  await page.getByRole('button', { name: '+ Benutzer' }).click();
  if (await page.getByRole('button', { name: 'Lokales Konto' }).count()) await page.getByRole('button', { name: 'Lokales Konto' }).click();
  const email = `neu-${Date.now()}@test.local`;
  await page.fill('#u-name', 'Nora Neuling');
  await page.fill('#u-email', email);
  await page.selectOption('#u-role', 'it');
  await page.fill('#u-pass', 'neuling-passwort-1');
  await page.locator('.dialog').getByRole('button', { name: 'Speichern' }).click();
  const question = page.locator('.dialog', { hasText: 'Willkommens-Mail mit Link und Anmeldung' });
  await question.waitFor();
  await question.screenshot({ path: `${OUT}/54-frage-willkommen.png` });
  console.log('Bild 54-frage-willkommen');
  await question.getByRole('button', { name: 'Nicht senden' }).click();
  await question.waitFor({ state: 'detached' });
  // Knopf im Dialog des Benutzers
  await page.locator('tbody tr', { hasText: email }).click();
  const send = page.locator('.dialog').getByRole('button', { name: 'Willkommens-Mail senden' });
  await send.waitFor();
  await page.locator('.dialog').screenshot({ path: `${OUT}/55-benutzer-willkommen.png` });
  console.log('Bild 55-benutzer-willkommen');
  await send.click();
  await page.locator('.toast', { hasText: 'Willkommens-Mail' }).waitFor();
  await page.keyboard.press('Escape');
  // Ausgehende Mails: Art «Willkommen», ohne Vorgang
  await page.goto(`${BASE}/admin/outgoing-mails`);
  const row = page.locator('tbody tr', { hasText: email }).first();
  await row.waitFor();
  if (!(await row.innerText()).includes('Willkommen')) throw new Error('Art «Willkommen» fehlt in den ausgehenden Mails');
});

await step('rechte', async () => {
  // Verwaltung → Rechte: Admin immer alles, Standard nichts, die IT einstellbar
  await page.goto(`${BASE}/admin/users`);
  await page.locator('.admin-nav a', { hasText: 'Rechte' }).click();
  await page.waitForURL(/\/admin\/permissions$/);
  const table = page.locator('table.rights');
  await table.waitFor();
  if ((await page.locator('.card', { hasText: 'Bereiche der IT' }).count()) > 0) throw new Error('Karte «Bereiche der IT» noch da');
  const box = (role, label) => page.getByRole('checkbox', { name: `${role}: ${label}`, exact: true });
  for (const label of ['Verwaltung', 'Auswertungen', 'Infrastruktur bearbeiten']) {
    if (!(await box('Admin', label).isChecked()) || !(await box('Admin', label).isDisabled())) throw new Error(`Admin: ${label} nicht fest gesetzt`);
    if ((await box('Standard', label).isChecked()) || !(await box('Standard', label).isDisabled())) throw new Error(`Standard: ${label} nicht fest leer`);
  }
  // «Infrastruktur bearbeiten» schliesst «Infrastruktur ansehen» ein; ohne «ansehen» fällt auch «bearbeiten» weg
  await box('IT', 'Infrastruktur bearbeiten').check();
  if (!(await box('IT', 'Infrastruktur ansehen').isChecked())) throw new Error('«Infrastruktur ansehen» nicht mitgesetzt');
  await page.locator('.unsaved', { hasText: 'Ungespeicherte Änderungen' }).waitFor();
  await shot('52-rechte');
  await box('IT', 'Infrastruktur ansehen').uncheck();
  if (await box('IT', 'Infrastruktur bearbeiten').isChecked()) throw new Error('«Infrastruktur bearbeiten» ohne «Infrastruktur ansehen»');
  // Ohne Eingang, Störungen, Aufgaben und Pläne: Hinweis, Speichern gesperrt
  for (const label of ['Eingang sehen und bearbeiten', 'Störungen sehen und bearbeiten', 'Aufgaben sehen und bearbeiten']) await box('IT', label).uncheck();
  await page.locator('.error-text', { hasText: 'mindestens eines dieser Rechte' }).waitFor();
  if (!(await page.getByRole('button', { name: 'Speichern' }).isDisabled())) throw new Error('Speichern ohne Bereich möglich');
  // Aufgaben und Auswertungen speichern
  await box('IT', 'Aufgaben sehen und bearbeiten').check();
  await box('IT', 'Auswertungen').check();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.locator('.toast', { hasText: 'Rechte gespeichert' }).waitFor();
  const saved = (await api('GET', '/settings/permissions')).data;
  if (saved.it.join() !== 'task,reports') throw new Error(`Gespeichert: ${saved.it.join(', ')}`);
  // IT nur mit Aufgaben (und Auswertungen): Navigation, Startseite, gesperrter Vorgang
  const ivan = (await api('GET', '/admin/users')).data.find((u) => u.role === 'it' && u.email.startsWith('ivan-'));
  const incident = (await api('GET', '/items?view=incidents')).data.items[0];
  await api('POST', '/auth/logout');
  await login(ivan.email, 'geheim-geheim');
  try {
    await page.waitForURL(/\/tasks$/).catch(() => {
      throw new Error(`Nach dem Anmelden auf ${page.url()} statt auf den Aufgaben`);
    });
    await page.locator('nav.tabs .tab').first().waitFor();
    // Name des Tabs ohne die Zahlen dahinter (bei Störungen und Aufgaben eine je Status)
    const tabs = (await page.locator('nav.tabs .tab').allInnerTexts()).map((t) => t.replace(/[\s\d]+$/, '').trim());
    if (tabs.join(',') !== 'Aufgaben,Auswertungen') throw new Error(`Navigation: ${tabs.join(', ')}`);
    await page.goto(`${BASE}/inbox`);
    await page.waitForURL(/\/tasks$/);
    // Auswertungen mit dem Recht, die Verwaltung ohne: zurück zur Startseite
    await page.goto(`${BASE}/reports`);
    await page.waitForURL(/\/reports$/);
    await page.goto(`${BASE}/admin/users`);
    await page.waitForURL(/\/tasks$/);
    const before = problems.length;
    await page.goto(`${BASE}/items/${incident.prefix}-${incident.number}`);
    await page.locator('.empty', { hasText: 'gesperrt' }).waitFor();
    await shot('53-gesperrt');
    // Die Antwort 403 des gesperrten Vorgangs meldet der Browser in der Konsole; sie ist hier erwartet
    for (let i = problems.length - 1; i >= before; i--) if (problems[i].includes('status of 403')) problems.splice(i, 1);
  } finally {
    // Auch nach einem Fehler zurück zu Ada, sonst scheitern die folgenden Schritte
    await api('POST', '/auth/logout');
    await login('ada@test.local', 'geheim-geheim');
    await api('PUT', '/settings/permissions', { it: ['inbox', 'incident', 'task'] });
  }
});

// Wirksames Farbschema (data-theme am <html>)
const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
// Pixel im Logo nahe dem hellen (#2f5bea, auch das Signet) bzw. dem dunklen Schriftzug (#6d8dff)
const logoColors = async (selector) => {
  const png = (await page.locator(selector).screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const near = (r, g, b) => {
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - r) + Math.abs(px[i + 1] - g) + Math.abs(px[i + 2] - b) < 12) n++;
      return n;
    };
    return { light: near(0x2f, 0x5b, 0xea), dark: near(0x6d, 0x8d, 0xff) };
  }, png);
};

await step('farbschema', async () => {
  // Einstellungen → Darstellung: Standard «Automatisch»; «Dunkel» gilt auch bei hellem System, überall und nach dem
  // Neuladen; «Hell» auch bei dunklem System; «Automatisch» folgt einem Wechsel des Systems sofort
  const group = page.getByRole('group', { name: 'Farbschema' });
  const choose = async (label) => {
    const toasts = await page.locator('.toast', { hasText: 'Gespeichert' }).count();
    await group.getByRole('button', { name: label, exact: true }).click();
    await page.locator('.toast', { hasText: 'Gespeichert' }).nth(toasts).waitFor();
  };
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(`${BASE}/settings`);
  await page.getByRole('heading', { name: 'Darstellung' }).waitFor();
  const active = (await group.locator('button.active').innerText()).trim();
  if (active !== 'Automatisch') throw new Error(`Standard: ${active}`);
  if ((await theme()) !== 'light') throw new Error('Automatisch bei hellem System nicht hell');
  await choose('Dunkel');
  if ((await theme()) !== 'dark') throw new Error('Dunkel nicht wirksam');
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  if (background !== 'rgb(18, 21, 27)') throw new Error(`Hintergrund im dunklen Schema: ${background}`);
  await shot('74-einstellungen-dunkel');
  // Der Schriftzug im Logo folgt dem gewählten Schema, nicht dem System
  const dark = await logoColors('.header .brand img.full');
  if (dark.dark < 150) throw new Error(`Logo: Schriftzug nicht hell genug (${JSON.stringify(dark)})`);
  await page.locator('header.header').screenshot({ path: `${OUT}/75-logo-dunkel-gewaehlt.png` });
  console.log('Bild 75-logo-dunkel-gewaehlt');

  // Rundgang im dunklen Schema
  const pages = [
    ['/inbox', 'nav.tabs', '76-dunkel-eingang', false],
    ['/tasks', '.column', '77-dunkel-board', false],
    ['/items/PW-1', '.timeline', '78-dunkel-vorgang', true],
    ['/reports', 'canvas', '79-dunkel-auswertung', true],
    ['/admin/statuses', '.vue-flow__node', '80-dunkel-status', true],
  ];
  for (const [path, ready, name, full] of pages) {
    await page.goto(`${BASE}${path}`);
    await page.locator(ready).first().waitFor();
    if (path === '/reports') await page.waitForTimeout(1200);
    if ((await theme()) !== 'dark') throw new Error(`${path}: nicht dunkel`);
    await shot(name, full);
  }

  // Schon vor dem Start des Programms dunkel (Skript in index.html): Programm blockiert, Schema trotzdem gesetzt
  const before = problems.length;
  await page.route('**/assets/*.js', (route) => route.abort());
  await page.goto(`${BASE}/inbox`);
  const early = await theme();
  await page.unroute('**/assets/*.js');
  if (early !== 'dark') throw new Error(`Vor dem Start: ${early}`);
  // Die blockierten Dateien meldet der Browser in der Konsole; das ist hier erwartet
  for (let i = problems.length - 1; i >= before; i--) if (problems[i].includes('Failed to load resource')) problems.splice(i, 1);

  // «Hell» gilt auch bei dunklem System, «Automatisch» folgt dem System
  await page.goto(`${BASE}/settings`);
  await page.getByRole('heading', { name: 'Darstellung' }).waitFor();
  await page.emulateMedia({ colorScheme: 'dark' });
  await choose('Hell');
  if ((await theme()) !== 'light') throw new Error('Hell bei dunklem System nicht hell');
  const light = await logoColors('.header .brand img.full');
  if (light.dark > 10) throw new Error(`Logo: Schriftzug im hellen Schema hell (${JSON.stringify(light)})`);
  await choose('Automatisch');
  if ((await theme()) !== 'dark') throw new Error('Automatisch bei dunklem System nicht dunkel');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
});

await step('kombi-zaehler', async () => {
  // Störungen und Aufgaben: ein Feld je offener Status (Aufgaben ohne Backlog) in der Statusfarbe, ohne Vorgänge blass
  const [statuses, targets, counts] = await Promise.all(['/statuses', '/statuses/targets', '/items/counts'].map(async (p) => (await api('GET', p)).data));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(`${BASE}/incidents`);
  for (const [type, label] of [
    ['incident', 'Störungen'],
    ['task', 'Aufgaben'],
  ]) {
    const open = statuses
      .filter((s) => s.type === type && !s.closed && s.id !== (type === 'task' ? targets.task.start : null))
      .sort((a, b) => a.position - b.position);
    const tab = page.locator('nav.tabs .tab', { hasText: label });
    const expected = open.map((s) => String(counts.byStatus[s.id] ?? 0));
    // Die Felder erscheinen, sobald Status und Zähler geladen sind
    if (expected.some((n) => n !== '0')) await tab.locator('.seg').nth(expected.length - 1).waitFor();
    const shown = await tab.locator('.seg').allInnerTexts();
    if (expected.some((n) => n !== '0') && JSON.stringify(shown) !== JSON.stringify(expected)) {
      throw new Error(`${label}: ${JSON.stringify(shown)} statt ${JSON.stringify(expected)}`);
    }
    if (!shown.length) continue;
    const empty = await tab.locator('.seg.empty').count();
    if (empty !== expected.filter((n) => n === '0').length) throw new Error(`${label}: ${empty} blasse Felder`);
    const aria = await tab.locator('.segmented-count').getAttribute('aria-label');
    if (aria !== open.map((s, i) => `${s.label} ${expected[i]}`).join(', ')) throw new Error(`${label}: aria-label ${aria}`);
  }
  // Farbe: Felder mit Vorgängen farbig, Zahl gut lesbar (Kontrast mindestens 4.5), hell und dunkel
  const segs = page.locator('nav.tabs .seg:not(.empty)');
  const legible = async (scheme) => {
    const results = await segs.evaluateAll((els) =>
      els.map((el) => {
        // Berechnete Farben als rgb(…) oder color(srgb …) (aus color-mix)
        const parse = (c) => {
          const n = c.match(/[\d.]+/g).map(Number);
          return c.startsWith('color(') ? n.slice(0, 3).map((v) => v * 255) : n.slice(0, 3);
        };
        const lum = (rgb) => {
          const [r, g, b] = rgb.map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const style = getComputedStyle(el);
        const [a, b] = [lum(parse(style.color)), lum(parse(style.backgroundColor))];
        return { text: el.innerText, contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), background: style.backgroundColor };
      }),
    );
    for (const r of results) {
      if (r.contrast < 4.5) throw new Error(`${scheme}: Zahl ${r.text} schlecht lesbar (Kontrast ${r.contrast.toFixed(2)})`);
      if (['rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)'].includes(r.background)) throw new Error(`${scheme}: Feld ohne Farbe`);
    }
  };
  await legible('hell');
  await page.locator('nav.tabs .tab', { hasText: 'Störungen' }).locator('.segmented-count').hover();
  const popup = page.locator('nav.tabs .tab', { hasText: 'Störungen' }).locator('.count-popup');
  await popup.waitFor({ state: 'visible' });
  if (!(await popup.innerText()).includes('Offen')) throw new Error('Liste beim Darüberfahren ohne «Offen»');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/102-kombi-zaehler.png`, clip: { x: 0, y: 0, width: 900, height: 260 } });
  console.log('Bild 102-kombi-zaehler');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await page.mouse.move(700, 600);
  await legible('dunkel');
  await page.screenshot({ path: `${OUT}/103-kombi-zaehler-dunkel.png`, clip: { x: 0, y: 0, width: 900, height: 120 } });
  console.log('Bild 103-kombi-zaehler-dunkel');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
});

await step('aktionsprotokoll', async () => {
  const urlIs = async (query) => {
    await page.waitForURL((url) => url.pathname === '/admin/audit-log' && url.search === query);
  };
  await page.goto(`${BASE}/admin/audit-log`);
  await page.locator('table.table tbody tr').first().waitFor();
  await shot('104-aktionsprotokoll');
  // Bereich und Suche in der Adresse, nach dem Neuladen noch gesetzt
  await page.locator('.segmented button', { hasText: 'Verwaltung' }).click();
  await urlIs('?area=admin');
  await page.locator('table.table tbody tr').first().waitFor();
  const areas = await page.locator('table.table tbody td .badge').allInnerTexts();
  if (!areas.length || areas.some((a) => a.trim() !== 'Verwaltung')) throw new Error(`Bereiche: ${[...new Set(areas)].join(', ')}`);
  // Ein Vorgang mit Einträgen
  const item = (await api('GET', '/admin/audit-log?area=items&limit=50')).data.entries.find((e) => e.item?.prefix === 'PW').item;
  const ref = `PW-${item.number}`;
  await page.locator('.segmented button', { hasText: 'Vorgänge' }).click();
  await page.fill('input[type="search"][aria-label="Suchen"]', ref);
  await urlIs(`?area=items&q=${ref}`);
  await page.reload();
  await page.locator('table.table tbody tr').first().waitFor();
  if ((await page.inputValue('input[type="search"][aria-label="Suchen"]')) !== ref) throw new Error('Suche nach dem Neuladen leer');
  const refs = await page.locator('table.table tbody td.target a').allInnerTexts();
  if (!refs.length || refs.some((r) => r.trim() !== ref)) throw new Error(`Suche ${ref}: ${[...new Set(refs)].join(', ')}`);
  await shot('105-aktionsprotokoll-filter');
  // Klick in der Navigation setzt die Filter zurück
  await page.locator('nav.admin-nav a', { hasText: 'Aktionsprotokoll' }).click();
  await urlIs('');
  if ((await page.inputValue('input[type="search"][aria-label="Suchen"]')) !== '') throw new Error('Suche nicht zurückgesetzt');
});

await step('status-beim-senden', async () => {
  // Status beim Senden (Entscheid vom 04.11.2026): Ctrl+Enter öffnet die Liste, nichts vorgewählt, ein Klick sendet
  const channel = (await api('GET', '/channels')).data.find((c) => c.label === 'Telefon').id;
  const anna = (await api('GET', '/admin/users')).data.find((u) => u.email.startsWith('anna-'));
  const created = await api('POST', '/items', { type: 'incident', title: 'Status beim Senden', description: '', channelId: channel, reporterId: anna.id });
  const ref = `PW-${created.data.number}`;
  await page.goto(`${BASE}/items/${ref}`);
  await page.locator('.composer .ProseMirror').click();
  await page.keyboard.type('Ich schaue es mir an.');
  await page.keyboard.press('Control+Enter');
  const menu = page.getByRole('menu', { name: 'Antwort senden und Status …' });
  await menu.waitFor();
  const entries = (await menu.getByRole('menuitem').allInnerTexts()).map((t) => t.trim());
  if (entries[0] !== 'bleibt «Neu»' || !entries.includes('In Arbeit') || !entries.includes('Gelöst')) throw new Error(`Liste: ${entries.join(', ')}`);
  if (await page.evaluate(() => document.activeElement?.getAttribute('role') === 'menuitem')) throw new Error('Eintrag vorgewählt');
  await shot('111-status-beim-senden');
  // Escape schliesst die Liste, der Text bleibt
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  if (!(await page.locator('.composer .ProseMirror').innerText()).includes('Ich schaue es mir an.')) throw new Error('Text nach Escape weg');
  // Antwort und «In Arbeit»: beides im Verlauf, Status gewechselt
  await page.getByRole('button', { name: 'Antwort senden' }).click();
  await menu.getByRole('menuitem', { name: 'In Arbeit' }).click();
  await page.locator('.timeline .message', { hasText: 'Ich schaue es mir an.' }).waitFor();
  await page.waitForFunction(() => document.querySelector('#item-status option:checked')?.textContent?.trim() === 'In Arbeit');
  if ((await page.locator('.composer .ProseMirror').innerText()).trim() !== '') throw new Error('Antwortfeld nicht geleert');
  // Antwort und «Gelöst»: eine Mail «Antwort mit Abschluss» bei der Antwort
  await page.locator('.composer .ProseMirror').click();
  await page.keyboard.type('Der Toner ist ersetzt.');
  // Mit der Tastatur: Pfeil nach oben wählt den letzten Eintrag («Gelöst»), Enter sendet
  await page.keyboard.press('Control+Enter');
  await menu.waitFor();
  await page.keyboard.press('ArrowUp');
  if ((await page.evaluate(() => document.activeElement?.textContent?.trim())) !== 'Gelöst') throw new Error('Pfeiltaste wählt nicht «Gelöst»');
  await page.keyboard.press('Enter');
  await page.locator('.timeline .message', { hasText: 'Der Toner ist ersetzt.' }).waitFor();
  await page.waitForFunction(() => document.querySelector('#item-status option:checked')?.textContent?.trim() === 'Gelöst');
  const mails = (await api('GET', '/admin/outgoing-mails')).data.filter((m) => `PW-${m.item?.number}` === ref).map((m) => m.template);
  if (!mails.includes('replyClosed') || mails.includes('done')) throw new Error(`Mails: ${mails.join(', ')}`);
  await shot('112-gesendet-mit-status', true);
});

await step('titel-90', async () => {
  // Titel höchstens 90 Zeichen (Entscheid vom 05.11.2026): Zähler ab 60, die Eingabe stoppt bei 90
  await page.goto(`${BASE}/items/PW-1`);
  await page.locator('h1.title').click();
  const input = page.getByRole('textbox', { name: 'Titel', exact: true });
  await input.press('Control+a');
  await page.keyboard.type('Titel mit sehr vielen Zeichen '.padEnd(110, 'x'));
  if ((await input.inputValue()).length !== 90) throw new Error(`Titel: ${(await input.inputValue()).length} statt 90 Zeichen`);
  if ((await page.locator('.title-count').innerText()).trim() !== '90/90') throw new Error('Zähler fehlt');
  await page.locator('.title-edit').screenshot({ path: `${OUT}/113-titel-90.png` });
  console.log('Bild 113-titel-90');
  await page.getByRole('button', { name: 'Abbrechen' }).click();
});

await step('zustaendig-pflicht', async () => {
  // Zuständig Pflicht (Entscheid vom 04.11.2026); der Smoke-Test lässt sie ausgeschaltet, hier für «In Arbeit» der Störungen
  const inProgress = (await api('GET', '/statuses')).data.find((s) => s.type === 'incident' && s.key === 'in_progress');
  await api('PATCH', `/statuses/${inProgress.id}`, { assigneeRequired: true });
  const before = problems.length;
  // Der Server lehnt den Wechsel ohne Zuständigen mit 400 ASSIGNEE_REQUIRED ab, danach fragt das Fenster
  const refusal = () =>
    page
      .waitForResponse((r) => r.url().endsWith('/move') && r.status() === 400)
      .then(async (r) => {
        if ((await r.json()).code !== 'ASSIGNEE_REQUIRED') throw new Error('Wechsel ohne Zuständigen: falscher Fehler');
      });
  try {
    await page.goto(`${BASE}/admin/statuses`);
    const box = page.getByRole('checkbox', { name: 'In Arbeit: Zuständig Pflicht' }).first();
    if (!(await box.isChecked())) throw new Error('Häkchen «Zuständig Pflicht» fehlt');
    await shot('108-status-zustaendig-pflicht');

    const channel = (await api('GET', '/channels')).data.find((c) => c.label === 'Telefon').id;
    const created = await api('POST', '/items', { type: 'incident', title: 'Zuständig Pflicht', description: '', channelId: channel });
    await page.goto(`${BASE}/items/PW-${created.data.number}`);
    await page.locator('#item-status').waitFor();
    // Ohne Zuständigen fragt ein Fenster, nichts vorgewählt; «Abbrechen» lässt den Status
    let refused = refusal();
    await page.selectOption('#item-status', { label: 'In Arbeit' });
    await refused;
    const dialog = page.getByRole('dialog', { name: 'Wer ist zuständig?' });
    await dialog.waitFor();
    if ((await dialog.locator('select').inputValue()) !== '') throw new Error('Zuständig vorgewählt');
    if (!(await dialog.getByRole('button', { name: 'OK' }).isDisabled())) throw new Error('OK ohne Wahl möglich');
    await shot('109-wer-ist-zustaendig');
    await dialog.getByRole('button', { name: 'Abbrechen' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.querySelector('#item-status option:checked')?.textContent?.trim() === 'Neu');
    // Mit Wahl: zugewiesen und in «In Arbeit»; «– niemand –» gibt es dann nicht mehr
    refused = refusal();
    await page.selectOption('#item-status', { label: 'In Arbeit' });
    await refused;
    await dialog.waitFor();
    await dialog.locator('select').selectOption({ label: 'Ivan IT' });
    await dialog.getByRole('button', { name: 'OK' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.querySelector('#item-assignee option:checked')?.textContent?.trim() === 'Ivan IT');
    if ((await page.locator('#item-status option:checked').innerText()).trim() !== 'In Arbeit') throw new Error('Status nicht gewechselt');
    if ((await page.locator('#item-assignee option', { hasText: 'niemand' }).count()) > 0) throw new Error('«– niemand –» wählbar');
    await shot('110-zustaendig-gesetzt');
  } finally {
    await api('PATCH', `/statuses/${inProgress.id}`, { assigneeRequired: false });
    // Die zwei erwarteten Ablehnungen meldet der Browser in der Konsole
    for (let i = problems.length - 1; i >= before; i--) if (problems[i].includes('status of 400')) problems.splice(i, 1);
  }
});

await step('kleine-karten', async () => {
  // Entscheid vom 20.11.2026: je Status «Kleine Karten», Vorgabe Backlog und Erledigt; gleicher Inhalt, kleiner
  const statuses = (await api('GET', '/statuses')).data.filter((s) => s.type === 'task');
  const backlog = statuses.find((s) => s.key === 'backlog');
  const planned = statuses.find((s) => s.key === 'planned');
  await page.goto(`${BASE}/admin/statuses`);
  const box = page.getByLabel(`${planned.label}: kleine Karten`);
  await box.waitFor();
  if (!(await page.getByLabel(`${backlog.label}: kleine Karten`).isChecked())) throw new Error('Backlog nicht mit kleinen Karten');
  if (await box.isChecked()) throw new Error('Geplant schon mit kleinen Karten');
  await page.locator('.type-card', { has: page.getByLabel(`${planned.label}: kleine Karten`) }).screenshot({ path: `${OUT}/135-status-kleine-karten.png` });
  console.log('Bild 135-status-kleine-karten');
  await api('PUT', '/me/preferences', { layout: { tasks: 'board' } });
  await page.goto(`${BASE}/tasks`);
  const column = (label) => page.locator('.column', { has: page.locator('.column-head .badge', { hasText: label }) });
  await column(backlog.label).waitFor();
  if (!(await column(backlog.label).evaluate((el) => el.classList.contains('compact')))) throw new Error('Spalte Backlog nicht klein');
  if (await column(planned.label).evaluate((el) => el.classList.contains('compact'))) throw new Error('Spalte Geplant klein');
  // Gleicher Inhalt, kleinere Schrift
  const sizes = async (label) =>
    column(label).locator('.board-card .card-title').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize)).catch(() => null);
  const small = await sizes(backlog.label);
  const normal = await sizes(statuses.find((s) => s.key === 'in_progress').label);
  if (small !== null && normal !== null && !(small < normal)) throw new Error(`Titel klein ${small}px, normal ${normal}px`);
  await shot('136-board-kleine-karten');
});

/** PDF mit einfachen Linien (Seiten A4 quer), für «Plan hochladen» */
function makePdf(pageCount) {
  const pages = [];
  const kids = [];
  let next = 3;
  for (let i = 0; i < pageCount; i++) {
    const pageId = next++;
    const contentId = next++;
    kids.push(`${pageId} 0 R`);
    const stream = `1 w 40 40 762 515 re S 40 300 m 802 300 l S ${200 + i * 100} 40 m ${200 + i * 100} 555 l S`;
    pages.push([pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents ${contentId} 0 R >>`]);
    pages.push([contentId, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`]);
  }
  const objects = [[1, '<< /Type /Catalog /Pages 2 0 R >>'], [2, `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pageCount} >>`], ...pages];
  let out = '%PDF-1.4\n';
  const offsets = {};
  for (const [id, body] of objects) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${body}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= objects.length; id++) out += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

await step('plaene', async () => {
  // Entscheide vom 20.11.2026: Standort → Gebäude → Stockwerk mit Umriss, Flächen und Bauteilen, massstabsgetreu.
  // Seit 04.12.2026 unter «Infrastruktur» mit den Reitern «Pläne» und «Racks»; die frühere Adresse leitet weiter.
  await page.goto(`${BASE}/plans`);
  await page.waitForURL(/\/infrastructure\/plans$/);
  await page.locator('.plans-page h1', { hasText: 'Infrastruktur' }).waitFor();
  if (!(await page.locator('.header .tab', { hasText: 'Infrastruktur' }).count())) throw new Error('Menüpunkt «Infrastruktur» fehlt');
  if ((await page.locator('.infra-tab.active').innerText()).trim() !== 'Pläne') throw new Error('Reiter «Pläne» nicht aktiv');
  if (!(await page.locator('.infra-tab', { hasText: 'Racks' }).count())) throw new Error('Reiter «Racks» fehlt');
  const dialog = page.locator('.dialog');
  const addNode = async (button, name) => {
    await button.click();
    await dialog.locator('#plan-node-name').fill(name);
    await dialog.getByRole('button', { name: 'Hinzufügen' }).click();
    await dialog.waitFor({ state: 'detached' });
  };
  const tree = page.locator('.plan-tree');
  // Die Knöpfe eines Eintrags erscheinen beim Darüberfahren (die Namen behalten so ihren Platz)
  const action = async (node, name) => {
    await node.hover();
    return node.getByRole('button', { name, exact: true });
  };
  await addNode(tree.getByRole('button', { name: '+ Standort' }), 'Hauptsitz');
  await addNode(await action(tree.locator('.node.site', { hasText: 'Hauptsitz' }), 'Gebäude hinzufügen'), 'Gebäude A');
  const siteName = (await tree.locator('.node.site .node-label').first().innerText()).trim();
  if (siteName !== 'Hauptsitz') throw new Error(`Name des Standorts gekürzt: ${siteName}`);
  // Neues Stockwerk: Name vorgeschlagen («EG»), danach «1. OG» zuoberst
  const building = tree.locator('.node.building', { hasText: 'Gebäude A' });
  await (await action(building, 'Stockwerk hinzufügen')).click();
  if ((await dialog.locator('#plan-node-name').inputValue()) !== 'EG') throw new Error('Name «EG» nicht vorgeschlagen');
  await dialog.getByRole('button', { name: 'Hinzufügen' }).click();
  await dialog.waitFor({ state: 'detached' });
  await (await action(building, 'Stockwerk hinzufügen')).click();
  if ((await dialog.locator('#plan-node-name').inputValue()) !== '1. OG') throw new Error('Name «1. OG» nicht vorgeschlagen');
  await dialog.getByRole('button', { name: 'Hinzufügen' }).click();
  await dialog.waitFor({ state: 'detached' });
  const floorNames = (await tree.locator('.node.floor .node-label').allInnerTexts()).map((t) => t.trim());
  if (floorNames.join('|') !== '1. OG|EG') throw new Error(`Reihenfolge der Stockwerke: ${floorNames.join(', ')}`);
  await page.locator('.crumbs', { hasText: 'Hauptsitz · Gebäude A · 1. OG' }).waitFor();

  // Bearbeiten: zuerst der Umriss, dann eine Fläche (Rechteck ziehen), Namen eintippen, speichern
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  // Ohne Änderung noch nichts ungespeichert
  await page.locator('.tools').waitFor();
  if (await page.locator('.unsaved').count()) throw new Error('Gleich nach «Bearbeiten» schon «Ungespeicherte Änderungen»');
  const tool = (name) => page.locator('.tools').getByRole('button', { name, exact: true });
  if (!(await tool('Wand').isDisabled())) throw new Error('«Wand» ohne Umriss nicht gesperrt');
  const stage = page.locator('.stage svg').first();
  // Lage der Zeichenfläche jedes Mal neu messen (Fehlermeldungen über ihr können sie verschieben)
  const at = async (x, y) => {
    const box = await stage.boundingBox();
    return [box.x + box.width * x, box.y + box.height * y];
  };
  const drawRect = async (x1, y1, x2, y2) => {
    await page.mouse.move(...(await at(x1, y1)));
    await page.mouse.down();
    await page.mouse.move(...(await at((x1 + x2) / 2, (y1 + y2) / 2)), { steps: 4 });
    await page.mouse.move(...(await at(x2, y2)), { steps: 4 });
    await page.mouse.up();
  };
  const toast = (text) => page.locator('.toast', { hasText: text }).last().waitFor();
  await tool('Umriss').click();
  await drawRect(0.08, 0.1, 0.75, 0.9);
  await page.locator('.details h2', { hasText: 'Umriss' }).waitFor();
  await tool('Fläche').click();
  await drawRect(0.15, 0.15, 0.4, 0.45);
  await page.locator('#plan-area-name').waitFor();
  if (!(await page.locator('#plan-area-name').evaluate((el) => el === document.activeElement))) throw new Error('Name der neuen Fläche nicht im Fokus');
  if ((await page.locator('#plan-area-kind').inputValue()) !== 'room') throw new Error('Neue Fläche ist kein Raum');
  await page.locator('#plan-area-name').fill('Sitzungszimmer Säntis');
  await page.locator('#plan-area-description').fill('Beamer, 12 Plätze');
  await page.locator('.unsaved', { hasText: 'Ungespeicherte Änderungen' }).waitFor();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await toast('Gespeichert');
  await tree.locator('.node.floor', { hasText: '1. OG' }).locator('.count', { hasText: '1 Raum' }).waitFor();

  // Doppelter Name im Stockwerk: Speichern geht nicht
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await tool('Fläche').click();
  await drawRect(0.5, 0.15, 0.7, 0.45);
  await page.locator('#plan-area-name').fill('sitzungszimmer säntis');
  await page.locator('.details .error-text', { hasText: 'Diesen Namen gibt es in diesem Stockwerk schon' }).waitFor();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.locator('.save-error', { hasText: 'doppelt' }).waitFor();
  await page.locator('#plan-area-name').fill('Sitzungszimmer Pilatus');

  // Gang über den Umriss hinaus: der Umriss wächst mit; ganz ausserhalb geht nicht
  const outlineCorners = async () => ((await page.locator('.stage polygon.outline').getAttribute('points')) ?? '').trim().split(/\s+/).length;
  if ((await outlineCorners()) !== 4) throw new Error('Umriss kein Rechteck');
  await tool('Fläche').click();
  await page.locator('.options select').selectOption('corridor');
  await drawRect(0.6, 0.55, 0.92, 0.7);
  await page.locator('.stage polygon.area.k-corridor').waitFor();
  if ((await outlineCorners()) < 6) throw new Error(`Umriss nicht gewachsen: ${await outlineCorners()} Ecken`);
  if (await page.locator('#plan-area-name').inputValue()) throw new Error('Gang hat einen Namen');
  await tool('Fläche').click();
  await drawRect(0.8, 0.74, 0.92, 0.84);
  await toast('muss den Umriss berühren');
  if ((await page.locator('.stage polygon.area').count()) !== 3) throw new Error('Fläche ausserhalb angelegt');

  // Wände entlang der Fläche, Türen in der Wand, Rack, Säule
  await tool('Auswählen').click();
  await page.mouse.click(...(await at(0.27, 0.3)));
  await page.locator('#plan-area-name').waitFor();
  if ((await page.locator('#plan-area-name').inputValue()) !== 'Sitzungszimmer Säntis') throw new Error('Säntis nicht gewählt');
  await page.getByLabel('Lage der Wände entlang der Fläche').selectOption('inside');
  await page.getByRole('button', { name: 'Wände entlang der Fläche' }).click();
  await toast('4 Wände angelegt');
  await tool('Tür').click();
  await page.mouse.move(...(await at(0.27, 0.45)));
  await page.locator('.stage .opening.preview').waitFor({ state: 'attached' });
  await page.mouse.click(...(await at(0.27, 0.45)));
  await page.locator('.details h2', { hasText: 'Tür' }).waitFor();
  await page.getByRole('button', { name: 'Aufschlag wechseln' }).click();
  // Zweiflüglige Tür mit ungleichen Flügeln (90 + 40 cm) in der rechten Wand von Säntis
  await tool('Tür').click();
  await page.locator('.options').getByRole('button', { name: 'Zweiflüglig', exact: true }).click();
  await page.getByLabel('Breite des ersten Flügels in cm').fill('90');
  await page.getByLabel('Breite des zweiten Flügels in cm').fill('40');
  await page.mouse.move(...(await at(0.4, 0.3)));
  await page.locator('.stage .opening.preview').waitFor({ state: 'attached' });
  await page.mouse.click(...(await at(0.4, 0.3)));
  await page.locator('.details h2', { hasText: 'Zweiflüglige Tür' }).waitFor();
  if ((await page.locator('#plan-opening-leaf1').inputValue()) !== '90' || (await page.locator('#plan-opening-leaf2').inputValue()) !== '40') {
    throw new Error('Flügel nicht 90 + 40 cm');
  }
  const radii = await page.locator('.stage .opening.selected path.swing').evaluateAll((paths) => paths.map((p) => p.getAttribute('d').split(' ')[4]));
  if (radii.join(',') !== '0.9,0.4') throw new Error(`Bögen der Flügel: ${radii.join(', ')}`);
  await page.getByRole('button', { name: 'Flügel tauschen' }).click();
  if ((await page.locator('#plan-opening-leaf1').inputValue()) !== '40') throw new Error('Flügel nicht getauscht');

  // Fenster gibt es nicht mehr (Entscheid vom 04.12.2026)
  if (await tool('Fenster').count()) throw new Error('Werkzeug «Fenster» noch da');
  // Rack im Sitzungszimmer Pilatus: Name vorgeschlagen, Angaben rechts, 90° drehen; Vorderseite und Luftstrom gezeichnet
  await tool('Rack').click();
  await page.mouse.move(...(await at(0.6, 0.3)));
  await page.locator('.stage rect.ghost').waitFor({ state: 'attached' });
  await page.mouse.click(...(await at(0.6, 0.3)));
  await page.locator('.details h2', { hasText: 'Rack' }).waitFor();
  // Kein vorgegebener Name: das Feld ist leer und hat den Fokus
  if ((await page.locator('#plan-rack-name').inputValue()) !== '') throw new Error('Rack hat einen vorgegebenen Namen');
  await page.waitForFunction(() => document.activeElement?.id === 'plan-rack-name');
  await page.locator('.details .error-text', { hasText: 'Ein Rack braucht einen Namen' }).waitFor();
  await page.locator('#plan-rack-name').fill('Core');
  if ((await page.locator('#plan-rack-mounting').inputValue()) !== 'floor') throw new Error('Rack nicht bodenstehend');
  await page.locator('#plan-rack-mounting').selectOption('wall');
  await page.locator('#plan-rack-units').fill('24');
  await page.locator('#plan-rack-airflow').selectOption('leftToRight');
  // Seiten (Entscheid vom 08.12.2026): Vorgabe vorne und hinten Tür, links und rechts Wand
  const sideValues = () => Promise.all(['front', 'back', 'left', 'right'].map((s) => page.locator(`#plan-rack-${s}-side`).inputValue()));
  if ((await sideValues()).join() !== 'single,single,wall,wall') throw new Error(`Seiten: ${await sideValues()}`);
  // Vorne einflüglig mit Anschlag links, hinten zweiflüglig, links offen, rechts einflüglig
  await page.getByLabel('Anschlag der Tür vorne').selectOption('left');
  await page.locator('#plan-rack-back-side').selectOption('double');
  await page.locator('#plan-rack-left-side').selectOption('open');
  await page.locator('#plan-rack-right-side').selectOption('single');
  if ((await page.locator('.stage g.rack.selected .rack-door').count()) !== 4 || (await page.locator('.stage g.rack.selected .rack-swing').count()) !== 4) {
    throw new Error('Türen des Racks nicht gezeichnet');
  }
  await page.locator('[data-field="plan-rack-inner-width"]').fill('700');
  await page.locator('.details .error-text', { hasText: 'Breite innen grösser als aussen' }).waitFor();
  await page.locator('[data-field="plan-rack-inner-width"]').fill('');
  await page.getByRole('button', { name: '90° drehen' }).click();
  if ((await page.locator('#plan-rack-rotation').inputValue()) !== '90') throw new Error('Rack nicht gedreht');
  if (!(await page.locator('.details .facts', { hasText: 'Sitzungszimmer Pilatus' }).count())) throw new Error('Raum des Racks fehlt');
  for (const part of ['.rack-front', '.rack-flow-tip']) {
    if (!(await page.locator(`.stage g.rack.selected ${part}`).count())) throw new Error(`Rack ohne ${part}`);
  }
  // Gedreht: das Rack ist breiter als tief (1000 × 600 mm)
  const rackBox = await page.locator('.stage g.rack .rack-body').boundingBox();
  if (!(rackBox.width > rackBox.height * 1.4)) throw new Error(`Rack nicht gedreht gezeichnet: ${JSON.stringify(rackBox)}`);
  await tool('Säule').click();
  await page.locator('.options').getByRole('button', { name: 'Rund', exact: true }).click();
  await page.mouse.click(...(await at(0.55, 0.8)));
  await page.locator('.details h2', { hasText: 'Säule' }).waitFor();
  if ((await page.locator('#plan-pillar-width').inputValue()) !== '30') throw new Error('Säule nicht 30 cm');

  // Eckige Säule dockt an die Aussenseite der Wand von Säntis; die Stelle wird angezeigt
  await page.locator('.options').getByRole('button', { name: 'Eckig', exact: true }).click();
  await page.mouse.move(...(await at(0.14, 0.3)));
  await page.locator('.stage .snap-hint line').first().waitFor({ state: 'attached' });
  await page.mouse.click(...(await at(0.14, 0.3)));
  const gap = await page.evaluate(() => {
    const pillar = [...document.querySelectorAll('.stage g.pillar')].at(-1).getBoundingClientRect();
    const walls = [...document.querySelectorAll('.stage polygon.wall')].map((w) => w.getBoundingClientRect());
    return Math.min(...walls.filter((w) => w.top <= pillar.bottom && w.bottom >= pillar.top).map((w) => Math.abs(w.left - pillar.right)));
  });
  if (!(gap < 1.5)) throw new Error(`Säule nicht an die Wand angedockt: ${gap} px Abstand`);

  // Rückgängig und Wiederholen: Knöpfe und Tasten
  const pillarCount = () => page.locator('.stage g.pillar').count();
  const pillarsBefore = await pillarCount();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  if ((await pillarCount()) !== pillarsBefore - 1) throw new Error('Rückgängig nimmt die Säule nicht weg');
  await page.getByRole('button', { name: 'Wiederholen' }).click();
  if ((await pillarCount()) !== pillarsBefore) throw new Error('Wiederholen bringt die Säule nicht zurück');
  await page.keyboard.press('Control+z');
  if ((await pillarCount()) !== pillarsBefore - 1) throw new Error('Ctrl+Z nimmt die Säule nicht weg');
  await page.keyboard.press('Control+y');
  if ((await pillarCount()) !== pillarsBefore) throw new Error('Ctrl+Y bringt die Säule nicht zurück');

  // Raster: 5 cm, nah herangezoomt 1 cm
  const gridInfo = page.locator('.stage .grid-info');
  if (!(await gridInfo.innerText()).includes('Raster 5 cm')) throw new Error(`Raster: ${await gridInfo.innerText()}`);
  const zoomIn = page.getByRole('button', { name: 'Vergrössern' });
  const zoomOut = page.getByRole('button', { name: 'Verkleinern' });
  for (let i = 0; i < 8; i++) await zoomIn.click();
  if (!(await gridInfo.innerText()).includes('Raster 1 cm')) throw new Error(`Raster nah: ${await gridInfo.innerText()}`);
  for (let i = 0; i < 8; i++) await zoomOut.click();

  // Wände Stück für Stück: jeder Klick eine Wand, Eingabetaste beendet; die neuen Wände sind gewählt
  await tool('Wand').click();
  await page.locator('.options input[aria-label="Dicke der Wand in cm"]').fill('20');
  // Leicht schief geklickt: die Wände rasten senkrecht bzw. rechtwinklig zur vorherigen ein
  for (const [x, y] of [[0.45, 0.6], [0.452, 0.85], [0.6, 0.845]]) await page.mouse.click(...(await at(x, y)));
  await page.keyboard.press('Enter');
  await page.locator('.details h2', { hasText: '2 Wände' }).waitFor();
  await page.locator('#plan-walls-thickness').fill('12');
  await tool('Auswählen').click();
  await page.mouse.click(...(await at(0.45, 0.7)));
  await page.locator('.details h2').filter({ hasText: /^Wand$/ }).waitFor();
  if ((await page.locator('#plan-wall-thickness').inputValue()) !== '12') throw new Error('Dicke nicht für beide Wände gesetzt');
  await page.locator('#plan-wall-align').selectOption('flush');
  await page.getByRole('button', { name: 'Seite wechseln' }).click();
  // Shift+Klick: zweite Wand dazu
  await page.keyboard.down('Shift');
  await page.mouse.click(...(await at(0.53, 0.85)));
  await page.keyboard.up('Shift');
  await page.locator('.details h2', { hasText: '2 Wände' }).waitFor();
  await page.keyboard.press('Escape');
  const chainBoxes = await page.evaluate(() =>
    [...document.querySelectorAll('.stage polygon.wall')].slice(-2).map((w) => {
      const b = w.getBBox();
      return [Number(b.width.toFixed(3)), Number(b.height.toFixed(3))];
    }),
  );
  if (Math.abs(chainBoxes[0][0] - 0.12) > 0.002 || Math.abs(chainBoxes[1][1] - 0.12) > 0.002) {
    throw new Error(`Wände nicht rechtwinklig eingerastet: ${JSON.stringify(chainBoxes)}`);
  }
  // Wände deckend: wo sie übereinander liegen, wird es nicht dunkler
  const wallFill = await page.locator('.stage polygon.wall').first().evaluate((el) => getComputedStyle(el).fill);
  if (/\/\s*0?\.\d|rgba\(/.test(wallFill)) throw new Error(`Wände durchsichtig: ${wallFill}`);

  // Umriss kleiner ziehen, bis etwas ausserhalb läge: springt zurück
  await tool('Umriss').click();
  await page.locator('.details h2', { hasText: 'Umriss' }).waitFor();
  const corner = await page.locator('.stage circle.handle').first().boundingBox();
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
  await page.mouse.down();
  await page.mouse.move(...(await at(0.45, 0.5)), { steps: 6 });
  if (!(await page.locator('.stage polygon.outline.invalid').count())) throw new Error('Umriss beim Ziehen nicht als ungültig markiert');
  await page.mouse.up();
  await toast('Der Umriss muss alles im Stockwerk umschliessen');
  if ((await outlineCorners()) < 6) throw new Error('Umriss nicht zurückgesprungen');

  // Ecken einer Fläche: Kantenmitte ziehen fügt eine ein, Doppelklick entfernt sie wieder
  await tool('Auswählen').click();
  // Lage des Gangs messen (der Ausschnitt hat sich seit dem Zeichnen verschoben)
  const gang = await page.locator('.stage polygon.area.k-corridor').boundingBox();
  await page.mouse.click(gang.x + gang.width * 0.6, gang.y + gang.height / 2);
  await page.locator('.stage polygon.area.k-corridor.selected').waitFor();
  const corridorCorners = async () => ((await page.locator('.stage polygon.area.k-corridor').getAttribute('points')) ?? '').trim().split(/\s+/).length;
  const cornersBefore = await corridorCorners();
  const nearest = async (selector, [x, y]) => {
    const boxes = await page.locator(selector).evaluateAll((els) =>
      els.map((el) => {
        const b = el.getBoundingClientRect();
        return [b.x + b.width / 2, b.y + b.height / 2];
      }),
    );
    return boxes.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0];
  };
  // Mitte der oberen Kante ein Stück nach innen ziehen
  const mid = await nearest('.stage circle.mid-handle', [gang.x + gang.width / 2, gang.y]);
  const drop = [mid[0], gang.y + gang.height * 0.4];
  await page.mouse.move(...mid);
  await page.mouse.down();
  await page.mouse.move(...drop, { steps: 6 });
  await page.mouse.up();
  if ((await corridorCorners()) !== cornersBefore + 1) throw new Error(`Kantenmitte fügt keine Ecke ein: ${await corridorCorners()} Ecken`);
  await page.mouse.dblclick(...(await nearest('.stage circle.handle', drop)));
  if ((await corridorCorners()) !== cornersBefore) throw new Error(`Doppelklick entfernt die Ecke nicht: ${await corridorCorners()} Ecken`);
  // Wieder den Umriss wählen wie vor diesem Schritt
  await tool('Umriss').click();
  await page.locator('.details h2', { hasText: 'Umriss' }).waitFor();

  await page.getByRole('button', { name: 'Speichern' }).click();
  await toast('Gespeichert');
  await tree.locator('.node.floor', { hasText: '1. OG' }).locator('.count', { hasText: '2 Räume' }).waitFor();
  await page.getByRole('button', { name: '← Zum Stockwerk' }).click();
  const facts = await page.locator('.details .facts').innerText();
  for (const text of ['Umriss', 'Räume', 'Gang/Flur', '6 Wände', '2 Türen', '2 Säulen', '1 Rack']) {
    if (!facts.includes(text)) throw new Error(`Angaben ohne «${text}»: ${facts}`);
  }
  await shot('137-plaene-bauteile');

  // Räume im Baum unter dem Stockwerk, zu Beginn zugeklappt; ein Klick zeigt den Raum im Plan
  if (await tree.locator('.node.room').count()) throw new Error('Räume im Baum nicht zugeklappt');
  await tree.getByRole('button', { name: 'Räume von 1. OG aufklappen' }).click();
  const roomNames = (await tree.locator('.node.room .node-label').allInnerTexts()).map((t) => t.trim());
  if (roomNames.join('|') !== 'Sitzungszimmer Pilatus|Sitzungszimmer Säntis') throw new Error(`Räume im Baum: ${roomNames.join(', ')}`);
  await tree.locator('.node.room').getByRole('button', { name: 'Sitzungszimmer Säntis', exact: true }).click();
  await page.locator('.details h2', { hasText: 'Sitzungszimmer Säntis' }).waitFor();
  await tree.locator('.node.room.active', { hasText: 'Sitzungszimmer Säntis' }).waitFor();
  // Der Raum füllt die Ansicht fast (Wunsch vom 08.12.2026), nur ein schmaler Rand bleibt
  {
    const stage = await page.locator('.stage svg').first().boundingBox();
    const room = await page.locator('.stage .area.selected').first().boundingBox();
    const share = Math.max(room.width / stage.width, room.height / stage.height);
    if (share < 0.65) throw new Error(`Raum füllt nur ${Math.round(share * 100)} % der Ansicht`);
  }
  // Dunkles Schema: Die Seite selbst bleibt dunkel (früher kehrte ein Filter für den hinterlegten Plan die ganze Seite um)
  {
    const before = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
    const filter = await page.evaluate(() => getComputedStyle(document.documentElement).filter);
    if (filter !== 'none') throw new Error(`Infrastruktur im dunklen Schema mit Filter auf der Seite: ${filter}`);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if (bg !== 'rgb(18, 21, 27)') throw new Error(`Infrastruktur im dunklen Schema: Hintergrund ${bg}`);
    await shot('143-infrastruktur-dunkel');
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), before);
  }
  // Rack beim Ansehen: anklicken zeigt die Angaben
  await page.getByRole('button', { name: 'Ganzes Stockwerk zeigen' }).click();
  // In die Mitte des Korpus klicken (dort liegt der Name): mit Türen an mehreren Seiten liegt die Mitte der ganzen Gruppe daneben
  const body = await page.locator('.stage g.rack .rack-body').boundingBox();
  await page.mouse.click(body.x + body.width / 2, body.y + body.height / 2);
  await page.locator('.details h2', { hasText: 'Core' }).waitFor();
  const rackFacts = await page.locator('.details .facts').innerText();
  for (const text of [
    'Sitzungszimmer Pilatus',
    'Wandmontage',
    '24 HE',
    'HE 1 unten',
    '600 × 1000 × 2000 mm',
    'Links → rechts',
    'Tür einflüglig, Anschlag links',
    'Tür zweiflüglig',
    'Offen',
    'Tür einflüglig, Anschlag rechts',
  ]) {
    if (!rackFacts.includes(text)) throw new Error(`Angaben des Racks ohne «${text}»: ${rackFacts}`);
  }
  if (!(await page.getByRole('link', { name: 'In der Liste der Racks' }).count())) throw new Error('Verweis auf die Liste der Racks fehlt');
  await shot('138-plaene-rack-raeume');

  // Ebenen: Bauteile ausblenden
  await page.locator('.layers summary').click();
  await page.locator('.layers-menu').getByLabel('Bauteile').uncheck();
  if (await page.locator('.stage .wall').count()) throw new Error('Wände trotz ausgeblendeter Bauteile');
  await page.locator('.layers-menu').getByLabel('Bauteile').check();
  await page.locator('.layers summary').click();

  // Ebenen gelten für alle: im Bearbeiten umschalten und speichern, nach dem Neuladen ebenso
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.locator('.layers summary').click();
  await page.locator('.layers-menu').getByLabel('Flächen').uncheck();
  await page.locator('.layers summary').click();
  await page.locator('.unsaved', { hasText: 'Ungespeicherte Änderungen' }).waitFor();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await toast('Gespeichert');
  await page.reload();
  await page.locator('.stage polygon.outline').waitFor();
  if (await page.locator('.stage polygon.area').count()) throw new Error('Ebene «Flächen» nicht für alle gespeichert');
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.locator('.layers summary').click();
  await page.locator('.layers-menu').getByLabel('Flächen').check();
  await page.locator('.layers summary').click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.locator('.stage polygon.area').first().waitFor();
  // «Ganzes Stockwerk zeigen»: der Umriss füllt die Ansicht (der Plan im Hintergrund kommt erst unten dazu)
  await page.getByRole('button', { name: 'Ganzes Stockwerk zeigen' }).click();

  // Plan aus einem PDF mit zwei Seiten: Seite wählen, Massstab setzen
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.locator('#plan-file').setInputFiles({ name: 'Grundriss.pdf', mimeType: 'application/pdf', buffer: makePdf(2) });
  await dialog.locator('.page img').nth(1).waitFor({ timeout: 30000 });
  await shot('130-plan-pdf-seite');
  await dialog.locator('.page').nth(1).click();
  await dialog.getByRole('button', { name: 'Seite 2 übernehmen' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.locator('.stage image.plan-image').waitFor({ state: 'attached' });
  await page.locator('.plan-status', { hasText: 'Massstab noch nicht gesetzt' }).waitFor();
  if (!(await page.getByRole('button', { name: 'Massstab setzen', pressed: true }).count())) throw new Error('«Massstab setzen» nicht gewählt');
  await page.mouse.click(...(await at(0.2, 0.8)));
  await page.mouse.click(...(await at(0.6, 0.8)));
  await page.locator('#plan-scale-real').fill('12,5');
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  await toast('Massstab gesetzt: 12,50 m');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await toast('Gespeichert');
  // Mit dem Plan im Hintergrund: «Ganzes Stockwerk zeigen» richtet sich nach dem Umriss
  await page.getByRole('button', { name: 'Ganzes Stockwerk zeigen' }).click();
  const fill = await page.evaluate(() => {
    const stage = document.querySelector('.stage svg').getBoundingClientRect();
    const outline = document.querySelector('.stage polygon.outline').getBoundingClientRect();
    return Math.max(outline.width / stage.width, outline.height / stage.height);
  });
  if (!(fill > 0.7)) throw new Error(`Umriss füllt nur ${Math.round(fill * 100)} % der Ansicht`);
  await shot('131-plaene');

  // Suchen, auswählen, messen
  await page.locator('.sidebar input[type="search"]').fill('säntis');
  await page.locator('.results .result', { hasText: 'Sitzungszimmer Säntis' }).click();
  await page.locator('.details h2', { hasText: 'Sitzungszimmer Säntis' }).waitFor();
  if (!(await page.locator('.details', { hasText: 'Beamer, 12 Plätze' }).count())) throw new Error('Beschreibung fehlt');
  await page.getByRole('button', { name: 'Messen', exact: true }).click();
  await page.mouse.click(...(await at(0.2, 0.6)));
  await page.mouse.click(...(await at(0.5, 0.6)));
  await page.locator('.measure-text').waitFor();
  await shot('132-plaene-suchen-messen');

  // Druck: A4 quer im Massstab
  await page.emulateMedia({ media: 'print' });
  const sheet = page.locator('.plan-print-root');
  await sheet.waitFor({ state: 'visible' });
  const foot = await sheet.locator('.sheet-foot').innerText();
  if (!/Massstab 1:\d+ auf A4 quer/.test(foot)) throw new Error(`Druck: ${foot}`);
  if (await page.locator('.header').isVisible()) throw new Error('Kopfzeile im Druck sichtbar');
  // Weisser Hintergrund (kein grauer Rest unter dem Blatt)
  const printBg = await page.evaluate(() => [getComputedStyle(document.documentElement).backgroundColor, getComputedStyle(document.body).backgroundColor]);
  if (printBg.some((c) => c !== 'rgb(255, 255, 255)')) throw new Error(`Hintergrund im Druck: ${printBg.join(', ')}`);
  await page.screenshot({ path: `${OUT}/133-plaene-druck.png` });
  console.log('Bild 133-plaene-druck');
  await page.emulateMedia({ media: 'screen' });

  // Ungespeicherte Änderungen beim Wechsel des Stockwerks: Rückfrage
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByRole('button', { name: 'Beschriftung', exact: true }).click();
  await page.mouse.click(...(await at(0.3, 0.6)));
  await page.locator('#plan-label-text').waitFor();
  await tree.locator('.node.floor', { hasText: 'EG' }).getByRole('button', { name: 'EG', exact: true }).click();
  await dialog.locator('.leave-text', { hasText: 'ungespeicherte Änderungen' }).waitFor();
  await dialog.getByRole('button', { name: 'Verwerfen' }).click();
  await page.locator('.crumbs', { hasText: 'Hauptsitz · Gebäude A · EG' }).waitFor();

  // Löschen fragt nach und nennt, was wegfällt
  await (await action(building, 'Gebäude A löschen')).click();
  const deleteText = await dialog.locator('.delete-text').innerText();
  if (!deleteText.includes('2 Stockwerke, 2 Räume')) throw new Error(`Rückfrage beim Löschen: ${deleteText}`);
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();

  // IT mit dem Recht «Infrastruktur ansehen»: ansehen ja, ändern nein (Pläne und Racks)
  const permissions = (await api('GET', '/settings/permissions')).data;
  const ivan = (await api('GET', '/admin/users')).data.find((u) => u.email.startsWith('ivan-'));
  await api('PUT', '/settings/permissions', { it: [...permissions.it.filter((p) => p !== 'plansView' && p !== 'plansEdit'), 'plansView'] });
  try {
    await api('POST', '/auth/logout');
    await login(ivan.email, 'geheim-geheim');
    await page.goto(`${BASE}/infrastructure/plans`);
    await page.locator('.plan-tree .node.floor').first().waitFor();
    if (await page.getByRole('button', { name: 'Bearbeiten' }).count()) throw new Error('IT kann bearbeiten');
    if (await page.locator('.plan-tree .node-action').count()) throw new Error('IT sieht Aktionen im Baum');
    if (!(await page.getByRole('button', { name: 'Drucken' }).count())) throw new Error('IT kann nicht drucken');
    await shot('134-plaene-it');
    await page.locator('.infra-tab', { hasText: 'Racks' }).click();
    await page.locator('tr[data-rack]', { hasText: 'Core' }).waitFor();
    if (await page.getByRole('button', { name: '+ Rack' }).count()) throw new Error('IT kann Racks anlegen');
    await page.locator('tr[data-rack]', { hasText: 'Core' }).click();
    await page.locator('.dialog .head h2', { hasText: 'Core' }).waitFor();
    if (await page.locator('.dialog').getByRole('button', { name: 'Bearbeiten' }).count()) throw new Error('IT kann Racks bearbeiten');
    await page.locator('.dialog').getByRole('button', { name: 'Schliessen' }).click();
  } finally {
    await api('POST', '/auth/logout');
    await login('ada@test.local', 'geheim-geheim');
    await api('PUT', '/settings/permissions', permissions);
  }
});

await step('racks', async () => {
  // Liste der Racks (Entscheid vom 04.12.2026): Ort mit Raum; anlegen und ändern auch hier, neue stehen im Plan unter
  // «Noch zu platzieren»; «Im Plan zeigen»
  const toast = (text) => page.locator('.toast', { hasText: text }).last().waitFor();
  await page.goto(`${BASE}/infrastructure/plans`);
  await page.locator('.infra-tab', { hasText: 'Racks' }).click();
  await page.waitForURL(/\/infrastructure\/racks$/);
  const core = page.locator('tr[data-rack]', { hasText: 'Core' });
  await core.waitFor();
  const coreText = await core.innerText();
  for (const text of ['Wandmontage', '24', 'Hauptsitz · Gebäude A · 1. OG · Sitzungszimmer Pilatus']) {
    if (!coreText.includes(text)) throw new Error(`Zeile ohne «${text}»: ${coreText}`);
  }
  // Anlegen: Standort und Gebäude vorgewählt (es gibt nur je eines), Stockwerk wählen; doppelter Name gemeldet
  const dialog = page.locator('.dialog');
  await page.getByRole('button', { name: '+ Rack' }).click();
  await dialog.locator('.head h2', { hasText: 'Rack anlegen' }).waitFor();
  await dialog.getByLabel('Stockwerk des Racks').selectOption({ label: '1. OG' });
  await dialog.locator('#rack-form-name').fill('core');
  await dialog.locator('.error-text', { hasText: 'Dieses Rack gibt es im Stockwerk schon' }).waitFor();
  await dialog.locator('#rack-form-name').fill('Server 1');
  await dialog.locator('#rack-form-units').fill('47');
  await dialog.locator('[data-field="rack-form-outer-depth"]').fill('1200');
  await dialog.locator('#rack-form-weight').fill('120');
  await dialog.locator('#rack-form-max-weight').fill('1000');
  await shot('139-racks-anlegen');
  await dialog.getByRole('button', { name: 'Anlegen' }).click();
  await toast('Rack «Server 1» angelegt');
  await dialog.locator('.head h2', { hasText: 'Server 1' }).waitFor();
  const facts = await dialog.locator('.facts').innerText();
  for (const text of ['Bodenstehend', '47 HE', '600 × 1200 × 2000 mm', 'Eigengewicht', '120 kg', '1000 kg', 'Vorne → hinten']) {
    if (!facts.includes(text)) throw new Error(`Angaben ohne «${text}»: ${facts}`);
  }
  await dialog.locator('.detail', { hasText: 'Hauptsitz · Gebäude A · 1. OG · noch nicht platziert' }).waitFor();
  // Bearbeiten: in ein anderes Stockwerk (auch ohne Umriss), dann zurück und Beschreibung ändern
  await dialog.getByRole('button', { name: 'Bearbeiten' }).click();
  await dialog.locator('.head h2', { hasText: 'Rack bearbeiten' }).waitFor();
  await dialog.getByLabel('Stockwerk des Racks').selectOption({ label: 'EG' });
  await dialog.locator('.hint', { hasText: 'Im anderen Stockwerk kommt das Rack wieder unter «Noch zu platzieren»' }).waitFor();
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await dialog.locator('.detail', { hasText: 'Hauptsitz · Gebäude A · EG · noch nicht platziert' }).waitFor();
  await dialog.getByRole('button', { name: 'Bearbeiten' }).click();
  await dialog.getByLabel('Stockwerk des Racks').selectOption({ label: '1. OG' });
  await dialog.locator('#rack-form-description').fill('Virtualisierung');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await toast('Gespeichert');
  await dialog.locator('.detail', { hasText: 'Virtualisierung' }).waitFor();
  await dialog.getByRole('button', { name: 'Schliessen' }).click();
  // Suche und Filter
  const rows = page.locator('tr[data-rack]');
  await page.locator('.filters input[type="search"]').fill('virtual');
  await page.locator('.count', { hasText: '1 von 2 Racks' }).waitFor();
  if ((await rows.count()) !== 1) throw new Error('Suche nach der Beschreibung');
  await page.locator('.filters input[type="search"]').fill('');
  await page.getByLabel('Standort', { exact: true }).selectOption({ label: 'Hauptsitz' });
  await page.getByLabel('Gebäude', { exact: true }).selectOption({ label: 'Gebäude A' });
  await page.getByLabel('Stockwerk', { exact: true }).selectOption({ label: 'EG' });
  await page.locator('td.none', { hasText: 'Keine Racks gefunden' }).waitFor();
  await page.getByLabel('Stockwerk', { exact: true }).selectOption({ label: '1. OG' });
  if ((await rows.count()) !== 2) throw new Error('Filter nach Stockwerk');
  await page.getByLabel('Nur noch zu platzieren').check();
  if ((await rows.count()) !== 1 || !(await rows.first().innerText()).includes('Server 1')) throw new Error('Filter «Nur noch zu platzieren»');
  await page.locator('td.unplaced', { hasText: 'noch nicht platziert' }).waitFor();
  await shot('140-racks');
  await page.getByLabel('Nur noch zu platzieren').uncheck();

  // «Im Plan zeigen» bei einem Rack ohne Lage: gewählt, rechts «noch nicht platziert»; platzieren, aus dem Plan nehmen,
  // über die Liste «Noch zu platzieren» wieder platzieren, speichern
  await page.locator('tr[data-rack]', { hasText: 'Server 1' }).click();
  await dialog.getByRole('button', { name: 'Im Plan zeigen' }).click();
  await page.waitForURL(/\/infrastructure\/plans\?floor=.+&rack=/);
  await page.locator('.details h2', { hasText: 'Server 1' }).waitFor();
  await page.locator('.details .facts', { hasText: 'noch nicht platziert' }).waitFor();
  const stage = page.locator('.stage svg').first();
  const at = async (x, y) => {
    const box = await stage.boundingBox();
    return [box.x + box.width * x, box.y + box.height * y];
  };
  const placedCount = () => page.locator('.stage g.rack').count();
  const racksBefore = await placedCount();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.locator('.details').getByRole('button', { name: 'Platzieren', exact: true }).click();
  await page.locator('.tool-hint', { hasText: 'Rack «Server 1» platzieren' }).waitFor();
  await page.mouse.move(...(await at(0.45, 0.55)));
  await page.locator('.stage rect.ghost').waitFor({ state: 'attached' });
  await page.mouse.click(...(await at(0.45, 0.55)));
  if ((await placedCount()) !== racksBefore + 1) throw new Error('Rack nicht platziert');
  await page.getByRole('button', { name: 'Aus dem Plan nehmen' }).click();
  if ((await placedCount()) !== racksBefore) throw new Error('Rack nicht aus dem Plan genommen');
  await page.getByRole('button', { name: '← Zum Stockwerk' }).click();
  const waiting = page.locator('.details .unplaced-row', { hasText: 'Server 1' });
  await waiting.waitFor();
  await shot('141-racks-noch-zu-platzieren');
  await waiting.getByRole('button', { name: 'Platzieren' }).click();
  await page.mouse.move(...(await at(0.45, 0.55)));
  await page.mouse.click(...(await at(0.45, 0.55)));
  await page.locator('.details h2', { hasText: 'Rack' }).waitFor();
  if ((await placedCount()) !== racksBefore + 1) throw new Error('Rack aus der Liste nicht platziert');
  await page.getByRole('button', { name: 'Speichern' }).click();
  // Fertig gespeichert, wenn wieder «Bearbeiten» da ist (eine ältere Meldung «Gespeichert» kann noch stehen)
  await page.getByRole('button', { name: 'Bearbeiten' }).waitFor();
  await page.locator('.infra-tab', { hasText: 'Racks' }).click();
  if ((await page.locator('tr[data-rack]', { hasText: 'Server 1' }).innerText()).includes('noch nicht platziert')) throw new Error('Rack in der Liste nicht platziert');

  // Löschen fragt nach
  await page.locator('tr[data-rack]', { hasText: 'Server 1' }).click();
  await dialog.getByRole('button', { name: 'Löschen', exact: true }).click();
  await dialog.locator('.confirm', { hasText: 'Rack «Server 1» löschen?' }).waitFor();
  await dialog.locator('.confirm').getByRole('button', { name: 'Löschen' }).click();
  await toast('Rack «Server 1» gelöscht');
  // Die Liste lädt nach dem Löschen neu
  await page.locator('tr[data-rack]', { hasText: 'Server 1' }).waitFor({ state: 'detached' });
  if ((await rows.count()) !== 1) throw new Error('Rack nicht gelöscht');
  // «Im Plan zeigen»: der Plan des Stockwerks mit dem gewählten Rack
  await core.click();
  await dialog.getByRole('button', { name: 'Im Plan zeigen' }).click();
  await page.waitForURL(/\/infrastructure\/plans\?floor=.+&rack=/);
  await page.locator('.details h2', { hasText: 'Core' }).waitFor();
  if (!(await page.locator('.stage g.rack.selected').count())) throw new Error('Rack im Plan nicht gewählt');
  // Nah am Rack: Türen vorne (einflüglig) und hinten (zweiflüglig) mit Bögen
  await shot('142-rack-tueren');
});

await step('modelle', async () => {
  // Hersteller und Modelle (Entscheid vom 08.12.2026): anlegen; ein Rack mit Modell übernimmt dessen Angaben (gesperrt),
  // eine Änderung am Modell gilt für seine Racks; verwendete lassen sich nicht löschen
  const toast = (text) => page.locator('.toast', { hasText: text }).last().waitFor();
  const dialog = page.locator('.dialog');
  await page.goto(`${BASE}/infrastructure/racks`);
  await page.locator('.infra-tab', { hasText: 'Hersteller' }).click();
  await page.waitForURL(/\/infrastructure\/manufacturers$/);
  await page.locator('td.none', { hasText: 'Noch keine Hersteller' }).waitFor();
  await page.getByRole('button', { name: '+ Hersteller' }).click();
  await dialog.locator('#manufacturer-name').fill('APC');
  await dialog.locator('#manufacturer-website').fill('www.apc.com');
  await dialog.locator('.error-text', { hasText: 'beginnt mit http' }).waitFor();
  await dialog.locator('#manufacturer-website').fill('https://www.apc.com');
  await dialog.locator('#manufacturer-note').fill('Lieferant: Musterhandel AG');
  await dialog.getByRole('button', { name: 'Anlegen' }).click();
  await toast('Hersteller «APC» angelegt');
  const apcRow = page.locator('tr[data-manufacturer]', { hasText: 'APC' });
  await apcRow.locator('a', { hasText: 'www.apc.com' }).waitFor();
  await shot('144-hersteller');

  // Modell anlegen: Hersteller vorgewählt (es gibt nur einen), alle technischen Angaben wie beim Rack
  await page.locator('.infra-tab', { hasText: 'Modelle' }).click();
  await page.waitForURL(/\/infrastructure\/models$/);
  await page.getByRole('button', { name: '+ Modell' }).click();
  await dialog.locator('.head h2', { hasText: 'Modell anlegen' }).waitFor();
  if ((await dialog.locator('#model-form-manufacturer option:checked').innerText()).trim() !== 'APC') throw new Error('Hersteller nicht vorgewählt');
  await dialog.locator('#model-form-name').fill('NetShelter SX 42U');
  await dialog.locator('#model-form-article').fill('AR3100');
  await dialog.locator('[data-field="model-form-outer-depth"]').fill('1070');
  await dialog.locator('[data-field="model-form-outer-height"]').fill('1991');
  await dialog.locator('#model-form-max-weight').fill('1360');
  await dialog.locator('#model-form-weight').fill('120');
  await dialog.locator('#model-form-back-side').selectOption('double');
  await dialog.locator('#model-form-left-side').selectOption('open');
  await shot('145-modell-anlegen');
  await dialog.getByRole('button', { name: 'Anlegen' }).click();
  await toast('Modell «APC NetShelter SX 42U» angelegt');
  await dialog.locator('.head h2', { hasText: 'APC NetShelter SX 42U' }).waitFor();
  const modelFacts = await dialog.locator('.facts').innerText();
  for (const text of ['AR3100', 'Bodenstehend', '42 HE', '600 × 1070 × 1991 mm', 'Eigengewicht', '120 kg', '1360 kg', 'Tür einflüglig, Anschlag rechts', 'Tür zweiflüglig', 'Offen', 'Wand']) {
    if (!modelFacts.includes(text)) throw new Error(`Angaben des Modells ohne «${text}»: ${modelFacts}`);
  }
  await dialog.getByRole('button', { name: 'Schliessen' }).click();

  // Rack «Core» bekommt das Modell: die Angaben kommen vom Modell und sind gesperrt
  await page.locator('.infra-tab', { hasText: 'Racks' }).click();
  await page.locator('tr[data-rack]', { hasText: 'Core' }).click();
  await dialog.getByRole('button', { name: 'Bearbeiten' }).click();
  await dialog.locator('#rack-form-model').selectOption({ label: 'APC NetShelter SX 42U' });
  if (!(await dialog.locator('#rack-form-units').isDisabled())) throw new Error('Angaben trotz Modell änderbar');
  if ((await dialog.locator('#rack-form-units').inputValue()) !== '42') throw new Error('HE nicht vom Modell');
  await dialog.locator('.hint', { hasText: 'Die Angaben unten kommen vom Modell' }).waitFor();
  await shot('146-rack-mit-modell');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await toast('Gespeichert');
  const rackFacts = await dialog.locator('.facts').innerText();
  for (const text of ['APC NetShelter SX 42U', '42 HE', '600 × 1070 × 1991 mm']) {
    if (!rackFacts.includes(text)) throw new Error(`Angaben des Racks ohne «${text}»: ${rackFacts}`);
  }
  await dialog.getByRole('button', { name: 'Schliessen' }).click();
  await page.locator('tr[data-rack]', { hasText: 'Core' }).locator('td', { hasText: 'APC NetShelter SX 42U' }).waitFor();
  await page.getByLabel('Hersteller', { exact: true }).selectOption({ label: 'APC' });
  await page.locator('.count', { hasText: '1 von 1 Rack' }).waitFor();
  await shot('147-racks-modell');

  // Modell ändern: gilt sofort für das Rack; löschen geht nicht, solange es verwendet wird
  await page.locator('.infra-tab', { hasText: 'Modelle' }).click();
  const modelRow = page.locator('tr[data-model]', { hasText: 'NetShelter SX 42U' });
  if (!(await modelRow.innerText()).trim().endsWith('1')) throw new Error(`Zahl der Racks fehlt: ${await modelRow.innerText()}`);
  await modelRow.click();
  await dialog.getByRole('button', { name: 'Bearbeiten' }).click();
  await dialog.locator('.hint', { hasText: 'Änderungen gelten sofort für ein Rack mit diesem Modell' }).waitFor();
  await dialog.locator('[data-field="model-form-outer-height"]').fill('2000');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await toast('Gespeichert, gilt für ein Rack');
  await dialog.getByRole('button', { name: 'Löschen', exact: true }).click();
  await dialog.locator('.confirm', { hasText: 'noch bei einem Rack eingetragen' }).waitFor();
  await dialog.locator('.confirm').getByRole('button', { name: 'Schliessen' }).click();
  await dialog.getByRole('button', { name: 'Schliessen' }).click();
  await page.locator('.infra-tab', { hasText: 'Racks' }).click();
  await page.locator('tr[data-rack]', { hasText: 'Core' }).click();
  await dialog.locator('.facts', { hasText: '600 × 1070 × 2000 mm' }).waitFor();
  await dialog.getByRole('button', { name: 'Schliessen' }).click();
  // Hersteller mit Modell: löschen geht nicht
  await page.locator('.infra-tab', { hasText: 'Hersteller' }).click();
  await apcRow.click();
  await dialog.getByRole('button', { name: 'Löschen', exact: true }).click();
  await dialog.locator('.confirm', { hasText: 'hat noch ein Modell' }).waitFor();
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
});

await step('portal', async () => {
  const anna = (await api('GET', '/admin/users')).data.find((u) => u.email.startsWith('anna-'));
  await api('POST', '/auth/logout');
  await page.goto(`${BASE}/login`);
  await page.locator('h1.brand img[src="/logo.svg"]').waitFor();
  await shot('71-anmeldung');
  await login(anna.email, 'anna-passwort-1');
  await page.goto(`${BASE}/portal/items/PW-1`);
  await page.locator('.timeline').waitFor();
  if (!(await page.locator('.portal-header .brand img[src="/logo.svg"]').isVisible())) throw new Error('Portal: Logo fehlt');
  // Antworten mit dem Namen des Bearbeiters und seinen Initialen statt «IT» (Entscheid vom 04.11.2026)
  const heads = page.locator('.timeline .msg-head');
  const names = await heads.locator('strong').allInnerTexts();
  if (!names.includes('Ada Admin') || names.includes('IT')) throw new Error(`Portal: Antworten ohne Namen (${names.join(', ')})`);
  const adaHead = heads.filter({ has: page.getByText('Ada Admin', { exact: true }) }).first();
  if ((await adaHead.locator('.avatar').innerText()).trim() !== 'AA') throw new Error('Portal: Initialen des Bearbeiters fehlen');
  // Die Melderin sieht, wer beteiligt ist (Entscheid vom 04.11.2026)
  const involved = await page.locator('.participants').innerText();
  if (!/^Beteiligt: \S/.test(involved) || involved.includes('Du')) throw new Error(`Portal: Zeile «Beteiligt» falsch (${involved})`);
  await shot('15-portal', true);
  // Benutzermenü im Portal: Darstellung und Abmelden; «Dunkel» gilt sofort, im Konto gespeichert und danach auch auf
  // der Anmeldeseite (in diesem Browser gemerkt)
  await page.emulateMedia({ colorScheme: 'light' });
  await page.locator('.portal-header .user-btn').click();
  const group = page.getByRole('group', { name: 'Darstellung' });
  if ((await group.locator('button.active').innerText()).trim() !== 'Automatisch') throw new Error('Portal: Standard nicht Automatisch');
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/preferences') && r.request().method() === 'PUT');
  await group.getByRole('button', { name: 'Dunkel', exact: true }).click();
  if ((await saved).status() !== 200) throw new Error('Portal: Farbschema nicht gespeichert');
  if ((await theme()) !== 'dark') throw new Error('Portal: Dunkel nicht wirksam');
  await shot('81-portal-dunkel');
  await page.locator('.portal-header .menu').getByRole('button', { name: 'Abmelden' }).click();
  await page.waitForURL(/\/login/);
  await page.locator('h1.brand img').waitFor();
  if ((await theme()) !== 'dark') throw new Error('Anmeldeseite: nicht dunkel');
  await shot('82-anmeldung-dunkel');
});

await step('portal-beteiligt', async () => {
  // Beteiligte sehen die Meldung im Portal (Entscheid vom 04.11.2026): Bob wird vorübergehend an PW-1 beteiligt
  await login('ada@test.local', 'geheim-geheim');
  const bob = (await api('GET', '/admin/users')).data.find((u) => u.email.startsWith('bob-'));
  if ((await api('POST', '/items/PW-1/participants', { email: bob.email })).status !== 204) throw new Error('Bob nicht beteiligt');
  try {
    await api('POST', '/auth/logout');
    await login(bob.email, 'bob-passwort-12');
    await page.goto(`${BASE}/portal`);
    await page.getByRole('button', { name: 'Beteiligt', exact: true }).click();
    await page.waitForURL(/view=participating/);
    const card = page.locator('.item-card').filter({ hasText: 'VPN verbindet nicht' });
    await card.getByText('Gemeldet von Anna Muster').waitFor();
    await shot('106-portal-beteiligt');
    await card.click();
    await page.locator('.timeline').waitFor();
    await page.getByText('Meldung von Anna Muster').waitFor();
    const involved = await page.locator('.participants').innerText();
    if (!involved.startsWith('Beteiligt: Du')) throw new Error(`Zeile «Beteiligt» falsch (${involved})`);
    await shot('107-portal-beteiligt-meldung', true);
    await page.getByRole('link', { name: '← Meine Vorgänge' }).click();
    await page.waitForURL(/view=participating/);
  } finally {
    await api('POST', '/auth/logout');
    await login('ada@test.local', 'geheim-geheim');
    const added = (await api('GET', '/items/PW-1')).data.participants.find((p) => p.email === bob.email);
    if (added) await api('DELETE', `/items/PW-1/participants/${added.id}`);
  }
});

await browser.close();
console.log(problems.length ? `PROBLEME:\n${problems.join('\n')}` : 'Keine Probleme');
