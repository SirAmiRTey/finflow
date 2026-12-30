from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory


REPO_ROOT = Path(__file__).resolve().parents[2]
ALEMBIC_INI = REPO_ROOT / "backend" / "alembic.ini"
MAX_REVISION_ID_LENGTH = 32


def _load_script_directory() -> ScriptDirectory:
    cfg = Config(str(ALEMBIC_INI))
    cfg.set_main_option("script_location", str(REPO_ROOT / "backend" / "alembic"))
    return ScriptDirectory.from_config(cfg)


def test_alembic_revision_ids_fit_varchar_32() -> None:
    """PostgreSQL finflow.alembic_version.version_num defaults to VARCHAR(32)."""
    script = _load_script_directory()
    revisions = list(script.walk_revisions())
    assert revisions, "Expected at least one Alembic revision"

    too_long = [
        (rev.revision, len(rev.revision))
        for rev in revisions
        if len(rev.revision) > MAX_REVISION_ID_LENGTH
    ]
    assert not too_long, (
        f"Alembic revision ID(s) exceed {MAX_REVISION_ID_LENGTH} chars: {too_long}"
    )


def test_alembic_has_single_linear_head() -> None:
    """Guard against forked or branched Alembic revision graphs."""
    script = _load_script_directory()
    heads = script.get_heads()
    bases = script.get_bases()
    revisions = list(script.walk_revisions())

    assert len(heads) == 1, f"Expected single Alembic head, got {heads}"
    assert len(bases) == 1, f"Expected single Alembic base, got {bases}"
    non_linear = [
        (rev.revision, rev.down_revision)
        for rev in revisions
        if isinstance(rev.down_revision, (tuple, list))
    ]
    assert not non_linear, f"Expected strictly linear history, found merges: {non_linear}"
