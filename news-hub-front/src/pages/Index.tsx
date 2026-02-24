import { useQuery } from "@tanstack/react-query";
import { Zap, RefreshCw, AlertCircle, Loader2 } from "lucide-react";
import NewsCard from "@/components/NewsCard";
import { fetchArticles } from "@/lib/api";

const Index = () => {
  const { data: articles, isLoading, isError, refetch } = useQuery({
    queryKey: ["articles"],
    queryFn: fetchArticles,
    staleTime: 1000 * 60 * 5, // consider data fresh for 5 minutes
  });

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-4 py-4">
          <Zap className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            News<span className="text-primary">Hub</span>
          </h1>
          <span className="ml-2 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
            AI-Curated
          </span>
        </div>
      </header>

      {/* News Grid */}
      <main className="mx-auto max-w-6xl px-4 py-8">
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Loading AI-curated articles…</p>
          </div>
        )}

        {isError && (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <AlertCircle className="h-10 w-10 text-destructive" />
            <p className="text-sm text-muted-foreground">
              Could not load articles. Make sure the backend is running.
            </p>
            <button
              onClick={() => refetch()}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <RefreshCw size={14} />
              Try again
            </button>
          </div>
        )}

        {articles && articles.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <p className="text-sm text-muted-foreground">
              No articles in the database yet.
            </p>
            <p className="text-xs text-muted-foreground">
              Run <code className="rounded bg-muted px-1.5 py-0.5 font-mono">npm run fetch</code> in the backend to populate articles.
            </p>
          </div>
        )}

        {articles && articles.length > 0 && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => (
              <NewsCard key={article._id} article={article} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default Index;
