
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Header } from './components/Header';
import { VideoFeedView } from './components/CameraView';
import { AnalysisDashboard } from './components/AnalysisDashboard';
import { SourceSelector } from './components/SourceSelector';
import { loadModel, analyzeFrameCV } from './services/cvService';
import type { AnalysisResult } from './types';

const App: React.FC = () => {
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [source, setSource] = useState<'live' | 'file' | 'rtsp' | null>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  
  const analysisLoopRef = useRef<number | null>(null);
  const videoElementCallbackRef = useRef<(() => {element: HTMLVideoElement | HTMLCanvasElement, width: number, height: number} | null) | null>(null);

  useEffect(() => {
    // Load the TFJS model once on mount
    loadModel();
  }, []);

  useEffect(() => {
    // Cleanup object URL on component unmount or source change
    return () => {
      if (videoSrc) {
        URL.revokeObjectURL(videoSrc);
      }
    };
  }, [videoSrc]);

  const stopAnalysis = useCallback(() => {
    if (analysisLoopRef.current) {
        clearTimeout(analysisLoopRef.current);
        analysisLoopRef.current = null;
    }
    setIsAnalyzing(false);
    setIsLoading(false); // Ensure loading is reset
  }, []);

  const processFrame = useCallback(async () => {
    if (!videoElementCallbackRef.current) {
      console.warn("Video element callback not set. Stopping analysis.");
      stopAnalysis();
      return;
    }

    const videoData = videoElementCallbackRef.current();
    if (!videoData) {
        // If no element is returned (e.g., video paused), just skip this tick.
        return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await analyzeFrameCV(videoData.element, videoData.width, videoData.height);
      setAnalysis(result);
    } catch (err) {
      console.error(err);
      setError('Analysis failed. Check console for details.');
      stopAnalysis();
    } finally {
      setIsLoading(false);
    }
  }, [stopAnalysis]);


  const startAnalysis = useCallback(() => {
      if(isAnalyzing) return;
      setIsAnalyzing(true);
  }, [isAnalyzing]);
  
  const handleToggleAnalysis = useCallback(() => {
    if (isAnalyzing) {
      stopAnalysis();
    } else {
      startAnalysis();
    }
  }, [isAnalyzing, startAnalysis, stopAnalysis]);

  // The main analysis loop controller
  useEffect(() => {
      if (!isAnalyzing) {
          return;
      }
      
      let isCancelled = false;

      const analysisLoop = async () => {
          if (isCancelled) return;

          await processFrame();
          
          if (isCancelled) return;

          // Schedule the next analysis immediately for real-time tracking
          analysisLoopRef.current = requestAnimationFrame(analysisLoop);
      };

      analysisLoop();

      return () => {
          isCancelled = true;
          if (analysisLoopRef.current) {
              cancelAnimationFrame(analysisLoopRef.current);
          }
      };
  }, [isAnalyzing, processFrame, source]);

  
  const setVideoElementCallback = (callback: (() => {element: HTMLVideoElement | HTMLCanvasElement, width: number, height: number} | null) | null) => {
    videoElementCallbackRef.current = callback;
  };

  const handleLiveSelect = () => setSource('live');

  const handleFileSelect = (file: File) => {
    if (videoSrc && source === 'file') {
      URL.revokeObjectURL(videoSrc);
    }
    setVideoSrc(URL.createObjectURL(file));
    setSource('file');
  };

  const handleRTSPSelect = (url: string) => {
    if (videoSrc && source === 'file') {
      URL.revokeObjectURL(videoSrc);
    }
    setVideoSrc(url);
    setSource('rtsp');
  };

  const handleChangeSource = () => {
    stopAnalysis();
    setAnalysis(null);
    setError(null);
    setSource(null);
    if (videoSrc && source === 'file') {
      URL.revokeObjectURL(videoSrc);
      setVideoSrc(null);
    }
  };

  if (!source) {
    return <SourceSelector onSelectLive={handleLiveSelect} onSelectFile={handleFileSelect} onSelectRTSP={handleRTSPSelect} />;
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <Header />
      <main className="flex-grow container mx-auto p-4 lg:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 lg:gap-8">
          <div className="lg:col-span-3">
            <VideoFeedView 
              source={source}
              videoSrc={videoSrc}
              isAnalyzing={isAnalyzing}
              onToggleAnalysis={handleToggleAnalysis}
              analysisResult={analysis}
              setVideoElementCallback={setVideoElementCallback}
              onChangeSource={handleChangeSource}
            />
          </div>
          <div className="lg:col-span-2">
            <AnalysisDashboard 
              analysis={analysis}
              isLoading={isLoading}
              error={error}
              isAnalyzing={isAnalyzing}
            />
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
