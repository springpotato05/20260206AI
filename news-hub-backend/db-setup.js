/**
 * db-setup.js
 * Connects to MongoDB Atlas, creates the articles + chats collections,
 * applies all indexes, inserts one sample document per collection,
 * and prints a full verification report.
 */

require("dotenv").config();
const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const mongoose = require("mongoose");
const Article = require("./models/Article");
const Chat = require("./models/Chat");

const PASS = "✅";
const FAIL = "❌";
const INFO = "   ";

async function connect() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(`${PASS} Connected to MongoDB`);
  console.log(`${INFO} Host    : ${mongoose.connection.host}`);
  console.log(`${INFO} Database: ${mongoose.connection.name}`);
}

async function setupArticles() {
  console.log("\n━━━ Articles Collection ━━━");

  // syncIndexes creates missing indexes and drops stale ones
  await Article.syncIndexes();
  console.log(`${PASS} Indexes synced`);

  const indexes = await Article.collection.indexes();
  indexes.forEach((idx) => {
    const keys = JSON.stringify(idx.key);
    const flags = [
      idx.unique ? "unique" : null,
      idx.sparse ? "sparse" : null,
      idx.background ? "background" : null,
    ]
      .filter(Boolean)
      .join(", ");
    console.log(`${INFO} Index: ${idx.name.padEnd(35)} keys=${keys}${flags ? "  [" + flags + "]" : ""}`);
  });

  // Insert a sample article
  const sample = await Article.findOneAndUpdate(
    { sourceUrl: "https://example.com/sample-article" },
    {
      $setOnInsert: {
        title: "Sample Article: AI Reshapes the Tech Landscape",
        coverImage: "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=800",
        publisherName: "TechCrunch",
        publisherLogo: "https://img.icons8.com/color/48/t.png",
        authorName: "Jane Doe",
        datePosted: new Date(),
        quickSummary: "A quick look at how AI is transforming tech.",
        detailedSummary: "Artificial intelligence continues to reshape every corner of the technology industry, from developer tooling to consumer products.",
        whyItMatters: "Understanding these shifts helps engineers and founders stay ahead of the curve.",
        sourceUrl: "https://example.com/sample-article",
        originalContent: "Full article content would go here.",
        category: "AI",
      },
    },
    { upsert: true, new: true, runValidators: true }
  );
  console.log(`${PASS} Sample article upserted  _id=${sample._id}  category="${sample.category}"`);
}

async function setupChats() {
  console.log("\n━━━ Chats Collection ━━━");

  await Chat.syncIndexes();
  console.log(`${PASS} Indexes synced`);

  const indexes = await Chat.collection.indexes();
  indexes.forEach((idx) => {
    const keys = JSON.stringify(idx.key);
    console.log(`${INFO} Index: ${idx.name.padEnd(35)} keys=${keys}`);
  });

  // Fetch the sample article to link the chat to
  const article = await Article.findOne({ sourceUrl: "https://example.com/sample-article" });

  const sample = await Chat.findOneAndUpdate(
    { sessionId: "setup-test-session" },
    {
      $setOnInsert: {
        sessionId: "setup-test-session",
        articleId: article._id,
        articleTitle: article.title,
        messages: [
          { id: "msg-1", text: "Tell me more about this article.", isUser: true, timestamp: new Date() },
          { id: "msg-2", text: "Sure! This article discusses how AI is transforming tech.", isUser: false, timestamp: new Date() },
        ],
      },
    },
    { upsert: true, new: true }
  );
  console.log(`${PASS} Sample chat upserted     _id=${sample._id}  messages=${sample.messages.length}`);
}

async function verifyCollections() {
  console.log("\n━━━ Collection Summary ━━━");
  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  const names = collections.map((c) => c.name);

  for (const name of ["articles", "chats"]) {
    if (names.includes(name)) {
      const count = await db.collection(name).countDocuments();
      console.log(`${PASS} "${name}" exists  (${count} document${count !== 1 ? "s" : ""})`);
    } else {
      console.log(`${FAIL} "${name}" NOT found`);
    }
  }
}

(async () => {
  console.log("═══════════════════════════════════════════════");
  console.log("        News Hub — Database Setup              ");
  console.log("═══════════════════════════════════════════════");

  try {
    await connect();
    await setupArticles();
    await setupChats();
    await verifyCollections();
    console.log("\n═══════════════════════════════════════════════");
    console.log("          Setup Complete — All Green!          ");
    console.log("═══════════════════════════════════════════════\n");
  } catch (err) {
    console.error(`\n${FAIL} Setup failed: ${err.message}`);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
})();
