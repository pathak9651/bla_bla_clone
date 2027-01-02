export const MAX_IMAGE_TARGET_BYTES = 30 * 1024;
export const MAX_RAW_FILE_BYTES = 8 * 1024 * 1024;

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unable to read image file"));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Image compression failed"));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      quality
    );
  });
}

export async function compressImageTo30KB(file, targetBytes = MAX_IMAGE_TARGET_BYTES) {
  if (!file) {
    throw new Error("No file selected");
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error(`File is too large (${formatFileSize(file.size)}). Maximum allowed is 8 MB.`);
  }

  if (!file.type || !file.type.startsWith("image/")) {
    return {
      file,
      originalSizeBytes: file.size,
      compressedSizeBytes: file.size,
      wasCompressed: false,
    };
  }

  const image = await loadImage(file);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  let maxDimension = Math.min(Math.max(image.width, image.height), 1200);
  let bestBlob = null;

  for (let pass = 0; pass < 8; pass += 1) {
    const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);

    let low = 0.12;
    let high = 0.85;
    for (let step = 0; step < 6; step += 1) {
      const quality = (low + high) / 2;
      const blob = await canvasToBlob(canvas, quality);
      if (blob.size <= targetBytes) {
        bestBlob = blob;
        low = quality;
      } else {
        high = quality;
      }
    }

    if (bestBlob && bestBlob.size <= targetBytes) {
      break;
    }

    const fallbackBlob = await canvasToBlob(canvas, 0.12);
    bestBlob = fallbackBlob;
    if (fallbackBlob.size <= targetBytes) {
      break;
    }
    maxDimension = Math.max(160, Math.round(maxDimension * 0.72));
  }

  const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
  const compressedFile = new File([bestBlob], `${baseName}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });

  return {
    file: compressedFile,
    originalSizeBytes: file.size,
    compressedSizeBytes: compressedFile.size,
    wasCompressed: true,
  };
}
