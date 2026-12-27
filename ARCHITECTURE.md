# Krikbuzz Live — System Architecture

## 1. Overview

Krikbuzz Live follows a client-server architecture with event-driven real-time communication.

The application consists of four major parts:

1. **Frontend:** React application responsible for the user interface and user interactions.
2. **Backend:** Node.js and Express application responsible for APIs, authentication, business logic, and real-time events.
3. **Database:** MongoDB Atlas for persistent storage.
4. **AI Services:** Google Gemini for match commentary and question answering, and Groq for chat moderation.

## 2. High-Level Architecture

```mermaid
flowchart TB
    U[Fans and Admins]
    FE[React Frontend]
    API[Express REST API]
    RT[Socket.IO and Native WebSocket]
    SIM[Cricket Simulator]
    AI[Google Gemini]
    MOD[Groq Moderation]
    DB[(MongoDB Atlas)]

    U --> FE
    FE --> API
    FE <-->|Live events| RT
    API <--> DB
    SIM --> DB
    SIM --> RT
    SIM --> AI
    AI --> DB
    API --> MOD
    API --> AI
```

## 3. Frontend Architecture

The frontend is built using React, Vite, and Tailwind CSS.

### Main responsibilities

- User registration and login.
- Displaying live match information.
- Rendering ball-by-ball updates.
- Managing prediction submissions.
- Displaying leaderboard information.
- Supporting real-time fan chat.
- Providing the Ask the Match interface.
- Displaying admin simulator controls.

### Frontend communication

The frontend communicates with the backend through:

| Communication | Purpose |
|---|---|
| HTTP REST API | Authentication, match data, predictions, chat, and Ask the Match |
| Socket.IO | Real-time match and application events |
| Native WebSocket | Direct WebSocket connection for the `/ws` endpoint |

The API and socket origins are configured through frontend environment variables.

## 4. Backend Architecture

The backend uses Node.js, Express, MongoDB, and Socket.IO.

### Responsibilities

- Handle API requests.
- Authenticate users.
- Enforce user roles and permissions.
- Store match and delivery information.
- Run the cricket simulator.
- Broadcast real-time updates.
- Process predictions and calculate scores.
- Moderate fan chat.
- Generate AI commentary and match answers.

### Request lifecycle

1. The frontend sends an API request.
2. Express receives the request.
3. Authentication middleware verifies the JWT where required.
4. Authorization middleware checks permissions where required.
5. The controller executes the business logic.
6. Mongoose interacts with MongoDB when necessary.
7. The backend returns a JSON response.

## 5. Database Architecture

MongoDB Atlas is used as the persistent database.

Mongoose provides schema definitions and database interaction.

The main data entities include:

- **User:** Stores registered user information and roles.
- **Match:** Stores match information and current match state.
- **Ball:** Stores individual deliveries and their sequence numbers.
- **Prediction:** Stores user predictions and their scoring status.
- **Chat:** Stores fan messages and moderation-related information.

The exact schema fields and indexes should be understood from the corresponding Mongoose models.

### Delivery sequence

Each delivery has a monotonically increasing `seq` value within its match cycle.

This sequence helps the application:

- Maintain delivery order.
- Identify missed deliveries.
- Retrieve deliveries after a known sequence.
- Reconstruct the match feed after reconnection.

## 6. REST API Architecture

The backend exposes REST endpoints under `/api`.

### Main API groups

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Backend health check |
| `POST /api/auth/signup` | Register a user |
| `POST /api/auth/login` | Authenticate a user |
| `GET /api/matches` | Retrieve available matches |
| `GET /api/matches/:id/balls?since=:seq` | Retrieve deliveries after a sequence number |
| `POST /api/matches/:id/simulate` | Admin-only simulator action |

Additional match routes support predictions, leaderboard, chat, and Ask the Match.

### Authentication

Authentication uses JSON Web Tokens.

After successful login or registration, the backend returns a token and user information.

Protected requests include the JWT in the Authorization header:

```http
Authorization: Bearer YOUR_JWT_TOKEN
```

The backend validates the token before allowing access to protected operations.

## 7. Real-Time Communication

Krikbuzz Live uses Socket.IO and native WebSocket communication through the `/ws` endpoint.

The backend distinguishes Socket.IO Engine.IO requests from native WebSocket requests.

### Live delivery event

When a new delivery is generated:

1. The simulator creates the delivery.
2. The delivery is saved in MongoDB.
3. The backend broadcasts the ball event.
4. Connected clients receive the event.
5. The frontend updates the scoreboard and ball feed.

A ball event includes an increasing sequence number.

Example conceptual event:

```json
{
  "type": "ball",
  "seq": 123,
  "runs": 4
}
```

The actual event payload contains additional delivery information.

## 8. Cricket Simulator

The simulator generates an always-live demo match.

It produces deliveries using predefined probability-based outcomes, including runs, wickets, wides, and no-balls.

### Simulator lifecycle

- Starts when the backend initializes successfully.
- Generates deliveries at regular intervals.
- Persists delivery information.
- Updates the match state.
- Broadcasts new deliveries.
- Supports administrative start and stop controls.
- Uses demo cycles to isolate repeated match runs.

The simulator uses a self-scheduling mechanism so that it can be stopped without leaving an unwanted repeating timer active.

## 9. Scoreboard Calculation

The scoreboard is updated using delivery information.

Important concepts:

- Runs: Total runs scored.
- Wickets: Number of wickets lost.
- Overs: Legal deliveries completed.
- Run rate: Total runs divided by overs completed.

Wides and no-balls are treated as illegal deliveries and do not increase the legal-ball count.

The frontend uses the latest match state and delivery events to display live information.

## 10. Reconnection and Missed-Ball Recovery

Real-time connections can disconnect because of network interruptions.

Krikbuzz Live includes a replay mechanism to recover missed deliveries.

### Reconnection flow

1. The client reconnects with its last known sequence number.
2. The backend retrieves deliveries after that sequence.
3. A replay begins.
4. New live events are buffered during replay.
5. Historical deliveries are delivered in sequence order.
6. Buffered live events are flushed after replay.
7. Normal live updates continue.

### Why this matters

Without replay, a user might miss deliveries while disconnected.

Sequence-based recovery ensures that the client can catch up without relying only on the latest scoreboard snapshot.

The replay mechanism also accounts for demo-cycle resets so that stale replay data does not overwrite a newer match cycle.

## 11. AI Commentary

Google Gemini generates short commentary for deliveries.

### Processing flow

1. A delivery is generated and persisted.
2. The simulator broadcasts the delivery immediately.
3. AI commentary generation runs asynchronously.
4. The generated commentary is associated with the corresponding delivery.
5. The frontend updates the relevant historical delivery.

### Non-blocking design

AI generation is not allowed to delay the delivery broadcast.

If AI generation fails or takes too long, fallback commentary is used.

Late commentary is associated with its original delivery rather than replacing commentary for the latest ball.

## 12. Ask the Match

Ask the Match provides a natural-language interface for match-related questions.

### Processing flow

1. The user submits a question.
2. The backend retrieves relevant stored match information.
3. The information is supplied as context to Gemini.
4. Gemini generates an answer.
5. The answer is returned to the frontend.

The assistant is instructed to answer using available match information and avoid inventing unavailable statistics.

## 13. Prediction System

Users predict the runs scored in the upcoming over.

### Prediction buckets

| Bucket | Predicted runs |
|---|---|
| `0-5` | 0 to 5 |
| `6-10` | 6 to 10 |
| `11+` | 11 or more |

### Prediction lifecycle

1. A user selects a prediction.
2. The backend validates the innings and over.
3. The prediction is saved.
4. Only one prediction per user per innings and over is allowed.
5. Predictions lock when the over starts.
6. After the over is completed, the actual runs are calculated.
7. Predictions are scored.
8. The leaderboard is updated.

### Scoring

| Result | Points |
|---|---:|
| Exact bucket | 10 |
| Adjacent bucket | 3 |
| Incorrect bucket | 0 |

Prediction records are associated with the relevant demo cycle to avoid mixing results across repeated simulator cycles.

## 14. Fan Chat and Moderation

Fan chat supports real-time communication between users.

### Processing flow

1. A user submits a message.
2. The backend authenticates the user.
3. Rate limiting is applied.
4. Groq moderation checks the message.
5. Disallowed messages are rejected.
6. Approved messages are stored.
7. The message is broadcast to connected users.

The current rate limit is five messages per ten seconds.

Moderation failures are handled without silently bypassing moderation.

## 15. Security Architecture

The application includes:

- Password hashing using bcryptjs.
- JWT authentication.
- Server-side authorization.
- Admin-only simulator controls.
- CORS origin restrictions.
- Environment-based API credentials.
- Chat rate limiting.
- AI-based chat moderation.

Sensitive environment variables must never be exposed in frontend code or committed to GitHub.

## 16. Deployment Architecture

The production deployment uses three services.

```mermaid
flowchart TB
    B[User Browser]
    V[Vercel - React Frontend]
    R[Render - Node.js Backend]
    M[(MongoDB Atlas)]
    G[Google Gemini]
    Q[Groq]

    B --> V
    V -->|REST and WebSocket| R
    R <--> M
    R <--> G
    R <--> Q
```

### Production services

| Service | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | MongoDB Atlas |
| AI commentary and Q&A | Google Gemini |
| Chat moderation | Groq |

The frontend uses `VITE_API_URL` and `VITE_SOCKET_URL` to connect to the backend.

The backend uses `FRONTEND_URL` and `CORS_ORIGINS` to configure allowed frontend origins.

## 17. Design Decisions

### Why Socket.IO and WebSocket?

Real-time communication is essential for delivering match events without requiring continuous HTTP polling.

### Why MongoDB?

MongoDB provides flexible document storage for match information, deliveries, users, predictions, and chat messages.

### Why asynchronous AI commentary?

AI generation can take longer than a normal database operation. Running it asynchronously keeps live match updates responsive.

### Why sequence-based replay?

Sequence numbers provide a reliable way to identify which deliveries a client has already received and which deliveries it still needs.

### Why server-side prediction validation?

Predictions must be validated and scored on the backend so users cannot manipulate their own results through frontend changes.

## 18. Future Improvements

Potential future improvements include:

- Redis Pub/Sub for distributing events across multiple backend instances.
- Horizontal backend scaling.
- Progressive Web App support.
- Push notifications for wickets and important match events.
- AI-generated innings summaries and highlights.
- Voice-based Ask the Match.

These are future enhancements, not claims about the current deployment.

---

**Krikbuzz Live — Bringing live cricket, AI, and fan engagement together.**