import React, { useEffect, useRef, useImperativeHandle, forwardRef, useState } from 'react';

// Declare JSMpeg from global scope since we loaded it via CDN
declare const JSMpeg: any;

export interface RTSPPlayerHandle {
  getVideoElement: () => { element: HTMLCanvasElement, width: number, height: number } | null;
}

interface RTSPPlayerProps {
  url: string;
}

export const RTSPPlayer = forwardRef<RTSPPlayerHandle, RTSPPlayerProps>(({ url }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let isCancelled = false;

    const initStream = async () => {
      setIsLoading(true);
      setError(null);
      try {
        // Stop any existing stream
        await fetch('http://localhost:3001/stop-stream', { method: 'POST' }).catch(() => {});

        // Start new stream
        const res = await fetch('http://localhost:3001/start-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rtspUrl: url })
        });
        
        if (!res.ok) throw new Error('Failed to start stream on backend. Is the backend running?');
        const data = await res.json();
        
        if (isCancelled) return;

        // Initialize JSMpeg
        if (canvasRef.current) {
          const wsUrl = `ws://localhost:${data.wsPort}`;
          playerRef.current = new JSMpeg.Player(wsUrl, {
            canvas: canvasRef.current,
            autoplay: true,
            audio: false,
          });
        }
      } catch (err: any) {
        if (!isCancelled) setError(err.message);
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    };

    initStream();

    return () => {
      isCancelled = true;
      if (playerRef.current) {
        playerRef.current.destroy();
      }
      fetch('http://localhost:3001/stop-stream', { method: 'POST' }).catch(() => {});
    };
  }, [url]);

  useImperativeHandle(ref, () => ({
    getVideoElement: () => {
      if (canvasRef.current) {
        return {
          element: canvasRef.current,
          width: canvasRef.current.width || canvasRef.current.clientWidth,
          height: canvasRef.current.height || canvasRef.current.clientHeight
        };
      }
      return null;
    }
  }));

  return (
    <div className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden rounded-lg">
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900 bg-opacity-75 z-10">
            <span className="text-white text-lg">Connecting to RTSP stream...</span>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-red-900 bg-opacity-75 z-10">
            <span className="text-white text-lg px-4 text-center">{error}</span>
        </div>
      )}
      <canvas 
        ref={canvasRef} 
        className="w-full h-full object-contain"
      />
    </div>
  );
});

RTSPPlayer.displayName = 'RTSPPlayer';
