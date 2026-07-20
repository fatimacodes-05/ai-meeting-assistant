import { useEffect, useRef, useState } from "react";

const TARGET_SAMPLE_RATE = 16000;

function float32ToPcm16(input: Float32Array): Int16Array {
    const output = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
        const sample = Math.max(-1, Math.min(1, input[i]));
        output[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    }
    return output;
}

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Int16Array {
    if (inputSampleRate === TARGET_SAMPLE_RATE) {
        return float32ToPcm16(input);
    }

    const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
    const outputLength = Math.round(input.length / ratio);
    const output = new Int16Array(outputLength);

    for (let i = 0; i < outputLength; i++) {
        const sourceIndex = Math.floor(i * ratio);
        const sample = Math.max(-1, Math.min(1, input[sourceIndex]));
        output[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    }

    return output;
}

export function useSTT(
    isStreamReady: boolean,
    isAvatarTalking: boolean,
    speak: (text: string) => Promise<any>
) {
    const [transcript, setTranscript] = useState("");
    const [status, setStatus] = useState("disconnected");
    const [error, setError] = useState<string | null>(null);

    const wsRef = useRef<WebSocket | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const processorRef = useRef<ScriptProcessorNode | null>(null);
    const mediaStreamRef = useRef<MediaStream | null>(null);
    const isAvatarTalkingRef = useRef(isAvatarTalking);
    const speakRef = useRef(speak);

    isAvatarTalkingRef.current = isAvatarTalking;
    speakRef.current = speak;

    useEffect(() => {
        if (!isStreamReady) return;

        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const wsUrl = `${protocol}//${window.location.host}/api/stt`;

        console.log("Connecting to STT WebSocket at:", wsUrl);
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = async () => {
            console.log("STT WebSocket Connected");
            setStatus("connecting to assemblyai");

            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        echoCancellation: true,
                        noiseSuppression: true,
                        autoGainControl: true,
                    },
                });
                mediaStreamRef.current = stream;

                const audioContext = new AudioContext();
                audioContextRef.current = audioContext;

                const source = audioContext.createMediaStreamSource(stream);
                const processor = audioContext.createScriptProcessor(4096, 1, 1);
                processorRef.current = processor;

                processor.onaudioprocess = (event) => {
                    if (
                        ws.readyState !== WebSocket.OPEN ||
                        isAvatarTalkingRef.current
                    ) {
                        return;
                    }

                    const input = event.inputBuffer.getChannelData(0);
                    const pcm16 = downsampleTo16k(input, audioContext.sampleRate);
                    ws.send(pcm16.buffer);
                };

                source.connect(processor);
                processor.connect(audioContext.destination);
            } catch (err: any) {
                console.error("Error setting up audio capture:", err);
                setError(err.message || "Failed to access microphone.");
            }
        };

        ws.onmessage = async (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === "status") {
                    setStatus(data.status);
                } else if (data.type === "transcript") {
                    setTranscript(data.transcript);
                } else if (data.type === "answer") {
                    console.log("Received RAG answer:", data.answer);
                    await speakRef.current(data.answer);
                } else if (data.type === "error") {
                    setError(data.message);
                }
            } catch (err) {
                console.error("Error parsing WebSocket message:", err);
            }
        };

        ws.onerror = (err) => {
            console.error("STT WebSocket error:", err);
            setStatus("error");
        };

        ws.onclose = () => {
            console.log("STT WebSocket closed");
            setStatus("disconnected");

            processorRef.current?.disconnect();
            processorRef.current = null;

            mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
            mediaStreamRef.current = null;

            if (audioContextRef.current && audioContextRef.current.state !== "closed") {
                void audioContextRef.current.close();
            }
            audioContextRef.current = null;
        };

        return () => {
            ws.close();

            processorRef.current?.disconnect();
            processorRef.current = null;

            mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
            mediaStreamRef.current = null;

            if (audioContextRef.current && audioContextRef.current.state !== "closed") {
                void audioContextRef.current.close();
            }
            audioContextRef.current = null;
        };
    }, [isStreamReady]);

    return {
        transcript,
        status,
        error,
    };
}
