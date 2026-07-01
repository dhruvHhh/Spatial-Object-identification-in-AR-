# 🌐 AR Vision Assistant

Point your phone camera at any real-world object → AI detects it → tap to place an AR label directly on it in the real world.

Built with **React + Three.js + WebXR** (frontend) and **FastAPI + YOLOv11** (backend).

---

## Architecture

```
ar-vision-assistant/
├── frontend/   React + Vite + Three.js + WebXR
└── backend/    FastAPI + Ultralytics YOLO
```

The Vite dev server proxies `/api/*` → `http://localhost:8000` so no CORS headers are needed during local development.

---

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | ≥ 18 |
| Python | ≥ 3.10 |
| Android Chrome | ≥ 113 (for WebXR AR + hit-testing) |
| ARCore-supported device | Required for hit-testing |

---

## Getting Started

### 1 – Clone

```bash
git clone https://github.com/<your-username>/ar-vision-assistant.git
cd ar-vision-assistant
```

### 2 – Backend

```bash
cd backend

# Create and activate a virtual environment
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Download the YOLO model weight (not committed to git – ~110 MB)
# Place yolo11x.pt in the backend/ directory.
# You can download it from: https://github.com/ultralytics/assets/releases

# Copy the env template and edit as needed
cp ../.env.example .env

# Start the server
uvicorn app.main:app --reload --port 8000
```

### 3 – Frontend

```bash
cd frontend
npm install
npm run dev -- --host
```

Open `http://<your-local-IP>:5173` on your Android phone (must be on the same network).  
WebXR requires either **HTTPS** or **localhost**; use [ngrok](https://ngrok.com/) to expose a secure tunnel if needed.

```bash
ngrok http 5173
```

---

## Usage

1. Tap **Scan Scene** and photograph any object.
2. The AI lists detected objects with confidence scores.
3. Tap the object you want to label, then tap **Enter AR**.
4. Move the camera slowly over a flat surface until the **white reticle ring** appears — this means ARCore has detected the surface.
5. Tap the real object — the AR label is placed at the exact surface point.

---

## Environment Variables

Copy `.env.example` → `.env` and fill in:

| Variable | Description | Default |
|---|---|---|
| `BACKEND_CORS_ORIGIN` | Allowed origin for the FastAPI CORS middleware | `http://localhost:5173` |

---

## Model Weights

`yolo11x.pt` is **not tracked in git** (110 MB). Download it from the [Ultralytics releases page](https://github.com/ultralytics/assets/releases) and place it at `backend/yolo11x.pt`.

---

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend framework | React 19 + TypeScript |
| Build tool | Vite 8 |
| 3D / AR rendering | Three.js + WebXR Device API |
| Styling | Tailwind CSS 4 |
| Backend framework | FastAPI |
| Object detection | Ultralytics YOLOv11x |
| Image processing | Pillow |

---

## License

MIT
