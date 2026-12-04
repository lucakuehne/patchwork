<script setup lang="ts">
import { computed, watch } from 'vue';
import { RACK_AIRFLOW_LABELS, RACK_DOOR_LABELS, RACK_HINGE_LABELS, RACK_KIND_LABELS, RACK_NUMBERING_LABELS, isOpenRack } from '../../plans/geometry';
import { rackInnerProblems, type PlanRackDetails } from '../../plans/racks';

/**
 * Angaben eines Racks zum Bearbeiten (Entscheid vom 04.12.2026), im Plan rechts und im Fenster der Liste: Name,
 * Beschreibung, Typ, Höheneinheiten, Nummerierung, Masse aussen und innen (mm), Gewicht und Maximalgewicht (kg),
 * Luftstrom, Türen vorne und hinten (bei offenen Racks ausgeblendet). Ändert das übergebene Objekt direkt; Zahlen gelten
 * erst, wenn sie in den Grenzen liegen.
 */
const props = defineProps<{ rack: PlanRackDetails; idPrefix: string; nameTaken?: boolean }>();

type IntKey = 'units' | 'outerWidth' | 'outerDepth' | 'outerHeight';
type OptionalKey = 'innerWidth' | 'innerDepth' | 'innerHeight' | 'weight' | 'maxWeight';

/** Ganze Zahl in den Grenzen; sonst bleibt der alte Wert */
function intField(key: IntKey, min: number, max: number) {
  return computed({
    get: () => props.rack[key],
    set: (v: number | string) => {
      const n = Number(v);
      if (v !== '' && Number.isInteger(n) && n >= min && n <= max) props.rack[key] = n;
    },
  });
}
/** Freiwillige Zahl: leer heisst «keine Angabe» */
function optionalField(key: OptionalKey, min: number, max: number, integer: boolean) {
  return computed({
    get: () => props.rack[key] ?? ('' as number | ''),
    set: (v: number | string) => {
      if (v === '' || v === null) {
        props.rack[key] = null;
        return;
      }
      const n = Number(v);
      if (Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n))) props.rack[key] = n;
    },
  });
}
const units = intField('units', 1, 60);
const outerWidth = intField('outerWidth', 100, 5000);
const outerDepth = intField('outerDepth', 100, 5000);
const outerHeight = intField('outerHeight', 100, 5000);
const innerWidth = optionalField('innerWidth', 100, 5000, true);
const innerDepth = optionalField('innerDepth', 100, 5000, true);
const innerHeight = optionalField('innerHeight', 100, 5000, true);
const weight = optionalField('weight', 0, 100000, false);
const maxWeight = optionalField('maxWeight', 0, 100000, false);

const innerProblems = computed(() => rackInnerProblems(props.rack));
const tooHeavy = computed(() => props.rack.weight !== null && props.rack.maxWeight !== null && props.rack.weight > props.rack.maxWeight);
const id = (name: string) => `${props.idPrefix}-${name}`;

/* Türen (Entscheid vom 04.12.2026): ein offenes Rack hat keine; beim Wechsel auf einen offenen Typ fallen sie weg */
const open = computed(() => isOpenRack(props.rack.kind));
watch(
  () => props.rack.kind,
  (kind) => {
    if (!isOpenRack(kind)) return;
    if (props.rack.frontDoor !== 'none') props.rack.frontDoor = 'none';
    if (props.rack.backDoor !== 'none') props.rack.backDoor = 'none';
  },
);
const sides = [
  { key: 'front', label: 'Tür vorne', door: 'frontDoor', hinge: 'frontHinge', seen: 'von vorne gesehen' },
  { key: 'back', label: 'Tür hinten', door: 'backDoor', hinge: 'backHinge', seen: 'von hinten gesehen' },
] as const;
</script>

<template>
  <div class="rack-fields">
    <div class="field">
      <label :for="id('name')">Name</label>
      <input :id="id('name')" v-model="rack.name" class="input" maxlength="60" />
      <span v-if="!rack.name.trim()" class="error-text small">Ein Rack braucht einen Namen.</span>
      <span v-else-if="nameTaken" class="error-text small">Dieses Rack gibt es im Stockwerk schon.</span>
    </div>
    <div class="field">
      <label :for="id('description')">Beschreibung</label>
      <textarea :id="id('description')" v-model="rack.description" class="textarea" maxlength="200" rows="2" placeholder="z.B. Core-Switches, USV unten" />
    </div>
    <div class="field">
      <label :for="id('kind')">Typ</label>
      <select :id="id('kind')" v-model="rack.kind" class="input">
        <option v-for="(text, k) in RACK_KIND_LABELS" :key="k" :value="k">{{ text }}</option>
      </select>
    </div>
    <div class="pair">
      <div class="field">
        <label :for="id('units')">Höheneinheiten</label>
        <input :id="id('units')" v-model.number="units" class="input" type="number" min="1" max="60" />
      </div>
      <div class="field">
        <label :for="id('numbering')">Nummerierung</label>
        <select :id="id('numbering')" v-model="rack.numbering" class="input">
          <option v-for="(text, k) in RACK_NUMBERING_LABELS" :key="k" :value="k">{{ text }}</option>
        </select>
      </div>
    </div>
    <fieldset class="dims">
      <legend>Aussenmasse in mm</legend>
      <label>
        <span>Breite</span>
        <input v-model.number="outerWidth" class="input" type="number" min="100" max="5000" step="10" :data-field="id('outer-width')" aria-label="Breite aussen in mm" />
      </label>
      <label>
        <span>Tiefe</span>
        <input v-model.number="outerDepth" class="input" type="number" min="100" max="5000" step="10" :data-field="id('outer-depth')" aria-label="Tiefe aussen in mm" />
      </label>
      <label>
        <span>Höhe</span>
        <input v-model.number="outerHeight" class="input" type="number" min="100" max="5000" step="10" :data-field="id('outer-height')" aria-label="Höhe aussen in mm" />
      </label>
    </fieldset>
    <fieldset class="dims">
      <legend>Innenmasse in mm <span class="faint">(freiwillig)</span></legend>
      <label>
        <span>Breite</span>
        <input v-model.number="innerWidth" class="input" type="number" min="100" max="5000" step="10" :data-field="id('inner-width')" aria-label="Breite innen in mm" />
      </label>
      <label>
        <span>Tiefe</span>
        <input v-model.number="innerDepth" class="input" type="number" min="100" max="5000" step="10" :data-field="id('inner-depth')" aria-label="Tiefe innen in mm" />
      </label>
      <label>
        <span>Höhe</span>
        <input v-model.number="innerHeight" class="input" type="number" min="100" max="5000" step="10" :data-field="id('inner-height')" aria-label="Höhe innen in mm" />
      </label>
    </fieldset>
    <span v-for="p in innerProblems" :key="p" class="error-text small">{{ p }}.</span>
    <div class="pair">
      <div class="field">
        <label :for="id('weight')">Gewicht in kg</label>
        <input :id="id('weight')" v-model.number="weight" class="input" type="number" min="0" step="0.1" placeholder="freiwillig" />
      </div>
      <div class="field">
        <label :for="id('max-weight')">Maximalgewicht in kg</label>
        <input :id="id('max-weight')" v-model.number="maxWeight" class="input" type="number" min="0" step="1" placeholder="freiwillig" />
      </div>
    </div>
    <span v-if="tooHeavy" class="warning-text small">Das Gewicht liegt über dem Maximalgewicht.</span>
    <div class="field">
      <label :for="id('airflow')">Luftstrom</label>
      <select :id="id('airflow')" v-model="rack.airflow" class="input">
        <option v-for="(text, k) in RACK_AIRFLOW_LABELS" :key="k" :value="k">{{ text }}</option>
      </select>
    </div>
    <div v-if="!open" class="pair">
      <div v-for="side in sides" :key="side.key" class="field">
        <label :for="id(`${side.key}-door`)">{{ side.label }}</label>
        <select :id="id(`${side.key}-door`)" v-model="rack[side.door]" class="input">
          <option v-for="(text, k) in RACK_DOOR_LABELS" :key="k" :value="k">{{ text }}</option>
        </select>
        <select v-if="rack[side.door] === 'single'" v-model="rack[side.hinge]" class="input" :aria-label="`Anschlag der ${side.label}`" :title="side.seen">
          <option v-for="(text, k) in RACK_HINGE_LABELS" :key="k" :value="k">{{ text }}</option>
        </select>
      </div>
    </div>
    <span v-if="!open && (rack.frontDoor === 'single' || rack.backDoor === 'single')" class="hint">
      Anschlag gesehen von vorne vor der jeweiligen Seite.
    </span>
  </div>
</template>

<style scoped>
.rack-fields {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.dims {
  border: 0;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  min-width: 0;
}
.dims legend {
  padding: 0;
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}
.dims legend .faint {
  font-weight: 400;
}
.dims label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
  color: var(--text-muted);
  min-width: 0;
}
.dims .input {
  width: 100%;
  min-width: 0;
}
.error-text {
  color: var(--danger);
}
.hint {
  font-size: 12px;
  color: var(--text-faint);
  margin-top: -6px;
}
.warning-text {
  color: var(--warning);
}
</style>
