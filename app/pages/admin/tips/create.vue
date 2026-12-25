<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import { scheduleProblem, splitTeams, emptyDraft } from "~/utils/tipDrafts";
// New tips: Quick post (one line per tip, live previews) or the full form (reasoning, one tip).
// ?from=<id> duplicates a tip into the full form with kickoff and schedule cleared.
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: new tips", robots: "noindex" });
const route = useRoute();
const router = useRouter();
const posting = useAdminPosting();
const tipsStore = useTipsStore();
const saving = ref(false);
const mode = computed(() => (route.query.mode === "form" || route.query.from ? "form" : "quick"));
const form = reactive({ match: "", league: "", country: "", pick: "", category: "", odds: "", kickoffTime: "", reasoning: "", isVip: false, publishAt: "" });
const duplicatedFrom = ref("");

onMounted(async () => {
  const from = typeof route.query.from === "string" ? route.query.from : "";
  if (!from) return;
  try {
    const { draft: d, match } = await posting.duplicateDraft(from);
    Object.assign(form, { match: `${d.home} vs ${d.away}`, league: d.league, country: d.country, pick: d.pick, category: d.category, odds: d.odds, isVip: d.isVip, reasoning: d.reasoning, kickoffTime: "", publishAt: "" });
    duplicatedFrom.value = match || `${d.home} vs ${d.away}`;
    nextTick(() => document.getElementById("ko")?.focus());
  } catch { toast.error("That tip could not be loaded to duplicate"); }
});

async function submit() {
  const odds = Number(String(form.odds).replace(",", "."));
  if (!Number.isFinite(odds) || odds < 1.01) return toast.error("Enter decimal odds of at least 1.01");
  if (!form.kickoffTime) return toast.error("Set the kickoff time");
  if (new Date(form.kickoffTime + ":00Z") <= new Date()) return toast.error("Kickoff is in the past"); // the form blocks this too
  const problem = form.publishAt ? scheduleProblem(form.publishAt, new Date(form.kickoffTime + ":00Z").toISOString()) : "";
  if (problem) return toast.error(problem);
  saving.value = true;
  tipsStore.clearError();
  try {
    // datetime-local is entered in GMT
    const { publishAt, ...rest } = form;
    if (publishAt) {
      // scheduled tips go through the bulk endpoint (it takes publishAt), one tip, idempotent
      const [home, away] = splitTeams(form.match) ?? [form.match, ""];
      const r = await posting.publish([{ ...emptyDraft(), home, away, league: form.league, country: form.country, pick: form.pick, category: form.category, odds: String(odds), kickoff: form.kickoffTime, isVip: form.isVip, reasoning: form.reasoning, publishAt }]);
      if (r.failed.length) throw Object.assign(new Error(r.failed[0].message), { response: { status: 400, data: { message: r.failed[0].message } } });
    } else await tipsStore.createTip({ ...rest, odds, kickoffTime: new Date(form.kickoffTime + "Z").toISOString() } as any);
    toast.success(publishAt ? "Tip scheduled" : "Tip created");
    router.push("/admin/tips");
  } catch (e) { toast.error(apiMessage(e, "Could not create the tip")); } finally { saving.value = false; }
}
const setMode = (m: "quick" | "form") => router.replace({ query: m === "form" ? { mode: "form" } : {} });
</script>
<template>
  <div>
    <AdminPageHeader title="New tips" :crumbs="[{ to: '/admin', label: 'Admin' }, { to: '/admin/tips', label: 'Tips' }, { label: 'New' }]">
      <UiButton size="sm" variant="secondary" to="/admin/tips/bulk"><UiIcon name="list" :size="16" />Bulk grid</UiButton>
    </AdminPageHeader>
    <div role="tablist" aria-label="How to post" class="seg-group mb-4 grid-cols-2 sm:w-96">
      <button id="t-quick" type="button" role="tab" class="seg" :aria-selected="mode === 'quick'" aria-controls="p-new" :tabindex="mode === 'quick' ? 0 : -1" @click="setMode('quick')" @keydown.right.prevent="setMode('form')">Quick post</button>
      <button id="t-form" type="button" role="tab" class="seg" :aria-selected="mode === 'form'" aria-controls="p-new" :tabindex="mode === 'form' ? 0 : -1" @click="setMode('form')" @keydown.left.prevent="setMode('quick')">Full form</button>
    </div>
    <div id="p-new" role="tabpanel" :aria-labelledby="mode === 'quick' ? 't-quick' : 't-form'">
      <AdminQuickPost v-if="mode === 'quick'" />
      <template v-else>
        <p v-if="duplicatedFrom" class="mb-3 flex items-center gap-2 rounded-card border border-line bg-surface px-3 py-2" role="status"><UiIcon name="copy" :size="16" class="text-muted" />Copy of {{ duplicatedFrom }}. Set the new kickoff time.</p>
        <AdminTipForm :form="form" :saving="saving" :submit-label="form.publishAt ? 'Schedule tip' : 'Create tip'" show-schedule block-past @submit="submit" />
      </template>
    </div>
  </div>
</template>
