require("dotenv").config();
// Force Google DNS — system DNS doesn't support SRV lookups
const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const axios = require("axios");
const { GoogleGenerativeAI } = require("@google/generative-ai");

// Processed articles model (AI-enriched, used by the frontend)
const Article = require("./models/Article");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3001;
const NEWS_API_KEY = process.env.NEWS_API_KEY;
const MONGODB_URI = process.env.MONGODB_URI;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// ─── MongoDB Connection ────────────────────────────────────────────────────────
mongoose
  .connect(MONGODB_URI)
  .then(() => console.log("✅ MongoDB connected successfully"))
  .catch((err) => console.error("❌ MongoDB connection error:", err.message));

// ─── Gemini AI Client ──────────────────────────────────────────────────────────
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);

const CHAT_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash-lite",
  "gemini-flash-lite-latest",
];

async function callGemini(prompt) {
  for (const modelName of CHAT_MODELS) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(prompt);
      return result.response.text();
    } catch (err) {
      const isQuota =
        err.message?.includes("429") ||
        err.message?.includes("quota") ||
        err.message?.includes("RESOURCE_EXHAUSTED");
      if (isQuota && CHAT_MODELS.indexOf(modelName) < CHAT_MODELS.length - 1) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      throw err;
    }
  }
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    mongodb: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    timestamp: new Date().toISOString(),
  });
});

// ── Processed Articles (AI-enriched) ─────────────────────────────────────────

// GET /api/articles — list the latest 10 AI-processed articles
app.get("/api/articles", async (req, res) => {
  try {
    const articles = await Article.find()
      .sort({ datePosted: -1 })
      .limit(10)
      .lean();
    res.json({ articles });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/articles/:id — single article by MongoDB _id
app.get("/api/articles/:id", async (req, res) => {
  try {
    const article = await Article.findById(req.params.id).lean();
    if (!article) return res.status(404).json({ error: "Article not found" });
    res.json({ article });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/articles/refresh — trigger the fetch-and-process pipeline
app.post("/api/articles/refresh", async (req, res) => {
  try {
    // Run the pipeline as a child process so the HTTP response returns immediately
    const { spawn } = require("child_process");
    const child = spawn("node", ["fetch-and-process.js"], {
      cwd: __dirname,
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    res.json({ message: "Article refresh started in background." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── NewsAPI proxy (kept for optional direct access) ───────────────────────────

// GET /api/top-headlines
app.get("/api/top-headlines", async (req, res) => {
  try {
    const { country = "us", category, sources, q, pageSize = 20, page = 1 } = req.query;
    const params = { apiKey: NEWS_API_KEY, pageSize, page };
    if (sources) {
      params.sources = sources;
    } else {
      if (country) params.country = country;
      if (category) params.category = category;
    }
    if (q) params.q = q;

    const response = await axios.get("https://newsapi.org/v2/top-headlines", { params });
    res.json(response.data);
  } catch (err) {
    const msg = err.response?.data?.message || err.message;
    res.status(500).json({ error: msg });
  }
});

// GET /api/sources
app.get("/api/sources", async (req, res) => {
  try {
    const { category, language, country } = req.query;
    const params = { apiKey: NEWS_API_KEY };
    if (category) params.category = category;
    if (language) params.language = language;
    if (country) params.country = country;

    const response = await axios.get("https://newsapi.org/v2/top-headlines/sources", { params });
    res.json(response.data);
  } catch (err) {
    const msg = err.response?.data?.message || err.message;
    res.status(500).json({ error: msg });
  }
});

// ── Gemini Chat ───────────────────────────────────────────────────────────────

// POST /api/chat — AI chat with full article context loaded
app.post("/api/chat", async (req, res) => {
  try {
    const { message, articleId, articleTitle, articleContent } = req.body;
    if (!message) return res.status(400).json({ error: "message is required" });

    let context = "";

    // If articleId provided, load the full article from DB for rich context
    if (articleId) {
      try {
        const article = await Article.findById(articleId).lean();
        if (article) {
          context = `
Article Title: ${article.title}
Publisher: ${article.publisherName}
Category: ${article.category}
Date: ${new Date(article.datePosted).toLocaleDateString()}

Quick Summary:
${article.quickSummary}

Detailed Summary:
${article.detailedSummary}

Original Content:
${article.originalContent || ""}
          `.trim();
        }
      } catch (_) {
        // Fall back to inline context if ID lookup fails
      }
    }

    // Fall back to inline context passed directly from the client
    if (!context && (articleTitle || articleContent)) {
      context = [
        articleTitle && `Article Title: ${articleTitle}`,
        articleContent && `Article Content:\n${articleContent}`,
      ]
        .filter(Boolean)
        .join("\n\n");
    }

    const prompt = context
      ? `You are a knowledgeable AI news assistant. The user is reading the following tech article and wants to discuss it in depth.

${context}

User question: ${message}

Provide a clear, insightful, and concise answer. Reference specific details from the article where relevant.`
      : message;

    const reply = await callGemini(prompt);
    res.json({ reply });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Start Server ──────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 News Hub backend running on http://localhost:${PORT}`);
  console.log(`   Health:   GET  http://localhost:${PORT}/api/health`);
  console.log(`   Articles: GET  http://localhost:${PORT}/api/articles`);
  console.log(`   Refresh:  POST http://localhost:${PORT}/api/articles/refresh`);
});
