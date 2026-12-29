import { describe, expect, it } from "vitest";
import { assertSafeDatabase } from "@/lib/db/safety";

const local = (name: string) => `mongodb://127.0.0.1:27018/${name}?replicaSet=rs0`;
const remote = (name: string) => `mongodb://db.example.com:27017/${name}`;
const atlas = (name: string) => `mongodb+srv://cluster.example.mongodb.net/${name}`;

describe("assertSafeDatabase", () => {
  it("lets the index script use development and test databases", () => {
    for (const uri of [
      local("wedding_desk_dev"),
      atlas("wedding_desk_dev"),
      local("a_test"),
    ]) {
      expect(() => assertSafeDatabase(uri, "development", {})).not.toThrow();
    }
  });

  it.each(["wedding_desk", "wedding_desk_prod", "dev", "wedding_desk_dev_live", ""])(
    "stops the index script using the name “%s”",
    (name) => {
      expect(() => assertSafeDatabase(local(name), "development", {})).toThrow("Refused");
      expect(() => assertSafeDatabase(atlas(name), "development", {})).toThrow("Refused");
    },
  );

  it("lets tests use a local test database only", () => {
    expect(() => assertSafeDatabase(local("a_test"), "test", {})).not.toThrow();
    for (const uri of [
      local("wedding_desk_dev"),
      remote("a_test"),
      atlas("a_test"),
      "mongodb://127.0.0.1:27018,db.example.com:27017/a_test",
    ]) {
      expect(() => assertSafeDatabase(uri, "test", {})).toThrow("Refused");
    }
  });

  it.each(["NODE_ENV", "VERCEL_ENV"])("refuses when %s is production", (key) => {
    for (const purpose of ["development", "test"] as const) {
      expect(() =>
        assertSafeDatabase(local("a_test"), purpose, { [key]: "production" }),
      ).toThrow("Refused");
    }
  });
});
