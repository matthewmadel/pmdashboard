# standalone/ (preview mirror, generated; do not edit)

These folders are copies of the four tool repos in `../../pm-tools/`, made by
`pm-tools/sync_to_dashboard.py` so the tools can be previewed on the dashboard site
through `tools-lab.html` (the TOOLS LAB header button).

- **Edit the tools in `pm-tools/<tool>/`**, then run `python sync_to_dashboard.py` there.
- Each mirror's `config.js` points at this repo's own data files (`../../economic_data.json`,
  `../../returns_data.json`) instead of the repo's `data/` folder.
- The dashboard's built-in versions of these tools (in `index.html`) are separate and unaffected.
