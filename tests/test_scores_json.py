import json
from pathlib import Path

from felmap3d.build_site import build_site


def test_build_site_with_existing_zip(tmp_path):
    result = build_site(
        fel_path=Path("data/SARS_CoV_2_spike_fel.json"),
        structure_path=Path("data/pdb/NC_SC2_SPIKE_4294e.result.zip"),
        out_dir=tmp_path,
        chain="A",
    )

    scores = json.loads((tmp_path / "data" / "scores.json").read_text())
    assert result["scores"] == 1284
    assert scores[0]["chain"] == "A"
    assert scores[0]["pdb_residue"] == "1"
    assert (tmp_path / "data" / "scores.csv").exists()
    assert (tmp_path / "data" / "structure.pdb").exists()
    assert (tmp_path / "index.html").exists()
