import { describe, expect, it } from "vitest";
import { callerFrom } from "@/lib/caller";

const from = (address: string | null, env: Record<string, string> = { VERCEL: "1" }) =>
  callerFrom(new Headers(address === null ? {} : { "x-forwarded-for": address }), env);

describe("callerFrom", () => {
  it("uses the address Vercel gives", () => {
    expect(from("203.0.113.7")).toBe("203.0.113.7");
  });

  it("counts a whole IPv6 /64 network as one caller", () => {
    const network = "2001:db8:1:2::/64";
    expect(from("2001:db8:1:2:aaaa::1")).toBe(network);
    expect(from("2001:0DB8:0001:0002:0:0:0:9")).toBe(network);
    expect(from("2001:db8:1:3::1")).not.toBe(network);
    expect(from("2001:db8::1")).toBe("2001:db8:0:0::/64");
  });

  it("shares one name when the address is missing, wrong or could be faked", () => {
    expect(from(null)).toBe("shared");
    expect(from("not-an-address")).toBe("shared");
    expect(from("203.0.113.7", {})).toBe("shared");
  });
});
