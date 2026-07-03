from __future__ import annotations

import json
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Any

from .color_scale import finite_omega, selection_class


@dataclass(frozen=True)
class FelSite:
    fel_site: int
    alpha: float
    beta: float
    omega: float
    p_value: float | None
    q_value: float | None
    selection_class: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def load_fel_sites(path: str | Path, partition: str = "0", significance: float = 0.1) -> list[FelSite]:
    with Path(path).open() as handle:
        payload = json.load(handle)

    mle = payload.get("MLE")
    if not isinstance(mle, dict):
        raise ValueError("FEL JSON is missing an MLE block")

    headers = mle.get("headers")
    content = mle.get("content", {}).get(partition)
    if not isinstance(headers, list) or not isinstance(content, list):
        raise ValueError(f"FEL JSON is missing MLE headers or content for partition {partition!r}")

    columns = _column_lookup(headers)
    alpha_idx = _required_column(columns, "alpha")
    beta_idx = _required_column(columns, "beta")
    p_idx = columns.get("p-value")
    q_idx = columns.get("q-value")

    p_values = [_number(row[p_idx]) if p_idx is not None and p_idx < len(row) else None for row in content]
    q_values = (
        [_number(row[q_idx]) if q_idx is not None and q_idx < len(row) else None for row in content]
        if q_idx is not None
        else benjamini_hochberg(p_values)
    )

    sites: list[FelSite] = []
    for index, row in enumerate(content, start=1):
        alpha = _number(row[alpha_idx])
        beta = _number(row[beta_idx])
        p_value = p_values[index - 1]
        sites.append(
            FelSite(
                fel_site=index,
                alpha=alpha,
                beta=beta,
                omega=finite_omega(alpha, beta),
                p_value=p_value,
                q_value=q_values[index - 1],
                selection_class=selection_class(alpha, beta, p_value, significance),
            )
        )
    return sites


def benjamini_hochberg(p_values: list[float | None]) -> list[float | None]:
    indexed = [(i, p) for i, p in enumerate(p_values) if p is not None]
    if not indexed:
        return [None for _ in p_values]

    m = len(indexed)
    ranked = sorted(indexed, key=lambda item: item[1])
    adjusted: list[tuple[int, float]] = []
    running = 1.0
    for rank, (index, p_value) in reversed(list(enumerate(ranked, start=1))):
        running = min(running, p_value * m / rank)
        adjusted.append((index, min(running, 1.0)))

    out: list[float | None] = [None for _ in p_values]
    for index, q_value in adjusted:
        out[index] = q_value
    return out


def _column_lookup(headers: list[Any]) -> dict[str, int]:
    lookup: dict[str, int] = {}
    for index, header in enumerate(headers):
        if isinstance(header, list) and header:
            lookup[str(header[0]).strip().lower()] = index
        else:
            lookup[str(header).strip().lower()] = index
    return lookup


def _required_column(columns: dict[str, int], name: str) -> int:
    key = name.lower()
    if key not in columns:
        raise ValueError(f"FEL JSON is missing required column {name!r}")
    return columns[key]


def _number(value: Any) -> float:
    if value is None:
        return 0.0
    return float(value)
