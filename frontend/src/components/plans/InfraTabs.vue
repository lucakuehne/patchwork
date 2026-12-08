<script setup lang="ts">
/**
 * Kopf der Infrastruktur (Entscheide vom 04.12. und 08.12.2026): Titel und die Reiter «Pläne», «Racks», «Modelle» und
 * «Hersteller»; rechts daneben der Weg bzw. weitere Angaben der Seite.
 */
defineProps<{ active: 'plans' | 'racks' | 'models' | 'manufacturers' }>();
const tabs = [
  { key: 'plans', to: '/infrastructure/plans', label: 'Pläne' },
  { key: 'racks', to: '/infrastructure/racks', label: 'Racks' },
  { key: 'models', to: '/infrastructure/models', label: 'Modelle' },
  { key: 'manufacturers', to: '/infrastructure/manufacturers', label: 'Hersteller' },
] as const;
</script>

<template>
  <div class="infra-head">
    <h1>Infrastruktur</h1>
    <nav class="infra-tabs" aria-label="Infrastruktur">
      <RouterLink
        v-for="t in tabs"
        :key="t.key"
        :to="t.to"
        class="infra-tab"
        :class="{ active: active === t.key }"
        :aria-current="active === t.key ? 'page' : undefined"
      >
        {{ t.label }}
      </RouterLink>
    </nav>
    <slot />
  </div>
</template>

<style scoped>
.infra-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
}
.infra-head h1 {
  margin: 0;
}
.infra-tabs {
  display: inline-flex;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--surface);
}
.infra-tab {
  padding: 5px 14px;
  color: var(--text-muted);
  text-decoration: none;
  font-size: 14px;
  border-right: 1px solid var(--border);
}
.infra-tab:last-child {
  border-right: 0;
}
.infra-tab:hover {
  background: var(--surface-hover);
}
.infra-tab.active {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}
</style>
