# Recycle Go Architecture

This document defines the boundaries to preserve when extending the application.

## Dependency direction

```text
app / components
       |
       v
hooks / services
       |
       v
domain
```

- `app/` owns routing and screen-level state orchestration. Screens should not contain data mapping or reusable business rules.
- `components/` contains presentation components. Prefer typed props and callbacks; components should not query Supabase directly.
- `hooks/` coordinates React lifecycle concerns such as location watchers, realtime subscriptions, and feature state.
- `services/` contains Supabase, Google, Gemini, storage, and other external I/O. Return application types rather than raw provider responses.
- `domain/` contains deterministic business rules and mappers. Domain modules must not import React Native, Supabase, or environment variables, so they remain testable with plain Node.

## Collector feature example

- `app/(tabs)/home.tsx` orchestrates the collector workflow state machine.
- `components/collector/CollectorNavigationPanels.tsx` renders route and driving panels.
- `services/collector/collectorJobsService.ts` performs batched job-related queries.
- `domain/collector/buildNearbyJobs.ts` filters and maps database rows into `Job` objects.
- `domain/geo/distance.ts` owns the platform-independent distance calculation.

## Change rules

1. Put reusable calculations and state-transition rules in `domain/` and cover them with offline tests.
2. Put external reads and writes in `services/`; do not add new Supabase calls to screens.
3. Put subscriptions and device lifecycle behavior in feature hooks and always return cleanup functions.
4. Keep provider response types at the service boundary. Do not introduce `any` to bypass a missing contract.
5. Prefer batch queries over per-record queries. Multi-table writes requiring atomicity belong in a database RPC or backend function.
6. Run `npm run typecheck`, `npm run lint`, and `npm test` before handing off a change.

## Next extraction targets

The collector screen still coordinates location tracking and transaction state. Extract these incrementally rather than rewriting the screen:

1. Move foreground/background navigation tracking into `hooks/collector/useCollectorTracking.ts`.
2. Move accept/finish transaction commands into a collector workflow service.
3. Represent collector workflow transitions as a typed reducer and test allowed transitions.
4. Apply the same `screen -> hook/service -> domain` direction to contributor and admin features.
