from __future__ import annotations

import csv
import json
import shutil
import zipfile
from importlib.resources import files
from pathlib import Path

from .map_sites import ResidueScore, map_sites
from .parse_fel import load_fel_sites


def build_site(
    fel_path: str | Path,
    structure_path: str | Path,
    out_dir: str | Path,
    chain: str,
    mapping_path: str | Path | None = None,
    offset: int = 0,
    partition: str = "0",
) -> dict[str, Path | int]:
    out = Path(out_dir)
    data_dir = out / "data"
    data_dir.mkdir(parents=True, exist_ok=True)

    sites = load_fel_sites(fel_path, partition=partition)
    scores = map_sites(sites, chain=chain, mapping_path=mapping_path, offset=offset)

    scores_json = data_dir / "scores.json"
    scores_csv = data_dir / "scores.csv"
    structure_out = _copy_structure(structure_path, data_dir)
    fel_out = data_dir / "example.fel.json"
    shutil.copyfile(fel_path, fel_out)
    _write_json(scores_json, scores)
    _write_csv(scores_csv, scores)
    _copy_web_assets(out, structure_out.name)
    (out / ".nojekyll").touch()

    return {
        "scores": len(scores),
        "scores_json": scores_json,
        "scores_csv": scores_csv,
        "structure": structure_out,
        "index": out / "index.html",
    }


def _write_json(path: Path, scores: list[ResidueScore]) -> None:
    with path.open("w") as handle:
        json.dump([score.to_dict() for score in scores], handle, indent=2)
        handle.write("\n")


def _write_csv(path: Path, scores: list[ResidueScore]) -> None:
    fields = ["fel_site", "chain", "pdb_residue", "alpha", "beta", "omega", "p_value", "q_value", "selection_class"]
    with path.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(score.to_dict() for score in scores)


def _copy_structure(path: str | Path, data_dir: Path) -> Path:
    source = Path(path)
    if source.suffix.lower() == ".zip":
        return _extract_first_structure(source, data_dir)

    suffix = source.suffix.lower()
    if suffix not in {".pdb", ".cif", ".mmcif"}:
        raise ValueError("Structure must be a .pdb, .cif, .mmcif, or .zip containing one")

    out = data_dir / f"structure{'.cif' if suffix in {'.cif', '.mmcif'} else '.pdb'}"
    shutil.copyfile(source, out)
    return out


def _extract_first_structure(source: Path, data_dir: Path) -> Path:
    with zipfile.ZipFile(source) as archive:
        candidates = [
            name
            for name in archive.namelist()
            if not name.endswith("/") and Path(name).suffix.lower() in {".pdb", ".cif", ".mmcif"}
        ]
        if not candidates:
            raise ValueError(f"No PDB or mmCIF file found in {source}")

        candidates.sort(key=_structure_priority)
        picked = candidates[0]
        suffix = Path(picked).suffix.lower()
        out = data_dir / f"structure{'.cif' if suffix in {'.cif', '.mmcif'} else '.pdb'}"
        with archive.open(picked) as src, out.open("wb") as dst:
            shutil.copyfileobj(src, dst)
        return out


def _structure_priority(name: str) -> tuple[int, int, str]:
    lowered = name.lower()
    is_pdb = Path(name).suffix.lower() == ".pdb"
    is_rank_001 = "rank_001" in lowered
    return (0 if is_pdb else 1, 0 if is_rank_001 else 1, name)


def _copy_web_assets(out: Path, structure_name: str) -> None:
    web_root = files("felmap3d.web")
    for name in ["index.html", "app.js", "style.css"]:
        text = (web_root / name).read_text()
        text = text.replace("__STRUCTURE_FILE__", structure_name)
        (out / name).write_text(text)
