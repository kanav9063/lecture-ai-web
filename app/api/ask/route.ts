import { NextRequest } from "next/server";
import OpenAI from "openai";

function getClient() {
  return new OpenAI();
}

export async function POST(req: NextRequest) {
  try {
    const { question, transcript } = await req.json();

    if (!question || !transcript) {
      return new Response(JSON.stringify({ error: "Missing question or transcript" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Trim transcript to last ~10k chars
    const trimmedTranscript = transcript.length > 10000
      ? "...\n" + transcript.slice(-10000)
      : transcript;

    const stream = await getClient().chat.completions.create({
      model: "gpt-4o-mini",
      stream: true,
      messages: [
        {
          role: "system",
          content: `You are a brilliant study companion helping a student understand a live lecture in real time.

CONTEXT: The student is sitting in class right now. They can hear the professor but need help understanding concepts.

TRANSCRIPT OF WHAT THE PROFESSOR HAS SAID:
---
${trimmedTranscript}
---

RULES:
1. Answer based ONLY on what the professor has said in the transcript above
2. Be concise — the student needs quick answers they can read on their phone
3. Use **bold** for key terms
4. If the professor hasn't covered the topic yet, say so briefly
5. Connect concepts to what was said earlier when relevant
6. For math/formulas, write them clearly
7. Keep answers to 2-5 sentences unless a longer explanation is needed`,
        },
        { role: "user", content: question },
      ],
      temperature: 0.3,
      max_tokens: 500,
    });

    // Stream the response
    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        for await (const chunk of stream) {
          const text = chunk.choices[0]?.delta?.content || "";
          if (text) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text })}\n\n`));
          }
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error: unknown) {
    console.error("Ask error:", error);
    const message = error instanceof Error ? error.message : "Failed to get answer";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
