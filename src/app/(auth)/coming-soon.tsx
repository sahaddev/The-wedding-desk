import Link from "next/link";

/** Stands in for an account page until its form is built. */
export function ComingSoon({ title, message }: { title: string; message: string }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-heading text-2xl font-semibold">{title}</h1>
      <p>{message}</p>
      <Link href="/" className="underline">
        Go to the home page
      </Link>
    </main>
  );
}
