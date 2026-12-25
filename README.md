# Hotel Offer Orchestrator

A small TypeScript service that calls two mock hotel suppliers, selects the cheapest offer per hotel, persists the result in Redis, and supports price-range filtering. Temporal coordinates the supplier calls, comparison and Redis persistence.

## Architecture

```text
                        ┌─────────────────────┐
 Client / Postman ─────▶│ Express API          │
                        │ GET /api/hotels      │
                        └──────────┬──────────┘
                                   │ starts workflow / waits for result
                                   ▼
                        ┌─────────────────────┐
                        │ Temporal Server     │
                        └──────────┬──────────┘
                                   │ task queue
                                   ▼
                        ┌─────────────────────┐
                        │ Temporal Worker     │
                        │                     │
                        │ Supplier A activity├──────▶ Express mock Supplier A
                        │ Supplier B activity├──────▶ Express mock Supplier B
                        │                     │
                        │ Select best offers  │
                        │ Persist to Redis    │
                        └──────────┬──────────┘
                                   │
                                   ▼
                        ┌─────────────────────┐
                        │ Redis               │
                        │ Sorted Set: prices │
                        │ Hash: hotel details│
                        └─────────────────────┘
```

### Responsibilities

- **Express API:** accepts the client request, starts a Temporal Workflow, waits for its result, then reads the requested price range from Redis.
- **Mock supplier endpoints:** provide static, deterministic data for Delhi and Mumbai. Both suppliers have overlapping hotel names.
- **Temporal Workflow:** schedules the two supplier Activities concurrently, tolerates one supplier failing, chooses the best offer per hotel, and schedules persistence.
- **Temporal Activities:** perform HTTP calls to the mock supplier endpoints and write the completed result to Redis.
- **Redis:** stores the deduplicated hotels. A Sorted Set indexes hotel names by price; a Hash stores each full hotel object. `ZRANGE ... BYSCORE` performs the price filtering inside Redis.

The API, Worker, Redis and Temporal development server run as separate Docker Compose services.

## Requirements

- Docker Engine and Docker Compose plugin
- No local Node.js, Redis or Temporal installation is required when using Docker Compose

## Live deployment

A deployed instance is available at:

```text
http://100.48.207.214:3000
```

Quick checks:

```bash
curl http://100.48.207.214:3000/health
curl "http://100.48.207.214:3000/api/hotels?city=delhi"
curl "http://100.48.207.214:3000/api/hotels?city=delhi&minPrice=5000&maxPrice=6000"
curl "http://100.48.207.214:3000/api/hotels?city=pune"
```

The endpoint examples below use `http://localhost:3000` for local runs; replace the host with `http://100.48.207.214:3000` to test the deployed instance.

## Run with Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

The first build installs the Node dependencies and compiles the TypeScript application. Docker Compose waits for Redis and Temporal health checks before starting the API and Worker; the Worker also retries its initial connections.

Services:

| Service | Address |
|---|---|
| Express API | http://localhost:3000 |
| Temporal Web UI | http://localhost:8233 |
| Temporal gRPC | localhost:7233 |
| Redis | localhost:6379 |

Stop the services:

```bash
docker compose down
```

Remove containers and persisted Redis/Temporal data:

```bash
docker compose down -v
```

## API endpoints

### Aggregate offers for a city

```http
GET http://localhost:3000/api/hotels?city=delhi
```

Example response:

```json
[
  {
    "name": "Holtin",
    "price": 5340,
    "supplier": "Supplier B",
    "commissionPct": 20
  },
  {
    "name": "Radison",
    "price": 5900,
    "supplier": "Supplier A",
    "commissionPct": 13
  },
  {
    "name": "ITC Maurya",
    "price": 9000,
    "supplier": "Supplier B",
    "commissionPct": 17
  },
  {
    "name": "Taj Palace",
    "price": 11800,
    "supplier": "Supplier B",
    "commissionPct": 11
  },
  {
    "name": "The Leela",
    "price": 15000,
    "supplier": "Supplier A",
    "commissionPct": 12
  },
  {
    "name": "The Oberoi",
    "price": 19500,
    "supplier": "Supplier B",
    "commissionPct": 19
  }
]
```

The response is an array, as specified in the assignment. Hotels are ordered by ascending selected price because the API reads them from the Redis Sorted Set (`ZRANGE ... BYSCORE`).

### Filter by price range

```http
GET http://localhost:3000/api/hotels?city=delhi&minPrice=5000&maxPrice=6000
```

Both bounds are inclusive. Either bound can be omitted:

```http
GET http://localhost:3000/api/hotels?city=delhi&minPrice=10000
GET http://localhost:3000/api/hotels?city=delhi&maxPrice=10000
```

The route does **not** retrieve all hotels and filter them in JavaScript. It asks Redis to find matching members with `ZRANGE ... BYSCORE`, then reads the corresponding full objects from a Redis Hash.

### Mock suppliers

```http
GET http://localhost:3000/supplierA/hotels?city=delhi
GET http://localhost:3000/supplierB/hotels?city=delhi
```

Supported mock cities are `delhi` and `mumbai`. An unknown city returns an empty array from both suppliers, so the aggregate endpoint returns `[]`.

### Health checks

```http
GET http://localhost:3000/health
GET http://localhost:3000/health/live
```

`/health` probes both mock supplier health endpoints and Redis. It responds with `200` when all are up and `503` when any dependency is down. `/health/live` is a process liveness endpoint for the container health check.

## How the workflow works

1. The API starts `aggregateHotelOffers` on the `hotel-offer-task-queue` task queue and waits for the Workflow result.
2. The Workflow schedules `fetchSupplierAHotels` and `fetchSupplierBHotels` concurrently with `Promise.allSettled`.
3. Each Activity calls its corresponding mock HTTP endpoint and validates the returned records.
4. If both supplier calls fail, the Workflow fails. If one fails, the available supplier's offers are still processed and a warning is recorded in the Workflow result.
5. The Workflow deduplicates by trimmed, case-insensitive hotel name. For each name it keeps the lowest price. If prices are equal, Supplier A wins because its list is processed first.
6. The Workflow calls `persistHotels`, an Activity that atomically replaces that city's Redis snapshot.
7. The API queries Redis using the optional price bounds and returns the resulting hotel objects.

Workflow code only coordinates Activities and performs deterministic selection logic. Network calls, Redis I/O, environment reads and other side effects live in Activities or the API process, not inside Workflow code.

### Redis data model

For a city such as Delhi:

- `hotels:delhi:price-index` — Sorted Set; member is the normalized hotel name and score is the selected price.
- `hotels:delhi:details` — Hash; field is the normalized hotel name and value is the serialized selected hotel object.

The persistence Activity writes to uniquely named temporary keys and renames them to the live keys in a Redis transaction. This avoids exposing a partially written snapshot to a concurrent API request. The keys expire after the configured TTL (one hour by default).

## Test with Postman

Import `postman/Hotel-Offer-Orchestrator.postman_collection.json` into Postman. The collection includes:

1. Delhi aggregation with assertions for the cheaper overlapping offer and deduplication.
2. Delhi price filtering with inclusive boundaries.
3. An unknown city returning an empty array.
4. Invalid price range validation.
5. Direct Supplier A and Supplier B mock endpoint checks.
6. Health check.

The collection uses a `baseUrl` variable set to `localhost:3000` (the requests prepend `http://`). To test the deployed instance, change `baseUrl` to `100.48.207.214:3000`.

To inspect the persisted data directly:

```bash
docker compose exec redis redis-cli ZRANGE hotels:delhi:price-index -inf +inf BYSCORE WITHSCORES
docker compose exec redis redis-cli HGETALL hotels:delhi:details
```

## Simulate a supplier outage

The mock endpoints can be disabled using environment variables. For example, stop the stack and start it with Supplier A disabled:

```bash
docker compose down
SUPPLIER_A_ENABLED=false docker compose up --build
```

On PowerShell:

```powershell
docker compose down
$env:SUPPLIER_A_ENABLED = "false"
docker compose up --build
```

Then call:

```http
GET http://localhost:3000/api/hotels?city=delhi
```

The result should contain Supplier B's available offers only. `/health` reports Supplier A as down and returns `503`. Restore both suppliers with:

```bash
docker compose down
SUPPLIER_A_ENABLED=true SUPPLIER_B_ENABLED=true docker compose up --build
```

On PowerShell:

```powershell
docker compose down
$env:SUPPLIER_A_ENABLED = "true"
$env:SUPPLIER_B_ENABLED = "true"
docker compose up --build
```

## Run locally without Docker (optional)

Start a local Redis instance and a Temporal development server, then:

```bash
cp .env.example .env
npm install
npm run build
```

In separate terminals:

```bash
npm run start:api
npm run start:worker
```

For local development with automatic TypeScript reload:

```bash
npm run dev:api
npm run dev:worker
```

The Temporal development server can be started with the Temporal CLI:

```bash
temporal server start-dev
```

## Verification

```bash
npm run typecheck
npm run build
```

## Notes / assumptions

- Hotel names are the deduplication key because that is what the assignment specifies. In a real inventory system, a stable supplier-independent hotel identifier would be safer than display names.
- Prices are treated as non-negative numbers in one common currency. A production API should include currency and normalize it before comparing supplier prices.
- Exact-price ties select Supplier A deterministically.
- The endpoint runs a fresh Workflow on every request. This keeps the supplier comparison behavior visible and ensures the Redis snapshot is refreshed before filtering. A production service could add an explicit refresh policy or serve a still-valid cached snapshot between refreshes.
- The Temporal CLI development server in Compose is intended for local development and assignment demonstration, not production deployment. For production, use Temporal Cloud or a properly configured self-hosted Temporal Service.
