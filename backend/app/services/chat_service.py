"""
Chat service for AI-powered paper analysis
"""

import os
import json
import faiss
import asyncio
import sys
from typing import List, Dict, Any, Optional
import logging
import numpy as np

from app.models.schemas import ChatResponse
from app.core.config import Settings
import google.generativeai as genai

# Import original functions
sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'backend'))

try:
    from features.embedding_and_indexing import search_faiss
    from utils.result_processor import get_context_from_result
except ImportError as e:
    logging.warning(f"Could not import original chat functions: {e}")

# Fallback implementations when original utilities are unavailable
if 'search_faiss' not in globals():
    def search_faiss(query: str, sentence_model, faiss_index, all_chunk_metadata, k: int = 5):
        """Simple FAISS search fallback: encode query, search index, map metadata."""
        try:
            q_vec = sentence_model.encode([query], show_progress_bar=False)
            q_vec = np.array(q_vec).astype('float32')
            try:
                faiss.normalize_L2(q_vec)
            except Exception:
                pass
            distances, indices = faiss_index.search(q_vec, k)
            results = []
            for dist, idx in zip(distances[0], indices[0]):
                if idx < 0 or idx >= len(all_chunk_metadata):
                    continue
                meta = all_chunk_metadata[idx]
                res = {
                    'text': meta.get('text', ''),
                    'doi': meta.get('doi', 'Unknown DOI'),
                    'paperTitle': meta.get('paperTitle', ''),
                    'chunk_id': f"{meta.get('doi','unknown')}_{meta.get('chunk_index_in_doc', idx)}",
                    'distance': float(dist),
                    'download_url': meta.get('download_url', '')
                }
                results.append(res)
            return results
        except Exception as e:
            logger.error(f"Fallback search_faiss failed: {e}")
            return []

if 'get_context_from_result' not in globals():
    def get_context_from_result(search_results, filename: str):
        """Simple context builder fallback: concatenate top results into context string and return titles/urls."""
        try:
            # Build context by joining top result texts
            top_results = search_results[:10]
            parts = []
            titles = []
            urls = []
            for r in top_results:
                text = r.get('text') or ''
                title = r.get('paperTitle') or r.get('title') or 'Unknown Title'
                url = r.get('download_url') or ''
                parts.append(f"Title: {title}\n{ text[:1000] }")
                titles.append(title)
                urls.append(url)

            llm_context_string = '\n\n'.join(parts)
            return llm_context_string, titles, urls
        except Exception as e:
            logger.error(f"Fallback get_context_from_result failed: {e}")
            return "", [], []

logger = logging.getLogger("research_rover")

class ChatService:
    """Service for handling AI chat with research papers"""
    
    def __init__(self, settings: Settings, sentence_model, llm):
        self.settings = settings
        self.sentence_model = sentence_model
        self.llm = llm
    
    async def generate_response(self, filename: str, query: str) -> ChatResponse:
        """
        Generate AI response based on paper context or general knowledge if embeddings don't exist
        """
        try:
            # If no LLM is configured at all, we will provide a retrieval-only answer
            llm_available = self.llm is not None

            # Get file paths
            base_filename = filename.replace(".csv", "")
            faiss_index_path = os.path.join(
                self.settings.DATA_FOLDER, 
                f"{base_filename}_paper_chunks_hdbscan.index"
            )
            metadata_path = os.path.join(
                self.settings.DATA_FOLDER, 
                f"{base_filename}_paper_chunk_metadata_hdbscan.json"
            )
            
            # Check if embedding files exist
            if not os.path.exists(faiss_index_path) or not os.path.exists(metadata_path):
                logger.info("Embeddings not found.")
                if llm_available:
                    # Generate response without paper context via LLM
                    response_text = await self._generate_general_response(query)
                else:
                    # Pure fallback: no LLM and no embeddings
                    response_text = (
                        "No embeddings are available for this file and no LLM is configured. "
                        "Please create embeddings first from the Search page, or configure an LLM API key "
                        "if you want natural-language answers. For now, I cannot answer this question."
                    )
                return ChatResponse(
                    response=response_text,
                    sources=[],
                    query=query
                )
            
            # Load FAISS index and metadata
            faiss_index = faiss.read_index(faiss_index_path)
            
            with open(metadata_path, 'r', encoding='utf-8') as f:
                all_chunk_metadata = json.load(f)
            
            # Decompose query into sub-queries
            sub_queries = await self._decompose_query(query)
            
            # Search for each sub_query (matching original backend logic)
            all_results_raw = []
            search_k_per_query = 5  # How many results to fetch per sub-query
            
            for sub_q in sub_queries:
                try:
                    # Call search function (matching original backend)
                    loop = asyncio.get_running_loop()
                    results = await loop.run_in_executor(
                        None,
                        search_faiss,
                        sub_q,
                        self.sentence_model,
                        faiss_index,
                        all_chunk_metadata,
                        search_k_per_query
                    )
                    if results:
                        all_results_raw.extend(results)
                        logger.info(f"Retrieved {len(results)} results for sub-query: '{sub_q}'")
                except Exception as e:
                    logger.error(f"Error searching for sub-query '{sub_q}': {e}")
            
            # Deduplicate results (matching original backend logic)
            unique_results_map = {}
            for result in all_results_raw:
                # Determine a unique key for the chunk
                chunk_key = result.get('chunk_id')
                # Fallback using DOI and text hash (more robust than text alone)
                if chunk_key is None:
                    text_hash = hash(result.get('text', ''))
                    doi = result.get('doi', 'Unknown DOI')
                    chunk_key = (doi, text_hash)  # Tuple as key
                
                if chunk_key not in unique_results_map:
                    unique_results_map[chunk_key] = result
                else:
                    # Keep the result with the smaller distance (higher relevance)
                    if result.get('distance', float('inf')) < unique_results_map[chunk_key].get('distance', float('inf')):
                        unique_results_map[chunk_key] = result
            
            search_results = list(unique_results_map.values())
            # Sort final unique results by distance for consistent context ordering
            search_results.sort(key=lambda x: x.get('distance', float('inf')))
            logger.info(f"Total unique results after deduplication: {len(search_results)}")
            
            if not search_results:
                logger.info("No relevant documents found for the query.")
                return ChatResponse(
                    response="I cannot answer the question based on the provided context, as no relevant documents were found.",
                    sources=[],
                    query=query
                )
            
            logger.info(f"Search results found: {len(search_results)}")
            # Process Search Results and Prepare Context
            llm_context_string, final_paper_titles, final_download_urls = get_context_from_result(search_results, filename)

            # Collect chunk text snippets aligned with each source
            chunk_previews = [
                r.get("text", "")[:300] for r in search_results[:len(final_paper_titles)]
            ]

            if llm_available:
                # Generate AI response using original backend prompt
                response_text = await self._generate_ai_response_original(query, llm_context_string)
            else:
                # Retrieval-only fallback: return concatenated context excerpts
                logger.info("LLM is not configured; returning retrieval-only answer based on top matching chunks.")
                preview_parts = []
                for i, (title, url) in enumerate(zip(final_paper_titles, final_download_urls)):
                    if not title and not url:
                        continue
                    snippet = chunk_previews[i] if i < len(chunk_previews) else ""
                    if len(snippet) == 300:
                        snippet += "..."
                    preview_parts.append(
                        f"[{i+1}] {title or 'Unknown title'}\nURL: {url or 'N/A'}\nSnippet: {snippet}"
                    )
                if preview_parts:
                    response_text = (
                        "No LLM is configured, so I cannot generate a full natural-language summary.\n\n"
                        "Here are the most relevant passages from your papers:\n\n" +
                        "\n\n".join(preview_parts)
                    )
                else:
                    response_text = (
                        "No LLM is configured. I found relevant chunks in your papers but could not format them."
                    )

            # Return response in original format
            return ChatResponse(
                response=response_text,
                sources=self._create_sources_from_papers(
                    final_paper_titles, final_download_urls, chunk_previews
                ),
                query=query
            )
            
        except Exception as e:
            logger.error(f"Error generating chat response: {e}")
            raise
    
    async def _decompose_query(self, query: str) -> List[str]:
        """
        Decompose complex queries into simpler sub-queries (matching original backend logic)
        """
        try:
            decomposition_prompt = f"""
Given the user query: '{query}', break it down into distinct, self-contained questions or search terms that cover all aspects of the original query.
List each distinct question/term on a new line.
If the query is already simple and focused, just return the original query on a single line.
Example:
User query: What is machine learning, why is it important in healthcare and what are its setbacks/limitations?
Output:
What is machine learning?
Why is machine learning important in healthcare?
What are the setbacks/limitations of machine learning in healthcare?

User query: Tell me about FAISS.
Output:
Tell me about FAISS.

User query: {query}
Output:"""
            
            logger.info(f"Decomposing query: {query}")

            if not self.llm:
                logger.warning("LLM not configured; skipping decomposition.")
                return [query]

            # Skip the LLM call for short, single-topic queries to preserve
            # free-tier quota (every decomposition costs 1 request/minute).
            if len(query.strip().split()) <= 8:
                logger.info("Short query — skipping decomposition to save API quota.")
                return [query]

            try:
                loop = asyncio.get_running_loop()
                try:
                    genai_resp = await loop.run_in_executor(
                        None,
                        lambda: self.llm.generate_content(decomposition_prompt)
                    )
                except Exception as ex:
                    err = str(ex)
                    if '429' in err or 'quota' in err.lower() or 'rate' in err.lower():
                        logger.warning(f"Decomposition rate-limited; using original query: {ex}")
                    else:
                        logger.error(f"Decomposition failed: {ex}")
                    return [query]

                # Parse response consistent with GenerativeModel.generate_content
                response_text = ""
                try:
                    if hasattr(genai_resp, 'text') and genai_resp.text:
                        response_text = genai_resp.text
                    elif hasattr(genai_resp, 'parts') and genai_resp.parts:
                        response_text = genai_resp.parts[0].text
                    else:
                        # fallback to string representation
                        response_text = str(genai_resp)
                except Exception as e:
                    logger.warning(f"Error parsing decomposition response: {e}")
                    response_text = ""
                
                sub_queries = []
                if response_text:
                    sub_queries = [q.strip() for q in response_text.split('\n') if q.strip()]

                if not sub_queries:  # Fallback if decomposition fails or returns empty
                    logger.warning("Query decomposition returned empty, using original query.")
                    sub_queries = [query]
                else:
                    # Limit the number of sub-queries to avoid excessive searching
                    max_sub_queries = 5
                    if len(sub_queries) > max_sub_queries:
                        logger.warning(f"Too many sub-queries ({len(sub_queries)}), limiting to {max_sub_queries}.")
                        sub_queries = sub_queries[:max_sub_queries]
                    logger.info(f"Decomposed into sub-queries: {sub_queries}")
                
                return sub_queries
                
            except Exception as e:
                logger.error(f"Error during query decomposition: {e}. Falling back to original query.")
                return [query]  # Fallback
            
        except Exception as e:
            logger.warning(f"Query decomposition failed: {e}")
            return [query]
    
    async def _generate_ai_response_original(self, query: str, llm_context_string: str) -> str:
        """
        Generate AI response using the original backend's prompt and logic
        """
        try:
            llm_prompt = f"""
Your task is to answer the following question based ONLY on the context documents provided below.

Instructions:
- Answer the question solely using the information present in the 'Context Documents' section.
- Do not use any external knowledge or prior assumptions.

- **Identify Intent for Paper Lists**:
    - If the user's query explicitly asks for a list of papers that discuss a specific topic, methodology, or concept (e.g., "Which papers discuss agile methodology?", "List papers on software testing frameworks", "What are the papers related to blockchain in IoT?"), your primary goal is to identify and list the **titles** of those relevant papers found within the 'Context Documents'.
    - In such cases, provide a concise list of paper titles. If no relevant papers are found in the context, clearly state that.

- **Paraphrase and Synthesize:**
    - **Do NOT copy sentences directly** from the context documents.
    - Rephrase the information accurately in your own words, preserving the original meaning.
    - Synthesize information from multiple sources where appropriate to provide a cohesive answer.

- **Citation Requirements:**
    - You MUST cite the source(s) for every piece of information presented in your answer.
    - Use the index number provided in brackets (e.g., [1], [2]) corresponding to the source document listed in the 'Context Documents' (e.g., `[1] [Source Title: ...]`).
    - **Place the citation(s) ONLY at the end of the sentence, or at the end of a sequence of sentences, that are directly supported by that source(s).**
    - **Citation Placement Example:** If sentence A and sentence B are both based *only* on source [1], and sentence C is based *only* on source [4], the correct format is: "Sentence A. Sentence B.[1] Sentence C.[4]".
    - **Multiple Sources Example:** If a statement synthesizes information from sources [1] and [3], cite it as: "Synthesized statement.[1][3]".

- **Clarity:** Define pronouns clearly (e.g., avoid ambiguous "it" or "they"). Refer back to specific entities mentioned in the context.

- **Structure for Multi-Part Questions:**
    - **Identify Sub-Questions:** Analyze the main question to see if it contains multiple distinct parts or sub-questions (e.g., asking "what" and "how", or asking about multiple different items).
    - **Address Sequentially:** If sub-questions are identified, structure your answer to address each one separately and in the order they appear in the question.
    - **Use Paragraphs:** **Use distinct paragraphs for the answer to each sub-question.** This separation is crucial for clarity.
    - **Example:** For a query like "What is machine learning and how does it affect the healthcare industry?", first provide a paragraph explaining machine learning (citing relevant sources), and then provide a *separate, second* paragraph explaining its effects on healthcare (citing relevant sources).

- **Completeness:** Ensure all identified parts (sub-questions) of the question are addressed if possible within the context. If a part cannot be answered from the context, state so clearly for that specific part before moving to the next, or at the end if it's the last part.

- **Unknown Answer:** If the *entire* answer (or a specific sub-part) cannot be found within the provided context documents, explicitly state: "I cannot answer [the question / this part of the question] based on the provided context."

- **Conciseness:** Be direct and avoid unnecessary waffle within each section.


Context Documents:
{llm_context_string}

Question:
{query}

Answer (Paraphrased text based *only* on the context above. **Address sub-questions in separate paragraphs.** Citations MUST be placed at the end of the sentence or group of sentences they support, like sentence1. sentence2.[1] sentence3.[4]):
"""
            
            logger.info("Sending prompt to LLM.")

            if not self.llm:
                logger.error("LLM model is not configured; cannot generate AI response.")
                return "LLM is not configured. Please set up Google GenAI API key and model."
            loop = asyncio.get_running_loop()
            genai_resp = None
            # Retry up to 3 times with increasing delays when rate-limited
            for attempt in range(3):
                try:
                    genai_resp = await loop.run_in_executor(
                        None,
                        lambda: self.llm.generate_content(llm_prompt)
                    )
                    break  # success
                except Exception as ex:
                    err = str(ex)
                    if '429' in err or 'quota' in err.lower() or 'rate' in err.lower():
                        if attempt < 2:
                            wait = 15 * (attempt + 1)   # 15 s, then 30 s
                            logger.warning(
                                f"Rate-limited (attempt {attempt+1}/3). "
                                f"Retrying in {wait}s…"
                            )
                            await asyncio.sleep(wait)
                        else:
                            logger.warning(f"Rate-limited after 3 attempts: {ex}")
                            return (
                                "The AI service is currently rate-limited on the free tier. "
                                "Please wait a minute and try again, or upgrade your Google AI API plan."
                            )
                    else:
                        logger.error(f"LLM generation failed: {ex}")
                        return "I encountered an error while generating a response. Please try again."
            if genai_resp is None:
                return (
                    "The AI service is currently rate-limited on the free tier. "
                    "Please wait a minute and try again."
                )

            # Parse response from GenerativeModel.generate_content
            response_text = ""
            try:
                if hasattr(genai_resp, 'text') and genai_resp.text:
                    response_text = genai_resp.text
                elif hasattr(genai_resp, 'parts') and genai_resp.parts:
                    response_text = genai_resp.parts[0].text
                else:
                    response_text = str(genai_resp)
            except Exception as e:
                logger.error(f"Error parsing LLM response: {e}")
                response_text = f"Error parsing LLM response: {e}"
            
            logger.info("LLM response received.")
            return response_text.strip()
            
        except Exception as e:
            logger.error(f"Error calling LLM: {e}")
            return f"LLM generation failed: {e}"
    
    async def _generate_general_response(self, query: str) -> str:
        """
        Generate general AI response when no paper context is available
        """
        try:
            prompt = f"""
The user is asking a question but no research paper embeddings are available yet. Please provide a helpful, informative response based on your general knowledge.

User Question: {query}

Please provide a comprehensive and accurate answer. If this is a research-specific question, you can mention that more detailed information could be available once research papers are indexed and embeddings are created.
"""
            
            if not self.llm:
                logger.error("LLM model is not configured; cannot generate general response.")
                return "LLM is not configured. Please set up Google GenAI API key and model."

            loop = asyncio.get_running_loop()
            genai_resp = None
            for attempt in range(3):
                try:
                    genai_resp = await loop.run_in_executor(
                        None,
                        lambda: self.llm.generate_content(prompt)
                    )
                    break
                except Exception as ex:
                    err = str(ex)
                    if '429' in err or 'quota' in err.lower() or 'rate' in err.lower():
                        if attempt < 2:
                            wait = 15 * (attempt + 1)
                            logger.warning(
                                f"Rate-limited (attempt {attempt+1}/3). "
                                f"Retrying in {wait}s…"
                            )
                            await asyncio.sleep(wait)
                        else:
                            logger.warning(f"Rate-limited after 3 attempts: {ex}")
                            return (
                                "The AI service is currently rate-limited on the free tier. "
                                "Please wait a minute and try again, or upgrade your Google AI API plan."
                            )
                    else:
                        logger.error(f"General generation failed: {ex}")
                        return "I apologize, but I couldn't generate a response at this time. Please try again."
            if genai_resp is None:
                return (
                    "The AI service is currently rate-limited on the free tier. "
                    "Please wait a minute and try again."
                )

            # Parse response from GenerativeModel.generate_content
            try:
                if hasattr(genai_resp, 'text') and genai_resp.text:
                    return genai_resp.text.strip()
                elif hasattr(genai_resp, 'parts') and genai_resp.parts:
                    return genai_resp.parts[0].text.strip()
                else:
                    return str(genai_resp).strip()
            except Exception as e:
                logger.error(f"Error parsing general generation response: {e}")
                return "I encountered an error while processing your question. Please try again later."
                
        except Exception as e:
            logger.error(f"Error generating general response: {e}")
            return "I encountered an error while processing your question. Please try again later."
    
    def _create_sources_from_papers(
        self,
        paper_titles: List[str],
        download_urls: List[str],
        chunk_previews: Optional[List[str]] = None,
    ) -> List[Dict[str, Any]]:
        """Create sources from paper titles, URLs, and retrieved chunk text."""
        sources = []
        try:
            for i, (title, url) in enumerate(zip(paper_titles, download_urls)):
                preview = ""
                if chunk_previews and i < len(chunk_previews):
                    preview = chunk_previews[i]
                # Fall back to title excerpt only if no chunk text available
                if not preview:
                    preview = (title[:200] + "…") if len(title) > 200 else title
                sources.append({
                    "id": i + 1,
                    "type": "research_paper",
                    "title": title,
                    "url": url,
                    "content_preview": preview,
                })
        except Exception as e:
            logger.warning(f"Error creating sources: {e}")
        return sources
    
    def _extract_sources(self, contexts: List[str]) -> List[Dict[str, Any]]:
        """
        Extract source information from contexts (legacy method)
        """
        sources = []
        
        try:
            for i, context in enumerate(contexts):
                # Simple source extraction - enhance as needed
                source = {
                    "id": i + 1,
                    "type": "research_paper",
                    "content_preview": context[:200] + "..." if len(context) > 200 else context
                }
                sources.append(source)
                
        except Exception as e:
            logger.warning(f"Error extracting sources: {e}")
        
        return sources