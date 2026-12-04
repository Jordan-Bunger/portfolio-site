# Jordan Bunger Portfolio Site (jordanbunger.info) AGENTS.md

## Stack

- Vite + Three.js ES modules
- GSAP
- Web Audio API
- deployed to Firebase Hosting via GitHub Actions on push to main

## Architecture

- Decouple scene names from underlying tools (e.g., VisitorsScene.js, not KafkaScene.js)
- keep SceneManager.js as the single router and EffectComposer owner

## Living Roadmap & Docs

- Check `ROADMAP.md` before planning or shipping features to align with active priorities and cadence.
- Update `ROADMAP.md` checkboxes and mirror status changes in `public/docs/index.html` (until P2 unifies them) whenever deliverables ship.
- Keep all tracked docs strictly public-facing; never commit personal notes into tracked files.

## Safety

- Never commit:
    - .env
    - node_modules/
    - dist/
    - .venv/