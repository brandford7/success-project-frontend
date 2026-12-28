<script setup lang="ts">
// A date/time in the visitor's own time zone, always inside <time datetime> (the ISO instant, machine-readable).
// Server HTML and hydration show GMT; after mount it switches to the browser's zone (useViewerTimeZone), so there is
// no hydration mismatch. `format`: "kickoff" = "Fri 25 Dec, 20:45 IST", "time" = "20:45 IST", "day" = "Fri 25 Dec".
const props = withDefaults(defineProps<{ value: string | number | Date; format?: "kickoff" | "time" | "day" }>(), { format: "kickoff" });
const tz = useViewerTimeZone();
const date = computed(() => new Date(props.value));
const iso = computed(() => (Number.isNaN(+date.value) ? undefined : date.value.toISOString()));
const text = computed(() => {
  if (!iso.value) return "";
  if (props.format === "day") return formatDay(date.value, tz.value);
  if (props.format === "time") return `${formatKickoffTime(date.value, tz.value)} ${zoneLabel(date.value, tz.value)}`;
  return formatKickoff(date.value, tz.value);
});
</script>

<template>
  <time :datetime="iso">{{ text }}</time>
</template>
