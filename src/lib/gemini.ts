import { APP_KNOWLEDGE, retrieveKnowledgeContext } from "./knowledgeBase";
import { assertBillableGoogleApisEnabled, fetchGoogleGemini } from "./googleApiCostGuard";

const API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || "";
const TEXT_MODEL_FALLBACKS = [
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-3-flash",
    "gemini-2.5-flash",
    "gemini-3.5-flash",
    "gemini-flash-latest"
];

// Reuse for general translation/extraction
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${API_KEY}`;

interface ChatMessage {
    id: string;
    text: string;
    sender: 'user' | 'bot';
}

interface EcoAgentContext {
    role: 'contributor' | 'collector';
    cartItemCount?: number;
    isPickupActive?: boolean;
}

export async function askGemini(prompt: string, history: ChatMessage[] = []): Promise<string> {
    if (!API_KEY) {
        console.error("Missing API Key");
        return "⚠️ I need a brain! Please set EXPO_PUBLIC_GEMINI_API_KEY in your .env file.";
    }

    const url = GEMINI_URL;
    const historyContext = history.map(m => `${m.sender === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n');

    const payload = {
        contents: [{
            parts: [{
                text: `${APP_KNOWLEDGE}
        
        INSTRUCTIONS:
        1. Answer based on the Manual above, but you are also capable of normal conversation related to the app and its features.
        2. Respond in the same language the user uses or prefers (Detect from history if necessary).
        3. KEEP IT SHORT (2-3 sentences max).
        4. Use emojis 🌿💎.
        5. If the user asks about languages, inform them we support English, Mandarin, and Malay.
        6. STRICT GUARDRAIL: If the question is completely irrelevant to recycling, environmental impact, or this App, politely redirect them back to the topic.
        
        CONVERSATION HISTORY:
        ${historyContext}
        
        User Question: ${prompt}`
            }]
        }]
    };

    try {
        const response = await fetchGoogleGemini(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("Gemini API Error:", data);
            return `Error: ${data.error?.message || "Unknown error"}`;
        }

        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        return text || "🤔 I'm not sure what to say.";

    } catch (error) {
        console.error("Network Error:", error);
        return "Sorry, I'm having trouble connecting. 📡";
    }
}

/**
 * Stream a response from Gemini token-by-token using XHR (React Native compatible).
 * Uses XMLHttpRequest readyState 3 (LOADING) for incremental reading since
 * React Native's fetch() does not support ReadableStream on response.body.
 *
 * @param onChunk Called with each text delta as it arrives.
 * @param modelVersion Optional override for the model to use (for fallback handling)
 * @returns The full accumulated response text.
 */
export function askGeminiStream(
    prompt: string,
    history: ChatMessage[] = [],
    onChunk: (chunk: string) => void,
    modelVersion: string = "gemini-flash-latest"
): Promise<string> {
    if (!API_KEY) {
        const fallback = "⚠️ I need a brain! Please set EXPO_PUBLIC_GEMINI_API_KEY in your .env file.";
        onChunk(fallback);
        return Promise.resolve(fallback);
    }

    try {
        assertBillableGoogleApisEnabled('gemini');
    } catch (error) {
        return Promise.reject(error);
    }

    const historyContext = history.map(m => `${m.sender === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n');
    const dynamicUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelVersion}:streamGenerateContent?alt=sse&key=${API_KEY}`;

    const payload = {
        contents: [{
            parts: [{
                text: `${APP_KNOWLEDGE}
        
        INSTRUCTIONS:
        1. Answer based on the Manual above, but you are also capable of normal conversation related to the app and its features.
        2. Respond in the same language the user uses or prefers (Detect from history if necessary).
        3. KEEP IT SHORT (2-3 sentences max).
        4. Use emojis 🌿💎.
        5. If the user asks about languages, inform them we support English, Mandarin, and Malay.
        6. STRICT GUARDRAIL: If the question is completely irrelevant to recycling, environmental impact, or this App, politely redirect them back to the topic.
        
        CONVERSATION HISTORY:
        ${historyContext}
        
        User Question: ${prompt}`
            }]
        }]
    };

    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        let lastIndex = 0;
        let accumulated = "";

        xhr.open("POST", dynamicUrl);
        xhr.setRequestHeader("Content-Type", "application/json");

        xhr.onreadystatechange = () => {
            if (xhr.readyState === 3 || xhr.readyState === 4) {
                const newData = xhr.responseText.substring(lastIndex);
                lastIndex = xhr.responseText.length;

                const lines = newData.split("\n");
                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed.startsWith("data: ")) continue;

                    const jsonStr = trimmed.slice(6);
                    if (jsonStr === "[DONE]") continue;

                    try {
                        const parsed = JSON.parse(jsonStr);
                        const textDelta = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
                        if (textDelta) {
                            accumulated += textDelta;
                            onChunk(textDelta);
                        }
                    } catch {
                        // Reset lastIndex back so we read this part again when more data arrives
                        lastIndex -= line.length + 1;
                    }
                }
            }

            if (xhr.readyState === 4) {
                if (xhr.status >= 200 && xhr.status < 300) {
                    resolve(accumulated || "🤔 I'm not sure what to say.");
                } else if (xhr.status === 429) {
                    if (modelVersion === "gemini-flash-latest") {
                        console.warn("gemini-flash-latest rate limited, trying fallback...");
                        askGeminiStream(prompt, history, onChunk, "gemini-flash-lite-latest")
                            .then(resolve)
                            .catch(reject);
                    } else {
                        reject(new Error("RATE_LIMIT"));
                    }
                } else {
                    console.error("Gemini Stream XHR Error:", xhr.status, xhr.responseText.substring(0, 500));
                    askGemini(prompt, history)
                        .then((reply) => { onChunk(reply); resolve(reply); })
                        .catch(() => {
                            const msg = "Sorry, I'm having trouble connecting. 📡";
                            onChunk(msg);
                            resolve(msg);
                        });
                }
            }
        };

        xhr.onerror = () => {
            console.error("XHR stream network error");
            askGemini(prompt, history)
                .then((reply) => { onChunk(reply); resolve(reply); })
                .catch(() => {
                    const msg = "Sorry, I'm having trouble connecting. 📡";
                    onChunk(msg);
                    resolve(msg);
                });
        };

        xhr.send(JSON.stringify(payload));
    });
}

const LOCAL_ECO_TIPS: Record<'en' | 'zh' | 'ms', string[]> = {
    en: [
        "Recycling one aluminum can saves enough energy to run a TV for 3 hours! 📺 Can by can, we make a difference.",
        "Glass is 100% recyclable and can be recycled endlessly without loss in quality. 🍾 Remember to rinse it first!",
        "Rinsing your recyclables prevents contamination and ensures they get processed rather than discarded. 🚿",
        "E-waste accounts for 70% of toxic waste in landfills. Recycling old phones saves valuable metals! 📱",
        "Flattening cardboard boxes before recycling saves space in the collection truck and lowers transport CO2. 📦",
        "Plastic bottles can take up to 450 years to decompose. Recycling them helps protect our oceans and wildlife! 🌊"
    ],
    zh: [
        "回收一个铝罐节省的能量足够让电视运行3小时！📺 举手之劳，改变世界。",
        "玻璃是100%可回收的，并且可以无限次循环使用而不会降低质量。🍾 记得先冲洗干净！",
        "冲洗可回收物可以防止污染，确保它们能被顺利处理，而不是作为垃圾被丢弃。🚿",
        "电子垃圾占垃圾填埋场有毒废物的70%。回收旧手机可以挽救宝贵的贵金属！📱",
        "在回收前压扁纸箱可以节省回收车的空间，从而降低运输过程中的二氧化碳排放。📦",
        "塑料瓶可能需要长达450年才能分解。回收它们有助于保护我们的海洋和野生动物！🌊"
    ],
    ms: [
        "Mengitar semula satu tin aluminium menjimatkan tenaga yang mencukupi untuk menghidupkan TV selama 3 jam! 📺",
        "Kaca adalah 100% boleh dikitar semula secara berterusan tanpa menjejaskan kualitinya. 🍾 Bilas dahulu sebelum kitar!",
        "Membilas bahan kitar semula mengelakkan pencemaran dan memastikan ia dapat diproses, bukan dibuang ke tapak pelupusan. 🚿",
        "E-sisa menyumbang 70% daripada sisa toksik di tapak pelupusan. Kitar semula telefon lama menyelamatkan logam berharga! 📱",
        "Meratakan kotak kadbod sebelum dikitar semula menjimatkan ruang dalam trak pengutipan dan mengurangkan CO2 pengangkutan. 📦",
        "Botol plastik boleh mengambil masa sehingga 450 tahun untuk reput. Mengitar semula membantu melindungi lautan dan hidupan liar! 🌊"
    ]
};

export async function getDailyTip(language: 'en' | 'zh' | 'ms' = 'en'): Promise<{ tip: string; url: string }> {
    const tips = LOCAL_ECO_TIPS[language] || LOCAL_ECO_TIPS.en;
    const randomIndex = Math.floor(Math.random() * tips.length);
    const randomTip = tips[randomIndex];
    return {
        tip: randomTip,
        url: "https://www.google.com/search?q=recycling+sustainability"
    };
}

export async function askEcoAgent(
    prompt: string,
    history: ChatMessage[] = [],
    userStats?: { points: number, savedCO2: string, recycled: string },
    agentContext: EcoAgentContext = { role: 'contributor' },
): Promise<string> {
    const API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || "";
    const retrievedContext = retrieveKnowledgeContext(prompt);
    let contents: any[] = history.map(m => ({
        role: m.sender === 'user' ? 'user' : 'model',
        parts: [{ text: m.text }]
    }));
    contents.push({ role: "user", parts: [{ text: prompt }] });

    const systemText = `You are the Recycle-Go smart autonomous agent. You can execute tools. 
If the user's instructions contain clear business intent (checkout, check stats, scan, route optimization, arrival), call the corresponding function. 
When you receive the function response, formulate a friendly conversational reply.

The current user's role is: ${agentContext.role}.
The current user's real app data is as follows:
- Eco Points / Balance: ${userStats?.points || 0}
- Total CO2 Saved: ${userStats?.savedCO2 || '0kg'}
- Recycled Item Count: ${userStats?.recycled || '0'}
- Items Currently In Cart: ${agentContext.cartItemCount || 0}
- Pickup Already Active: ${agentContext.isPickupActive ? 'yes' : 'no'}

RETRIEVED APP KNOWLEDGE:
Use this retrieved context as the main factual source for Recycle-Go and recycling questions. If the answer is not covered by the retrieved context or app state, say what you can confirm and avoid inventing details.
${retrievedContext}

ROLES:
- If the user mentions "Earnings", "Balance", or "Weight", use the data above.
- If the user mentions "Navigation", "Route", or "Arrived", they are likely a Collector (Driver). Assist them with Logistics.
- Never claim a pickup was created merely because a tool was requested. schedulePickup only asks the app to show a user confirmation.
- Never invent or change points, CO2, weights, transaction status, or pickup status.

APP FACTS:
- Recycle-Go was developed by IONIC.
- Developer contact email: ionicb83@gmail.com.
- If the user asks who developed the app, who the author is, or how to contact the developer, answer with IONIC and the contact email. Keep it brief and use the user's language.`;

    const tools = [{
        functionDeclarations: [
            {
                name: "schedulePickup",
                description: "CONTRIBUTOR ONLY: Ask the app to show a pickup confirmation. Call only when the user explicitly requests a pickup. This does not create the pickup by itself.",
                parameters: {
                    type: "OBJECT",
                    properties: {
                        materialType: { type: "STRING", description: "Example: plastic bottles, cardboard boxes, etc." }
                    },
                    required: ["materialType"]
                }
            },
            {
                name: "openScanner",
                description: "Open the camera to scan items or take photos.",
                parameters: { type: "OBJECT", properties: {} }
            },
            {
                name: "openCart",
                description: "Open the user's cart or earnings page.",
                parameters: { type: "OBJECT", properties: {} }
            },
            {
                name: "viewProfile",
                description: "Go to the profile/account settings page.",
                parameters: { type: "OBJECT", properties: {} }
            },
            {
                name: "trackDriver",
                description: "View the map to track the current pickup progress.",
                parameters: { type: "OBJECT", properties: {} }
            },
            {
                name: "optimizeRoute",
                description: "COLLECTOR ONLY: Re-optimize the current pickup sequence. Can choose standard (fastest) or green (eco-friendly) mode.",
                parameters: {
                    type: "OBJECT",
                    properties: {
                        mode: { type: "STRING", enum: ["standard", "green"], description: "The optimization logic to use." }
                    },
                    required: ["mode"]
                }
            },
            {
                name: "setArrived",
                description: "COLLECTOR ONLY: Call when the driver says they have arrived at the destination/pickup point.",
                parameters: { type: "OBJECT", properties: {} }
            },
            {
                name: "checkEarnings",
                description: "Provide a summary of the current earnings, weights, and environmental impact.",
                parameters: { type: "OBJECT", properties: {} }
            }
        ]
    }];

    const contributorTools = new Set([
        'schedulePickup',
        'openScanner',
        'openCart',
        'viewProfile',
        'trackDriver',
    ]);
    const collectorTools = new Set([
        'optimizeRoute',
        'setArrived',
        'checkEarnings',
    ]);
    const allowedTools = agentContext.role === 'collector' ? collectorTools : contributorTools;
    tools[0].functionDeclarations = tools[0].functionDeclarations
        .filter((declaration) => allowedTools.has(declaration.name));

    const models = TEXT_MODEL_FALLBACKS;

    let actionTags: string[] = [];

    // Autonomous loop: allow up to 3 iterations
    for (let i = 0; i < 3; i++) {
        const payload = {
            systemInstruction: { parts: [{ text: systemText }] },
            contents,
            tools
        };

        let response: any;
        let data: any;
        let success = false;

        for (const modelId of models) {
            try {
                const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${API_KEY}`;
                response = await fetchGoogleGemini(url, {
                    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
                });
                data = await response.json();

                if (response.ok) {
                    success = true;
                    break;
                } else if (
                    response.status === 429 ||
                    response.status === 500 ||
                    response.status === 503 ||
                    data.error?.message?.toLowerCase?.().includes("high demand")
                ) {
                    console.log(`⚠️ Quota hit for ${modelId} in Agent loop, trying next...`);
                    continue; 
                } else {
                    console.error(`API Error (${modelId}):`, data);
                    return `⚠️ API encountered an error: ${data.error?.message || JSON.stringify(data)}`;
                }
            } catch (e) {
                console.error(`Fetch error for ${modelId}:`, e);
            }
        }

        if (!success) {
            return "Sorry, all my brain cores are busy right now! 🧠💨 Please try again in 10-15 seconds.";
        }

        const candidate = data?.candidates?.[0];
        const part = candidate?.content?.parts?.[0];

        if (part?.functionCall) {
            const fnCall = part.functionCall;
            console.log(`\n\n🎯 [AGENT AUTONOMOUS MODE]: Executing ${fnCall.name} with args ${JSON.stringify(fnCall.args || {})}\n\n`);

            let functionResult: any = { success: true };

            if (fnCall.name === "schedulePickup") {
                actionTags.push("[ACTION_REQUEST_PICKUP]");
                functionResult = {
                    status: "confirmation_required",
                    material: fnCall.args?.materialType,
                    cartItemCount: agentContext.cartItemCount || 0,
                    pickupAlreadyActive: !!agentContext.isPickupActive,
                };
            } else if (fnCall.name === "openScanner") {
                actionTags.push("[ACTION_SCAN]");
                functionResult = { status: "camera_opened" };
            } else if (fnCall.name === "openCart") {
                actionTags.push("[ACTION_OPEN_CART]");
                functionResult = { status: "cart_opened" };
            } else if (fnCall.name === "viewProfile") {
                actionTags.push("[ACTION_VIEW_PROFILE]");
                functionResult = { status: "profile_opened", points: userStats?.points || 0 };
            } else if (fnCall.name === "trackDriver") {
                actionTags.push("[ACTION_TRACK_DRIVER]");
                functionResult = { status: "map_opened_driver_location_synced" };
            } else if (fnCall.name === "optimizeRoute") {
                actionTags.push(fnCall.args?.mode === 'green' ? "[ACTION_REOPTIMIZE_GREEN]" : "[ACTION_REOPTIMIZE_FAST]");
                functionResult = { status: "route_optimization_requested", mode: fnCall.args?.mode || 'standard' };
            } else if (fnCall.name === "setArrived") {
                actionTags.push("[ACTION_ARRIVED]");
                functionResult = { status: "arrival_requested" };
            } else if (fnCall.name === "checkEarnings") {
                actionTags.push("[ACTION_EARNINGS]");
                functionResult = { status: "stats_returned", ...userStats };
            } else {
                functionResult = { success: false, status: "unsupported_tool" };
            }

            // Append model's tool call thought to history
            contents.push({ role: "model", parts: [{ functionCall: fnCall }] });

            // Construct the correct functionResponse payload structure for Gemini REST API
            contents.push({
                role: "function",
                parts: [{
                    functionResponse: {
                        name: fnCall.name,
                        response: { name: fnCall.name, content: functionResult }
                    }
                }]
            });

        } else if (part?.text) {
            // Reached final text output
            let finalOutput = part.text;
            if (actionTags.length > 0) {
                finalOutput = `${actionTags.join("")}${finalOutput}`;
            }
            return finalOutput;
        } else {
            return "🤔 I'm not sure what to say.";
        }
    }
    return "🔄 Agent reached iteration limit.";
}

// Voice Command Parser
export async function processVoiceCommand(base64Audio: string, mimeType: string = "audio/mp4"): Promise<string> {
    const API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || "";
    const models = TEXT_MODEL_FALLBACKS;
    
    const prompt = `You are a voice command parser for a recycling app (Recycle-Go). 
Listen to the user's audio and extract their intent.
Map the intent to exactly ONE of these actions:
- [ACTION_SCAN] (if they want to use their camera, scan an item, or take a photo)
- [ACTION_OPEN_CART] (if they mention cart, checkout, or dispatch)
- [ACTION_VIEW_PROFILE] (if they mention profile, history, or points)
- [ACTION_TRACK_DRIVER] (if they mention tracking, driver, or map)
- [ACTION_REOPTIMIZE_FAST] (if they want to re-optimize route for speed/fastest)
- [ACTION_REOPTIMIZE_GREEN] (if they want to re-optimize route for green/eco-friendly)
- [ACTION_ARRIVED] (if they say they have arrived or reached the destination)
- [ACTION_EARNINGS] (if they ask about their earnings, wallet, or collected weight)
- schedulePickup (if they explicitly want to schedule a pickup for their recyclables)
- chat (if they are just asking a general question, like "how to recycle X", or just chatting)

Return ONLY a valid JSON object in this exact format:
{
  "action": "one_of_the_tags_above",
  "material": "extracted_material_if_pickup_otherwise_empty",
  "responseMsg": "Friendly conversational response acknowledging their intent or answering their question in the same language. Keep it brief. Use emojis! e.g. 'Opening the scanner for your plastic bottle! 📸'"
}`;

    for (const modelId of models) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${API_KEY}`;
        const payload = {
            contents: [{
                role: "user",
                parts: [
                    { text: prompt },
                    { inlineData: { mimeType, data: base64Audio } }
                ]
            }],
            generationConfig: { responseMimeType: "application/json" }
        };

        try {
            const response = await fetchGoogleGemini(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (!response.ok) {
                if (response.status === 429) {
                    console.log(`⚠️ Quota hit for ${modelId}, checking alternatives...`);
                    if (modelId === models[models.length - 1]) {
                        const retryInfo = data.error?.details?.find((d: any) => d['@type']?.includes('RetryInfo'));
                        const retrySeconds = retryInfo?.retryDelay ? parseInt(retryInfo.retryDelay) : 5;
                        return JSON.stringify({ error: true, code: 429, retryAfter: retrySeconds, message: "AI is busy. Please wait a moment." });
                    }
                    continue; 
                }
                console.error(`Audio API Error (${modelId}):`, data);
                return JSON.stringify({ error: true, message: data.error?.message || "API Error" });
            }

            const textResult = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            return textResult || "{}"; 
        } catch (e) {
            console.error(`Audio Parsing Error (${modelId}):`, e);
            if (modelId === models[models.length - 1]) return JSON.stringify({ error: true, message: "Network crash" });
        }
    }
    return JSON.stringify({ error: true, message: "All AI models are busy." });
}
