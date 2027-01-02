import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { makeQr } from "@/lib/qr";

const LINK = `http://localhost:3000/u/${"Ab3-_".repeat(9).slice(0, 43)}`;

describe("QR codes", () => {
  it.each([
    ["short", "HELLO", 21],
    ["an upload link", LINK, 37],
    ["Hindi", "मेहंदी", 25],
  ])("have the right size and corners for %s text", (_, text, size) => {
    const rows = makeQr(text);
    expect(rows).toHaveLength(size);
    expect(rows.every((row) => row.length === size)).toBe(true);
    const corner = (top: number, left: number) =>
      rows
        .slice(top, top + 7)
        .map((row) =>
          row
            .slice(left, left + 7)
            .map((isDark) => (isDark ? "#" : "."))
            .join(""),
        )
        .join("\n");
    const expected = "#######\n#.....#\n#.###.#\n#.###.#\n#.###.#\n#.....#\n#######";
    expect(corner(0, 0)).toBe(expected);
    expect(corner(0, size - 7)).toBe(expected);
    expect(corner(size - 7, 0)).toBe(expected);
  });

  it("don’t change by accident, because printed ones must keep working", () => {
    // A phone's scanner read these exact squares correctly when they were saved here.
    const squares = makeQr(LINK)
      .flat()
      .map((isDark) => (isDark ? "1" : "0"))
      .join("");
    expect(createHash("sha256").update(squares).digest("hex")).toMatchInlineSnapshot(
      `"444db2f10a71051d83951b71b8b00faf16e4b2ab8c2f0136af056df2efa901eb"`,
    );
  });

  it("refuse text that doesn’t fit", () => {
    expect(() => makeQr("x".repeat(500))).toThrow();
  });
});
