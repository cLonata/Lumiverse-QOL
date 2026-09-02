# Project guidance

- Keep the extension frontend-only unless a feature requires backend capabilities.
- Add each feature as an independent module under `src/modules/`.
- A module must return a cleanup function from `setup` for every listener, UI
  registration, style, or DOM resource it creates.
- Register modules in `src/modules/index.ts`.
