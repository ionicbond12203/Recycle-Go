// lib/vision.ts
import { Alert } from "react-native";

const GOOGLE_CLOUD_VISION_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY!;
const API_URL = `https://vision.googleapis.com/v1/images:annotate?key=${GOOGLE_CLOUD_VISION_API_KEY}`;

export interface AnalysisResult {
    material: string;
    points: number;
    co2: number;
    name: string;
    recyclable: boolean;
    labels: string[];
    instruction: string;
}

/**
 * Analyzes an image using Gemini Multimodal Vision API (with Google Cloud Vision fallback)
 * to identify recyclable objects.
 * 
 * @param base64Image The base64 encoded image string.
 * @returns Structured analysis result.
 */
export async function analyzeImage(base64Image: string): Promise<AnalysisResult> {
    // 1. Try Gemini Multimodal Vision API first (Highly accurate)
    try {
        const geminiResult = await analyzeImageWithGemini(base64Image);
        if (geminiResult) {
            console.log("Successfully classified image using Gemini Multimodal:", geminiResult);
            return geminiResult;
        }
    } catch (error) {
        console.warn("Gemini vision analysis failed, falling back to Google Vision API:", error);
    }

    // 2. Fallback to Google Cloud Vision API + Local Rule Mapper
    console.log("Using Google Cloud Vision API fallback...");
    const labels = await analyzeImageWithGoogleVision(base64Image);
    const { mapLabelsToMaterial } = await import("./materialMapper");
    const result = mapLabelsToMaterial(labels);

    return {
        material: result.material,
        points: result.points,
        co2: result.co2,
        name: result.name,
        recyclable: result.recyclable,
        labels: labels,
        instruction: result.instruction
    };
}

async function analyzeImageWithGemini(base64Image: string): Promise<AnalysisResult | null> {
    const API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    if (!API_KEY) {
        console.warn("Gemini API key missing in environment variables.");
        return null;
    }

    const prompt = `Identify the primary item being scanned in this image for recycling. 
Determine if it is recyclable in standard smart bins (which accept E-Waste, Plastic, Metal, Glass, Paper. Food/organic waste, vehicles, furniture, animals, people are NOT recyclable). 

Return a JSON object with the exact keys:
- material (string: 'E-Waste', 'Plastic', 'Metal', 'Glass', 'Paper', 'Cannot Recycle', or 'General Waste')
- points (integer: 20 for E-Waste, 10 for Metal, 8 for Glass, 5 for Plastic, 3 for Paper, 0 for others)
- co2 (number in kg: 2.5 for E-Waste, 1.5 for Metal, 0.8 for Glass, 0.5 for Plastic, 0.3 for Paper, 0 for others)
- name (string: specific name of the identified item, e.g. 'Laptop', 'Apple Noodle', 'Pepsi Can')
- recyclable (boolean)
- labels (array of strings: top 3 labels describing the item)
- instruction (string: recycling instruction)`;

    const body = {
        contents: [
            {
                parts: [
                    { text: prompt },
                    {
                        inlineData: {
                            mimeType: "image/jpeg",
                            data: base64Image
                        }
                    }
                ]
            }
        ],
        generationConfig: {
            responseMimeType: "application/json"
        }
    };

    // Try available models in order of quota capacity:
    // 1. gemini-3.1-flash-lite (high quota: 500 RPD)
    // 2. gemini-2.5-flash (standard: 20 RPD)
    // 3. gemini-3.5-flash (latest: 20 RPD)
    const modelsToTry = [
        "gemini-3.1-flash-lite",
        "gemini-2.5-flash",
        "gemini-3.5-flash"
    ];

    for (const model of modelsToTry) {
        try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(body)
            });

            if (response.ok) {
                const data = await response.json();
                const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (text) {
                    const result = JSON.parse(text);
                    console.log(`Successfully classified image using Gemini model: ${model}`);
                    return {
                        material: result.material || "General Waste",
                        points: typeof result.points === 'number' ? result.points : 0,
                        co2: typeof result.co2 === 'number' ? result.co2 : 0,
                        name: result.name || "Unidentified Item",
                        recyclable: typeof result.recyclable === 'boolean' ? result.recyclable : false,
                        labels: Array.isArray(result.labels) ? result.labels : [],
                        instruction: result.instruction || ""
                    };
                }
            } else {
                console.warn(`Gemini model ${model} returned error status: ${response.status}`);
            }
        } catch (e) {
            console.warn(`Error running Gemini model ${model}:`, e);
        }
    }

    return null;
}

async function analyzeImageWithGoogleVision(base64Image: string): Promise<string[]> {
    try {
        const body = {
            requests: [
                {
                    image: {
                        content: base64Image,
                    },
                    features: [
                        {
                            type: "LABEL_DETECTION",
                            maxResults: 10,
                        },
                        {
                            type: "OBJECT_LOCALIZATION",
                            maxResults: 5,
                        },
                        {
                            type: "TEXT_DETECTION",
                            maxResults: 3,
                        },
                    ],
                },
            ],
        };

        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });

        const data = await response.json();

        if (!data.responses || !data.responses[0]) {
            console.warn("Vision API response empty");
            return [];
        }

        const result = data.responses[0];
        const allLabels: string[] = [];

        // Extract labels from LABEL_DETECTION
        if (result.labelAnnotations) {
            const labels = result.labelAnnotations
                .filter((label: any) => label.score > 0.6)
                .map((label: any) => label.description);
            allLabels.push(...labels);
        }

        // Extract objects from OBJECT_LOCALIZATION
        if (result.localizedObjectAnnotations) {
            const objects = result.localizedObjectAnnotations
                .filter((obj: any) => obj.score > 0.5)
                .map((obj: any) => obj.name);
            allLabels.push(...objects);
        }

        // Extract text from TEXT_DETECTION
        if (result.textAnnotations && result.textAnnotations.length > 0) {
            const texts = result.textAnnotations
                .slice(1, 6)
                .map((text: any) => text.description.toLowerCase());
            allLabels.push(...texts);
        }

        console.log("Google Vision Extracted labels:", allLabels);
        return [...new Set(allLabels)];
    } catch (error) {
        console.error("Error calling Vision API:", error);
        return [];
    }
}

