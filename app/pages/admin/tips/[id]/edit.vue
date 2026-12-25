<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { TipStatus } from "~/types/tip";
import { scheduleProblem, canonicalPick } from "~/utils/tipDrafts";
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: edit tip", robots: "noindex" });
const route = useRoute();
const router = useRouter();
const tipsStore = useTipsStore();
const id = route.params.id as string;
const loading = ref(true);
const saving = ref(false);
const confirmDelete = ref(false);
const deleting = ref(false);
const form = reactive({ match: "", league: "", country: "", pick: "", category: "", odds: "" as string | number, kickoffTime: "", reasoning: "", status: "pending" as TipStatus, isVip: false, publishAt: "" });
const wasScheduled = ref(false);
onMounted(async () => {
  try {
    const t = await tipsStore.fetchTipById(id);
    Object.assign(form, { match: t.match, league: t.league, country: t.country || "", ...canonicalPick(t.pick, t.category || ""), odds: String(t.odds), reasoning: t.reasoning || "", isVip: t.isVip, status: t.status, kickoffTime: new Date(t.kickoffTime).toISOString().slice(0, 16), publishAt: t.publishAt && +new Date(t.publishAt) > Date.now() ? new Date(t.publishAt).toISOString().slice(0, 16) : "" });
    wasScheduled.value = !!form.publishAt;
  } catch {
    toast.error("That tip could not be loaded");
    router.push("/admin/tips");
  } finally { loading.value = false; }
});
async function submit() {
  const odds = Number(String(form.odds).replace(",", "."));
  if (!Number.isFinite(odds) || odds < 1.01) return toast.error("Enter decimal odds of at least 1.01");
  const problem = form.publishAt ? scheduleProblem(form.publishAt, new Date(form.kickoffTime + ":00Z").toISOString()) : "";
  if (problem) return toast.error(problem);
  saving.value = true;
  try {
    await tipsStore.updateTip(id, { match: form.match, league: form.league, country: form.country, pick: form.pick, category: form.category, odds, kickoffTime: new Date(form.kickoffTime + "Z").toISOString(), reasoning: form.reasoning, status: form.status, isVip: form.isVip } as any);
    // schedule (own endpoint): a new time, or null to cancel the schedule and publish now
    if (wasScheduled.value) await useApiServices().adminTips.setSchedule(id, form.publishAt ? new Date(form.publishAt + "Z").toISOString() : null);
    toast.success(wasScheduled.value && !form.publishAt ? "Tip saved and published" : "Tip saved");
    router.push("/admin/tips");
  } catch (e) { toast.error(apiMessage(e, "Could not save the tip")); } finally { saving.value = false; }
}
async function remove() {
  deleting.value = true;
  try { await tipsStore.deleteTip(id); toast.success("Tip deleted"); router.push("/admin/tips"); }
  catch (e) { toast.error(apiMessage(e, "Could not delete the tip")); } finally { deleting.value = false; }
}
</script>
<template>
  <div>
    <AdminPageHeader title="Edit tip" :crumbs="[{ to: '/admin', label: 'Admin' }, { to: '/admin/tips', label: 'Tips' }, { label: 'Edit' }]">
      <UiButton size="sm" variant="secondary" :to="`/admin/tips/create?from=${id}`"><UiIcon name="copy" :size="16" />Duplicate</UiButton>
      <button type="button" class="btn btn-sm btn-danger-quiet" @click="confirmDelete = true"><UiIcon name="trash" :size="16" />Delete</button>
    </AdminPageHeader>
    <div v-if="loading" class="card card-pad"><UiSkeleton :lines="6" /></div>
    <AdminTipForm v-else :form="form" :saving="saving" submit-label="Save changes" show-status :show-schedule="wasScheduled" @submit="submit" />
    <AdminConfirmDialog :open="confirmDelete" title="Delete this tip?" :body="`${form.match} will be removed permanently, with any predictions on it.`" typed="DELETE" confirm-label="Delete tip" :busy="deleting" @close="confirmDelete = false" @confirm="remove" />
  </div>
</template>
