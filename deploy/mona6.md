# Kaneo v2.50.0-mona6 overlay

This Web release keeps the [mona5](mona5.md) hierarchy, virtual measurement, API, database and container configuration. A right-aligned progress button expands each checklist. Titles open the sheet. Checkboxes use the existing task status mutation; they choose the first final column, then restore the previous open column during the board session or use the first available open column. Missing destinations disable the control. Pending status is shared across visible parents and cleared after refresh or error. Home and Board share synthesized audio and a reduced-motion-aware checkbox. No new network assets or persistent settings.

## Acceptance

Run in `node:24.22.2-alpine`, pnpm 12.18.0:

```sh
pnpm exec vp check
pnpm run i18n:check
pnpm run openapi:check
pnpm --filter @kaneo/web run typecheck
pnpm --filter @kaneo/web exec vp test run --config vitest.config.ts kanban-board/ task-chips/ completion-sound list-view/ subtask-tree /board.test.tsx src/components/home/ src/components/my-work/ expanded-rows-storage use-update-task-status
pnpm --filter @kaneo/api run build
pnpm --filter @kaneo/web run build
find apps/web/dist -type f -name '*.map' -delete
test -s apps/api/dist/index.js
```

Stage the [mona4 overlay](mona4.md) with both distributions. Build `kaneo-custom:v2.50.0-mona6`, save `docker-compose.yml.bak-mona5`, change only the application image and run `docker compose up -d kaneo`. Confirm Docker health, local and public `/api/health`, public `/`, version, board controls, audio and burst assets before removing mona5. For rollback rebuild mona5 from `c767b47` if needed, restore its Compose backup and recreate `kaneo`.
