# Cloud Deployment Architecture Blueprint

This document defines a production-style cloud architecture for this microservices application with focus on:

- high availability
- scalability
- performance
- mapping to core system design concepts

## 1. Target Outcomes

Primary non-functional goals:

- Availability: survive AZ-level failures with no single point of failure.
- Scalability: scale stateless services horizontally and data services independently.
- Performance: reduce p95 latency using caching, connection pooling, and async processing.
- Operability: trace requests across services with measurable SLO-oriented telemetry.

## 2. Reference Architecture (Cloud-Neutral)

```mermaid
flowchart TB
  U[Users / Clients] --> DNS[DNS + Global Traffic Layer]
  DNS --> CDN[CDN + Edge Cache]
  CDN --> WAF[WAF + DDoS Protection]
  WAF --> GLB[Global / Regional Load Balancer]

  subgraph VPC[Regional Network]
    direction TB
    GLB --> IGW[Ingress Gateway / API Gateway]

    subgraph APP[Application Compute Cluster]
      IGW --> APIGW[api-gateway service]
      APIGW --> US[user-service]
      APIGW --> PS[product-service]
      APIGW --> OS[order-service]
    end

    OS --> DB[(Managed PostgreSQL\nMulti-AZ)]
    APIGW --> RC[(Distributed Cache\nRedis)]
    OS --> MQ[(Message Queue)]
    MQ --> WH[Webhook Worker]

    APIGW --> OBJ[(Object Storage)]
  end

  APP --> OTEL[OpenTelemetry Collector]
  OTEL --> OBS[Metrics + Logs + Traces Platform]
```

## 3. System Design Concept Mapping

Concept to architecture mapping:

- Client-Server Architecture: clients call a single gateway endpoint.
- IP Address / DNS: private service networking + public DNS edge routing.
- HTTP/HTTPS: TLS terminated at edge and re-encrypted in transit.
- Proxy / Reverse Proxy: edge gateway and service ingress.
- APIs / REST API: service contracts via `/api/*` routes.
- Databases: managed PostgreSQL for durable writes.
- SQL vs NoSQL: transactional orders in SQL, optional read/session cache in Redis.
- Vertical Scaling: temporary scale-up for DB instance class.
- Horizontal Scaling: replicas/pods for stateless services.
- Load Balancers: global and regional balancing to service fleet.
- Database Indexing: indexes on lookup keys and idempotency keys.
- Replication: multi-AZ DB replicas and cache replicas.
- Sharding / Partitioning: optional tenant/time-based partitioning for orders.
- Caching: CDN edge cache + Redis app cache + gateway cache.
- Denormalization: read-model tables for order summaries.
- CAP Theorem: prefer AP on read cache, CP on order writes.
- Blob Storage: static UI and media assets in object storage.
- CDN: low-latency static and cacheable API responses at edge.
- WebSockets: optional realtime order updates.
- Webhooks: outbound event notifications with retry and DLQ.
- Microservices: bounded contexts per service.
- Message Queues: decoupled async workflows.
- Rate Limiting: edge/gateway throttling policy.
- API Gateways: centralized auth, routing, throttling, observability.
- Idempotency: duplicate-safe create operations.

## 4. Cloud Service Examples (AWS, GCP, Azure, Open Source)

| Capability | AWS | GCP | Azure | Open Source / Self-hosted |
|---|---|---|---|---|
| DNS | Route 53 | Cloud DNS | Azure DNS | CoreDNS / Bind |
| CDN + Edge | CloudFront | Cloud CDN | Azure Front Door / CDN | NGINX cache + Varnish |
| WAF / DDoS | AWS WAF + Shield | Cloud Armor | Azure WAF + DDoS Protection | ModSecurity + fail2ban |
| API Gateway / Ingress | API Gateway or ALB + Ingress | API Gateway / GCLB + Ingress | API Management / Application Gateway | Kong / Traefik / NGINX |
| Container Platform | EKS / ECS | GKE / Cloud Run | AKS / Container Apps | Kubernetes / Nomad |
| Service Autoscaling | HPA + Cluster Autoscaler / ECS Auto Scaling | HPA + GKE autoscaler | AKS autoscaler | KEDA + HPA |
| Relational DB | Aurora PostgreSQL / RDS PostgreSQL | Cloud SQL / AlloyDB | Azure Database for PostgreSQL | PostgreSQL Patroni |
| Cache | ElastiCache Redis | Memorystore Redis | Azure Cache for Redis | Redis OSS |
| Queue | SQS | Pub/Sub | Service Bus | RabbitMQ / Kafka / NATS |
| Event Bus | EventBridge | Eventarc / Pub/Sub | Event Grid | Kafka / NATS JetStream |
| Object Storage | S3 | Cloud Storage | Blob Storage | MinIO / Ceph |
| Observability | CloudWatch + X-Ray + Managed Prometheus/Grafana | Cloud Monitoring + Trace + Logging | Azure Monitor + App Insights | Prometheus + Grafana + Loki + Jaeger |
| Secrets | Secrets Manager / SSM Parameter Store | Secret Manager | Key Vault | Vault |

## 5. High Availability, Scalability, and Performance Patterns

### High Availability

- Multi-AZ deployment for compute and database.
- Minimum 2 to 3 replicas per service spread across zones.
- Health checks and readiness-based traffic routing.
- Queue-based async isolation so downstream failures do not block writes.
- Dead-letter queue for failed webhook deliveries.

### Scalability

- Horizontal pod/service autoscaling from CPU and request rate.
- Stateless service design for rapid scale-out.
- Independent scaling by tier: gateway, API services, workers, cache, DB.
- Backpressure via rate limits and queue depth controls.

### Performance

- CDN for static assets and cacheable responses.
- Redis + local cache for hot data access paths.
- DB connection pooling and proper indexing.
- Async webhooks and event handling to keep request path short.
- Timeouts and retries only on safe/idempotent operations.

## 6. AWS Implementation Plan (Recommended)

### 6.1 Chosen AWS architecture

Recommended primary stack:

- Route 53 for DNS
- CloudFront for CDN and edge caching
- AWS WAF + Shield Standard for edge protection
- EKS for Kubernetes-based microservice orchestration
- AWS Load Balancer Controller with ALB ingress
- Aurora PostgreSQL (Multi-AZ) for orders and idempotency data
- ElastiCache Redis for distributed cache and rate-limit store
- SQS for durable async queue + DLQ for failed webhook events
- S3 for static UI assets and object storage use cases
- CloudWatch + AMP + AMG + X-Ray (or ADOT + managed backends) for observability
- Secrets Manager for DB credentials and webhook tokens

Why this is the best fit here:

- Directly matches your microservice learning goal and future Kubernetes path.
- Strong HA defaults with Multi-AZ for compute and data.
- Clear separation of sync API path and async workflows.
- Allows implementation of most listed system design concepts in one platform.
- Preserves portability because app remains containerized and standards-based.

### 6.2 AWS resources to use and why

- EKS: best for service-level scaling, resilience patterns, and portability.
- ALB Ingress: L7 routing, health checks, and native integration with EKS.
- Aurora PostgreSQL: better read scaling and failover behavior than basic single-instance RDS.
- ElastiCache Redis: low-latency cache and shared rate-limit state across replicas.
- SQS + DLQ: simple and durable message queue semantics for webhook delivery.
- CloudFront: edge acceleration and offload for static and cacheable content.
- WAF: centralized request filtering and abuse protection.

### 6.3 AWS alternatives and why not chosen as primary

Compute alternatives:

- ECS Fargate:
  - Pros: simpler operations than EKS.
  - Why not primary: less aligned with Kubernetes learning objectives.
- App Runner:
  - Pros: fastest path to deploy containers.
  - Why not primary: limited control for advanced service mesh/ingress patterns.
- EC2 Auto Scaling Groups:
  - Pros: full control.
  - Why not primary: highest operational burden.

Database alternatives:

- RDS PostgreSQL (Multi-AZ single writer):
  - Pros: lower complexity/cost than Aurora.
  - Why not primary: weaker elasticity and read scaling profile.
- DynamoDB:
  - Pros: massive scale, low ops.
  - Why not primary: order workflow is relational and transactional-first.

Gateway alternatives:

- API Gateway (REST/HTTP API):
  - Pros: managed API policies and auth integration.
  - Why not primary: this app already has its own api-gateway and service ingress pattern; ALB + ingress is usually simpler for containerized microservices.
- NLB:
  - Pros: very high throughput L4.
  - Why not primary: no native L7 path routing features.

Queue/event alternatives:

- EventBridge only:
  - Pros: rich routing/event integration.
  - Why not primary: SQS is simpler for worker-consumer durability and DLQ semantics.
- MSK (Kafka):
  - Pros: high-throughput streaming.
  - Why not primary: unnecessary operational complexity for current event volume and learning stage.

Observability alternatives:

- Self-managed Prometheus/Loki/Jaeger on EKS:
  - Pros: full control.
  - Why not primary: higher operational load versus managed services.

## 7. Suggested AWS Rollout Phases

1. Run services on EKS behind ALB; move UI static assets to S3 + CloudFront.
2. Migrate order DB to Aurora PostgreSQL Multi-AZ.
3. Replace in-memory queue with SQS + DLQ and add worker deployment.
4. Move cache/rate-limit state to ElastiCache Redis.
5. Add WAF rules and tighten API security policies.
6. Implement full telemetry (metrics, logs, traces) and SLO alerts.

## 8. Minimal Production Readiness Checklist

- Multi-AZ enabled for all critical tiers.
- Autoscaling configured for API and worker workloads.
- Backup and restore tested for database.
- DLQ replay process documented and tested.
- Runbook for dependency outage and partial failure scenarios.
- Load test baseline captured (p50, p95, p99 latency and error rate).
