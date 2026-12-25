<script setup lang="ts">
// One pill vocabulary. kind="tip" (default): pending/won/lost/void. kind="prediction": the user's call, so a correct
// call that the tip would lose is "Correct", never a green "Won". kind="membership": active/past_due/cancelled/expired.
const props = withDefaults(defineProps<{ status: string; kind?: "tip" | "prediction" | "membership" }>(), { kind: "tip" });
type Entry = { cls: string; icon: string; label: string };
const TIP: Record<string, Entry> = {
  pending: { cls: "bg-pending-soft text-pending", icon: "clock", label: "Pending" },
  won: { cls: "bg-won-soft text-won", icon: "check", label: "Tip won" },
  lost: { cls: "bg-lost-soft text-lost", icon: "x", label: "Tip lost" },
  void: { cls: "bg-void-soft text-void", icon: "minus", label: "Void" },
};
const PRED: Record<string, Entry> = {
  pending: { cls: "bg-pending-soft text-pending", icon: "clock", label: "Awaiting result" },
  correct: { cls: "bg-won-soft text-won", icon: "circleCheck", label: "Correct" },
  incorrect: { cls: "bg-lost-soft text-lost", icon: "circleX", label: "Wrong" },
  void: { cls: "bg-void-soft text-void", icon: "minus", label: "Void" },
};
const MEM: Record<string, Entry> = {
  active: { cls: "bg-won-soft text-won", icon: "check", label: "Active" },
  past_due: { cls: "bg-warning-soft text-warning", icon: "alert", label: "Payment due" },
  cancelled: { cls: "bg-void-soft text-void", icon: "minus", label: "Cancelled" },
  expired: { cls: "bg-void-soft text-void", icon: "clock", label: "Expired" },
  unverified: { cls: "bg-warning-soft text-warning", icon: "mailWarning", label: "Email not verified" },
};
const s = computed<Entry>(() => {
  const map = props.kind === "prediction" ? PRED : props.kind === "membership" ? MEM : TIP;
  return map[props.status] ?? { cls: "bg-void-soft text-void", icon: "info", label: props.status.replace(/_/g, " ") };
});
</script>
<template>
  <span class="pill" :class="s.cls"><UiIcon :name="s.icon" :size="12" />{{ s.label }}</span>
</template>
