/**
 * Hlasová vrstva běží lokálně a zdarma. Výchozí implementace (fáze 2) bude
 * sherpa-onnx (`sherpa-onnx-node`): Whisper pro řeč na text, Piper (VITS) pro text
 * na řeč a Silero VAD pro hands-free. Placené služby (ElevenLabs, OpenAI TTS)
 * mohou být jen volitelné implementace těchto rozhraní.
 */

/** 16 kHz mono PCM, float32 v rozsahu -1..1. */
export type Pcm16k = Float32Array

export interface SpeechToText {
  /** Přepíše jeden úsek řeči (po detekci konce věty přes VAD nebo po uvolnění klávesy). */
  transcribe(audio: Pcm16k, language?: string): Promise<string>
}

export interface SynthesizedAudio {
  samples: Float32Array
  sampleRate: number
}

export interface TextToSpeech {
  /** Syntéza jedné věty. Volá se po větách, aby ATLAS začal mluvit dřív, než Claude dopíše. */
  synthesize(text: string): Promise<SynthesizedAudio>
}

export interface VoiceActivityDetector {
  /** Vrací hotové úseky řeči z průběžně přicházejícího zvuku z mikrofonu. */
  push(chunk: Pcm16k): Pcm16k[]
  reset(): void
}
