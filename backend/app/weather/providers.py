from typing import Protocol

import httpx


class WeatherProviderPort(Protocol):
    """Port fetching daily max temperature by city name only — never coordinates (RF-47, RNF-11)."""

    async def get_city_max_temp_c(self, city: str) -> float | None: ...


class FakeWeatherProvider(WeatherProviderPort):
    """In-memory weather adapter for deterministic smart-reminder testing."""

    def __init__(self, temps_by_city: dict[str, float] | None = None) -> None:
        self._temps = {k.lower(): v for k, v in (temps_by_city or {}).items()}

    async def get_city_max_temp_c(self, city: str) -> float | None:
        return self._temps.get(city.strip().lower(), 26.0)


class OpenMeteoWeatherProvider(WeatherProviderPort):
    """Open-Meteo city geocoding + forecast lookup without ever persisting coordinates (RNF-11)."""

    async def get_city_max_temp_c(self, city: str) -> float | None:
        clean_city = city.strip()
        if not clean_city:
            return None
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                geo = await client.get(
                    "https://geocoding-api.open-meteo.com/v1/search",
                    params={"name": clean_city, "count": 1, "language": "pt"},
                )
                geo.raise_for_status()
                results = geo.json().get("results") or []
                if not results:
                    return None
                lat = results[0]["latitude"]
                lon = results[0]["longitude"]
                forecast = await client.get(
                    "https://api.open-meteo.com/v1/forecast",
                    params={
                        "latitude": lat,
                        "longitude": lon,
                        "daily": "temperature_2m_max",
                        "forecast_days": 1,
                    },
                )
                forecast.raise_for_status()
                temps = forecast.json().get("daily", {}).get("temperature_2m_max") or []
                return float(temps[0]) if temps else None
        except (httpx.HTTPError, KeyError, ValueError, TypeError):
            return None
