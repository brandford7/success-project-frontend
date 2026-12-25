<template>
  <div class="relative">
    <label v-if="label" :for="inputId" class="label">{{ label }}</label>
    <input :id="inputId" v-model="inputValue" type="text" :placeholder="placeholder" :required="required" class="input" autocomplete="off" role="combobox" :aria-expanded="showSuggestions" @input="handleInput" @focus="showSuggestions = true" @blur="handleBlur" />
    <ul v-if="showSuggestions && (filteredLeagues.length > 0 || (inputValue.length < 2 && popularLeagues.length > 0))" class="card absolute z-20 mt-1 max-h-64 w-full overflow-y-auto p-1 shadow-pop" role="listbox">
      <li v-if="inputValue.length < 2 && !filteredLeagues.length" class="px-3 py-1.5 text-xs font-semibold text-muted">Popular leagues</li>
      <li v-for="league in (filteredLeagues.length ? filteredLeagues : popularLeagues)" :key="league.id" role="option" class="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 hover:bg-surface2" @mousedown.prevent="selectLeague(league)">
        <span><span class="block text-sm font-semibold">{{ league.name }}</span><span class="block text-xs text-muted">{{ league.country }}</span></span>
        <span v-if="league.usageCount > 0" class="text-xs tabular-nums text-muted">{{ league.usageCount }} tips</span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
const inputId = useId();
interface League {
  id: string
  name: string
  country: string
  usageCount: number
}

interface Props {
  modelValue: string 
  label?: string
  placeholder?: string
  required?: boolean
}

interface Emits {
  (e: 'update:modelValue', value: string): void
  (e: 'update:country', value: string): void
  (e: 'league-selected', league: League): void
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Enter league name...',
  required: false,
})

const emit = defineEmits<Emits>()

const inputValue = ref(props.modelValue)
const showSuggestions = ref(false)
const allLeagues = ref<League[]>([])
const popularLeagues = ref<League[]>([])

const filteredLeagues = computed(() => {
  if (!inputValue.value || inputValue.value.length < 2) {
    return []
  }

  const query = inputValue.value.toLowerCase()
  return allLeagues.value
    .filter(league => 
      league.name.toLowerCase().includes(query) ||
      league.country.toLowerCase().includes(query)
    )
    .slice(0, 10)
})

// Watch modelValue prop changes
watch(() => props.modelValue, (newValue) => {
  inputValue.value = newValue
})

// Fetch leagues on mount
onMounted(async () => {
  await fetchPopularLeagues()
  await fetchAllLeagues()
})

const fetchAllLeagues = async () => {
  try {
    const { $api } = useNuxtApp()
    const { data } = await $api.get('/leagues')
    allLeagues.value = data
  } catch (error) {
    console.error('Failed to fetch leagues:', error)
  }
}

const fetchPopularLeagues = async () => {
  try {
    const { $api } = useNuxtApp()
    const { data } = await $api.get('/leagues/popular?limit=10')
    popularLeagues.value = data
  } catch (error) {
    console.error('Failed to fetch popular leagues:', error)
  }
}

const handleInput = () => {
  emit('update:modelValue', inputValue.value)
  showSuggestions.value = true
}

const selectLeague = (league: League) => {
  inputValue.value = league.name
  emit('update:modelValue', league.name)
  emit('update:country', league.country)
  emit('league-selected', league)
  showSuggestions.value = false
}

// Add this watch to sync country when data loads or modelValue changes
watch([() => props.modelValue, allLeagues], ([newModel, leagues]) => {
  if (newModel && leagues.length > 0) {
    // Find the league object that matches the name in the input
    const matchedLeague = leagues.find(
      l => l.name.toLowerCase() === newModel.toLowerCase()
    );

    if (matchedLeague) {
      // Emit the country so the parent's form.country gets populated
      emit('update:country', matchedLeague.country);
      // Also emit league-selected so the parent knows it's a "valid" match
      emit('league-selected', matchedLeague);
    }
  }
}, { immediate: true });

const handleBlur = () => {
  // Delay to allow click on suggestion
  setTimeout(() => {
    showSuggestions.value = false
  }, 200)
}
</script>