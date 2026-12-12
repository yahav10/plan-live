# plan-live project guidance

- Keep Markdown parsing and formatting in server/ and presentation in ui/. Preserve review state and document round trips across server and browser changes.
- Run `npm test` for unit coverage and `npm run test:e2e` for browser behavior. Use disposable plan files for edit and review scenarios.
