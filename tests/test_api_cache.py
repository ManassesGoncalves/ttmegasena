from pathlib import Path

from mega_analytics.api import AnalyticsState
from mega_analytics.database import init_db


def test_persistent_cache_round_trip(tmp_path: Path) -> None:
    db_path = tmp_path / "analytics.db"
    init_db(db_path)
    state = AnalyticsState(db_path=db_path)
    state.contests = [{"numero": 1, "d1": 1}]
    state.validation = {"is_valid": True}
    state.stats = {"metadata": {"total_concursos": 1}}
    state.cooccurrence = {"matrix": []}
    state.clusters = {"clusters": []}
    state.sum_theoretical = {"sums": []}

    assert state.save_persistent_cache()

    restored = AnalyticsState(db_path=db_path)
    assert restored.load_persistent_cache()
    assert restored.contests == state.contests
    assert restored.stats == state.stats
    assert restored.cache_status == "hit"


def test_corrupted_persistent_cache_is_rejected(tmp_path: Path) -> None:
    db_path = tmp_path / "analytics.db"
    init_db(db_path)
    state = AnalyticsState(db_path=db_path)
    state.cache_path.write_text("{corrompido", encoding="utf-8")

    assert not state.load_persistent_cache()
    assert state.cache_status == "corrupt"


def test_refresh_failure_preserves_last_valid_in_memory_state(
    tmp_path: Path,
    monkeypatch,
) -> None:
    db_path = tmp_path / "analytics.db"
    init_db(db_path)
    state = AnalyticsState(db_path=db_path)
    previous_contests = [{"numero": 99, "d1": 1}]
    previous_stats = {"metadata": {"total_concursos": 1}}
    state.contests = previous_contests
    state.stats = previous_stats
    state.validation = {"is_valid": True}

    def fail_refresh() -> None:
        raise RuntimeError("falha simulada")

    monkeypatch.setattr("mega_analytics.api.init_db", fail_refresh)

    state.refresh()

    assert state.contests == previous_contests
    assert state.stats == previous_stats
    assert state.cache_status == "refresh_error"


def test_stale_cache_is_detected_without_deleting_it(tmp_path: Path) -> None:
    db_path = tmp_path / "analytics.db"
    init_db(db_path)
    state = AnalyticsState(db_path=db_path)
    state.contests = [{"numero": 1, "d1": 1}]
    state.validation = {"is_valid": True}
    state.stats = {"metadata": {"total_concursos": 1}}
    state.cooccurrence = {}
    state.clusters = {}
    state.sum_theoretical = {}
    assert state.save_persistent_cache()

    state.cache_updated_at = "2000-01-01T00:00:00+00:00"
    assert not state.is_fresh()
    assert state.cache_path.exists()
