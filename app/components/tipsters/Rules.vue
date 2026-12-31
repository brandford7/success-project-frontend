<script setup lang="ts">
// The tipster rules in plain words, shown on the application form and the dashboard.
defineProps<{ headingLevel?: 2 | 3; hideHeading?: boolean }>();
</script>
<template>
  <section aria-labelledby="ts-rules-h">
    <component :is="`h${headingLevel ?? 2}`" id="ts-rules-h" class="font-display text-xl" :class="hideHeading ? 'sr-only' : ''">Tipster rules</component>
    <ul class="mt-2 space-y-2 text-sm">
      <li class="flex gap-2"><UiIcon name="check" :size="16" class="mt-0.5 text-muted" /><span>Your tips are free to read. Every tip is recorded automatically and stays on your public record, won or lost.</span></li>
      <li class="flex gap-2"><UiIcon name="clock" :size="16" class="mt-0.5 text-muted" /><span>Post at least 5 minutes before kickoff, up to 14 days ahead, with the kickoff on a 5-minute mark (17:00, 17:05), and one tip per team within 36 hours (a team's Saturday and Monday games are fine; a second tip on the same game under another name is not). The match, kickoff, market, pick and odds are fixed once posted. You can add to the reasoning until 5 minutes before kickoff (every change is shown on your profile), and withdraw a tip only within 10 minutes of posting (your profile shows how many you withdrew).</span></li>
      <li class="flex gap-2"><UiIcon name="gavel" :size="16" class="mt-0.5 text-muted" /><span>Success Secrets Bet settles every result and checks the kickoff and the odds. Tipsters cannot mark their own tips won or lost. If your odds were not available, an admin corrects them to the real price and the tip says so.</span></li>
      <li class="flex gap-2"><UiIcon name="list" :size="16" class="mt-0.5 text-muted" /><span>Markets: full time result, over or under 2.5 goals, and both teams to score. Odds from 1.10 to 10.00, up to 10 tips a day (resets at 00:00 GMT; withdrawn tips still count). You are ranked once you have 20 won or lost tips.</span></li>
      <li class="flex gap-2"><UiIcon name="alert" :size="16" class="mt-0.5 text-muted" /><span>No wording that promises a result: "sure win", "guaranteed", "100%", "dead cert", "can't lose", "fixed match", "banker of the day" or "risk free" is refused, also misspelt or disguised. Every tip can lose.</span></li>
      <li class="flex gap-2"><UiIcon name="circleX" :size="16" class="mt-0.5 text-muted" /><span>No links, phone numbers, emails, @handles, social media or messaging apps, and no names or text that look like Success Secrets Bet or its staff. Changes to your name, bio or leagues are checked before they show. Tips posted after kick-off or for the wrong fixture are voided and count as a strike.</span></li>
      <li class="flex gap-2"><UiIcon name="shield" :size="16" class="mt-0.5 text-muted" /><span>You must be 18 or over. We can suspend tipsters who break these rules or the <NuxtLink to="/terms" class="font-semibold text-primary underline-offset-2 hover:underline">terms of use</NuxtLink>.</span></li>
    </ul>
  </section>
</template>
