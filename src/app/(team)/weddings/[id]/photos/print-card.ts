import { makeQr } from "@/lib/qr";

// An A5 page at 300 dots per inch, which print shops ask for.
const WIDTH = 1748;
const HEIGHT = 2480;

/** Draws the card for the venue's tables, and saves it as a picture. */
export async function downloadCard({
  couple,
  eventName,
  link,
}: {
  couple: string;
  eventName: string;
  link: string;
}): Promise<void> {
  const page = getComputedStyle(document.documentElement);
  const colour = (name: string) => page.getPropertyValue(`--color-${name}`).trim();
  const body = getComputedStyle(document.body);
  const serif = `${page.getPropertyValue("--font-noto-serif")}, Georgia, serif`;
  const sans = body.fontFamily;
  // The picture is drawn at once, so its letters have to be here first.
  await Promise.all([
    document.fonts.load(`400 100px ${serif}`, couple),
    document.fonts.load(`600 60px ${sans}`, eventName),
    document.fonts.load(`400 50px ${sans}`),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't draw the card.");
  const middle = WIDTH / 2;

  context.fillStyle = colour("page");
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const edge = 110; // most printers can't print closer to the paper's edge
  const radius = middle - edge;
  context.beginPath();
  context.moveTo(edge, HEIGHT - edge);
  context.lineTo(edge, edge + radius);
  context.arc(middle, edge + radius, radius, Math.PI, 0);
  context.lineTo(WIDTH - edge, HEIGHT - edge);
  context.closePath();
  context.fillStyle = colour("card");
  context.fill();
  context.lineWidth = 5;
  context.strokeStyle = colour("gold");
  context.stroke();

  context.textAlign = "center";
  context.textBaseline = "alphabetic";

  /** One or two lines, smaller until they fit. Gives back where the next line can start. */
  function write(
    text: string,
    {
      y,
      size,
      font,
      tone,
      width,
    }: Record<"y" | "size" | "width", number> & Record<"font" | "tone", string>,
  ): number {
    for (let fit = size; ; fit -= 4) {
      context!.font = font.replace("SIZE", `${fit}px`);
      const lines = wrap(context!, text, width);
      const fits = lines.every((line) => context!.measureText(line).width <= width);
      if ((lines.length > 2 || !fits) && fit > 36) continue;
      context!.fillStyle = tone;
      lines.slice(0, 2).forEach((line, at) => {
        context!.fillText(line, middle, y + at * fit * 1.25, width);
      });
      return y + (Math.min(2, lines.length) - 1) * fit * 1.25;
    }
  }

  let y = write(couple, {
    y: 640,
    size: 128,
    width: 1180,
    font: `400 SIZE ${serif}`,
    tone: colour("heading"),
  });
  y = write(eventName, {
    y: y + 125,
    size: 72,
    width: 1300,
    font: `600 SIZE ${sans}`,
    tone: colour("bronze"),
  });
  y = write("Share your photos with us", {
    y: y + 110,
    size: 58,
    width: 1300,
    font: `400 SIZE ${sans}`,
    tone: colour("muted"),
  });

  const rows = makeQr(link);
  const square = Math.floor(900 / rows.length);
  const side = square * rows.length;
  const left = Math.round(middle - side / 2);
  // Phones need four empty squares around the code to find it.
  const clear = square * 4;
  const top = Math.max(1160, Math.ceil(y + 20 + clear)); // 20 for letters such as "y"
  context.fillStyle = colour("heading");
  rows.forEach((row, at) =>
    row.forEach((isDark, across) => {
      if (isDark) {
        context.fillRect(left + across * square, top + at * square, square, square);
      }
    }),
  );
  write("Scan with your phone camera", {
    y: top + side + Math.max(150, clear + 45),
    size: 52,
    width: 1300,
    font: `500 SIZE ${sans}`,
    tone: colour("body"),
  });

  const picture = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
  if (!picture) throw new Error("This browser can't save the card.");
  const url = URL.createObjectURL(picture);
  const save = document.createElement("a");
  save.href = url;
  save.download = `${eventName.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "event"}-qr-code.png`;
  save.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function wrap(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const longer = `${lines.at(-1) ?? ""} ${word}`.trim();
    if (lines.length > 0 && context.measureText(longer).width <= width) {
      lines[lines.length - 1] = longer;
    } else {
      lines.push(word);
    }
  }
  return lines;
}
