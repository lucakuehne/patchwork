<script setup lang="ts">
import { computed } from 'vue';
import { RACK_AIRFLOW_LABELS, RACK_HINGE_LABELS, RACK_MOUNTING_LABELS, RACK_NUMBERING_LABELS, RACK_SIDE_KEYS, RACK_SIDE_LABELS } from '../../plans/geometry';
import { rackInnerProblems } from '../../plans/racks';
import type { PlanRackSpec } from '../../types';

/**
 * Technische Angaben eines Racks zum Bearbeiten, bei Rack und Modell (Entscheide vom 04.12. und 08.12.2026): Montage,
 * Höheneinheiten, Nummerierung, Masse aussen und innen (mm), Eigen- und Maximalgewicht (kg), Luftstrom und die vier Seiten
 * (offen, Wand oder Tür). Ändert das übergebene Objekt direkt; Zahlen gelten erst, wenn sie in den Grenzen liegen.
 */
const props = defineProps<{ rack: PlanRackSpec; idPrefix: string }>();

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
const id = (name: string) => `${props.idPrefix}-${name}`;
</script>

<template>
  <div class="rack-spec-fields">
    <div class="field">
      <label :for="id('mounting')">Montage</label>
      <select :id="id('mounting')" v-model="rack.mounting" class="input">
        <option v-for="(text, k) in RACK_MOUNTING_LABELS" :key="k" :value="k">{{ text }}</option>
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
        <label :for="id('weight')">Eigengewicht in kg</label>
        <input :id="id('weight')" v-model.number="weight" class="input" type="number" min="0" step="0.1" placeholder="freiwillig" />
      </div>
      <div class="field">
        <label :for="id('max-weight')">Maximalgewicht in kg</label>
        <input :id="id('max-weight')" v-model.number="maxWeight" class="input" type="number" min="0" step="1" placeholder="freiwillig" />
      </div>
    </div>
    <div class="field">
      <label :for="id('airflow')">Luftstrom</label>
      <select :id="id('airflow')" v-model="rack.airflow" class="input">
        <option v-for="(text, k) in RACK_AIRFLOW_LABELS" :key="k" :value="k">{{ text }}</option>
      </select>
    </div>
    <fieldset class="sides">
      <legend>Seiten</legend>
      <div v-for="side in RACK_SIDE_KEYS" :key="side.key" class="side">
        <label :for="id(`${side.key}-side`)">{{ side.label }}</label>
        <select :id="id(`${side.key}-side`)" v-model="rack[side.side]" class="input">
          <option v-for="(text, k) in RACK_SIDE_LABELS" :key="k" :value="k">{{ text }}</option>
        </select>
        <select
          v-if="rack[side.side] === 'single'"
          v-model="rack[side.hinge]"
          class="input"
          :aria-label="`Anschlag der Tür ${side.label.toLowerCase()}`"
          title="von aussen vor dieser Seite gesehen"
        >
          <option v-for="(text, k) in RACK_HINGE_LABELS" :key="k" :value="k">{{ text }}</option>
        </select>
      </div>
    </fieldset>
    <span v-if="RACK_SIDE_KEYS.some((s) => rack[s.side] === 'single')" class="hint">Anschlag von aussen vor der jeweiligen Seite gesehen.</span>
  </div>
</template>

<style scoped>
.rack-spec-fields {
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
.sides {
  border: 0;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  min-width: 0;
}
.sides legend {
  padding: 0;
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}
.side {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.side label {
  font-size: 12px;
  color: var(--text-muted);
}
</style>
