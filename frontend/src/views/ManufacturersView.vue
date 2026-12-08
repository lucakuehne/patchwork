<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api, errorMessage } from '../api';
import ModalDialog from '../components/ModalDialog.vue';
import InfraTabs from '../components/plans/InfraTabs.vue';
import { useSession } from '../stores/session';
import { useToast } from '../stores/toast';
import type { Manufacturer } from '../types';

/**
 * Hersteller (Entscheid vom 08.12.2026): Name, Website und Bemerkung; heute für Modelle von Racks, später auch für andere
 * Geräte. Ein Hersteller mit Modellen lässt sich nicht löschen. Mit «Infrastruktur bearbeiten» öffnet ein Klick das
 * Bearbeiten.
 */
const session = useSession();
const toast = useToast();
const canEdit = computed(() => session.can('plansEdit'));

const manufacturers = ref<Manufacturer[]>([]);
const loading = ref(true);
const loadError = ref('');

async function load() {
  manufacturers.value = await api.get<Manufacturer[]>('/plans/manufacturers');
}
onMounted(async () => {
  try {
    await load();
  } catch (err) {
    loadError.value = errorMessage(err);
  } finally {
    loading.value = false;
  }
});

const search = ref('');
const shown = computed(() => {
  const q = search.value.trim().toLowerCase();
  return q ? manufacturers.value.filter((m) => [m.name, m.website, m.note].some((t) => t.toLowerCase().includes(q))) : manufacturers.value;
});
const countText = computed(() => {
  const total = manufacturers.value.length;
  return search.value.trim() ? `${shown.value.length} von ${total} Hersteller` : `${total} Hersteller`;
});
const modelsText = (n: number) => (n === 1 ? 'ein Modell' : `${n} Modelle`);

/* ---------- Anlegen, Bearbeiten, Löschen ---------- */
interface ManufacturerForm {
  id: string | null;
  modelCount: number;
  name: string;
  website: string;
  note: string;
}
const form = ref<ManufacturerForm | null>(null);
const formError = ref('');
const confirmDelete = ref(false);
const busy = ref(false);

function startCreate() {
  form.value = { id: null, modelCount: 0, name: '', website: '', note: '' };
  formError.value = '';
  confirmDelete.value = false;
}
function startEdit(m: Manufacturer) {
  if (!canEdit.value) return;
  form.value = { id: m.id, modelCount: m.modelCount, name: m.name, website: m.website, note: m.note };
  formError.value = '';
  confirmDelete.value = false;
}
const nameTaken = computed(() => {
  const f = form.value;
  const name = f?.name.trim().toLowerCase();
  return !!name && manufacturers.value.some((m) => m.id !== f!.id && m.name.trim().toLowerCase() === name);
});
const websiteInvalid = computed(() => {
  const w = form.value?.website.trim() ?? '';
  return !!w && !/^https?:\/\/\S+$/i.test(w);
});

async function saveForm() {
  const f = form.value;
  if (!f) return;
  const problems = [
    !f.name.trim() ? 'Ein Hersteller braucht einen Namen.' : '',
    nameTaken.value ? 'Diesen Hersteller gibt es schon.' : '',
    websiteInvalid.value ? 'Die Website beginnt mit http:// oder https://.' : '',
  ].filter(Boolean);
  if (problems.length) {
    formError.value = problems.join(' ');
    return;
  }
  busy.value = true;
  formError.value = '';
  try {
    const body = { name: f.name.trim(), website: f.website.trim(), note: f.note.trim() };
    const saved = f.id
      ? await api.put<{ id: string; name: string }>(`/plans/manufacturers/${f.id}`, body)
      : await api.post<{ id: string; name: string }>('/plans/manufacturers', body);
    toast.success(f.id ? 'Gespeichert' : `Hersteller «${saved.name}» angelegt`);
    form.value = null;
    await load();
  } catch (err) {
    formError.value = errorMessage(err);
  } finally {
    busy.value = false;
  }
}
async function deleteManufacturer() {
  const f = form.value;
  if (!f?.id) return;
  busy.value = true;
  try {
    await api.delete(`/plans/manufacturers/${f.id}`);
    toast.success(`Hersteller «${f.name}» gelöscht`);
    form.value = null;
    await load();
  } catch (err) {
    toast.error(err);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="page stack manufacturers-page">
    <InfraTabs active="manufacturers" class="page-head" />
    <div v-if="loadError" class="error-box">{{ loadError }}</div>

    <template v-else-if="!loading">
      <div class="filters">
        <input v-model="search" class="input search" type="search" placeholder="Hersteller suchen" aria-label="Hersteller suchen" autocomplete="off" />
        <span class="spacer" />
        <span class="muted small count">{{ countText }}</span>
        <button v-if="canEdit" class="btn btn-primary" type="button" @click="startCreate">+ Hersteller</button>
      </div>

      <div class="card table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Website</th>
              <th>Bemerkung</th>
              <th class="num">Modelle</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in shown" :key="m.id" :class="{ clickable: canEdit }" :data-manufacturer="m.id" @click="startEdit(m)">
              <td class="title-cell">
                <button v-if="canEdit" class="name-btn" type="button" @click.stop="startEdit(m)">{{ m.name }}</button>
                <strong v-else>{{ m.name }}</strong>
              </td>
              <td>
                <a v-if="m.website" :href="m.website" target="_blank" rel="noopener noreferrer" @click.stop>{{ m.website.replace(/^https?:\/\//i, '') }}</a>
              </td>
              <td class="note">{{ m.note }}</td>
              <td class="num">{{ m.modelCount }}</td>
            </tr>
            <tr v-if="!shown.length">
              <td colspan="4" class="none faint">
                <template v-if="manufacturers.length">Keine Hersteller gefunden.</template>
                <template v-else>Noch keine Hersteller{{ canEdit ? '. Lege sie mit «+ Hersteller» an.' : '.' }}</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <ModalDialog v-if="form" :title="form.id ? 'Hersteller bearbeiten' : 'Hersteller anlegen'" @close="form = null">
      <form class="stack" @submit.prevent="saveForm">
        <div class="field">
          <label for="manufacturer-name">Name</label>
          <input id="manufacturer-name" v-model="form.name" class="input" maxlength="60" />
          <span v-if="nameTaken" class="error-text small">Diesen Hersteller gibt es schon.</span>
        </div>
        <div class="field">
          <label for="manufacturer-website">Website</label>
          <input id="manufacturer-website" v-model="form.website" class="input" maxlength="200" placeholder="https://… (freiwillig)" />
          <span v-if="websiteInvalid" class="error-text small">Die Website beginnt mit http:// oder https://.</span>
        </div>
        <div class="field">
          <label for="manufacturer-note">Bemerkung</label>
          <textarea id="manufacturer-note" v-model="form.note" class="textarea" maxlength="500" rows="3" placeholder="z.B. Lieferant, Support-Nummer (freiwillig)" />
        </div>
        <div v-if="confirmDelete" class="confirm">
          <template v-if="form.modelCount">
            Der Hersteller hat noch {{ modelsText(form.modelCount) }} und lässt sich darum nicht löschen.
            <div class="row"><button class="btn btn-sm" type="button" @click="confirmDelete = false">Schliessen</button></div>
          </template>
          <template v-else>
            Hersteller «{{ form.name }}» löschen? Das lässt sich nicht rückgängig machen.
            <div class="row">
              <button class="btn btn-sm btn-danger" type="button" :disabled="busy" @click="deleteManufacturer">Löschen</button>
              <button class="btn btn-sm" type="button" @click="confirmDelete = false">Abbrechen</button>
            </div>
          </template>
        </div>
        <div v-if="formError" class="error-box" role="alert">{{ formError }}</div>
        <button type="submit" hidden />
      </form>
      <template #footer>
        <button v-if="form.id && !confirmDelete" class="btn btn-danger foot-left" type="button" @click="confirmDelete = true">Löschen</button>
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
.filters .search {
  width: auto;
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
.note {
  white-space: pre-wrap;
  color: var(--text-muted);
}
.none {
  text-align: center;
  padding: 28px 12px;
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
.error-text {
  color: var(--danger);
}
</style>
