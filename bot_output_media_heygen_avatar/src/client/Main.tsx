import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import App from "./App";
import DevStt from "./DevStt";
import "./index.css";
import { Toaster } from "./components/ui/Sonner";
import { LiveAvatarContextProvider } from "./contexts/LiveAvatarContext";

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
        <ThemeProvider attribute="class" defaultTheme="dark">
            <Toaster />
            <QueryClientProvider client={queryClient}>
                <LiveAvatarContextProvider>
                    <BrowserRouter>
                        <Routes>
                            <Route path="/" element={<App />} />
                            <Route path="/dev-stt" element={<DevStt />} />
                        </Routes>
                    </BrowserRouter>
                </LiveAvatarContextProvider>
            </QueryClientProvider>
        </ThemeProvider>
    </React.StrictMode>,
);
