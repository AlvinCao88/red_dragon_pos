> **Not used by the app.** Orders and the menu now live in a local SQLite database; see [architecture](../docs/architecture.md). Kept for reference.

# Supabase database

The schema is managed through Supabase CLI migrations. Create a new migration for every schema change; never modify an already-applied migration or edit the hosted database directly.

## When the Supabase project is ready

From the repository root:

```bash
npx supabase login
npx supabase link
npx supabase db push
```

The prompt from `supabase link` selects the hosted project and stores only local link metadata in the ignored `.supabase/` directory.

## Schema and seed data

- `migrations/` contains production schema history and is deployed by `supabase db push`.
- `seed.sql` contains the starter menu. It is intentionally opt-in: use `npx supabase db reset` for local development, or `npx supabase db push --include-seed` only when a remote environment should receive this initial catalog.

For future changes, run `npx supabase migration new describe_change`, edit the generated file, then test it with `npx supabase db reset` before committing it.
