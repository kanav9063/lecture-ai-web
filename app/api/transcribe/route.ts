import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

function getClient() {
  return new OpenAI();
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const audio = formData.get("audio") as File;
    
    if (!audio) {
      return NextResponse.json({ error: "No audio file" }, { status: 400 });
    }

    const transcription = await getClient().audio.transcriptions.create({
      file: audio,
      model: "gpt-4o-mini-transcribe",
      response_format: "text",
      language: "en",
    });

    return NextResponse.json({ text: transcription });
  } catch (error: unknown) {
    console.error("Transcription error:", error);
    const message = error instanceof Error ? error.message : "Transcription failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
