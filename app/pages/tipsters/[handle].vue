<script setup lang="ts">
import { asFixtureTip, formResults, recordLine, stampLabel } from "~/utils/tipsters";
import type { TipsterTip } from "~/types/tipsters";
import { pageParam } from "~/utils/hubs";
import { formatDate } from "~/utils/format";
// Public tipster profile: server-rendered. Header, record figures, form, open tips, then settled tips (?page=N).
// Suspended, pending or unknown handles are a real 404.
const route = useRoute();
const api = useApiServices();
const handle = computed(() => String(route.params.handle || "").toLowerCase());
const page = computed(() => pageParam(route.query.page));

const { data: res, refresh, pending } = await useAsyncData(
  () => `tipster-${handle.value}-${page.value}`,
  async () => {
    try {
      return { profile: await api.tipsters.profile(handle.value, page.value), state: "ok" as const };
    } catch (e: any) {
      return { profile: null, state: e?.response?.status === 404 || e?.response?.status === 400 ? ("notfound" as const) : ("error" as const) };
    }
  },
  { watch: [page] },
);
// unknown, pending or suspended tipster: a real 404, never a soft 200
if (res.value?.state === "notfound") throw createError({ statusCode: 404, statusMessage: "Tipster not found", fatal: true });
const data = computed(() => res.value?.profile ?? null);
const error = computed(() => res.value?.state === "error");
const t = computed(() => data.value?.tipster);
const stats = computed(() => data.value?.stats);
const upcoming = computed(() => (data.value?.upcoming ?? []).map(asFixtureTip));
const history = computed(() => (data.value?.history.data ?? []).map(asFixtureTip));
const totalPages = computed(() => data.value?.history.meta.totalPages ?? 1);
// posted / edited times, shown under each tip so anyone can compare them with the real kickoff
const stamps = (tip: unknown) => {
  const x = tip as TipsterTip;
  return [stampLabel("Posted", x.postedAt), x.editedAt ? stampLabel("Edited", x.editedAt) : ""].filter(Boolean).join(" · ");
};
const pageTo = (p: number) => ({ path: `/tipsters/${handle.value}`, query: p > 1 ? { page: String(p) } : {} });

useSeoMeta({
  title: () => (t.value ? `${t.value.displayName} (@${t.value.handle}): tipster record` : "Tipster"),
  description: () => (t.value && stats.value
    ? `Free football tips by ${t.value.displayName}. Record: ${recordLine(stats.value)}, settled by Success Secrets Bet. 18+.`
    : "Tipster profile on Success Secrets Bet."),
});
watch(page, () => { if (import.meta.client) document.getElementById("history-h")?.scrollIntoView({ block: "start" }); });
</script>

<template>
  <article>
    <section class="pitch-bg" aria-label="Tipster">
      <div class="container-page max-w-5xl py-5">
        <nav aria-label="Breadcrumb">
          <ol class="hero-muted flex flex-wrap items-center gap-x-1 text-sm">
            <li><NuxtLink to="/" class="inline-flex min-h-[32px] items-center underline-offset-2 hover:underline">Home</NuxtLink></li>
            <li class="flex items-center gap-1"><UiIcon name="chevronRight" :size="14" /><NuxtLink to="/tipsters" class="inline-flex min-h-[32px] items-center underline-offset-2 hover:underline">Tipsters</NuxtLink></li>
            <li v-if="t" class="flex items-center gap-1"><UiIcon name="chevronRight" :size="14" /><span aria-current="page" class="inline-flex min-h-[32px] items-center">@{{ t.handle }}</span></li>
          </ol>
        </nav>
        <div v-if="t" class="mt-2 flex items-start gap-4">
          <TipstersAvatar :name="t.displayName" :size="56" />
          <div class="min-w-0">
            <h1 class="text-3xl font-extrabold sm:text-4xl">{{ t.displayName }}</h1>
            <p class="hero-muted text-sm">@{{ t.handle }}<template v-if="t.memberSince"> · Tipster since {{ formatDate(t.memberSince) }}</template></p>
          </div>
        </div>
        <p v-if="t?.bio" class="mt-3 max-w-[65ch] whitespace-pre-line">{{ t.bio }}</p>
        <p v-if="t?.leagues.length" class="hero-muted mt-2 text-sm"><span class="font-semibold">Leagues:</span> {{ t.leagues.join(", ") }}</p>
      </div>
    </section>

    <div class="container-page max-w-5xl py-5">
      <UiEmptyState v-if="error && !data" title="This profile did not load" text="Check your connection and try again." icon="alert"><UiButton @click="refresh()">Retry</UiButton></UiEmptyState>
      <template v-else-if="t && stats">
        <section aria-labelledby="record-h">
          <h2 id="record-h" class="font-display text-xl">Record</h2>
          <TipstersFigures class="mt-2" :stats="stats" />
          <p class="mt-2 text-xs text-muted">1 unit per tip. Odds as entered by the tipster.</p>
          <div v-if="stats.form.length" class="mt-3 flex flex-wrap items-center gap-3 text-sm"><span class="text-muted">Last {{ stats.form.length }}, newest on the right</span><TipsFormStrip :results="formResults(stats.form)" /></div>
        </section>

        <section class="mt-8" aria-labelledby="open-h">
          <h2 id="open-h" class="font-display text-xl">Open tips</h2>
          <p class="mt-1 text-sm text-muted">Each tip locks 5 minutes before kickoff and is settled by Success Secrets Bet after full time. Odds as entered by the tipster.</p>
          <div class="mt-3">
            <UiEmptyState v-if="!upcoming.length" title="No open tips" text="New tips from this tipster appear here before kickoff." icon="calendarDays" />
            <TipsFixtureList v-else :tips="upcoming" :house="false" :promos="false" :day-level="3">
              <template #after="{ tip }"><p class="px-3 pb-2 text-xs text-muted sm:px-4">{{ stamps(tip) }}</p></template>
            </TipsFixtureList>
          </div>
        </section>

        <section class="mt-8" aria-labelledby="history-h">
          <h2 id="history-h" class="scroll-mt-20 font-display text-xl">Settled tips<span v-if="page > 1" class="font-sans text-sm font-normal text-muted"> page {{ page }} of {{ totalPages }}</span></h2>
          <div class="mt-3" :aria-busy="pending" aria-live="polite">
            <UiEmptyState v-if="!history.length" title="No settled tips yet" text="Results appear here after full time, once a tip is marked won, lost or void." icon="history" />
            <TipsFixtureList v-else :tips="history" order="desc" :house="false" :promos="false" :day-level="3" :class="pending ? 'opacity-60' : ''">
              <template #after="{ tip }"><p class="px-3 pb-2 text-xs text-muted sm:px-4">{{ stamps(tip) }}</p></template>
            </TipsFixtureList>
          </div>
          <nav v-if="totalPages > 1" class="mt-4 flex items-center justify-between gap-2" aria-label="Settled tip pages">
            <NuxtLink v-if="page > 1" :to="pageTo(page - 1)" class="btn btn-secondary" rel="prev"><UiIcon name="chevronLeft" :size="18" />Newer</NuxtLink><span v-else />
            <span class="text-sm text-muted">Page {{ page }} of {{ totalPages }}</span>
            <NuxtLink v-if="page < totalPages" :to="pageTo(page + 1)" class="btn btn-secondary" rel="next">Older<UiIcon name="chevronRight" :size="18" /></NuxtLink><span v-else />
          </nav>
        </section>

        <p class="mt-10 max-w-[65ch] text-sm text-muted">These tips are {{ t.displayName }}'s own opinion, not advice from Success Secrets Bet. Every tip can lose and past results do not predict future results. 18+ only.</p>
      </template>
    </div>
  </article>
</template>
