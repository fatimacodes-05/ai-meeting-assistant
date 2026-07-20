import os
import sys
from google import genai
from dotenv import load_dotenv
import chromadb

load_dotenv()

client = genai.Client()

chroma_client = None

def get_chroma_client():
    global chroma_client
    if chroma_client is None:
        chroma_client = chromadb.PersistentClient(path="./chroma_db")
    return chroma_client

def retrieve(query: str, collection_name: str = "meeting_kb", top_k: int = 3):
    chroma_client = get_chroma_client()
    try:
        collection = chroma_client.get_collection(name=collection_name)
    except Exception as e:
        print(f"Error getting collection {collection_name}. Does it exist? {e}")
        return []
        
    # Embed query
    try:
        response = client.models.embed_content(
            model="gemini-embedding-001",
            contents=query
        )
        query_embedding = response.embeddings[0].values
    except Exception as e:
        print(f"Error generating embedding for query: {e}")
        return []
        
    # Query Chroma
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=top_k
    )
    
    # Structure return value
    retrieved_chunks = []
    if results and 'documents' in results and results['documents']:
        documents = results['documents'][0]
        metadatas = results['metadatas'][0] if 'metadatas' in results and results['metadatas'] else []
        distances = results['distances'][0] if 'distances' in results and results['distances'] else []
        ids = results['ids'][0] if 'ids' in results and results['ids'] else []
        
        for idx in range(len(documents)):
            retrieved_chunks.append({
                "id": ids[idx] if idx < len(ids) else "",
                "document": documents[idx],
                "metadata": metadatas[idx] if idx < len(metadatas) else {},
                "distance": distances[idx] if idx < len(distances) else 0.0
            })
            
    return retrieved_chunks

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python retrieval.py <query_string>")
        sys.exit(1)
        
    query = sys.argv[1]
    print(f"Retrieving for: '{query}'")
    results = retrieve(query)
    for idx, res in enumerate(results):
        print(f"\n--- Result {idx + 1} (Distance: {res['distance']}) ---")
        print(f"Source: {res['metadata'].get('source', 'Unknown')}")
        print(f"Content: {res['document']}")
