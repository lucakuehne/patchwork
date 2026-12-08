<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, errorMessage } from '../api';
import ModalDialog from '../components/ModalDialog.vue';
import InfraTabs from '../components/plans/InfraTabs.vue';
import RackFields from '../components/plans/RackFields.vue';
import { RACK_MOUNTING_LABELS, isPlaced } from '../plans/geometry';
import { formatKg, newRackDetails, rackDetails, rackFacts, rackInnerProblems, type PlanRackDetails } from '../plans/racks';
import { useSession } from '../stores/session';
import { useToast } from '../stores/toast';
import type { PlanRackListItem, PlanTreeSite, RackModel } from '../types';

/**
 * Racks (Entscheid vom 04.12.2026): alle Racks mit Modell, Typ, Höheneinheiten, Ort (Standort · Gebäude · Stockwerk ·
 * Raum) und Eigengewicht; Suche und Filter nach Standort, Gebäude, Stockwerk und Hersteller (08.12.2026). Ein Klick zeigt die Angaben, «Im Plan zeigen» öffnet
 * den Plan beim Rack. Mit «Infrastruktur bearbeiten» anlegen, ändern und löschen; ein neues Rack (oder eines in einem
 * anderen Stockwerk) steht im Plan unter «Noch zu platzieren». Adresse: /infrastructure/racks?rack=<id>
 */
const session = useSession();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const canEdit = computed(() => session.can('plansEdit'));

const racks = ref<PlanRackListItem[]>([]);
const tree = ref<PlanTreeSite[]>([]);
const models = ref<RackModel[]>([]);
const loading = ref(true);
const loadError = ref('');

async function load() {
  [racks.value, tree.value, models.value] = await Promise.all([
    api.get<PlanRackListItem[]>('/plans/racks'),
    api.get<PlanTreeSite[]>('/plans'),
    api.get<RackModel[]>('/plans/rack-models'),
  ]);
}
onMounted(async () => {
  try {
    await load();
    const wanted = typeof route.query.rack === 'string' ? racks.value.find((r) => r.id === route.query.rack) : undefined;
    if (wanted) detailId.value = wanted.id;
  } catch (err) {
    loadError.value = errorMessage(err);
  } finally {
    loading.value = false;
  }
});

/** Standort und Gebäude je Stockwerk, für Filter und Auswahl */
const floorPlaces = computed(() => {
  const map = new Map<string, { siteId: string; buildingId: string }>();
  for (const s of tree.value) for (const b of s.buildings) for (const f of b.floors) map.set(f.id, { siteId: s.id, buildingId: b.id });
  return map;
});
const hasFloors = computed(() => floorPlaces.value.size > 0);
const buildingsOf = (siteId: string) => tree.value.find((s) => s.id === siteId)?.buildings ?? [];
const floorsOf = (siteId: string, buildingId: string) => buildingsOf(siteId).find((b) => b.id === buildingId)?.floors ?? [];

/* ---------- Suche und Filter ---------- */
const search = ref('');
const filterSite = ref('');
const filterBuilding = ref('');
const filterFloor = ref('');
const onlyUnplaced = ref(false);
const filterManufacturer = ref('');
/** Hersteller mit Racks, für den Filter */
const manufacturers = computed(() => {
  const map = new Map<string, string>();
  for (const r of racks.value) if (r.manufacturerId && r.manufacturer) map.set(r.manufacturerId, r.manufacturer);
  return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
});
watch(filterSite, () => {
  filterBuilding.value = '';
  filterFloor.value = '';
});
watch(filterBuilding, () => (filterFloor.value = ''));

const shown = computed(() => {
  const q = search.value.trim().toLowerCase();
  return racks.value.filter((r) => {
    const place = floorPlaces.value.get(r.floorId);
    if (filterSite.value && place?.siteId !== filterSite.value) return false;
    if (filterBuilding.value && place?.buildingId !== filterBuilding.value) return false;
    if (filterFloor.value && r.floorId !== filterFloor.value) return false;
    if (onlyUnplaced.value && isPlaced(r)) return false;
    if (filterManufacturer.value && r.manufacturerId !== filterManufacturer.value) return false;
    if (!q) return true;
    return [r.name, r.description, r.room ?? '', RACK_MOUNTING_LABELS[r.mounting], r.model ?? ''].some((text) => text.toLowerCase().includes(q));
  });
});
const filtered = computed(() => !!(search.value.trim() || filterSite.value || onlyUnplaced.value || filterManufacturer.value));
const countText = computed(() => {
  const n = shown.value.length;
  const total = racks.value.length;
  const word = (k: number) => (k === 1 ? 'Rack' : 'Racks');
  return filtered.value ? `${n} von ${total} ${word(total)}` : `${total} ${word(total)}`;
});

/** Ort: Standort · Gebäude · Stockwerk · Raum; ohne Lage «noch nicht platziert» */
const place = (r: PlanRackListItem) => [r.site, r.building, r.floor, isPlaced(r) ? r.room : 'noch nicht platziert'].filter(Boolean).join(' · ');
function weights(r: PlanRackListItem) {
  if (r.weight === null && r.maxWeight === null) return '–';
  return `${formatKg(r.weight) ?? '–'} / ${formatKg(r.maxWeight) ?? '–'}`;
}

/* ---------- Ansehen ---------- */
const detailId = ref<string | null>(null);
const detail = computed(() => racks.value.find((r) => r.id === detailId.value) ?? null);
const confirmDelete = ref(false);
const busy = ref(false);
function openDetail(r: PlanRackListItem) {
  detailId.value = r.id;
}
function closeDetail() {
  detailId.value = null;
}
watch(detailId, (id) => {
  confirmDelete.value = false;
  if ((route.query.rack ?? null) !== id) void router.replace({ query: id ? { rack: id } : {} });
});
function showInPlan(r: PlanRackListItem) {
  void router.push({ path: '/infrastructure/plans', query: { floor: r.floorId, rack: r.id } });
}
async function deleteRack(r: PlanRackListItem) {
  busy.value = true;
  try {
    await api.delete(`/plans/racks/${r.id}`);
    toast.success(`Rack «${r.name}» gelöscht`);
    detailId.value = null;
    await load();
  } catch (err) {
    toast.error(err);
  } finally {
    busy.value = false;
  }
}

/* ---------- Anlegen und Bearbeiten ---------- */
interface RackForm {
  id: string | null;
  originalFloorId: string | null;
  siteId: string;
  buildingId: string;
  floorId: string;
  details: PlanRackDetails;
}
const form = ref<RackForm | null>(null);
const formError = ref('');

/** Vorschlag für ein neues Rack: der Ort der Filter, sonst der einzige mögliche */
function startCreate() {
  const siteId = filterSite.value || (tree.value.length === 1 ? tree.value[0]!.id : '');
  const buildings = siteId ? buildingsOf(siteId) : [];
  const buildingId = filterBuilding.value || (buildings.length === 1 ? buildings[0]!.id : '');
  const floors = siteId && buildingId ? floorsOf(siteId, buildingId) : [];
  const floorId = filterFloor.value || (floors.length === 1 ? floors[0]!.id : '');
  form.value = { id: null, originalFloorId: null, siteId, buildingId, floorId, details: newRackDetails() };
  formError.value = '';
}
function startEdit(r: PlanRackListItem) {
  const p = floorPlaces.value.get(r.floorId);
  form.value = {
    id: r.id,
    originalFloorId: r.floorId,
    siteId: p?.siteId ?? '',
    buildingId: p?.buildingId ?? '',
    floorId: r.floorId,
    details: rackDetails(r),
  };
  formError.value = '';
  detailId.value = null;
}
function onFormSite() {
  if (!form.value) return;
  form.value.buildingId = '';
  form.value.floorId = '';
}
function onFormBuilding() {
  if (form.value) form.value.floorId = '';
}
const formNameTaken = computed(() => {
  const f = form.value;
  const name = f?.details.name.trim().toLowerCase();
  return !!name && racks.value.some((r) => r.id !== f!.id && r.floorId === f!.floorId && r.name.trim().toLowerCase() === name);
});
const formMoves = computed(() => !!form.value?.id && form.value.floorId !== form.value.originalFloorId);

async function saveForm() {
  const f = form.value;
  if (!f) return;
  const problems = [
    !f.floorId ? 'Bitte das Stockwerk wählen.' : '',
    !f.details.name.trim() ? 'Ein Rack braucht einen Namen.' : '',
    formNameTaken.value ? 'Dieses Rack gibt es im Stockwerk schon.' : '',
    ...rackInnerProblems(f.details).map((p) => `${p}.`),
  ].filter(Boolean);
  if (problems.length) {
    formError.value = problems.join(' ');
    return;
  }
  busy.value = true;
  formError.value = '';
  try {
    const details = { ...f.details, name: f.details.name.trim(), description: f.details.description.trim() };
    const saved = f.id
      ? await api.put<{ id: string; name: string }>(`/plans/racks/${f.id}`, formMoves.value ? { ...details, floorId: f.floorId } : details)
      : await api.post<{ id: string; name: string }>(`/plans/floors/${f.floorId}/racks`, details);
    toast.success(f.id ? 'Gespeichert' : `Rack «${saved.name}» angelegt`);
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
  <div class="page stack racks-page">
    <InfraTabs active="racks" class="page-head" />
    <div v-if="loadError" class="error-box">{{ loadError }}</div>

    <template v-else-if="!loading">
      <div class="filters">
        <input v-model="search" class="input search" type="search" placeholder="Rack suchen" aria-label="Rack suchen" autocomplete="off" />
        <select v-model="filterSite" class="input" aria-label="Standort">
          <option value="">Alle Standorte</option>
          <option v-for="s in tree" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
        <select v-model="filterBuilding" class="input" aria-label="Gebäude" :disabled="!filterSite">
          <option value="">Alle Gebäude</option>
          <option v-for="b in buildingsOf(filterSite)" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <select v-model="filterFloor" class="input" aria-label="Stockwerk" :disabled="!filterBuilding">
          <option value="">Alle Stockwerke</option>
          <option v-for="fl in floorsOf(filterSite, filterBuilding)" :key="fl.id" :value="fl.id">{{ fl.name }}</option>
        </select>
        <select v-if="manufacturers.length" v-model="filterManufacturer" class="input" aria-label="Hersteller">
          <option value="">Alle Hersteller</option>
          <option v-for="m in manufacturers" :key="m.id" :value="m.id">{{ m.name }}</option>
        </select>
        <label class="checkbox small"><input v-model="onlyUnplaced" type="checkbox" /> Nur noch zu platzieren</label>
        <span class="spacer" />
        <span class="muted small count">{{ countText }}</span>
        <button
          v-if="canEdit"
          class="btn btn-primary"
          type="button"
          :disabled="!hasFloors"
          :title="hasFloors ? undefined : 'Zuerst unter «Pläne» ein Stockwerk anlegen'"
          @click="startCreate"
        >
          + Rack
        </button>
      </div>

      <div class="card table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Modell</th>
              <th>Montage</th>
              <th class="num">HE</th>
              <th>Ort</th>
              <th class="num">Eigengewicht / max.</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in shown" :key="r.id" class="clickable" :data-rack="r.id" @click="openDetail(r)">
              <td class="title-cell">
                <button class="name-btn" type="button" @click.stop="openDetail(r)">{{ r.name }}</button>
                <div v-if="r.description" class="faint small desc">{{ r.description }}</div>
              </td>
              <td :class="{ faint: !r.model }">{{ r.model ?? '–' }}</td>
              <td>{{ RACK_MOUNTING_LABELS[r.mounting] }}</td>
              <td class="num">{{ r.units }}</td>
              <td :class="{ unplaced: !isPlaced(r) }">{{ place(r) }}</td>
              <td class="num">{{ weights(r) }}</td>
            </tr>
            <tr v-if="!shown.length">
              <td colspan="6" class="none faint">
                <template v-if="racks.length">Keine Racks gefunden.</template>
                <template v-else-if="!hasFloors">Noch keine Racks. Lege zuerst unter «Pläne» einen Standort mit Gebäude und Stockwerk an.</template>
                <template v-else>Noch keine Racks{{ canEdit ? '. Lege sie mit «+ Rack» oder im Plan mit dem Werkzeug «Rack» an.' : '.' }}</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Angaben eines Racks -->
    <ModalDialog v-if="detail" :title="detail.name" @close="closeDetail">
      <div class="stack detail">
        <span class="muted small">{{ place(detail) }}</span>
        <p v-if="detail.description" class="description">{{ detail.description }}</p>
        <dl class="facts">
          <template v-for="f in rackFacts(detail, detail.model)" :key="f.label">
            <dt>{{ f.label }}</dt>
            <dd>{{ f.value }}</dd>
          </template>
        </dl>
        <div v-if="confirmDelete" class="confirm">
          Rack «{{ detail.name }}» löschen? Das lässt sich nicht rückgängig machen.
          <div class="row">
            <button class="btn btn-sm btn-danger" type="button" :disabled="busy" @click="deleteRack(detail)">Löschen</button>
            <button class="btn btn-sm" type="button" @click="confirmDelete = false">Abbrechen</button>
          </div>
        </div>
      </div>
      <template #footer>
        <button v-if="canEdit && !confirmDelete" class="btn btn-danger foot-left" type="button" @click="confirmDelete = true">Löschen</button>
        <button v-if="canEdit" class="btn" type="button" @click="startEdit(detail)">Bearbeiten</button>
        <button class="btn btn-primary" type="button" @click="showInPlan(detail)">Im Plan zeigen</button>
      </template>
    </ModalDialog>

    <!-- Anlegen und Bearbeiten -->
    <ModalDialog v-if="form" :title="form.id ? 'Rack bearbeiten' : 'Rack anlegen'" wide @close="form = null">
      <form class="stack" @submit.prevent="saveForm">
        <fieldset class="place">
          <legend>Ort</legend>
          <select v-model="form.siteId" class="input" aria-label="Standort des Racks" @change="onFormSite">
            <option value="" disabled>Standort wählen</option>
            <option v-for="s in tree" :key="s.id" :value="s.id">{{ s.name }}</option>
          </select>
          <select v-model="form.buildingId" class="input" aria-label="Gebäude des Racks" :disabled="!form.siteId" @change="onFormBuilding">
            <option value="" disabled>Gebäude wählen</option>
            <option v-for="b in buildingsOf(form.siteId)" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
          <select v-model="form.floorId" class="input" aria-label="Stockwerk des Racks" :disabled="!form.buildingId">
            <option value="" disabled>Stockwerk wählen</option>
            <option v-for="fl in floorsOf(form.siteId, form.buildingId)" :key="fl.id" :value="fl.id">{{ fl.name }}</option>
          </select>
        </fieldset>
        <span v-if="!form.id || formMoves" class="hint">
          {{ form.id ? 'Im anderen Stockwerk kommt das Rack wieder' : 'Das Rack kommt im Plan des Stockwerks' }} unter «Noch zu platzieren»; dort setzt du es an
          seinen Platz.
        </span>
        <RackFields :rack="form.details" id-prefix="rack-form" :name-taken="formNameTaken" :models="models" />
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
.count {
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
.desc {
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 420px;
}
td.unplaced {
  color: var(--warning);
}
.none {
  text-align: center;
  padding: 28px 12px;
}
.detail {
  gap: 10px;
}
.description {
  margin: 0;
  white-space: pre-wrap;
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
.place {
  border: 0;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}
.place legend {
  padding: 0;
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}
@media (max-width: 600px) {
  .place {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
