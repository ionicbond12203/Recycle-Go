// export interface MaterialInfo {
//     material: string;
//     points: number;
//     name: string;
//     recyclable: boolean; // <--- New flag to control the button
// }

// // Noise labels to ignore
// const IGNORED_LABELS = [
//     'product', 'material', 'rectangle', 'font', 'electric blue', 
//     'pattern', 'logo', 'brand', 'graphics', 'design', 'art', 
//     'color', 'liquid', 'fluid', 'container', 'object', 'transparent',
//     'item', 'thing', 'shape', 'daylight', 'sky', 'snapshot', 'image'
// ];

// export function mapLabelsToMaterial(labels: string[]): MaterialInfo {
//     const lowerLabels = labels.map(l => l.toLowerCase());

//     const findSpecific = (excludeList: string[] = []): string => {
//         const allExclusions = [...IGNORED_LABELS, ...excludeList];
//         const match = labels.find(originalLabel => {
//             const lower = originalLabel.toLowerCase();
//             return !allExclusions.some(exc => lower.includes(exc));
//         });
//         return match ? ` (${match})` : '';
//     };

//     // --- PRIORITY 1: NON-RECYCLABLE OBJECTS (Block Add to Cart) ---
//     const nonBinItems = [
//         'vehicle', 'car', 'transport', 'bicycle', 'boat', 'wheel', 'tire',
//         'furniture', 'table', 'chair', 'sofa', 'couch', 'bed', 'cabinet',
//         'building', 'house', 'room', 'floor', 'wall', 'door',
//         'animal', 'mammal', 'bird', 'person', 'human', 'face', 'hair'
//     ];

//     if (lowerLabels.some(l => nonBinItems.some(k => l.includes(k)))) {
//         const specific = findSpecific(nonBinItems); 
//         return { 
//             material: 'Cannot Recycle', 
//             points: 0, 
//             name: `Unidentified${specific}`,
//             recyclable: false // <--- BLOCK USER
//         };
//     }

//     // --- PRIORITY 2: E-Waste (Valid) ---
//     const eWasteKeywords = ['electronic', 'phone', 'mobile', 'laptop', 'computer', 'circuit', 'technology', 'watch', 'clock', 'smartwatch', 'battery', 'device', 'camera'];
//     if (lowerLabels.some(l => eWasteKeywords.some(k => l.includes(k)))) {
//         const specific = findSpecific(['electronic', 'device', 'technology']);
//         return { material: 'E-Waste', points: 20, name: `Electronic${specific}`, recyclable: true };
//     }

//     // --- PRIORITY 3: Recyclable Materials (Valid) ---
//     // Metal
//     if (lowerLabels.some(l => ['can', 'aluminum', 'tin', 'steel', 'foil'].some(k => l.includes(k)))) {
//         const specific = findSpecific(['metal', 'aluminum', 'tin', 'steel']);
//         return { material: 'Metal', points: 10, name: `Metal${specific}`, recyclable: true };
//     }
//     // Glass
//     if (lowerLabels.some(l => ['glass', 'jar', 'wine', 'beer'].some(k => l.includes(k)))) {
//         const specific = findSpecific(['glass']);
//         return { material: 'Glass', points: 8, name: `Glass${specific}`, recyclable: true };
//     }
//     // Plastic
//     if (lowerLabels.some(l => ['plastic', 'polyethylene', 'bottle', 'tub', 'cup'].some(k => l.includes(k)))) {
//         const specific = findSpecific(['plastic', 'polyethylene', 'container']);
//         return { material: 'Plastic', points: 5, name: `Plastic${specific}`, recyclable: true };
//     }
//     // Paper
//     if (lowerLabels.some(l => ['paper', 'cardboard', 'box', 'carton', 'newspaper', 'magazine', 'book'].some(k => l.includes(k)))) {
//         const specific = findSpecific(['paper', 'cardboard']);
//         return { material: 'Paper', points: 3, name: `Paper${specific}`, recyclable: true };
//     }

//     // --- PRIORITY 4: Fallback / General Waste (Block Add to Cart) ---
//     const specificMatch = findSpecific([]);
//     return { 
//         material: 'General Waste', 
//         points: 0, 
//         name: `Unidentified${specificMatch}`,
//         recyclable: false // <--- BLOCK USER
//     };
// }


//❗❗❗
export interface MaterialInfo {
    material: string;
    points: number;
    name: string;
    recyclable: boolean;
    instruction: string;
    co2: number; // Added CO2 in kg
}

export interface NormalizedAIClassification extends MaterialInfo {
    labels: string[];
}

type CanonicalMaterial = 'E-Waste' | 'Plastic' | 'Metal' | 'Glass' | 'Paper' | 'Cannot Recycle' | 'General Waste';

const MATERIAL_POLICY: Record<CanonicalMaterial, Omit<MaterialInfo, 'name'>> = {
    'E-Waste': {
        material: 'E-Waste',
        points: 20,
        recyclable: true,
        instruction: 'Ensure personal data is wiped. Remove loose batteries if possible.',
        co2: 2.5,
    },
    Plastic: {
        material: 'Plastic',
        points: 5,
        recyclable: true,
        instruction: 'Empty and rinse the container. Remove non-plastic parts where possible.',
        co2: 0.5,
    },
    Metal: {
        material: 'Metal',
        points: 10,
        recyclable: true,
        instruction: 'Empty and rinse the item. Handle sharp edges carefully.',
        co2: 1.5,
    },
    Glass: {
        material: 'Glass',
        points: 8,
        recyclable: true,
        instruction: 'Remove lids or corks and rinse the bottle or jar thoroughly.',
        co2: 0.8,
    },
    Paper: {
        material: 'Paper',
        points: 3,
        recyclable: true,
        instruction: 'Keep it clean and dry. Remove plastic tape or glossy covers.',
        co2: 0.3,
    },
    'Cannot Recycle': {
        material: 'Cannot Recycle',
        points: 0,
        recyclable: false,
        instruction: 'This item is not suitable for smart recycling bins.',
        co2: 0,
    },
    'General Waste': {
        material: 'General Waste',
        points: 0,
        recyclable: false,
        instruction: 'Material could not be identified confidently. Please use manual entry or discard it appropriately.',
        co2: 0,
    },
};

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, unknown>
        : null;
}

function cleanText(value: unknown, maxLength: number): string {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function normalizeLabels(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const unique = new Map<string, string>();
    for (const rawLabel of value) {
        const label = cleanText(rawLabel, 80);
        if (label) unique.set(label.toLowerCase(), label);
        if (unique.size === 10) break;
    }
    return [...unique.values()];
}

function canonicalizeMaterial(value: unknown): CanonicalMaterial | null {
    const material = cleanText(value, 40).toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    const aliases: Record<string, CanonicalMaterial> = {
        'e waste': 'E-Waste',
        ewaste: 'E-Waste',
        electronics: 'E-Waste',
        electronic: 'E-Waste',
        plastic: 'Plastic',
        pet: 'Plastic',
        metal: 'Metal',
        aluminium: 'Metal',
        aluminum: 'Metal',
        glass: 'Glass',
        paper: 'Paper',
        cardboard: 'Paper',
        'cannot recycle': 'Cannot Recycle',
        'non recyclable': 'Cannot Recycle',
        'not recyclable': 'Cannot Recycle',
        'general waste': 'General Waste',
        unknown: 'General Waste',
    };
    return aliases[material] ?? null;
}

/**
 * Treats model output as untrusted input. The model may identify an item, but
 * reward values and recyclability always come from the local policy above.
 */
export function normalizeAIClassification(value: unknown): NormalizedAIClassification {
    const candidate = asRecord(value);
    if (!candidate) {
        return { ...MATERIAL_POLICY['General Waste'], name: 'Unidentified Item', labels: [] };
    }

    const labels = normalizeLabels(candidate.labels);
    const requestedName = cleanText(candidate.name, 80);
    const evidence = [...labels, requestedName].filter(Boolean);
    const evidenceResult = mapLabelsToMaterial(evidence);
    let material = canonicalizeMaterial(candidate.material);

    if (!material) {
        material = canonicalizeMaterial(evidenceResult.material) ?? 'General Waste';
    }

    // Resolve contradictory AI fields conservatively. Clear evidence of food,
    // non-bin objects, or contaminated paper must never be upgraded to recyclable.
    if (material !== 'Cannot Recycle' && material !== 'General Waste' && !evidenceResult.recyclable
        && evidenceResult.material !== 'General Waste') {
        material = 'Cannot Recycle';
    }

    const policy = MATERIAL_POLICY[material];
    const name = requestedName || (material === 'General Waste' ? 'Unidentified Item' : `${material} Item`);
    return { ...policy, name, labels };
}

export function parseAIClassificationJson(text: string): unknown {
    const trimmed = text.trim();
    const withoutFence = trimmed
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

    try {
        return JSON.parse(withoutFence);
    } catch {
        const objectStart = withoutFence.indexOf('{');
        const objectEnd = withoutFence.lastIndexOf('}');
        if (objectStart >= 0 && objectEnd > objectStart) {
            try {
                return JSON.parse(withoutFence.slice(objectStart, objectEnd + 1));
            } catch {
                return null;
            }
        }
        return null;
    }
}

// Noise labels to ignore in naming
const IGNORED_LABELS = [
    'product', 'material', 'rectangle', 'font', 'electric blue',
    'pattern', 'logo', 'brand', 'graphics', 'design', 'art',
    'color', 'liquid', 'fluid', 'container', 'object', 'transparent',
    'item', 'thing', 'shape', 'daylight', 'sky', 'snapshot', 'image'
];

export function mapLabelsToMaterial(labels: string[]): MaterialInfo {
    const lowerLabels = labels.map(l => l.toLowerCase());

    // Helper to find specific name
    const findSpecific = (excludeList: string[] = []): string => {
        const allExclusions = [...IGNORED_LABELS, ...excludeList];
        const match = labels.find(originalLabel => {
            const lower = originalLabel.toLowerCase();
            return !allExclusions.some(exc => lower.includes(exc));
        });
        return match ? ` (${match})` : '';
    };

    // Helper to detect contamination (food/liquid residue)
    const isDirty = lowerLabels.some(l =>
        l.includes('food') || l.includes('drink') || l.includes('liquid') || l.includes('organic') || l.includes('residue')
    );

    const nonBinKeywords = [
        'vehicle', 'car', 'transport', 'bicycle', 'boat', 'wheel', 'tire',
        'furniture', 'table', 'chair', 'sofa', 'couch', 'bed', 'cabinet',
        'building', 'house', 'room', 'floor', 'wall', 'door',
        'animal', 'mammal', 'bird', 'person', 'human', 'face', 'hair', 'hand', 'arm', 'finger'
    ];

    const foodKeywords = [
        'food', 'cuisine', 'dish', 'meal', 'ingredient', 'beverage', 'drink', 'recipe', 
        'snack', 'fast food', 'junk food', 'cooking', 'vegetable', 'fruit', 'meat', 
        'noodle', 'rice', 'soup', 'salad', 'breakfast', 'lunch', 'dinner', 'dessert', 
        'bread', 'pastry', 'sauce', 'condiment', 'tableware', 'plate', 'fork', 'spoon', 'knife'
    ];

    const eWasteKeywords = [
        'electronic', 'phone', 'mobile', 'laptop', 'computer', 'circuit', 'technology', 
        'watch', 'clock', 'smartwatch', 'battery', 'device', 'camera', 'keyboard', 'mouse', 'monitor',
        'screen', 'hardware', 'gadget'
    ];

    const metalKeywords = ['can', 'aluminum', 'tin', 'steel', 'foil', 'metal'];
    const glassKeywords = ['glass', 'jar', 'wine', 'beer'];
    const plasticKeywords = ['plastic', 'polyethylene', 'bottle', 'tub', 'cup', 'polystyrene', 'pet'];
    const paperKeywords = ['paper', 'cardboard', 'box', 'carton', 'newspaper', 'magazine', 'book'];

    // Helper to find the first index of matching labels
    const getMinIndex = (keywords: string[], wholeWord = true) => {
        let minIndex = Infinity;
        for (let i = 0; i < lowerLabels.length; i++) {
            const label = lowerLabels[i];
            const hasMatch = keywords.some(keyword => {
                if (wholeWord) {
                    const regex = new RegExp(`\\b${keyword}\\b`, 'i');
                    return regex.test(label);
                } else {
                    return label.includes(keyword);
                }
            });
            if (hasMatch) {
                minIndex = i;
                break;
            }
        }
        return minIndex;
    };

    const nonBinIndex = getMinIndex(nonBinKeywords, true);
    const foodIndex = getMinIndex(foodKeywords, true);
    const eWasteIndex = getMinIndex(eWasteKeywords, false);
    const metalIndex = getMinIndex(metalKeywords, false);
    const glassIndex = getMinIndex(glassKeywords, false);
    const plasticIndex = getMinIndex(plasticKeywords, false);
    const paperIndex = getMinIndex(paperKeywords, false);

    const containerIndex = Math.min(metalIndex, glassIndex, plasticIndex, paperIndex);
    const minOverall = Math.min(nonBinIndex, foodIndex, eWasteIndex, containerIndex);

    let primaryCategory: 'nonBin' | 'food' | 'eWaste' | 'metal' | 'glass' | 'plastic' | 'paper' | 'fallback' = 'fallback';

    if (minOverall === Infinity) {
        primaryCategory = 'fallback';
    } else if (minOverall === nonBinIndex) {
        primaryCategory = 'nonBin';
    } else if (minOverall === eWasteIndex) {
        primaryCategory = 'eWaste';
    } else if (minOverall === containerIndex) {
        if (containerIndex === plasticIndex) primaryCategory = 'plastic';
        else if (containerIndex === metalIndex) primaryCategory = 'metal';
        else if (containerIndex === glassIndex) primaryCategory = 'glass';
        else if (containerIndex === paperIndex) primaryCategory = 'paper';
    } else if (minOverall === foodIndex) {
        // Food/Organic detected as primary.
        // Check if a container is also detected early enough to indicate packaged food/drink.
        if (containerIndex < 4 && containerIndex < eWasteIndex && containerIndex < nonBinIndex) {
            if (containerIndex === plasticIndex) primaryCategory = 'plastic';
            else if (containerIndex === metalIndex) primaryCategory = 'metal';
            else if (containerIndex === glassIndex) primaryCategory = 'glass';
            else if (containerIndex === paperIndex) primaryCategory = 'paper';
        } else {
            primaryCategory = 'food';
        }
    }

    // Map primary category to MaterialInfo
    if (primaryCategory === 'nonBin') {
        const specific = findSpecific(nonBinKeywords);
        return {
            material: 'Cannot Recycle',
            points: 0,
            name: `Unidentified${specific}`,
            recyclable: false,
            instruction: 'This item is not suitable for smart recycling bins.',
            co2: 0
        };
    }

    if (primaryCategory === 'food') {
        const specific = findSpecific(foodKeywords);
        return {
            material: 'Cannot Recycle',
            points: 0,
            name: `Food/Organic Waste${specific}`,
            recyclable: false,
            instruction: 'Food and organic waste are not suitable for recycling bins. Please compost or discard in organic waste.',
            co2: 0
        };
    }

    if (primaryCategory === 'eWaste') {
        const specific = findSpecific(['electronic', 'device', 'technology']);
        return {
            material: 'E-Waste',
            points: 20,
            name: `Electronic${specific}`,
            recyclable: true,
            instruction: 'Ensure personal data is wiped. Remove loose batteries if possible.',
            co2: 2.5
        };
    }

    if (primaryCategory === 'plastic') {
        const specific = findSpecific(['plastic', 'polyethylene', 'container']);
        return {
            material: 'Plastic',
            points: 5,
            name: `Plastic${specific}`,
            recyclable: true,
            instruction: isDirty ? 'Please empty all liquids and rinse the container.' : 'Remove the cap if it is not plastic. Crush to save space.',
            co2: 0.5
        };
    }

    if (primaryCategory === 'metal') {
        const specific = findSpecific(['metal', 'aluminum', 'tin', 'steel']);
        return {
            material: 'Metal',
            points: 10,
            name: `Metal${specific}`,
            recyclable: true,
            instruction: isDirty ? 'Please rinse out any food or liquid residue before recycling.' : 'Empty contents completely. Do not crush cans if possible.',
            co2: 1.5
        };
    }

    if (primaryCategory === 'glass') {
        const specific = findSpecific(['glass']);
        return {
            material: 'Glass',
            points: 8,
            name: `Glass${specific}`,
            recyclable: true,
            instruction: 'Remove lids or corks. Rinse the bottle/jar thoroughly.',
            co2: 0.8
        };
    }

    if (primaryCategory === 'paper') {
        const specific = findSpecific(['paper', 'cardboard']);
        if (isDirty) {
            return {
                material: 'Contaminated Paper',
                points: 0,
                name: `Soiled Paper${specific}`,
                recyclable: false,
                instruction: 'Paper contaminated with food or oil cannot be recycled.',
                co2: 0
            };
        }
        return {
            material: 'Paper',
            points: 3,
            name: `Paper${specific}`,
            recyclable: true,
            instruction: 'Flatten boxes. Remove plastic tape, stickers, or glossy covers.',
            co2: 0.3
        };
    }

    // Fallback: primaryCategory === 'fallback'
    const specificMatch = findSpecific([]);
    return {
        material: 'General Waste',
        points: 0,
        name: `Unidentified${specificMatch}`,
        recyclable: false,
        instruction: 'Material could not be identified. Please discard in general waste.',
        co2: 0
    };
}

