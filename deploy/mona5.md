# Kaneo v2.50.0-mona5 overlay

This Web release keeps the [mona4](mona4.md) API, schema, image base and runtime configuration. The sidebar and telemetry release use `KANEO_APP_VERSION` at build time, defaulting to the repository version with `-mona5` appended.

Board and List share `useProjectSubtasks`: relation edges, cycle-safe roots, the filtered lookup including children, and the archive guard. Only visible roots participate in board sorting, selection and keyboard navigation. Reorders commit against all cached tasks. Archive all operates on matching final-column roots and their matching same-column descendants; an active ancestor protects shared children. Failed or unavailable relation data disables batch archival.

Click the progress chip to expand or collapse a card. Nested rows follow the list view's path and row limits; clicking one opens its task sheet. Each browser stores expanded IDs under `kaneo:board-view:expanded-subtasks:${projectId}` independently of List. Virtual rows use TanStack's `measureElement` and ResizeObserver.

## Acceptance and deployment

Run from the repository root in `node:24.22.2-alpine` with pnpm 12.18.0:

```sh
pnpm exec vp check
pnpm run i18n:check
pnpm run openapi:check
pnpm --filter @kaneo/web run typecheck
pnpm --filter @kaneo/web exec vp test run --config vitest.config.ts kanban-board/ list-view/ subtask-tree /board.test.tsx src/components/home/ expanded-rows-storage
pnpm --filter @kaneo/api run build
pnpm --filter @kaneo/web run build
find apps/web/dist -type f -name '*.map' -delete
test -s apps/api/dist/index.js
```

Stage both distributions as in mona4. Build `kaneo-custom:v2.50.0-mona5`, save the existing Compose file, replace only the Kaneo image and run `docker compose up -d kaneo`. Verify Docker health, local and HTTPS `/api/health`, HTTPS `/`, and the served version and board chunks before retiring mona4. To roll back after cleanup, rebuild mona4 from `3377529` and restore `docker-compose.yml.bak-mona4`, or use the upstream Compose backup.
