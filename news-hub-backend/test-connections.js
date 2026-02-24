require("dotenv").config();
// Force Google DNS — system DNS doesn't support SRV lookups
const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const mongoose = require("mongoose");
const axios = require("axios");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const NEWS_API_KEY = process.env.NEWS_API_KEY;
const MONGODB_URI = process.env.MONGODB_URI;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const PASS = "✅ PASS";
const FAIL = "❌ FAIL";

async function testNewsAPI() {
  console.log("\n━━━ 1. News API (/top-headlines) ━━━");
  try {
    const res = await axios.get("https://newsapi.org/v2/top-headlines", {
      params: { apiKey: NEWS_API_KEY, country: "us", pageSize: 3 },
    });
    const { status, totalResults, articles } = res.data;
    console.log(`${PASS} Status: ${status}`);
    console.log(`   Total results: ${totalResults}`);
    console.log(`   First headline: "${articles[0]?.title}"`);
  } catch (err) {
    console.log(`${FAIL} ${err.response?.data?.message || err.message}`);
  }

  console.log("\n━━━ 2. News API (/everything — Apple, sorted by popularity) ━━━");
  try {
    const today = new Date().toISOString().slice(0, 10);
    const res = await axios.get("https://newsapi.org/v2/everything", {
      params: {
        apiKey: NEWS_API_KEY,
        q: "Apple",
        from: today,
        sortBy: "popularity",
        pageSize: 3,
      },
    });
    const { status, totalResults, articles } = res.data;
    console.log(`${PASS} Status: ${status}`);
    console.log(`   Total results today about Apple: ${totalResults}`);
    articles.forEach((a, i) =>
      console.log(`   [${i + 1}] ${a.source.name} — "${a.title}"`)
    );
  } catch (err) {
    console.log(`${FAIL} ${err.response?.data?.message || err.message}`);
  }

  console.log("\n━━━ 3. News API (/sources — BBC News) ━━━");
  try {
    const res = await axios.get("https://newsapi.org/v2/top-headlines/sources", {
      params: { apiKey: NEWS_API_KEY },
    });
    const bbc = res.data.sources.find((s) => s.id === "bbc-news");
    if (bbc) {
      console.log(`${PASS} Found BBC News source`);
      console.log(`   ID: ${bbc.id} | Name: ${bbc.name} | URL: ${bbc.url}`);
    } else {
      console.log(`${PASS} Sources endpoint works (${res.data.sources.length} sources returned)`);
    }
  } catch (err) {
    console.log(`${FAIL} ${err.response?.data?.message || err.message}`);
  }
}

async function testMongoDB() {
  console.log("\n━━━ 4. MongoDB Connection ━━━");
  try {
    await mongoose.connect(MONGODB_URI);
    console.log(`${PASS} Connected to MongoDB`);
    console.log(`   Host: ${mongoose.connection.host}`);
    console.log(`   Database: ${mongoose.connection.name}`);

    // Write and read a test document
    const TestSchema = new mongoose.Schema({ ping: String, ts: Date });
    const TestModel = mongoose.models.ConnectionTest || mongoose.model("ConnectionTest", TestSchema);
    const doc = await TestModel.create({ ping: "pong", ts: new Date() });
    console.log(`   Write test: inserted _id ${doc._id}`);
    const found = await TestModel.findById(doc._id);
    console.log(`   Read test: retrieved ping="${found.ping}"`);
    await TestModel.deleteOne({ _id: doc._id });
    console.log(`   Cleanup: document deleted`);
  } catch (err) {
    console.log(`${FAIL} ${err.message}`);
  } finally {
    await mongoose.disconnect();
  }
}

async function testGemini() {
  console.log("\n━━━ 5. Gemini AI (gemini-1.5-flash) ━━━");
  try {
    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    // Try gemini-2.0-flash first; fall back to gemini-flash-lite-latest if quota exceeded
    let model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    let result;
    try {
      result = await model.generateContent("In one sentence, explain what a news aggregator app does.");
    } catch (quotaErr) {
      if (quotaErr.message.includes("429") || quotaErr.message.includes("quota")) {
        console.log("   ⚠  gemini-2.0-flash daily quota hit — trying gemini-flash-lite-latest …");
        model = genAI.getGenerativeModel({ model: "gemini-flash-lite-latest" });
        result = await model.generateContent("In one sentence, explain what a news aggregator app does.");
      } else {
        throw quotaErr;
      }
    }
    const text = result.response.text();
    console.log(`${PASS} Gemini responded:`);
    console.log(`   "${text.trim()}"`);
  } catch (err) {
    console.log(`${FAIL} ${err.message}`);
  }
}

(async () => {
  console.log("═══════════════════════════════════════════════");
  console.log("     News Hub — Connection Verification Test    ");
  console.log("═══════════════════════════════════════════════");

  await testNewsAPI();
  await testMongoDB();
  await testGemini();

  console.log("\n═══════════════════════════════════════════════");
  console.log("                  Test Complete                ");
  console.log("═══════════════════════════════════════════════\n");
  process.exit(0);
})();
