# AGENTS Guide

This repository bundles minimal history-oriented plugins for Operaton and Camunda 7 Cockpit/Tasklist. TypeScript + React sources in `src/` are bundled with Rollup into top-level `*.js` files that Cockpit loads via `config.js`.

**Note:** Built JavaScript modules are committed to the repository for convenience. Users can deploy the plugins directly without running the build process.

**Plugin status legend** used throughout this document:

| Status | Meaning |
|--------|---------|
| **shipped** | Referenced from a `*config.js` and/or bundled by the [Dockerfile](Dockerfile). This is what users actually run. |
| **optional** | Built and committed, but not referenced by the default configs. Users opt in by adding it to their own `config.js`. |
| **abandoned** | Sources and bundle are kept for reference only. Not referenced by any config, not bundled by the Dockerfile, and not maintained. Do not invest in it. |

A source file existing under `src/` does **not** mean the plugin is shipped — always cross-check
[config.js](config.js), the other `*config.js` files, and the [Dockerfile](Dockerfile).

## Project map

### Configuration and deployment
- [README.md](README.md): Usage and deployment instructions
- [config.js](config.js): Cockpit plugin configuration (defines `customScripts` and `bpmnJs.additionalModules`)
- [cockpit-nologin-config.js](cockpit-nologin-config.js): Alternative Cockpit configuration that only loads `cockpit-nologin.js`
- [tasklist-config.js](tasklist-config.js): Tasklist configuration (`tasklist-audit-log.js`, `tasklist-custom-styles.js`)
- [admin-config.js](admin-config.js): Admin configuration (`admin-route-authorization.js`, `admin-custom-styles.js`)
- [welcome-config.js](welcome-config.js): Welcome configuration (`welcome-custom-styles.js`)
- [Dockerfile](Dockerfile): Standalone Operaton Docker image build (context-free); its `cp` list is the
  authoritative statement of which bundles ship

### Build pipeline
- [rollup.config.mjs](rollup.config.mjs): Compiles each plugin entrypoint in `src/` to a top-level `*.js` bundle
- [package.json](package.json): Dependencies and npm scripts
- [tsconfig.json](tsconfig.json): TypeScript configuration
- [Makefile](Makefile): Development shortcuts (formatting, etc.)

### Built outputs (committed for convenience)
- `admin-custom-styles.js` – Custom stylesheet plugin for Admin UI
- `admin-nologin.js` – Admin no-login plugin (hides signin form via CSS)
- `admin-route-authorization.js` – Admin authorization management route
- `cockpit-custom-styles.js` – Custom stylesheet plugin for UI customization
- `cockpit-nologin.js` – Cockpit no-login plugin (hides signin form via CSS)
- `dashboard-favourites.js` – Process definition favorites star button and dashboard table
- `dashboard-integrations.js` – External task ("integrations") dashboard with retry/unlock actions
- `decisions-dashboard.js` – **abandoned** DMN decision simulator (see [Abandoned plugins](#abandoned-plugins))
- `definition-historic-activities.js` – Process definition statistics overlay
- `definition-tab-modify.js` – Process definition modification template builder
- `element-template-icon-renderer.js` – BPMN module that renders element-template icons from `camunda:modelerTemplateIcon` or `operaton:modelerTemplateIcon`
- `instance-action-unlock.js` – External task unlock action
- `instance-auto-refresh.js` – Auto-refresh toggle for instance views
- `instance-historic-activities.js` – Process instance audit log and overlays
- `instance-route-history.js` – Full history route view
- `instance-tab-modify.js` – Process modification and message correlation
- `robot-module.js` – BPMN module utilities for diagram rendering
- `tasklist-audit-log.js` – Tasklist audit log tab
- `tasklist-custom-styles.js` – Custom stylesheet plugin for Tasklist UI
- `tasklist-nologin.js` – Tasklist no-login plugin (hides signin form via CSS)
- `welcome-custom-styles.js` – Custom stylesheet plugin for Welcome UI
- `welcome-nologin.js` – Welcome no-login plugin (hides signin form via CSS)
- `*.js.map` – Source maps (development builds only)

### Plugin entrypoints (`src/`)
- [src/admin-custom-styles.tsx](src/admin-custom-styles.tsx): Minimal plugin that applies custom stylesheets (SCSS) for Admin UI customization.
- [src/admin-nologin.tsx](src/admin-nologin.tsx): Admin no-login plugin that hides the signin form with CSS. For environments with external authentication (SSO, reverse proxy).
- [src/admin-route-authorization.tsx](src/admin-route-authorization.tsx): Admin authorization management route. Two-panel layout with resource type list and authorization CRUD operations.
- [src/cockpit-custom-styles.tsx](src/cockpit-custom-styles.tsx): Minimal plugin that only applies custom stylesheets (SCSS) for UI customization without any JavaScript functionality.
- [src/cockpit-nologin.tsx](src/cockpit-nologin.tsx): Cockpit no-login plugin that hides the signin form with CSS. For environments with external authentication (SSO, reverse proxy).
- [src/dashboard-favourites.tsx](src/dashboard-favourites.tsx): Process definition favorites plugin. Adds a star button on process definition runtime views to favorite/unfavorite definitions, and provides a dashboard table showing favorited process definitions with version info and direct links.
- [src/dashboard-integrations.tsx](src/dashboard-integrations.tsx): Cockpit dashboard section listing external tasks that carry an incident or are held by a worker (process, task, topic, worker, lock time, retries), with retry and unlock actions for individual tasks and batches. Loads in three bounded requests — the favourites filter goes into the external task query, definitions come back in one `processDefinitionIdIn` lookup and incidents in one `processDefinitionKeyIn` lookup. Reuses the favourites stored by `dashboard-favourites` (`minimal-history-plugin-favourites`) to offer a favourites-only filter, on by default.
- [src/decisions-dashboard.tsx](src/decisions-dashboard.tsx): **Abandoned.** DMN "Decision Simulator" dashboard (`cockpit.decisions.dashboard`). See [Abandoned plugins](#abandoned-plugins) before touching it.
- [src/definition-historic-activities.tsx](src/definition-historic-activities.tsx): Adds a runtime tab and diagram overlay for historic activity statistics with a filter UI and badge overlays. One `finished` predicate feeds the table, the badges and the heat, so they cannot report different numbers for the same element; the fetch over-fetches by one to detect the result cap (`capToLimit`), is cancelled on teardown so a slow response for an old filter cannot overwrite a newer one, and reports failures instead of rejecting into the void. Three plugin points, one component: the diagram and tab points only stash their handles in a module-level `hooks` object, and the component mounting at `runtime.action` adopts the tab node (`statistics.appendChild(root)`) and portals into it. That is why one fetch feeds the filter box, the table, the badges and the heatmap alike — editing the filter moves all of them.
- [src/definition-tab-modify.tsx](src/definition-tab-modify.tsx): Process definition "Modify" tab hosting three batch operations against a definition: `BatchModifyForm` (Batch Modify), `BatchMessageForm` (Message) and `BatchSignalForm` (Signal). All three target instances through the shared helpers in
[src/utils/batchOperations.ts](src/utils/batchOperations.ts) and preview the request they would send — see
[Dangerous operations and dry runs](#dangerous-operations-and-dry-runs).
- [src/ElementTemplateIconRenderer/index.ts](src/ElementTemplateIconRenderer/index.ts): bpmn-js module entrypoint, bundled as `element-template-icon-renderer.js`. [ElementTemplateIconRenderer.ts](src/ElementTemplateIconRenderer/ElementTemplateIconRenderer.ts) is a renderer vendored from (and no longer depending on) the `@bpmn-io/element-template-icon-renderer` npm package, because that package only ever reads one configurable attribute, defaulting to `zeebe:modelerTemplateIcon`. The vendored version instead checks `camunda:modelerTemplateIcon` then `operaton:modelerTemplateIcon`, first match wins; `zeebe:modelerTemplateIcon` (Camunda 8) is deliberately not checked.
- [src/instance-action-unlock.tsx](src/instance-action-unlock.tsx): Process instance action button that provides a dialog for unlocking external tasks that are locked by workers, with batch selection and individual retry capabilities.
- [src/instance-auto-refresh.tsx](src/instance-auto-refresh.tsx): Diagram plugin exposing a toggle for auto-refresh on an instance view.
- [src/instance-historic-activities.tsx](src/instance-historic-activities.tsx): Adds audit-log tab and diagram overlays for a process instance, including sequence-flow highlighting.
- [src/instance-route-history.tsx](src/instance-route-history.tsx): Full history route (`#/history/process-instance/:id`) with breadcrumbs, BPMN viewer, audit log, variables, pagination, and filter box.
- [src/instance-tab-modify.tsx](src/instance-tab-modify.tsx): Process instance modification tab with sub-tabs for modifying process flow (start/cancel activities) and correlating messages. Includes a visual form builder for variables with type-specific inputs and comprehensive validation.
- [src/nologin.scss](src/nologin.scss): Shared stylesheet for all no-login plugins. Hides `form[name="signinForm"]` across all Operaton/Camunda webapps.
- [src/RobotModule/index.ts](src/RobotModule/index.ts): Additional BPMN module utilities for diagram rendering.
- [src/tasklist-audit-log.tsx](src/tasklist-audit-log.tsx): Tasklist detail tab that loads the instance audit log.
- [src/tasklist-custom-styles.tsx](src/tasklist-custom-styles.tsx): Minimal plugin that applies custom stylesheets (SCSS) for Tasklist UI customization.
- [src/tasklist-nologin.tsx](src/tasklist-nologin.tsx): Tasklist no-login plugin that hides the signin form with CSS. For environments with external authentication (SSO, reverse proxy).
- [src/welcome-custom-styles.tsx](src/welcome-custom-styles.tsx): Minimal plugin that applies custom stylesheets (SCSS) for Welcome UI customization.
- [src/welcome-nologin.tsx](src/welcome-nologin.tsx): Welcome no-login plugin that hides the signin form with CSS. For environments with external authentication (SSO, reverse proxy).

### Services (`src/services/`)
- [AuthorizationService.ts](src/services/AuthorizationService.ts): Authorization CRUD API abstraction used by the admin authorization route
- [ExternalTaskService.ts](src/services/ExternalTaskService.ts): External task API abstraction (query, retries, unlock) used by the integrations dashboard and unlock action
- [HistoryService.ts](src/services/HistoryService.ts): History API abstraction for testability with typed interfaces for historic activities and variables
- [ProcessInstanceService.ts](src/services/ProcessInstanceService.ts): Process instance API abstraction (query, modification, message/signal delivery)
- [ViewerService.ts](src/services/ViewerService.ts): BPMN viewer abstraction with interfaces for overlays, element registry, and canvas operations

### Shared utilities (`src/utils/`)
- [api.ts](src/utils/api.ts): API helpers and CSRF-aware fetch wrappers. `getActivityHistoryPage()` bounds the activity history the diagram is drawn from, asking for one record more than it keeps so it can report `truncated` without a second count request, and sorting oldest-first so a bounded response is a chronological prefix rather than an arbitrary subset. Everything that talks to the engine goes through these — they carry the CSRF header, normalise `api.engine`, raise `ApiError`, and route through the injectable fetch the tests replace. `get` also takes an abort signal, for callers that supersede their own requests
- [angular.ts](src/utils/angular.ts): Angular service abstraction for testability (route reloading)
- [authorization.ts](src/utils/authorization.ts): Authorization types, constants (AUTH_TYPES, RESOURCE_TYPES, PERMISSIONS_BY_RESOURCE), and helper functions for admin authorization management
- [bpmn.ts](src/utils/bpmn.ts): Re-exports from `bpmn/` submodule for backwards compatibility
- [bpmnParsing.ts](src/utils/bpmnParsing.ts): BPMN XML parsing for extracting activities, sequence flows, and message definitions
- [batchOperations.ts](src/utils/batchOperations.ts): Instance targeting helpers and the request builders behind the definition-level batch operations. Every dry run and every submit goes through these, so the previewed request is the sent request
- [instanceOperations.ts](src/utils/instanceOperations.ts): The same, for the operations on one instance — modification, message correlation and restart
- [instanceLookup.ts](src/utils/instanceLookup.ts): Dry run lookup of the instances a batch selection targets; reports entered ids that are not running instances of the definition
- [submitGuard.ts](src/utils/submitGuard.ts): Pure rules of the guarded submit — whether a preview still matches the request the form would send (`isPreviewCurrent`), and each request's risk and acknowledgement (`describeRisk`), including the refusal of cancel-only batches
- [constants.ts](src/utils/constants.ts): Centralized UI, timing, pagination, retry, and validation constants
- [datePickerWidget.tsx](src/utils/datePickerWidget.tsx) / [datePickerWidget.scss](src/utils/datePickerWidget.scss): Date picker widget used inside FilterBox tokens
- [filterExpressionParsers.ts](src/utils/filterExpressionParsers.ts): Pure functions for parsing FilterBox expressions to API query parameters. Provides `parseActivityInstanceExpressions()`, `parseProcessInstanceExpressions()`, `parseAuthorizationExpressions()` with typed interfaces for each query type.
- [filterSchema.ts](src/utils/filterSchema.ts): Schema-based filter configuration using react-select-filter-box. Provides `createDefinitionFilterSchema()`, `createInstanceQuerySchema()`, `createAuthorizationFilterSchema()`, and legacy expression converters for backward compatibility.
- [formatting.ts](src/utils/formatting.ts): Date formatting (`formatDateTime`, `formatDateForApi`) and URL building (`buildCockpitUrl`, `buildHistoryUrl`) utilities
- [misc.ts](src/utils/misc.ts): Local storage and querystring settings utilities
- [resizable-layout.scss](src/utils/resizable-layout.scss): Shared SCSS styles for Allotment-based resizable layouts (Resizer, Pane borders)
- [storage.ts](src/utils/storage.ts): Injectable storage abstraction with `MemoryStorage` for testing
- [variables.ts](src/utils/variables.ts): Variable transformation utilities (`transformVariables`, `transformVariableValue`) for API requests

### BPMN utilities (`src/utils/bpmn/`)
- [index.ts](src/utils/bpmn/index.ts): Module exports for BPMN utilities
- [connections.ts](src/utils/bpmn/connections.ts): Resolves which sequence flows an instance took, and how often. The engine never reports taken flows, so `getExecutedConnections()` infers them from activity timestamps: each candidate flow is scored once by pairing the source's completed executions with later target executions (`countTraversals()`), exclusive gateways are narrowed to the branch taken, and canceled activities are excluded on both ends. Also builds the dotted stubs that bridge the path through a node
- [overlays.ts](src/utils/bpmn/overlays.ts): Overlay rendering (activity count badges)
- [heatmap.ts](src/utils/bpmn/heatmap.ts): Time heatmap, shared by all three diagrams — the definition tab (cumulative across the filtered instances), a running instance, and an instance's history. `elapsedOf()` is the distinction that matters: `durationOf()` answers "how long did this take" and is 0 until an activity ends, which left the map blank for anything still running, so the heatmap measures an unfinished activity against the clock instead. The definition tab therefore also omits a `finished before` default filter — the engine reads that as "must have a finish time" and drops every running activity from the query
- [svg.ts](src/utils/bpmn/svg.ts): Draws the resolved path onto the diagram's `processInstance` layer as `svg-curves` curves, weighted by traversal count via `getStrokeWidth()` (logarithmic, capped by `EXECUTED_PATH_STROKE_WIDTH_MAX`) with the exact count in an SVG `<title>`. Each render gets its own arrow marker id, so two viewers on one page do not share one

### Custom hooks (`src/hooks/`)
- [useData.ts](src/hooks/useData.ts): Data fetching hooks (`useActivities`, `useVariables`, `useBpmnElements`, `useSettings`)
- [useFilterState.ts](src/hooks/useFilterState.ts): FilterBox expression state, query-parameter building, and URL/localStorage persistence
- [usePagination.ts](src/hooks/usePagination.ts): Page navigation state and `firstResult` calculation
- [useGuardedSubmit.ts](src/hooks/useGuardedSubmit.ts): Guarded submit shared by every state-changing form — see [Dangerous operations and dry runs](#dangerous-operations-and-dry-runs)

### Reusable UI components (`src/Components/`)

**Layout and structure:**
- [APIContext.ts](src/Components/APIContext.ts): React context for API configuration
- [Container.tsx](src/Components/Container.tsx): Fixed view container wrapper
- [Page.tsx](src/Components/Page.tsx): Page wrapper with API context provider
- [Portal.tsx](src/Components/Portal.tsx): React portal for rendering into Cockpit DOM nodes
- [Tabs.tsx](src/Components/Tabs.tsx): Tab navigation component with active state management
- [DashboardSection.tsx](src/Components/DashboardSection.tsx): Collapsible dashboard section with title, loading/empty states, refresh button, and header actions
- [ErrorBoundary.tsx](src/Components/ErrorBoundary.tsx): React error boundary with fallback UI, keeping a crashing plugin from taking down the surrounding Cockpit view
- [HistoryViewLayout.tsx](src/Components/HistoryViewLayout.tsx): Resizable pane layout with BPMN viewer, info panel, and tabs (uses Allotment)
- [ProcessInfoPanel.tsx](src/Components/ProcessInfoPanel.tsx): Process instance metadata display with copy-to-clipboard

**Navigation:**
- [BreadcrumbsPanel.tsx](src/Components/BreadcrumbsPanel.tsx): Navigation breadcrumbs
- [Pagination.tsx](src/Components/Pagination.tsx): Pagination controls
- [PageLink.tsx](src/Components/PageLink.tsx): Individual page link component

**Data display:**
- [AuditLogTable.tsx](src/Components/AuditLogTable.tsx): Audit log table
- [HistoryTable.tsx](src/Components/HistoryTable.tsx): History records table
- [StatisticsTable.tsx](src/Components/StatisticsTable.tsx): Activity statistics table
- [VariablesTable.tsx](src/Components/VariablesTable.tsx): Process variables table
- [SortableTable.tsx](src/Components/SortableTable.tsx): Generic sortable table wrapper with react-table and ARIA support
- [SortableAuthorizationsTable.tsx](src/Components/SortableAuthorizationsTable.tsx): Sortable authorization table with react-table for admin authorization management

**BPMN viewer:**
- [BPMN.tsx](src/Components/BPMN.tsx): BPMN viewer wrapper with zoom controls and history toggle buttons. Overlays, running tokens, the executed path and the heatmap are all redrawn by one effect keyed on `activities`, so auto-refresh moves them together; the two optional layers are held in refs (`sequenceFlowRef`, `heatmapRef`) and only redrawn when their toggle is on
- [ViewerButtonsPortal.tsx](src/Components/ViewerButtonsPortal.tsx): Testable abstraction for injecting buttons into BPMN viewer container via React portals
- [ResetZoomButton.tsx](src/Components/ResetZoomButton.tsx): Reset zoom control
- [ZoomInButton.tsx](src/Components/ZoomInButton.tsx): Zoom in control
- [ZoomOutButton.tsx](src/Components/ZoomOutButton.tsx): Zoom out control

**DMN viewer:**
- [DmnViewer.tsx](src/Components/DmnViewer.tsx): DMN viewer wrapper using dmn-js for rendering decision tables, DRD, and literal expressions
- [DecisionSelector.tsx](src/Components/DecisionSelector.tsx): Dropdown selector for choosing deployed decision definitions
- [DecisionInputForm.tsx](src/Components/DecisionInputForm.tsx): Dynamic input form for decision evaluation with type-specific inputs based on DMN schema
- [DecisionResults.tsx](src/Components/DecisionResults.tsx): Results display table showing evaluation outputs and matched rules

**Toggle buttons:**
- [ToggleAutoRefreshButton.tsx](src/Components/ToggleAutoRefreshButton.tsx): Auto-refresh toggle
- [ToggleHistoryStatisticsButton.tsx](src/Components/ToggleHistoryStatisticsButton.tsx): Three-state statistics toggle — off, execution counts, then time heatmap. Stored as the two booleans `showHistoricBadges` and `showHeatmap` so settings and URLs written before the heatmap existed keep their meaning
- [ToggleHistoryViewButton.tsx](src/Components/ToggleHistoryViewButton.tsx): History view toggle
- [ToggleHeatmapButton.tsx](src/Components/ToggleHeatmapButton.tsx): Time heatmap toggle for an instance's history diagram. Persists under `showInstanceHeatmap`, deliberately *not* the definition diagram's `showHeatmap` — that one also implies the count badges are on, so sharing it would make switching heat on here turn badges on over there. Goes amber and says so in its label when the history was truncated, since every total is then a floor and the element that looks hottest may just be the hottest one that survived the cut
- [ToggleSequenceFlowButton.tsx](src/Components/ToggleSequenceFlowButton.tsx): Sequence flow highlighting toggle

**Forms and inputs:**
- [FilterBox.tsx](src/Components/FilterBox.tsx): Token-based filter builder using react-select-filter-box with schema-based configuration, saved searches persistence, and legacy expression conversion
- [FilterBox.scss](src/Components/FilterBox.scss): Styles for FilterBox and saved searches dropdown
- [VariableBuilder.tsx](src/Components/VariableBuilder.tsx): Dynamic variable input builder with type-specific controls (String, Integer, Boolean, JSON, Date, etc.) and form validation
- [MessageCorrelationForm.tsx](src/Components/MessageCorrelationForm.tsx): Single-instance message correlation form with BPMN message parsing, variable configuration, and a business key field for message start events. No message is preselected, and a start-event message is flagged as starting a new, unrelated instance
- [RestartProcessForm.tsx](src/Components/RestartProcessForm.tsx): Restart form for the finished instance open in the history view. No starting point is preselected; the dry run also finds earlier restarts, and after the restart it navigates only to the instance whose `restartedProcessInstanceId` points back
- [BatchModifyForm.tsx](src/Components/BatchModifyForm.tsx): Batch process modification form with instance selection, dry-run preview, and modification instructions
- [BatchMessageForm.tsx](src/Components/BatchMessageForm.tsx): Definition-level message form — correlates asynchronously to a selected set of instances (all, by activity/state query, or by explicit ids), or starts one new instance with a business key when the selected message sits on a start event
- [InstanceSelectionFields.tsx](src/Components/InstanceSelectionFields.tsx): Shared "select instances by" fields (all / query / specific ids) used by the batch modify and message forms
- [BatchSignalForm.tsx](src/Components/BatchSignalForm.tsx): Batch signal broadcast form for broadcasting signals globally
- [DryRunResultPreview.tsx](src/Components/DryRunResultPreview.tsx): Dry-run preview showing the affected process instances and the request the real run would send
- [ConfirmSubmit.tsx](src/Components/ConfirmSubmit.tsx): Submit area of a guarded form — stale-preview and refusal notices, the acknowledgement checkbox, and the submit button
- [IdentityAutocomplete.tsx](src/Components/IdentityAutocomplete.tsx): Autocomplete input for users/groups in authorization forms
- [ResourceAutocomplete.tsx](src/Components/ResourceAutocomplete.tsx): Autocomplete input for resource IDs in authorization forms
- [AuthorizationFormModal.tsx](src/Components/AuthorizationFormModal.tsx): Modal form for creating/editing authorizations with type, identity, permissions, and resource ID selection
- [AuthorizationDeleteModal.tsx](src/Components/AuthorizationDeleteModal.tsx): Confirmation modal for deleting authorization records
- [SelectField.tsx](src/Components/SelectField.tsx): Reusable form select field with consistent styling
- [FormButton.tsx](src/Components/FormButton.tsx): Reusable form button with variants (primary, secondary, danger, success)
- [InstructionCard.tsx](src/Components/InstructionCard.tsx): Process modification instruction card with type selector
- [InstructionFields.tsx](src/Components/InstructionFields.tsx): Type-specific form fields for modification instructions (start activity, cancel, transition)
- [ModifyFormOptions.tsx](src/Components/ModifyFormOptions.tsx): Modification form options (annotation, skip listeners/mappings)

**Feedback components:**
- [ErrorMessage.tsx](src/Components/ErrorMessage.tsx): Error alert with ARIA live region
- [SuccessMessage.tsx](src/Components/SuccessMessage.tsx): Success alert with ARIA support
- [LoadingSpinner.tsx](src/Components/LoadingSpinner.tsx): Loading indicator with ARIA busy state
- [WarningBox.tsx](src/Components/WarningBox.tsx): Warning box with customizable title

**Plugin wrapper components:**
- [InstanceDiagramAutoRefresh.tsx](src/Components/InstanceDiagramAutoRefresh.tsx): Auto-refresh button wrapper for instance diagram
- [InstanceDiagramHistoricActivities.tsx](src/Components/InstanceDiagramHistoricActivities.tsx): Historic activities overlays and sequence flow toggle
- [InstanceTabAuditLog.tsx](src/Components/InstanceTabAuditLog.tsx): Audit log tab for process instances
- [TasklistTabAuditLog.tsx](src/Components/TasklistTabAuditLog.tsx): Audit log tab for tasklist tasks
- [TaskListComponents.tsx](src/Components/TaskListComponents.tsx): Task item components for unlock dialog

**Utilities:**
- [Clippy.tsx](src/Components/Clippy.tsx): Copy-to-clipboard component with visual feedback

**Styles:**
- [Button.scss](src/Components/Button.scss): Button styles
- [Modal.scss](src/Components/Modal.scss): Modal dialog styles
- [MessageCorrelationForm.scss](src/Components/MessageCorrelationForm.scss): Message correlation form styles
- [icons.scss](src/Components/icons.scss): `react-icons` sizing/alignment helpers and spinner animation
- [react-datepicker.scss](src/Components/react-datepicker.scss): Date picker overrides

### Type definitions
- <a>src/operaton.json</a>: Camunda 7 / Operaton REST API OpenAPI 3.0 specification (~52k lines). Defines all REST endpoints, request/response schemas, and parameters for the process engine API.
- <a>src/operaton.ts</a>: Auto-generated TypeScript types from `operaton.json` (~37k lines). Provides type-safe interfaces for all REST API paths, operations, components, and schemas. Generated by `openapi-typescript` and excluded from ESLint checks.
- <a>src/types.ts</a>: Plugin parameter typings and API interfaces
- <a>src/custom.d.ts</a>: Custom module declarations
- <a>@types/</a>: Additional type definitions for external modules

## Abandoned plugins

### decisions-dashboard

**Status: abandoned. Do not extend it, and do not add it back to a default config.**

`decisions-dashboard` ([src/decisions-dashboard.tsx](src/decisions-dashboard.tsx), bundled to
`decisions-dashboard.js`) was an attempt to bring DMN evaluation directly into Cockpit: pick a deployed
decision definition, parse its DMN inputs into a form, evaluate it through the REST API, show the outputs,
and highlight matched rules on the rendered decision table.

It works, but the conclusion was that this simply does not belong in Cockpit. DMN authoring and evaluation
belong in the modelling tool, next to the DMN file being edited — and there is already a better version of
this idea in the **`datakurre.operaton-dmn-modeler` VS Code extension**. Cockpit is for operating running
processes, not for iterating on decision logic.

What that means concretely:

- It is **not** listed in [config.js](config.js) and **not** copied by the [Dockerfile](Dockerfile), so it
  does not ship. (Note that [README.md](README.md) still shows it in an older example `config.js` snippet;
  that snippet is out of date.)
- Sources, the committed bundle, its tests, and the DMN components it uses
  ([DmnViewer.tsx](src/Components/DmnViewer.tsx), [DecisionSelector.tsx](src/Components/DecisionSelector.tsx),
  [DecisionInputForm.tsx](src/Components/DecisionInputForm.tsx), [DecisionResults.tsx](src/Components/DecisionResults.tsx))
  are kept so the code stays buildable and the history stays readable — it is still an entry in
  [rollup.config.mjs](rollup.config.mjs) and still covered by
  [src/__tests__/decisions-dashboard.integration.test.tsx](src/__tests__/decisions-dashboard.integration.test.tsx).
- Keep it compiling and keep its tests green when you make repo-wide changes (dependency bumps, lint rules,
  shared component refactors). That is the whole maintenance contract.
- Do **not** spend effort on new features, UX work, or bug fixes here. If a user wants DMN evaluation, point
  them at `datakurre.operaton-dmn-modeler` instead.
- `dmn-js` remains a dependency only because of this plugin. If it is ever fully removed, that dependency and
  the four DMN components above go with it.

## Development

### Setup
```bash
npm install
npm run watch  # incremental bundles with sourcemaps
```

For a full stack, [devenv.nix](devenv.nix) provisions Operaton + PostgreSQL and a Caddy reverse proxy on
port 8000 that serves `*-config.js` and the bundles straight from the repository root, falling back to the
webapp's own assets. With `make up` (`devenv up`) running alongside `npm run watch`, a page refresh picks up
each rebuild.

### Scripts
- `npm run watch` – Development build with file watching and sourcemaps
- `npm run build` – Production bundle (sets `NODE_ENV=production`, no sourcemaps)
- `BUILD_PLUGIN=<name> npm run build` – Build only specific plugin(s) matching `<name>` (supports partial matching)
  - Example: `BUILD_PLUGIN=instance-historic-activities npm run build` – Build only instance-historic-activities.js
  - Example: `BUILD_PLUGIN=historic npm run build` – Build all plugins with "historic" in their name
  - Example: `BUILD_PLUGIN=nologin npm run build` – Build all nologin plugins
- `npm run lint` – Run ESLint on src/
- `npm run lint:fix` – Run ESLint with auto-fix
- `npm run typecheck` – Run TypeScript type checking
- `npm run prettier:check` – Check code formatting
- `npm run prettier:format` – Format code with Prettier
- `npm run check` – Run all static analysis (typecheck + lint + prettier)
- `npm run fix` – Auto-fix all fixable issues (lint + prettier)
- `make format` – Alias for Prettier formatting

### Static Analysis
The project uses strict static analysis optimized for LLM coding agent maintainability:

**ESLint** ([eslint.config.mjs](eslint.config.mjs)):
- TypeScript strict type checking (no implicit any, strict null checks)
- Complexity limits (max 100 lines/function, max 400 lines/file, max 15 cyclomatic complexity)
- Naming conventions (PascalCase for components/types, camelCase for functions, boolean prefixes)
- Required JSDoc on exported functions
- React hooks rules and accessibility checks
- Import organization and no circular dependencies
- No magic numbers (use named constants)

**TypeScript** ([tsconfig.json](tsconfig.json)):
- All strict mode options enabled
- `noUncheckedIndexedAccess` – Array access returns `T | undefined`
- `exactOptionalPropertyTypes` – Explicit undefined handling
- `noImplicitReturns` – All code paths must return

**Before committing**, run `npm run check` to validate all static analysis passes. It passes on `main`
as of `e95c20b`, so a failure is yours.

### Build notes
- Rollup compiles TypeScript + React with Babel
- SCSS is injected into the JavaScript bundles
- React/ReactDOM are aliased to ensure a single instance across the bundle (fixes hooks errors from nested dependencies)
- Built `*.js` files are committed for convenience; edit sources in `src/`, not the generated files

## Deployment

### Cockpit
- Plugins listed in `customScripts` inside [config.js](config.js) are loaded by Cockpit
- `bpmnJs.additionalModules` in [config.js](config.js) injects the BPMN behavior module
- Copy `config.js` and the relevant `*.js` files into the target webapp scripts directory

### Tasklist
- Plugins listed in [tasklist-config.js](tasklist-config.js) are loaded by Tasklist
- Copy `tasklist-config.js` (as `config.js`) plus `tasklist-audit-log.js` and `tasklist-custom-styles.js` into the scripts directory

### Admin and Welcome
- [admin-config.js](admin-config.js) loads `admin-route-authorization.js` and `admin-custom-styles.js`
- [welcome-config.js](welcome-config.js) loads `welcome-custom-styles.js`
- Each is copied into the corresponding webapp's scripts directory as `config.js`

### Docker
- The [Dockerfile](Dockerfile) fetches this repository at `PLUGINS_REF`, lays the bundles and the four
  configs into an overlay, and `zip -u`s them into Operaton's `operaton-webapp-webjar-*.jar` /
  `operaton-webapp-*.war`. When you add or remove a shipped plugin, update **both** the relevant `*config.js`
  **and** the Dockerfile's `cp` list, or the image and the config will disagree.
- Alpine's release-branches page was checked on 2026-12-07 and showed `alpine:3.23` as the latest stable branch
  ([Alpine release branches](https://alpinelinux.org/releases/)); no base tag bump was needed. `OPERATON_IMAGE=operaton/operaton:latest`
  and `PLUGINS_REF=main` are deliberately floating references and were left unchanged.

### Requirements
- Plugins expect Operaton/Camunda REST endpoints available via `api.engineApi` and related fields passed by Cockpit
- History endpoints (`/history/*`) must be reachable and may return up to 1000 records unless overridden

See [README.md](README.md) for detailed deployment instructions including Spring Boot setup.

## Behavioral notes
- History overlays and sequence-flow coloring rely on completed activities; gateways use a deny-list to avoid highlighting inactive branches.
- User preferences (auto-refresh, badges, pane sizes, sequence-flow toggle) persist in `localStorage` under `minimal-history-plugin` and can also be influenced via URL query hash parameters.
- Filtering UIs build REST queries; date filters use `startedAfter`/`finishedBefore` in UTC with millisecond precision.
- Favourited definitions live in `localStorage` under `minimal-history-plugin-favourites` and are written by `dashboard-favourites` but also *read* by `dashboard-integrations` (favourites-only filter, on by default). Changing that key breaks both plugins.

## Extending safely
- Follow the existing plugin export shape (array of `pluginPoint` definitions) and keep DOM side effects contained; several plugins reuse portals to ensure long-lived nodes.
- Reuse helpers: fetch data with [src/utils/api.ts](src/utils/api.ts) to inherit CSRF handling and history pagination limits; render BPMN overlays through [src/utils/bpmn.ts](src/utils/bpmn.ts) when adding diagram visuals.
- Keep UI pieces inside [src/Components/](src/Components/) to share styles and behavior; SCSS may be colocated and will be inlined by Rollup.
- Adding a new shipped plugin means four places, not one: `src/`, [rollup.config.mjs](rollup.config.mjs), the relevant `*config.js`, and the [Dockerfile](Dockerfile) `cp` list.
- Anything that mutates engine state at scale is subject to [Dangerous operations and dry runs](#dangerous-operations-and-dry-runs) — dry run, visible payload, and a `WarningBox` scoped honestly.

### Portal usage patterns

Cockpit plugins receive DOM nodes via render callbacks. Two patterns are used to integrate React:

**1. Direct rendering** (simple plugins):
```tsx
// For plugins that only need one entry point
render: (node: Element, { api }) => {
  createRoot(node).render(<MyComponent api={api} />);
}
```
Used in: `definition-tab-modify.tsx`, `instance-tab-modify.tsx`, `tasklist-audit-log.tsx`, `instance-action-unlock.tsx`

**2. Hooks pattern with Portal** (multi-entry plugins):
```tsx
// For plugins that share state across multiple pluginPoints (e.g., diagram + tab)
const initialState: Record<string, any> = { viewer: null };
const hooks: Record<string, any> = {
  setViewer: (v) => (initialState['viewer'] = v),
};

const Plugin: React.FC = ({ root }) => {
  const [viewer, setViewer] = useState(initialState['viewer']);
  hooks['setViewer'] = setViewer; // Bridge external callback to React state
  return viewer ? <Portal node={root}><Content /></Portal> : null;
};

export default [
  { pluginPoint: 'diagram.plugin', render: (v) => hooks['setViewer'](v) },
  { pluginPoint: 'runtime.action', render: (node, api) => createRoot(node).render(<Plugin root={node} api={api} />) },
];
```
Used in: `definition-historic-activities.tsx`, `instance-route-history.tsx`

**3. ViewerButtonsPortal** (BPMN viewer buttons):
```tsx
// Clean abstraction for injecting buttons into BPMN viewer
<ViewerButtonsPortal viewer={viewer} position={{ right: '15px', top: '15px' }}>
  <ToggleButton onToggle={handleToggle} />
</ViewerButtonsPortal>
```
Used in: `instance-historic-activities.tsx` via `InstanceDiagramHistoricActivities`, and `Components/BPMN.tsx`

## Dangerous operations and dry runs

Several plugins fire operations that can affect thousands of running process instances at once and cannot be
undone: batch modification, asynchronous message correlation, engine-wide signal broadcast, external task
retry/unlock, process restart, and authorization changes. Treat every one of these as a destructive action.

The rule for anything with such a blast radius:

1. **It must have a dry run.** The user gets to look before they leap.
2. **The dry run must show the request the real run would send** — HTTP method, endpoint, and the full JSON
   body, exactly as it would be serialized — in addition to the affected instances. Showing only a count and a
   sample of instance IDs is not enough: the payload is where the real damage is decided (which instructions,
   which variables and their types, `skipCustomListeners` / `skipIoMappings`, whether the target is
   `processInstanceIds` or an open-ended `processInstanceQuery`). A user cannot sanity-check an operation they
   cannot see.
3. **It must carry a `WarningBox`** stating the scope in plain words, especially when the scope is wider than
   the view the user is standing in (e.g. `BatchSignalForm` broadcasts engine-wide, not just to this
   definition).
4. **Submit only what was previewed, once.** Every form below goes through
   [useGuardedSubmit](src/hooks/useGuardedSubmit.ts) and [ConfirmSubmit](src/Components/ConfirmSubmit.tsx):
   submit stays disabled until a dry run exists, the user has ticked the acknowledgement that
   [describeRisk()](src/utils/submitGuard.ts) words for that request, and the form still builds exactly the
   previewed request. Any edit after the dry run marks the preview out of date and disables submit. A
   successful submit clears the preview, so the same request needs a new dry run to go again, and an
   in-flight ref stops a double click in the same tick.
5. **No mass removal.** A batch modification that only cancels — no start instruction to move the token —
   can end every targeted instance, so `describeRisk()` refuses it outright. Moving tokens (cancel plus
   start) is allowed. The single-instance modify form only warns about a cancel-only request, in its
   acknowledgement.

| Form | Request | Dry run shows | Also guarded by |
|------|---------|---------------|-----------------|
| [BatchModifyForm.tsx](src/Components/BatchModifyForm.tsx) | `POST /modification/executeAsync` | instances and request | cancel-only refused; ids outside the definition refused |
| [BatchMessageForm.tsx](src/Components/BatchMessageForm.tsx) | `POST /process-instance/message-async`, `POST /message` | instances (correlation) and request | ids outside the definition refused |
| [BatchSignalForm.tsx](src/Components/BatchSignalForm.tsx) | `POST /signal` | this definition's instances, a note that the reach is engine-wide, and request | engine-wide acknowledgement |
| Modify Instance tab ([instance-tab-modify.tsx](src/instance-tab-modify.tsx)) | `POST /process-instance/{id}/modification` | request | cancel-only acknowledgement |
| [MessageCorrelationForm.tsx](src/Components/MessageCorrelationForm.tsx) | `POST /message` | request | start-event warning |
| [RestartProcessForm.tsx](src/Components/RestartProcessForm.tsx) | `POST /process-definition/{id}/restart` | request, earlier restarts | completed / already-restarted acknowledgement |

"All active instances" really is `active: true`: suspended instances would only fail as batch jobs. Batch
modification instructions carry no variables — the batch API's instruction type has no such field — so the
batch form does not offer them.

The per-instance actions — external task retry/unlock ([instance-action-unlock.tsx](src/instance-action-unlock.tsx),
[dashboard-integrations.tsx](src/dashboard-integrations.tsx)) — act on an explicit selection the user can
see in a table, which satisfies rule 1 for them. They still send a body worth showing, so if you touch them,
surface it too.

This is wired so it cannot drift. [src/utils/batchOperations.ts](src/utils/batchOperations.ts) and
[src/utils/instanceOperations.ts](src/utils/instanceOperations.ts) hold the pure targeting helpers and one
request builder per operation, each returning a `BatchRequest` (`{ method, path, payload }`). The dry run renders that value through
[DryRunResultPreview.tsx](src/Components/DryRunResultPreview.tsx) and the submit handler posts the same
value — there is no second "what we would send" serializer to fall out of step. When you add an operation,
follow the same shape: builder in `batchOperations.ts` or `instanceOperations.ts` with unit tests beside it,
a risk entry in `describeRisk()`, `useGuardedSubmit` plus `ConfirmSubmit` in the form, and never construct a
payload inline in a form.

## Testing

The project uses Jest with React Testing Library for unit and integration tests. Run tests with:
```bash
npm run test          # Run all tests
npm run test:watch    # Run in watch mode
npm run test:coverage # Generate coverage report
npm run test:ci       # Run in CI mode with coverage
```

Coverage moves with every change, so this document does not pin exact numbers — run `npm run test:coverage`
for the current figures. The enforced floor lives in [jest.config.js](jest.config.js) (see
[Coverage thresholds](#coverage-thresholds)); keep changes at or above it.

### Test organization
- `src/__tests__/` – Integration tests for plugins and API
- `src/Components/__tests__/` – Component unit tests
- `src/services/__tests__/` – Service layer tests
- `src/utils/__tests__/` – Utility function tests
- `src/__fixtures__/` – Test fixtures (activities, variables, BPMN XML, API responses)
- `src/__mocks__/` – Module mocks for external dependencies

### Coverage thresholds
Coverage thresholds are enforced in [jest.config.js](jest.config.js):
- Global: 35% branches, 55% functions/lines/statements
- `src/utils/`: 55% branches, 75% functions/lines/statements

**Note:** End-to-end testing is intentionally skipped. The plugins integrate with Operaton/Camunda Cockpit's Angular-based runtime environment, making browser automation setup complex. The unit and integration tests provide sufficient coverage for the React components and API interactions.

## Known issues and fixes

- **`bpmn-moddle` imports must stay named — do not "fix" them to default imports.** This broke the
  repository once (typecheck exit 2, no bundle could be built, 26 tests failing across 6 suites, CI red
  at the typecheck step so the `Build` job never ran); fixed in `e95c20b`. `@types/bpmn-moddle@10` and
  the package's own ESM build both expose **named** exports and no default:

  ```
  dist/index.js: export { SimpleBpmnModdle as BpmnModdle }
  index.d.ts:    export const BpmnModdle: BPMNModdleConstructor
  ```

  So [src/RobotModule/renderer.ts](src/RobotModule/renderer.ts) and
  [src/utils/bpmn/connections.ts](src/utils/bpmn/connections.ts) use `import type * as BPMNModdle` for
  namespace-style type access, and [src/utils/bpmnParsing.ts](src/utils/bpmnParsing.ts) uses
  `import { BpmnModdle }` for the constructor. A default import is TS2613 and fails `tsc` *and* the
  rollup typescript plugin, which is what makes it fatal rather than cosmetic.

  The matching Jest setup is load-bearing too. There is deliberately **no** `^bpmn-moddle$` module
  mapping: the CJS build is `module.exports = SimpleBpmnModdle`, which a named import cannot read, and
  it requires the ESM-only `moddle` and `moddle-xml` anyway. Jest loads the same ESM entry rollup does,
  which is why `transformIgnorePatterns` in [jest.config.js](jest.config.js) allowlists the ESM chains:
  (`bpmn-moddle`, `moddle`, `moddle-xml`, `saxen`, `min-dash`), `tiny-svg`, and the updated MSW
  dependencies (`msw`, `@mswjs`, `@open-draft`, `rettime`, `until-async`). Babel also transforms `.mjs`
  files. That pattern is unanchored, so a nested path is only transformed when *every* `node_modules/`
  segment in it is followed by an allowlisted name. Drop a dependency from that list and its nested copy
  silently stops being transformed.

- **`BatchSignalForm`'s instance preview cannot show the full blast radius.** `POST /signal` reaches every
  matching signal catch event in every deployed definition, but the engine offers no way to query that
  set, so the preview lists instances of the current definition and says in a note that the real reach is
  wider. This is a limit of the API, not a bug to fix.

- **The build targets ES5, so `class extends Error` needs a prototype fix.** `tsconfig.json` sets
  `"target": "es5"`, whose downlevel of `extends Error` drops the prototype link, silently making every
  `err instanceof ApiError` false — in the shipped bundles, not only in tests. Seven call sites depended
  on it, including the 404 check in [src/admin-route-authorization.tsx](src/admin-route-authorization.tsx)
  that decides whether a resource is reported missing or merely unverifiable. `ApiError`'s constructor now
  calls `Object.setPrototypeOf(this, ApiError.prototype)`, covered by a test in
  [src/utils/__tests__/api.test.ts](src/utils/__tests__/api.test.ts). Any future class extending a builtin
  (`Error`, `Array`, `Map`) needs the same line until the target is raised.

- **react-select-filter-box installed from git**: The package has no npm releases and is pinned to a commit
  of `github:jyukopla/react-select-filter-box` in [package.json](package.json). Upstream default-branch HEAD was checked on 2026-12-07 and
  upstream default-branch `HEAD` was `b262ed7197b75d2c85b7f0254753b5d3de11b274`, the same SHA already pinned
  in the manifest and lockfile, so no change was needed. Recheck upstream before a future bump; there is no
  changelog to consult.

- **TypeScript warnings with react-select-filter-box**: The package bundles its own `@types/react` which conflicts with the project's React types. [src/Components/FilterBox.tsx](src/Components/FilterBox.tsx) casts the component to a local type to bypass this incompatibility. Jest sidesteps it entirely with a mock at [src/__mocks__/react-select-filter-box.tsx](src/__mocks__/react-select-filter-box.tsx).

- **Maven plugin versions**: `pom.xml` uses `maven-deploy-plugin` 3.2.0 and
  `maven-remote-resources-plugin` 3.3.0, both available in Maven Central
  ([deploy](https://central.sonatype.com/artifact/org.apache.maven.plugins/maven-deploy-plugin/3.2.0),
  [remote-resources](https://central.sonatype.com/artifact/org.apache.maven.plugins/maven-remote-resources-plugin/3.3.0)).
  Maven build validation was not run because Maven and Java are unavailable in the declared devenv.

- **npm audit snapshot (2026-12-07)**: `npm audit --omit=dev` was run and found zero production vulnerabilities. Full `npm audit`
  reported 26 affected package records (20 moderate, 5 high, 1 critical), all in the development dependency tree.
  The critical finding is `cross-spawn@7.0.6`, Windows command injection when spawning batch files
  ([GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)); the same package also has
  high-severity advisories [GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) and
  [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f). Other residual development-only
  advisories reported were:
  - `@humanfs/node`: [GHSA-p498-v437-472g](https://github.com/advisories/GHSA-p498-v437-472g)
  - `baseline-browser-mapping`: [GHSA-w5vr-8v7q-w6rv](https://github.com/advisories/GHSA-w5vr-8v7q-w6rv)
  - `brace-expansion`: [GHSA-3jxr-9vmj-r5cp](https://github.com/advisories/GHSA-3jxr-9vmj-r5cp),
    [GHSA-6j4f-fj2g-mc7p](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p),
    [GHSA-mh99-v99m-4gvg](https://github.com/advisories/GHSA-mh99-v99m-4gvg),
    [GHSA-q2hr-2g5m-vwhr](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr),
    [GHSA-qhr7-859c-m2p7](https://github.com/advisories/GHSA-qhr7-859c-m2p7),
    [GHSA-rgw5-rvv9-x895](https://github.com/advisories/GHSA-rgw5-rvv9-x895)
  - `browserslist`: [GHSA-73wf-gq98-2v4g](https://github.com/advisories/GHSA-73wf-gq98-2v4g),
    [GHSA-c83g-rgw3-j3cx](https://github.com/advisories/GHSA-c83g-rgw3-j3cx)
  - `glob`: [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4),
    [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g),
    [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c)
  - `immutable`: [GHSA-v56q-mh7h-f735](https://github.com/advisories/GHSA-v56q-mh7h-f735),
    [GHSA-xvcm-6775-5m9r](https://github.com/advisories/GHSA-xvcm-6775-5m9r)
  - `js-yaml`: [GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh),
    [GHSA-52cp-r559-cp3m](https://github.com/advisories/GHSA-52cp-r559-cp3m),
    [GHSA-5p4m-2wfm-xmqj](https://github.com/advisories/GHSA-5p4m-2wfm-xmqj),
    [GHSA-h67p-54hq-rp68](https://github.com/advisories/GHSA-h67p-54hq-rp68)
  - `minimatch`: [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4),
    [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)
  - `source-map-js`: [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q)

  Audit totals count affected package records rather than unique advisories. Re-run the audit after dependency
  changes; do not use `npm audit fix --force` as an automatic remedy for this baseline.


## Agent Sandbox
```toml agent-sandbox
allow = [
    "GET cache.nixos.org:443/**",
    "GET channels.nixos.org:443/**",
    "GET codeload.github.com:443/**",
    "GET devenv.cachix.org:443/**",
    "GET github.com:443/**",
    "GET gitlab.com:443/**",
    "GET registry.npmjs.org:443/**",
    "HEAD,GET repo.maven.apache.org:443/**",
    "HEAD,GET repo1.maven.apache.org:443/**",
    "GET tarballs.nixos.org:443/**",
]
