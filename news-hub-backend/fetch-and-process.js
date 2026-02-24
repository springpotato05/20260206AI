require("dotenv").config();
const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const axios = require("axios");
const mongoose = require("mongoose");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const ProcessedArticle = require("./models/Article");

const NEWS_API_KEY = process.env.NEWS_API_KEY;
const MONGODB_URI = process.env.MONGODB_URI;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Top tech publishers supported by NewsAPI
const TOP_TECH_SOURCES =
  "techcrunch,the-verge,wired,ars-technica,the-next-web,engadget,venturebeat";

// Domain map for publisher favicons
const SOURCE_DOMAINS = {
  techcrunch: "techcrunch.com",
  "the-verge": "theverge.com",
  wired: "wired.com",
  "ars-technica": "arstechnica.com",
  "the-next-web": "thenextweb.com",
  engadget: "engadget.com",
  venturebeat: "venturebeat.com",
};

function getPublisherLogo(sourceId, sourceName) {
  const domain =
    SOURCE_DOMAINS[sourceId] ||
    `${sourceName.toLowerCase().replace(/\s+/g, "")}.com`;
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
}

// ─── Step 1: Fetch raw articles from NewsAPI ─────────────────────────────────
async function fetchRawArticles() {
  const response = await axios.get("https://newsapi.org/v2/everything", {
    params: {
      apiKey: NEWS_API_KEY,
      sources: TOP_TECH_SOURCES,
      q: "AI OR artificial intelligence OR machine learning OR LLM OR OpenAI OR Google OR tech",
      pageSize: 30,
      sortBy: "publishedAt",
      language: "en",
    },
  });

  const articles = (response.data.articles || []).filter(
    (a) => a.title && a.title !== "[Removed]" && a.url
  );

  console.log(`   Fetched ${articles.length} raw articles from NewsAPI`);
  return articles;
}

// Models to try in order (most capable → lightest, across quota buckets)
const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash-lite",
  "gemini-flash-lite-latest",
];

async function callGeminiWithFallback(genAI, prompt) {
  for (const modelName of GEMINI_MODELS) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(prompt);
      return result.response.text();
    } catch (err) {
      const isQuota =
        err.message?.includes("429") ||
        err.message?.includes("quota") ||
        err.message?.includes("RESOURCE_EXHAUSTED");
      if (isQuota && GEMINI_MODELS.indexOf(modelName) < GEMINI_MODELS.length - 1) {
        console.log(`   ⚠ Model ${modelName} quota hit — trying next model…`);
        // Brief pause before trying next model
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      throw err;
    }
  }
}

// ─── Step 2: AI selects the best 10 articles ─────────────────────────────────
async function selectBestArticles(genAI, rawArticles) {
  const articleList = rawArticles
    .map(
      (a, i) =>
        `[${i}] "${a.title}" — ${a.source?.name} — ${a.description || ""}`
    )
    .join("\n");

  const prompt = `You are a senior tech news curator specializing in AI and emerging technology.

Here are ${rawArticles.length} recent articles from top tech publishers:

${articleList}

Select exactly 10 of the most relevant, insightful, and newsworthy articles. Prioritize:
- Artificial intelligence, LLMs, generative AI
- Machine learning breakthroughs
- Major tech company product launches or strategy moves
- Startups and funding in tech/AI space
- Developer tools and platforms

Exclude: opinion pieces that lack substance, duplicate stories, non-tech content.

Respond ONLY with a JSON array of the selected indices (0-based). Example: [0, 3, 5, 7, 9, 12, 14, 17, 21, 24]`;

  const text = (await callGeminiWithFallback(genAI, prompt)).trim();

  const match = text.match(/\[[\d\s,]+\]/);
  if (!match) throw new Error(`Could not parse article selection: ${text}`);

  const indices = JSON.parse(match[0]);
  const selected = indices
    .slice(0, 10)
    .map((i) => rawArticles[i])
    .filter(Boolean);

  console.log(`   AI selected ${selected.length} articles`);
  return selected;
}

// ─── Step 3: Generate summaries for all selected articles in one batch ────────
async function generateSummaries(genAI, selectedArticles) {
  const articlesJson = selectedArticles.map((a, i) => ({
    index: i,
    title: a.title,
    source: a.source?.name,
    description: a.description || "",
    content: (a.content || "").replace(/\[\+\d+ chars\]$/, "").trim(),
  }));

  const prompt = `You are a professional tech journalist. For each of the following ${selectedArticles.length} articles, generate summaries and classify the category.

Articles:
${JSON.stringify(articlesJson, null, 2)}

For EACH article, produce:
1. "quickSummary": 2–3 sentence engaging preview for a news card (punchy, informative)
2. "detailedSummary": 3–4 paragraph in-depth summary for the full article page. Separate paragraphs with \\n\\n. Be thorough and insightful.
3. "category": exactly one of: AI, Technology, Startups, Funding, Machine Learning

Respond ONLY with a valid JSON array, one object per article, in the same order:
[
  {
    "index": 0,
    "quickSummary": "...",
    "detailedSummary": "paragraph1\\n\\nparagraph2\\n\\nparagraph3",
    "category": "AI"
  },
  ...
]`;

  const text = (await callGeminiWithFallback(genAI, prompt)).trim();

  // Extract the JSON array from the response
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) throw new Error(`Could not parse summaries: ${text}`);

  const summaries = JSON.parse(jsonMatch[0]);
  console.log(`   AI generated summaries for ${summaries.length} articles`);
  return summaries;
}

// ─── Step 4: Save processed articles to MongoDB ───────────────────────────────
async function saveToDatabase(selectedArticles, summaries) {
  let saved = 0;
  let skipped = 0;
  let failed = 0;

  for (const summary of summaries) {
    const raw = selectedArticles[summary.index];
    if (!raw) continue;

    const sourceId = raw.source?.id || "";
    const sourceName = raw.source?.name || "Unknown";

    const articleData = {
      title: raw.title,
      coverImage: raw.urlToImage || null,
      publisherName: sourceName,
      publisherLogo: getPublisherLogo(sourceId, sourceName),
      authorName: raw.author || sourceName,
      datePosted: new Date(raw.publishedAt),
      quickSummary: summary.quickSummary,
      detailedSummary: summary.detailedSummary,
      sourceUrl: raw.url,
      originalContent:
        raw.content || raw.description || summary.detailedSummary,
      category: summary.category || "Technology",
    };

    try {
      await ProcessedArticle.findOneAndUpdate(
        { sourceUrl: articleData.sourceUrl },
        articleData,
        { upsert: true, new: true, runValidators: true }
      );
      saved++;
    } catch (err) {
      if (err.code === 11000) {
        skipped++;
      } else {
        console.error(`   ⚠ Failed to save "${raw.title}": ${err.message}`);
        failed++;
      }
    }
  }

  return { saved, skipped, failed };
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log("🔌 Connecting to MongoDB...");
  await mongoose.connect(MONGODB_URI);
  console.log("✅ MongoDB connected");

  const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);

  console.log("\n📰 Step 1: Fetching articles from top tech publishers...");
  const rawArticles = await fetchRawArticles();

  if (rawArticles.length === 0) {
    console.error("❌ No articles fetched. Check your NEWS_API_KEY.");
    process.exit(1);
  }

  console.log("\n🤖 Step 2: AI selecting the best 10 articles...");
  const selectedArticles = await selectBestArticles(genAI, rawArticles);

  console.log("\n✍️  Step 3: AI generating quick & detailed summaries...");
  const summaries = await generateSummaries(genAI, selectedArticles);

  console.log("\n💾 Step 4: Saving to MongoDB...");
  const { saved, skipped, failed } = await saveToDatabase(
    selectedArticles,
    summaries
  );

  console.log(`\n✅ Done!`);
  console.log(`   Saved:    ${saved} new articles`);
  console.log(`   Skipped:  ${skipped} duplicates`);
  console.log(`   Failed:   ${failed} errors`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("❌ Fatal error:", err.message);
  process.exit(1);
});
