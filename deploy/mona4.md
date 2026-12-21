# Kaneo v2.50.0-mona4 overlay

The overlay replaces only the API and Web distributions. Keep the upstream image digest in `Dockerfile.overlay`, startup rendering, volume mounts and runtime environment intact. No schema migration or task data rewrite is required.

## Behavior

- The signed-in user's locale takes precedence over the browser locale. Only a default status slug with its original name is translated; renaming a column preserves that name. The column editor continues to edit the stored value.
- List view groups children under visible parents across status columns. A matching child without a matching parent can appear as a root. Planned and archived tasks cannot hide board rows. Expansion stays local to the browser and project. Disabling **Include subtasks** still allows expansion from a matching parent.
- **Move to project** in the card or row menu moves the parent and its same-project descendants in one transaction. The task move popover also opts in. Other API clients must explicitly set `includeSubtasks: true`; the existing single-task behavior remains the default. `movedSubtaskCount` excludes the parent. Each descendant keeps its status when a destination column matches, otherwise it uses the parent's resolved destination column. Planned and archived descendants keep their special status without a board column.
- **Archive all** starts at matching roots in the final column. An open ancestor protects its completed descendants, even when search hides the ancestor or a second parent is complete.

## Acceptance

Use Node 24.22.2 Alpine and pnpm 12.18.0 from the repository root:

```sh
pnpm exec vp check
pnpm run i18n:check
pnpm run openapi:check
pnpm --filter @kaneo/api run typecheck
pnpm --filter @kaneo/web run typecheck
pnpm --filter @kaneo/api run test:unit
pnpm --filter @kaneo/web exec vp test run --config vitest.config.ts subtask-tree list-view/ task-move-popover task-card-context-menu use-task-filters-with-labels-support project-toolbar project/toolbar/ /board.test.tsx src/components/home/ src/components/my-work/ create-task-modal personal-work-refresh src/lib/i18n/ public-project bulk-selection task-filters/ project/automations/ kanban-board/column/ use-move-task gantt task-status-popover
pnpm --filter @kaneo/api run build
pnpm --filter @kaneo/web run build
find apps/web/dist -type f -name '*.map' -delete
```

Stage `apps/api/dist` as `api-dist`, `apps/web/dist` as `web-dist`, and `deploy/Dockerfile.overlay` as `Dockerfile` in an empty build context. Build `kaneo-custom:v2.50.0-mona4`. Change only the Kaneo image in Compose. Recreate just that service and verify its health, `/api/health`, `/`, and hashed assets. Compare build files against `/usr/share/nginx/html` and served files against `/var/lib/kaneo/html` because startup substitutes environment values. To roll back after removing the previous overlay, rebuild its distributions from the previous release or restore the upstream Compose backup.
