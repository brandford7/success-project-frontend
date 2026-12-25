<template>
  <div class="relative">
    <label v-if="label" :for="inputId" class="label">{{ label }}</label>
    <input :id="inputId" v-model="inputValue" type="text" :placeholder="placeholder" class="input" autocomplete="off" role="combobox" :aria-expanded="showSuggestions" @input="handleInput" @focus="showSuggestions = true" @blur="handleBlur" />
    <ul v-if="showSuggestions && (filteredPicks.length > 0 || (inputValue.length < 1 && popularPicks.length > 0))" class="card absolute z-20 mt-1 max-h-64 w-full overflow-y-auto p-1 shadow-pop" role="listbox">
      <li v-if="inputValue.length < 1" class="px-3 py-1.5 text-xs font-semibold text-muted">Suggested markets</li>
      <li v-for="pick in (inputValue.length < 1 ? popularPicks : filteredPicks)" :key="pick.id" role="option" class="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 hover:bg-surface2" @mousedown.prevent="selectPick(pick)">
        <span><span class="block text-sm font-semibold">{{ pick.name }}</span><span class="block text-xs text-muted">{{ pick.category }}</span></span>
        <span v-if="pick.usageCount > 0" class="text-xs tabular-nums text-muted">{{ pick.usageCount }} tips</span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
const inputId = useId();
interface Pick {
  id: number
  name: string
  category: string
  usageCount: number
}

interface Props {
  modelValue: string 
  category?: string // The sync-able category prop
  label?: string
  placeholder?: string
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Select a pick...',
})

const emit = defineEmits(['update:modelValue', 'update:category', 'pick-selected'])

const inputValue = ref(props.modelValue)
// the value can arrive later (duplicate, edit): keep the field in step
watch(() => props.modelValue, (v) => { if (v !== inputValue.value) inputValue.value = v ?? '' })
const showSuggestions = ref(false)
const allPicks = ref<Pick[]>([])
const popularPicks = ref<Pick[]>([])

const filteredPicks = computed(() => rankPicks(allPicks.value, inputValue.value))

// Typed (not chosen) pick name: fill the market, preferring full time. A market already set and valid for this
// name is kept (choosing "Over 2.5 / 1st Half Goals" from the list must not be overwritten).
watch([() => props.modelValue, allPicks], () => {
  const match = marketForName(allPicks.value, props.modelValue, props.category)
  if (!match) return
  if (match.category !== props.category) emit('update:category', match.category)
  emit('pick-selected', match)
}, { immediate: true })

const selectPick = (pick: Pick) => {
  inputValue.value = pick.name
  emit('update:modelValue', pick.name)
  emit('update:category', pick.category) 
  emit('pick-selected', pick)
  showSuggestions.value = false
}

const handleInput = () => {
  emit('update:modelValue', inputValue.value)
  showSuggestions.value = true
}

const handleBlur = () => {
  setTimeout(() => (showSuggestions.value = false), 200)
}

// Fetching data
onMounted(async () => {
  const { $api } = useNuxtApp()
  try {
    const [all, popular] = await Promise.all([
      $api.get('/picks'),
      $api.get('/picks/popular?limit=10')
    ])
    // our canonical picks are always offered ("home" finds Home win), merged with the saved pick list
    const saved: Pick[] = all.data ?? []
    const extra = CANONICAL_PICKS.filter((c) => !saved.some((p) => p.name.toLowerCase() === c.name.toLowerCase() && p.category.toLowerCase() === c.category.toLowerCase()))
      .map((c, i) => ({ id: -1 - i, name: c.name, category: c.category, usageCount: 0 }))
    allPicks.value = [...saved, ...extra]
    popularPicks.value = [...popular.data].sort((a: Pick, b: Pick) => marketRank(a.category) - marketRank(b.category) || b.usageCount - a.usageCount)
  } catch (e) {
    console.error("Failed to load picks", e)
  }
})
</script>