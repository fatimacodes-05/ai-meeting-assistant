# 🤖 AI Meeting Avatar

An AI-powered avatar that joins your Zoom, Google Meet, or Microsoft Teams meeting and interacts with participants in real-time using speech. It answers questions about company HR policies, fetches live date/time, and can browse the web — all while appearing as a HeyGen video avatar inside the call.

---

## 📋 Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Project Structure](#project-structure)
- [Setup & Installation](#setup--installation)
- [Running the Project](#running-the-project)
- [Ingesting Documents](#ingesting-documents-hr-policies)
- [Sending the Bot to a Meeting](#sending-the-bot-to-a-meeting)
- [What to Ask the Bot](#what-to-ask-the-bot)
- [Environment Variables Reference](#environment-variables-reference)

---

## Overview

This project builds an AI assistant that physically joins your video meetings as a bot participant. It listens to participants via microphone, transcribes their speech in real-time, routes the question to an AI backend with three specialized tools, and has a HeyGen avatar speak the answer back — all automatically.

---

## Architecture

```
Zoom / Google Meet / Teams
        │
        ▼
  Recall.ai Bot ──────────────────────────────────────┐
  (joins meeting, captures audio, renders avatar)      │
        │                                              ▼
        ▼                                    HeyGen Avatar Webpage
 Node.js API Server (port 4000)              (served via Ngrok → port 5173)
        │
        ▼
 AssemblyAI WebSocket (Real-time Speech-to-Text)
        │
        ▼ (final transcript)
 FastAPI RAG Service (port 8001)
        │
        ├─► Tool 1: search_knowledge_base()  → ChromaDB + Gemini Embeddings
        ├─► Tool 2: get_current_datetime()   → System Clock
        └─► Tool 3: google_search()          → Live Web Search
        │
        ▼
 Gemini 2.5 Flash (generates spoken answer)
        │
        ▼
 HeyGen Avatar speaks the answer back in the meeting
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Meeting Bot | [Recall.ai](https://recall.ai) |
| Avatar Video | [HeyGen Live Avatar SDK](https://www.heygen.com) |
| Frontend | React + Vite + TypeScript + TailwindCSS |
| Node.js Backend | TypeScript (`tsx`) |
| Speech-to-Text | [AssemblyAI Streaming API](https://www.assemblyai.com) |
| RAG Backend | Python + FastAPI + Uvicorn |
| Vector Database | [ChromaDB](https://www.trychroma.com) |
| Embeddings | Gemini `gemini-embedding-001` |
| LLM | Gemini `gemini-2.5-flash` (with function calling) |
| Tunneling | [Ngrok](https://ngrok.com) |
| PDF Parsing | PyPDF + LangChain Text Splitters |

---

## Prerequisites

Make sure you have accounts and API keys for all of the following before starting:

- **Node.js** v18+ and **npm**
- **Python** 3.10+
- **Ngrok** — account with a static domain ([sign up free](https://ngrok.com))
- **Recall.ai** — API key ([sign up](https://recall.ai))
- **HeyGen** — Avatar ID, Voice ID, Context ID, and API Key ([sign up](https://heygen.com))
- **AssemblyAI** — API key ([sign up](https://www.assemblyai.com))
- **Google Gemini** — API key ([get one here](https://aistudio.google.com/apikey))

---

## Project Structure

```
ai-meeting-assistant/
│
├── bot_output_media_heygen_avatar/   # Node.js + React Avatar App
│   ├── src/
│   │   ├── api/
│   │   │   ├── index.ts              # HTTP server (port 4000)
│   │   │   ├── websocket_handler.ts  # AssemblyAI STT + RAG routing
│   │   │   └── config/env.ts
│   │   └── client/                   # React Frontend (HeyGen avatar UI)
│   │       ├── App.tsx
│   │       ├── contexts/LiveAvatarContext.tsx
│   │       └── hooks/
│   ├── .env.sample                   # ← Copy this to .env and fill in your keys
│   ├── run.sh                        # Script to send bot into a meeting
│   ├── package.json
│   └── vite.config.ts
│
└── rag_service/                      # Python FastAPI RAG Backend
    ├── main.py                       # FastAPI app (port 8001)
    ├── generation.py                 # Gemini LLM + Tool Calling logic
    ├── retrieval.py                  # ChromaDB query + Gemini embeddings
    ├── ingestion.py                  # PDF ingestion pipeline
    ├── requirements.txt
    └── .env.sample                   # ← Copy this to .env and fill in your key
```

---

## Setup & Installation

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/ai-meeting-assistant.git
cd ai-meeting-assistant
```

### 2. Set Up the RAG Service (Python Backend)

```bash
cd rag_service

# Create and activate a virtual environment
python3 -m venv env
source env/bin/activate        # On Windows: env\Scripts\activate

# Install all Python dependencies
pip install -r requirements.txt

# Create your environment file from the sample
cp .env.sample .env
```

Now open `rag_service/.env` and add your Gemini API key:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

### 3. Set Up the Avatar App (Node.js)

```bash
cd ../bot_output_media_heygen_avatar

# Install Node.js dependencies
npm install

# Create your environment file from the sample
cp .env.sample .env
```

Now open `bot_output_media_heygen_avatar/.env` and fill in all your credentials:

```env
HEYGEN_AVATAR_ID=your_heygen_avatar_id
HEYGEN_AVATAR_VOICE_ID=your_heygen_voice_id
HEYGEN_AVATAR_CONTEXT_ID=your_heygen_context_id
HEYGEN_AVATAR_API_KEY=your_heygen_api_key

MEETING_URL=https://zoom.us/j/YOUR_MEETING_ID?pwd=YOUR_PASSWORD
RECALL_API_KEY=your_recall_api_key
RECALL_REGION=us-west-2

NGROK_DOMAIN=your-domain.ngrok-free.app
ASSEMBLYAI_API_KEY=your_assemblyai_api_key
RAG_SERVICE_URL=http://localhost:8001
```

### 4. Set Up Ngrok

Create a free static domain at [dashboard.ngrok.com/domains](https://dashboard.ngrok.com/domains), then authenticate:

```bash
ngrok config add-authtoken YOUR_NGROK_AUTH_TOKEN
```

---

## Running the Project

Open **3 separate terminals** and run one command in each:

**Terminal 1 — Python RAG Service:**
```bash
cd rag_service
source env/bin/activate
uvicorn main:app --host 0.0.0.0 --port 8001 --reload
```

**Terminal 2 — Avatar App (React + Node.js):**
```bash
cd bot_output_media_heygen_avatar
npm run dev
```

**Terminal 3 — Ngrok Tunnel:**
```bash
ngrok http --url=your-domain.ngrok-free.app 5173
```

Wait until all three are running before proceeding.

---

## Ingesting Documents (HR Policies)

The bot needs your company PDF documents loaded into its knowledge base before it can answer questions about them. Run this command for **each PDF** you want to add:

```bash
curl -X POST "http://localhost:8001/ingest" \
  -H "Content-Type: multipart/form-data" \
  -F "file=@/path/to/your/document.pdf"
```

You will see `{"status":"success","message":"Successfully ingested ..."}` when done.

> **Note:** The database is stored in `rag_service/chroma_db/` on your local machine. You need to re-ingest PDFs every time you delete this folder or set up on a new machine.

---

## Sending the Bot to a Meeting

Once all three services are running and your PDFs are ingested:

1. Update `MEETING_URL` in your `.env` file with the current Zoom/Meet link.
2. Run:

```bash
cd bot_output_media_heygen_avatar
./run.sh
```

The Recall.ai bot will join the meeting and the HeyGen avatar will appear as a video participant. Admit it from the waiting room if prompted.

---

## What to Ask the Bot

The avatar automatically picks the right tool based on your question:

| What You Ask | Tool Used |
|---|---|
| *"What is the company leave policy?"* | 📄 RAG — searches your uploaded PDFs |
| *"How many casual leaves do we get?"* | 📄 RAG — searches your uploaded PDFs |
| *"What is today's date and time?"* | 🕐 System Clock |
| *"What is the weather in Lahore today?"* | 🌐 Live Google Web Search |
| *"What is the latest news?"* | 🌐 Live Google Web Search |

---

## Environment Variables Reference

### `bot_output_media_heygen_avatar/.env`

| Variable | Description |
|---|---|
| `HEYGEN_AVATAR_ID` | Your HeyGen avatar's unique ID |
| `HEYGEN_AVATAR_VOICE_ID` | HeyGen voice ID for the avatar |
| `HEYGEN_AVATAR_CONTEXT_ID` | HeyGen context/persona ID |
| `HEYGEN_AVATAR_API_KEY` | HeyGen API key |
| `MEETING_URL` | Full Zoom/Meet/Teams meeting URL |
| `RECALL_API_KEY` | Recall.ai API key |
| `RECALL_REGION` | Recall.ai region (`us-west-2`, `us-east-1`, etc.) |
| `NGROK_DOMAIN` | Your static ngrok domain |
| `ASSEMBLYAI_API_KEY` | AssemblyAI API key for speech-to-text |
| `RAG_SERVICE_URL` | URL of the RAG service (default: `http://localhost:8001`) |

### `rag_service/.env`

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Google Gemini API key for embeddings and LLM generation |

---

## ⚠️ Important Notes

- **Never commit `.env` files** — they contain secret API keys and are excluded by `.gitignore`.
- The `chroma_db/` vector database is local only. After cloning on a new machine, you must re-ingest your PDFs.
- The `run.sh` script reads `MEETING_URL` from your `.env`. Update it before each demo session.
