"""
Search service for handling paper searches
"""

import asyncio
import csv
import json
import os
import sys
from typing import List, Optional, Dict, Any
import logging
import pandas as pd

from app.models.schemas import Paper, SearchSource
from app.core.config import Settings

# Import the PubMed service
from app.services.pubmed_service import PubMedService

logger = logging.getLogger("research_rover")

class SearchService:
    """Service for handling research paper searches"""
    
    def __init__(self, settings: Settings):
        self.settings = settings
    
    def _improve_pubmed_query(self, query: str) -> str:
        """Improve query for better PubMed search results"""
        # Common query improvements for PubMed
        improvements = {
            # Fix common typos
            'healathcare': 'healthcare',
            'machien': 'machine',
            'artifical': 'artificial',
            'inteligence': 'intelligence',
            
            # Expand abbreviations
            'ml': 'machine learning',
            'ai': 'artificial intelligence',
            'dl': 'deep learning',
            'nlp': 'natural language processing',
            'cv': 'computer vision',
            'iot': 'internet of things',
            'ehr': 'electronic health records',
            'emr': 'electronic medical records',
        }
        
        # Apply improvements
        improved = query.lower()
        for abbrev, full_term in improvements.items():
            # Use word boundaries to avoid partial replacements
            import re
            pattern = r'\b' + re.escape(abbrev) + r'\b'
            improved = re.sub(pattern, full_term, improved, flags=re.IGNORECASE)
        
        # Remove common stop words that PubMed ignores anyway
        stop_words = ['in', 'on', 'at', 'the', 'a', 'an', 'and', 'or', 'but', 'for', 'with']
        words = improved.split()
        filtered_words = [word for word in words if word.lower() not in stop_words or len(word) > 3]
        
        # Join back and ensure we have meaningful terms
        result = ' '.join(filtered_words)
        
        # If the result is too short or empty, use the original
        if len(result.strip()) < 3:
            result = query
        
        return result
    
    async def search_papers(
        self,
        query: str,
        max_results: int = 10,
        start_year: Optional[int] = None,
        end_year: Optional[int] = None,
        search_source: SearchSource = SearchSource.CORE
    ) -> List[Dict[str, Any]]:
        """
        Search for papers using the specified source
        """
        try:
            if search_source == SearchSource.PUBMED:
                # Use PubMed search
                results = await self._search_pubmed(query, max_results, start_year, end_year)
            else:
                # Use CORE search (default)
                results = await self._search_core(query, max_results, start_year, end_year)
            
            return results
            
        except Exception as e:
            logger.error(f"Error in search_papers: {e}")
            raise
    
    async def _search_core(
        self,
        query: str,
        max_results: int,
        start_year: Optional[int],
        end_year: Optional[int]
    ) -> List[Dict[str, Any]]:
        """Search using CORE API - simplified implementation"""
        try:
            # For now, return empty results for CORE since we don't have the implementation
            # This can be implemented later with proper CORE API integration
            logger.warning("CORE search not implemented yet, returning empty results")
            return []
        except Exception as e:
            logger.error(f"CORE search error: {e}")
            return []
    
    async def _search_pubmed(
        self,
        query: str,
        max_results: int,
        start_year: Optional[int],
        end_year: Optional[int]
    ) -> List[Dict[str, Any]]:
        """Search using PubMed API with optimized searcher"""
        try:
            # Get API credentials from settings
            email = self.settings.EMAIL or 'user@example.com'
            api_key = self.settings.PUBMED_API_KEY
            
            # Improve query for better PubMed results
            improved_query = self._improve_pubmed_query(query)
            
            logger.info(f"PubMed search - Email: {email}")
            logger.info(f"PubMed search - API key present: {bool(api_key)}")
            logger.info(f"PubMed search - Original query: {query}")
            logger.info(f"PubMed search - Improved query: {improved_query}")
            logger.info(f"PubMed search - Max results: {max_results}")
            logger.info(f"PubMed search - Year range: {start_year}-{end_year}")
            
            if not api_key:
                logger.error("PubMed API key not found in settings")
                return []
            
            # Run the optimized PubMed search in a thread pool
            loop = asyncio.get_event_loop()
            
            def run_pubmed_search():
                searcher = PubMedService(email=email, api_key=api_key)
                df = searcher.search_and_retrieve_optimized(
                    query=improved_query,
                    start_year=start_year,
                    end_year=end_year,
                    max_results=max_results
                )
                # Convert DataFrame to list of dictionaries
                return df.to_dict('records')
            
            results = await loop.run_in_executor(None, run_pubmed_search)
            return results or []
            
        except Exception as e:
            logger.error(f"Unexpected error during optimized PubMed search: {e}")
            return []
    
    async def save_results_to_csv(
        self,
        results: List[Dict[str, Any]],
        csv_path: str
    ) -> List[Paper]:
        """
        Save search results to CSV and return processed papers
        """
        try:
            if not results:
                return []
            
            # Convert results to DataFrame and save to CSV (no Full_Text column - using JSON mapping approach)
            logger.info(f"Converting {len(results)} results to DataFrame")
            df = pd.DataFrame(results)
            
            # Ensure required columns exist with proper defaults (excluding Full_Text)
            required_columns = ['Title', 'Doi', 'Abstract', 'Source', 'Download_URL', 'Year_Published', 'Reference']
            for col in required_columns:
                if col not in df.columns:
                    if col == 'Doi':
                        df[col] = ''
                    elif col == 'Title':
                        df[col] = 'Unknown Title'
                    elif col == 'Reference':
                        # Create a basic reference from available data
                        df[col] = df.apply(lambda row: f"{row.get('Title', 'Unknown')}. {row.get('Source', 'Unknown Journal')}. {row.get('Year_Published', 'Unknown Year')}.", axis=1)
                    else:
                        df[col] = ''
            
            logger.info(f"DataFrame created with shape: {df.shape}")
            logger.info(f"DataFrame columns: {list(df.columns)}")
            df.to_csv(csv_path, index=False, encoding='utf-8-sig')
            logger.info(f"CSV saved to {csv_path}")
            
            # Convert to Paper models
            papers = []
            processed_count = 0
            for result in results:
                processed_count += 1
                try:
                    # Map result fields to Paper model fields
                    keywords_str = result.get('Keywords', '')
                    keywords = []
                    if keywords_str:
                        # Parse keywords - they might be in string format like "['keyword1', 'keyword2']"
                        try:
                            if isinstance(keywords_str, str):
                                if keywords_str.startswith('[') and keywords_str.endswith(']'):
                                    # Try to parse as list string
                                    import ast
                                    keywords = ast.literal_eval(keywords_str)
                                elif ';' in keywords_str:
                                    keywords = [k.strip() for k in keywords_str.split(';') if k.strip()]
                                elif ',' in keywords_str:
                                    keywords = [k.strip() for k in keywords_str.split(',') if k.strip()]
                                else:
                                    keywords = [keywords_str] if keywords_str else []
                            elif isinstance(keywords_str, list):
                                keywords = keywords_str
                        except:
                            keywords = [str(keywords_str)] if keywords_str else []
                    
                    # Extract authors from Reference field if available
                    authors = []
                    reference = result.get('Reference', '')
                    if reference:
                        # Try to extract author names from reference
                        try:
                            if ',' in reference:
                                parts = reference.split(',')
                                for part in parts[:3]:  # Take first 3 parts as potential authors
                                    if any(name_indicator in part.lower() for name_indicator in ['and', 'et al', '(']):
                                        break
                                    clean_part = part.strip().strip('"')
                                    if len(clean_part) > 2 and len(clean_part) < 50:
                                        authors.append(clean_part)
                        except:
                            pass
                    
                    # Ensure required fields are not empty
                    source = result.get('Source', 'Unknown').strip()
                    title = result.get('Title', 'Unknown').strip()
                    
                    if not source:
                        source = 'Unknown'
                    if not title:
                        title = 'Unknown'
                    
                    paper = Paper(
                        source=source,
                        title=title,
                        download_url=result.get('Download_URL', ''),
                        year=str(result.get('Year_Published', 'Unknown')),
                        keywords=keywords,
                        doi=result.get('Doi', ''),
                        authors=authors,
                        abstract=result.get('Abstract', '')
                    )
                    papers.append(paper)
                except Exception as e:
                    logger.warning(f"Error processing paper result, using fallback: {e}")
                    # Create a fallback paper with minimal data to avoid losing the result
                    try:
                        fallback_paper = Paper(
                            source=str(result.get('Source', 'Unknown')).strip() or 'Unknown',
                            title=str(result.get('Title', 'Unknown')).strip() or 'Unknown',
                            download_url=str(result.get('Download_URL', '')).strip(),
                            year=str(result.get('Year_Published', 'Unknown')).strip() or 'Unknown',
                            keywords=[],
                            doi=str(result.get('Doi', '')).strip(),
                            authors=[],
                            abstract=str(result.get('Abstract', '')).strip()
                        )
                        papers.append(fallback_paper)
                        logger.info(f"Successfully created fallback paper: {fallback_paper.title}")
                    except Exception as fallback_error:
                        logger.error(f"Failed to create fallback paper: {fallback_error}")
                        logger.error(f"Skipping problematic result: {result}")
                        continue
            
            logger.info(f"Paper processing complete: {processed_count} input results -> {len(papers)} final papers")
            return papers
            
        except Exception as e:
            logger.error(f"Error saving results to CSV: {e}")
            raise
    
    async def load_papers_from_csv(self, csv_path: str) -> List[Paper]:
        """Load papers from CSV file"""
        papers = []
        
        try:
            with open(csv_path, 'r', encoding='utf-8-sig') as file:
                reader = csv.DictReader(file)
                
                for row in reader:
                    try:
                        # Process keywords
                        keyword_value = row.get('Keywords', '')
                        processed_keywords = self._process_keywords(keyword_value)
                        
                        paper = Paper(
                            source=str(row.get('Source', '')).strip() or 'Unknown',
                            title=str(row.get('Title', '')).strip() or 'Unknown',
                            download_url=str(row.get('Download_URL', '')).strip() or '',
                            year=str(row.get('Year_Published', '')).strip() or 'Unknown',
                            keywords=processed_keywords,
                            doi=str(row.get('DOI', '')).strip() or '',
                            authors=self._process_authors(row.get('Authors', '')),
                            abstract=str(row.get('Abstract', '')).strip() or ''
                        )
                        papers.append(paper)
                        
                    except Exception as e:
                        logger.warning(f"Error processing CSV row: {e}")
                        continue
                        
        except Exception as e:
            logger.error(f"Error reading CSV file {csv_path}: {e}")
            raise
        
        return papers
    
    def _process_keywords(self, keyword_value: Any) -> List[str]:
        """Process keywords from various formats"""
        if isinstance(keyword_value, list):
            return keyword_value
        elif isinstance(keyword_value, str):
            keyword_str = keyword_value.strip()
            if not keyword_str:
                return []
            elif keyword_str.startswith('[') and keyword_str.endswith(']'):
                try:
                    # Try to parse as JSON
                    json_ready = keyword_str.replace("'", '"')
                    return json.loads(json_ready)
                except:
                    # Split by comma if JSON parsing fails
                    return [k.strip() for k in keyword_str.strip('[]').split(',') if k.strip()]
            else:
                # Split by comma
                return [k.strip() for k in keyword_str.split(',') if k.strip()]
        else:
            return []
    
    def _process_authors(self, authors_value: Any) -> List[str]:
        """Process authors from various formats"""
        if isinstance(authors_value, list):
            return authors_value
        elif isinstance(authors_value, str):
            authors_str = authors_value.strip()
            if not authors_str:
                return []
            # Split by common separators
            for separator in [';', ',', '|']:
                if separator in authors_str:
                    return [a.strip() for a in authors_str.split(separator) if a.strip()]
            return [authors_str]
        else:
            return []