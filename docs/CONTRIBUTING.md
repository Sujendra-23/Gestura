# Contributing

Install with the locked package versions from the README. Keep the SDK independent of rendering, voice and computer vision implementations. Use small typed adapters and validate all untrusted operations. Do not add provider secrets or frame uploads.

Before review run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e2e`, and Python pytest from `apps/api`. `pnpm format` applies Prettier. CI runs these checks on pull requests. Examples are part of TypeScript validation. Dependency changes must update `pnpm-lock.yaml`; Python changes must update `requirements.lock` using the isolated backend environment.

For camera changes, add synthetic landmark tests and manually check real hands where available. Record real-device results separately from synthetic/video/provider mocks. Do not claim hardware accuracy from unit fixtures. For backend changes, test missing configuration and invalid provider results without requiring paid API calls.

Do not publish packages, deploy infrastructure or push branches without explicit authorization. This repository has no deployment credentials or registry automation. Review privacy implications before retaining interaction history or introducing external services. Existing RocketRide files belong to the original workspace and are not used by Studio.
