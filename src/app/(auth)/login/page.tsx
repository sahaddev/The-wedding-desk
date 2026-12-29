import type { Metadata } from "next";
import { ComingSoon } from "../coming-soon";

export const metadata: Metadata = {
  title: "Log in | The Wedding Desk",
  robots: { index: false },
};

export default function LogInPage() {
  return (
    <ComingSoon title="Log in" message="Login isn't open yet. Please check back soon." />
  );
}
