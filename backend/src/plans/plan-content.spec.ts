import { describe, expect, it } from 'vitest';
import { duplicateNames, floorContentSchema, manufacturerSchema, polygonArea, RACK_SPEC_KEYS, rackDetailsSchema, rackModelSchema, rackProblems, rackSpec } from './plan-content';
import { pointInPolygon, segmentInPolygon, shapeInPolygon, type PlanPoint } from './plan-shapes';

const rect = (x: number, y: number, w: number, h: number): PlanPoint[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
/** L-förmiger Umriss: 20 × 10 m, rechts oben 10 × 5 m ausgespart */
const L: PlanPoint[] = [
  [0, 0],
  [10, 0],
  [10, 5],
  [20, 5],
  [20, 10],
  [0, 10],
];
const area = (name: string, points = rect(0, 0, 4, 3), kind = 'room') => ({ id: crypto.randomUUID(), kind, name, description: '', points });
const wall = (a: PlanPoint, b: PlanPoint) => ({ id: crypto.randomUUID(), a, b, thickness: 0.2 });
const content = (parts: Record<string, unknown>) => ({
  outline: rect(-1, -1, 30, 20),
  areas: [],
  labels: [],
  plan: null,
  contentUpdatedAt: new Date().toISOString(),
  ...parts,
});
const message = (parts: Record<string, unknown>) => floorContentSchema.safeParse(content(parts)).error?.issues.map((i) => i.message).join(' | ');

describe('Geometrie: liegt im Umriss', () => {
  it('Punkte innen, auf dem Rand und aussen', () => {
    expect(pointInPolygon([5, 5], L)).toBe(true);
    expect(pointInPolygon([10, 2], L)).toBe(true);
    expect(pointInPolygon([15, 2], L)).toBe(false);
    expect(pointInPolygon([20.005, 7], L)).toBe(true);
  });

  it('Strecken quer durch die Aussparung sind aussen, auch wenn beide Enden innen liegen', () => {
    expect(segmentInPolygon([8, 1], [18, 7], L)).toBe(false);
    // Genau durch die einspringende Ecke: innen
    expect(segmentInPolygon([5, 2], [15, 8], L)).toBe(true);
    expect(segmentInPolygon([2, 8], [18, 8], L)).toBe(true);
    // Entlang des Rands
    expect(segmentInPolygon([0, 0], [10, 0], L)).toBe(true);
    expect(segmentInPolygon([10, 0], [10, 10], L)).toBe(true);
    // Über die einspringende Ecke hinaus
    expect(segmentInPolygon([10, 0], [20, 10], L)).toBe(false);
  });

  it('Vielecke und Linienzüge', () => {
    expect(shapeInPolygon(rect(1, 1, 8, 8), true, L)).toBe(true);
    expect(shapeInPolygon(rect(8, 1, 4, 3), true, L)).toBe(false);
    expect(shapeInPolygon([[1, 6], [19, 6], [19, 9]], false, L)).toBe(true);
  });
});

describe('Inhalt eines Stockwerks', () => {
  it('Fläche: Rechteck und L-Form', () => {
    expect(polygonArea(rect(0, 0, 4, 3))).toBe(12);
    expect(polygonArea(L)).toBe(150);
  });

  it('Namen eindeutig im Stockwerk, auch über die Arten; Flächen ohne Namen zählen nicht', () => {
    expect(duplicateNames(['Säntis', 'Pilatus', 'säntis ', 'Rigi', '', ''])).toEqual(['Säntis']);
    expect(message({ areas: [area('Säntis'), area('SÄNTIS', rect(5, 0, 2, 2), 'corridor')] })).toBe('Diese Namen gibt es im Stockwerk doppelt: «Säntis»');
    expect(message({ areas: [area('', rect(0, 0, 2, 2), 'corridor'), area('', rect(3, 0, 2, 2), 'stairs')] })).toBeUndefined();
  });

  it('Räume brauchen einen Namen, die anderen Arten nicht', () => {
    expect(message({ areas: [area(' ')] })).toBe('Ein Raum hat keinen Namen');
    expect(message({ areas: [area('', rect(0, 0, 4, 3), 'corridor')] })).toBeUndefined();
    expect(message({ areas: [area('Gang', rect(0, 0, 4, 3), 'garage')] })).toBeDefined();
    expect(message({ areas: [area('Strich', [[0, 0], [4, 0], [8, 0]])] })).toBe('Die Fläche «Strich» hat keine Fläche');
  });

  it('Umriss: Pflicht mit Inhalt, leer erlaubt; er umschliesst alles', () => {
    expect(message({ outline: null })).toBeUndefined();
    expect(message({ outline: null, areas: [area('Büro')] })).toBe('Das Stockwerk braucht einen Umriss');
    expect(message({ outline: L, areas: [area('Büro', rect(8, 1, 4, 3))] })).toBe(
      'Der Umriss muss alles im Stockwerk umschliessen, ausserhalb liegt: «Büro»',
    );
    expect(message({ outline: L, walls: [wall([8, 1], [18, 7])] })).toContain('eine Wand');
    expect(
      message({ outline: L, pillars: [{ id: crypto.randomUUID(), shape: 'round', x: 15, y: 2, width: 0.3, depth: 0.3, rotation: 0 }] }),
    ).toContain('eine Säule');
    expect(message({ outline: L, labels: [{ id: crypto.randomUUID(), text: 'Parkplatz', x: 15, y: 2 }] })).toContain('«Parkplatz»');
    // Wand auf dem Rand des Umrisses, Säule in der Ecke
    expect(
      message({
        outline: L,
        walls: L.map((p, i) => wall(p, L[(i + 1) % L.length]!)),
        pillars: [{ id: crypto.randomUUID(), shape: 'rect', x: 10, y: 5, width: 0.3, depth: 0.3, rotation: 45 }],
      }),
    ).toBeUndefined();
  });

  it('Türen gehören zu einer Wand und passen in sie; Fenster gibt es nicht mehr', () => {
    const w = wall([0, 0], [5, 0]);
    const w2 = wall([5, 0], [5, 4]);
    const opening = (parts: Record<string, unknown>) => ({ id: crypto.randomUUID(), wallId: w.id, offset: 2, width: 0.9, kind: 'door', ...parts });
    const walls = [w, w2];
    expect(message({ walls, openings: [opening({}), opening({ wallId: w2.id, offset: 3.4, width: 1.2, kind: 'opening' })] })).toBeUndefined();
    expect(message({ walls, openings: [opening({ kind: 'window' })] })).toBeDefined();
    expect(message({ walls, openings: [opening({ wallId: crypto.randomUUID() })] })).toBe('Eine Tür gehört zu keiner Wand');
    expect(message({ walls, openings: [opening({ wallId: w2.id, offset: 3.8, width: 1.2, kind: 'opening' })] })).toBe('Eine Tür ist breiter als ihre Wand');
    expect(message({ walls, openings: [opening({ kind: 'garage' })] })).toBeDefined();
    // Zweiflüglig mit ungleichen Flügeln: 90 + 40 cm; ein Flügel unter 10 cm geht nicht
    expect(message({ walls, openings: [opening({ kind: 'double', width: 1.3, leaf: 0.9 })] })).toBeUndefined();
    expect(message({ walls, openings: [opening({ kind: 'double', width: 1.3, leaf: 1.25 })] })).toBe('Ein Flügel einer zweiflügligen Tür ist schmaler als 10 cm');
  });

  it('Racks: Angaben mit Vorgaben, Namen eindeutig, Innenmasse höchstens aussen, im Umriss', () => {
    const rack = (parts: Record<string, unknown> = {}) => ({
      id: crypto.randomUUID(),
      name: 'Rack 1',
      outerWidth: 600,
      outerDepth: 1000,
      outerHeight: 2000,
      x: 2,
      y: 2,
      ...parts,
    });
    const parsed = floorContentSchema.parse(content({ racks: [rack()] })).racks[0]!;
    expect([parsed.mounting, parsed.units, parsed.numbering, parsed.airflow, parsed.innerWidth, parsed.weight, parsed.rotation]).toEqual([
      'floor',
      42,
      'bottom',
      'frontToBack',
      null,
      null,
      0,
    ]);
    // Seiten (Entscheid vom 08.12.2026): Vorgabe vorne und hinten eine einflüglige Tür, links und rechts Wand
    expect([parsed.frontSide, parsed.frontHinge, parsed.backSide, parsed.backHinge, parsed.leftSide, parsed.rightSide]).toEqual([
      'single',
      'right',
      'single',
      'right',
      'wall',
      'wall',
    ]);
    const sides = { mounting: 'wall', frontSide: 'double', backSide: 'open', leftSide: 'single', leftHinge: 'left', rightSide: 'open' };
    expect(floorContentSchema.parse(content({ racks: [rack(sides)] })).racks[0]).toMatchObject(sides);
    expect(message({ racks: [rack({ frontSide: 'drei' })] })).toBeDefined();
    expect(message({ racks: [rack({ leftSide: 'none' })] })).toBeDefined();
    expect(message({ racks: [rack({ rightHinge: 'oben' })] })).toBeDefined();
    expect(message({ racks: [rack({ mounting: 'decke' })] })).toBeDefined();
    expect(message({ racks: [rack(), rack({ name: 'RACK 1' })] })).toBe('Diese Racks gibt es im Stockwerk doppelt: «Rack 1»');
    expect(message({ racks: [rack({ innerWidth: 700, innerDepth: 900 })] })).toBe('Rack «Rack 1»: Breite innen grösser als aussen');
    expect(message({ racks: [rack({ units: 61 })] })).toBe('Höheneinheiten: höchstens 60');
    expect(message({ racks: [rack({ outerWidth: 50 })] })).toBe('Breite aussen: mindestens 100 mm');
    expect(message({ racks: [rack({ airflow: 'oben' })] })).toBeDefined();
    expect(message({ outline: L, racks: [rack({ x: 15, y: 2 })] })).toContain('das Rack «Rack 1»');
    expect(message({ outline: null, racks: [rack()] })).toBe('Das Stockwerk braucht einen Umriss');
    // Noch zu platzieren: ohne Lage, auch ohne Umriss; nur eine halbe Lage geht nicht
    expect(floorContentSchema.parse(content({ outline: null, racks: [rack({ x: null, y: null })] })).racks[0]).toMatchObject({ x: null, y: null });
    expect(floorContentSchema.parse(content({ outline: null, racks: [rack({ x: undefined, y: undefined })] })).racks[0]).toMatchObject({ x: null, y: null });
    expect(message({ racks: [rack({ y: null })] })).toBe('Ein Rack hat nur eine halbe Lage');
  });

  it('Wände: gerade Stücke mit Dicke in Grenzen, Lage mittig oder bündig', () => {
    expect(message({ walls: [{ ...wall([0, 0], [4, 0]), thickness: 0.01 }] })).toBe('Wanddicke: mindestens 2 cm');
    expect(message({ walls: [wall([1, 1], [1, 1])] })).toBe('Eine Wand hat keine Länge');
    expect(message({ walls: [{ ...wall([0, 0], [4, 0]), align: 'left' }, { ...wall([4, 0], [4, 3]), align: 'right' }] })).toBeUndefined();
    expect(message({ walls: [{ ...wall([0, 0], [4, 0]), align: 'oben' }] })).toBeDefined();
    expect(floorContentSchema.parse(content({ walls: [wall([0, 0], [4, 0])] })).walls[0]?.align).toBe('center');
  });
});

describe('Hersteller und Modelle (Entscheid vom 08.12.2026)', () => {
  const model = (extra: Record<string, unknown> = {}) => ({
    manufacturerId: '8f0a1c3e-4b5d-4e6f-9a7b-1c2d3e4f5a6b',
    name: 'NetShelter SX',
    outerWidth: 600,
    outerDepth: 1070,
    outerHeight: 1991,
    ...extra,
  });
  const issue = (r: { success: boolean; error?: { issues: { message: string }[] } }) => (r.success ? undefined : r.error?.issues[0]?.message);

  it('Hersteller: Name Pflicht, Website mit http(s), Rest freiwillig', () => {
    expect(manufacturerSchema.parse({ name: ' APC ' })).toEqual({ name: 'APC', website: '', note: '' });
    expect(issue(manufacturerSchema.safeParse({ name: '' }))).toBe('Name fehlt');
    expect(issue(manufacturerSchema.safeParse({ name: 'APC', website: 'www.apc.com' }))).toBe('Die Website beginnt mit http:// oder https://');
    expect(manufacturerSchema.parse({ name: 'APC', website: 'https://www.apc.com' }).website).toBe('https://www.apc.com');
  });

  it('Modell: Hersteller und Bezeichnung Pflicht, alle technischen Angaben wie beim Rack', () => {
    const parsed = rackModelSchema.parse(model({ weight: 120, frontSide: 'single', frontHinge: 'left', leftSide: 'open' }));
    expect(parsed).toMatchObject({ articleNumber: '', mounting: 'floor', units: 42, weight: 120, frontSide: 'single', frontHinge: 'left', leftSide: 'open', airflow: 'frontToBack' });
    expect(issue(rackModelSchema.safeParse(model({ name: ' ' })))).toBe('Bezeichnung fehlt');
    expect(issue(rackModelSchema.safeParse(model({ manufacturerId: 'x' })))).toBe('Hersteller fehlt');
    expect(rackProblems(rackModelSchema.parse(model({ innerHeight: 2000 })), 'Modell «X»')).toEqual(['Modell «X»: Höhe innen grösser als aussen']);
  });

  it('technische Angaben eines Racks: ohne Name, Beschreibung, Modell und Lage', () => {
    const r = rackDetailsSchema.parse({ name: 'A1', description: 'x', modelId: null, outerWidth: 600, outerDepth: 1000, outerHeight: 2000 });
    const spec = rackSpec(r);
    expect(Object.keys(spec).sort()).toEqual([...RACK_SPEC_KEYS].sort());
    expect(spec).not.toHaveProperty('name');
    expect(spec).not.toHaveProperty('modelId');
    expect(RACK_SPEC_KEYS).toHaveLength(20);
  });
});
