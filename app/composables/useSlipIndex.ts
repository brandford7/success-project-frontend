// Which booking-code slip on the current page holds a tip: tip id -> { anchor, title }. Filled by PromoSlipRow once
// its slips load (client only) and cleared when it unmounts, so a fixture row can link "In Afternoon code" to it.
// Empty on the server and on first render, so there is no hydration mismatch.
export interface SlipRef { anchor: string; title: string }
export const useSlipIndex = () => useState<Record<string, SlipRef>>("slip-index", () => ({}));
