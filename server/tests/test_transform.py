from conftest import MANILA, raw_forecast

from etl.transform import transform


def test_tomorrows_daytime_is_day():
    """Regression: every hour used to be compared with today's sunset."""
    hours = {h["time"]: h for h in transform(raw_forecast(), MANILA)["hourly"]}
    assert hours["2026-06-13T12:00"]["isDay"] is True
    assert hours["2026-06-13T23:00"]["isDay"] is False


def test_missing_air_quality_is_not_reported_as_good():
    assert transform(raw_forecast(), MANILA, None)["air"] is None
    assert transform(raw_forecast(), MANILA, {"current": {"european_aqi": None}})["air"] is None
    zero = transform(raw_forecast(), MANILA, {"current": {"european_aqi": 0, "pm2_5": 0.4}})
    assert zero["air"] == {"aqi": 0, "pm25": 0.4}


def test_gaps_are_filled_or_dropped():
    raw = raw_forecast()
    raw["hourly"]["temperature_2m"][5] = None
    hourly = transform(raw, MANILA)["hourly"]
    assert hourly[0]["chance"] == 0
    assert len(hourly) == 47


def test_units_and_place():
    payload = transform(raw_forecast(), MANILA)
    assert payload["current"]["visibilityKm"] == 35.6
    assert payload["place"]["utcOffsetSeconds"] == 28800
    assert payload["place"]["name"] == "Manila"
