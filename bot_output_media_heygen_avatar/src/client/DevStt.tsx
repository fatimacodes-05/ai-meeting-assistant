import { useState } from "react";
import { useSTT } from "./hooks/use-stt";

export default function DevStt() {
    const [mockAvatarTalking, setMockAvatarTalking] = useState(false);
    const [lastAnswer, setLastAnswer] = useState<string | null>(null);
    const [history, setHistory] = useState<Array<{ question: string; answer: string; time: string }>>([]);

    const mockSpeak = async (answerText: string) => {
        console.log("[MOCK AVATAR SPEAK]:", answerText);
        setLastAnswer(answerText);

        // Add to local history
        setHistory((prev) => [
            {
                question: currentQuestionRef.current || "Voice Query",
                answer: answerText,
                time: new Date().toLocaleTimeString(),
            },
            ...prev,
        ]);

        // Automatically simulate avatar talking for 3 seconds to test audio suppression
        setMockAvatarTalking(true);
        setTimeout(() => {
            setMockAvatarTalking(false);
        }, 4000);
    };

    // Keep track of what transcript is generated so we can associate it when the answer arrives
    const currentQuestionRef = { current: "" };

    const { transcript, status, error } = useSTT(
        true, // always ready
        mockAvatarTalking,
        mockSpeak
    );

    if (transcript) {
        currentQuestionRef.current = transcript;
    }

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 font-sans">
            <div className="w-full max-w-2xl bg-slate-900/60 border border-slate-800/80 backdrop-blur rounded-2xl p-8 shadow-2xl flex flex-col gap-6">

                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                    <div>
                        <h1 className="text-xl font-bold bg-gradient-to-r from-purple-400 to-indigo-400 bg-clip-text text-transparent">
                            RAG STT Offline Test Bench
                        </h1>
                        <p className="text-xs text-slate-400 mt-1">
                            Tests microphone → Node WS → Deepgram → RAG (Gemini) without utilizing HeyGen credits.
                        </p>
                    </div>
                    <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                        <span className="w-2 h-2 bg-indigo-400 rounded-full animate-pulse" />
                        DEV_MODE
                    </span>
                </div>

                {/* Status Bar */}
                <div className="grid grid-cols-3 gap-4">
                    <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-850 flex flex-col gap-1.5 text-center">
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">STT Server Status</span>
                        <span className="text-sm font-semibold capitalize text-emerald-400">{status}</span>
                    </div>

                    <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-850 flex flex-col gap-1.5 text-center">
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Avatar Sim</span>
                        <button
                            onClick={() => setMockAvatarTalking(!mockAvatarTalking)}
                            className={`text-xs font-bold py-0.5 px-2 rounded mx-auto transition ${mockAvatarTalking
                                    ? "bg-purple-500/25 border border-purple-500/50 text-purple-300"
                                    : "bg-slate-800 border border-slate-700 text-slate-400 hover:bg-slate-750"
                                }`}
                        >
                            {mockAvatarTalking ? "Avatar speaking 🔇" : "Avatar idle 🔊"}
                        </button>
                    </div>

                    <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-850 flex flex-col gap-1.5 text-center">
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Device Mic</span>
                        <span className="text-sm font-semibold text-sky-400">Capturing</span>
                    </div>
                </div>

                {/* System Error Notification */}
                {error && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl text-sm leading-relaxed">
                        ⚠️ **Microphone/STT Error:** {error}
                    </div>
                )}

                {/* Live Transcript */}
                <div className="flex flex-col gap-2">
                    <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Live Voice Transcription</h2>
                    <div className="bg-slate-950/80 border border-slate-850 rounded-xl p-4 min-h-[80px] flex items-center justify-center text-center">
                        {transcript ? (
                            <p className="text-lg font-medium text-purple-300 leading-relaxed italic animate-pulse">
                                "{transcript}"
                            </p>
                        ) : (
                            <p className="text-sm text-slate-500">
                                Speak into your microphone... (Automatic silence detection will submit)
                            </p>
                        )}
                    </div>
                </div>

                {/* Latest Answer RAG grounded response */}
                <div className="flex flex-col gap-2">
                    <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Grounded Response (FastAPI /ask)</h2>
                    <div className="bg-slate-950/80 border border-slate-850 rounded-xl p-5 min-h-[120px] flex flex-col justify-between">
                        {lastAnswer ? (
                            <div className="flex flex-col gap-2">
                                <p className="text-base text-teal-300 leading-relaxed font-semibold">
                                    {lastAnswer}
                                </p>
                                <span className="text-[10px] text-slate-500 self-end">
                                    Simulating voice lockout... (mic muted)
                                </span>
                            </div>
                        ) : (
                            <div className="text-center my-auto">
                                <p className="text-sm text-slate-500">
                                    No response generated yet.
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Interaction History */}
                {history.length > 0 && (
                    <div className="flex flex-col gap-3 border-t border-slate-800/80 pt-4 max-h-[220px] overflow-y-auto pr-1">
                        <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Session History</h2>
                        <div className="flex flex-col gap-3">
                            {history.map((item, idx) => (
                                <div key={idx} className="bg-slate-950/30 border border-slate-850 rounded-xl p-4 flex flex-col gap-2 text-xs">
                                    <div className="flex justify-between text-slate-400 border-b border-slate-900 pb-1">
                                        <span className="font-semibold text-purple-400 italic">"Q: {item.question}"</span>
                                        <span>{item.time}</span>
                                    </div>
                                    <p className="text-slate-300 leading-relaxed">
                                        Answer: {item.answer}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}
