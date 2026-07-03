from __future__ import annotations

import csv
from dataclasses import asdict, dataclass
from pathlib import Path

from .parse_fel import FelSite


@dataclass(frozen=True)
class ResidueScore:
    fel_site: int
    chain: str
    pdb_residue: str
    alpha: float
    beta: float
    omega: float
    p_value: float | None
    q_value: float | None
    selection_class: str

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


def map_sites(
    sites: list[FelSite],
    chain: str,
    mapping_path: str | Path | None = None,
    offset: int = 0,
) -> list[ResidueScore]:
    if mapping_path:
        mapping = read_mapping(mapping_path)
        return [_score(site, mapping[site.fel_site][0], mapping[site.fel_site][1]) for site in sites if site.fel_site in mapping]

    return [_score(site, chain, str(site.fel_site + offset)) for site in sites]


def read_mapping(path: str | Path) -> dict[int, tuple[str, str]]:
    with Path(path).open(newline="") as handle:
        sample = handle.read(2048)
        handle.seek(0)
        dialect = csv.Sniffer().sniff(sample, delimiters=",\t")
        reader = csv.DictReader(handle, dialect=dialect)
        required = {"fel_site", "pdb_chain", "pdb_residue"}
        missing = required.difference(reader.fieldnames or [])
        if missing:
            raise ValueError(f"Mapping file is missing required columns: {', '.join(sorted(missing))}")
        return {
            int(row["fel_site"]): (row["pdb_chain"], row["pdb_residue"])
            for row in reader
            if row.get("fel_site") and row.get("pdb_chain") and row.get("pdb_residue")
        }


def _score(site: FelSite, chain: str, residue: str) -> ResidueScore:
    return ResidueScore(
        fel_site=site.fel_site,
        chain=chain,
        pdb_residue=residue,
        alpha=site.alpha,
        beta=site.beta,
        omega=site.omega,
        p_value=site.p_value,
        q_value=site.q_value,
        selection_class=site.selection_class,
    )
