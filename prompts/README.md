# AI Conversation History (`prompts/`)

This directory stores preserved AI conversation exports for the Event Ticket Booking System assessment in their original export format, with sensitive credentials redacted prior to submission.

> [!NOTE]
> This inventory covers **verified local Antigravity sessions only** (`C:\Users\shiva\.gemini\antigravity\brain`). It does **not** claim to contain every AI session across external web tools (such as ChatGPT) or other machines.

---

## Session Inventory

| Session / Tool | File in `prompts/` | Status | Format & Redactions Applied |
| :--- | :--- | :--- | :--- |
| **Antigravity (`613762a9-3f91-449d-a91e-bf3b88b2826e`)** | [antigravity-session-613762a9-3f91-449d-a91e-bf3b88b2826e.jsonl](./antigravity-session-613762a9-3f91-449d-a91e-bf3b88b2826e.jsonl) | **Included** | Original JSONL (`682` lines, unmodified structure). Redacted Neon PostgreSQL password (`<REDACTED_NEON_PASSWORD>`), DB user (`<REDACTED_DB_USER>`), Neon host (`<REDACTED_NEON_HOST>`), and dev `.env` JWT secret (`<REDACTED_DEV_JWT_SECRET>`). |
| **Other Local Antigravity Sessions (`403be36a...`, `4a331aed...`, `78e87e45...`, `7a4e3d8b...`)** | — | **Excluded (Unrelated)** | Verified on disk not to reference `Event Ticket Booking` or `TDD-Event-Booking`. |
| **ChatGPT Sessions** | — | **Manual Export Needed** | Stored in your ChatGPT account (not present on local disk). Export manually as Markdown or JSON and place here before final submission. |
