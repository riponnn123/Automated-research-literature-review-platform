"""
CoreService - wrapper around the CORE API for research paper search.

CORE API v3 uses:  limit + offset  (NOT page/pageSize).
Sending page/pageSize is silently ignored and the API falls back to its
default limit of 10, which is why old code returned only 2-3 papers.
"""

from __future__ import annotations

import asyncio
from typing import List, Optional, Dict, Any
import logging

import httpx

from app.core.config import Settings

logger = logging.getLogger("research_rover")


class CoreService:
    """CORE API v3 searcher using correct limit/offset pagination."""

    # CORE API v3 hard limit per request
    MAX_PER_REQUEST: int = 100

    def __init__(self, settings: Settings):
        self.settings = settings
        self.api_key: Optional[str] = getattr(settings, "CORE_API", None)
        self.base_url = "https://api.core.ac.uk/v3/search/works"

    async def search_and_retrieve(
        self,
        query: str,
        max_results: int,
        start_year: Optional[int] = None,
        end_year: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """
        Search CORE for works and return a list of mapped paper dicts.
        Uses correct CORE API v3 `limit`/`offset` parameters.
        """
        if not self.api_key:
            logger.warning("CORE API key not configured; returning empty results")
            return []

        try:
            # Build query with optional year range
            q = query
            if start_year or end_year:
                lo = start_year if start_year else "*"
                hi = end_year if end_year else "*"
                q = f"({query}) AND year:[{lo} TO {hi}]"

            headers = {
                "Authorization": f"Bearer {self.api_key}",
                "Accept": "application/json",
            }

            collected: List[Dict[str, Any]] = []
            offset = 0

            async with httpx.AsyncClient(timeout=30.0) as client:
                while len(collected) < max_results:
                    remaining = max_results - len(collected)
                    limit = min(self.MAX_PER_REQUEST, remaining)

                    params: Dict[str, Any] = {
                        "q": q,
                        "limit": limit,
                        "offset": offset,
                    }

                    page_data = await self._fetch_page(client, params, headers)

                    if page_data is None:
                        logger.warning(
                            f"CORE: page fetch failed at offset={offset}; "
                            f"returning {len(collected)} collected so far"
                        )
                        break

                    # Extract results list from response
                    hits: Optional[List] = None
                    for key in ("results", "data", "hits", "documents", "works"):
                        if isinstance(page_data.get(key), list):
                            hits = page_data[key]
                            break
                    if hits is None and isinstance(page_data, list):
                        hits = page_data

                    if not hits:
                        logger.info(f"CORE: no hits at offset={offset}; stopping")
                        break

                    for item in hits[:remaining]:
                        try:
                            collected.append(self._map_core_item(item))
                        except Exception as e:
                            logger.warning(f"CORE: skipping unmappable item: {e}")

                    logger.info(
                        f"CORE: offset={offset}, hits_in_page={len(hits)}, "
                        f"collected={len(collected)}/{max_results}"
                    )

                    # Early-stop if we know there are no more results
                    total_hits = (
                        page_data.get("totalHits")
                        or page_data.get("total")
                        or 0
                    )
                    if total_hits and len(collected) >= min(max_results, total_hits):
                        logger.info(f"CORE: reached totalHits={total_hits}; stopping")
                        break

                    # Fewer hits than limit → last page
                    if len(hits) < limit:
                        logger.info(
                            f"CORE: hits_in_page ({len(hits)}) < limit ({limit}); last page"
                        )
                        break

                    offset += len(hits)
                    await asyncio.sleep(0.3)   # be polite to the free-tier API

            logger.info(f"CORE: final collected={len(collected)}")
            return collected

        except Exception as e:
            logger.error(f"CORE search error: {e}")
            return []

    async def _fetch_page(
        self,
        client: httpx.AsyncClient,
        params: Dict[str, Any],
        headers: Dict[str, str],
        max_attempts: int = 4,
    ) -> Optional[Dict[str, Any]]:
        """Fetch one page with retry / back-off. Returns parsed JSON or None."""
        current_limit = params.get("limit", self.MAX_PER_REQUEST)

        for attempt in range(1, max_attempts + 1):
            logger.debug(
                f"CORE request attempt {attempt}/{max_attempts} "
                f"offset={params.get('offset')} limit={current_limit}"
            )
            try:
                resp = await client.get(
                    self.base_url,
                    params={**params, "limit": current_limit},
                    headers=headers,
                    follow_redirects=True,
                )
            except (httpx.ConnectError, httpx.TimeoutException) as net_err:
                logger.warning(f"CORE network error attempt {attempt}: {net_err}")
                if attempt < max_attempts:
                    await asyncio.sleep(2 ** (attempt - 1))
                    continue
                return None

            if resp.status_code == 200:
                try:
                    return resp.json()
                except Exception as je:
                    logger.error(f"CORE JSON parse error: {je}")
                    return None

            if resp.status_code >= 500:
                body = resp.text or ""
                logger.warning(
                    f"CORE server error {resp.status_code} attempt {attempt}: "
                    f"{body[:200]}"
                )
                if "es_rejected_execution_exception" in body or "rejected" in body:
                    new_limit = max(10, current_limit // 2)
                    if new_limit < current_limit:
                        logger.warning(f"CORE overloaded; reducing limit to {new_limit}")
                        current_limit = new_limit
                await asyncio.sleep(2 ** (attempt - 1))
                continue

            # 4xx — don't retry
            logger.error(
                f"CORE returned {resp.status_code}: {resp.text[:200]}"
            )
            return None

        return None

    def _map_core_item(self, item: Dict[str, Any]) -> Dict[str, Any]:
        """Map a raw CORE API v3 record into the Research Rover schema."""

        title = (
            item.get("title")
            or item.get("dcTitle")
            or item.get("title_display")
            or ""
        )
        abstract = (
            item.get("abstract")
            or item.get("description")
            or item.get("dcDescription")
            or ""
        )

        # DOI
        doi = ""
        if item.get("doi"):
            doi = item["doi"]
        elif isinstance(item.get("identifiers"), dict):
            doi = item["identifiers"].get("doi", "")
        elif isinstance(item.get("identifiers"), list):
            for ident in item["identifiers"]:
                if isinstance(ident, str) and ident.lower().startswith("doi:"):
                    doi = ident.split(":", 1)[1]
                    break

        # Year
        year = (
            item.get("year")
            or item.get("publishedDate")
            or item.get("published")
            or item.get("date")
            or ""
        )
        if isinstance(year, dict):
            year = year.get("year") or year.get("publicationYear") or ""
        if isinstance(year, list):
            year = year[0] if year else ""

        # Download URL — CORE v3 exposes `downloadUrl` directly
        download_url = (
            item.get("downloadUrl")
            or item.get("fullTextIdentifier")
            or ""
        )
        if not download_url:
            links = item.get("links", [])
            if isinstance(links, list):
                for lnk in links:
                    if isinstance(lnk, dict):
                        if lnk.get("type") in ("download", "fulltext", "pdf"):
                            download_url = lnk.get("url", "")
                            break
                # Fallback: any link
                if not download_url:
                    for lnk in links:
                        if isinstance(lnk, dict) and lnk.get("url"):
                            download_url = lnk["url"]
                            break
            elif isinstance(links, dict):
                download_url = (
                    links.get("fulltext")
                    or links.get("pdf")
                    or links.get("download")
                    or links.get("self")
                    or ""
                )

        # Authors as a proper list
        authors_raw = item.get("authors") or item.get("creator") or []
        if isinstance(authors_raw, list):
            authors = [
                (a["name"] if isinstance(a, dict) else str(a)).strip()
                for a in authors_raw
                if (a.get("name") if isinstance(a, dict) else a)
            ]
        elif isinstance(authors_raw, str) and authors_raw:
            authors = [a.strip() for a in authors_raw.split(",") if a.strip()]
        else:
            authors = []

        # Source/journal name
        source_name = "CORE"
        journals = item.get("journals") or item.get("journal") or []
        if isinstance(journals, list) and journals:
            j = journals[0]
            source_name = (
                (j.get("title") or j.get("name") or "CORE")
                if isinstance(j, dict)
                else str(j)
            )
        elif isinstance(journals, str) and journals:
            source_name = journals

        keywords = (
            item.get("keywords")
            or item.get("subject")
            or item.get("subjects")
            or item.get("topics")
            or []
        )
        if isinstance(keywords, list):
            keywords = [
                (k.get("name") or k.get("value") if isinstance(k, dict) else str(k))
                for k in keywords
                if k
            ]

        author_str = ", ".join(authors[:3]) if authors else "Unknown"
        reference = f"{author_str}. {source_name}. {year}".strip(". ")

        return {
            "Title": title or "Unknown",
            "Doi": doi or "",
            "Abstract": abstract or "",
            "Source": source_name,
            "Download_URL": download_url or "",
            "Year_Published": str(year) if year else "",
            "Reference": reference,
            "Keywords": keywords,
            "Authors": authors,
        }
