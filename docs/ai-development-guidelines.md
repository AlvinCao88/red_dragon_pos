# AI Development Guidelines

AI coding assistants working in this repository must:

1. Inspect the existing code and configuration before making changes.
2. Avoid rewriting files that do not need to change.
3. Follow the architecture in [architecture.md](architecture.md).
4. Follow the conventions in [code-standards.md](code-standards.md).
5. Verify existing project evidence before proposing database tables, API endpoints, or business logic.
6. Prefer small, focused changes over broad refactors.
7. Explain important architectural decisions and clearly label assumptions.
8. Avoid dependencies unless they are necessary and compatible with the existing Expo SDK and project.
9. Preserve existing functionality, configuration, and user changes.
10. Update documentation when an architectural decision or major project structure changes.
11. Run relevant type checks, tests, linting, formatting, or build checks when the project provides them, and report what was run.
12. Do not mark planned work as implemented.

Before adding a backend or database component, confirm that its responsibility, location, configuration, and integration contract are understood. Keep generated secrets and local environment values out of version control.
