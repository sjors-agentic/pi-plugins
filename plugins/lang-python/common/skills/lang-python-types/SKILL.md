---
name: lang-python-types
description: Use for Python typing (mypy or pyright strict, pydantic v2 boundary models, datamodel-codegen).
---

# Python Types

`NewType` IDs, `Annotated` validators and `RootModel` parsing are in the
`quality-code-design` skill's `python.md` reference. Run the checker as in
`lang-python-quality`.

## Strict checker config

```toml
[tool.mypy]
strict = true
plugins = ["pydantic.mypy"]           # when the project uses pydantic

[tool.pyright]
typeCheckingMode = "strict"
```

- Use the checker the project already runs; do not add the second one.
- Silence a line with the error code, never bare: `# type: ignore[arg-type]` (mypy) or
  `# pyright: ignore[reportArgumentType]`.
- Untyped third-party packages: install the `types-…` stub package or set
  `ignore_missing_imports` for that module only.
- `Any` turns checking off for everything it touches. At a boundary use `object` and
  narrow, or parse into a model.

## Boundary models with pydantic v2

```python
from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter
from pydantic.alias_generators import to_camel

class Wire(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,       # sku_code <-> "skuCode" on the wire
        validate_by_name=True,          # Python code may still pass sku_code=...
        serialize_by_alias=True,        # model_dump() emits camelCase
        extra="forbid",                 # unknown keys are an error
        frozen=True,
    )

class LineItem(Wire):
    sku_code: str
    quantity: Annotated[int, Field(gt=0)]

items = TypeAdapter(list[LineItem]).validate_json(body)
```

- One base model per wire convention sets the casing once; do not rename fields one by
  one (see `contracts.md` in `quality-code-design`).
- Parse with `model_validate_json` / `TypeAdapter.validate_json`, not `json.loads`
  then validate.
- Keep pydantic at the edges. Domain code takes the parsed model or plain dataclasses.

## Generating models from a schema

```sh
uv run datamodel-codegen --input openapi.yaml --input-file-type openapi \
  --output-model-type pydantic_v2.BaseModel --output src/shop/_api_models.py
```

Commit the output and regenerate in CI with a `git diff --exit-code` drift check. Never
hand-edit the generated file; subclass or wrap it.
