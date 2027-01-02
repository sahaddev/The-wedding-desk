import { expect, it } from "vitest";
import { readYouTubeId, youTubeLink } from "@/lib/youtube";

const ID = "dQw4w9WgXcQ";

it.each([
  `https://www.youtube.com/watch?v=${ID}`,
  `https://youtube.com/watch?v=${ID}&t=5`,
  `https://m.youtube.com/watch?app=desktop&v=${ID}`,
  `https://youtu.be/${ID}?si=abc`,
  `https://youtube.com/live/${ID}?feature=share`,
  `https://www.youtube.com/embed/${ID}`,
  `https://youtube.com/shorts/${ID}?feature=share`,
  `https://studio.youtube.com/video/${ID}/livestreaming`,
  `youtube.com/live/${ID}`,
  youTubeLink(ID),
])("reads the video from %s", (link) => {
  expect(readYouTubeId(link)).toBe(ID);
});

it.each([
  "",
  "our wedding",
  "https://vimeo.com/12345678901",
  "https://www.youtube.com/@ananya",
  "https://www.youtube.com/embed/live_stream?channel=UC123",
  "https://www.youtube.com/watch?v=short",
  `https://youtube.com.evil.test/watch?v=${ID}`,
  `https://user:pass@youtube.com/watch?v=${ID}`,
  `https://youtube.com:8443/watch?v=${ID}`,
  `javascript:alert("${ID}")`,
])("refuses %s", (link) => {
  expect(readYouTubeId(link)).toBeNull();
});
