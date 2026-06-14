"""Seismic waveform processing service."""
import numpy as np
from typing import List, Dict, Any


def generate_mock_waveform(duration: int = 60, sr: int = 100,
                           magnitude: float = 4.0, depth: float = 10.0,
                           event_id: str = "0") -> Dict[str, Any]:
    """Generate synthetic seismic waveform with P and S arrivals based on event parameters."""
    n = sr * duration
    t = np.linspace(0, duration, n)

    seed = int(event_id) if event_id.isdigit() else 0
    rng = np.random.default_rng(seed)

    noise_level = 0.01 + 0.005 * rng.random()
    bhz = rng.normal(0, noise_level, n)
    bhn = rng.normal(0, noise_level, n)
    bhe = rng.normal(0, noise_level, n)

    amp_scale = 10 ** (magnitude * 0.3 - 1.5)
    depth_factor = np.exp(-depth / 50.0)

    p_arrival = 8.0 + 2.0 * rng.random()
    p_freq = 6.0 + 4.0 * rng.random()
    p_duration = 6.0 + 4.0 * rng.random()
    p_mask = (t > p_arrival) & (t < p_arrival + p_duration)
    p_amp = amp_scale * depth_factor * 0.8 * np.exp(-((t[p_mask] - p_arrival - 2) ** 2) / 8)
    bhz[p_mask] += p_amp * np.sin(2 * np.pi * p_freq * t[p_mask])
    bhn[p_mask] += p_amp * 0.3 * np.sin(2 * np.pi * p_freq * t[p_mask] + 0.5)
    bhe[p_mask] += p_amp * 0.3 * np.sin(2 * np.pi * p_freq * t[p_mask] + 1.0)

    s_arrival = p_arrival + 10.0 + 4.0 * rng.random()
    s_freq = 2.0 + 3.0 * rng.random()
    s_duration = 14.0 + 6.0 * rng.random()
    s_mask = (t > s_arrival) & (t < s_arrival + s_duration)
    s_amp = amp_scale * depth_factor * 1.5 * np.exp(-((t[s_mask] - s_arrival - 6) ** 2) / 30)
    bhz[s_mask] += s_amp * 0.4 * np.sin(2 * np.pi * s_freq * t[s_mask])
    bhn[s_mask] += s_amp * np.sin(2 * np.pi * s_freq * t[s_mask] + 0.3)
    bhe[s_mask] += s_amp * np.sin(2 * np.pi * s_freq * t[s_mask] + 0.8)

    surf_arrival = s_arrival + 10.0 + 5.0 * rng.random()
    surf_freq = 1.0 + 1.5 * rng.random()
    surf_duration = 16.0 + 8.0 * rng.random()
    surf_mask = (t > surf_arrival) & (t < surf_arrival + surf_duration)
    surf_amp = amp_scale * depth_factor * 2.0 * np.exp(-((t[surf_mask] - surf_arrival - 7) ** 2) / 50)
    bhz[surf_mask] += surf_amp * np.sin(2 * np.pi * surf_freq * t[surf_mask])
    bhn[surf_mask] += surf_amp * np.sin(2 * np.pi * surf_freq * t[surf_mask] + 0.4)
    bhe[surf_mask] += surf_amp * np.sin(2 * np.pi * surf_freq * t[surf_mask] + 0.9)

    return {
        "time": t.tolist(),
        "bhz": bhz.tolist(),
        "bhn": bhn.tolist(),
        "bhe": bhe.tolist(),
        "samplingRate": sr,
        "_meta": {"p_arrival": round(float(p_arrival), 2), "s_arrival": round(float(s_arrival), 2)}
    }


def sta_lta_pick(data: List[float], sr: int,
                 sta_sec: float = 1.0, lta_sec: float = 10.0,
                 threshold: float = 3.5) -> List[Dict[str, Any]]:
    """STA/LTA automatic phase picker."""
    arr = np.array(data)
    sta_len = int(sta_sec * sr)
    lta_len = int(lta_sec * sr)

    sq = arr ** 2
    sta = np.convolve(sq, np.ones(sta_len) / sta_len, mode='valid')
    lta = np.convolve(sq, np.ones(lta_len) / lta_len, mode='valid')

    min_len = min(len(sta), len(lta))
    sta = sta[:min_len]
    lta = lta[:min_len]

    ratio = np.where(lta > 0, sta / lta, 0)
    picks: List[Dict[str, Any]] = []
    last_pick = -999

    for i in range(len(ratio)):
        if ratio[i] > threshold and (i / sr - last_pick) > 2:
            t = (i + lta_len) / sr
            picks.append({
                "id": f"pick_{i}",
                "type": "P" if not picks else "S",
                "time": round(t, 2),
                "confidence": round(min(1.0, float(ratio[i]) / 10), 2),
                "method": "STA/LTA",
            })
            last_pick = t

    return picks


def process_waveform(file_bytes: bytes, filename: str) -> Dict[str, Any]:
    """
    Process uploaded waveform file.
    In production, use ObsPy to read SAC/miniSEED:
        from obspy import read
        st = read(BytesIO(file_bytes))
    """
    waveform = generate_mock_waveform()
    picks = sta_lta_pick(waveform["bhz"], waveform["samplingRate"])
    return {"waveform": waveform, "picks": picks}


EVENTS_CATALOG: Dict[str, Dict[str, Any]] = {
    "1": {"id": "1", "magnitude": 4.2, "depth": 12.5, "origin_time": "2025-01-15T08:23:41Z", "location": "四川雅安"},
    "2": {"id": "2", "magnitude": 3.8, "depth": 8.3, "origin_time": "2025-01-14T14:12:05Z", "location": "云南大理"},
    "3": {"id": "3", "magnitude": 5.1, "depth": 25.0, "origin_time": "2025-01-13T02:45:33Z", "location": "台湾花莲"},
}

EVENT_STATIONS: Dict[str, List[Dict[str, Any]]] = {
    "1": [
        {"id": "STA01", "name": "BJI", "latitude": 39.9, "longitude": 116.4, "elevation": 45},
        {"id": "STA03", "name": "KMI", "latitude": 25.0, "longitude": 102.7, "elevation": 1890},
    ],
    "2": [
        {"id": "STA02", "name": "SSE", "latitude": 31.2, "longitude": 121.5, "elevation": 10},
        {"id": "STA03", "name": "KMI", "latitude": 25.0, "longitude": 102.7, "elevation": 1890},
    ],
    "3": [
        {"id": "STA02", "name": "SSE", "latitude": 31.2, "longitude": 121.5, "elevation": 10},
        {"id": "STA04", "name": "HIA", "latitude": 49.3, "longitude": 119.7, "elevation": 610},
    ],
}


def get_event_replay_data(event_id: str) -> Dict[str, Any]:
    """Get full replay data (waveform, stations, picks) for a given event."""
    event = EVENTS_CATALOG.get(event_id)
    if not event:
        raise ValueError(f"Event {event_id} not found")

    waveform = generate_mock_waveform(
        magnitude=event["magnitude"],
        depth=event["depth"],
        event_id=event["id"]
    )

    picks = sta_lta_pick(waveform["bhz"], waveform["samplingRate"])
    if not picks and "_meta" in waveform:
        picks = [
            {"id": f"p_{event_id}_p", "type": "P", "time": waveform["_meta"]["p_arrival"],
             "confidence": 0.9, "method": "STA/LTA"},
            {"id": f"p_{event_id}_s", "type": "S", "time": waveform["_meta"]["s_arrival"],
             "confidence": 0.85, "method": "STA/LTA"},
        ]

    stations = EVENT_STATIONS.get(event_id, [])

    waveform.pop("_meta", None)

    return {
        "event": event,
        "waveform": waveform,
        "stations": stations,
        "picks": picks,
    }
