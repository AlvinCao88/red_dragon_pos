# Code Standards

These standards apply to the current Expo application and guide future backend work. They are intentionally lightweight while the project is small.

## General

- Prefer small, focused changes that preserve existing behavior.
- Keep UI, business rules, data access, and transport concerns separate as those layers are introduced.
- Use clear names that describe the domain; avoid unexplained abbreviations.
- Use lowercase, hyphenated names for directories and filenames unless the framework convention requires otherwise.

## TypeScript

- Keep TypeScript strict mode enabled.
- Type component props, public function inputs, and returned domain data; avoid `any`.
- Use `PascalCase` for components, types, and interfaces; use `camelCase` for variables, functions, and object properties.
- Prefer `type` or `interface` consistently within a feature; use the form that communicates the shape most clearly.

## React Native and Expo

- Keep Expo app configuration, assets, entry points, and source under `frontend/`.
- Use functional components and hooks.
- Name component files in `PascalCase` when a component is introduced.
- Keep reusable presentation components separate from screen-level orchestration when that distinction becomes useful; do not add empty folders in advance.
- Use `StyleSheet.create` for React Native styles unless a deliberate project-wide styling approach is adopted.

## Node.js and Express — future work

- Place future API code under `backend/` only when it is implemented.
- Define routes around resources and actions, use plural nouns where appropriate, and version public APIs when they become externally consumed.
- Keep route parsing, business rules, and persistence access in distinct modules as complexity warrants.
- Validate request input at the API boundary. Return consistent JSON errors without exposing internal details.
- Use explicit status codes and actionable error messages for expected client errors; log unexpected failures with enough context to diagnose them.

## Data and API design — future work

- Confirm database tables and relationships before writing code that depends on them.
- Do not expose database-specific details directly as an API contract without a deliberate decision.
- Treat order, payment, and authorization changes as stateful operations that need validation and auditability.

## Formatting, linting, and tests

- The current package provides no formatter, linter, or test script. Do not claim these checks ran unless they are added.
- Run `npx tsc --noEmit` from `frontend/` after TypeScript changes.
- Add focused tests alongside new behavior when a test setup is introduced; prioritize order rules, API validation, and price calculations.
- Keep dependencies minimal and use the Expo-compatible installation path for Expo modules.
