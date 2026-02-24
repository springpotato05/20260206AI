import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ArrowLeft, ExternalLink, Loader2, AlertCircle } from "lucide-react";
import { fetchArticleById } from "@/lib/api";
import ChatBot from "@/components/ChatBot";

const ArticlePage = () => {
  const { id } = useParams<{ id: string }>();

  const { data: article, isLoading, isError } = useQuery({
    queryKey: ["article", id],
    queryFn: () => fetchArticleById(id!),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isError || !article) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background">
        <AlertCircle className="h-10 w-10 text-destructive" />
        <p className="text-muted-foreground">Article not found.</p>
        <Link to="/" className="text-sm text-primary hover:underline">
          ← Back to News
        </Link>
      </div>
    );
  }

  const timeAgo = formatDistanceToNow(new Date(article.datePosted), { addSuffix: true });
  const paragraphs = article.detailedSummary.split("\n\n").filter(Boolean);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          <Link
            to="/"
            className="flex items-center gap-2 text-sm text-primary hover:text-primary/80 transition-colors"
          >
            <ArrowLeft size={16} />
            Back to News
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8">
        {/* Cover image */}
        <div className="relative mb-6 overflow-hidden rounded-xl">
          {article.coverImage ? (
            <img
              src={article.coverImage}
              alt={article.title}
              className="h-72 w-full object-cover sm:h-96"
            />
          ) : (
            <div className="flex h-72 w-full items-center justify-center bg-muted sm:h-96">
              <span className="text-4xl font-bold text-muted-foreground/30">
                {article.publisherName.charAt(0)}
              </span>
            </div>
          )}
          <span className="absolute left-4 top-4 rounded-full bg-primary/90 px-3 py-1 text-xs font-medium text-primary-foreground backdrop-blur-sm">
            {article.category}
          </span>
        </div>

        {/* Title */}
        <h1 className="mb-4 text-2xl font-bold leading-tight text-foreground sm:text-3xl">
          {article.title}
        </h1>

        {/* Meta */}
        <div className="mb-8 flex items-center gap-3 border-b border-border pb-6">
          {article.publisherLogo ? (
            <img
              src={article.publisherLogo}
              alt={article.publisherName}
              className="h-8 w-8 rounded-full object-contain bg-muted p-0.5"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
              {article.publisherName.charAt(0)}
            </div>
          )}
          <div>
            <p className="text-sm font-medium text-foreground">{article.publisherName}</p>
            <p className="text-xs text-muted-foreground">
              {article.authorName && `By ${article.authorName} · `}
              {timeAgo}
            </p>
          </div>
        </div>

        {/* Quick summary callout */}
        {article.quickSummary && (
          <div className="mb-6 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
            <p className="text-sm font-medium text-primary/80">TL;DR</p>
            <p className="mt-1 text-sm leading-relaxed text-foreground">
              {article.quickSummary}
            </p>
          </div>
        )}

        {/* Detailed summary paragraphs */}
        <div className="mb-8 space-y-4">
          {paragraphs.map((p, i) => (
            <p key={i} className="text-base leading-relaxed text-muted-foreground">
              {p}
            </p>
          ))}
        </div>

        {/* Read full article */}
        <a
          href={article.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Read Full Article
          <ExternalLink size={16} />
        </a>
      </main>

      <ChatBot
        articleId={article._id}
        articleTitle={article.title}
        articleContent={`${article.quickSummary}\n\n${article.detailedSummary}\n\n${article.originalContent || ""}`}
      />
    </div>
  );
};

export default ArticlePage;
