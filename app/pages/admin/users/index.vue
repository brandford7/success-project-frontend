<script setup lang="ts">
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: users", robots: "noindex" });
const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();
const q = computed(() => (typeof route.query.q === "string" ? route.query.q : ""));
const page = computed(() => Number(route.query.page) || 1);
const draft = ref(q.value);
let t: ReturnType<typeof setTimeout> | undefined;
watch(draft, (v) => { clearTimeout(t); t = setTimeout(() => router.replace({ query: { ...(v.trim() ? { q: v.trim() } : {}) } }), 300); });

const users = ref<any[]>([]);
const meta = ref({ total: 0, totalPages: 1 });
const loading = ref(true);
const failed = ref(false);
const selected = ref<any | null>(null);
// focus goes back to the row that opened the drawer, found again by user id (the list may have re-rendered)
const openerId = ref("");
watch(selected, (u) => { if (u?.id) openerId.value = u.id; });
function drawerReturnTarget(): HTMLElement | null {
  const rowsEls = [...document.querySelectorAll<HTMLElement>(`[data-user-id="${openerId.value}"]`)].filter((el) => el.offsetParent !== null);
  const row = rowsEls[0];
  return (row?.querySelector<HTMLElement>('button[aria-label^="Open"]') ?? null) || firstFocusable(row);
}
// after a change in the drawer, reload the list and keep the drawer on the same (now updated) user
async function reloadKeep() {
  await load();
  if (selected.value) selected.value = users.value.find((u: any) => u.id === selected.value.id) ?? selected.value;
}
async function load() {
  loading.value = true; failed.value = false;
  try {
    const { data } = await $api.get("/users", { params: { page: page.value, limit: 20, search: q.value || undefined } });
    users.value = data.data;
    meta.value = { total: data.meta.total, totalPages: data.meta.totalPages };
  } catch { failed.value = true; } finally { loading.value = false; }
}
onMounted(load);
watch(() => route.query, load);
const goPage = (p: number) => router.replace({ query: { ...route.query, page: String(p) } });
</script>

<template>
  <div>
    <AdminPageHeader title="Users" :crumbs="[{ to: '/admin', label: 'Admin' }, { label: 'Users' }]" />
    <div class="mb-3 flex flex-wrap items-center gap-2" role="search">
      <div class="relative min-w-[200px] flex-1 sm:max-w-xs">
        <label for="uq" class="sr-only">Search by email or phone</label>
        <UiIcon name="search" :size="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input id="uq" v-model="draft" type="search" class="input input-sm pl-9" placeholder="Email or phone" />
      </div>
      <span class="ml-auto text-muted">{{ meta.total }} {{ meta.total === 1 ? "user" : "users" }}</span>
    </div>

    <div class="card overflow-hidden">
      <div v-if="loading" class="space-y-px"><div v-for="i in 8" :key="i" class="skeleton h-11 rounded-none" /></div>
      <UiEmptyState v-else-if="failed" title="Users did not load" icon="alert"><UiButton size="sm" @click="load">Retry</UiButton></UiEmptyState>
      <UiEmptyState v-else-if="!users.length" title="No users match" icon="users" />
      <template v-else>
        <ul class="divide-y divide-line md:hidden">
          <li v-for="u in users" :key="u.id" :data-user-id="u.id"><button type="button" class="flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-surface2" @click="selected = u">
            <span class="min-w-0 flex-1"><span class="block truncate font-semibold">{{ u.email || u.phoneNumber }}</span><span class="block text-xs text-muted">Joined {{ formatDate(u.createdAt) }}</span></span>
            <span v-if="u.roles?.includes('admin')" class="pill bg-primary-soft text-primary">Admin</span><AdminMembershipCell :user="u" compact /><UiIcon name="chevronRight" :size="16" class="text-muted" />
          </button></li>
        </ul>
        <div class="hidden overflow-x-auto md:block">
          <table class="admin-table">
            <caption class="sr-only">Users</caption>
            <thead><tr><th scope="col">User</th><th scope="col">Roles</th><th scope="col">Membership</th><th scope="col">Joined</th><th scope="col"><span class="sr-only">Open</span></th></tr></thead>
            <tbody>
              <tr v-for="u in users" :key="u.id" :data-user-id="u.id" class="cursor-pointer" @click="selected = u">
                <td class="font-semibold">{{ u.email || u.phoneNumber }}</td>
                <td><span v-for="r in u.roles" :key="r" class="pill mr-1" :class="r === 'admin' ? 'bg-primary-soft text-primary' : 'bg-surface2 text-fg'">{{ r === "admin" ? "Admin" : "User" }}</span></td>
                <td><AdminMembershipCell :user="u" /></td>
                <td class="whitespace-nowrap">{{ formatDate(u.createdAt) }}</td>
                <td class="text-right"><button type="button" class="btn btn-ghost btn-sm" :aria-label="`Open ${u.email || u.phoneNumber}`" @click.stop="selected = u"><UiIcon name="chevronRight" :size="16" /></button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <div v-if="meta.totalPages > 1" class="flex items-center justify-between border-t border-line px-3 py-2">
        <UiButton size="sm" variant="secondary" :disabled="page <= 1" @click="goPage(page - 1)">Previous</UiButton>
        <span class="text-muted">Page {{ page }} of {{ meta.totalPages }}</span>
        <UiButton size="sm" variant="secondary" :disabled="page >= meta.totalPages" @click="goPage(page + 1)">Next</UiButton>
      </div>
    </div>
    <AdminUserDrawer :user="selected" :return-to="drawerReturnTarget" @close="selected = null" @changed="reloadKeep" />
  </div>
</template>
