# Jordan Bunger Portfolio Site (jordanbunger.info) AGENTS.md

## Stack

- Vite + Three.js ES modules
- GSAP
- Web Audio API
- deployed to Firebase Hosting via GitHub Actions on push to main

## Architecture

- Decouple scene names from underlying tools (e.g., VisitorsScene.js, not KafkaScene.js)
- keep SceneManager.js as the single router and EffectComposer owner

## Safety

- Never commit:
    - .env
    - node_modules/
    - dist/
    - .venv/