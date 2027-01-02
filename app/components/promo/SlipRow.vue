<script setup lang="ts">
// Booking codes board: our tips in small slips (3 to 5 tips) grouped by kick-off, each a booking code that loads the
// tips into the bookmaker's bet slip. The visitor picks a bookmaker once (kept on this device), then every slip shows
// that bookmaker's code with Copy and a tracked "Open" link (/go/<slug>?p=booking), until when the code works (the
// first kick-off in it), the honest combined-bet line, and a note when that bookmaker's code lacks some games.
// Client-loaded; renders the `fallback` slot (the usual single offer) when there is no code, nothing while loading.
import { BOARD_NOTE, BOARD_STEPS, BOOKMAKER_PREF_KEY, activePartnerId, boardPartners, boardTitles, mergeSlips, oddsText, type BookingPlacement } from "~/utils/booking";
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ placement: Exclude<BookingPlacement, "tip">; max?: number; headingLevel?: 2 | 3 }>(), { max: 12, headingLevel: 2 });
const b = useBookingSlips(props.placement);
const settled = computed(() => b.status.value === "success" || b.status.value === "error");
const uid = useId();

const slips = computed(() => mergeSlips(b.slips.value).slice(0, props.max));
const titles = computed(() => boardTitles(slips.value, new Date()));
const partners = computed(() => boardPartners(slips.value));
const vip = computed(() => slips.value.length > 0 && slips.value.every((s) => s.isVip));

const chosen = ref<string | null>(null);
onMounted(() => { try { chosen.value = localStorage.getItem(BOOKMAKER_PREF_KEY); } catch { /* storage blocked */ } });
const active = computed(() => activePartnerId(partners.value, chosen.value));
const activePartner = computed(() => partners.value.find((p) => p.id === active.value) ?? null);
function choose(id: string) {
  chosen.value = id;
  try { localStorage.setItem(BOOKMAKER_PREF_KEY, id); } catch { /* storage blocked */ }
}
const codeFor = (s: (typeof slips.value)[number]) => s.codes.find((c) => c.partner.id === active.value) ?? null;

// phones show the first 3 tips of a slip (desktop all); "Show all" opens the rest
const opened = ref<Record<string, boolean>>({});
const anchor = (i: number) => `${uid}-slip-${i}`;

// tell fixture rows on this page which slip holds their tip
const index = useSlipIndex();
let mine: string[] = [];
watchEffect(() => {
  if (!import.meta.client) return;
  const next = { ...index.value };
  for (const id of mine) delete next[id];
  mine = [];
  slips.value.forEach((s, i) => s.tips.forEach((t) => { next[t.id] = { anchor: anchor(i), title: titles.value[i]! }; mine.push(t.id); }));
  index.value = next;
});
onBeforeUnmount(() => { const next = { ...index.value }; for (const id of mine) delete next[id]; index.value = next; });

const H = computed(() => `h${props.headingLevel}`);
const H2 = computed(() => `h${props.headingLevel + 1}`);
</script>
<template>
  <section v-if="slips.length" v-bind="$attrs" :aria-labelledby="`${uid}-h`" class="py-4">
    <p class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><UiIcon name="ticket" :size="14" />Booking codes</p>
    <component :is="H" :id="`${uid}-h`" class="mt-1 font-display text-2xl">Load our {{ vip ? "VIP" : "free" }} tips into your bet slip</component>
    <p class="mt-1 text-sm text-muted">A booking code adds a small group of our tips to your bookmaker's bet slip in one go.</p>

    <!-- bookmaker picker -->
    <div class="mt-4">
      <p class="text-xs font-semibold uppercase tracking-wide text-muted">Your bookmaker</p>
      <div class="mt-2 flex flex-wrap gap-2" role="group" aria-label="Choose your bookmaker">
        <button
          v-for="p in partners" :key="p.id" type="button" :aria-pressed="p.id === active"
          class="inline-flex min-h-tap items-center rounded-lg border px-3 py-1.5 transition-colors"
          :class="p.id === active ? 'border-fg bg-surface ring-1 ring-fg' : 'border-line hover:border-line-strong'"
          @click="choose(p.id)"
        ><PromoPartnerLogo :item="p" :height="22" :max-width="90" /></button>
      </div>
      <p class="mt-1.5 text-xs text-muted">We remember your choice on this device.</p>
    </div>

    <!-- steps -->
    <ol class="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
      <li v-for="(s, i) in BOARD_STEPS" :key="s" class="flex items-baseline gap-2"><span class="font-display text-lg leading-none tabular-nums text-muted">{{ i + 1 }}</span>{{ s }}</li>
    </ol>

    <!-- slips -->
    <div class="mt-3 divide-y divide-line border-y border-line">
      <article v-for="(s, i) in slips" :id="anchor(i)" :key="s.key" :aria-labelledby="`${anchor(i)}-h`" class="scroll-mt-24 py-4">
        <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <component :is="H2" :id="`${anchor(i)}-h`" class="font-sans text-base font-semibold tracking-normal">{{ titles[i] }} <span class="font-normal text-muted">· {{ s.tips.length }} {{ s.tips.length === 1 ? "tip" : "tips" }}</span></component>
          <p class="inline-flex items-center gap-1 text-sm text-muted"><UiIcon name="clock" :size="14" />Code works until <UiLocalTime :value="s.validUntil" format="time" class="font-semibold tabular-nums text-fg" /></p>
        </div>
        <p v-if="s.tips.length > 1" class="mt-0.5 text-sm text-muted">One combined bet: every tip must win.<template v-if="s.combinedOdds"> Combined odds when posted <span class="font-semibold tabular-nums text-fg">{{ oddsText(s.combinedOdds) }}</span></template></p>

        <ol class="mt-2 divide-y divide-line text-sm" :aria-label="`Tips in ${titles[i]}`">
          <li v-for="(t, j) in s.tips" :key="t.id" class="flex-wrap items-baseline gap-x-2 py-1.5" :class="j >= 3 && !opened[s.key] ? 'hidden sm:flex' : 'flex'">
            <UiLocalTime :value="t.kickoffTime" format="time" class="min-w-[4.5rem] shrink-0 whitespace-nowrap text-xs tabular-nums text-muted" />
            <NuxtLink :to="tipPath(t)" class="min-w-0 flex-1 font-semibold underline-offset-2 hover:underline">{{ t.match }}</NuxtLink>
            <span class="text-fg">{{ formatPick(t.pick) }}</span>
            <span class="w-10 text-right tabular-nums text-muted">{{ oddsText(t.odds) }}</span>
            <span v-if="codeFor(s) && !codeFor(s)!.tipIds.includes(t.id)" class="basis-full pl-[5rem] text-xs text-muted">Not in the {{ activePartner?.name }} code</span>
          </li>
        </ol>
        <button v-if="s.tips.length > 3 && !opened[s.key]" type="button" class="inline-flex min-h-tap items-center gap-1 text-sm font-semibold text-primary sm:hidden" @click="opened[s.key] = true"><UiIcon name="chevronDown" :size="16" />Show all {{ s.tips.length }} tips</button>

        <div v-if="codeFor(s)" class="mt-3 flex flex-wrap items-center gap-3">
          <div class="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-dashed border-line-strong px-3 py-1.5 sm:flex-none">
            <span class="min-w-0"><span class="block text-xs text-muted">{{ codeFor(s)!.partner.name }} code</span><span class="block font-display text-xl tracking-wider tabular-nums">{{ codeFor(s)!.code }}</span></span>
            <PromoCopyCode :code="codeFor(s)!.code" :partner="codeFor(s)!.partner.name" kind="booking" bare />
          </div>
          <a v-if="b.href(codeFor(s)!)" :href="b.href(codeFor(s)!)" rel="sponsored nofollow noopener" target="_blank" class="btn btn-primary flex-1 whitespace-nowrap sm:flex-none" :aria-label="`Open ${codeFor(s)!.partner.name} to load the slip (sponsored, opens in a new tab)`">Open {{ codeFor(s)!.partner.name }}<UiIcon name="externalLink" :size="14" /></a>
        </div>
        <p v-if="codeFor(s) && codeFor(s)!.tipIds.length < s.tips.length" class="mt-2 flex items-start gap-1.5 text-sm text-muted"><UiIcon name="alert" :size="16" class="mt-0.5 shrink-0" />{{ codeFor(s)!.partner.name }} does not offer {{ s.tips.length - codeFor(s)!.tipIds.length }} of these games, so this code has {{ codeFor(s)!.tipIds.length }} of {{ s.tips.length }} tips.</p>
        <p v-if="!codeFor(s)" class="mt-3 text-sm text-muted">No {{ activePartner?.name }} code for this slip. Codes here: {{ s.codes.map((c) => c.partner.name).join(", ") }}.</p>
      </article>
    </div>

    <!-- footer -->
    <div class="mt-3 space-y-1">
      <PromoRewardLine v-if="!vip" />
      <p class="text-xs text-muted">{{ BOARD_NOTE }}</p>
      <PromoMeta label="Sponsored" />
    </div>
  </section>
  <slot v-else-if="settled" name="fallback" />
</template>
