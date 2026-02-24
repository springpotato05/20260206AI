const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
    },
    text: {
      type: String,
      required: [true, "message text is required"],
    },
    isUser: {
      type: Boolean,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false } // messages are sub-documents; no separate _id needed
);

const chatSchema = new mongoose.Schema(
  {
    // ── Session management ────────────────────────────────────────────────────
    sessionId: {
      type: String,
      required: [true, "sessionId is required"],
      index: true,
    },
    articleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Article",
      required: [true, "articleId is required"],
    },

    // ── Conversation history ──────────────────────────────────────────────────
    messages: {
      type: [messageSchema],
      default: [],
    },

    // ── Metadata ──────────────────────────────────────────────────────────────
    articleTitle: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true, // adds createdAt + updatedAt
    collection: "chats",
  }
);

// ── Indexes ──────────────────────────────────────────────────────────────────
// Retrieve all sessions for a user, ordered by most recent activity
chatSchema.index({ sessionId: 1, createdAt: -1 });

// Retrieve all chats for a given article, ordered by creation time
chatSchema.index({ articleId: 1, createdAt: -1 });

module.exports = mongoose.model("Chat", chatSchema);
