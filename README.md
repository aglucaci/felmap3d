# felmap3d

Map HyPhy FEL sitewise dN/dS estimates onto protein structure in the browser.

`felmap3d` converts HyPhy FEL JSON output into residue-level annotations and
builds a static viewer that colors a PDB structure by dN/dS, log2 dN/dS,
p-value, q-value, or selection class. The GitHub Pages app is browser-only:
users can upload a FEL JSON file and PDB file directly in the page, and those
files stay on their computer.

## Quick start with the included SARS-CoV-2 spike data

```bash
python3 -m felmap3d build \
  --fel data/SARS_CoV_2_spike_fel.json \
  --structure data/pdb/NC_SC2_SPIKE_4294e.result.zip \
  --chain A \
  --out docs
```

Then open `docs/index.html` in a browser.

For local preview with browser file-fetch restrictions avoided:

```bash
python3 -m http.server 8000 --directory docs
```

Open `http://127.0.0.1:8000/`.

## CLI

```bash
felmap3d build \
  --fel results.fel.json \
  --structure protein.pdb \
  --chain A \
  --out docs
```

If FEL codon sites and structure residue numbers differ, provide either an
offset:

```bash
felmap3d build --fel results.fel.json --structure protein.pdb --chain A --offset 13 --out docs
```

or a mapping file:

```csv
fel_site,pdb_chain,pdb_residue
1,A,14
2,A,15
3,A,16
```

```bash
felmap3d build \
  --fel results.fel.json \
  --structure protein.pdb \
  --chain A \
  --mapping mapping.tsv \
  --out docs
```

The build writes:

- `index.html`, `app.js`, and `style.css`
- `data/example.fel.json`
- `data/scores.json`
- `data/scores.csv`
- `data/structure.pdb` or `data/structure.cif`
- `.nojekyll`

The generated `docs` site includes a demo dataset, but the page can also parse
user-provided FEL JSON and PDB files without a server.

## GitHub Pages

The simplest deployment uses GitHub Pages' `/docs` folder method. Build the
site into `docs`, commit it, and configure Pages to publish from the branch.
The published app will still let visitors upload their own local FEL JSON and
PDB files:

```bash
python3 -m felmap3d build \
  --fel data/SARS_CoV_2_spike_fel.json \
  --structure data/pdb/NC_SC2_SPIKE_4294e.result.zip \
  --chain A \
  --out docs

git add docs
git commit -m "Add FEL structure viewer GitHub Pages site"
git push origin main
```

Then set:

```text
Repo -> Settings -> Pages -> Build and deployment
Source: Deploy from a branch
Branch: main
Folder: /docs
```

The demo will be available at:

```text
https://YOUR_USERNAME.github.io/felmap3d/
```
