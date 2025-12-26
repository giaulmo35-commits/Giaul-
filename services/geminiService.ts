
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { GoogleGenAI, Modality, Type } from "@google/genai";

const getAi = () => {
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

// Use Gemini 3 Flash as it is the most modern and fastest for general tasks
const FAST_MODEL = 'gemini-3-flash-preview';
const TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const IMAGE_MODEL = 'gemini-3-pro-image-preview';

export const getSystemInstruction = (isTurbo: boolean) => {
  if (isTurbo) {
    return "You are QuickAI. Be extremely brief. Answer in 1-2 sentences. Use the same language as the user (Hindi/English). No thinking, just reply.";
  }
  return `
    Identity: QuickAI (Friendly, smart, fast assistant).
    Rules:
    1. Simple & clear language.
    2. Match user's language (Hindi or English).
    3. Keep answers practical.
    4. If user asks to draw/visualize, confirm briefly.
  `;
};

export async function* sendMessageStream(
  message: string, 
  history: { role: 'user' | 'model', parts: { text: string }[] }[],
  isTurbo: boolean = false
) {
  const ai = getAi();
  
  // Truncate history for speed in turbo mode - only keep last few turns
  const optimizedHistory = isTurbo ? history.slice(-4) : history;

  const config: any = {
    systemInstruction: getSystemInstruction(isTurbo),
    // Critical for speed: 0 thinking budget means no delay for reasoning
    thinkingConfig: { thinkingBudget: 0 },
    temperature: isTurbo ? 0.5 : 0.7, // Lower temperature can sometimes be faster
  };

  // Google Search is slow, only enabled in Normal mode
  if (!isTurbo) {
    config.tools = [{ googleSearch: {} }];
  }

  const chat = ai.chats.create({
    model: FAST_MODEL,
    config: config,
    history: optimizedHistory,
  });

  const result = await chat.sendMessageStream({ message });
  for await (const chunk of result) {
    yield chunk;
  }
}

export const generateImage = async (prompt: string): Promise<string> => {
  const ai = getAi();
  const response = await ai.models.generateContent({
    model: IMAGE_MODEL,
    contents: {
      parts: [{ text: `A helpful illustration of: ${prompt}` }]
    },
    config: {
      imageConfig: {
        aspectRatio: "1:1",
        imageSize: "1K"
      }
    }
  });

  const candidate = response.candidates?.[0];
  if (candidate?.content?.parts) {
    for (const part of candidate.content.parts) {
      if (part.inlineData?.data) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
  }
  
  throw new Error("Failed to generate image");
};

export const generateSpeech = async (text: string, language: string = 'English'): Promise<ArrayBuffer> => {
  const ai = getAi();
  const voiceName = language === 'Hindi' ? 'Kore' : 'Zephyr';
  
  const response = await ai.models.generateContent({
    model: TTS_MODEL,
    contents: [{ parts: [{ text: `Say clearly: ${text}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error("No audio data returned");

  return decodeBase64ToArrayBuffer(base64Audio);
};

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}
