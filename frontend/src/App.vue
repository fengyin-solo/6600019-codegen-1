<template>
  <div class="flex h-screen">
    <!-- Sidebar -->
    <div class="w-72 bg-gray-900 p-4 flex flex-col gap-3 border-r border-gray-800 overflow-y-auto">
      <h1 class="text-lg font-bold text-cyan-400">地震波形 P/S 波分析</h1>

      <div>
        <label class="block bg-cyan-500 text-black text-center py-2 rounded cursor-pointer hover:bg-cyan-400 text-sm font-medium">
          上传 SAC/miniSEED
          <input type="file" @change="onUpload" class="hidden" />
        </label>
      </div>
      <button @click="store.loadMockData()" class="bg-gray-800 py-2 rounded text-sm hover:bg-gray-700">
        加载模拟数据
      </button>

      <!-- Events -->
      <div class="bg-gray-800 rounded-xl p-3">
        <h3 class="text-cyan-300 font-bold text-sm mb-2">地震事件目录</h3>
        <div v-for="e in store.events" :key="e.id"
          @click="onSelectEvent(e.id)"
          class="bg-gray-700 rounded p-2 mb-1 text-xs cursor-pointer hover:bg-gray-600 transition-colors"
          :class="store.selectedEvent?.id === e.id ? 'ring-1 ring-cyan-500 bg-gray-650' : ''">
          <div class="flex items-center justify-between">
            <span class="font-semibold text-white">M{{ e.magnitude.toFixed(1) }} {{ e.location }}</span>
            <span v-if="store.isLoading && store.selectedEvent?.id === e.id" class="text-cyan-400 animate-pulse">回放中...</span>
          </div>
          <div class="text-gray-400 mt-1">深度 {{ e.depth }}km | {{ formatOriginTime(e.originTime) }}</div>
        </div>
      </div>

      <!-- STA/LTA Parameters -->
      <div class="bg-gray-800 rounded-xl p-3 space-y-2">
        <h3 class="text-cyan-300 font-bold text-sm">STA/LTA 参数</h3>
        <div>
          <label class="text-gray-400 text-xs">STA 窗口: {{ store.staWindow.toFixed(1) }}s</label>
          <input type="range" v-model.number="store.staWindow" min="0.5" max="5" step="0.1" class="w-full" />
        </div>
        <div>
          <label class="text-gray-400 text-xs">LTA 窗口: {{ store.ltaWindow.toFixed(1) }}s</label>
          <input type="range" v-model.number="store.ltaWindow" min="5" max="30" step="0.5" class="w-full" />
        </div>
        <div>
          <label class="text-gray-400 text-xs">触发阈值: {{ store.threshold.toFixed(1) }}</label>
          <input type="range" v-model.number="store.threshold" min="1" max="10" step="0.5" class="w-full" />
        </div>
        <button @click="runPick" class="w-full bg-cyan-600 py-2 rounded text-sm hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed" :disabled="!store.waveform">
          运行自动拾取
        </button>
      </div>

      <!-- Picks -->
      <div class="bg-gray-800 rounded-xl p-3">
        <h3 class="text-cyan-300 font-bold text-sm mb-2">震相拾取结果</h3>
        <div v-for="p in store.picks" :key="p.id" class="flex justify-between bg-gray-700 rounded p-2 mb-1 text-sm">
          <span :class="p.type === 'P' ? 'text-red-400' : 'text-blue-400'">{{ p.type }} 波</span>
          <span>{{ p.time.toFixed(2) }}s</span>
          <span class="text-gray-400">{{ (p.confidence * 100).toFixed(0) }}%</span>
        </div>
        <div v-if="!store.picks.length" class="text-gray-600 text-xs">加载数据后运行拾取</div>
      </div>

      <!-- Stations -->
      <div class="bg-gray-800 rounded-xl p-3">
        <h3 class="text-cyan-300 font-bold text-sm mb-2">台站分布</h3>
        <div v-for="s in store.stations" :key="s.id"
          @click="store.selectedStation = s"
          class="bg-gray-700 rounded p-2 mb-1 text-sm cursor-pointer hover:bg-gray-600"
          :class="store.selectedStation?.id === s.id ? 'ring-1 ring-cyan-500' : ''">
          {{ s.name }} <span class="text-gray-400 text-xs">({{ s.latitude.toFixed(1) }}, {{ s.longitude.toFixed(1) }})</span>
        </div>
        <div v-if="!store.stations.length" class="text-gray-600 text-xs">无相关台站数据</div>
      </div>
    </div>

    <!-- Main: Waveform Charts -->
    <div class="flex-1 flex flex-col gap-2 p-4 overflow-y-auto">
      <!-- Event Info Header -->
      <div v-if="store.selectedEvent" class="bg-gray-800 rounded-xl p-4 flex items-center gap-6">
        <div class="flex items-center gap-2">
          <span class="text-gray-400 text-sm">当前回放:</span>
          <span class="text-xl font-bold text-cyan-400">M{{ store.selectedEvent.magnitude.toFixed(1) }}</span>
        </div>
        <div class="text-gray-300">
          <span class="font-semibold">{{ store.selectedEvent.location }}</span>
          <span class="text-gray-500 mx-2">|</span>
          <span>震源深度 {{ store.selectedEvent.depth }} km</span>
          <span class="text-gray-500 mx-2">|</span>
          <span>发震时刻 {{ formatOriginTime(store.selectedEvent.originTime) }}</span>
        </div>
      </div>

      <WaveformChart v-if="store.waveform" />
      <div v-else class="flex-1 flex flex-col items-center justify-center text-gray-600 gap-3">
        <svg class="w-16 h-16 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
        <p>请点击左侧地震事件进行回放，或上传数据、加载模拟波形</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useSeismicStore } from './store/seismic'
import WaveformChart from './components/WaveformChart.vue'

const store = useSeismicStore()

function onUpload(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) store.uploadAndAnalyze(file)
}

function runPick() {
  store.picks = store.staLtaPicking()
}

function onSelectEvent(eventId: string) {
  store.loadEventById(eventId)
}

function formatOriginTime(iso: string): string {
  try {
    return iso.replace('T', ' ').slice(0, 16)
  } catch {
    return iso
  }
}
</script>
