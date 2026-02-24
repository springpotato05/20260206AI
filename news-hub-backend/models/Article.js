const mongoose = require("mongoose");

const CATEGORIES = ["AI", "Technology", "Startups", "Funding", "Machine Learning"];

const articleSchema = new mongoose.Schema(
  {
    // ── Core fields ─────────────────────────────────────────────────────────
    title: {
      type: String,
      required: [true, "title is required"],
      trim: true,
    },
    coverImage: {
      type: String,
      trim: true,
      validate: {
        validator: (v) => !v || /^https?:\/\/.+/.test(v),
        message: "coverImage must be a valid URL",
      },
    },
    publisherName: {
      type: String,
      required: [true, "publisherName is required"],
      trim: true,
    },
    publisherLogo: {
      type: String,
      trim: true,
      validate: {
        validator: (v) => !v || /^https?:\/\/.+/.test(v),
        message: "publisherLogo must be a valid URL",
      },
    },
    authorName: {
      type: String,
      trim: true,
    },
    datePosted: {
      type: Date,
      required: [true, "datePosted is required"],
    },

    // ── AI-processed content ─────────────────────────────────────────────────
    quickSummary: {
      type: String,
      trim: true,
    },
    detailedSummary: {
      type: String,
      trim: true,
    },
    whyItMatters: {
      type: String,
      trim: true,
    },

    // ── Metadata ─────────────────────────────────────────────────────────────
    sourceUrl: {
      type: String,
      required: [true, "sourceUrl is required"],
      unique: true,
      trim: true,
      validate: {
        validator: (v) => /^https?:\/\/.+/.test(v),
        message: "sourceUrl must be a valid URL",
      },
    },
    originalContent: {
      type: String,
    },
    category: {
      type: String,
      required: [true, "category is required"],
      enum: {
        values: CATEGORIES,
        message: `category must be one of: ${CATEGORIES.join(", ")}`,
      },
    },
  },
  {
    timestamps: true, // adds createdAt + updatedAt automatically
    collection: "articles",
  }
);

// ── Indexes ──────────────────────────────────────────────────────────────────
// Compound index: category + date (queries like "latest AI articles")
articleSchema.index({ category: 1, datePosted: -1 });

// Performance: newest articles first across all categories
articleSchema.index({ datePosted: -1 });

// Text search across title, summaries, and publisher
articleSchema.index(
  { title: "text", quickSummary: "text", detailedSummary: "text", publisherName: "text" },
  { name: "article_text_search" }
);

module.exports = mongoose.model("Article", articleSchema);
module.exports.CATEGORIES = CATEGORIES;
