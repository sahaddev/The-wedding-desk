import type { Metadata } from "next";
import { ComingSoon } from "../coming-soon";

export const metadata: Metadata = {
  title: "Reset your password | The Wedding Desk",
  robots: { index: false },
};

export default function ResetPage() {
  return (
    <ComingSoon
      title="Reset your password"
      message="Password reset isn't open yet. Please check back soon."
    />
  );
}
