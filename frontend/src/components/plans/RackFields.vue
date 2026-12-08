<script setup lang="ts">
import { computed } from 'vue';
import RackSpecFields from './RackSpecFields.vue';
import { chooseModel, type PlanRackDetails } from '../../plans/racks';
import type { RackModel } from '../../types';

/**
 * Angaben eines Racks zum Bearbeiten (Entscheide vom 04.12. und 08.12.2026), im Plan rechts und im Fenster der Liste:
 * Name, Beschreibung, Modell und die technischen Angaben. Mit Modell kommen diese vom Modell und sind gesperrt; ohne
 * Modell gibt man sie frei ein. Ändert das übergebene Objekt direkt.
 */
const props = defineProps<{ rack: PlanRackDetails; idPrefix: string; nameTaken?: boolean; models: RackModel[] }>();

const id = (name: string) => `${props.idPrefix}-${name}`;

/** Modelle nach Hersteller gruppiert (die Liste kommt schon sortiert) */
const groups = computed(() => {
  const map = new Map<string, RackModel[]>();
  for (const m of props.models) map.set(m.manufacturer, [...(map.get(m.manufacturer) ?? []), m]);
  return [...map.entries()].map(([manufacturer, models]) => ({ manufacturer, models }));
});
/** Ein Modell, das es nicht mehr gibt (gleichzeitig gelöscht), zählt wie «ohne Modell» */
const model = computed(() => props.models.find((m) => m.id === props.rack.modelId) ?? null);
const modelId = computed({
  get: () => props.rack.modelId ?? '',
  set: (v: string) => chooseModel(props.rack, props.models.find((m) => m.id === v) ?? null),
});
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
      <label :for="id('model')">Modell</label>
      <select :id="id('model')" v-model="modelId" class="input">
        <option value="">Ohne Modell</option>
        <optgroup v-for="g in groups" :key="g.manufacturer" :label="g.manufacturer">
          <option v-for="m in g.models" :key="m.id" :value="m.id">{{ m.manufacturer }} {{ m.name }}</option>
        </optgroup>
      </select>
      <span v-if="model" class="hint">Die Angaben unten kommen vom Modell; ändern unter «Infrastruktur» → «Modelle».</span>
      <span v-else-if="!models.length" class="hint">Modelle legst du unter «Infrastruktur» → «Modelle» an.</span>
    </div>
    <fieldset class="spec" :disabled="!!model">
      <RackSpecFields :rack="rack" :id-prefix="idPrefix" />
    </fieldset>
  </div>
</template>

<style scoped>
.rack-fields {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.spec {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.spec:disabled {
  opacity: 0.75;
}
/* Gesperrt (Angaben vom Modell): auch Zahlenfelder sichtbar grau, nicht nur die Auswahlen */
.spec:disabled :deep(.input) {
  background: var(--surface-2);
  color: var(--text-muted);
  cursor: not-allowed;
}
.error-text {
  color: var(--danger);
}
.hint {
  font-size: 12px;
  color: var(--text-faint);
}
</style>
