
import { GoogleGenAI, Modality } from "@google/genai";
import { blobToBase64 } from "../utils/audioUtils";

// Ensure the API key is available in the environment variables
if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const generateSpeech = async (text: string, voiceName: string): Promise<string> => {
    try {
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash-preview-tts",
            contents: [{ parts: [{ text: `Say cheerfully: ${text}` }] }],
            config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: voiceName },
                    },
                },
            },
        });

        // Use optional chaining and nullish coalescing for safer access
        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        
        if (!base64Audio) {
            throw new Error("No audio data received from API.");
        }
        
        return base64Audio;
    } catch (error) {
        console.error("Error in generateSpeech:", error);
        // Re-throw the error to be caught by the calling function
        throw error;
    }
};

export const transcribeAudio = async (audioBlob: Blob): Promise<string> => {
    try {
        const audioData = await blobToBase64(audioBlob);
        const audioPart = {
            inlineData: {
                mimeType: audioBlob.type,
                data: audioData,
            },
        };
        const textPart = {
            text: "Transcribe the following audio to text."
        };

        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: { parts: [textPart, audioPart] },
        });

        const transcription = response.text;
        if (transcription === undefined) {
            throw new Error("No transcription received from API.");
        }
        return transcription;
    } catch (error) {
        console.error("Error in transcribeAudio:", error);
        throw error;
    }
}