---
name: lang-python-persistence
description: Use for Python SQLAlchemy 2.x sessions and Alembic migrations (autogenerate review, single head, rowcount CAS, test DBs).
---

# Python Persistence (SQLAlchemy and Alembic)

The language-neutral rules (database is the record, compare-and-set transitions,
append-only migrations, real-database tests) are the `quality-code-design` skill's
`persistence.md` reference. This skill is how to do them in SQLAlchemy and Alembic.

- One session per request, job or command (`sessionmaker(engine, expire_on_commit=False)`,
  `with SessionLocal.begin() as session`). Never a module-global session, never shared
  across threads or tasks.

## State transitions: one conditional UPDATE, then `rowcount`

```python
result = session.execute(
    update(Job).where(Job.id == job_id, Job.state == "pending").values(state="running")
)
if result.rowcount == 0:
    state = session.scalar(select(Job.state).where(Job.id == job_id))
    raise NotFound(job_id) if state is None else Conflict(job_id, state)
```

`rowcount` is the number of rows the `WHERE` matched. It may be `-1` (unknown) with
`RETURNING` or `executemany` on some drivers; then use `.returning(Job.id)` and check
whether a row came back. For whole-object edits, a version column
(`__mapper_args__ = {"version_id_col": version}`) makes a concurrent flush raise
`StaleDataError`.

## Alembic autogenerate: review before commit

```sh
alembic revision --autogenerate -m "add invoice due date"
```

- A renamed table or column comes out as drop plus add, which deletes the data.
  Rewrite it as `op.rename_table` or `op.alter_column(..., new_column_name=...)`.
- Unnamed constraints cannot be compared or dropped reliably. Set
  `MetaData(naming_convention={...})` on the declarative base before the first migration.
- Server defaults are not compared unless `compare_server_default=True`; `Enum` value
  changes are not detected on most backends. Add those by hand.
- A new `NOT NULL` column on a populated table needs a `server_default` or three
  steps: add nullable, backfill, alter to `NOT NULL`.
- Data migrations use `op.execute` / `op.get_bind()` with SQL for the schema at that
  revision, never the current ORM models.
- SQLite cannot `ALTER` most things: set `render_as_batch=True` in `env.py`.
- Write a `downgrade()` that works, or one that raises with a reason; never a silent `pass`.
- Never edit a revision in `versions/` that has already shipped; add a new one.

## CI checks

```sh
test "$(alembic heads | wc -l)" -eq 1     # one head: parallel branches each added a revision
alembic upgrade head                      # on a fresh database
alembic check                             # fails when models changed without a migration
alembic upgrade head --sql > upgrade.sql  # offline SQL for review or a DBA hand-off
```

Two heads after a merge: `alembic merge heads -m "merge <a> and <b>"`. Do not rewrite
either branch's `down_revision`.

## Tests

Run the real migrations (`command.upgrade(cfg, "head")`, with the connection passed
through `cfg.attributes["connection"]` and read in `env.py`), not
`Base.metadata.create_all()`: that tests the schema you ship. For in-memory SQLite use
`poolclass=StaticPool` with `check_same_thread=False`, and run `PRAGMA foreign_keys=ON`
on every connection. When production is Postgres or MySQL, run persistence tests
against that engine in a container; SQLite differs in types, locking, `ON CONFLICT`
and JSON.
