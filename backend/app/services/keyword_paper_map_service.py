"""
Keyword-paper cross-reference service.

Reads the keyword frequency report produced by KeywordService and the original
search CSV, then builds a map showing — for every keyword — exactly which papers
contain it and how many.

Output files (written to DATA_FOLDER):
  <base>_keyword_paper_map.json   — nested, one entry per keyword
  <base>_keyword_paper_map.csv    — flat/long format, one row per keyword-paper pair
"""

import ast
import json
import logging
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Set

import pandas as pd

from app.core.config import Settings

logger = logging.getLogger("research_rover")

_SKIP_VALUES: Set[str] = {'', '[]', '[ ]', 'nan', 'none', 'n/a', 'na'}


class KeywordPaperMapService:
    """Cross-reference keywords with the papers they appear in."""

    def __init__(self, settings: Settings):
        self.settings = settings

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def build_map(self, csv_path: str) -> Dict[str, Any]:
        """
        Build a keyword → papers mapping for the given search CSV.

        Automatically locates the matching keyword report JSON produced by
        KeywordService (must exist at <base>_keyword_report.json in DATA_FOLDER).

        Output files written to DATA_FOLDER:
          <base>_keyword_paper_map.json
          <base>_keyword_paper_map.csv

        Returns a summary dict, or empty dict on failure.
        """
        try:
            base = Path(csv_path).stem
            report_path = os.path.join(
                self.settings.DATA_FOLDER, f"{base}_keyword_report.json"
            )

            if not os.path.exists(report_path):
                logger.warning(
                    f"Keyword report not found at {report_path} — "
                    "run KeywordService.analyze_csv first."
                )
                return {}

            # Load keyword list from the frequency report
            with open(report_path, encoding="utf-8") as f:
                report = json.load(f)

            top_keywords: List[Dict[str, Any]] = report.get("top_keywords", [])
            if not top_keywords:
                logger.warning("Keyword report contains no keywords.")
                return {}

            # Load search CSV
            df = pd.read_csv(csv_path)
            if df.empty:
                logger.warning("Search CSV is empty.")
                return {}

            logger.info(
                f"Building keyword-paper map: {len(top_keywords)} keywords × "
                f"{len(df)} papers"
            )

            # Determine whether the keywords are phrase-level (Keywords column)
            # or word-level (fallback from Title/Abstract)
            has_keyword_col = any('keyword' in c.lower() for c in df.columns)

            # Pre-compute each paper's keyword set
            paper_kw_sets: List[Set[str]] = [
                self._paper_keyword_set(row, list(df.columns), has_keyword_col)
                for _, row in df.iterrows()
            ]

            # Build mapping
            keyword_map: List[Dict[str, Any]] = []
            for entry in top_keywords:
                kw = entry.get("keyword", "")
                freq = entry.get("count", 0)
                if not kw:
                    continue

                papers: List[Dict[str, str]] = []
                for idx, kw_set in enumerate(paper_kw_sets):
                    if kw not in kw_set:
                        continue
                    row = df.iloc[idx]
                    papers.append({
                        "title":  self._cell(row, "Title", "title"),
                        "pmid":   self._cell(row, "PMID", "pmid"),
                        "year":   self._cell(row, "Year_Published", "year", "Year"),
                        "source": self._cell(row, "Source", "source", "Journal"),
                        "doi":    self._cell(row, "Doi", "DOI", "doi"),
                    })

                keyword_map.append({
                    "keyword":     kw,
                    "total_count": freq,
                    "paper_count": len(papers),
                    "papers":      papers,
                })

            summary: Dict[str, Any] = {
                "csv_file":               os.path.basename(csv_path),
                "total_papers_scanned":   len(df),
                "total_keywords_tracked": len(keyword_map),
            }

            self._save(csv_path, keyword_map, summary)
            return summary

        except Exception as e:
            logger.error(f"Keyword-paper map failed: {e}")
            return {}

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _paper_keyword_set(
        self,
        row: pd.Series,
        columns: List[str],
        has_keyword_col: bool,
    ) -> Set[str]:
        """Return lowercased keywords/words present in a single paper row."""
        if has_keyword_col:
            phrases: Set[str] = set()
            for col in columns:
                if 'keyword' not in col.lower():
                    continue
                raw = str(row.get(col, '')).strip()
                phrases.update(self._parse_cell(raw))
            return phrases

        # Fallback: word set from Title + Abstract
        text = " ".join(
            str(row.get(c, ''))
            for c in columns
            if any(k in c.lower() for k in ('title', 'abstract'))
        )
        return set(self._tokenize_words(text))

    def _parse_cell(self, raw: str) -> List[str]:
        """Parse a Keywords cell into a list of lowercased phrases."""
        value = raw.strip()
        if value.lower() in _SKIP_VALUES:
            return []

        items: List[str] = []

        # Python-list format: "['a', 'b']"
        if value.startswith('[') and value.endswith(']'):
            try:
                parsed = ast.literal_eval(value)
                if isinstance(parsed, list):
                    items = [str(x).strip() for x in parsed if str(x).strip()]
            except Exception:
                pass

        # Fallback: split on ; or , and strip stray bracket/quote characters
        if not items:
            items = [
                p.strip().strip('[]{}"\' ')
                for p in re.split(r'[;,]', value)
                if p.strip().strip('[]{}"\' ')
            ]

        return [
            item.lower()
            for item in items
            if item.strip() and sum(1 for c in item if c.isalpha()) >= 2
        ]

    def _tokenize_words(self, text: str) -> List[str]:
        """Simple word tokeniser used for the fallback (word-level) path."""
        text = re.sub(r'[^a-zA-Z\s]', ' ', text).lower()
        return [w for w in text.split() if w.isalpha() and len(w) > 3]

    @staticmethod
    def _cell(row: pd.Series, *keys: str) -> str:
        """Return the first non-empty, non-null cell value among *keys*."""
        for k in keys:
            val = str(row.get(k, '')).strip()
            if val and val.lower() not in _SKIP_VALUES:
                return val
        return ''

    def _save(
        self,
        csv_path: str,
        keyword_map: List[Dict[str, Any]],
        summary: Dict[str, Any],
    ) -> None:
        """Write keyword-paper map to JSON and CSV."""
        base = Path(csv_path).stem
        json_out = os.path.join(
            self.settings.DATA_FOLDER, f"{base}_keyword_paper_map.json"
        )
        csv_out = os.path.join(
            self.settings.DATA_FOLDER, f"{base}_keyword_paper_map.csv"
        )

        # JSON — nested structure
        with open(json_out, "w", encoding="utf-8") as f:
            json.dump(
                {**summary, "keyword_paper_map": keyword_map},
                f,
                indent=2,
                ensure_ascii=False,
            )

        # CSV — flat / long format (one row per keyword-paper pair)
        rows: List[Dict[str, Any]] = []
        for entry in keyword_map:
            base_row = {
                "Keyword":     entry["keyword"],
                "Total_Count": entry["total_count"],
                "Paper_Count": entry["paper_count"],
            }
            if entry["papers"]:
                for paper in entry["papers"]:
                    rows.append({
                        **base_row,
                        "Title":  paper.get("title", ""),
                        "PMID":   paper.get("pmid", ""),
                        "Year":   paper.get("year", ""),
                        "Source": paper.get("source", ""),
                        "DOI":    paper.get("doi", ""),
                    })
            else:
                rows.append({**base_row, "Title": "", "PMID": "", "Year": "", "Source": "", "DOI": ""})

        pd.DataFrame(rows).to_csv(csv_out, index=False, encoding="utf-8-sig")

        logger.info(
            f"Keyword-paper map saved → {json_out} | {csv_out}  "
            f"({summary['total_keywords_tracked']} keywords × "
            f"{summary['total_papers_scanned']} papers)"
        )
