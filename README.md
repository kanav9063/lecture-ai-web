# 🎓 Live Lecture AI

**Open your phone in class → record → ask AI questions about what the professor is saying — in real time.**

## How It Works

1. **🎙 Tap Record** — your phone mic captures the professor's audio
2. **📝 Live Transcript** — audio is transcribed in ~8 second chunks
3. **💬 Ask Questions** — type a question, AI answers based on what was actually said
4. **⚡ Quick Actions** — "Summarize", "Explain last part", "Key takeaways"

## Stack

- **Next.js 15** + TypeScript + Tailwind CSS
- **OpenAI Whisper** (`gpt-4o-mini-transcribe`) for speech-to-text
- **GPT-4o-mini** for Q&A (streaming responses)
- **Mobile-first** — designed for phone use in class
- **PWA-ready** — add to home screen for app-like experience

## Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/kanav9063/lecture-ai-web&env=OPENAI_API_KEY&envDescription=Your%20OpenAI%20API%20key&project-name=lecture-ai)

Or manually:

```bash
# Clone
git clone https://github.com/kanav9063/lecture-ai-web.git
cd lecture-ai-web

# Install
npm install

# Add your OpenAI key
cp .env.example .env.local
# Edit .env.local with your key

# Run locally
npm run dev
```

Then open `http://localhost:3000` on your phone (same WiFi network).

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENAI_API_KEY` | Yes | Your OpenAI API key |

## Architecture

```
Phone Mic → MediaRecorder (8s chunks)
                │
                ▼
        /api/transcribe  →  OpenAI Whisper  →  transcript[]
                                                    │
        /api/ask  ←  question + transcript  ────────┘
            │
            ▼
        GPT-4o-mini (streaming)  →  chat bubbles
```

## Tips for Class

- **Prop your phone up** with the mic pointing toward the professor
- Works best in **quiet-ish rooms** (lecture halls are fine)
- The **8-second chunk interval** balances latency vs accuracy
- Use **Quick Actions** for instant summaries
- Switch between **Transcript** and **Ask AI** tabs freely
- Add to home screen (Safari → Share → Add to Home Screen) for fullscreen

## Cost

- Transcription: ~$0.003 per minute (gpt-4o-mini-transcribe)
- Q&A: ~$0.001 per question (gpt-4o-mini)
- **A 1-hour lecture costs roughly $0.20**

## License

MIT
