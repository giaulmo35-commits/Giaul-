

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
export type MessageRole = 'user' | 'model';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  text: string;
  timestamp: number;
  isGenerating?: boolean;
  searchResults?: SearchResultItem[];
  imageUrl?: string;
  isSpeaking?: boolean;
}

export interface SearchResultItem {
  title: string;
  url: string;
}

// Added GeneratedImage interface used in Infographic component
export interface GeneratedImage {
  id: string;
  data: string;
  prompt: string;
}

declare global {
  interface AIStudio {
    hasSelectedApiKey: () => Promise<boolean>;
    openSelectKey: () => Promise<void>;
  }
  interface Window {
    // Fixed: Made aistudio optional to ensure identical modifiers with ambient global declarations
    aistudio?: AIStudio;
  }
}
