import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-heading text-2xl font-semibold">Page not found</h1>
      <p>Check the link and try again.</p>
      <Link href="/" className="underline">
        Go to the home page
      </Link>
    </main>
  );
}
