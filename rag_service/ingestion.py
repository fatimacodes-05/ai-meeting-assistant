import os
import sys
from pypdf import PdfReader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from google import genai
from dotenv import load_dotenv
import chromadb

load_dotenv()

# Initialize Gemini Client
api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    print("WARNING: GEMINI_API_KEY is not set in environment.")

client = genai.Client()

def get_chroma_client():
    # Use persistent storage
    return chromadb.PersistentClient(path="./chroma_db")

def ingest_pdf(pdf_path: str, collection_name: str = "meeting_kb"):
    if not os.path.exists(pdf_path):
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")
        
    print(f"Reading PDF: {pdf_path}")
    reader = PdfReader(pdf_path)
    text = ""
    for i, page in enumerate(reader.pages):
        page_text = page.extract_text()
        if page_text:
            text += page_text + "\n"
            
    if not text.strip():
        raise ValueError("No text extracted from PDF.")
        
    print(f"Extracted {len(text)} characters. Chunking...")
    
    # Chunking
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=1000,
        chunk_overlap=200
    )
    chunks = splitter.split_text(text)
    print(f"Generated {len(chunks)} chunks.")
    
    # Initialize Chroma
    chroma_client = get_chroma_client()
    collection = chroma_client.get_or_create_collection(name=collection_name)
    
    # Generate embeddings and add to collection in batches
    batch_size = 20
    for i in range(0, len(chunks), batch_size):
        batch_chunks = chunks[i : i + batch_size]
        batch_ids = [f"{os.path.basename(pdf_path)}_chunk_{idx}" for idx in range(i, i + len(batch_chunks))]
        batch_metadatas = [{"source": pdf_path, "chunk_index": idx} for idx in range(i, i + len(batch_chunks))]
        
        print(f"Embedding batch {i // batch_size + 1}/{(len(chunks) - 1) // batch_size + 1}...")
        
        try:
            response = client.models.embed_content(
                model="gemini-embedding-001",
                contents=batch_chunks
            )
            embeddings = [emb.values for emb in response.embeddings]
            
            collection.add(
                ids=batch_ids,
                embeddings=embeddings,
                documents=batch_chunks,
                metadatas=batch_metadatas
            )
        except Exception as e:
            print(f"Error embedding batch starting at chunk {i}: {e}")
            raise e
            
    print("Ingestion complete. Chroma database updated.")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python ingestion.py <path_to_pdf>")
        sys.exit(1)
    ingest_pdf(sys.argv[1])
