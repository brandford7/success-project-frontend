<script setup lang="ts">
import type { LeagueFacet } from "~/utils/tipFilters";
// League choices for the current view, with tip counts when known and a search box. Used in the desktop popover and
// the mobile filters sheet. Selecting applies at once.
const props = defineProps<{ leagues: LeagueFacet[]; selected: string; countsKnown: boolean }>();
const emit = defineEmits<{ select: [string] }>();
const term = ref("");
const id = useId();
const shown = computed(() => {
  const t = term.value.trim().toLowerCase();
  return t ? props.leagues.filter((l) => l.name.toLowerCase().includes(t) || (l.country ?? "").toLowerCase().includes(t)) : props.leagues;
});
const total = computed(() => props.leagues.reduce((n, l) => n + l.count, 0));
</script>

<template>
  <div>
    <label :for="`${id}-q`" class="sr-only">Search leagues</label>
    <div class="relative">
      <UiIcon name="search" :size="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input :id="`${id}-q`" v-model="term" type="search" class="input pl-9" placeholder="Search leagues" autocomplete="off" />
    </div>
    <ul class="mt-2 max-h-[min(50dvh,22rem)] overflow-y-auto" :aria-label="`Leagues, ${leagues.length}`">
      <li v-if="!term">
        <button type="button" class="league-opt" :aria-pressed="!selected" @click="emit('select', '')">
          <span class="font-semibold">All leagues</span>
          <span v-if="countsKnown" class="tabular-nums text-muted">{{ total }}</span>
        </button>
      </li>
      <li v-for="l in shown" :key="l.name">
        <button type="button" class="league-opt" :aria-pressed="selected === l.name" @click="emit('select', l.name)">
          <span class="min-w-0"><span class="font-semibold">{{ l.name }}</span><span v-if="l.country" class="ml-2 text-xs text-muted">{{ l.country }}</span></span>
          <span v-if="countsKnown" class="tabular-nums text-muted">{{ l.count }}<span class="sr-only"> tips</span></span>
          <UiIcon v-if="selected === l.name" name="check" :size="16" class="text-primary" />
        </button>
      </li>
      <li v-if="!shown.length" class="px-2 py-3 text-sm text-muted">No league matches “{{ term.trim() }}”.</li>
    </ul>
  </div>
</template>

