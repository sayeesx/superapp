# Deployment, Operations & Infrastructure Cost Guide — Sutra Super App

## 1. Local Development Quickstart

```powershell
# 1. Copy environment template
Copy-Item .env.example .env

# 2. Start PostgreSQL 16 (port 5442) and Redis 7 (port 6382)
docker compose -f infra/docker-compose.yml up -d

# 3. Install dependencies and build shared packages
npm install --legacy-peer-deps
npm run build:packages

# 4. Run Prisma migrations & seed reference data
npm run db:generate -w @sutra/api
npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
npm run db:seed -w @sutra/api

# 5. Start services (separate terminals)
npm run start -w @sutra/api     # http://localhost:4100/v1 (OpenAPI: /v1/docs)
npm run start -w @sutra/worker  # BullMQ outbox & refund worker
npm run start -w @sutra/web     # http://localhost:3100 (Customer Web)
npm run start -w @sutra/admin   # http://localhost:3101 (Admin Operations Console)
npm run start -w @sutra/mobile  # Expo Go / Dev Client
```

## 2. Staging & Production Topology (No Premature Kubernetes)

- **Compute (Container PaaS — AWS ECS Fargate / Google Cloud Run / Railway / Render):**
  - `sutra-api` (2 replicas behind TLS load balancer + WAF/rate limits, health probe `GET /v1/health`)
  - `sutra-worker` (1–2 replicas consuming Redis BullMQ queues + dead-letter queue alerting)
  - `sutra-web` (Next.js SSR + CDN edge caching)
  - `sutra-admin` (Separate subdomain `ops.sutra.in` behind VPN/Zero-Trust Access + step-up MFA)
- **Database:** Managed PostgreSQL 16 (RDS / Cloud SQL in `ap-south-1` Mumbai) with automated daily snapshots, 7–30 day Point-in-Time Recovery (PITR), SSL-only connections, and quarterly restore drills.
- **Cache & Queue:** Managed Redis 7 (ElastiCache / Memorystore in `ap-south-1`) with AOF persistence.
- **Object Storage:** Private S3 / GCS bucket for generated PDF invoices/vouchers accessed strictly via short-lived signed URLs.
- **Secrets:** AWS Secrets Manager / GCP Secret Manager (zero secrets in `.env` commits or client bundles).
- **Observability:** OpenTelemetry traces (`x-request-id` propagated across API -> DB -> Worker), Sentry error tracking (with PII scrubbing), PostHog product analytics, and PagerDuty/Slack alerts on:
  - `PENDING_RECONCILIATION` queue > threshold
  - Provider error rate > 5% or latency p95 > 3s
  - Refund ageing > 24h
  - Outbox DLQ non-empty

## 3. Database Migration & Rollback Procedure

1. Take automated pre-deploy DB snapshot.
2. Run backwards-compatible expand/contract Prisma migrations via `npx prisma migrate deploy` in a release job before shifting traffic.
3. Rolling/blue-green deployment switches traffic only after `/v1/health` returns `200 OK`.
4. If error rate spikes post-release, immediately route traffic back to the previous immutable container image digest while keeping database schema forward-compatible.

## 4. Estimated Monthly Infrastructure Costs (Mumbai `ap-south-1`, Early Pilot — 10k–25k MAU)

| Component | Recommended Tier | Est. Monthly Cost (USD) | Est. Monthly Cost (INR) |
| --- | --- | --- | --- |
| Managed PostgreSQL 16 | 2 vCPU, 4 GB RAM, 50 GB SSD + PITR | $45 – $70 | ₹3,800 – ₹5,900 |
| Managed Redis 7 | 1 GB HA / single primary | $18 – $35 | ₹1,500 – ₹3,000 |
| API + Worker Containers | 2× API + 1× Worker (0.5–1 vCPU each) | $55 – $95 | ₹4,700 – ₹8,000 |
| Customer Web + Admin Hosting | Vercel Pro / Cloud Run + CDN | $20 – $45 | ₹1,700 – ₹3,800 |
| Object Storage, Logs, Sentry, PostHog | Starter / Developer tiers | $20 – $50 | ₹1,700 – ₹4,200 |
| SMS OTP Delivery (DLT Registered) | ~15,000 OTP SMS/mo (MSG91 / Kaleyra) | $35 – $55 | ₹3,000 – ₹4,600 |
| **Total Baseline Infrastructure** | **Production Pilot (excl. Maps/PG %)** | **$193 – $350 / mo** | **₹16,400 – ₹29,500 / mo** |

*Note: Payment gateway fees (~1.75%–2% cards, 0% standard UPI per NPCI/RBI rules) and Google Maps Platform usage scale linearly with transaction volume.*
