// Document Scanner using OpenCV.js
// Provides automatic document detection, perspective correction, and image enhancement

declare global {
  interface Window {
    cv: any;
  }
}

export interface DocumentScanResult {
  processedImage: File;
  confidence: number;
  corners?: { x: number; y: number }[];
}

// Load OpenCV.js dynamically
export async function loadOpenCV(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  
  if (window.cv && window.cv.Mat) {
    return true;
  }

  return new Promise((resolve) => {
    const script = document.createElement('script');
    //script.src = 'https://docs.opencv.org/4.12.0/opencv.js';
    script.src = 'https://docs.opencv.org/5.0.0-alpha/opencv.js';
    script.async = true;
    
    script.onload = () => {
      // Wait for cv to be fully initialized
      const checkCV = () => {
        if (window.cv && window.cv.Mat) {
          resolve(true);
        } else {
          setTimeout(checkCV, 100);
        }
      };
      checkCV();
    };
    
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

// Convert File to OpenCV Mat
async function fileToMat(file: File): Promise<any> {
  const cv = window.cv;
  if (!cv) throw new Error('OpenCV not loaded');

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context not available');
        
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const mat = cv.matFromImageData(imageData);
        resolve(mat);
      } catch (error) {
        reject(error);
      }
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = URL.createObjectURL(file);
  });
}

// Convert OpenCV Mat to File
function matToFile(mat: any, filename: string, quality: number = 0.92): Promise<File> {
  const cv = window.cv;
  const canvas = document.createElement('canvas');
  cv.imshow(canvas, mat);
  
  return new Promise<File>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        const file = new File([blob], filename, {
          type: 'image/jpeg',
          lastModified: Date.now(),
        });
        resolve(file);
      } else {
        reject(new Error('Failed to convert image to blob'));
      }
    }, 'image/jpeg', quality);
  });
}

// Find document contours and corners
function findDocumentContour(mat: any): { corners: any; confidence: number } {
  const cv = window.cv;
  
  // Convert to grayscale
  const gray = new cv.Mat();
  cv.cvtColor(mat, gray, cv.COLOR_RGBA2GRAY);
  
  // Apply Gaussian blur to reduce noise
  const blurred = new cv.Mat();
  cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
  
  // Edge detection using Canny
  const edges = new cv.Mat();
  cv.Canny(blurred, edges, 50, 150);
  
  // Morphological operations to close gaps
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
  const closed = new cv.Mat();
  cv.morphologyEx(edges, closed, cv.MORPH_CLOSE, kernel);
  
  // Find contours
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(closed, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
  
  let bestContour = null;
  let maxArea = 0;
  let confidence = 0;
  
  // Find the largest rectangular contour
  for (let i = 0; i < contours.size(); i++) {
    const contour = contours.get(i);
    const area = cv.contourArea(contour);
    
    // Skip small contours
    if (area < mat.rows * mat.cols * 0.1) continue;
    
    // Approximate contour to polygon
    const epsilon = 0.02 * cv.arcLength(contour, true);
    const approx = new cv.Mat();
    cv.approxPolyDP(contour, approx, epsilon, true);
    
    // Check if it's a quadrilateral (4 corners)
    if (approx.rows === 4 && area > maxArea) {
      maxArea = area;
      bestContour = approx.clone();
      
      // Calculate confidence based on area ratio and shape
      const imageArea = mat.rows * mat.cols;
      const areaRatio = area / imageArea;
      confidence = Math.min(0.95, areaRatio * 1.2);
    }
    
    approx.delete();
    contour.delete();
  }
  
  // Cleanup
  gray.delete();
  blurred.delete();
  edges.delete();
  closed.delete();
  kernel.delete();
  contours.delete();
  hierarchy.delete();
  
  return { corners: bestContour, confidence };
}

// Apply perspective correction
function correctPerspective(mat: any, corners: any): any {
  const cv = window.cv;
  
  // Extract corner points
  const points = [];
  for (let i = 0; i < corners.rows; i++) {
    const point = corners.data32S.slice(i * 2, i * 2 + 2);
    points.push({ x: point[0], y: point[1] });
  }
  
  // Sort corners: top-left, top-right, bottom-right, bottom-left
  points.sort((a, b) => a.y - b.y);
  const top = points.slice(0, 2).sort((a, b) => a.x - b.x);
  const bottom = points.slice(2, 4).sort((a, b) => a.x - b.x);
  
  const orderedPoints = [top[0], top[1], bottom[1], bottom[0]];
  
  // Calculate output dimensions
  const widthTop = Math.sqrt(Math.pow(orderedPoints[1].x - orderedPoints[0].x, 2) + 
                            Math.pow(orderedPoints[1].y - orderedPoints[0].y, 2));
  const widthBottom = Math.sqrt(Math.pow(orderedPoints[2].x - orderedPoints[3].x, 2) + 
                               Math.pow(orderedPoints[2].y - orderedPoints[3].y, 2));
  const maxWidth = Math.max(widthTop, widthBottom);
  
  const heightLeft = Math.sqrt(Math.pow(orderedPoints[3].x - orderedPoints[0].x, 2) + 
                              Math.pow(orderedPoints[3].y - orderedPoints[0].y, 2));
  const heightRight = Math.sqrt(Math.pow(orderedPoints[2].x - orderedPoints[1].x, 2) + 
                               Math.pow(orderedPoints[2].y - orderedPoints[1].y, 2));
  const maxHeight = Math.max(heightLeft, heightRight);
  
  // Source and destination points for perspective transform
  const srcPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
    orderedPoints[0].x, orderedPoints[0].y,
    orderedPoints[1].x, orderedPoints[1].y,
    orderedPoints[2].x, orderedPoints[2].y,
    orderedPoints[3].x, orderedPoints[3].y
  ]);
  
  const dstPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
    0, 0,
    maxWidth, 0,
    maxWidth, maxHeight,
    0, maxHeight
  ]);
  
  // Get perspective transform matrix
  const transformMatrix = cv.getPerspectiveTransform(srcPoints, dstPoints);
  
  // Apply perspective correction
  const corrected = new cv.Mat();
  cv.warpPerspective(mat, corrected, transformMatrix, new cv.Size(maxWidth, maxHeight));
  
  // Cleanup
  srcPoints.delete();
  dstPoints.delete();
  transformMatrix.delete();
  
  return corrected;
}

// Enhance image for better OCR while preserving colors (gentle enhancement)
function enhanceForOCR(mat: any): any {
  const cv = window.cv;
  
  // Work with color image to preserve original colors
  let enhanced = mat.clone();
  
  // Apply very gentle contrast enhancement only
  const alpha = 1.1; // Slight contrast increase
  const beta = 5;    // Slight brightness increase
  
  enhanced.convertTo(enhanced, -1, alpha, beta);
  
  // Optional: very light noise reduction if needed
  const denoised = new cv.Mat();
  cv.bilateralFilter(enhanced, denoised, 5, 50, 50);
  
  // Cleanup
  enhanced.delete();
  
  return denoised;
}

// Main document scanning function
export async function scanDocument(
  file: File,
  onProgress?: (progress: number) => void
): Promise<DocumentScanResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files are supported for document scanning');
  }
  
  onProgress?.(10);
  
  // Load OpenCV if not already loaded
  const cvLoaded = await loadOpenCV();
  if (!cvLoaded) {
    throw new Error('Failed to load OpenCV.js');
  }
  
  onProgress?.(20);
  
  try {
    const cv = window.cv;
    
    // Convert file to OpenCV Mat
    const originalMat = await fileToMat(file);
    onProgress?.(40);
    
    // Find document contour
    const { corners, confidence } = findDocumentContour(originalMat);
    onProgress?.(60);
    
    let processedMat = originalMat;
    
    // Apply perspective correction if document detected with good confidence
    if (corners && confidence > 0.3) {
      processedMat = correctPerspective(originalMat, corners);
      corners.delete();
    }
    
    onProgress?.(75);
    
    // Enhance image for better OCR
    const enhancedMat = enhanceForOCR(processedMat);
    onProgress?.(90);
    
    // Convert back to File
    const processedFile = await matToFile(enhancedMat, file.name);
    onProgress?.(100);
    
    // Cleanup
    originalMat.delete();
    if (processedMat !== originalMat) processedMat.delete();
    enhancedMat.delete();
    
    return {
      processedImage: processedFile,
      confidence,
      corners: corners ? extractCornerPoints(corners) : undefined
    };
    
  } catch (error) {
    console.error('Document scanning error:', error);
    throw error;
  }
}

// Extract corner points for visualization
function extractCornerPoints(corners: any): { x: number; y: number }[] {
  const points = [];
  for (let i = 0; i < corners.rows; i++) {
    const point = corners.data32S.slice(i * 2, i * 2 + 2);
    points.push({ x: point[0], y: point[1] });
  }
  return points;
}

// Manual perspective correction with user-defined corners (Canvas-based approach)
export async function correctPerspectiveManual(
  file: File,
  corners: { x: number; y: number }[],
  onProgress?: (progress: number) => void
): Promise<File> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files are supported');
  }
  
  if (!corners || corners.length !== 4) {
    throw new Error('Exactly 4 corners are required');
  }
  
  onProgress?.(10);
  
  try {
    // Load image using HTML5
    const img = new Image();
    const imageUrl = URL.createObjectURL(file);
    
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = imageUrl;
    });
    
    onProgress?.(30);
    
    // Sort corners: top-left, top-right, bottom-right, bottom-left
    const sortedCorners = [...corners];
    sortedCorners.sort((a, b) => a.y - b.y);
    const top = sortedCorners.slice(0, 2).sort((a, b) => a.x - b.x);
    const bottom = sortedCorners.slice(2, 4).sort((a, b) => a.x - b.x);
    const orderedPoints = [top[0], top[1], bottom[1], bottom[0]];
    
    // Calculate output dimensions
    const widthTop = Math.sqrt(Math.pow(orderedPoints[1].x - orderedPoints[0].x, 2) + 
                              Math.pow(orderedPoints[1].y - orderedPoints[0].y, 2));
    const widthBottom = Math.sqrt(Math.pow(orderedPoints[2].x - orderedPoints[3].x, 2) + 
                                 Math.pow(orderedPoints[2].y - orderedPoints[3].y, 2));
    const outputWidth = Math.max(widthTop, widthBottom, 100);
    
    const heightLeft = Math.sqrt(Math.pow(orderedPoints[3].x - orderedPoints[0].x, 2) + 
                                Math.pow(orderedPoints[3].y - orderedPoints[0].y, 2));
    const heightRight = Math.sqrt(Math.pow(orderedPoints[2].x - orderedPoints[1].x, 2) + 
                                 Math.pow(orderedPoints[2].y - orderedPoints[1].y, 2));
    const outputHeight = Math.max(heightLeft, heightRight, 100);
    
    onProgress?.(50);
    
    // Create canvas for perspective correction
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(outputWidth);
    canvas.height = Math.round(outputHeight);
    const ctx = canvas.getContext('2d');
    
    if (!ctx) {
      throw new Error('Failed to create canvas context');
    }
    
    onProgress?.(70);
    
    // Apply proper quadrilateral perspective transformation
    canvas.width = Math.round(outputWidth);
    canvas.height = Math.round(outputHeight);
    
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    
    // Use bilinear interpolation to map quadrilateral to rectangle
    const imageData = ctx.createImageData(canvas.width, canvas.height);
    const data = imageData.data;
    
    // Create a temporary canvas to get source image data
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = img.width;
    tempCanvas.height = img.height;
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) throw new Error('Failed to create temp canvas');
    
    tempCtx.drawImage(img, 0, 0);
    const srcImageData = tempCtx.getImageData(0, 0, img.width, img.height);
    const srcData = srcImageData.data;
    
    // Map each pixel from rectangle to quadrilateral
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        // Normalize coordinates (0-1)
        const u = x / canvas.width;
        const v = y / canvas.height;
        
        // Bilinear interpolation in quadrilateral
        const top = {
          x: orderedPoints[0].x + (orderedPoints[1].x - orderedPoints[0].x) * u,
          y: orderedPoints[0].y + (orderedPoints[1].y - orderedPoints[0].y) * u
        };
        const bottom = {
          x: orderedPoints[3].x + (orderedPoints[2].x - orderedPoints[3].x) * u,
          y: orderedPoints[3].y + (orderedPoints[2].y - orderedPoints[3].y) * u
        };
        
        const srcX = Math.round(top.x + (bottom.x - top.x) * v);
        const srcY = Math.round(top.y + (bottom.y - top.y) * v);
        
        // Check bounds and copy pixel
        if (srcX >= 0 && srcX < img.width && srcY >= 0 && srcY < img.height) {
          const srcIndex = (srcY * img.width + srcX) * 4;
          const dstIndex = (y * canvas.width + x) * 4;
          
          data[dstIndex] = srcData[srcIndex];         // R
          data[dstIndex + 1] = srcData[srcIndex + 1]; // G
          data[dstIndex + 2] = srcData[srcIndex + 2]; // B
          data[dstIndex + 3] = 255;                   // A
        }
      }
    }
    
    // Put the transformed image data back to canvas
    ctx.putImageData(imageData, 0, 0);
    
    onProgress?.(90);
    
    // Convert canvas to blob
    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b as Blob), file.type, 0.95);
    });
    
    const processedFile = new File([blob], file.name, {
      type: blob.type,
      lastModified: Date.now(),
    });
    
    onProgress?.(100);
    
    // Cleanup
    URL.revokeObjectURL(imageUrl);
    
    return processedFile;
  } catch (error) {
    console.error('Manual perspective correction error:', error);
    throw error;
  }
}

// Auto-enhance image without document detection (for general image improvement)
export async function enhanceImage(
  file: File,
  onProgress?: (progress: number) => void
): Promise<File> {
  if (!file.type.startsWith('image/')) {
    return file;
  }
  
  onProgress?.(10);
  
  const cvLoaded = await loadOpenCV();
  if (!cvLoaded) {
    console.warn('OpenCV not available, returning original file');
    return file;
  }
  
  onProgress?.(30);
  
  try {
    const originalMat = await fileToMat(file);
    onProgress?.(60);
    
    const enhancedMat = enhanceForOCR(originalMat);
    onProgress?.(80);
    
    const processedFile = await matToFile(enhancedMat, file.name);
    onProgress?.(100);
    
    // Cleanup
    originalMat.delete();
    enhancedMat.delete();
    
    return processedFile;
  } catch (error) {
    console.error('Image enhancement error:', error);
    return file;
  }
}
