import { describe, expect, it } from 'vitest';
import { RACK_DEFAULTS, rectPoints } from './geometry';
import { chooseModel, formatDimensions, formatKg, modelLabel, newRackDetails, rackDetails, rackFacts, rackInnerProblems, rackRoom, rackSpec } from './racks';
import type { PlanArea, PlanRack, RackModel } from '../types';

const rack: PlanRack = { id: 'r', name: 'Core', ...RACK_DEFAULTS, x: 2, y: 2, rotation: 90 };

describe('Racks: Angaben', () => {
  it('ohne Lage, mit Vorgaben', () => {
    expect(rackDetails(rack)).not.toHaveProperty('x');
    expect(rackDetails(rack)).toEqual({ ...newRackDetails('Core') });
  });

  it('Masse und Gewicht lesbar', () => {
    expect(formatDimensions(600, 1000, 2000)).toBe('600 × 1000 × 2000 mm');
    expect(formatDimensions(null, 900, null)).toBe('– × 900 × – mm');
    expect(formatDimensions(null, null, null)).toBeNull();
    expect(formatKg(85)).toBe('85 kg');
    expect(formatKg(12.345)).toBe('12,35 kg');
    expect(formatKg(null)).toBeNull();
  });

  it('Angaben zum Ansehen ohne leere', () => {
    expect(rackFacts(rack).map((f) => f.label)).toEqual(['Typ', 'Höheneinheiten', 'Nummerierung', 'Aussen (B × T × H)', 'Luftstrom', 'Tür vorne', 'Tür hinten']);
    // Türen in Worten; offene Racks ohne Türen
    const doors = rackFacts({ ...rack, frontDoor: 'single', frontHinge: 'left', backDoor: 'double' });
    expect(doors.filter((f) => f.label.startsWith('Tür')).map((f) => f.value)).toEqual(['einflüglig, Anschlag links', 'zweiflüglig']);
    expect(rackFacts(rack).find((f) => f.label === 'Tür vorne')?.value).toBe('keine');
    expect(rackFacts({ ...rack, kind: 'open4' }).some((f) => f.label.startsWith('Tür'))).toBe(false);
    const full = rackFacts({ ...rack, innerWidth: 500, weight: 120, maxWeight: 1000 });
    expect(full.find((f) => f.label === 'Innen (B × T × H)')?.value).toBe('500 × – × – mm');
    expect(full.find((f) => f.label === 'Maximalgewicht')?.value).toBe('1000 kg');
  });

  it('Innenmasse höchstens so gross wie aussen', () => {
    expect(rackInnerProblems(rack)).toEqual([]);
    expect(rackInnerProblems({ ...rack, innerWidth: 600, innerDepth: 1100, innerHeight: 2100 })).toEqual([
      'Tiefe innen grösser als aussen',
      'Höhe innen grösser als aussen',
    ]);
  });

  it('Raum: der Raum, in dem die Mitte liegt', () => {
    const areas: PlanArea[] = [
      { id: 'g', kind: 'corridor', name: 'Gang', description: '', points: rectPoints(0, 0, 10, 10) },
      { id: 'a', kind: 'room', name: 'Serverraum', description: '', points: rectPoints(0, 0, 4, 4) },
    ];
    expect(rackRoom(rack, areas)?.name).toBe('Serverraum');
    expect(rackRoom({ x: 6, y: 6 }, areas)).toBeNull();
    expect(rackRoom({ x: null, y: null }, areas)).toBeNull();
  });
});

describe('Racks: Modelle (Entscheid vom 08.12.2026)', () => {
  const model: RackModel = {
    id: 'm1',
    manufacturerId: 'h1',
    manufacturer: 'APC',
    name: 'NetShelter SX',
    articleNumber: 'AR3100',
    rackCount: 0,
    ...rackSpec({ ...RACK_DEFAULTS, kind: 'network', units: 24, outerWidth: 800, frontDoor: 'single', frontHinge: 'left' }),
  };

  it('ein Modell wählen übernimmt alle technischen Angaben, Name und Beschreibung bleiben', () => {
    const r = { ...newRackDetails('Core'), description: 'oben', weight: 80 };
    chooseModel(r, model);
    expect(r).toMatchObject({ name: 'Core', description: 'oben', modelId: 'm1', kind: 'network', units: 24, outerWidth: 800, weight: null, frontDoor: 'single', frontHinge: 'left' });
  });

  it('ohne Modell bleiben die übernommenen Werte und sind wieder frei', () => {
    const r = newRackDetails('Core');
    chooseModel(r, model);
    chooseModel(r, null);
    expect(r).toMatchObject({ modelId: null, kind: 'network', units: 24 });
  });

  it('Angaben: «Modell» zuerst; technische Angaben ohne Name, Beschreibung, Modell', () => {
    expect(rackFacts(rack, modelLabel(model))[0]).toEqual({ label: 'Modell', value: 'APC NetShelter SX' });
    expect(rackFacts(rack).some((f) => f.label === 'Modell')).toBe(false);
    expect(Object.keys(rackSpec(rack))).not.toContain('modelId');
    expect(Object.keys(rackSpec(rack))).toHaveLength(16);
  });
});
