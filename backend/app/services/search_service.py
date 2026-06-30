"""
Search service for handling paper searches
"""

import asyncio
import csv
import json
import os
import re
import sys
from typing import List, Optional, Dict, Any
import logging
import pandas as pd
import httpx

from app.models.schemas import Paper, SearchSource
from app.core.config import Settings

from app.services.pubmed_service import PubMedService
from app.services.core_service import CoreService
from app.services.query_corrections import TYPOS, ABBREVIATIONS

logger = logging.getLogger("research_rover")

# Stop words excluded from relevance scoring
_STOP_WORDS = {
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
    'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
    'could', 'should', 'may', 'might', 'shall', 'can', 'about', 'what',
    'how', 'which', 'that', 'this', 'these', 'those', 'use', 'using',
    'used', 'new', 'novel', 'study', 'studies', 'paper', 'papers',
    'review', 'analysis', 'method', 'methods', 'approach', 'based',
    'system', 'systems', 'between', 'among', 'across', 'during',
}


class SearchService:
    """Service for handling research paper searches"""

    def __init__(self, settings: Settings):
        self.settings = settings

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def search_papers(
        self,
        query: str,
        max_results: int = 10,
        start_year: Optional[int] = None,
        end_year: Optional[int] = None,
        search_source: SearchSource = SearchSource.CORE,
    ) -> List[Dict[str, Any]]:
        """Search for papers using the specified source."""
        try:
            if search_source == SearchSource.PUBMED:
                return await self._search_pubmed(query, max_results, start_year, end_year)
            return await self._search_core(query, max_results, start_year, end_year)
        except Exception as e:
            logger.error(f"Error in search_papers: {e}")
            raise

    # ------------------------------------------------------------------
    # Relevance filtering
    # ------------------------------------------------------------------

    def _extract_query_terms(self, query: str) -> List[str]:
        """
        Extract meaningful key terms from the query.
        Expands common abbreviations, removes stop words, min 3 chars.
        """
        expanded = query.lower()
        for abbrev, full in ABBREVIATIONS.items():
            expanded = re.sub(r'\b' + re.escape(abbrev) + r'\b', full, expanded)

        words = re.findall(r'\b[a-zA-Z]{3,}\b', expanded)
        terms = [w for w in words if w not in _STOP_WORDS]
        return terms if terms else re.findall(r'\b\w{3,}\b', query.lower())

    def _filter_by_relevance(
        self,
        results: List[Dict[str, Any]],
        query: str,
    ) -> List[Dict[str, Any]]:
        """
        Keep only papers whose title/abstract/keywords contain at least one
        key term from the query.  Sorts survivors by relevance score desc.
        """
        terms = self._extract_query_terms(query)
        if not terms:
            return results

        # require at least 1 of the key terms regardless of query length
        min_matches = max(1, int(len(terms) * 0.4))

        scored: List[tuple] = []
        for result in results:
            title    = str(result.get('Title',    '') or '').lower()
            abstract = str(result.get('Abstract', '') or '').lower()
            kw_raw   = result.get('Keywords', '')
            if isinstance(kw_raw, list):
                kw_text = ' '.join(str(k) for k in kw_raw).lower()
            else:
                kw_text = str(kw_raw or '').lower()

            combined = f"{title} {abstract} {kw_text}"
            matches  = sum(1 for t in terms if t in combined)

            if matches >= min_matches:
                score = matches / len(terms)
                scored.append((score, result))

        scored.sort(key=lambda x: x[0], reverse=True)
        filtered = [r for _, r in scored]
        logger.info(
            f"Relevance filter: {len(results)} → {len(filtered)} papers "
            f"(query terms: {terms}, min_matches={min_matches})"
        )
        return filtered

    # ------------------------------------------------------------------
    # PubMed search
    # ------------------------------------------------------------------

    def _improve_pubmed_query(self, query: str) -> str:
        """Expand abbreviations and fix typos before sending query to PubMed."""
        improved = query.lower()
        # Fix typos first so abbreviation expansion works on clean tokens
        for wrong, correct in TYPOS.items():
            improved = re.sub(r'\b' + re.escape(wrong) + r'\b', correct, improved, flags=re.IGNORECASE)
        for abbrev, full_term in ABBREVIATIONS.items():
            improved = re.sub(r'\b' + re.escape(abbrev) + r'\b', full_term, improved, flags=re.IGNORECASE)

        stop_words = ['in', 'on', 'at', 'the', 'a', 'an', 'and', 'or', 'but', 'for', 'with']
        words = improved.split()
        filtered_words = [w for w in words if w.lower() not in stop_words or len(w) > 3]
        result = ' '.join(filtered_words)
        return result.strip() if len(result.strip()) >= 3 else query

    async def _search_pubmed(
        self,
        query: str,
        max_results: int,
        start_year: Optional[int],
        end_year: Optional[int],
    ) -> List[Dict[str, Any]]:
        """Search PubMed, then apply relevance filter."""
        try:
            email   = self.settings.EMAIL or 'user@example.com'
            api_key = self.settings.PUBMED_API_KEY

            improved_query = self._improve_pubmed_query(query)
            logger.info(f"PubMed search — original: '{query}' | improved: '{improved_query}'")
            logger.info(f"PubMed search — max_results={max_results}, year={start_year}-{end_year}")

            if not api_key:
                logger.error("PubMed API key not found in settings")
                return []

            loop = asyncio.get_running_loop()

            def run_pubmed_search():
                searcher = PubMedService(email=email, api_key=api_key)
                df = searcher.search_and_retrieve_optimized(
                    query=improved_query,
                    start_year=start_year,
                    end_year=end_year,
                    max_results=max_results,
                )
                return df.to_dict('records')

            results = await loop.run_in_executor(None, run_pubmed_search)
            if not results:
                return []

            filtered = self._filter_by_relevance(results, query)
            return filtered

        except Exception as e:
            logger.error(f"PubMed search error: {e}")
            return []

    # ------------------------------------------------------------------
    # CORE search
    # ------------------------------------------------------------------

    async def _search_core(
        self,
        query: str,
        max_results: int,
        start_year: Optional[int],
        end_year: Optional[int],
    ) -> List[Dict[str, Any]]:
        """
        Search CORE API v3 (using correct limit/offset params),
        then apply relevance filter.

        We send the original query unmodified — CORE uses Elasticsearch
        which handles its own analysis and stopword removal.
        """
        try:
            logger.info(f"CORE search — query: '{query}', max_results={max_results}")
            logger.info(f"CORE search — year={start_year}-{end_year}")

            core_service = CoreService(self.settings)
            results = await core_service.search_and_retrieve(
                query=query,           # original query, not PubMed-modified
                max_results=max_results,
                start_year=start_year,
                end_year=end_year,
            )

            if not results:
                return []

            filtered = self._filter_by_relevance(results, query)
            return filtered

        except Exception as e:
            logger.error(f"CORE search error: {e}")
            return []

    # ------------------------------------------------------------------
    # CSV / Paper processing
    # ------------------------------------------------------------------

    async def save_results_to_csv(
        self,
        results: List[Dict[str, Any]],
        csv_path: str,
    ) -> List[Paper]:
        """Save search results to CSV and return processed Paper objects."""
        try:
            if not results:
                return []

            logger.info(f"Converting {len(results)} results to DataFrame")
            df = pd.DataFrame(results)

            # Ensure required columns exist
            required_columns = [
                'Title', 'Doi', 'Abstract', 'Source',
                'Download_URL', 'Year_Published', 'Reference',
            ]
            for col in required_columns:
                if col not in df.columns:
                    if col == 'Doi':
                        df[col] = ''
                    elif col == 'Title':
                        df[col] = 'Unknown Title'
                    elif col == 'Reference':
                        df[col] = df.apply(
                            lambda row: (
                                f"{row.get('Title', 'Unknown')}. "
                                f"{row.get('Source', 'Unknown Journal')}. "
                                f"{row.get('Year_Published', 'Unknown Year')}."
                            ),
                            axis=1,
                        )
                    else:
                        df[col] = ''

            logger.info(f"DataFrame shape: {df.shape}, columns: {list(df.columns)}")
            df.to_csv(csv_path, index=False, encoding='utf-8-sig')
            logger.info(f"CSV saved to {csv_path}")

            papers: List[Paper] = []
            for result in results:
                try:
                    keywords = self._process_keywords(result.get('Keywords', ''))

                    # Authors — prefer the explicit 'Authors' list (set by both
                    # PubMed and the updated CoreService); fall back to Reference.
                    authors = result.get('Authors', [])
                    if not isinstance(authors, list):
                        authors = []
                    if not authors:
                        authors = self._extract_authors_from_reference(
                            result.get('Reference', '')
                        )

                    source = str(result.get('Source', 'Unknown')).strip() or 'Unknown'
                    title  = str(result.get('Title',  'Unknown')).strip() or 'Unknown'

                    papers.append(Paper(
                        source=source,
                        title=title,
                        download_url=result.get('Download_URL', ''),
                        year=str(result.get('Year_Published', 'Unknown')),
                        keywords=keywords,
                        doi=result.get('Doi', ''),
                        authors=authors,
                        abstract=result.get('Abstract', ''),
                    ))
                except Exception as e:
                    logger.warning(f"Error processing paper result (fallback): {e}")
                    try:
                        papers.append(Paper(
                            source=str(result.get('Source', 'Unknown')).strip() or 'Unknown',
                            title=str(result.get('Title',  'Unknown')).strip() or 'Unknown',
                            download_url=str(result.get('Download_URL', '')).strip(),
                            year=str(result.get('Year_Published', 'Unknown')).strip() or 'Unknown',
                            keywords=[],
                            doi=str(result.get('Doi', '')).strip(),
                            authors=[],
                            abstract=str(result.get('Abstract', '')).strip(),
                        ))
                    except Exception as fallback_err:
                        logger.error(f"Failed fallback paper creation: {fallback_err}")

            logger.info(f"Paper processing complete: {len(results)} → {len(papers)} papers")
            return papers

        except Exception as e:
            logger.error(f"Error in save_results_to_csv: {e}")
            raise

    async def load_papers_from_csv(self, csv_path: str) -> List[Paper]:
        """Load papers from CSV file."""
        papers: List[Paper] = []
        try:
            with open(csv_path, 'r', encoding='utf-8-sig') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    try:
                        papers.append(Paper(
                            source=str(row.get('Source', '')).strip() or 'Unknown',
                            title=str(row.get('Title', '')).strip() or 'Unknown',
                            download_url=str(row.get('Download_URL', '')).strip() or '',
                            year=str(row.get('Year_Published', '')).strip() or 'Unknown',
                            keywords=self._process_keywords(row.get('Keywords', '')),
                            doi=str(row.get('Doi', '')).strip() or '',
                            authors=self._process_authors(row.get('Authors', '')),
                            abstract=str(row.get('Abstract', '')).strip() or '',
                        ))
                    except Exception as e:
                        logger.warning(f"Error processing CSV row: {e}")
        except Exception as e:
            logger.error(f"Error reading CSV {csv_path}: {e}")
            raise
        return papers

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _process_keywords(self, keyword_value: Any) -> List[str]:
        if isinstance(keyword_value, list):
            return [str(k).strip() for k in keyword_value if str(k).strip()]
        if isinstance(keyword_value, str):
            s = keyword_value.strip()
            if not s:
                return []
            if s.startswith('[') and s.endswith(']'):
                try:
                    return json.loads(s.replace("'", '"'))
                except Exception:
                    return [k.strip() for k in s.strip('[]').split(',') if k.strip()]
            for sep in [';', ',']:
                if sep in s:
                    return [k.strip() for k in s.split(sep) if k.strip()]
            return [s]
        return []

    def _process_authors(self, authors_value: Any) -> List[str]:
        if isinstance(authors_value, list):
            return [str(a).strip() for a in authors_value if str(a).strip()]
        if isinstance(authors_value, str):
            s = authors_value.strip()
            if not s:
                return []
            # Check for Python-list format
            if s.startswith('[') and s.endswith(']'):
                try:
                    import ast
                    parsed = ast.literal_eval(s)
                    if isinstance(parsed, list):
                        return [str(a).strip() for a in parsed if str(a).strip()]
                except Exception:
                    pass
            for sep in [';', ',', '|']:
                if sep in s:
                    return [a.strip() for a in s.split(sep) if a.strip()]
            return [s]
        return []

    def _extract_authors_from_reference(self, reference: str) -> List[str]:
        """
        Last-resort: try to pull author tokens from a 'Author1, Author2. Journal. Year'
        reference string.  Very heuristic — only used when Authors list is absent.
        """
        authors: List[str] = []
        if not reference or ',' not in reference:
            return authors
        try:
            parts = reference.split(',')
            for part in parts[:4]:
                clean = part.strip().strip('"')
                if (
                    len(clean) > 2
                    and len(clean) < 60
                    and not any(
                        kw in clean.lower()
                        for kw in ('and', 'et al', '(', 'journal', 'http')
                    )
                ):
                    authors.append(clean)
        except Exception:
            pass
        return authors
