const express = require('express');
const cors = require('cors');
const Stream = require('node-rtsp-stream');
const http = require('http');
const ffmpeg = require('@ffmpeg-installer/ffmpeg');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = 3001;
const WS_PORT = 9999;

let currentStream = null;

app.post('/start-stream', (req, res) => {
    const { rtspUrl } = req.body;
    
    if (!rtspUrl) {
        return res.status(400).json({ error: 'RTSP URL is required' });
    }

    if (currentStream) {
        currentStream.stop();
        currentStream = null;
    }

    try {
        currentStream = new Stream({
            name: 'rtsp-stream',
            streamUrl: rtspUrl,
            wsPort: WS_PORT,
            ffmpegPath: ffmpeg.path,
            ffmpegOptions: {
                '-stats': '',
                '-r': 30, // frame rate
                '-q:v': 2, // video quality
            }
        });
        
        res.json({ message: 'Stream started successfully', wsPort: WS_PORT });
    } catch (err) {
        console.error('Error starting stream:', err);
        res.status(500).json({ error: 'Failed to start stream' });
    }
});

app.post('/stop-stream', (req, res) => {
    if (currentStream) {
        currentStream.stop();
        currentStream = null;
    }
    res.json({ message: 'Stream stopped' });
});

app.listen(PORT, () => {
    console.log(`RTSP Proxy API listening on port ${PORT}`);
    console.log(`WebSocket server will be running on port ${WS_PORT} when stream starts`);
});
