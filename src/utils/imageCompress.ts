const IMAGE_EXT_PATTERN = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;

export async function compressImageFileToDataUrl(
  file: File,
  maxWidth = 960,
  maxChars = 250000,
): Promise<string> {
  const isImage = file.type.startsWith('image/') || IMAGE_EXT_PATTERN.test(file.name);
  if (!isImage) {
    throw new Error('Please choose a PNG, JPG, or WebP image file.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      const timer = window.setTimeout(() => {
        reject(new Error('Timed out reading the selected image. Please try a smaller PNG or JPG.'));
      }, 15000);
      image.onload = () => {
        window.clearTimeout(timer);
        resolve(image);
      };
      image.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Could not read the selected image. Please try a PNG, JPG, or WebP screenshot.'));
      };
      image.src = objectUrl;
    });

    const widthSteps = [maxWidth, Math.min(maxWidth, 720), Math.min(maxWidth, 540), Math.min(maxWidth, 400)];
    let dataUrl = '';

    for (const targetMaxWidth of widthSteps) {
      const scale = img.width > targetMaxWidth ? targetMaxWidth / img.width : 1;
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas image processing is unavailable.');
      }
      ctx.drawImage(img, 0, 0, width, height);

      let quality = 0.82;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      while (dataUrl.length > maxChars && quality > 0.35) {
        quality -= 0.12;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }

      if (dataUrl.length <= maxChars) {
        return dataUrl;
      }
    }

    throw new Error('Image is still too large after compression. Please pick a smaller image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface ProcessedVerificationFile {
  fileName: string;
  fileUrl: string;
}

export async function processVerificationFile(
  file: File,
  maxChars = 250000,
): Promise<ProcessedVerificationFile> {
  const fileName = file.name.trim().slice(0, 140) || 'verification-proof';
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage = file.type.startsWith('image/') || IMAGE_EXT_PATTERN.test(file.name);

  if (isImage) {
    const fileUrl = await compressImageFileToDataUrl(file, 960, Math.min(220000, maxChars));
    return { fileName, fileUrl };
  }

  if (isPdf) {
    if (file.size > 185000) {
      throw new Error(
        'PDF is larger than 180 KB. Please upload a screenshot of your confirmation or a smaller PDF.',
      );
    }
    const fileUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Could not read the selected PDF file.'));
      };
      reader.onerror = () => reject(new Error('Could not read the selected PDF file.'));
      reader.readAsDataURL(file);
    });

    if (fileUrl.length > maxChars) {
      throw new Error(
        'PDF exceeds the upload size limit after encoding. Please upload a screenshot instead.',
      );
    }
    return { fileName, fileUrl };
  }

  throw new Error('Please upload a PNG, JPG, WebP screenshot or a compact PDF (<= 180 KB).');
}

