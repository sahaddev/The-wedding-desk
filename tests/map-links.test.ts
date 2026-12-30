import { expect, it } from "vitest";
import { readMapLink } from "@/lib/map-links";

it.each([
  "https://maps.app.goo.gl/AbC123",
  "https://goo.gl/maps/AbC123",
  "https://www.google.com/maps/place/Udaipur/@24.5,73.7,12z",
  "https://google.co.in/maps?q=Udaipur",
  "https://maps.google.com/?q=Udaipur",
])("accepts %s", (link) => {
  expect(readMapLink(link)).toBe(link);
});

it.each([
  "Lakeview Palace",
  "maps.app.goo.gl/AbC123",
  "http://maps.app.goo.gl/AbC123",
  "javascript:alert(1)",
  "https://maps.app.goo.gl/",
  "https://goo.gl/AbC123",
  "https://goo.gl/maps/../AbC123",
  "https://maps.google.com.evil.test/maps",
  "https://maps.app.goo.gl@evil.test/AbC123",
  "https://user:pass@www.google.com/maps/x",
  "https://www.google.com:8443/maps/x",
  "https://www.google.com/url?q=https://evil.test/maps",
  "https://maps.google.com/url?q=https://evil.test",
  "https://www.google.com/mapsx",
])("refuses %s", (link) => {
  expect(readMapLink(link)).toBeNull();
});
