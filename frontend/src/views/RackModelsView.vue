<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, errorMessage } from '../api';
import ModalDialog from '../components/ModalDialog.vue';
import InfraTabs from '../components/plans/InfraTabs.vue';
import RackSpecFields from '../components/plans/RackSpecFields.vue';
import { RACK_DEFAULTS, RACK_MOUNTING_LABELS } from '../plans/geometry';
import { formatDimensions, modelLabel, rackFacts, rackInnerProblems, rackSpec } from '../plans/racks';
import { useSession } from '../stores/session';
import { useToast } from '../stores/toast';
import type { Manufacturer, PlanRackSpec, RackModel } from '../types';

/**
 * Modelle von Racks (Entscheid vom 08.12.2026): Hersteller, Bezeichnung, Artikelnummer und alle technischen Angaben eines
 * Racks. Ein Rack mit Modell übernimmt diese Angaben; eine Änderung am Modell gilt für alle seine Racks. Ein Modell mit
 * Racks lässt sich nicht löschen. Adresse: /infrastructure/models?model=<id>
 */
const session = useSession();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const canEdit = computed(() => session.can('plansEdit'));

const models = ref<RackModel[]>([]);
const manufacturers = ref<Manufacturer[]>([]);
const loading = ref(true);
const loadError = ref('');

async function load() {
  [models.value, manufacturers.value] = await Promise.all([api.get<RackModel[]>('/plans/rack-models'), api.get<Manufacturer[]>('/plans/manufacturers')]);
}
onMounted(async () => {
  try {
    await load();
    const wanted = typeof route.query.model === 'string' ? models.value.find((m) => m.id === route.query.model) : undefined;
    if (wanted) detailId.value = wanted.id;
  } catch (err) {
    loadError.value = errorMessage(err);
  } finally {
    loading.value = false;
  }
});

/* ---------- Suche und Filter ---------- */
const search = ref('');
const filterManufacturer = ref('');
const shown = computed(() => {
  const q = search.value.trim().toLowerCase();
  return models.value.filter((m) => {
    if (filterManufacturer.value && m.manufacturerId !== filterManufacturer.value) return false;
    if (!q) return true;
    return [m.manufacturer, m.name, m.articleNumber, RACK_MOUNTING_LABELS[m.mounting]].some((text) => text.toLowerCase().includes(q));
  });
});
const countText = computed(() => {
  const n = shown.value.length;
  const total = models.value.length;
  const word = (k: number) => (k === 1 ? 'Modell' : 'Modelle');
  return search.value.trim() || filterManufacturer.value ? `${n} von ${total} ${word(total)}` : `${total} ${word(total)}`;
});
const racksText = (n: number) => (n === 1 ? 'ein Rack' : `${n} Racks`);
/** «bei einem Rack», «bei 3 Racks» */
const racksDative = (n: number) => (n === 1 ? 'einem Rack' : `${n} Racks`);

/* ---------- Ansehen ---------- */
const detailId = ref<string | null>(null);
const detail = computed(() => models.value.find((m) => m.id === detailId.value) ?? null);
const confirmDelete = ref(false);
const busy = ref(false);
watch(detailId, (id) => {
  confirmDelete.value = false;
  if ((route.query.model ?? null) !== id) void router.replace({ query: id ? { model: id } : {} });
});
async function deleteModel(m: RackModel) {
  busy.value = true;
  try {
    await api.delete(`/plans/rack-models/${m.id}`);
    toast.success(`Modell «${modelLabel(m)}» gelöscht`);
    detailId.value = null;
    await load();
  } catch (err) {
    toast.error(err);
  } finally {
    busy.value = false;
  }
}

/* ---------- Anlegen und Bearbeiten ---------- */
interface ModelForm {
  id: string | null;
  rackCount: number;
  manufacturerId: string;
  name: string;
  articleNumber: string;
  spec: PlanRackSpec;
}
const form = ref<ModelForm | null>(null);
const formError = ref('');

function startCreate() {
  const manufacturerId = filterManufacturer.value || (manufacturers.value.length === 1 ? manufacturers.value[0]!.id : '');
  const { description: _d, modelId: _m, ...spec } = RACK_DEFAULTS;
  form.value = { id: null, rackCount: 0, manufacturerId, name: '', articleNumber: '', spec: { ...spec } };
  formError.value = '';
}
function startEdit(m: RackModel) {
  form.value = { id: m.id, rackCount: m.rackCount, manufacturerId: m.manufacturerId, name: m.name, articleNumber: m.articleNumber, spec: rackSpec(m) };
  formError.value = '';
  detailId.value = null;
}
const formNameTaken = computed(() => {
  const f = form.value;
  const name = f?.name.trim().toLowerCase();
  return !!name && models.value.some((m) => m.id !== f!.id && m.manufacturerId === f!.manufacturerId && m.name.trim().toLowerCase() === name);
});

async function saveForm() {
  const f = form.value;
  if (!f) return;
  const problems = [
    !f.manufacturerId ? 'Bitte den Hersteller wählen.' : '',
    !f.name.trim() ? 'Ein Modell braucht eine Bezeichnung.' : '',
    formNameTaken.value ? 'Dieses Modell gibt es beim Hersteller schon.' : '',
    ...rackInnerProblems(f.spec).map((p) => `${p}.`),
  ].filter(Boolean);
  if (problems.length) {
    formError.value = problems.join(' ');
    return;
  }
  busy.value = true;
  formError.value = '';
  try {
    const body = { ...f.spec, manufacturerId: f.manufacturerId, name: f.name.trim(), articleNumber: f.articleNumber.trim() };
    const saved = f.id
      ? await api.put<{ id: string; name: string; racks: number }>(`/plans/rack-models/${f.id}`, body)
      : await api.post<{ id: string; name: string }>('/plans/rack-models', body);
    toast.success(f.id ? (f.rackCount ? `Gespeichert, gilt für ${racksText(f.rackCount)}` : 'Gespeichert') : `Modell «${saved.name}» angelegt`);
    form.value = null;
    await load();
    detailId.value = saved.id;
  } catch (err) {
    formError.value = errorMessage(err);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="page stack models-page">
    <InfraTabs active="models" class="page-head" />
    <div v-if="loadError" class="error-box">{{ loadError }}</div>

    <template v-else-if="!loading">
      <div class="filters">
        <input v-model="search" class="input search" type="search" placeholder="Modell suchen" aria-label="Modell suchen" autocomplete="off" />
        <select v-if="manufacturers.length" v-model="filterManufacturer" class="input" aria-label="Hersteller">
          <option value="">Alle Hersteller</option>
          <option v-for="m in manufacturers" :key="m.id" :value="m.id">{{ m.name }}</option>
        </select>
        <span class="spacer" />
        <span class="muted small count">{{ countText }}</span>
        <button
          v-if="canEdit"
          class="btn btn-primary"
          type="button"
          :disabled="!manufacturers.length"
          :title="manufacturers.length ? undefined : 'Zuerst unter «Hersteller» einen Hersteller anlegen'"
          @click="startCreate"
        >
          + Modell
        </button>
      </div>

      <div class="card table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Hersteller</th>
              <th>Bezeichnung</th>
              <th>Montage</th>
              <th class="num">HE</th>
              <th>Aussen (B × T × H)</th>
              <th class="num">Racks</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in shown" :key="m.id" class="clickable" :data-model="m.id" @click="detailId = m.id">
              <td>{{ m.manufacturer }}</td>
              <td class="title-cell">
                <button class="name-btn" type="button" @click.stop="detailId = m.id">{{ m.name }}</button>
                <div v-if="m.articleNumber" class="faint small">{{ m.articleNumber }}</div>
              </td>
              <td>{{ RACK_MOUNTING_LABELS[m.mounting] }}</td>
              <td class="num">{{ m.units }}</td>
              <td class="dims">{{ formatDimensions(m.outerWidth, m.outerDepth, m.outerHeight) }}</td>
              <td class="num">{{ m.rackCount }}</td>
            </tr>
            <tr v-if="!shown.length">
              <td colspan="6" class="none faint">
                <template v-if="models.length">Keine Modelle gefunden.</template>
                <template v-else-if="!manufacturers.length">Noch keine Modelle. Lege zuerst unter «Hersteller» einen Hersteller an.</template>
                <template v-else>Noch keine Modelle{{ canEdit ? '. Lege sie mit «+ Modell» an.' : '.' }}</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Angaben eines Modells -->
    <ModalDialog v-if="detail" :title="modelLabel(detail)" @close="detailId = null">
      <div class="stack detail">
        <dl class="facts">
          <dt>Hersteller</dt>
          <dd>{{ detail.manufacturer }}</dd>
          <dt>Bezeichnung</dt>
          <dd>{{ detail.name }}</dd>
          <template v-if="detail.articleNumber">
            <dt>Artikelnummer</dt>
            <dd>{{ detail.articleNumber }}</dd>
          </template>
          <template v-for="f in rackFacts(detail)" :key="f.label">
            <dt>{{ f.label }}</dt>
            <dd>{{ f.value }}</dd>
          </template>
          <dt>Racks</dt>
          <dd>{{ detail.rackCount || 'keine' }}</dd>
        </dl>
        <div v-if="confirmDelete" class="confirm">
          <template v-if="detail.rackCount">
            Das Modell ist noch bei {{ racksDative(detail.rackCount) }} eingetragen und lässt sich darum nicht löschen.
            <div class="row"><button class="btn btn-sm" type="button" @click="confirmDelete = false">Schliessen</button></div>
          </template>
          <template v-else>
            Modell «{{ modelLabel(detail) }}» löschen? Das lässt sich nicht rückgängig machen.
            <div class="row">
              <button class="btn btn-sm btn-danger" type="button" :disabled="busy" @click="deleteModel(detail)">Löschen</button>
              <button class="btn btn-sm" type="button" @click="confirmDelete = false">Abbrechen</button>
            </div>
          </template>
        </div>
      </div>
      <template #footer>
        <button v-if="canEdit && !confirmDelete" class="btn btn-danger foot-left" type="button" @click="confirmDelete = true">Löschen</button>
        <button v-if="canEdit" class="btn btn-primary" type="button" @click="startEdit(detail)">Bearbeiten</button>
        <button v-else class="btn" type="button" @click="detailId = null">Schliessen</button>
      </template>
    </ModalDialog>

    <!-- Anlegen und Bearbeiten -->
    <ModalDialog v-if="form" :title="form.id ? 'Modell bearbeiten' : 'Modell anlegen'" wide @close="form = null">
      <form class="stack" @submit.prevent="saveForm">
        <div class="field">
          <label for="model-form-manufacturer">Hersteller</label>
          <select id="model-form-manufacturer" v-model="form.manufacturerId" class="input">
            <option value="" disabled>Hersteller wählen</option>
            <option v-for="m in manufacturers" :key="m.id" :value="m.id">{{ m.name }}</option>
          </select>
        </div>
        <div class="pair">
          <div class="field">
            <label for="model-form-name">Bezeichnung</label>
            <input id="model-form-name" v-model="form.name" class="input" maxlength="60" placeholder="z.B. NetShelter SX 42U" />
            <span v-if="formNameTaken" class="error-text small">Dieses Modell gibt es beim Hersteller schon.</span>
          </div>
          <div class="field">
            <label for="model-form-article">Artikelnummer</label>
            <input id="model-form-article" v-model="form.articleNumber" class="input" maxlength="60" placeholder="freiwillig" />
          </div>
        </div>
        <span v-if="form.id && form.rackCount" class="hint">Änderungen gelten sofort für {{ racksText(form.rackCount) }} mit diesem Modell.</span>
        <RackSpecFields :rack="form.spec" id-prefix="model-form" />
        <div v-if="formError" class="error-box" role="alert">{{ formError }}</div>
        <button type="submit" hidden />
      </form>
      <template #footer>
        <button class="btn" type="button" @click="form = null">Abbrechen</button>
        <button class="btn btn-primary" type="button" :disabled="busy" @click="saveForm">{{ form.id ? 'Speichern' : 'Anlegen' }}</button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.filters .input {
  width: auto;
  min-width: 150px;
}
.filters .search {
  min-width: 220px;
}
.spacer {
  flex: 1;
}
.count,
.dims {
  white-space: nowrap;
}
.num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.name-btn {
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  font-weight: 600;
  color: var(--text);
  cursor: pointer;
  text-align: left;
}
.name-btn:hover {
  color: var(--accent);
}
.none {
  text-align: center;
  padding: 28px 12px;
}
.detail {
  gap: 10px;
}
.facts {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 5px 16px;
  font-size: 14px;
  margin: 0;
}
.facts dt {
  color: var(--text-muted);
}
.facts dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}
.confirm {
  background: var(--danger-soft);
  color: var(--danger);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  font-size: 13px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.foot-left {
  margin-right: auto;
}
.pair {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 8px;
}
.error-text {
  color: var(--danger);
}
.hint {
  font-size: 12px;
  color: var(--text-faint);
}
@media (max-width: 600px) {
  .pair {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
