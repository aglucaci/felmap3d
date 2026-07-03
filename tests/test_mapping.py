from pathlib import Path

from felmap3d.map_sites import map_sites
from felmap3d.parse_fel import FelSite


def site(n):
    return FelSite(n, alpha=1.0, beta=2.0, omega=2.0, p_value=0.02, q_value=0.04, selection_class="diversifying")


def test_direct_mapping_with_offset():
    scores = map_sites([site(1), site(2)], chain="A", offset=13)

    assert [(score.chain, score.pdb_residue) for score in scores] == [("A", "14"), ("A", "15")]


def test_mapping_file(tmp_path):
    mapping = tmp_path / "mapping.tsv"
    mapping.write_text("fel_site\tpdb_chain\tpdb_residue\n1\tB\t42A\n")

    scores = map_sites([site(1), site(2)], chain="A", mapping_path=mapping)

    assert len(scores) == 1
    assert scores[0].chain == "B"
    assert scores[0].pdb_residue == "42A"
