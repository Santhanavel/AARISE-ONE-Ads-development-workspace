import http from "k6/http";
import { check, sleep } from "k6";

// Staged Load Test for Staging Environment (PostgreSQL 16 + Redis)
// Usage: k6 run -e BASE_URL=https://staging-ads.example.com scripts/load-test-k6.js
export const options = {
  stages: [
    { duration: "1m", target: 100 },   // Stage 1: 100 concurrent users
    { duration: "2m", target: 100 },
    { duration: "1m", target: 1000 },  // Stage 2: 1,000 concurrent users
    { duration: "2m", target: 1000 },
    // Stage 3 (10,000 concurrent users) — enable only after Stages 1 & 2 pass SLOs
    // { duration: "2m", target: 10000 },
    // { duration: "3m", target: 10000 },
    { duration: "1m", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<200"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:3000";

export default function () {
  const healthRes = http.get(`${BASE_URL}/api/v1/health`);
  check(healthRes, { "health 200": (r) => r.status === 200 });

  const deliveryPayload = JSON.stringify({
    publisherId: "33333333-3333-4333-8333-333333333333",
    propertyId: "44444444-4444-4444-8444-444444444444",
    adUnitId: "55555555-5555-4555-8555-555555555555",
    sdkVersion: "1.0.0",
    supportedFormats: ["native"],
    contextCategory: "education",
    countryCode: "IN",
    deviceClass: "desktop",
    placementContext: "student_dashboard",
    requestNonce: `k6-${__VU}-${__ITER}-${Date.now()}`,
    requestTimestamp: new Date().toISOString(),
  });

  const delRes = http.post(`${BASE_URL}/api/v1/delivery/requests`, deliveryPayload, {
    headers: { "Content-Type": "application/json" },
  });
  check(delRes, { "delivery 200": (r) => r.status === 200 });

  sleep(0.5);
}
