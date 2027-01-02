/** A photo made small enough to send. Drawing it again also leaves out where it was taken. */
export type SmallPhoto = {
  photo: Blob;
  thumbnail: Blob;
  width: number;
  height: number;
};

const LONGEST_SIDE = 2048;
const THUMBNAIL_SIDE = 480;
const GOAL_BYTES = 550_000; // about 0.5 MB, so 2 GB holds some 4,000 photos

/** The file isn't a photo that this browser can open. */
export class UnreadablePhoto extends Error {}

export async function shrinkPhoto(file: File): Promise<SmallPhoto> {
  const picture = await open(file);
  try {
    let canvas = draw(picture, LONGEST_SIDE);
    let photo = await toJpeg(canvas, 0.82);
    // Busy photos, such as crowds and flowers, need stronger steps.
    for (const [side, quality] of [
      [LONGEST_SIDE, 0.7],
      [LONGEST_SIDE, 0.58],
      [1600, 0.6],
      [1280, 0.55],
    ] as const) {
      if (photo.size <= GOAL_BYTES) break;
      canvas = draw(picture, side);
      photo = await toJpeg(canvas, quality);
    }
    const { width, height } = canvas;
    const thumbnail = await toJpeg(draw(picture, THUMBNAIL_SIDE), 0.72);
    return { photo, thumbnail, width, height };
  } finally {
    if (picture instanceof ImageBitmap) picture.close();
  }
}

async function open(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Some browsers open more kinds of photos in a page than they do here.
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } catch {
    throw new UnreadablePhoto();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function draw(picture: ImageBitmap | HTMLImageElement, side: number): HTMLCanvasElement {
  const isImage = picture instanceof HTMLImageElement;
  const width = isImage ? picture.naturalWidth : picture.width;
  const height = isImage ? picture.naturalHeight : picture.height;
  const scale = Math.min(1, side / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new UnreadablePhoto();
  context.imageSmoothingQuality = "high";
  // JPEG has no see-through parts, and would turn them black.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new UnreadablePhoto())),
      "image/jpeg",
      quality,
    );
  });
}
