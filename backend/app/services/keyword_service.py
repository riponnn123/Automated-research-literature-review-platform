"""
Keyword analysis service — adapted from keyword_counter.py.

Runs automatically after a PubMed search and saves two report files
alongside the search CSV:
  <base>_keyword_report.json
  <base>_keyword_report.csv
"""

import ast
import json
import logging
import os
import re
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List

import pandas as pd

from app.core.config import Settings

# ---------------------------------------------------------------------------
# Optional NLTK setup (graceful fallback if unavailable)
# ---------------------------------------------------------------------------
_USE_NLTK = False
_stop_words: set = set()

try:
    import nltk
    from nltk.corpus import stopwords
    from nltk.tokenize import word_tokenize

    try:
        nltk.download('punkt', quiet=True)
        nltk.download('stopwords', quiet=True)
        try:
            nltk.download('punkt_tab', quiet=True)
        except Exception:
            pass

        _stop_words = set(stopwords.words('english'))
        _USE_NLTK = True
    except Exception:
        pass
except ImportError:
    pass

logger = logging.getLogger("research_rover")


class KeywordService:
    """Analyse keywords extracted from a research-paper CSV."""

    def __init__(self, settings: Settings):
        self.settings = settings

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def analyze_csv(self, csv_path: str, top_n: int = 200) -> Dict[str, Any]:
        """
        Analyse keywords in *csv_path* and write two report files to DATA_FOLDER.

        For CSV input the analysis mirrors the original keyword_counter.py design:
        ONLY the structured Keywords column is used so that multi-word phrases like
        'Acetabular reconstruction' or 'Bone tumors' are counted as single units.
        Word-level tokenisation of Title/Abstract is a fallback used only when the
        Keywords column is absent or completely empty.

        Returns a summary dict (empty dict on failure).
        """
        try:
            logger.info(f"Keyword analysis starting for: {csv_path}")

            df = pd.read_csv(csv_path)
            if df.empty:
                logger.warning("CSV is empty — skipping keyword analysis.")
                return {}

            # Primary: phrase-level keywords from the Keywords column
            all_phrases = self._extract_phrases_from_df(df)

            # Fallback: word-level tokens from Title/Abstract when no keyword
            # column exists or every cell is empty
            if not all_phrases:
                logger.info(
                    "No structured keywords found — falling back to "
                    "word-level analysis of Title/Abstract columns."
                )
                all_words = self._extract_words_from_df(df)
                counts = Counter(all_words)
                total_found = len(all_words)
            else:
                counts = Counter(all_phrases)
                total_found = len(all_phrases)

            if not counts:
                logger.warning("No keywords found in CSV — skipping report.")
                return {}

            top_keywords = counts.most_common(top_n)

            result: Dict[str, Any] = {
                "csv_file": os.path.basename(csv_path),
                "total_papers_processed": len(df),
                "total_keywords_found": total_found,
                "unique_keywords": len(counts),
                "top_keywords": top_keywords,
            }

            self._save_reports(csv_path, top_keywords, result)
            return result

        except Exception as e:
            logger.error(f"Keyword analysis failed: {e}")
            return {}

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _extract_words_from_df(self, df: pd.DataFrame) -> List[str]:
        """Tokenise text from Title / Abstract columns into individual words."""
        text_parts: List[str] = []
        for col in df.columns:
            col_lower = col.lower()
            if any(k in col_lower for k in ('title', 'abstract', 'description', 'summary')):
                text_parts.append(" ".join(df[col].dropna().astype(str)))

        return self._clean_and_tokenize(" ".join(text_parts))

    def _extract_phrases_from_df(self, df: pd.DataFrame) -> List[str]:
        """Extract phrase-level keywords from columns whose name contains 'keyword'.

        Handles:
          - "keyword1; keyword2"
          - "keyword1, keyword2"
          - "['keyword1', 'keyword2']"
        Returned strings are lowercased and validated to contain real words.
        """
        _SKIP_VALUES = {'', '[]', '[ ]', 'nan', 'none', 'n/a', 'na'}
        phrases: List[str] = []

        for col in df.columns:
            if 'keyword' not in col.lower():
                continue

            for raw in df[col].dropna().astype(str):
                value = raw.strip()
                if value.lower() in _SKIP_VALUES:
                    continue

                items: List[str] = []

                # Try to parse Python-list strings like "['a', 'b']"
                if value.startswith('[') and value.endswith(']'):
                    try:
                        parsed = ast.literal_eval(value)
                        if isinstance(parsed, list):
                            items = [str(x).strip() for x in parsed if str(x).strip()]
                        # non-list result → fall through to split-based parsing
                    except Exception:
                        pass  # fall through to split-based parsing

                # Fallback (plain text or failed bracket parse): split on ; or ,
                # Also strip any stray bracket/quote chars left from malformed lists
                if not items:
                    items = [
                        p.strip().strip('[]{}"\' ')
                        for p in re.split(r'[;,]', value)
                        if p.strip().strip('[]{}"\' ')
                    ]

                # Validate: keep only items that contain at least 2 alpha characters
                for item in items:
                    cleaned = item.strip()
                    if cleaned and sum(1 for c in cleaned if c.isalpha()) >= 2:
                        phrases.append(cleaned.lower())

        return phrases

    def _clean_and_tokenize(self, text: str) -> List[str]:
        """Lowercase, strip non-alpha chars, remove stopwords, return tokens."""
        text = re.sub(r'[^a-zA-Z\s]', ' ', text).lower()

        if _USE_NLTK:
            try:
                tokens = word_tokenize(text)
                return [
                    w for w in tokens
                    if w.isalpha() and w not in _stop_words and len(w) > 2
                ]
            except LookupError:
                pass  # fall through to basic tokeniser

        # Basic fallback (no NLTK)
        return [w for w in text.split() if w.isalpha() and len(w) > 3]

    def _save_reports(
        self,
        csv_path: str,
        top_keywords: List[tuple],
        summary: Dict[str, Any],
    ) -> None:
        """Write JSON and CSV report files to DATA_FOLDER."""
        base = Path(csv_path).stem
        json_path = os.path.join(self.settings.DATA_FOLDER, f"{base}_keyword_report.json")
        csv_report_path = os.path.join(self.settings.DATA_FOLDER, f"{base}_keyword_report.csv")

        json_payload = dict(summary)
        json_payload["top_keywords"] = [
            {"keyword": kw, "count": cnt} for kw, cnt in top_keywords
        ]

        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(json_payload, f, indent=2, ensure_ascii=False)

        pd.DataFrame(top_keywords, columns=["Keyword", "Count"]).to_csv(
            csv_report_path, index=False, encoding="utf-8-sig"
        )

        logger.info(
            f"Keyword report saved → {json_path} | {csv_report_path}  "
            f"({summary['unique_keywords']} unique keywords from "
            f"{summary['total_papers_processed']} papers)"
        )
