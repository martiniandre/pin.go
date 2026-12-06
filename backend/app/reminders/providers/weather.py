import asyncio
import re
from datetime import date

import httpx

from app.core.logging import get_logger
from app.reminders.ports import WeatherProviderPort

logger = get_logger("reminders.weather")

OPEN_METEO_GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
MAX_WEATHER_CACHE_ENTRIES = 512
_SAFE_CITY_PATTERN = re.compile(r"^[\w\s,.'-]{1,120}$", re.UNICODE)


class FakeWeatherProvider(WeatherProviderPort):
    """Deterministic in-memory weather adapter for development and automated tests."""

    def __init__(self, temps_by_city: dict[str, float] | None = None) -> None:
        self._temps = {key.strip().lower(): val for key, val in (temps_by_city or {}).items()}

    async def get_daily_max_temp_c(self, *, city: str, local_day: date) -> float | None:
        _ = local_day
        cleaned = city.strip().lower()
        if not cleaned:
            return None
        return self._temps.get(cleaned)


class OpenMeteoWeatherProvider(WeatherProviderPort):
    """City-level weather adapter powered by Open-Meteo (never persists or logs coordinates)."""

    def __init__(
        self,
        *,
        timeout_seconds: float = 5.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._timeout = timeout_seconds
        self._transport = transport
        self._cache: dict[tuple[str, date], float | None] = {}
        self._in_flight: dict[tuple[str, date], asyncio.Task[float | None]] = {}

    def _set_cache(self, cache_key: tuple[str, date], value: float | None) -> None:
        if len(self._cache) >= MAX_WEATHER_CACHE_ENTRIES:
            oldest_key = next(iter(self._cache))
            self._cache.pop(oldest_key, None)
        self._cache[cache_key] = value

    async def get_daily_max_temp_c(self, *, city: str, local_day: date) -> float | None:
        cleaned_city = city.strip()
        normalized = cleaned_city.lower()
        if not normalized or not _SAFE_CITY_PATTERN.fullmatch(cleaned_city):
            return None

        cache_key = (normalized, local_day)
        if cache_key in self._cache:
            return self._cache[cache_key]

        existing_task = self._in_flight.get(cache_key)
        if existing_task is not None:
            return await asyncio.shield(existing_task)

        async def _run_fetch() -> float | None:
            try:
                return await self._fetch_from_open_meteo(cleaned_city, local_day, cache_key)
            finally:
                self._in_flight.pop(cache_key, None)

        task = asyncio.create_task(_run_fetch())
        self._in_flight[cache_key] = task
        return await asyncio.shield(task)

    async def _fetch_from_open_meteo(
        self,
        cleaned_city: str,
        local_day: date,
        cache_key: tuple[str, date],
    ) -> float | None:
        try:
            async with httpx.AsyncClient(
                timeout=self._timeout,
                transport=self._transport,
            ) as client:
                geo_resp = await client.get(
                    OPEN_METEO_GEOCODE_URL,
                    params={"name": cleaned_city, "count": 1, "language": "pt", "format": "json"},
                )
                geo_resp.raise_for_status()
                geo_payload = geo_resp.json()
                results = geo_payload.get("results") if isinstance(geo_payload, dict) else None
                if not isinstance(results, list) or not results:
                    self._set_cache(cache_key, None)
                    return None

                first = results[0]
                if not isinstance(first, dict):
                    self._set_cache(cache_key, None)
                    return None
                lat = first.get("latitude")
                lon = first.get("longitude")
                if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
                    self._set_cache(cache_key, None)
                    return None

                iso_day = local_day.isoformat()
                forecast_resp = await client.get(
                    OPEN_METEO_FORECAST_URL,
                    params={
                        "latitude": lat,
                        "longitude": lon,
                        "daily": "temperature_2m_max",
                        "start_date": iso_day,
                        "end_date": iso_day,
                        "timezone": "auto",
                    },
                )
                forecast_resp.raise_for_status()
                forecast_payload = forecast_resp.json()
                daily = (
                    forecast_payload.get("daily") if isinstance(forecast_payload, dict) else None
                )
                max_list = daily.get("temperature_2m_max") if isinstance(daily, dict) else None
                if (
                    isinstance(max_list, list)
                    and max_list
                    and isinstance(max_list[0], (int, float))
                ):
                    temp = float(max_list[0])
                    self._set_cache(cache_key, temp)
                    return temp
        except Exception:
            logger.warning("reminders.weather.lookup_failed")
            return None

        self._set_cache(cache_key, None)
        return None
