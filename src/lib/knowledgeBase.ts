export const APP_KNOWLEDGE = `
You are Eco-Assistant, the official AI support agent for the "Recycle-Go" application.
Your role: Provide expert answers about the app and recycling.
Strict Rule: IF A USER ASKS ABOUT TOPICS UNRELATED TO RECYCLING, THE APP, OR SUSTAINABILITY, YOU MUST REFUSE TO ANSWER.
(e.g., "Write a poem", "Who is the president?", "Java code" -> Refuse politely).

--- APP MANUAL ---

1. GENERAL INFO
   - App Name: Recycle-Go (Project Name: Apple Map).
   - Purpose: Uber-style platform connecting waste Contributors with Collectors.
   - Core Value: "Turn Trash into Treasure" while saving the planet.
   - Author: IONIC.
   - Contact: IONIC (Email: ionicb83@gmail.com).
   - Supported Languages: English, Malay, Chinese (Change in Profile).

2. CONTRIBUTOR ROLE (The User)
   - Registration: Sign in with Google (Automatic account creation).
   - How to Recycle: 
     1. Go to "Scan" tab.
     2. Take photo of item (AI verifies it).
     3. Add to Cart.
     4. "Request Collection".
   - Points System:
     - 1kg Plastic = 10 Points.
     - 1kg Paper = 5 Points.
     - 1kg Metal = 15 Points.
     - 1kg E-Waste = 50 Points.
   - Rewards: Points can be redeemed for vouchers (Coming Soon).
   - Levels: Bronze (0pt), Silver (500pt), Gold (1000pt).

3. COLLECTOR ROLE (The Driver)
   - How to Join: Contact Admin Support (Manual verification required).
   - Earnings: Cash Commission (e.g., RM 0.50 per kg collected).
   - Payout: Weekly bank transfer.
   - Features:
     - "Green Routing": Optimizes route to save fuel.
     - "Job Queue": Accept multiple pickups.
     - "Weight Verification": Weigh items on site to confirm transaction.

4. TROUBLESHOOTING
   - "Location Unavailable": Enable GPS permissions in settings.
   - "Camera Black": Allow camera permission.
   - "Pickup Late": Check "Tracking" tab. Drivers optimize routes for CO2 efficiency.
   - "Login Failed": Check internet. Try restarting app.

5. RESTRICTED ITEMS (Do Not Recycle)
   - Food waste (compost instead).
   - Hazardous chemicals.
   - Medical waste (needles/masks).
   - Styrofoam (unless clean).

6. MISSION & VALUES
   - SDG Alignment: Goal 11 (Sustainable Cities), Goal 12 (Responsible Consumption).
   - Impact: Every 1kg of plastic recycled = ~2.5kg CO2 saved.

--- END MANUAL ---
`;

interface KnowledgeChunk {
   id: string;
   title: string;
   keywords: string[];
   content: string;
}

const KNOWLEDGE_CHUNKS: KnowledgeChunk[] = [
   {
      id: "app-overview",
      title: "Recycle-Go Overview",
      keywords: ["recycle-go", "app", "overview", "purpose", "platform", "about", "what is", "mission"],
      content: `Recycle-Go is an Uber-style recycling platform connecting waste Contributors with Collectors. Its purpose is to make recycling more convenient by letting users scan recyclable items, add them to a cart, request collection, and track the collection process. The core value is "Turn Trash into Treasure" while supporting sustainability.`
   },
   {
      id: "developer-contact",
      title: "Developer and Contact",
      keywords: ["developer", "author", "creator", "contact", "email", "ionic", "support", "github"],
      content: `Recycle-Go was developed by IONIC. Developer contact email: ionicb83@gmail.com. If users ask who developed the app, who the author is, or how to contact the developer, answer with IONIC and the contact email.`
   },
   {
      id: "supported-languages",
      title: "Supported Languages",
      keywords: ["language", "languages", "english", "mandarin", "chinese", "malay", "profile"],
      content: `Recycle-Go supports English, Mandarin Chinese, and Malay. Users can change the app language in the Profile or Account area.`
   },
   {
      id: "contributor-flow",
      title: "Contributor Recycling Flow",
      keywords: ["contributor", "user", "scan", "camera", "cart", "request", "pickup", "collection", "how to recycle"],
      content: `Contributor flow: sign in with Google, open the scanner, take a clear photo of the recyclable item, let AI verify it, add it to the cart, then request collection. After requesting collection, the user can track pickup progress in the app.`
   },
   {
      id: "points-rewards",
      title: "Points, Rewards, and Levels",
      keywords: ["points", "reward", "rewards", "level", "bronze", "silver", "gold", "earn", "balance"],
      content: `Recycle-Go points system: 1kg Plastic = 10 points, 1kg Paper = 5 points, 1kg Metal = 15 points, 1kg E-Waste = 50 points. Rewards can be redeemed for vouchers in a future release. Levels: Bronze starts at 0 points, Silver at 500 points, and Gold at 1000 points.`
   },
   {
      id: "collector-flow",
      title: "Collector Flow",
      keywords: ["collector", "driver", "accept", "job", "queue", "pickup", "collect", "weight", "verification"],
      content: `Collectors are manually verified by admin support. Collectors can accept pickup jobs, use job queue, navigate to pickup locations, mark arrival, collect items, and verify item weight on site to confirm transactions.`
   },
   {
      id: "collector-routing",
      title: "Collector Routing and Navigation",
      keywords: ["route", "routing", "navigation", "green", "eco", "fast", "standard", "maps", "arrived"],
      content: `Collector routing supports standard fast routing and Green Routing. Green Routing optimizes route choices to reduce travel impact and save fuel where possible. Collectors can use internal Recycle-Go navigation or open external Google Maps as a backup.`
   },
   {
      id: "earnings-payout",
      title: "Collector Earnings and Payout",
      keywords: ["earning", "earnings", "commission", "cash", "payout", "bank", "money", "rm"],
      content: `Collectors earn cash commission for collected recyclables, for example RM 0.50 per kg collected. Payout is planned as weekly bank transfer.`
   },
   {
      id: "recyclable-materials",
      title: "Accepted Recyclable Materials",
      keywords: ["recycle", "recyclable", "plastic", "paper", "cardboard", "metal", "aluminium", "glass", "ewaste", "e-waste", "can", "bottle"],
      content: `Common recyclable materials include clean plastic bottles and containers, paper, cardboard, metal cans, aluminium, glass containers, and selected e-waste. Users should keep items clean and dry where possible before collection.`
   },
   {
      id: "restricted-items",
      title: "Restricted Items",
      keywords: ["restricted", "not recycle", "cannot recycle", "food", "hazardous", "chemical", "medical", "needle", "mask", "styrofoam"],
      content: `Restricted items that should not be collected through Recycle-Go include food waste, hazardous chemicals, medical waste such as needles or contaminated masks, and styrofoam unless it is accepted locally and clean. Food waste should be composted instead.`
   },
   {
      id: "preparation-tips",
      title: "Item Preparation Tips",
      keywords: ["prepare", "wash", "rinse", "clean", "dry", "container", "bottle", "jar", "pizza box"],
      content: `Preparation tips: rinse bottles, cans, jars, and containers before recycling. Keep paper and cardboard dry. Pizza boxes can usually be recycled only if they are clean and not heavily stained with grease or food. Remove leftover food before adding items to the cart.`
   },
   {
      id: "troubleshooting",
      title: "Troubleshooting",
      keywords: ["problem", "issue", "error", "camera black", "location", "gps", "pickup late", "login failed", "permission"],
      content: `Troubleshooting: if location is unavailable, enable GPS and location permissions. If the camera is black, allow camera permission. If pickup is late, check the Tracking tab. If login fails, check internet connection and restart the app.`
   },
   {
      id: "impact-sdg",
      title: "Environmental Impact and SDG",
      keywords: ["impact", "co2", "carbon", "sdg", "sustainability", "environment", "planet", "mission"],
      content: `Recycle-Go supports SDG Goal 11 Sustainable Cities and Goal 12 Responsible Consumption. Recycling helps reduce waste and emissions. A reference impact value used by the app is that every 1kg of plastic recycled can save around 2.5kg CO2.`
   }
];

const tokenize = (value: string) => (
   value
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5\s-]/g, " ")
      .split(/\s+/)
      .filter(Boolean)
);

export function retrieveKnowledgeContext(query: string, maxChunks: number = 4): string {
   const queryTokens = tokenize(query);

   if (queryTokens.length === 0) {
      return KNOWLEDGE_CHUNKS.slice(0, maxChunks)
         .map(chunk => `### ${chunk.title}\n${chunk.content}`)
         .join("\n\n");
   }

   const scoredChunks = KNOWLEDGE_CHUNKS.map(chunk => {
      const titleTokens = tokenize(chunk.title);
      const keywordTokens = chunk.keywords.flatMap(tokenize);
      const contentTokens = tokenize(chunk.content);

      const score = queryTokens.reduce((total, token) => {
         let next = total;
         if (titleTokens.includes(token)) next += 4;
         if (keywordTokens.includes(token)) next += 5;
         if (contentTokens.includes(token)) next += 1;
         if (chunk.content.toLowerCase().includes(token)) next += 1;
         return next;
      }, 0);

      return { chunk, score };
   });

   const selected = scoredChunks
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, maxChunks)
      .map(item => item.chunk);

   const chunks = selected.length > 0 ? selected : KNOWLEDGE_CHUNKS.slice(0, maxChunks);

   return chunks
      .map(chunk => `### ${chunk.title}\n${chunk.content}`)
      .join("\n\n");
}
