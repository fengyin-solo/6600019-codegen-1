from pydantic import BaseModel
from typing import List, Optional


class PhasePick(BaseModel):
    id: str
    type: str
    time: float
    confidence: float
    method: str


class Station(BaseModel):
    id: str
    name: str
    latitude: float
    longitude: float
    elevation: float


class SeismicEvent(BaseModel):
    id: str
    magnitude: float
    depth: float
    origin_time: str
    location: str


class WaveformData(BaseModel):
    time: List[float]
    bhz: List[float]
    bhn: List[float]
    bhe: List[float]
    samplingRate: int


class EventReplayData(BaseModel):
    event: SeismicEvent
    waveform: WaveformData
    stations: List[Station]
    picks: List[PhasePick]
