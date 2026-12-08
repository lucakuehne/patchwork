// Smoke-Test, Bereich «Infrastruktur» (läuft über test/smoke.mjs, Entscheide vom 20.11., 04.12. und 08.12.2026): Standorte,
// Gebäude, Stockwerke; je Stockwerk Umriss, Flächen (Räume, Gänge …), Bauteile, Racks und Beschriftungen; die Liste der
// Racks; Hersteller und Modelle; ansehen mit «Infrastruktur ansehen», ändern mit «Infrastruktur bearbeiten»
import { api, assert, BASE, cookie, IVAN, loginAs, PNG, RUN, step } from './lib.mjs';

const ADA = 'ada@test.local';
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const uuid = () => crypto.randomUUID();
let siteId = '';
let buildingId = '';
let floorIds = {};

/** Inhalt eines Stockwerks speichern (multipart: «content» als JSON, dazu optional das Bild «plan») */
async function saveContent(floorId, content, { image, expect } = {}) {
  const form = new FormData();
  form.append('content', JSON.stringify(content));
  if (image) form.append('plan', new Blob([image], { type: 'image/png' }), 'plan.png');
  return api('PUT', `/plans/floors/${floorId}/content`, form, expect ? { expect } : undefined);
}
/** Gespeicherter Inhalt eines Stockwerks, wie er wieder gespeichert wird */
const editable = (floor) => ({
  outline: floor.outline,
  areas: floor.areas,
  walls: floor.walls,
  pillars: floor.pillars,
  openings: floor.openings,
  racks: floor.racks,
  labels: floor.labels,
  plan: null,
  contentUpdatedAt: floor.contentUpdatedAt,
});
/** Räume eines Stockwerks im Baum */
const treeRooms = async (floorId) =>
  (await api('GET', '/plans'))
    .flatMap((site) => site.buildings.flatMap((b) => b.floors))
    .find((fl) => fl.id === floorId)
    .rooms.map((r) => r.name);

await step('Infrastruktur: ansehen mit «Infrastruktur ansehen», ändern mit «Infrastruktur bearbeiten»; Admins immer', async () => {
  await loginAs(ADA, 'geheim-geheim');
  const before = await api('GET', '/settings/permissions');
  const base = before.it.filter((p) => p !== 'plansView' && p !== 'plansEdit');
  await api('PUT', '/settings/permissions', { it: base });
  await loginAs(IVAN, 'geheim-geheim');
  assert.ok(!(await api('GET', '/areas')).areas.includes('plans'), 'IT ohne «Pläne»');
  assert.match((await api('GET', '/plans', undefined, { expect: [403] })).message, /Infrastruktur ansehen/);
  assert.match((await api('GET', '/plans/racks', undefined, { expect: [403] })).message, /Infrastruktur ansehen/);
  assert.match((await api('GET', '/plans/rack-models', undefined, { expect: [403] })).message, /Infrastruktur ansehen/);
  assert.match((await api('GET', '/plans/manufacturers', undefined, { expect: [403] })).message, /Infrastruktur ansehen/);
  await loginAs(ADA, 'geheim-geheim');
  assert.ok((await api('GET', '/areas')).areas.includes('plans'), 'Admins immer');
  await api('PUT', '/settings/permissions', { it: [...base, 'plansView'] });
  await loginAs(IVAN, 'geheim-geheim');
  assert.ok((await api('GET', '/areas')).areas.includes('plans'));
  assert.ok(Array.isArray(await api('GET', '/plans')), 'IT sieht die Pläne');
  assert.ok(Array.isArray(await api('GET', '/plans/racks')), 'IT sieht die Racks');
  assert.match((await api('POST', '/plans/sites', { name: `Darf nicht ${RUN}` }, { expect: [403] })).message, /Infrastruktur bearbeiten/);
  assert.match((await api('POST', `/plans/floors/${uuid()}/racks`, { name: 'Darf nicht' }, { expect: [403] })).message, /Infrastruktur bearbeiten/);
  assert.match((await api('DELETE', `/plans/racks/${uuid()}`, undefined, { expect: [403] })).message, /Infrastruktur bearbeiten/);
  assert.ok(Array.isArray(await api('GET', '/plans/rack-models')), 'IT sieht die Modelle');
  assert.ok(Array.isArray(await api('GET', '/plans/manufacturers')), 'IT sieht die Hersteller');
  assert.match((await api('POST', '/plans/manufacturers', { name: 'Darf nicht' }, { expect: [403] })).message, /Infrastruktur bearbeiten/);
  assert.match((await api('PUT', `/plans/rack-models/${uuid()}`, { name: 'Darf nicht' }, { expect: [403] })).message, /Infrastruktur bearbeiten/);
  assert.match((await api('DELETE', `/plans/manufacturers/${uuid()}`, undefined, { expect: [403] })).message, /Infrastruktur bearbeiten/);
  await loginAs(ADA, 'geheim-geheim');
  await api('PUT', '/settings/permissions', before);
});

await step('Pläne: Standort, Gebäude, Stockwerke anlegen, umbenennen, umordnen; Namen eindeutig', async () => {
  siteId = (await api('POST', '/plans/sites', { name: `Hauptsitz ${RUN}` })).id;
  await api('POST', '/plans/sites', { name: `HAUPTSITZ ${RUN}` }, { expect: [409] });
  await api('POST', '/plans/sites', { name: '  ' }, { expect: [400] });
  buildingId = (await api('POST', `/plans/sites/${siteId}/buildings`, { name: 'Gebäude A' })).id;
  await api('POST', `/plans/sites/${siteId}/buildings`, { name: 'gebäude a' }, { expect: [409] });
  // Neue Stockwerke kommen zuoberst
  const eg = (await api('POST', `/plans/buildings/${buildingId}/floors`, { name: 'EG' })).id;
  const og = (await api('POST', `/plans/buildings/${buildingId}/floors`, { name: '1. OG' })).id;
  floorIds = { eg, og };
  await api('POST', `/plans/buildings/${buildingId}/floors`, { name: 'eg' }, { expect: [409] });
  const floors = () => api('GET', '/plans').then((t) => t.find((s) => s.id === siteId).buildings[0].floors.map((f) => f.name));
  assert.deepEqual(await floors(), ['1. OG', 'EG'], 'oberstes zuoberst');
  await api('PUT', `/plans/buildings/${buildingId}/floor-order`, { ids: [eg, og] });
  assert.deepEqual(await floors(), ['EG', '1. OG']);
  await api('PUT', `/plans/buildings/${buildingId}/floor-order`, { ids: [og] }, { expect: [400] });
  await api('PUT', `/plans/buildings/${buildingId}/floor-order`, { ids: [og, eg] });
  await api('PUT', `/plans/floors/${og}`, { name: '1. Obergeschoss' });
  await api('PUT', `/plans/floors/${og}`, { name: 'EG' }, { expect: [409] });
  await api('PUT', `/plans/floors/${og}`, { name: '1. OG' });
  await api('PUT', `/plans/buildings/${buildingId}`, { name: 'Gebäude Nord' });
  const floor = await api('GET', `/plans/floors/${og}`);
  assert.deepEqual([floor.name, floor.building.name, floor.site.name], ['1. OG', 'Gebäude Nord', `Hauptsitz ${RUN}`]);
  assert.deepEqual(
    [floor.outline, floor.areas, floor.walls, floor.pillars, floor.openings, floor.racks, floor.labels, floor.plan],
    [null, [], [], [], [], [], [], null],
    'neues Stockwerk leer, ohne Umriss',
  );
});

await step('Pläne: Inhalt speichern, Namen eindeutig im Stockwerk, gleichzeitiges Bearbeiten erkannt', async () => {
  const og = floorIds.og;
  let floor = await api('GET', `/plans/floors/${og}`);
  const saentis = uuid();
  const content = {
    outline: rect(0, 0, 20, 20),
    areas: [
      { id: saentis, kind: 'room', name: `Säntis ${RUN}`, description: 'Beamer, 12 Plätze', points: rect(0, 0, 9, 7) },
      { id: uuid(), kind: 'room', name: 'Kaffeeecke', description: '', points: [[5, 13], [12, 13], [12, 20], [9, 20], [9, 16.5], [5, 16.5]] },
    ],
    labels: [{ id: uuid(), text: 'Notausgang', x: 16, y: 15.5 }],
    plan: null,
    contentUpdatedAt: floor.contentUpdatedAt,
  };
  // Doppelte Namen (Gross-/Kleinschreibung egal), Raum ohne Namen, Raum ohne Fläche
  const dup = { ...content, areas: [...content.areas, { id: uuid(), kind: 'room', name: `SÄNTIS ${RUN}`, description: '', points: rect(14, 0, 3, 3) }] };
  assert.match((await saveContent(og, dup, { expect: [400] })).message, /doppelt/);
  await saveContent(og, { ...content, areas: [{ ...content.areas[0], name: ' ' }] }, { expect: [400] });
  assert.match((await saveContent(og, { ...content, areas: [{ ...content.areas[0], points: [[0, 0], [5, 0], [9, 0]] }] }, { expect: [400] })).message, /keine Fläche/);
  // Derselbe Name in einem anderen Stockwerk ist erlaubt
  const eg = await api('GET', `/plans/floors/${floorIds.eg}`);
  await saveContent(floorIds.eg, {
    outline: rect(0, 0, 4, 4),
    areas: [{ id: uuid(), kind: 'room', name: `Säntis ${RUN}`, description: '', points: rect(0, 0, 4, 4) }],
    labels: [],
    plan: null,
    contentUpdatedAt: eg.contentUpdatedAt,
  });

  const saved = await saveContent(og, content);
  assert.ok(saved.contentUpdatedAt);
  floor = await api('GET', `/plans/floors/${og}`);
  assert.deepEqual(floor.areas.map((a) => a.name), ['Kaffeeecke', `Säntis ${RUN}`], 'nach Namen');
  assert.deepEqual(floor.areas.find((a) => a.id === saentis).points, rect(0, 0, 9, 7));
  assert.equal(floor.areas[0].kind, 'room');
  assert.deepEqual(floor.outline, rect(0, 0, 20, 20));
  assert.equal(floor.labels[0].text, 'Notausgang');
  // Mit dem alten Stand speichern: jemand anderes hat inzwischen gespeichert
  assert.match((await saveContent(og, content, { expect: [409] })).message, /inzwischen gespeichert/);
  const tree = await api('GET', '/plans');
  assert.equal(tree.find((s) => s.id === siteId).buildings[0].floors.find((f) => f.id === og).roomCount, 2, 'Räume im Baum');
  assert.deepEqual(await treeRooms(og), ['Kaffeeecke', `Säntis ${RUN}`], 'Räume unter dem Stockwerk, nach Namen');
});

await step('Pläne: Umriss umschliesst alles, Flächen nach Art, Wände, Säulen und Türen; keine Fenster mehr', async () => {
  const og = floorIds.og;
  let floor = await api('GET', `/plans/floors/${og}`);
  const base = editable(floor);
  // Ohne Umriss geht es nur leer; was ausserhalb liegt, nennt die Meldung
  assert.match((await saveContent(og, { ...base, outline: null }, { expect: [400] })).message, /braucht einen Umriss/);
  const outsideArea = { id: uuid(), kind: 'corridor', name: 'Laubengang', description: '', points: rect(20, 0, 2, 10) };
  assert.match((await saveContent(og, { ...base, areas: [...base.areas, outsideArea] }, { expect: [400] })).message, /umschliessen.*«Laubengang»/);
  // Gang ohne Namen, Treppenhaus mit Namen, Aussenwände (je Kante eine, bündig innen) mit Türen und Öffnung, Innenwand, Säule
  const corners = rect(0, 0, 20, 20);
  const outer = corners.map((a, i) => ({ id: uuid(), a, b: corners[(i + 1) % 4], thickness: 0.3, align: 'left' }));
  const inner = { id: uuid(), a: [9, 0.3], b: [9, 7], thickness: 0.1 };
  const content = {
    ...base,
    areas: [
      ...base.areas,
      { id: uuid(), kind: 'corridor', name: '', description: '', points: rect(0, 8, 20, 3) },
      { id: uuid(), kind: 'stairs', name: `Treppe Ost ${RUN}`, description: 'bis ins 3. OG', points: rect(16, 0, 4, 7) },
    ],
    walls: [...outer, inner],
    pillars: [{ id: uuid(), shape: 'round', x: 10, y: 9.5, width: 0.4, depth: 0.4, rotation: 0 }],
    openings: [
      { id: uuid(), wallId: outer[0].id, offset: 12, width: 1.6, kind: 'double', hinge: 'start', side: 'right' },
      { id: uuid(), wallId: outer[1].id, offset: 4, width: 1.2, kind: 'opening' },
      // Zweiflüglig mit ungleichen Flügeln: 90 + 40 cm
      { id: uuid(), wallId: outer[2].id, offset: 6, width: 1.3, kind: 'double', hinge: 'start', side: 'left', leaf: 0.9 },
    ],
  };
  assert.match(
    (await saveContent(og, { ...content, openings: [{ ...content.openings[2], leaf: 1.25 }] }, { expect: [400] })).message,
    /schmaler als 10 cm/,
  );
  // Fenster gibt es seit 04.12.2026 nicht mehr
  await saveContent(og, { ...content, openings: [{ ...content.openings[1], kind: 'window' }] }, { expect: [400] });
  // Tür in einer unbekannten Wand oder breiter als ihre Wand
  assert.match((await saveContent(og, { ...content, openings: [{ ...content.openings[0], wallId: uuid() }] }, { expect: [400] })).message, /keiner Wand/);
  assert.match((await saveContent(og, { ...content, openings: [{ ...content.openings[0], offset: 19.5 }] }, { expect: [400] })).message, /breiter als ihre Wand/);
  // Wand ausserhalb, Wand ohne Länge, unbekannte Lage
  const outsideWall = { id: uuid(), a: [5, 5], b: [25, 5], thickness: 0.1 };
  assert.match((await saveContent(og, { ...content, walls: [...content.walls, { ...inner, id: uuid(), b: inner.a }] }, { expect: [400] })).message, /keine Länge/);
  await saveContent(og, { ...content, walls: [{ ...inner, align: 'oben' }] }, { expect: [400] });
  assert.match((await saveContent(og, { ...content, walls: [...content.walls, outsideWall] }, { expect: [400] })).message, /eine Wand/);
  await saveContent(og, content);
  floor = await api('GET', `/plans/floors/${og}`);
  assert.deepEqual(floor.areas.map((a) => [a.kind, a.name]), [
    ['room', 'Kaffeeecke'],
    ['room', `Säntis ${RUN}`],
    ['stairs', `Treppe Ost ${RUN}`],
    ['corridor', ''],
  ], 'Flächen ohne Namen zuletzt');
  assert.deepEqual(floor.walls, [...outer, { ...inner, align: 'center' }], 'Wände als gerade Stücke, Lage mittig als Vorgabe');
  assert.deepEqual(floor.pillars, content.pillars);
  assert.deepEqual(floor.openings[1], { ...content.openings[1], hinge: 'start', side: 'left' }, 'Vorgaben für Öffnungen');
  assert.equal(floor.openings[2].leaf, 0.9, 'Breite des ersten Flügels');
  // Ebenen: Vorgabe alle sichtbar, gespeichert für alle
  assert.deepEqual(floor.layers, { plan: true, areas: true, structure: true, labels: true }, 'Ebenen: Vorgabe');
  const layers = { plan: false, areas: true, structure: false, labels: true };
  await saveContent(og, { ...editable(floor), layers });
  floor = await api('GET', `/plans/floors/${og}`);
  assert.deepEqual(floor.layers, layers, 'Ebenen gespeichert');
  await saveContent(og, { ...editable(floor), layers: { ...layers, plan: 'ja' } }, { expect: [400] });
  // Suche: Flächen mit Namen, mit Art; der Baum zählt nur Räume
  const hit = (await api('GET', `/plans/search?q=${encodeURIComponent(`treppe ost ${RUN}`)}`))[0];
  assert.deepEqual([hit.kind, hit.floorId, hit.description], ['stairs', og, 'bis ins 3. OG']);
  const tree = await api('GET', '/plans');
  assert.equal(tree.find((s) => s.id === siteId).buildings[0].floors.find((f) => f.id === og).roomCount, 2, 'nur Räume im Baum');
  assert.deepEqual(await treeRooms(og), ['Kaffeeecke', `Säntis ${RUN}`], 'Treppenhaus und Gang nicht im Baum');
  // Leeres Stockwerk ohne Umriss bleibt erlaubt
  const eg = await api('GET', `/plans/floors/${floorIds.eg}`);
  await saveContent(floorIds.eg, { ...editable(eg), outline: null, areas: [] });
  await saveContent(floorIds.eg, editable(await api('GET', `/plans/floors/${floorIds.eg}`)));
  // Zurück für die folgenden Schritte: Säntis im EG
  const eg2 = await api('GET', `/plans/floors/${floorIds.eg}`);
  await saveContent(floorIds.eg, {
    ...editable(eg2),
    outline: rect(0, 0, 4, 4),
    areas: [{ id: uuid(), kind: 'room', name: `Säntis ${RUN}`, description: '', points: rect(0, 0, 4, 4) }],
  });
});

await step('Pläne: Plan als Bild hochladen, Massstab setzen, entfernen', async () => {
  const og = floorIds.og;
  let floor = await api('GET', `/plans/floors/${og}`);
  const base = editable(floor);
  const plan = { replace: true, widthPx: 1, heightPx: 1, metersPerPx: 36, x: 0, y: 0, calibrated: false };
  // Ohne Bild geht «replace» nicht
  await saveContent(og, { ...base, plan, contentUpdatedAt: floor.contentUpdatedAt }, { expect: [400] });
  await saveContent(og, { ...base, plan, contentUpdatedAt: floor.contentUpdatedAt }, { image: PNG });
  floor = await api('GET', `/plans/floors/${og}`);
  assert.ok(floor.plan.url.startsWith(`/api/plans/floors/${og}/image?v=`));
  assert.deepEqual([floor.plan.widthPx, floor.plan.metersPerPx, floor.plan.calibrated], [1, 36, false]);
  assert.equal(floor.walls.length, 5, 'Bauteile bleiben beim Hochladen');
  const res = await fetch(`${BASE}/plans/floors/${og}/image`, { headers: { cookie } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  // Massstab gesetzt: nur die Lage, das Bild bleibt
  await saveContent(og, { ...editable(floor), plan: { ...plan, replace: false, metersPerPx: 40, calibrated: true } });
  floor = await api('GET', `/plans/floors/${og}`);
  assert.deepEqual([floor.plan.metersPerPx, floor.plan.calibrated], [40, true]);
  // Plan entfernen
  await saveContent(og, editable(floor));
  assert.equal((await api('GET', `/plans/floors/${og}`)).plan, null);
  await api('GET', `/plans/floors/${og}/image`, undefined, { expect: [404] });
});

await step('Pläne: Suche nach Name und Beschreibung, mit Standort, Gebäude und Stockwerk', async () => {
  const byName = await api('GET', `/plans/search?q=${encodeURIComponent(`säntis ${RUN}`)}`);
  assert.equal(byName.length, 2, 'in beiden Stockwerken');
  const hit = byName.find((h) => h.floorId === floorIds.og);
  assert.deepEqual([hit.site, hit.building, hit.floor, hit.kind], [`Hauptsitz ${RUN}`, 'Gebäude Nord', '1. OG', 'room']);
  assert.ok((await api('GET', '/plans/search?q=Beamer%2C%2012')).some((h) => h.floorId === floorIds.og), 'Beschreibung');
  await api('GET', '/plans/search?q=', undefined, { expect: [400] });
});

await step('Infrastruktur: Racks im Plan; Vorgaben, Namen eindeutig im Stockwerk, im Umriss, Masse geprüft, nicht in der Suche', async () => {
  const og = floorIds.og;
  const base = editable(await api('GET', `/plans/floors/${og}`));
  const rack = { id: uuid(), name: `Rack ${RUN}`, outerWidth: 600, outerDepth: 1000, outerHeight: 2000, x: 2, y: 2 };
  const twin = { ...rack, id: uuid(), name: `RACK ${RUN}`, x: 5 };
  assert.match((await saveContent(og, { ...base, racks: [rack, twin] }, { expect: [400] })).message, /Racks gibt es im Stockwerk doppelt/);
  assert.match((await saveContent(og, { ...base, racks: [{ ...rack, x: 30 }] }, { expect: [400] })).message, /ausserhalb liegt: das Rack «Rack /);
  assert.match((await saveContent(og, { ...base, racks: [{ ...rack, innerDepth: 1100 }] }, { expect: [400] })).message, /Tiefe innen grösser als aussen/);
  await saveContent(og, { ...base, racks: [{ ...rack, units: 61 }] }, { expect: [400] });
  await saveContent(og, { ...base, racks: [{ ...rack, outerWidth: 50 }] }, { expect: [400] });
  await saveContent(og, { ...base, racks: [{ ...rack, airflow: 'seitlich' }] }, { expect: [400] });
  await saveContent(og, { ...base, racks: [{ ...rack, name: ' ' }] }, { expect: [400] });
  assert.match((await saveContent(og, { ...base, racks: [{ ...rack, y: null }] }, { expect: [400] })).message, /halbe Lage/);
  await saveContent(og, { ...base, racks: [rack] });
  const floor = await api('GET', `/plans/floors/${og}`);
  assert.deepEqual(
    floor.racks,
    [
      {
        ...rack,
        description: '',
        modelId: null,
        mounting: 'floor',
        units: 42,
        numbering: 'bottom',
        innerWidth: null,
        innerDepth: null,
        innerHeight: null,
        weight: null,
        maxWeight: null,
        airflow: 'frontToBack',
        frontSide: 'single',
        frontHinge: 'right',
        backSide: 'single',
        backHinge: 'right',
        leftSide: 'wall',
        leftHinge: 'right',
        rightSide: 'wall',
        rightHinge: 'right',
        rotation: 0,
      },
    ],
    'Rack mit Vorgaben',
  );
  // Alle Angaben, gedreht
  const full = { ...floor.racks[0], description: 'Core', mounting: 'wall', units: 24, numbering: 'top', innerWidth: 550, weight: 85.5, maxWeight: 500, airflow: 'leftToRight', rotation: 90, frontSide: 'single', frontHinge: 'left', backSide: 'double', leftSide: 'open', rightSide: 'single', rightHinge: 'left' };
  await saveContent(og, { ...editable(floor), racks: [full] });
  assert.deepEqual((await api('GET', `/plans/floors/${og}`)).racks, [full], 'alle Angaben gespeichert');
  // Unbekannte Montage, Seiten und Anschläge gehen nicht
  const fresh = editable(await api('GET', `/plans/floors/${og}`));
  await saveContent(og, { ...fresh, racks: [{ ...full, mounting: 'decke' }] }, { expect: [400] });
  await saveContent(og, { ...fresh, racks: [{ ...full, leftSide: 'falt' }] }, { expect: [400] });
  await saveContent(og, { ...fresh, racks: [{ ...full, backHinge: 'oben' }] }, { expect: [400] });
  assert.equal((await api('GET', `/plans/search?q=${encodeURIComponent(`rack ${RUN}`)}`)).length, 0, 'Racks nicht in der Suche');
});

await step('Infrastruktur: Liste der Racks mit Ort und Raum; anlegen unter «Noch zu platzieren», platzieren, ändern, verschieben, löschen', async () => {
  const { og, eg } = floorIds;
  const mine = async () => (await api('GET', '/plans/racks')).filter((r) => r.site === `Hauptsitz ${RUN}`);
  let list = await mine();
  assert.deepEqual(
    list.map((r) => [r.name, r.floorId, r.floor, r.building, r.room, r.units]),
    [[`Rack ${RUN}`, og, '1. OG', 'Gebäude Nord', `Säntis ${RUN}`, 24]],
    'Ort und Raum (in dem die Mitte liegt)',
  );
  const details = { name: 'Core', units: 24, outerWidth: 800, outerDepth: 1000, outerHeight: 1200, weight: 85.5, maxWeight: 500, backSide: 'double' };
  await api('POST', `/plans/floors/${og}/racks`, { ...details, rightSide: 'none' }, { expect: [400] });
  await api('POST', `/plans/floors/${uuid()}/racks`, details, { expect: [404] });
  assert.match((await api('POST', `/plans/floors/${og}/racks`, { ...details, innerWidth: 900 }, { expect: [400] })).message, /Breite innen grösser als aussen/);
  // Wer den Plan gerade bearbeitet, überschreibt das neue Rack nicht still
  const stale = editable(await api('GET', `/plans/floors/${og}`));
  const created = await api('POST', `/plans/floors/${og}/racks`, details);
  assert.match((await saveContent(og, stale, { expect: [409] })).message, /inzwischen gespeichert/);
  await api('POST', `/plans/floors/${og}/racks`, { ...details, name: 'CORE' }, { expect: [409] });
  // Neu aus der Liste: ohne Lage, also «Noch zu platzieren», mit den Vorgaben
  let floor = await api('GET', `/plans/floors/${og}`);
  let core = floor.racks.find((r) => r.id === created.id);
  assert.deepEqual([core.x, core.y, core.rotation, core.airflow, core.numbering, core.mounting, core.frontSide, core.backSide, core.leftSide], [null, null, 0, 'frontToBack', 'bottom', 'floor', 'single', 'double', 'wall'], 'noch zu platzieren, Vorgaben');
  assert.deepEqual([(await mine()).find((r) => r.id === created.id).room], [null], 'ohne Lage kein Raum');
  // Auch ein Stockwerk ohne Umriss nimmt Racks auf
  const ug = (await api('POST', `/plans/buildings/${buildingId}/floors`, { name: 'UG' })).id;
  const inUg = await api('POST', `/plans/floors/${ug}/racks`, { ...details, name: 'Lager' });
  const ugFloor = await api('GET', `/plans/floors/${ug}`);
  assert.deepEqual([ugFloor.outline, ugFloor.racks.map((r) => [r.name, r.x])], [null, [['Lager', null]]], 'ohne Umriss, noch zu platzieren');
  // Speichern des Stockwerks ohne Umriss geht mit Racks ohne Lage; mit Lage braucht es den Umriss
  await saveContent(ug, editable(ugFloor));
  const ugSaved = await api('GET', `/plans/floors/${ug}`);
  assert.match((await saveContent(ug, { ...editable(ugSaved), racks: [{ ...ugSaved.racks[0], x: 1, y: 1 }] }, { expect: [400] })).message, /braucht einen Umriss/);
  await api('DELETE', `/plans/racks/${inUg.id}`);

  // Im Plan platzieren: die Lage kommt mit dem Speichern des Stockwerks
  await saveContent(og, { ...editable(floor), racks: floor.racks.map((r) => (r.id === created.id ? { ...r, x: 15, y: 15, rotation: 180 } : r)) });
  list = await mine();
  assert.deepEqual(
    list.filter((r) => r.id === created.id).map((r) => [r.x, r.y, r.rotation, r.room]),
    [[15, 15, 180, null]],
    'platziert (nicht in einem Raum)',
  );
  // Ändern in der Liste: die Lage bleibt
  await api('PUT', `/plans/racks/${created.id}`, { ...details, name: 'Core 1', units: 42 });
  core = (await api('GET', `/plans/floors/${og}`)).racks.find((r) => r.id === created.id);
  assert.deepEqual([core.name, core.units, core.x, core.y, core.rotation], ['Core 1', 42, 15, 15, 180]);
  await api('PUT', `/plans/racks/${created.id}`, { ...details, name: `rack ${RUN}` }, { expect: [409] });
  await api('PUT', `/plans/racks/${uuid()}`, details, { expect: [404] });
  await api('PUT', `/plans/racks/${created.id}`, { ...details, floorId: uuid() }, { expect: [404] });
  // Aus dem Plan nehmen: im Plan ohne Lage gespeichert, bleibt in der Liste
  floor = await api('GET', `/plans/floors/${og}`);
  await saveContent(og, { ...editable(floor), racks: floor.racks.map((r) => (r.id === created.id ? { ...r, x: null, y: null } : r)) });
  assert.deepEqual((await mine()).filter((r) => r.id === created.id).map((r) => [r.x, r.rotation]), [[null, 180]], 'aus dem Plan genommen');
  // Wieder platziert, dann in ein anderes Stockwerk: dort wieder «Noch zu platzieren», Drehung 0
  floor = await api('GET', `/plans/floors/${og}`);
  await saveContent(og, { ...editable(floor), racks: floor.racks.map((r) => (r.id === created.id ? { ...r, x: 15, y: 15 } : r)) });
  await api('PUT', `/plans/racks/${created.id}`, { ...details, name: 'Core 1', floorId: eg });
  list = await mine();
  const moved = list.find((r) => r.id === created.id);
  assert.deepEqual([moved.floorId, moved.floor, moved.room, moved.x, moved.y, moved.rotation], [eg, 'EG', null, null, null, 0], 'verschoben');
  assert.deepEqual(list.map((r) => r.floor), ['1. OG', 'EG'], 'sortiert wie der Baum');
  const { entries } = await api('GET', '/admin/audit-log?area=plans&limit=100');
  assert.ok(entries.some((e) => e.action === 'Rack «Core» angelegt' && e.target === `Hauptsitz ${RUN} · Gebäude Nord · 1. OG`), 'angelegt');
  assert.ok(entries.some((e) => e.action === 'Rack geändert' && e.target === `Hauptsitz ${RUN} · Gebäude Nord · 1. OG · Core 1`), 'geändert');
  await api('DELETE', `/plans/racks/${created.id}`);
  await api('DELETE', `/plans/racks/${created.id}`, undefined, { expect: [404] });
  assert.ok(
    (await api('GET', '/admin/audit-log?area=plans&limit=100')).entries.some((e) => e.action === 'Rack gelöscht' && e.target === `Hauptsitz ${RUN} · Gebäude Nord · EG · Core 1`),
    'gelöscht',
  );
  assert.deepEqual((await mine()).map((r) => r.name), [`Rack ${RUN}`]);
  await api('DELETE', `/plans/floors/${ug}`);
});

await step('Infrastruktur: Hersteller und Modelle; ein Rack mit Modell übernimmt dessen Angaben, Änderungen gelten für alle; löschen nur unbenutzt', async () => {
  const { og } = floorIds;
  // Hersteller: Name eindeutig, Website mit http(s)
  const apc = await api('POST', '/plans/manufacturers', { name: `APC ${RUN}`, website: 'https://www.apc.com', note: 'Lieferant' });
  await api('POST', '/plans/manufacturers', { name: `apc ${RUN}` }, { expect: [409] });
  assert.match((await api('POST', '/plans/manufacturers', { name: `X ${RUN}`, website: 'www.x.ch' }, { expect: [400] })).message, /http/);
  const rittal = await api('POST', '/plans/manufacturers', { name: `Rittal ${RUN}` });
  await api('PUT', `/plans/manufacturers/${rittal.id}`, { name: `Rittal ${RUN}`, website: 'https://www.rittal.ch' });
  await api('PUT', `/plans/manufacturers/${rittal.id}`, { name: `APC ${RUN}` }, { expect: [409] });
  await api('PUT', `/plans/manufacturers/${uuid()}`, { name: `Y ${RUN}` }, { expect: [404] });

  // Modelle: Bezeichnung eindeutig je Hersteller, alle technischen Angaben eines Racks
  const spec = { mounting: 'wall', units: 24, outerWidth: 800, outerDepth: 1000, outerHeight: 1200, weight: 60, maxWeight: 600, airflow: 'leftToRight', frontSide: 'single', frontHinge: 'left', backSide: 'double', leftSide: 'open', rightSide: 'open' };
  const sx = await api('POST', '/plans/rack-models', { ...spec, manufacturerId: apc.id, name: 'NetShelter SX', articleNumber: 'AR3100' });
  assert.equal(sx.name, `APC ${RUN} NetShelter SX`);
  await api('POST', '/plans/rack-models', { ...spec, manufacturerId: apc.id, name: 'netshelter sx' }, { expect: [409] });
  const other = await api('POST', '/plans/rack-models', { ...spec, manufacturerId: rittal.id, name: 'NetShelter SX' });
  await api('POST', '/plans/rack-models', { ...spec, mounting: 'decke', manufacturerId: apc.id, name: 'Decke' }, { expect: [400] });
  assert.match((await api('POST', '/plans/rack-models', { ...spec, manufacturerId: apc.id, name: 'Innen', innerHeight: 1300 }, { expect: [400] })).message, /Höhe innen grösser als aussen/);
  await api('POST', '/plans/rack-models', { ...spec, manufacturerId: uuid(), name: 'Ohne Hersteller' }, { expect: [400] });
  await api('POST', '/plans/rack-models', { ...spec, manufacturerId: apc.id, name: ' ' }, { expect: [400] });

  // Rack mit Modell aus der Liste: die technischen Angaben kommen vom Modell, auch wenn andere mitgeschickt werden
  const r = await api('POST', `/plans/floors/${og}/racks`, { name: 'Modell 1', outerWidth: 600, outerDepth: 600, outerHeight: 600, units: 10, modelId: sx.id });
  let floor = await api('GET', `/plans/floors/${og}`);
  let rack = floor.racks.find((x) => x.id === r.id);
  assert.deepEqual(
    [rack.modelId, rack.mounting, rack.units, rack.outerWidth, rack.weight, rack.airflow, rack.frontSide, rack.frontHinge, rack.backSide, rack.leftSide, rack.rightSide],
    [sx.id, 'wall', 24, 800, 60, 'leftToRight', 'single', 'left', 'double', 'open', 'open'],
    'Angaben vom Modell',
  );
  assert.match((await api('POST', `/plans/floors/${og}/racks`, { name: 'Modell 2', ...spec, modelId: uuid() }, { expect: [400] })).message, /Modell/);
  // Im Plan ebenso: beim Speichern des Stockwerks gelten die Angaben des Modells
  await saveContent(og, { ...editable(floor), racks: floor.racks.map((x) => (x.id === r.id ? { ...x, x: 15, y: 15, units: 30 } : x)) });
  rack = (await api('GET', `/plans/floors/${og}`)).racks.find((x) => x.id === r.id);
  assert.deepEqual([rack.x, rack.units], [15, 24], 'platziert, HE vom Modell');
  // Liste der Racks: Modell als «Hersteller Bezeichnung» und der Hersteller
  const listed = (await api('GET', '/plans/racks')).filter((x) => x.site === `Hauptsitz ${RUN}`);
  assert.deepEqual(
    listed.map((x) => [x.name, x.model, x.manufacturerId, x.manufacturer]),
    [['Modell 1', `APC ${RUN} NetShelter SX`, apc.id, `APC ${RUN}`], [`Rack ${RUN}`, null, null, null]],
  );

  // Modell ändern: gilt sofort für alle seine Racks, die Lage bleibt
  const changed = await api('PUT', `/plans/rack-models/${sx.id}`, { ...spec, units: 42, outerHeight: 2000, manufacturerId: apc.id, name: 'NetShelter SX', articleNumber: 'AR3100' });
  assert.equal(changed.racks, 1);
  rack = (await api('GET', `/plans/floors/${og}`)).racks.find((x) => x.id === r.id);
  assert.deepEqual([rack.units, rack.outerHeight, rack.x, rack.y], [42, 2000, 15, 15], 'Änderung übernommen');
  await api('PUT', `/plans/rack-models/${other.id}`, { ...spec, manufacturerId: apc.id, name: 'NetShelter SX' }, { expect: [409] });
  await api('PUT', `/plans/rack-models/${uuid()}`, { ...spec, manufacturerId: apc.id, name: 'Neu' }, { expect: [404] });

  // Listen mit Zählern, sortiert nach Hersteller und Bezeichnung
  const models = (await api('GET', '/plans/rack-models')).filter((m) => m.manufacturer.endsWith(RUN));
  assert.deepEqual(
    models.map((m) => [m.manufacturer, m.name, m.articleNumber, m.units, m.rackCount]),
    [[`APC ${RUN}`, 'NetShelter SX', 'AR3100', 42, 1], [`Rittal ${RUN}`, 'NetShelter SX', '', 24, 0]],
  );
  const makers = (await api('GET', '/plans/manufacturers')).filter((m) => m.name.endsWith(RUN));
  assert.deepEqual(makers.map((m) => [m.name, m.website, m.note, m.modelCount]), [[`APC ${RUN}`, 'https://www.apc.com', 'Lieferant', 1], [`Rittal ${RUN}`, 'https://www.rittal.ch', '', 1]]);

  // Löschen nur unbenutzt
  assert.match((await api('DELETE', `/plans/rack-models/${sx.id}`, undefined, { expect: [409] })).message, /bei einem Rack eingetragen/);
  assert.match((await api('DELETE', `/plans/manufacturers/${apc.id}`, undefined, { expect: [409] })).message, /noch ein Modell/);
  // Ohne Modell: die Werte bleiben und sind wieder frei
  const { id: _i, x: _x, y: _y, rotation: _r, ...details } = rack;
  await api('PUT', `/plans/racks/${r.id}`, { ...details, modelId: null, units: 20 });
  rack = (await api('GET', `/plans/floors/${og}`)).racks.find((x) => x.id === r.id);
  assert.deepEqual([rack.modelId, rack.units, rack.outerHeight], [null, 20, 2000], 'ohne Modell');
  await api('DELETE', `/plans/rack-models/${sx.id}`);
  await api('DELETE', `/plans/rack-models/${sx.id}`, undefined, { expect: [404] });
  await api('DELETE', `/plans/rack-models/${other.id}`);
  await api('DELETE', `/plans/manufacturers/${apc.id}`);
  await api('DELETE', `/plans/manufacturers/${rittal.id}`);
  await api('DELETE', `/plans/manufacturers/${rittal.id}`, undefined, { expect: [404] });
  await api('DELETE', `/plans/racks/${r.id}`);

  const { entries } = await api('GET', '/admin/audit-log?area=plans&limit=100');
  for (const [action, target] of [
    ['Hersteller angelegt', `APC ${RUN}`],
    ['Hersteller geändert', `Rittal ${RUN}`],
    ['Modell angelegt', `APC ${RUN} NetShelter SX`],
    ['Modell geändert (gilt für ein Rack)', `APC ${RUN} NetShelter SX`],
    ['Modell gelöscht', `Rittal ${RUN} NetShelter SX`],
    ['Hersteller gelöscht', `APC ${RUN}`],
  ]) {
    assert.ok(entries.some((e) => e.action === action && e.target === target), `Aktionsprotokoll: ${action} – ${target}`);
  }
});

await step('Pläne: Aktionsprotokoll mit dem Weg, Löschen mit allem darunter', async () => {
  const { entries } = await api('GET', '/admin/audit-log?area=plans&limit=100');
  assert.ok(entries.some((e) => e.action === 'Standort angelegt' && e.target === `Hauptsitz ${RUN}`), 'Standort angelegt');
  assert.ok(entries.some((e) => e.action === 'Stockwerk gespeichert' && e.target === `Hauptsitz ${RUN} · Gebäude Nord · 1. OG`), 'gespeichert mit Weg');
  assert.ok(entries.some((e) => e.action === 'Reihenfolge der Stockwerke geändert'));
  await api('DELETE', `/plans/floors/${floorIds.eg}`);
  await api('GET', `/plans/floors/${floorIds.eg}`, undefined, { expect: [404] });
  await api('DELETE', `/plans/buildings/${buildingId}`);
  await api('GET', `/plans/floors/${floorIds.og}`, undefined, { expect: [404] });
  assert.deepEqual((await api('GET', '/plans')).find((s) => s.id === siteId).buildings, []);
  await api('DELETE', `/plans/sites/${siteId}`);
  assert.ok(!(await api('GET', '/plans')).some((s) => s.id === siteId));
  assert.equal((await api('GET', `/plans/search?q=${encodeURIComponent(`säntis ${RUN}`)}`)).length, 0, 'Flächen mit gelöscht');
  assert.ok(!(await api('GET', '/plans/racks')).some((r) => r.site === `Hauptsitz ${RUN}`), 'Racks mit gelöscht');
});
