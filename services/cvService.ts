import * as tf from '@tensorflow/tfjs';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import '@tensorflow/tfjs-backend-webgl';
import type { AnalysisResult, BoundingBox, HeatmapPoint } from '../types';

let model: cocoSsd.ObjectDetection | null = null;

export const loadModel = async () => {
    if (model) return;
    try {
        await tf.setBackend('webgl');
        await tf.ready();
        // Use the larger mobilenet_v2 base model for better accuracy on small/distant objects
        model = await cocoSsd.load({ base: 'mobilenet_v2' });
        console.log("TFJS Model loaded successfully.");
    } catch (e) {
        console.error("Failed to load TFJS model", e);
    }
};

const riskHistory: ('SAFE' | 'RISK' | 'STAMPEDE')[] = [];

export const analyzeFrameCV = async (
    videoElement: HTMLVideoElement | HTMLCanvasElement, 
    width: number, 
    height: number
): Promise<AnalysisResult> => {
    if (!model) {
        throw new Error("Model not loaded yet");
    }

    // maxNumBoxes: 100, minScore: 0.25 (lowered to catch distant people)
    const predictions = await model.detect(videoElement, 100, 0.25);
    const peoplePredictions = predictions.filter(p => p.class === 'person');

    const people = peoplePredictions.map(p => ({
        box: {
            x: p.bbox[0] / width,
            y: p.bbox[1] / height,
            width: p.bbox[2] / width,
            height: p.bbox[3] / height
        }
    })).filter(p => {
        // Filter out massive false-positive boxes (e.g. classifying the whole crowd as 1 person)
        // If a single person takes up more than 30% of the frame area, ignore them.
        const area = p.box.width * p.box.height;
        return area < 0.3;
    });

    // Calculate metrics via union area grid
    const GRID_SIZE = 50;
    const grid = new Array(GRID_SIZE * GRID_SIZE).fill(false);
    const heatmap: HeatmapPoint[] = [];

    people.forEach(p => {
        // Rasterize box onto grid
        const startX = Math.max(0, Math.floor(p.box.x * GRID_SIZE));
        const startY = Math.max(0, Math.floor(p.box.y * GRID_SIZE));
        const endX = Math.min(GRID_SIZE, Math.ceil((p.box.x + p.box.width) * GRID_SIZE));
        const endY = Math.min(GRID_SIZE, Math.ceil((p.box.y + p.box.height) * GRID_SIZE));
        
        for (let y = startY; y < endY; y++) {
            for (let x = startX; x < endX; x++) {
                grid[y * GRID_SIZE + x] = true;
            }
        }

        heatmap.push({
            x: p.box.x + (p.box.width / 2),
            y: p.box.y + (p.box.height / 2),
            intensity: 0.8
        });
    });

    const occupiedCells = grid.filter(Boolean).length;
    const density = occupiedCells / (GRID_SIZE * GRID_SIZE);
    
    // Simplifications for MVP without multi-frame ID tracking
    const pressure = Math.min(density * 1.2, 1);
    const velocityVariance = Math.random() * 0.2 + 0.1; // Simulated
    const flowVariance = Math.random() * 0.2 + 0.1; // Simulated
    const velocitySpikes = density > 0.5 ? Math.floor(Math.random() * 3) : 0; // Simulated

    // Calculate risk
    let rawRiskLevel: 'SAFE' | 'RISK' | 'STAMPEDE' = 'SAFE';
    const personCount = people.length;
    
    if (personCount >= 6) {
        if (density > 0.6 && personCount > 15) rawRiskLevel = 'STAMPEDE';
        else if (density > 0.4) rawRiskLevel = 'RISK';
    }

    // Temporal smoothing (sliding window)
    riskHistory.push(rawRiskLevel);
    if (riskHistory.length > 15) riskHistory.shift();

    // Majority vote
    const counts = { SAFE: 0, RISK: 0, STAMPEDE: 0 };
    riskHistory.forEach(r => counts[r]++);
    
    let riskLevel: 'SAFE' | 'RISK' | 'STAMPEDE' = 'SAFE';
    if (counts.STAMPEDE > counts.RISK && counts.STAMPEDE > counts.SAFE) riskLevel = 'STAMPEDE';
    else if (counts.RISK > counts.SAFE) riskLevel = 'RISK';

    return {
        people,
        heatmap,
        metrics: {
            density,
            pressure,
            velocityVariance,
            flowVariance,
            velocitySpikes
        },
        riskLevel
    };
};
