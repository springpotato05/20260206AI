import type { Article } from "@/data/articles";

const BASE = "/api";

export async function fetchArticles(): Promise<Article[]> {
  const res = await fetch(`${BASE}/articles`);
  if (!res.ok) throw new Error(`Failed to fetch articles: ${res.statusText}`);
  const data = await res.json();
  return data.articles as Article[];
}

export async function fetchArticleById(id: string): Promise<Article> {
  const res = await fetch(`${BASE}/articles/${id}`);
  if (!res.ok) throw new Error(`Failed to fetch article: ${res.statusText}`);
  const data = await res.json();
  return data.article as Article;
}

export async function sendChatMessage(
  message: string,
  articleId: string,
  articleTitle: string,
  articleContent: string
): Promise<string> {
  const res = await fetch(`${BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, articleId, articleTitle, articleContent }),
  });
  if (!res.ok) throw new Error(`Chat request failed: ${res.statusText}`);
  const data = await res.json();
  return data.reply as string;
}
