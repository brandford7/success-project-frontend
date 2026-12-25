<script setup lang="ts">
import type { Tip } from "~/types/tip";
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin overview", robots: "noindex" });

const api = useApiServices();
const stats = ref<any>(null);
const recent = ref<Tip[]>([]);
const pendingTips = ref<Tip[]>([]);
const loading = ref(true);
const failed = ref(false);

onMounted(async () => {
  const [s, r, p] = await Promise.allSettled([api.tips.stats(), api.tips.list({ page: 1, limit: 8 }), api.tips.list({ status: "pending" as any, page: 1, limit: 100 })]);
  if (s.status === "fulfilled") stats.value = s.value;
  if (r.status === "fulfilled") recent.value = [...r.value.data].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  if (p.status === "fulfilled") pendingTips.value = p.value.data;
  failed.value = [s, r, p].every((x) => x.status === "rejected");
  loading.value = false;
});

const cells = computed(() => {
  const s = stats.value;
  if (!s) return [];
  return [
    { label: "Total tips", value: s.total },
    { label: "Won", value: s.won, tone: "won" as const },
    { label: "Lost", value: s.lost, tone: "lost" as const },
    { label: "Void", value: s.voided ?? 0 },
    { label: "Pending", value: s.pending },
    { label: "Win rate", value: s.settled ? `${Math.round(s.winRate)}%` : "–", hint: `${s.settled} settled` },
  ];
});
const now = Date.now();
const overdue = computed(() => pendingTips.value.filter((t) => +new Date(t.kickoffTime) < now));
const soonNoReason = computed(() => pendingTips.value.filter((t) => { const k = +new Date(t.kickoffTime); return k > now && k - now < 864e5 && !t.reasoning; }));
</script>

<template>
  <div>
    <AdminPageHeader title="Overview">
      <UiButton size="sm" to="/admin/tips/create"><UiIcon name="plus" :size="16" />New tip</UiButton>
    </AdminPageHeader>

    <div v-if="loading" class="card card-pad"><UiSkeleton :lines="3" /></div>
    <UiEmptyState v-else-if="failed" title="The admin data did not load" text="The API did not answer. Your session is safe." icon="alert" />
    <template v-else>
      <AdminStatCells v-if="cells.length" :cells="cells" />

      <section class="mt-6" aria-labelledby="attn-h">
        <h2 id="attn-h" class="font-sans text-base font-semibold">Needs attention</h2>
        <ul class="card mt-2 divide-y divide-line">
          <li class="flex min-h-[44px] flex-wrap items-center gap-3 px-4 py-2">
            <span class="grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums" :class="overdue.length ? 'bg-warning-soft text-warning' : 'bg-surface2 text-muted'">{{ overdue.length }}</span>
            <span class="flex-1">{{ overdue.length ? `${overdue.length === 1 ? "tip is" : "tips are"} past kickoff and still pending` : "Nothing waiting. Every tip past kickoff is settled." }}</span>
            <UiButton v-if="overdue.length" size="sm" to="/admin/tips/pending">Settle</UiButton>
          </li>
          <li class="flex min-h-[44px] flex-wrap items-center gap-3 px-4 py-2">
            <span class="grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums" :class="soonNoReason.length ? 'bg-warning-soft text-warning' : 'bg-surface2 text-muted'">{{ soonNoReason.length }}</span>
            <span class="flex-1">{{ soonNoReason.length ? "kicking off in the next 24 hours without reasoning" : "Every tip in the next 24 hours has its reasoning." }}</span>
            <UiButton v-if="soonNoReason.length" size="sm" variant="secondary" :to="`/admin/tips/${soonNoReason[0].id}/edit`">Add reasoning</UiButton>
          </li>
          <li class="flex min-h-[44px] items-center gap-3 px-4 py-2">
            <UiIcon name="creditCard" :size="18" class="text-muted" />
            <span class="flex-1">Payment-due members are listed in Subscriptions.</span>
            <UiButton size="sm" variant="secondary" to="/admin/subscriptions">Open</UiButton>
          </li>
        </ul>
      </section>

      <section class="mt-6" aria-labelledby="recent-h">
        <div class="flex items-center justify-between"><h2 id="recent-h" class="font-sans text-base font-semibold">Recent tips</h2><NuxtLink to="/admin/tips" class="inline-flex min-h-tap items-center font-semibold text-primary hover:underline">All tips</NuxtLink></div>
        <div class="card mt-2 overflow-x-auto">
          <table class="admin-table">
            <caption class="sr-only">Recent tips</caption>
            <thead><tr><th scope="col">Match</th><th scope="col">Pick</th><th scope="col" class="text-right">Odds</th><th scope="col">Status</th><th scope="col">Kickoff</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>
              <tr v-for="t in recent" :key="t.id">
                <td><span class="block font-semibold">{{ t.match }}</span><span class="block text-xs text-muted">{{ t.league }}</span></td>
                <td>{{ formatPick(t.pick) }}</td>
                <td class="text-right tabular-nums">{{ Number(t.odds).toFixed(2) }}</td>
                <td><UiStatusPill :status="t.status" /></td>
                <td class="whitespace-nowrap">{{ formatShortDateTime(t.kickoffTime) }}</td>
                <td class="text-right"><NuxtLink :to="`/admin/tips/${t.id}/edit`" class="btn btn-ghost btn-sm" :aria-label="`Edit ${t.match}`"><UiIcon name="edit" :size="16" /></NuxtLink></td>
              </tr>
              <tr v-if="!recent.length"><td colspan="6" class="text-muted">No tips yet. <NuxtLink to="/admin/tips/create" class="font-semibold text-primary underline">Create the first tip</NuxtLink></td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
