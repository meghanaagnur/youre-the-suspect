/**
 * Character Mugshot Generation Service (`server/src/services/mugshotService.ts`)
 *
 * Feature:
 *   Server-side Nano Banana 2.1 (`CONFIG.MODELS.MUGSHOT`) image-editing service using
 *   the modern `@google/genai` Interactions API to transform the player's 3D character
 *   render into a gritty black-and-white police mugshot photo (same character, outfit,
 *   and colours; harsh flash; film grain; no text).
 *
 * Use cases:
 *   - Invoked upon arrest to turn the offscreen 3D character portrait into a gritty B&W
 *     police mugshot composed inside the game's height chart and placard.
 *   - Keep both the input render and generated portrait strictly in memory with
 *     `store: false`, zero disk writes, and zero image bytes in logs.
 */

import { CONFIG } from '../../../shared/config.js';
import type {
  MugshotGenerateRequest,
  MugshotGenerateResponse,
} from '../../../shared/types.js';
import { logCall, logGeminiCall } from '../utils/logger.js';
import { createInteractionsClient } from './geminiClient.js';

/**
 * Generates a 1970s B&W police mugshot portrait in memory using Nano Banana 2.1.
 * Never persists the input or output image to disk and never logs raw base64 bytes.
 *
 * @param request - Base64-encoded 3D character render and validated MIME type.
 * @returns Generated portrait `{ portraitBase64, mimeType }` held only in memory.
 */
export async function generateMugshotPortrait(
  request: MugshotGenerateRequest
): Promise<MugshotGenerateResponse> {
  let imagePayload: string | null = request.imageBase64;
  const inputChars = imagePayload.length;
  const mimeType = request.mimeType;

  logCall('mugshotService.generateMugshotPortrait', {
    model: CONFIG.MODELS.MUGSHOT,
    mimeType,
    inputChars,
  });

  const startedAt = Date.now();
  const client = createInteractionsClient();
  const responseFormat = {
    type: 'image' as const,
    aspect_ratio: CONFIG.MUGSHOT.ASPECT_RATIO,
    image_size: CONFIG.MUGSHOT.IMAGE_SIZE,
  };

  try {
    const interaction = await client.interactions.create({
      model: CONFIG.MODELS.MUGSHOT,
      store: false,
      input: [
        { type: 'text', text: CONFIG.MUGSHOT.PROMPT },
        {
          type: 'image',
          mime_type: mimeType,
          data: imagePayload,
        },
      ],
      response_format: responseFormat,
    });

    const outputImage = interaction.output_image;
    if (!outputImage?.data) {
      throw new Error('Nano Banana 2.1 returned no output_image data.');
    }

    const result: MugshotGenerateResponse = {
      portraitBase64: outputImage.data,
      mimeType: outputImage.mime_type || 'image/png',
    };

    logGeminiCall({
      scope: 'interactions.mugshot',
      model: CONFIG.MODELS.MUGSHOT,
      durationMs: Date.now() - startedAt,
      prompt: {
        text: CONFIG.MUGSHOT.PROMPT,
        inputImageMimeType: mimeType,
        inputImageChars: inputChars,
      },
      config: { store: false, response_format: responseFormat },
      output: {
        imageGenerated: true,
        outputMimeType: result.mimeType,
        outputImageChars: result.portraitBase64.length,
      },
    });

    return result;
  } catch (error) {
    logGeminiCall({
      scope: 'interactions.mugshot',
      model: CONFIG.MODELS.MUGSHOT,
      durationMs: Date.now() - startedAt,
      prompt: {
        text: CONFIG.MUGSHOT.PROMPT,
        inputImageMimeType: mimeType,
        inputImageChars: inputChars,
      },
      config: { store: false, response_format: responseFormat },
      error,
    });
    throw error;
  } finally {
    // Discard the input character render reference immediately after generation finishes or fails.
    imagePayload = null;
    request.imageBase64 = '';
  }
}
