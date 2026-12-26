# X-Guru Agent Skills (The 10 Robots)

This directory holds the shippable `SKILL.md` playbooks for X-Guru's 10 single-purpose agent robots (implemented in `ENG-14`):

- `xguru-life-interviewer`
- `xguru-hook-lab`
- `xguru-human-editor`
- `xguru-argument-angle`
- `xguru-v2-miner`
- `xguru-reply-radar`
- `xguru-chart-builder`
- `xguru-batch-coach`
- `xguru-stall-doctor`
- `xguru-stranger-auditor`

All skills operate strictly human-in-the-loop against the local SQLite WAL database (`~/.x-guru/xguru.db`) via `xguru` CLI and `xguru-mcp` — never auto-posting or auto-replying on the user's behalf.
