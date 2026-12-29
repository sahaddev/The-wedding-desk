import type { Metadata } from "next";
import { ComingSoon } from "../coming-soon";

export const metadata: Metadata = {
  title: "Create your wedding | The Wedding Desk",
  robots: { index: false },
};

export default function SignUpPage() {
  return (
    <ComingSoon
      title="Create your wedding"
      message="Sign-up isn't open yet. Please check back soon."
    />
  );
}
