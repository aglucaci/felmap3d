from pathlib import Path

from felmap3d.parse_fel import benjamini_hochberg, load_fel_sites


def test_parse_existing_fel_data():
    sites = load_fel_sites(Path("data/SARS_CoV_2_spike_fel.json"))

    assert len(sites) == 1284
    assert sites[0].fel_site == 1
    assert sites[4].alpha > 0
    assert sites[4].beta > 0
    assert sites[4].omega > 1
    assert sites[4].q_value is not None


def test_benjamini_hochberg_is_monotonic_by_rank():
    q_values = benjamini_hochberg([0.01, 0.04, 0.03, None])

    assert q_values[0] == 0.03
    assert q_values[1] == 0.04
    assert q_values[2] == 0.04
    assert q_values[3] is None
