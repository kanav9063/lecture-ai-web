"use client";

import { useState, useRef, useCallback, useEffect } from "react";

// ─── Types ───────────────────────────────────────────
interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface TranscriptEntry {
  time: string;
  text: string;
}

// ─── Audio Recorder Hook ─────────────────────────────
function useAudioRecorder(onChunk: (blob: Blob) => void, intervalMs = 8000) {
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const [recording, setRecording] = useState(false);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    streamRef.current = stream;

    const startChunk = () => {
      const mr = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus" });
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      mr.onstop = () => {
        if (chunks.length > 0) {
          onChunk(new Blob(chunks, { type: "audio/webm" }));
        }
        // Start next chunk if still recording
        if (streamRef.current?.active) {
          startChunk();
        }
      };
      mr.start();
      mediaRecRef.current = mr;

      // Stop after interval to create chunk
      intervalRef.current = setTimeout(() => {
        if (mr.state === "recording") mr.stop();
      }, intervalMs);
    };

    startChunk();
    setRecording(true);
  }, [onChunk, intervalMs]);

  const stop = useCallback(() => {
    if (intervalRef.current) clearTimeout(intervalRef.current);
    if (mediaRecRef.current?.state === "recording") mediaRecRef.current.stop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setRecording(false);
  }, []);

  return { recording, start, stop };
}

// ─── Main Page ───────────────────────────────────────
export default function Home() {
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [tab, setTab] = useState<"transcript" | "chat">("transcript");
  const [status, setStatus] = useState("Ready");
  const [startTime, setStartTime] = useState<number | null>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const getTimestamp = useCallback(() => {
    if (!startTime) return "00:00";
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    const m = Math.floor(elapsed / 60).toString().padStart(2, "0");
    const s = (elapsed % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  }, [startTime]);

  const handleChunk = useCallback(
    async (blob: Blob) => {
      setStatus("Transcribing...");
      try {
        const formData = new FormData();
        formData.append("audio", blob, "chunk.webm");
        const res = await fetch("/api/transcribe", { method: "POST", body: formData });
        const data = await res.json();
        if (data.text && data.text.trim()) {
          const entry: TranscriptEntry = { time: getTimestamp(), text: data.text.trim() };
          setTranscript((prev) => [...prev, entry]);
        }
        setStatus("Listening...");
      } catch {
        setStatus("Transcription error");
      }
    },
    [getTimestamp]
  );

  const { recording, start, stop } = useAudioRecorder(handleChunk);

  const toggleRecording = async () => {
    if (recording) {
      stop();
      setStatus("Stopped");
    } else {
      setStartTime(Date.now());
      await start();
      setStatus("Listening...");
    }
  };

  // Build full transcript string for Q&A
  const fullTranscript = transcript.map((t) => `[${t.time}] ${t.text}`).join("\n");

  const askQuestion = async () => {
    if (!question.trim() || asking) return;
    const q = question.trim();
    setQuestion("");
    setChat((prev) => [...prev, { role: "user", content: q }]);
    setAsking(true);
    setTab("chat");

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, transcript: fullTranscript }),
      });

      if (!res.ok) throw new Error("Request failed");

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let fullAnswer = "";

      setChat((prev) => [...prev, { role: "assistant", content: "" }]);

      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value);
        const lines = text.split("\n").filter((l) => l.startsWith("data: "));

        for (const line of lines) {
          const payload = line.slice(6);
          if (payload === "[DONE]") break;
          try {
            const { text: token } = JSON.parse(payload);
            fullAnswer += token;
            setChat((prev) => {
              const updated = [...prev];
              updated[updated.length - 1] = { role: "assistant", content: fullAnswer };
              return updated;
            });
          } catch { /* skip */ }
        }
      }
    } catch {
      setChat((prev) => [...prev, { role: "assistant", content: "⚠️ Failed to get answer" }]);
    } finally {
      setAsking(false);
    }
  };

  // Auto-scroll
  useEffect(() => {
    if (tab === "transcript" && transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [transcript, tab]);

  useEffect(() => {
    if (tab === "chat" && chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [chat, tab]);

  // Quick actions
  const quickActions = [
    { label: "Summarize", q: "Summarize what's been covered so far in 3-5 bullet points" },
    { label: "Explain last part", q: "Explain the last thing the professor said in simpler terms" },
    { label: "Key takeaways", q: "What are the key takeaways from this lecture so far?" },
  ];

  return (
    <div className="flex flex-col h-[100dvh] max-w-lg mx-auto">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-2">
          <span className="text-lg font-semibold">🎓 Lecture AI</span>
          {recording && (
            <span className="flex items-center gap-1 text-xs text-red-400">
              <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse-ring" />
              LIVE
            </span>
          )}
        </div>
        <button
          onClick={toggleRecording}
          className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
            recording
              ? "bg-red-500/20 text-red-400 border border-red-500/40"
              : "bg-blue-500/20 text-blue-400 border border-blue-500/40"
          }`}
        >
          {recording ? "⏹ Stop" : "🎙 Record"}
        </button>
      </header>

      {/* Status bar */}
      <div className="px-4 py-1.5 text-xs text-[var(--muted)] border-b border-[var(--border)] flex justify-between">
        <span>{status}</span>
        <span>{transcript.length} segments</span>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[var(--border)]">
        <button
          onClick={() => setTab("transcript")}
          className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
            tab === "transcript"
              ? "text-blue-400 border-b-2 border-blue-400"
              : "text-[var(--muted)]"
          }`}
        >
          📝 Transcript
        </button>
        <button
          onClick={() => setTab("chat")}
          className={`flex-1 py-2.5 text-sm font-medium transition-colors relative ${
            tab === "chat"
              ? "text-blue-400 border-b-2 border-blue-400"
              : "text-[var(--muted)]"
          }`}
        >
          💬 Ask AI
          {chat.length > 0 && tab !== "chat" && (
            <span className="absolute top-1 right-8 w-2 h-2 bg-blue-500 rounded-full" />
          )}
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {tab === "transcript" ? (
          <div ref={transcriptRef} className="h-full overflow-y-auto px-4 py-3 space-y-3">
            {transcript.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-[var(--muted)] text-sm">
                <span className="text-4xl mb-3">🎤</span>
                <p>Tap <strong>Record</strong> to start capturing</p>
                <p className="text-xs mt-1">Point your phone mic at the professor</p>
              </div>
            ) : (
              transcript.map((entry, i) => (
                <div key={i} className="flex gap-2">
                  <span className="text-xs text-[var(--muted)] mt-0.5 shrink-0 font-mono">
                    {entry.time}
                  </span>
                  <p className="text-sm leading-relaxed">{entry.text}</p>
                </div>
              ))
            )}
          </div>
        ) : (
          <div ref={chatRef} className="h-full overflow-y-auto px-4 py-3 space-y-3">
            {chat.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-[var(--muted)] text-sm">
                <span className="text-4xl mb-3">💡</span>
                <p>Ask about what the professor said</p>
                <div className="flex flex-wrap gap-2 mt-4 justify-center">
                  {quickActions.map((a) => (
                    <button
                      key={a.label}
                      onClick={() => { setQuestion(a.q); inputRef.current?.focus(); }}
                      className="px-3 py-1.5 rounded-full text-xs bg-[var(--surface-2)] border border-[var(--border)] text-[var(--muted)] hover:text-white transition-colors"
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chat.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-blue-600 text-white rounded-br-md"
                        : "bg-[var(--surface-2)] text-[var(--foreground)] rounded-bl-md"
                    }`}
                  >
                    {msg.content || (
                      <span className="text-[var(--muted)] animate-pulse">Thinking...</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Quick actions (when in chat with messages) */}
      {tab === "chat" && chat.length > 0 && (
        <div className="flex gap-2 px-4 py-2 overflow-x-auto border-t border-[var(--border)]">
          {quickActions.map((a) => (
            <button
              key={a.label}
              onClick={() => { setQuestion(a.q); inputRef.current?.focus(); }}
              className="shrink-0 px-3 py-1 rounded-full text-xs bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)]"
            >
              {a.label}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="px-3 py-3 border-t border-[var(--border)] bg-[var(--surface)]">
        <form
          onSubmit={(e) => { e.preventDefault(); askQuestion(); }}
          className="flex gap-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={transcript.length > 0 ? "Ask about the lecture..." : "Start recording first..."}
            disabled={transcript.length === 0 && !asking}
            className="flex-1 px-4 py-2.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-sm text-white placeholder-[var(--muted)] focus:outline-none focus:border-blue-500/50 disabled:opacity-40"
          />
          <button
            type="submit"
            disabled={!question.trim() || asking || transcript.length === 0}
            className="px-4 py-2.5 rounded-full bg-blue-600 text-white text-sm font-medium disabled:opacity-40 transition-opacity"
          >
            {asking ? "..." : "Ask"}
          </button>
        </form>
      </div>
    </div>
  );
}
