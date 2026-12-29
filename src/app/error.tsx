"use client";

// Never show the error itself: it can contain private details.
export default function ErrorPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-heading text-2xl font-semibold">Something went wrong</h1>
      <p>Please reload the page and try again.</p>
    </main>
  );
}
