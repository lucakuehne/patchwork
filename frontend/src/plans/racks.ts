import {
  RACK_AIRFLOW_LABELS,
  RACK_DEFAULTS,
  RACK_HINGE_LABELS,
  RACK_MOUNTING_LABELS,
  RACK_NUMBERING_LABELS,
  RACK_SIDE_KEYS,
  RACK_SIDE_LABELS,
  isPlaced,
  pointInPolygon,
} from './geometry';
import type { PlanArea, PlanRack, PlanRackSpec, RackModel } from '../types';

/** Angaben eines Racks ohne Lage: so bearbeitet sie die Liste der Racks (Entscheid vom 04.12.2026) */
export type PlanRackDetails = Omit<PlanRack, 'id' | 'x' | 'y' | 'rotation'>;

export const rackDetails = (r: PlanRackDetails): PlanRackDetails => ({
  name: r.name,
  description: r.description,
  modelId: r.modelId,
  ...rackSpec(r),
});

/** Technische Angaben (Entscheid vom 08.12.2026): bei einem Rack mit Modell kommen sie vom Modell */
export const rackSpec = (r: PlanRackSpec): PlanRackSpec => ({
  mounting: r.mounting,
  units: r.units,
  numbering: r.numbering,
  outerWidth: r.outerWidth,
  outerDepth: r.outerDepth,
  outerHeight: r.outerHeight,
  innerWidth: r.innerWidth,
  innerDepth: r.innerDepth,
  innerHeight: r.innerHeight,
  weight: r.weight,
  maxWeight: r.maxWeight,
  airflow: r.airflow,
  frontSide: r.frontSide,
  frontHinge: r.frontHinge,
  backSide: r.backSide,
  backHinge: r.backHinge,
  leftSide: r.leftSide,
  leftHinge: r.leftHinge,
  rightSide: r.rightSide,
  rightHinge: r.rightHinge,
});

/** Seite in Worten: «Tür einflüglig, Anschlag rechts», «Tür zweiflüglig», «Wand» oder «Offen» */
export function sideText(side: PlanRack['frontSide'], hinge: PlanRack['frontHinge']): string {
  return side === 'single' ? `${RACK_SIDE_LABELS.single}, ${RACK_HINGE_LABELS[hinge]}` : RACK_SIDE_LABELS[side];
}

export const newRackDetails = (name = ''): PlanRackDetails => ({ name, ...RACK_DEFAULTS });

/** Modell wählen: Das Rack übernimmt seine technischen Angaben; ohne Modell bleiben die bisherigen Werte änderbar */
export function chooseModel(r: PlanRackSpec & { modelId: string | null }, model: RackModel | null) {
  r.modelId = model?.id ?? null;
  if (model) Object.assign(r, rackSpec(model));
}

/** Modell in Worten: «Hersteller Bezeichnung» */
export const modelLabel = (m: Pick<RackModel, 'manufacturer' | 'name'>) => `${m.manufacturer} ${m.name}`;

/** Masse «600 × 1000 × 2000 mm»; fehlt eines, «–» an seiner Stelle; fehlen alle, null */
export function formatDimensions(w: number | null, d: number | null, h: number | null): string | null {
  if (w === null && d === null && h === null) return null;
  return `${[w, d, h].map((v) => (v === null ? '–' : String(v))).join(' × ')} mm`;
}
/** Gewicht «85 kg» bzw. «12,5 kg», auf zwei Stellen gerundet */
export const formatKg = (v: number | null) => (v === null ? null : `${String(Math.round(v * 100) / 100).replace('.', ',')} kg`);

/** Probleme der Innenmasse: innen grösser als aussen */
export function rackInnerProblems(r: PlanRackSpec): string[] {
  const pairs: [string, number | null, number][] = [
    ['Breite', r.innerWidth, r.outerWidth],
    ['Tiefe', r.innerDepth, r.outerDepth],
    ['Höhe', r.innerHeight, r.outerHeight],
  ];
  return pairs.filter(([, inner, outer]) => inner !== null && inner > outer).map(([what]) => `${what} innen grösser als aussen`);
}

/** Angaben zum Ansehen: Bezeichnung und Wert, ohne leere; mit Modell zuerst «Modell» */
export function rackFacts(r: PlanRackSpec, model: string | null = null): { label: string; value: string }[] {
  const facts: { label: string; value: string | null }[] = [
    { label: 'Modell', value: model },
    { label: 'Montage', value: RACK_MOUNTING_LABELS[r.mounting] },
    { label: 'Höheneinheiten', value: `${r.units} HE` },
    { label: 'Nummerierung', value: RACK_NUMBERING_LABELS[r.numbering] },
    { label: 'Aussen (B × T × H)', value: formatDimensions(r.outerWidth, r.outerDepth, r.outerHeight) },
    { label: 'Innen (B × T × H)', value: formatDimensions(r.innerWidth, r.innerDepth, r.innerHeight) },
    { label: 'Eigengewicht', value: formatKg(r.weight) },
    { label: 'Maximalgewicht', value: formatKg(r.maxWeight) },
    { label: 'Luftstrom', value: RACK_AIRFLOW_LABELS[r.airflow] },
    ...RACK_SIDE_KEYS.map((s) => ({ label: s.label, value: sideText(r[s.side], r[s.hinge]) })),
  ];
  return facts.filter((f): f is { label: string; value: string } => f.value !== null);
}

/** Raum eines Racks: der Raum, in dem seine Mitte liegt (wie in der Liste) */
export function rackRoom(r: Pick<PlanRack, 'x' | 'y'>, areas: PlanArea[]): PlanArea | null {
  if (!isPlaced(r)) return null;
  return areas.find((a) => a.kind === 'room' && pointInPolygon([r.x, r.y], a.points)) ?? null;
}
