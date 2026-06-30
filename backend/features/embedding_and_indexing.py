import json
import faiss
import numpy as np
import pandas as pd


# ---------------------------------------------------------------------
# Load dataset (CSV)
# ---------------------------------------------------------------------
def load_data(csv_path: str) -> pd.DataFrame:
    """Load CSV dataset and return pandas DataFrame."""
    try:
        df = pd.read_csv(csv_path)
        return df
    except Exception as e:
        raise ValueError(f"Error loading CSV file: {e}")


# ---------------------------------------------------------------------
# Build FAISS vector index
# ---------------------------------------------------------------------
def build_faiss_index(vectors: np.ndarray):
    """
    Build a FAISS IndexFlatIP index with L2-normalised vectors.
    After normalisation, inner-product search equals cosine similarity,
    so higher scores mean more similar — consistent with the search path.
    """
    if not isinstance(vectors, np.ndarray) or len(vectors) == 0:
        raise ValueError("Vectors must be a non-empty NumPy array.")

    vecs = vectors.astype('float32')
    faiss.normalize_L2(vecs)          # normalise in-place for cosine similarity
    dimension = vecs.shape[1]
    index = faiss.IndexFlatIP(dimension)   # inner product on normalised = cosine
    index.add(vecs)
    return index


# ---------------------------------------------------------------------
# Save metadata list as JSON
# ---------------------------------------------------------------------
def save_metadata_list(metadata_list, output_path: str):
    """
    Save metadata list to a JSON file.
    """
    try:
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(metadata_list, f, indent=2, ensure_ascii=False)
    except Exception as e:
        raise ValueError(f"Error saving metadata JSON: {e}")


# ---------------------------------------------------------------------
# Save DOI → metadata mapping
# ---------------------------------------------------------------------
def save_doi_mapped_json(metadata_list, output_path: str):
    """
    Group metadata entries by DOI and save as JSON.
    """
    doi_map = {}

    for entry in metadata_list:
        doi = entry.get("doi", "Unknown DOI")

        if doi not in doi_map:
            doi_map[doi] = []

        doi_map[doi].append(entry)

    try:
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(doi_map, f, indent=2, ensure_ascii=False)
    except Exception as e:
        raise ValueError(f"Error saving DOI-mapped JSON: {e}")


# ---------------------------------------------------------------------
# Process data and generate embeddings + metadata
# (Your backend will call this)
# ---------------------------------------------------------------------
def process_data_generate_vectors_and_metadata(df, embed_fn):
    """
    Convert DataFrame rows into:
      • vectors       (float32 numpy array, L2-normalised)
      • metadata_list (list of dicts)

    Column name mapping handles the real CSV produced by PubMedService /
    CoreService (Title, Abstract, Doi, Download_URL) as well as any legacy
    lowercase variants (title, text, doi, url).

    embed_fn: callable that takes a single text string and returns a 1-D
              float32 numpy array.
    """
    vectors = []
    metadata_list = []

    for _, row in df.iterrows():
        # Accept both the real CSV column names and lowercase legacy names
        title    = str(row.get("Title",        row.get("title",    "")) or "")
        abstract = str(row.get("Abstract",     row.get("text",     "")) or "")
        doi      = str(row.get("Doi",          row.get("doi",      "")) or "")
        url      = str(row.get("Download_URL", row.get("url",      "")) or "")

        # Embed title + abstract together for richer semantic coverage
        embed_text = " ".join(filter(None, [title, abstract])).strip()
        if not embed_text:
            continue

        vector = embed_fn(embed_text)
        vectors.append(vector)

        # Use the key names that chat_service.py expects
        metadata_list.append({
            "text":         abstract,   # passage returned in chat context
            "paperTitle":   title,      # chat_service reads "paperTitle"
            "download_url": url,        # chat_service reads "download_url"
            "doi":          doi,
        })

    if not vectors:
        return np.array([], dtype="float32"), []

    return np.array(vectors, dtype="float32"), metadata_list