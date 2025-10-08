import { v2 as cloudinary } from "cloudinary";

export function getCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  return cloudinary;
}

export function cloudinaryTransformParams(scanner: boolean) {
  const transformations: Array<Record<string, any>> = [
    { fetch_format: "auto", quality: "auto:best" },
  ];
  if (scanner) {
    transformations.push(
      { effect: "improve" },
      { effect: "grayscale" },
      { effect: "auto_color" },
      { effect: "auto_contrast" },
      { crop: "auto", gravity: "auto" },
      { effect: "trim", color: "white", tolerance: 10 },
    );
  }
  return transformations;
}
