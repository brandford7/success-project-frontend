<script setup lang="ts">
// The tipster rules in plain words, shown on the application form and the dashboard.
defineProps<{ headingLevel?: 2 | 3 }>();
</script>
<template>
  <section aria-labelledby="ts-rules-h">
    <component :is="`h${headingLevel ?? 2}`" id="ts-rules-h" class="font-display text-xl">Tipster rules</component>
    <ul class="mt-2 space-y-2 text-sm">
      <li class="flex gap-2"><UiIcon name="check" :size="16" class="mt-0.5 text-muted" /><span>Your tips are free to read. Every tip is recorded automatically and stays on your public record, won or lost.</span></li>
      <li class="flex gap-2"><UiIcon name="clock" :size="16" class="mt-0.5 text-muted" /><span>Post at least 5 minutes before kickoff, up to 14 days ahead. Until 5 minutes before kickoff you can change the pick, odds and reasoning, or delete the tip; the match, league, kickoff and market are fixed once posted. Every edit is shown on your profile.</span></li>
      <li class="flex gap-2"><UiIcon name="gavel" :size="16" class="mt-0.5 text-muted" /><span>Success Secrets Bet settles every result. Tipsters cannot mark their own tips won or lost.</span></li>
      <li class="flex gap-2"><UiIcon name="list" :size="16" class="mt-0.5 text-muted" /><span>Markets: full time result, over or under 2.5 goals, and both teams to score. Odds from 1.10 to 10.00, up to 10 tips a day (resets at 00:00 GMT; deleted tips still count).</span></li>
      <li class="flex gap-2"><UiIcon name="alert" :size="16" class="mt-0.5 text-muted" /><span>No wording that promises a result: "sure win", "sure odds", "guaranteed", "100%", "fixed match", "banker", "no loss" or "risk free" is refused. Every tip can lose.</span></li>
      <li class="flex gap-2"><UiIcon name="circleX" :size="16" class="mt-0.5 text-muted" /><span>No links, phone numbers, emails, @handles or messaging apps, and no names that look like Success Secrets Bet or its staff. Tips posted after kick-off or for the wrong fixture are voided and count as a strike.</span></li>
      <li class="flex gap-2"><UiIcon name="shield" :size="16" class="mt-0.5 text-muted" /><span>You must be 18 or over. We can suspend tipsters who break these rules or the <NuxtLink to="/terms" class="font-semibold text-primary underline-offset-2 hover:underline">terms of use</NuxtLink>.</span></li>
    </ul>
  </section>
</template>
