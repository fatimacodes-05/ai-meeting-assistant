import os
import sys
import contextvars
from datetime import datetime
from google import genai
from google.genai import types
from dotenv import load_dotenv
from retrieval import retrieve

load_dotenv()

client = genai.Client()

# ContextVars to isolate state across concurrent requests
retrieved_chunks_var = contextvars.ContextVar("retrieved_chunks", default=[])
collection_name_var = contextvars.ContextVar("collection_name", default="meeting_kb")
top_k_var = contextvars.ContextVar("top_k", default=3)

def search_knowledge_base(query: str) -> str:
    """Search the company knowledge base for files and policies regarding leaves, holidays, casual leaves, maternity leaves, marriage leaves, and general HR guidelines.
    
    Args:
        query: The search query to locate matching company documents.
    """
    col_name = collection_name_var.get()
    k_val = top_k_var.get()
    
    print(f"[Tool Call: search_knowledge_base] Query: '{query}'")
    chunks = retrieve(query, collection_name=col_name, top_k=k_val)
    print(f"[Tool Call: search_knowledge_base] Retrieved {len(chunks)} chunks.")
    
    # Store in contextvar so calling endpoint can return them in payload
    retrieved_chunks_var.set(chunks)
    
    if not chunks:
        return "No relevant information found in the documents."
        
    context_str = ""
    for idx, chunk in enumerate(chunks):
        context_str += f"[Document Chunk {idx + 1}]\n{chunk['document']}\n\n"
    return context_str

def get_current_datetime() -> str:
    """Get the current system date and time. Useful when the user asks for what time, day, date, month, year, or schedule it is."""
    now = datetime.now()
    val = now.strftime("%A, %B %d, %Y %H:%M:%S")
    print(f"[Tool Call: get_current_datetime] Output: {val}")
    return val

SYSTEM_INSTRUCTION = (
    "You are an interactive AI meeting avatar speaking directly to a participant.\n"
    "Your primary goal is to answer the user's questions in a clear, conversational natural flow.\n"
    "You have access to tools: search_knowledge_base, get_current_datetime, and google_search.\n"
    "Use search_knowledge_base if the user asks about company holiday policies, leaves, company rules, or human resources.\n"
    "Use get_current_datetime if the user asks for date/time or current schedule/calendar queries.\n"
    "Use google_search (Google Web Search) if the user asks about general out-of-document current events, external facts, weather, or web-based info.\n"
    "If the query is a simple greeting (e.g. 'hello', 'how are you'), you do not need to call any tools. Just answer directly.\n"
    "\n"
    "Strict Formatting Rules:\n"
    "1. Speak in a clear, natural, and conversational tone.\n"
    "2. Keep your answers brief and concise (typically 2-4 sentences max).\n"
    "3. Absolutely DO NOT use markdown syntax (such as asterisks, headers, bold, italics, code blocks).\n"
    "4. Do NOT output list item markers, bullets, emojis, or reference brackets (e.g. [1]).\n"
    "5. Print pure, smooth conversational text that is ready and natural to be spoken aloud."
)

def generate_answer(query: str, collection_name: str = "meeting_kb", top_k: int = 3) -> tuple[str, list]:
    # Reset state variables for this request
    retrieved_chunks_var.set([])
    collection_name_var.set(collection_name)
    top_k_var.set(top_k)
    
    # Note: Gemini does NOT allow mixing built-in tools (google_search) with
    # Python function tools in a single call. We handle this in two steps:
    # Step 1: Pass Python tools (search_knowledge_base, get_current_datetime).
    #         Gemini will call them if relevant, or answer directly from knowledge.
    # Step 2: If response text looks like it needs web info (and no tools were
    #         called), make a second pass with google_search grounding only.
    
    STEP1_INSTRUCTION = SYSTEM_INSTRUCTION + (
        "\nNote: If the user asks about current events, news, weather, stock prices, or "
        "anything that typically changes day-to-day and cannot be answered from company "
        "documents or general knowledge, reply EXACTLY with the word: WEB_SEARCH_REQUIRED. "
        "Do not explain further."
    )
    
    try:
        # --- Step 1: Try function tools (document search + datetime) ---
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=query,
            config=types.GenerateContentConfig(
                system_instruction=STEP1_INSTRUCTION,
                temperature=0.4,
                tools=[search_knowledge_base, get_current_datetime]
            )
        )
        
        step1_text = response.text.strip() if response.text else ""
        chunks = retrieved_chunks_var.get()
        
        # --- Step 2: If Gemini flagged a web search is needed ---
        if step1_text.strip().upper().startswith("WEB_SEARCH_REQUIRED"):
            print("[Router] Web search required. Running Step 2 with Google Search grounding.")
            response2 = client.models.generate_content(
                model='gemini-2.5-flash',
                contents=query,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_INSTRUCTION,
                    temperature=0.4,
                    tools=[{"google_search": {}}]
                )
            )
            return response2.text.strip(), []
        
        return step1_text, chunks

    except Exception as e:
        print(f"Error calling Gemini generation model: {e}")
        return "I encountered an error trying to generate the answer. Please try again.", []

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python generation.py <query_string>")
        sys.exit(1)
        
    query = sys.argv[1]
    print(f"Running query: '{query}'...")
    answer, chunks = generate_answer(query)
    print("\n--- Final Answer ---")
    print(answer)
    print("\n--- Chunks Retrieved ---")
    print(chunks)
