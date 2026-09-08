# Documentation — maintainer notes

Portfolio docs pipeline for **Trends WD Size Chart System**:

1. **Demo Mode** → `demo-mode/`
2. **Screenshots** → Playwright → `Documentation/images/`
3. **Guides** → numbered markdown under `Documentation/`
4. **Rules** → `.cursor/rules/` (CHANGELOG + version discipline)

Client-facing guides use professional English and link screenshots only as `./images/...`.

Do not put passwords in `demo-mode/demo.json`. After deploy, set `live_demo_url` there and mirror it on `index.md`.
