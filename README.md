# 🏏 Krikbuzz Live

**A Real-Time, AI-Powered Cricket Match Centre**

Krikbuzz Live is a mobile-first cricket match platform that brings live match updates, ball-by-ball commentary, AI-powered match insights, fan predictions, live leaderboards, and interactive fan chat into one connected experience.

The platform uses a real-time event-driven architecture to deliver cricket updates to connected users, while AI integrations make the experience more engaging and interactive.

## 🚀 Key Features

### 1. Live Cricket Scoreboard
- Live runs, wickets, overs, and run rate.
- Automatic ball-by-ball score updates.
- Real-time match status.

### 2. Ball-by-Ball Feed
- Chronological delivery history.
- Runs, wickets, extras, and delivery details.
- Live updates without manually refreshing the page.

### 3. AI Commentary
- AI-generated commentary for match deliveries.
- Asynchronous generation to avoid delaying live match updates.
- Fallback commentary when AI generation is unavailable.

### 4. Match Predictions
- Predict the total runs in the upcoming over.
- Three prediction buckets: `0-5`, `6-10`, and `11+`.
- Predictions lock when the over begins.
- One prediction per user per innings and over.
- Scoring:
  - 10 points for an exact prediction.
  - 3 points for an adjacent prediction.
  - 0 points otherwise.

### 5. Live Leaderboard
- Tracks prediction scores.
- Displays user rankings based on accumulated points.

### 6. Fan Chat
- Real-time messaging.
- AI-powered content moderation.
- Rate limiting of 5 messages per 10 seconds.
- Blocked messages return an appropriate error response.

### 7. Ask the Match
- Ask questions about the ongoing match.
- AI-generated answers based on available match data.
- Designed to avoid inventing unavailable match statistics.

### 8. Admin Controls
- Admin-only simulator controls.
- Start, stop, and monitor the demo match simulator.
- Server-side authorization.

### 9. Reconnection Support
- Replays missed deliveries when a user reconnects.
- Maintains delivery sequence ordering.
- Buffers live events during replay to avoid missing updates.

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Node.js, Express |
| Database | MongoDB Atlas, Mongoose |
| Real-time communication | Socket.IO, WebSocket |
| Authentication | JWT, bcryptjs |
| AI Commentary and Q&A | Google Gemini |
| Chat Moderation | Groq |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |

## 📁 Project Structure

```text
Krikbuzz-live/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── config/
│   │   ├── services/
│   │   ├── pages/
│   │   └── ...
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── package.json
│   └── server.js
│
├── README.md
└── ARCHITECTURE.md
```

*Note: The directory tree is a high-level overview. Refer to the actual repository for the complete structure.*

## ⚙️ Local Setup

### Prerequisites

- Node.js
- npm
- MongoDB Atlas account or MongoDB instance
- Google Gemini API key
- Groq API key

### 1. Clone the repository

```bash
git clone https://github.com/SwapnaliSatapathy/Krikbuzz-live.git
cd Krikbuzz-live
```

### 2. Configure the backend

```bash
cd backend
npm install
```

Create a `.env` file inside `backend/`:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key
FRONTEND_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173
```

Start the backend:

```bash
npm run dev
```

### 3. Configure the frontend

Open another terminal:

```bash
cd frontend
npm install
```

Create a `.env` file inside `frontend/`:

```env
VITE_API_URL=http://localhost:5000
VITE_SOCKET_URL=http://localhost:5000
```

Start the frontend:

```bash
npm run dev
```

Open the local Vite URL displayed in your terminal, usually:

`http://localhost:5173`

## 🌐 Production Deployment

| Component | Deployment |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | MongoDB Atlas |

**Backend URL:** https://krikbuzz-live-i59y.onrender.com

The frontend uses environment variables to communicate with the deployed backend.

Production frontend environment variables:

```env
VITE_API_URL=https://krikbuzz-live-i59y.onrender.com
VITE_SOCKET_URL=https://krikbuzz-live-i59y.onrender.com
```

Backend CORS configuration must allow the deployed Vercel frontend origin.

## 🔐 Security

- Password hashing using bcryptjs.
- JWT-based authentication.
- Server-side role verification for admin operations.
- Chat moderation and rate limiting.
- Environment variables for sensitive credentials.
- CORS restrictions for approved frontend origins.

Never commit `.env` files or API keys to GitHub.

## 🔮 Future Enhancements

- Redis Pub/Sub for multi-instance real-time event distribution.
- Progressive Web App support.
- Push notifications for important match events.
- AI-generated innings summaries and highlights.
- Voice-based Ask the Match interaction.
- Additional scaling and performance optimizations.

## 👩‍💻 Project

**Krikbuzz Live** — Real-Time AI Cricket Experience

GitHub: https://github.com/SwapnaliSatapathy/Krikbuzz-live