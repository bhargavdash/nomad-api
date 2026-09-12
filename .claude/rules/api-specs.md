---
paths:
  - 'src/routes/**'
  - 'src/services/**'
---

# Nomad API — Endpoint Specifications

## All Endpoints

| Method | Path | Auth | Request Body | Response | Status |
|--------|------|------|-------------|----------|--------|
| `GET` | `/health` | No | — | `{ status, timestamp }` | 200 |
| `GET` | `/api/v1/auth/me` | Yes | — | `{ profile }` | 200/404 |
| `GET` | `/api/v1/profile` | Yes | — | `{ profile }` | 200/404 |
| `PATCH` | `/api/v1/profile` | Yes | `{ display_name?, avatar_url? }` | `{ profile }` | 200/404 |
| `POST` | `/api/v1/trips` | Yes | `CreateTripBody` (see below) | `{ trip, research_job }` | 201 |
| `GET` | `/api/v1/trips` | Yes | `?status=` query param | `{ trips }` | 200 |
| `GET` | `/api/v1/trips/:id` | Yes | — | `{ trip }` | 200/404 |
| `GET` | `/api/v1/trips/:id/full` | Yes | — | `{ trip, days[] }` | 200/404 |
| `PATCH` | `/api/v1/trips/:id` | Yes | `{ status?, emoji? }` | `{ trip }` | 200/404 |
| `DELETE` | `/api/v1/trips/:id` | Yes | — | `{ deleted: true }` | 200/404 |
| `GET` | `/api/v1/trips/:id/research` | Yes | — | `ResearchJobResponse` | 200/404 |
| `POST` | `/api/v1/trips/:id/refine` | Yes | `{ instruction }` | `{ accepted, trip_id, mode }` | 202/400/409 |
| `GET` | `/api/v1/trips/:id/members` | Yes | — | `{ members }` | 200/404 |
| `POST` | `/api/v1/trips/:id/members` | Yes | `{ name }` | `{ member }` | 201/404 |
| `DELETE` | `/api/v1/trips/:id/members/:mid` | Yes | — | `{ deleted: true }` | 200/404 |
| `GET` | `/api/v1/trips/:id/expenses` | Yes | — | `{ expenses }` | 200/404 |
| `POST` | `/api/v1/trips/:id/expenses` | Yes | `{ paid_by_id, amount, description, split_member_ids }` | `{ expense }` | 201/400/404 |
| `DELETE` | `/api/v1/trips/:id/expenses/:eid` | Yes | — | `{ deleted: true }` | 200/404 |
| `GET` | `/api/v1/trips/:id/settle` | Yes | — | `{ currency, balances, transfers }` | 200/404 |
| `GET` | `/api/v1/public/trips/:id/full` | No | — | `{ trip, days[] }` (no `userId`) | 200/404 |
| `GET` | `/api/v1/trending` | No | — | `{ destinations }` | 200 |
| `GET` | `/api/v1/insights` | No | — | `{ insights }` | 200 |

## Request Schemas

### RefineBody (POST /trips/:id/refine)
```typescript
{
  instruction: string;  // required, 1–2000 chars
}
```
Only allowed when `trip.status === 'ready'` and no research/refine job is in flight.
Resets the existing research job so `GET /trips/:id/research` can be polled.
Does not change `trip.status` (itinerary stays visible).

### CreateTripBody (POST /trips)
```typescript
{
  destination: string;            // required, min 1 char
  date_from?: string | null;      // ISO date
  date_to?: string | null;        // ISO date
  duration_days?: number;
  travelers?: '1' | '2' | '3+' | 'large';
  vibes?: string[];               // e.g. ['Photo spots', 'Street food']
  accommodation?: 'Hostel' | 'Budget Hotel' | 'Luxury Hotel' | 'Airbnb / Homestay';
  pace?: 'Slow & Soulful' | 'Balanced' | 'Action-Packed';
  budget?: '$' | '$$' | '$$$' | '$$$$';
  preferences?: string;           // free-text
  women_solo_traveller?: boolean; // FI-8 — personalization signal, default false
}
```

## Response Shapes

### ResearchJobResponse (GET /trips/:id/research)
```typescript
{
  status: 'pending' | 'researching' | 'building' | 'completed' | 'failed';
  phase: number;             // 0-5
  progress: number;          // 0-100
  message: string;           // e.g. "SCANNING YOUTUBE VLOGS..."
  stats: { places: number; tips: number; photoStops: number };
  discoveries: Array<{
    id: string;
    title: string;
    body: string;
    tags: string[];
    source: 'youtube' | 'reddit' | 'blog' | 'maps';
  }>;
}
```

### TripFull (GET /trips/:id/full)
```typescript
{
  trip: { id, destination, status, statsPlaces, statsTips, statsPhotoStops, emoji, ... };
  days: Array<{
    id, dayNumber, city, title, description, highlights, stopCount,
    stops: Array<{
      id, sortOrder, time, ampm, duration, name, description, source, tags, locked
    }>
  }>;
}
```

## Auth Flow

1. Client sends `Authorization: Bearer <supabase_jwt>` header
2. `authMiddleware` verifies JWT using `SUPABASE_JWT_SECRET`
3. Extracts `userId` from `payload.sub`, attaches to `req.userId`
4. Returns 401 if missing or invalid

## Error Format

All errors follow: `{ error: "Human-readable message" }`
