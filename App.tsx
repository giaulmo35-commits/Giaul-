
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState, useEffect, useRef } from 'react';
import { ChatMessage, SearchResultItem } from './types';
import { 
  sendMessageStream, 
  generateSpeech, 
  decodeAudioData, 
  generateImage 
} from './services/geminiService';
import IntroScreen from './components/IntroScreen';
import { 
  Send, 
  Mic, 
  Volume2, 
  VolumeX, 
  RefreshCcw, 
  User, 
  Sparkles, 
  Sun, 
  Moon, 
  Key, 
  CreditCard, 
  ExternalLink, 
  DollarSign, 
  Search,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Download,
  Zap,
  Square
} from 'lucide-react';

const TypingIndicator = () => (
  <div className="flex items-center gap-1.5 py-2 px-1">
    <div className="w-1.5 h-1.5 bg-indigo-500/60 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
    <div className="w-1.5 h-1.5 bg-indigo-500/60 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
    <div className="w-1.5 h-1.5 bg-indigo-500/60 rounded-full animate-bounce"></div>
  </div>
);

const App: React.FC = () => {
  const [showIntro, setShowIntro] = useState(true);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isTurboMode, setIsTurboMode] = useState(true); // Default to Turbo for speed
  const [hasApiKey, setHasApiKey] = useState(false);
  const [checkingKey, setCheckingKey] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const abortControllerRef = useRef<boolean>(false);

  useEffect(() => {
    if (isDarkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [isDarkMode]);

  useEffect(() => {
    const checkKey = async () => {
      try {
        if (window.aistudio?.hasSelectedApiKey) {
          const hasKey = await window.aistudio.hasSelectedApiKey();
          setHasApiKey(hasKey);
        } else {
          setHasApiKey(true);
        }
      } catch (e) {
        console.error("Error checking API key:", e);
      } finally {
        setCheckingKey(false);
      }
    };
    checkKey();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSelectKey = async () => {
    if (window.aistudio?.openSelectKey) {
      try {
        await window.aistudio.openSelectKey();
        setHasApiKey(true);
        setError(null);
      } catch (e) {
        console.error("Failed to open key selector:", e);
      }
    }
  };

  const handleStopGenerating = () => {
    abortControllerRef.current = true;
  };

  const handleSend = async (e?: React.FormEvent, forceImage: boolean = false) => {
    e?.preventDefault();
    if (!input.trim() || isGenerating) return;

    const userText = input.trim();
    setInput('');
    setError(null);
    abortControllerRef.current = false;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: forceImage ? `🎨 Generate image for: ${userText}` : userText,
      timestamp: Date.now(),
    };

    setMessages(prev => [...prev, userMsg]);
    setIsGenerating(true);

    const assistantMsgId = (Date.now() + 1).toString();
    const assistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'model',
      text: '',
      timestamp: Date.now(),
      isGenerating: true,
    };
    setMessages(prev => [...prev, assistantMsg]);

    try {
      if (forceImage) {
        const imageUrl = await generateImage(userText);
        setMessages(prev => prev.map(m => 
          m.id === assistantMsgId ? { ...m, text: `Here is the image for: "${userText}"`, imageUrl, isGenerating: false } : m
        ));
      } else {
        const history = messages.map(m => ({
          role: m.role,
          parts: [{ text: m.text }]
        }));

        let fullText = '';
        let searchResults: SearchResultItem[] = [];

        const stream = sendMessageStream(userText, history, isTurboMode);
        for await (const chunk of stream) {
          if (abortControllerRef.current) break;

          fullText += chunk.text || '';
          
          const chunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
          if (chunks) {
            chunks.forEach(c => {
              if (c.web?.uri && c.web?.title) {
                if (!searchResults.find(r => r.url === c.web!.uri)) {
                  searchResults.push({ title: c.web!.title, url: c.web!.uri });
                }
              }
            });
          }

          setMessages(prev => prev.map(m => 
            m.id === assistantMsgId ? { ...m, text: fullText, searchResults } : m
          ));
        }

        // Logic for auto-image generation if prompt looks like it
        const lowercaseInput = userText.toLowerCase();
        if (!abortControllerRef.current && (lowercaseInput.includes('draw') || lowercaseInput.includes('generate image') || lowercaseInput.includes('visualize'))) {
           try {
             const imageUrl = await generateImage(userText);
             setMessages(prev => prev.map(m => 
               m.id === assistantMsgId ? { ...m, imageUrl } : m
             ));
           } catch (imgErr) {
             console.error("Image generation failed", imgErr);
           }
        }
        setMessages(prev => prev.map(m => m.id === assistantMsgId ? { ...m, isGenerating: false } : m));
      }
    } catch (err: any) {
      console.error(err);
      setError("Something went wrong. Please check your connection or API key.");
      setMessages(prev => prev.filter(m => m.id !== assistantMsgId));
    } finally {
      setIsGenerating(false);
      abortControllerRef.current = false;
    }
  };

  const speak = async (message: ChatMessage) => {
    if (message.isSpeaking) {
      stopSpeaking();
      return;
    }

    stopSpeaking();
    setMessages(prev => prev.map(m => m.id === message.id ? { ...m, isSpeaking: true } : m));

    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
      
      const audioBufferData = await generateSpeech(message.text);
      const audioBuffer = await decodeAudioData(new Uint8Array(audioBufferData), audioContextRef.current);
      
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContextRef.current.destination);
      source.onended = () => {
        setMessages(prev => prev.map(m => m.id === message.id ? { ...m, isSpeaking: false } : m));
        currentSourceRef.current = null;
      };
      
      currentSourceRef.current = source;
      source.start();
    } catch (err) {
      console.error("Speech generation failed", err);
      setMessages(prev => prev.map(m => m.id === message.id ? { ...m, isSpeaking: false } : m));
    }
  };

  const stopSpeaking = () => {
    if (currentSourceRef.current) {
      try { currentSourceRef.current.stop(); } catch (e) {}
      currentSourceRef.current = null;
    }
    setMessages(prev => prev.map(m => ({ ...m, isSpeaking: false })));
  };

  const clearChat = () => {
    stopSpeaking();
    setMessages([]);
  };

  const KeySelectionModal = () => (
    <div className="fixed inset-0 z-[200] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-900 border-2 border-indigo-500/50 rounded-2xl shadow-2xl max-w-md w-full p-8 relative">
            <div className="flex flex-col items-center text-center space-y-6">
                <div className="w-20 h-20 bg-indigo-100 dark:bg-indigo-900/30 rounded-full flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                    <CreditCard className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">API Key Required</h2>
                    <p className="text-slate-600 dark:text-slate-400 text-sm">QuickAI requires a Google Cloud project with billing enabled for high-quality voice and models.</p>
                </div>
                <button 
                    onClick={handleSelectKey}
                    className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold shadow-lg transition-all"
                >
                    Select Paid API Key
                </button>
                <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" className="text-xs text-indigo-400 underline">Billing Documentation</a>
            </div>
        </div>
    </div>
  );

  if (showIntro) return <IntroScreen onComplete={() => setShowIntro(false)} />;

  return (
    <div className="flex flex-col h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-200 transition-colors">
      {!checkingKey && !hasApiKey && <KeySelectionModal />}

      <header className="flex-shrink-0 border-b border-slate-200 dark:border-white/10 bg-white/70 dark:bg-slate-950/60 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-xl tracking-tight">QuickAI</h1>
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${isTurboMode ? 'bg-amber-500' : 'bg-emerald-500'}`}></span>
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                  {isTurboMode ? 'Turbo (Ultra Fast)' : 'Standard (Deep Search)'}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <button 
              onClick={() => setIsTurboMode(!isTurboMode)} 
              className={`p-2 rounded-lg transition-all ${isTurboMode ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-600' : 'text-slate-400 hover:text-amber-500'}`}
              title={isTurboMode ? "Standard Mode" : "Turbo Mode (Fastest)"}
            >
              <Zap className={`w-5 h-5 ${isTurboMode ? 'fill-amber-500' : ''}`} />
            </button>
            <button onClick={clearChat} className="p-2 text-slate-400 hover:text-red-500 transition-colors" title="Clear Chat">
              <Trash2 className="w-5 h-5" />
            </button>
            <button onClick={() => setIsDarkMode(!isDarkMode)} className="p-2 text-slate-400 hover:text-indigo-500 transition-colors">
              {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button onClick={handleSelectKey} className="p-2 text-slate-400 hover:text-indigo-500 transition-colors">
              <Key className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        <div className="max-w-4xl mx-auto flex flex-col space-y-6">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-center space-y-4 animate-in fade-in slide-in-from-bottom-4">
              <div className="w-20 h-20 bg-indigo-500/10 rounded-full flex items-center justify-center mb-4">
                <Sparkles className="w-10 h-10 text-indigo-500" />
              </div>
              <h2 className="text-3xl font-bold">QuickAI</h2>
              <p className="text-slate-500 max-w-sm">English and Hindi voice assistant. Turbo mode is on for instant replies.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg mt-8">
                {["Tell me a joke", "Draw a fast car", "Explain AI in Hindi", "Top news today"].map(t => (
                  <button key={t} onClick={() => { setInput(t); }} className="p-3 text-left bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl hover:bg-slate-50 dark:hover:bg-white/10 transition-colors text-sm font-medium">
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} group animate-in fade-in duration-300`}>
              <div className={`flex gap-3 max-w-[85%] md:max-w-[75%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                <div className={`flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center shadow-sm ${msg.role === 'user' ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-800'}`}>
                  {msg.role === 'user' ? <User className="w-5 h-5 text-white" /> : <Sparkles className="w-5 h-5 text-indigo-500" />}
                </div>
                <div className={`space-y-2 ${msg.role === 'user' ? 'text-right' : 'text-left'}`}>
                  <div className={`p-4 rounded-2xl shadow-sm ${
                    msg.role === 'user' 
                    ? 'bg-indigo-600 text-white rounded-tr-none' 
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-tl-none'
                  }`}>
                    {msg.text ? (
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                    ) : (
                      msg.isGenerating && <TypingIndicator />
                    )}
                    {msg.imageUrl && (
                      <div className="mt-4 relative group/image rounded-xl overflow-hidden border border-slate-200 dark:border-white/10">
                        <img src={msg.imageUrl} alt="AI Generated" className="w-full h-auto" />
                        <a 
                          href={msg.imageUrl} 
                          download={`QuickAI-${msg.id}.png`}
                          className="absolute top-2 right-2 p-2 bg-black/50 backdrop-blur-md text-white rounded-lg opacity-100 md:opacity-0 md:group-hover/image:opacity-100 transition-opacity flex items-center justify-center shadow-lg hover:bg-indigo-600"
                          title="Download Image"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      </div>
                    )}
                  </div>
                  
                  {msg.role === 'model' && !msg.isGenerating && (
                    <div className="flex flex-wrap items-center gap-2 px-1">
                      <button 
                        onClick={() => speak(msg)}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${
                          msg.isSpeaking 
                          ? 'bg-indigo-500 text-white' 
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-indigo-500'
                        }`}
                      >
                        {msg.isSpeaking ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                        {msg.isSpeaking ? 'Stop Speaking' : 'Speak'}
                      </button>

                      {msg.imageUrl && (
                        <a 
                          href={msg.imageUrl} 
                          download={`QuickAI-${msg.id}.png`}
                          className="flex items-center gap-1.5 px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-indigo-500 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors"
                        >
                          <Download className="w-3 h-3" />
                          Download
                        </a>
                      )}
                      
                      {msg.searchResults && msg.searchResults.length > 0 && (
                        <div className="flex gap-1">
                          {msg.searchResults.slice(0, 3).map((r, i) => (
                            <a key={i} href={r.url} target="_blank" className="flex items-center gap-1 px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded-md text-[10px] text-slate-500 hover:text-indigo-500">
                              <Search className="w-3 h-3" />
                              <span className="truncate max-w-[80px]">{r.title}</span>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      </main>

      <footer className="flex-shrink-0 p-4 bg-white/70 dark:bg-slate-950/60 backdrop-blur-md border-t border-slate-200 dark:border-white/10">
        <div className="max-w-4xl mx-auto flex items-end gap-2">
          <form onSubmit={handleSend} className="flex-1 relative">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={isTurboMode ? "Turbo mode: Extra Fast Replies..." : "Type your message here..."}
              className="w-full p-4 pr-12 rounded-2xl bg-slate-100 dark:bg-slate-900 border-none focus:ring-2 focus:ring-indigo-500 resize-none max-h-40 min-h-[56px] transition-all"
              rows={1}
            />
            <div className="absolute right-3 bottom-3 flex items-center gap-1">
               {isGenerating && <Loader2 className={`w-5 h-5 animate-spin ${isTurboMode ? 'text-amber-500' : 'text-indigo-500'}`} />}
            </div>
          </form>
          <div className="flex items-center gap-2">
            {isGenerating ? (
              <button
                onClick={handleStopGenerating}
                title="Stop Generation"
                className="p-4 bg-red-600 hover:bg-red-500 text-white rounded-2xl shadow-lg transition-all animate-pulse"
              >
                <Square className="w-5 h-5 fill-current" />
              </button>
            ) : (
              <>
                <button
                  onClick={() => handleSend(undefined, true)}
                  disabled={!input.trim() || isGenerating}
                  title="Generate Image"
                  className="p-4 bg-purple-600 hover:bg-purple-500 text-white rounded-2xl shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>
                <button
                  onClick={() => handleSend()}
                  disabled={!input.trim() || isGenerating}
                  className={`p-4 text-white rounded-2xl shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all ${isTurboMode ? 'bg-amber-600 hover:bg-amber-500' : 'bg-indigo-600 hover:bg-indigo-500'}`}
                >
                  <Send className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        </div>
        <div className="flex justify-center gap-4 mt-2">
           <p className="text-[10px] text-slate-500">
            {isTurboMode ? '⚡ Ultra Low Latency Active' : '🔍 Research Mode Active'}
           </p>
        </div>
      </footer>
    </div>
  );
};

export default App;
