# Cybership Carrier Integration Service

A TypeScript shipping carrier integration service that wraps the UPS Rating API to fetch shipping rates. Designed to be extended to support additional carriers (FedEx, USPS, DHL) and operations (label purchase, tracking) without touching existing code.

## Quick Start

```bash
npm install
cp .env.example .env       # Fill in real credentials for live calls
npm test                   # Run all integration tests (no live API needed)
npm run dev                # Run CLI demo (requires real UPS credentials)
```

## Architecture

```
ShippingService (public facade)
    └── CarrierRegistry
            └── UpsCarrierAdapter  implements CarrierAdapter
                    ├── UpsAuthManager       (token lifecycle)
                    └── UpsRateAdapter       (request building + response parsing)
```

**Key design decisions:**

- **CarrierAdapter interface** is the single extension point. Adding FedEx = new class, zero changes to existing code.
- **Domain types are carrier-agnostic.** Internal `RateQuote` and `RateRequest` types never contain UPS field names. Mapping is isolated in adapters.
- **Result<T, E> return type** (`CarrierResult`). No thrown exceptions escape the service layer. Callers use `if (result.ok)` — exhaustive, no try/catch required.
- **Auth is transparent.** `UpsAuthManager` caches tokens, handles expiry with a configurable buffer, and refreshes silently. Rate adapters call `getAccessToken()` and never think about auth.
- **Zod validation at the boundary.** Input is validated before any external call. Zod errors are normalized to `CarrierError` — same shape as all other errors.
- **Config fails fast.** If a required env var is missing, the app throws at startup, not silently at runtime.

## Running Tests

```bash
npm test              # all tests
npm run test:watch    # watch mode
```

Tests use `axios-mock-adapter` to stub HTTP. No real API credentials needed.

## What I Would Improve Given More Time

**Retry Logic with Exponential Backoff**
The HTTP client currently surfaces errors immediately. A production client should retry transient failures (5xx, timeouts, network errors) with exponential backoff and jitter. `axios-retry` integrates cleanly with the existing `createHttpClient` factory.

**Structured Logging**
Replace `console.*` calls with a structured logger (e.g., `pino` or `winston`) that emits JSON. Include `traceId`, `carrierId`, `durationMs`, and `statusCode` on every outbound call log entry.

**OpenTelemetry Tracing**
Instrument HTTP calls and auth flows with spans. Correlate across multiple carrier calls in `shopAllCarriers` with a parent span.

**Label Purchase & Tracking Operations**
The `CarrierAdapter` interface has only `getRates`. Adding `purchaseLabel(request)` and `getTracking(trackingNumber)` follows the same pattern — new method on the interface, implemented in each adapter.

**FedEx Adapter**
Would be a new directory `src/carriers/fedex/` with its own auth (FedEx uses OAuth2 as well), request builder, and response parser. Nothing in UPS code would change.

**Persistent Token Storage**
For multi-instance deployments, the in-memory token cache would cause unnecessary re-authentication across pods. Replacing `CachedToken` with a Redis-backed store (with TTL) solves this without changing the `UpsAuthManager` interface.

**Address Validation Operation**
UPS provides an Address Validation API. Adding it follows the same pattern as rates: a new `validateAddress(address)` method on `CarrierAdapter`, implemented per-carrier.

**CI/CD**
Add a GitHub Actions workflow: `npm ci && npm test` on every PR, with code coverage reporting.

**Rate Response Caching**
Rate quotes for identical shipments are often re-requested within a short window. A short TTL cache (30–60s) keyed on a hash of the rate request could significantly reduce carrier API costs.
