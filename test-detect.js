import * as tf from '@tensorflow/tfjs';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import fs from 'fs';
import jpeg from 'jpeg-js';

async function run() {
    console.log("Loading model...");
    // Force CPU backend for Node
    await tf.setBackend('cpu');
    await tf.ready();
    const model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
    console.log("Model loaded.");

    const jpegData = fs.readFileSync('test_frame.jpg');
    const rawImageData = jpeg.decode(jpegData, {useTArray: true}); // returns Uint8Array
    
    // Convert to 3D tensor [height, width, 3] from RGBA
    const numPixels = rawImageData.width * rawImageData.height;
    const values = new Int32Array(numPixels * 3);
    for (let i = 0; i < numPixels; i++) {
        values[i * 3 + 0] = rawImageData.data[i * 4 + 0];
        values[i * 3 + 1] = rawImageData.data[i * 4 + 1];
        values[i * 3 + 2] = rawImageData.data[i * 4 + 2];
    }
    const tensor = tf.tensor3d(values, [rawImageData.height, rawImageData.width, 3], 'int32');

    console.log("Running detection...");
    // Try with default maxNumBoxes and minScore
    const predictions = await model.detect(tensor);
    const peoplePredictions = predictions.filter(p => p.class === 'person');
    
    console.log("----- RAW DETECTIONS -----");
    console.log(`Total detections: ${predictions.length}`);
    console.log(`Person detections: ${peoplePredictions.length}`);
    peoplePredictions.forEach((p, i) => {
        console.log(`Person ${i+1}: score=${p.score.toFixed(3)}, box=[x=${p.bbox[0].toFixed(1)}, y=${p.bbox[1].toFixed(1)}, w=${p.bbox[2].toFixed(1)}, h=${p.bbox[3].toFixed(1)}]`);
    });

    const width = rawImageData.width;
    const height = rawImageData.height;
    const people = peoplePredictions.map(p => ({
        box: {
            x: p.bbox[0] / width,
            y: p.bbox[1] / height,
            width: p.bbox[2] / width,
            height: p.bbox[3] / height
        }
    }));

    let totalArea = 0;
    people.forEach(p => {
        totalArea += (p.box.width * p.box.height);
    });

    console.log("----- METRICS -----");
    console.log(`Person Count: ${people.length}`);
    console.log(`Raw sum of box areas (Density): ${totalArea.toFixed(3)}`);
}

run().catch(console.error);
