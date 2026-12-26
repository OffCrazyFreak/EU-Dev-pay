# Updating the pay comparison

After editing country data or site assets, run `python3 -B build-data.py` from the repository root. Register each new data file in `GROSS_INCLUDES_BONUS` so the build knows whether annual pay already includes bonuses.

Check that `data.js` and `index.html` are nonempty. Review `git diff -- data.js index.html` for unexpected data or asset version changes. See [the data guide](README.md#data).
