<script setup lang="ts">
/**
 * Kopf der Infrastruktur (Entscheid vom 04.12.2026): Titel und die Reiter «Pläne» und «Racks»; rechts daneben der Weg
 * bzw. weitere Angaben der Seite.
 */
defineProps<{ active: 'plans' | 'racks' }>();
</script>

<template>
  <div class="infra-head">
    <h1>Infrastruktur</h1>
    <nav class="infra-tabs" aria-label="Infrastruktur">
      <RouterLink to="/infrastructure/plans" class="infra-tab" :class="{ active: active === 'plans' }" :aria-current="active === 'plans' ? 'page' : undefined">
        Pläne
      </RouterLink>
      <RouterLink to="/infrastructure/racks" class="infra-tab" :class="{ active: active === 'racks' }" :aria-current="active === 'racks' ? 'page' : undefined">
        Racks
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
