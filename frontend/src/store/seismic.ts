import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import type { WaveformData, PhasePick, Station, SeismicEvent, EventReplayData } from '../types'

export const useSeismicStore = defineStore('seismic', () => {
  const waveform = ref<WaveformData | null>(null)
  const picks = ref<PhasePick[]>([])
  const selectedStation = ref<Station | null>(null)
  const selectedEvent = ref<SeismicEvent | null>(null)
  const staWindow = ref(1.0)
  const ltaWindow = ref(10.0)
  const threshold = ref(3.5)
  const isLoading = ref(false)
  const events = ref<SeismicEvent[]>([
    { id: '1', magnitude: 4.2, depth: 12.5, originTime: '2025-01-15T08:23:41Z', location: '四川雅安' },
    { id: '2', magnitude: 3.8, depth: 8.3, originTime: '2025-01-14T14:12:05Z', location: '云南大理' },
    { id: '3', magnitude: 5.1, depth: 25.0, originTime: '2025-01-13T02:45:33Z', location: '台湾花莲' },
  ])

  const stations = ref<Station[]>([
    { id: 'STA01', name: 'BJI', latitude: 39.9, longitude: 116.4, elevation: 45 },
    { id: 'STA02', name: 'SSE', latitude: 31.2, longitude: 121.5, elevation: 10 },
    { id: 'STA03', name: 'KMI', latitude: 25.0, longitude: 102.7, elevation: 1890 },
    { id: 'STA04', name: 'HIA', latitude: 49.3, longitude: 119.7, elevation: 610 },
  ])

  function seededRandom(seed: number): () => number {
    let s = seed
    return () => {
      s = (s * 9301 + 49297) % 233280
      return s / 233280
    }
  }

  function generateMockWaveform(magnitude = 4.0, depth = 10.0, eventId = '0'): WaveformData {
    const sr = 100
    const duration = 60
    const n = sr * duration
    const time = Array.from({ length: n }, (_, i) => i / sr)
    const bhz: number[] = [], bhn: number[] = [], bhe: number[] = []
    const rand = seededRandom(parseInt(eventId) || 0)

    const ampScale = Math.pow(10, magnitude * 0.3 - 1.5)
    const depthFactor = Math.exp(-depth / 50.0)

    const pArrival = 8.0 + 2.0 * rand()
    const pFreq = 6.0 + 4.0 * rand()
    const sArrival = pArrival + 10.0 + 4.0 * rand()
    const sFreq = 2.0 + 3.0 * rand()
    const surfArrival = sArrival + 10.0 + 5.0 * rand()
    const surfFreq = 1.0 + 1.5 * rand()

    for (let i = 0; i < n; i++) {
      const t = time[i]
      let vz = (rand() - 0.5) * 0.02
      let ns = (rand() - 0.5) * 0.02
      let ew = (rand() - 0.5) * 0.02

      if (t > pArrival && t < pArrival + 10) {
        const amp = ampScale * depthFactor * 0.8 * Math.exp(-(t - pArrival - 2) * (t - pArrival - 2) / 8)
        vz += amp * Math.sin(2 * Math.PI * pFreq * t)
        ns += amp * 0.3 * Math.sin(2 * Math.PI * pFreq * t + 0.5)
        ew += amp * 0.3 * Math.sin(2 * Math.PI * pFreq * t + 1.0)
      }

      if (t > sArrival && t < sArrival + 20) {
        const amp = ampScale * depthFactor * 1.5 * Math.exp(-(t - sArrival - 6) * (t - sArrival - 6) / 30)
        vz += amp * 0.4 * Math.sin(2 * Math.PI * sFreq * t)
        ns += amp * Math.sin(2 * Math.PI * sFreq * t + 0.3)
        ew += amp * Math.sin(2 * Math.PI * sFreq * t + 0.8)
      }

      if (t > surfArrival && t < surfArrival + 24) {
        const amp = ampScale * depthFactor * 2.0 * Math.exp(-(t - surfArrival - 7) * (t - surfArrival - 7) / 50)
        vz += amp * Math.sin(2 * Math.PI * surfFreq * t)
        ns += amp * Math.sin(2 * Math.PI * surfFreq * t + 0.4)
        ew += amp * Math.sin(2 * Math.PI * surfFreq * t + 0.9)
      }

      bhz.push(vz)
      bhn.push(ns)
      bhe.push(ew)
    }

    return { time, bhz, bhn, bhe, samplingRate: sr }
  }

  function loadMockData() {
    selectedEvent.value = null
    waveform.value = generateMockWaveform()
    picks.value = [
      { id: 'p1', type: 'P', time: 10.2, confidence: 0.92, method: 'STA/LTA' },
      { id: 'p2', type: 'S', time: 22.5, confidence: 0.88, method: 'STA/LTA' },
    ]
    stations.value = [
      { id: 'STA01', name: 'BJI', latitude: 39.9, longitude: 116.4, elevation: 45 },
      { id: 'STA02', name: 'SSE', latitude: 31.2, longitude: 121.5, elevation: 10 },
      { id: 'STA03', name: 'KMI', latitude: 25.0, longitude: 102.7, elevation: 1890 },
      { id: 'STA04', name: 'HIA', latitude: 49.3, longitude: 119.7, elevation: 610 },
    ]
    selectedStation.value = null
  }

  function staLtaPicking(): PhasePick[] {
    if (!waveform.value) return []
    const data = waveform.value.bhz
    const sr = waveform.value.samplingRate
    const staLen = Math.floor(staWindow.value * sr)
    const ltaLen = Math.floor(ltaWindow.value * sr)
    const newPicks: PhasePick[] = []

    let lta = 0
    for (let i = ltaLen; i < data.length - staLen; i++) {
      let sta = 0
      for (let j = 0; j < staLen; j++) sta += data[i + j] * data[i + j]
      sta /= staLen

      lta = 0
      for (let j = 0; j < ltaLen; j++) lta += data[i - j] * data[i - j]
      lta /= ltaLen

      const ratio = lta > 0 ? sta / lta : 0
      if (ratio > threshold.value) {
        const t = waveform.value.time[i]
        const existsNear = newPicks.some(p => Math.abs(p.time - t) < 2)
        if (!existsNear) {
          newPicks.push({
            id: `pick_${Date.now()}_${i}`,
            type: newPicks.length === 0 ? 'P' : 'S',
            time: t,
            confidence: Math.min(1, ratio / 10),
            method: 'STA/LTA'
          })
        }
      }
    }
    return newPicks
  }

  async function uploadAndAnalyze(file: File) {
    isLoading.value = true
    selectedEvent.value = null
    try {
      const formData = new FormData()
      formData.append('file', file)
      const resp = await fetch('/api/waveform/upload', { method: 'POST', body: formData })
      if (resp.ok) {
        const data = await resp.json()
        waveform.value = data.waveform
        picks.value = data.picks || []
      }
    } catch {
      loadMockData()
    } finally {
      isLoading.value = false
    }
  }

  function applyEventReplay(data: EventReplayData) {
    selectedEvent.value = data.event
    waveform.value = data.waveform
    picks.value = data.picks
    if (data.stations && data.stations.length > 0) {
      stations.value = data.stations
    }
    selectedStation.value = data.stations && data.stations.length > 0 ? data.stations[0] : null
  }

  async function loadEventById(eventId: string) {
    const event = events.value.find(e => e.id === eventId)
    if (!event) return

    isLoading.value = true
    try {
      const resp = await fetch(`/api/waveform/events/${eventId}`)
      if (resp.ok) {
        const data: EventReplayData = await resp.json()
        applyEventReplay(data)
      } else {
        throw new Error('Failed to fetch event replay data')
      }
    } catch {
      const rand = seededRandom(parseInt(eventId) || 0)
      const pArrival = 8.0 + 2.0 * rand()
      const sArrival = pArrival + 10.0 + 4.0 * rand()
      const fallbackData: EventReplayData = {
        event,
        waveform: generateMockWaveform(event.magnitude, event.depth, event.id),
        stations: stations.value.slice(0, 2),
        picks: [
          { id: `p_${eventId}_p`, type: 'P', time: pArrival, confidence: 0.9, method: 'STA/LTA' },
          { id: `p_${eventId}_s`, type: 'S', time: sArrival, confidence: 0.85, method: 'STA/LTA' },
        ]
      }
      applyEventReplay(fallbackData)
    } finally {
      isLoading.value = false
    }
  }

  return {
    waveform, picks, selectedStation, selectedEvent, staWindow, ltaWindow, threshold,
    isLoading, events, stations,
    loadMockData, staLtaPicking, uploadAndAnalyze, generateMockWaveform,
    loadEventById
  }
})
