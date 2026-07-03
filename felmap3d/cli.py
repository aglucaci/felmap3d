from __future__ import annotations

import argparse
from pathlib import Path

from .build_site import build_site


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="felmap3d")
    subparsers = parser.add_subparsers(dest="command", required=True)

    build = subparsers.add_parser("build", help="Build a static FEL structure viewer")
    build.add_argument("--fel", required=True, type=Path, help="HyPhy FEL JSON output")
    build.add_argument("--structure", required=True, type=Path, help="PDB/mmCIF file, or a zip containing one")
    build.add_argument("--chain", required=True, help="Structure chain to map direct/offset sites onto")
    build.add_argument("--out", required=True, type=Path, help="Output directory")
    build.add_argument("--mapping", type=Path, help="CSV/TSV with fel_site,pdb_chain,pdb_residue columns")
    build.add_argument("--offset", type=int, default=0, help="Residue offset for direct FEL site to PDB residue mapping")
    build.add_argument("--partition", default="0", help="FEL MLE.content partition key")

    args = parser.parse_args(argv)
    if args.command == "build":
        result = build_site(
            fel_path=args.fel,
            structure_path=args.structure,
            out_dir=args.out,
            chain=args.chain,
            mapping_path=args.mapping,
            offset=args.offset,
            partition=args.partition,
        )
        print(f"Wrote {result['scores']} residue scores")
        print(f"Viewer: {result['index']}")
        print(f"Scores: {result['scores_json']}")
        print(f"Structure: {result['structure']}")
        return 0

    return 2


if __name__ == "__main__":
    raise SystemExit(main())
