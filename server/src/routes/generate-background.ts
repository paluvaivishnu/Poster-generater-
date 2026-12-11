// ============================================
// BrandForge AI — AI Background Generation Route
// ============================================
// Uses a two-stage pipeline for poster background generation:
//   1. Gemini 3.5 Flash (text) acts as a prompt engineer — crafting an
//      expert-level image generation prompt from user intent + theme + style.
//   2. Pollinations.ai (Flux model) renders the actual background image
//      using the Gemini-crafted prompt — free, no API key required.
//
// This gives us the best of both worlds:
//   • Gemini's intelligence for cultural accuracy and prompt quality
//   • Pollinations.ai's free, unlimited image generation

import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middleware/auth';
import { generateBackgroundPrompt } from '../services/gemini';
import https from 'https';
import http from 'http';
import dotenv from 'dotenv';

dotenv.config();

const router = Router();

// Canvas dimensions for each aspect ratio
const RATIO_DIMENSIONS: Record<string, { w: number; h: number }> = {
  '1:1':  { w: 1080, h: 1080 },
  '4:5':  { w: 1080, h: 1350 },
  '9:16': { w: 1080, h: 1920 },
  '16:9': { w: 1920, h: 1080 },
  '3:4':  { w: 1080, h: 1440 },
};

// Design-style-specific visual direction (used in fallback when Gemini is unavailable)
const STYLE_DIRECTION: Record<string, string> = {
  modern:    'clean modern commercial design, vibrant gradient colors, geometric bokeh, sharp contemporary aesthetic, bright and airy',
  luxury:    'ultra-luxury premium product photography, dark dramatic lighting, gold and amber tones, velvet textures, expensive bokeh, exclusive atmosphere',
  creative:  'bold creative artistic photography, vivid saturated colors, dynamic composition, painterly depth of field, energetic and expressive',
  minimal:   'minimalist clean background, white and neutral tones, soft light, airy open space, sophisticated simplicity, Japanese-inspired calm',
  corporate: 'modern professional office environment, glass and steel architecture, blue and white clean tones, structured geometric composition, trustworthy',
  premium:   'ultra-premium dark cinematic scene, deep purple and neon accents, sleek futuristic atmosphere, exclusive nighttime aesthetic, dramatic contrast',
};

// Design-style text position — tells AI where to leave negative space (used in fallback)
const STYLE_SPATIAL: Record<string, string> = {
  modern:    'leave a large dark empty rectangular area in the center-middle of the image for text overlay, elements framing top and bottom edges',
  luxury:    'leave a large empty negative space in the lower-left area for text overlay, dark vignette bottom-left, subject occupying upper-right',
  creative:  'leave large open negative space on the left side for bold text overlay, dynamic subject fills the right portion',
  minimal:   'leave a clean open negative space across the entire bottom half for text overlay, subject occupying only the top half',
  corporate: 'leave a clear structured negative space across the middle and lower two-thirds for text, architectural subject framing the top',
  premium:   'leave a large glowing negative space in the center with elements framing the outer edges, dark atmospheric center for text overlay',
};

// ─────────────────────────────────────────────────────────────────────────────
// POLLINATIONS.AI IMAGE RENDERER
// ─────────────────────────────────────────────────────────────────────────────

const downloadImage = (url: string, redirectsRemaining = 5): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const req = protocol.get(url, (response) => {
      if (response.statusCode === 301 || response.statusCode === 302) {
        const location = response.headers.location;
        response.resume();
        if (!location || redirectsRemaining <= 0) {
          return reject(new Error('Too many or invalid redirects'));
        }
        const nextUrl = new URL(location, url).toString();
        return downloadImage(nextUrl, redirectsRemaining - 1).then(resolve).catch(reject);
      }
      if (response.statusCode !== 200) {
        response.resume();
        return reject(new Error(`HTTP ${response.statusCode}`));
      }
      const chunks: Buffer[] = [];
      response.on('data', (c) => chunks.push(c));
      response.on('end', () => resolve(Buffer.concat(chunks)));
      response.on('error', reject);
    });
    req.setTimeout(30000, () => {
      req.destroy(new Error('Image download timed out'));
    });
    req.on('error', reject);
  });
};

// ─────────────────────────────────────────────────────────────────────────────
// MAIN ROUTE
// ─────────────────────────────────────────────────────────────────────────────

router.post('/', authenticate, async (req: AuthRequest, res: Response): Promise<any> => {
  const { prompt, theme = 'default', designStyle = 'modern', aspectRatio = '4:5', brandKit } = req.body;

  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  try {
    const dims = RATIO_DIMENSIONS[aspectRatio] ?? RATIO_DIMENSIONS['4:5'];

    // ── Step 1: Gemini crafts an expert-level image prompt ────────────────────
    const brandColors: string[] = [];
    if (brandKit?.primaryColor) brandColors.push(brandKit.primaryColor);
    if (brandKit?.secondaryColor) brandColors.push(brandKit.secondaryColor);
    const brandIndustry: string | undefined = brandKit?.industry;

    let imagePrompt: string;
    try {
      imagePrompt = await generateBackgroundPrompt({
        userPrompt: prompt,
        theme,
        designStyle,
        aspectRatio,
        canvasW: dims.w,
        canvasH: dims.h,
        brandColors: brandColors.length ? brandColors : undefined,
        brandIndustry,
      });
    } catch {
      // Fallback to simple concatenated prompt if Gemini prompt engineering fails
      const stylePart = STYLE_DIRECTION[designStyle] ?? STYLE_DIRECTION.modern;
      const spatialPart = STYLE_SPATIAL[designStyle] ?? STYLE_SPATIAL.modern;
      imagePrompt = [
        stylePart,
        `${theme} festival celebration`,
        spatialPart,
        `inspired by ${prompt}`,
        'ultra high quality, professional commercial photography, 4K resolution, cinematic lighting, photorealistic, no text overlay, no logos, no watermarks',
      ].join(', ');
    }

    // ── Step 2: Send Gemini-crafted prompt to Pollinations.ai ─────────────────
    const encodedPrompt = encodeURIComponent(imagePrompt);
    const seed = Math.floor(Math.random() * 999999);

    const pollinationsUrl =
      `https://image.pollinations.ai/prompt/${encodedPrompt}` +
      `?width=${dims.w}&height=${dims.h}&model=flux&nologo=true&enhance=true&seed=${seed}`;

    console.log(`[AI BG] style="${designStyle}" theme="${theme}" ratio="${aspectRatio}" ${dims.w}×${dims.h}`);
    console.log(`[AI BG] Gemini-crafted prompt → Pollinations.ai`);

    const imageBuffer = await downloadImage(pollinationsUrl);
    const base64 = imageBuffer.toString('base64');
    const dataUrl = `data:image/jpeg;base64,${base64}`;

    console.log(`[AI BG] Done — ${Math.round(imageBuffer.length / 1024)}KB`);

    return res.json({
      imageUrl: dataUrl,
      promptUsed: imagePrompt,
      dimensions: dims,
    });

  } catch (error: any) {
    console.error('[AI BG] Error:', error.message);
    return res.status(500).json({ error: 'Failed to generate background image. Please try again.' });
  }
});

export default router;
