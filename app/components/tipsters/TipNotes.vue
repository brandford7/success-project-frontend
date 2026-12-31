<script setup lang="ts">
import type { TipsterTip } from "~/types/tipsters";
import { editLine, stampLabel } from "~/utils/tipsters";
// Under each public tipster tip: the reasoning, when it was posted (and last edited), an admin odds correction, and the
// full log of changes after posting, so anyone can check the tip against the real kickoff and price.
const props = defineProps<{ tip: unknown; tz?: string }>();
const t = computed(() => props.tip as TipsterTip);
const edits = computed(() => (t.value.edits ?? []).map((e) => ({ ...e, ...editLine(e) })));
const stamps = computed(() => [stampLabel("Posted", t.value.postedAt, props.tz), t.value.editedAt ? stampLabel("Edited", t.value.editedAt, props.tz) : ""].filter(Boolean).join(" · "));
</script>
<template>
  <div class="space-y-1 px-3 pb-3 text-sm sm:px-4">
    <p v-if="t.reasoningHidden" class="inline-flex items-center gap-1.5 text-xs font-semibold text-fg"><UiIcon name="eyeOff" :size="14" />Reasoning hidden by admin</p>
    <p v-else-if="t.reasoning" class="max-w-[65ch] whitespace-pre-line break-words text-fg/90">{{ t.reasoning }}</p>
    <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      <span>{{ stamps }}</span>
      <span v-if="t.oddsCorrectedAt" class="inline-flex items-center gap-1 font-semibold text-fg"><UiIcon name="scale" :size="14" />Odds corrected by admin</span>
    </p>
    <details v-if="edits.length" class="text-xs">
      <summary class="inline-flex min-h-[32px] cursor-pointer items-center font-semibold text-primary underline-offset-2 hover:underline">Changes after posting ({{ edits.length }})</summary>
      <ol class="mt-1 space-y-1 border-l border-line pl-3">
        <li v-for="(e, i) in edits" :key="i">
          <span class="font-semibold">{{ e.label }}</span>, {{ stampLabel("Edited", e.at, tz).replace(/^Edited /, "") }}<template v-if="e.field === 'reasoning' && t.reasoningHidden">: the text is hidden</template><template v-else-if="e.from || e.to">:
          <span class="text-muted">from</span> <q class="break-words">{{ e.from }}</q> <span class="text-muted">to</span> <q class="break-words">{{ e.to }}</q></template><template v-if="e.reason">. <span class="text-muted">Reason:</span> <span class="break-words">{{ e.reason }}</span></template>
        </li>
      </ol>
    </details>
  </div>
</template>
