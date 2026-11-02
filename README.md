# SafeFlow

SafeFlow is a React and TypeScript crowd-monitoring dashboard for analyzing multiple webcam, video-file, and RTSP camera feeds. Each camera has an independent detection pipeline, risk state, status, and alert history.

## Features

- Multi-camera monitoring with automatic or fixed 1x1, 2x2, and 3x3 layouts.
- Webcam, uploaded video, and RTSP sources.
- Per-camera person detection, bounding boxes, heatmaps, crowd metrics, and risk classification.
- Focused single-camera view with the full analysis dashboard.
- Independent camera errors and lifecycle cleanup.
- TensorFlow.js COCO-SSD detection using the faster `lite_mobilenet_v2` model.
- WebGL inference when available, with a CPU fallback for devices without WebGL.
- Round-robin multi-camera scheduling to avoid running all detector passes at once.
- Per-camera risk-transition alerts with:
  - five-second sustain requirement
  - two-minute cooldown per camera and risk level
  - in-app toast and notification history
  - optional server-side SMTP email
- One RTSP WebSocket relay on port `9999`, with camera-specific channel routing.

## Technology

- React 19
- TypeScript with strict checking
- Vite
- TailwindCSS
- React Context for camera and notification state
- TensorFlow.js and COCO-SSD
- Express
- WebSocket (`ws`)
- FFmpeg for RTSP-to-MPEG-1 conversion
- Nodemailer for optional email alerts

## Project structure

```text
.
├── App.tsx
├── types.ts
├── context/
│   └── CameraManager.tsx
├── components/
│   ├── AddCameraModal.tsx
│   ├── AnalysisDashboard.tsx
│   ├── CameraCell.tsx
│   ├── NotificationCenter.tsx
│   ├── NotificationSettings.tsx
│   └── RTSPPlayer.tsx
├── services/
│   └── cvService.ts
└── server/
    └── index.js
```

## Requirements

- Node.js 18 or newer.
- A modern browser with camera permissions.
- WebGL is recommended for responsive TensorFlow.js inference. The application falls back to CPU inference when WebGL is unavailable, but CPU inference is substantially slower.
- FFmpeg is installed through `@ffmpeg-installer/ffmpeg` for the supported platform.

## Installation

Install frontend dependencies:

```powershell
npm install
```

Install backend dependencies:

```powershell
cd server
npm install
cd ..
```

## Run the application

Start the frontend in one terminal:

```powershell
npm run dev
```

Open the URL printed by Vite, normally:

```text
http://localhost:5173
```

Start the Express and RTSP backend in a second terminal:

```powershell
cd server
node index.js
```

The backend uses:

```text
HTTP API:          http://localhost:3001
WebSocket relay:   ws://localhost:9999
```

The backend is required for RTSP feeds and email delivery. Webcam and uploaded-file feeds can be used without starting the backend.

## Adding cameras

1. Select **Add camera**.
2. Enter an optional name. Cameras are automatically numbered as `Camera 1`, `Camera 2`, and so on; custom names appear as `Camera 1: Entrance`.
3. Choose **Webcam**, **Video file**, or **RTSP stream**.
4. For RTSP, enter a URL such as `rtsp://192.168.1.100/stream`.
5. Click a grid cell to open its focused dashboard.

RTSP streams are started with `POST /start-stream` and use the camera ID as a WebSocket channel:

```text
ws://localhost:9999/?cameraId=<camera-id>
```

Stopping or disconnecting a camera only tears down that camera's FFmpeg process.

## Detection and risk behavior

The detector preserves the existing crowd-analysis logic:

- COCO-SSD score threshold: `0.25`
- Maximum detections: `100`
- Only `person` detections are retained.
- Individual boxes covering 30% or more of the frame are discarded as likely false positives.
- Risk smoothing uses the latest 15 results for each camera.
- Current risk thresholds in `services/cvService.ts`:
  - `RISK`: at least 6 people and density above `0.2`
  - `STAMPEDE`: more than 15 people and density above `0.4`

The detection scheduler interleaves cameras. On CPU fallback, frames are reduced to a maximum inference dimension of 320 pixels to preserve UI responsiveness while keeping overlay coordinates normalized to the displayed feed.

## Notifications and email

Alerts are generated only for these risk escalations:

- `SAFE -> RISK`
- `RISK -> STAMPEDE`
- `SAFE -> STAMPEDE`

The escalated level must remain stable for five seconds before delivery. After delivery, the same camera and risk level are suppressed for two minutes. De-escalations do not send alerts.

The notification settings panel controls in-app and email notifications. Runtime recipient settings are stored in browser `localStorage`.

Email delivery is server-side through `POST /api/notify`. SMTP credentials must never be entered into the browser.

Set these variables in the environment used to start the backend:

```powershell
$env:SMTP_HOST="smtp.example.com"
$env:SMTP_PORT="587"
$env:SMTP_USER="smtp-user"
$env:SMTP_PASS="smtp-app-password"
$env:SMTP_FROM="alerts@example.com"
$env:ALERT_EMAIL_TO="recipient@example.com"
node index.js
```

If SMTP is not configured, the backend logs a warning and safely skips email delivery. The notification endpoint currently has no authentication; it must be protected before exposing port `3001` outside a trusted network.

## Validation

```powershell
npx tsc --noEmit --strict
npm run build
node --check server/index.js
```

## Known limitations

- Browser CPU inference is much slower than WebGL inference.
- Many simultaneous video, canvas, and TensorFlow.js resources can hit browser WebGL context limits.
- Detection is interleaved across cameras rather than running a separate GPU model instance per camera.
- Crowd velocity and flow values are currently simulated; multi-frame identity tracking is not implemented.
- Session notifications are held in memory and are not persisted.
- The backend notification endpoint has no authentication yet.
