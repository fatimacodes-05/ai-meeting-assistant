import { Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { env } from "./config/env";

const ASSEMBLYAI_SAMPLE_RATE = 16000;

function buildAssemblyAiUrl() {
    const params = new URLSearchParams({
        sample_rate: String(ASSEMBLYAI_SAMPLE_RATE),
        format_turns: "true",
        speech_model: "universal-streaming-english",
    });
    return `wss://streaming.assemblyai.com/v3/ws?${params.toString()}`;
}

async function callRagService(finalQuestion: string, wsClient: WebSocket) {
    console.log(`Sending question to RAG service at: ${env.RAG_SERVICE_URL}`);
    try {
        const ragResponse = await fetch(`${env.RAG_SERVICE_URL}/ask`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ question: finalQuestion }),
        });

        if (!ragResponse.ok) {
            throw new Error(`RAG backend error: ${await ragResponse.text()}`);
        }

        const ragResult = await ragResponse.json();
        console.log(`Received RAG answer: "${ragResult.answer}"`);

        wsClient.send(JSON.stringify({
            type: "answer",
            answer: ragResult.answer,
            question: finalQuestion,
        }));
    } catch (ragErr: any) {
        console.error("Error calling RAG service:", ragErr);
        wsClient.send(JSON.stringify({
            type: "error",
            message: `RAG backend error: ${ragErr.message || ragErr}`,
        }));
    }
}

function closeAssemblyAiSocket(assemblyAiSocket: WebSocket | null) {
    if (!assemblyAiSocket || assemblyAiSocket.readyState !== WebSocket.OPEN) {
        return;
    }

    try {
        assemblyAiSocket.send(JSON.stringify({ type: "Terminate" }));
    } catch (error) {
        console.error("Error sending AssemblyAI termination message:", error);
    }

    assemblyAiSocket.close();
}

export function setupWebsocketHandler(server: Server) {
    const wss = new WebSocketServer({ noServer: true });

    server.on("upgrade", (request, socket, head) => {
        const urlStr = request.url || "";
        const protocol = request.headers.referer?.startsWith("https") ? "https" : "http";
        const { pathname } = new URL(urlStr, `${protocol}://${request.headers.host || "localhost"}`);

        if (pathname === "/api/stt") {
            wss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
                wss.emit("connection", ws, request);
            });
        } else {
            socket.destroy();
        }
    });

    wss.on("connection", (wsClient: WebSocket) => {
        console.log("Client connected to STT WebSocket");

        let assemblyAiSocket: WebSocket | null = null;
        let isProcessingTurn = false;

        const assemblyAiApiKey = env.ASSEMBLYAI_API_KEY;
        if (!assemblyAiApiKey) {
            console.error("ASSEMBLYAI_API_KEY is not set. Cannot start transcription.");
            wsClient.send(JSON.stringify({ type: "error", message: "ASSEMBLYAI_API_KEY is not set." }));
            wsClient.close();
            return;
        }

        try {
            assemblyAiSocket = new WebSocket(buildAssemblyAiUrl(), {
                headers: {
                    Authorization: assemblyAiApiKey,
                },
            });
        } catch (error) {
            console.error("Error creating AssemblyAI WebSocket:", error);
            wsClient.close();
            return;
        }

        assemblyAiSocket.on("open", () => {
            console.log("Connected to AssemblyAI streaming API");
        });

        assemblyAiSocket.on("message", async (data: Buffer) => {
            try {
                const response = JSON.parse(data.toString());

                if (response.type === "Begin") {
                    console.log("AssemblyAI session started:", response.id);
                    wsClient.send(JSON.stringify({ type: "status", status: "ready" }));
                    return;
                }

                if (response.type === "Turn") {
                    const transcript = (response.transcript || "").trim();
                    const endOfTurn = Boolean(response.end_of_turn);

                    if (transcript) {
                        wsClient.send(JSON.stringify({
                            type: "transcript",
                            transcript,
                            is_final: endOfTurn,
                        }));
                    }

                    if (endOfTurn && transcript && !isProcessingTurn) {
                        isProcessingTurn = true;
                        const finalQuestion = transcript;
                        console.log(`Speech finalized: "${finalQuestion}"`);

                        wsClient.send(JSON.stringify({
                            type: "transcript",
                            transcript: finalQuestion,
                            is_final: true,
                        }));

                        await callRagService(finalQuestion, wsClient);
                        isProcessingTurn = false;
                    }
                    return;
                }

                if (response.type === "Termination") {
                    console.log("AssemblyAI session terminated");
                    return;
                }

                if (response.error) {
                    console.error("AssemblyAI error:", response.error);
                    wsClient.send(JSON.stringify({
                        type: "error",
                        message: `AssemblyAI error: ${response.error}`,
                    }));
                }
            } catch (err) {
                console.error("Error parsing AssemblyAI message:", err);
            }
        });

        assemblyAiSocket.on("close", () => {
            console.log("AssemblyAI connection closed");
            wsClient.close();
        });

        assemblyAiSocket.on("error", (error: any) => {
            console.error("AssemblyAI connection error:", error);
            wsClient.send(JSON.stringify({ type: "error", message: "AssemblyAI connection failure." }));
            wsClient.close();
        });

        wsClient.on("message", (message: Buffer, isBinary: boolean) => {
            if (isBinary && assemblyAiSocket && assemblyAiSocket.readyState === WebSocket.OPEN) {
                assemblyAiSocket.send(message);
            }
        });

        wsClient.on("close", () => {
            console.log("Client closed connection");
            closeAssemblyAiSocket(assemblyAiSocket);
        });

        wsClient.on("error", (error: any) => {
            console.error("Client connection error:", error);
            closeAssemblyAiSocket(assemblyAiSocket);
        });
    });
}
