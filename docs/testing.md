# SignAI Testing & Verification Guide

## Phase 1 & 2 Verification Checklist (Current)

- [ ] Frontend type-checks and builds cleanly (`npm.cmd run build`).
- [ ] Home, Chat, and Settings pages render cleanly on desktop and mobile widths.
- [ ] Keyboard navigation reaches all controls (camera start/stop, mode selector, draft editor, chat composer, output mode, avatar controls).
- [ ] Camera permission granted: live mirrored video renders and **Camera Active** indicator is visible.
- [ ] Camera stop: media tracks stop cleanly (`track.stop()`) and browser camera light turns off.
- [ ] Camera permission denied / missing device: clear non-blocking recovery message is displayed while text chat remains usable.
- [ ] Backend health check (`GET /api/health`) and chat stub (`POST /api/chat`) return valid JSON with CORS enabled for `http://localhost:5173`.

## Future Phase Testing (Phases 3–9)

- **Hand tracking:** Verify detection across varying skin tones, lighting, backgrounds, and 1-hand vs. 2-hand signing.
- **ML evaluation:** Evaluate Letter Mode and Word Mode exclusively on held-out signers not present in training splits.
- **ASL review:** Have qualified ASL signers/interpreters review gloss output, facial markers, and avatar animations before marking signs validated.
