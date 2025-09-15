"""
Optimized PubMed searcher for Research Rover
"""

import requests
import pandas as pd
import time
import logging
from typing import Optional, List, Dict, Any
from xml.etree import ElementTree as ET
import re

logger = logging.getLogger("research_rover")

class PubMedService:
    """Optimized PubMed searcher with rate limiting and batch processing"""
    
    def __init__(self, email: str, api_key: Optional[str] = None):
        self.email = email
        self.api_key = api_key
        self.base_url = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
        self.rate_limit = 0.1  # 10 requests per second with API key, 3 without
        if not api_key:
            self.rate_limit = 0.34  # 3 requests per second without API key
    
    def search_and_retrieve_optimized(
        self,
        query: str,
        start_year: Optional[int] = None,
        end_year: Optional[int] = None,
        max_results: int = 1000
    ) -> pd.DataFrame:
        """
        Search PubMed and retrieve paper details optimally
        
        Args:
            query: Search query
            start_year: Start year filter
            end_year: End year filter
            max_results: Maximum results (no limit)
            
        Returns:
            DataFrame with paper details
        """
        try:
            logger.info(f"Starting PubMed search for: {query}")
            logger.info(f"Parameters: max_results={max_results}, start_year={start_year}, end_year={end_year}")
            
            target_results = max_results
            
            # Build search query with date filters
            search_query = query
            if start_year or end_year:
                date_filter = self._build_date_filter(start_year, end_year)
                search_query = f"({query}) AND {date_filter}"
            
            # Keep fetching until we have enough papers
            df = pd.DataFrame()
            current_offset = 0
            batch_size = max_results + 100  # Start with a reasonable batch
            max_attempts = 10  # Prevent infinite loops
            attempts = 0
            
            while len(df) < target_results and attempts < max_attempts:
                attempts += 1
                logger.info(f"Attempt {attempts}: Need {target_results - len(df)} more papers")
                
                # Search for PMIDs with current offset
                pmids = self._search_pmids_with_offset(search_query, batch_size, current_offset)
                if not pmids:
                    logger.warning(f"No more PMIDs found at offset {current_offset}")
                    break
                
                logger.info(f"Found {len(pmids)} PMIDs at offset {current_offset}, retrieving details...")
                
                # Retrieve paper details in batches
                papers = self._retrieve_paper_details(pmids)
                
                if not papers:
                    logger.warning("No papers retrieved from PMIDs")
                    break
                
                # Convert to DataFrame
                batch_df = pd.DataFrame(papers)
                
                # Apply client-side year filtering for accuracy
                if (start_year or end_year) and not batch_df.empty:
                    batch_df_before = len(batch_df)
                    batch_df = self._filter_by_year(batch_df, start_year, end_year)
                    logger.info(f"Batch year filtering: {batch_df_before} -> {len(batch_df)} papers")
                
                # Combine with existing results
                if not batch_df.empty:
                    df = pd.concat([df, batch_df], ignore_index=True)
                    logger.info(f"Total papers so far: {len(df)}/{target_results}")
                
                # Update offset for next batch
                current_offset += len(pmids)
                
                # If we got fewer papers than expected, we might be at the end
                if len(pmids) < batch_size:
                    logger.info("Reached end of available papers")
                    break
            
            # Limit to exactly the requested number of results
            df = df.head(target_results)
            
            logger.info(f"Successfully retrieved {len(df)} papers after filtering (target: {target_results})")
            
            return df
            
        except Exception as e:
            logger.error(f"Error in search_and_retrieve_optimized: {e}")
            return pd.DataFrame()
    
    def _build_date_filter(self, start_year: Optional[int], end_year: Optional[int]) -> str:
        """Build date filter for PubMed query"""
        if start_year and end_year:
            return f"{start_year}:{end_year}[pdat]"
        elif start_year:
            return f"{start_year}:3000[pdat]"
        elif end_year:
            return f"1900:{end_year}[pdat]"
        return ""
    
    def _filter_by_year(self, df: pd.DataFrame, start_year: Optional[int], end_year: Optional[int]) -> pd.DataFrame:
        """Apply client-side year filtering for accuracy"""
        if df.empty:
            return df
        
        try:
            # Convert Year_Published to numeric, handling various formats
            def extract_year(year_str):
                if pd.isna(year_str) or year_str == "Unknown":
                    return None
                
                # Convert to string and extract first 4-digit year
                year_str = str(year_str).strip()
                year_match = re.search(r'\b(19|20)\d{2}\b', year_str)
                if year_match:
                    return int(year_match.group())
                return None
            
            df['_numeric_year'] = df['Year_Published'].apply(extract_year)
            
            # Filter by year range
            mask = pd.Series([True] * len(df))
            
            if start_year is not None:
                mask &= (df['_numeric_year'] >= start_year) | df['_numeric_year'].isna()
            
            if end_year is not None:
                mask &= (df['_numeric_year'] <= end_year) | df['_numeric_year'].isna()
            
            # Remove rows with years outside the range (but keep unknown years)
            if start_year is not None or end_year is not None:
                valid_years = df['_numeric_year'].notna()
                if start_year is not None and end_year is not None:
                    year_in_range = (df['_numeric_year'] >= start_year) & (df['_numeric_year'] <= end_year)
                elif start_year is not None:
                    year_in_range = df['_numeric_year'] >= start_year
                else:  # end_year is not None
                    year_in_range = df['_numeric_year'] <= end_year
                
                # Keep papers with unknown years or years in range
                mask = (~valid_years) | year_in_range
            
            filtered_df = df[mask].copy()
            
            # Remove the temporary column
            if '_numeric_year' in filtered_df.columns:
                filtered_df = filtered_df.drop('_numeric_year', axis=1)
            
            logger.info(f"Year filtering: {len(df)} -> {len(filtered_df)} papers (range: {start_year}-{end_year})")
            
            return filtered_df
            
        except Exception as e:
            logger.error(f"Error in year filtering: {e}")
            # Return original dataframe if filtering fails
            return df
    
    def _search_pmids(self, query: str, max_results: int) -> List[str]:
        """Search for PMIDs using esearch"""
        return self._search_pmids_with_offset(query, max_results, 0)
    
    def _search_pmids_with_offset(self, query: str, max_results: int, offset: int = 0) -> List[str]:
        """Search for PMIDs using esearch with offset support"""
        try:
            params = {
                'db': 'pubmed',
                'term': query,
                'retmax': min(max_results, 10000),  # PubMed API limit per request
                'retstart': offset,
                'retmode': 'xml',
                'email': self.email
            }
            
            if self.api_key:
                params['api_key'] = self.api_key
            
            logger.info(f"PubMed API call - URL: {self.base_url}esearch.fcgi")
            logger.info(f"PubMed API call - Params: {params}")
            
            response = requests.get(f"{self.base_url}esearch.fcgi", params=params)
            response.raise_for_status()
            
            logger.info(f"PubMed API response status: {response.status_code}")
            logger.info(f"PubMed API response content length: {len(response.content)}")
            
            # Parse XML response
            root = ET.fromstring(response.content)
            pmids = [id_elem.text for id_elem in root.findall('.//Id')]
            
            logger.info(f"PubMed API found {len(pmids)} PMIDs")
            if len(pmids) == 0:
                logger.warning(f"No PMIDs found for query: {query}")
                logger.warning(f"Response content: {response.content.decode('utf-8')[:500]}...")
            
            # If we need more results and got the max, make additional requests
            if max_results > 10000 and len(pmids) == 10000:
                total_needed = max_results
                current_count = len(pmids)
                current_offset = offset + len(pmids)
                
                while current_count < total_needed:
                    time.sleep(self.rate_limit)
                    
                    batch_size = min(10000, total_needed - current_count)
                    params['retstart'] = current_offset
                    params['retmax'] = batch_size
                    
                    response = requests.get(f"{self.base_url}esearch.fcgi", params=params)
                    response.raise_for_status()
                    
                    root = ET.fromstring(response.content)
                    batch_pmids = [id_elem.text for id_elem in root.findall('.//Id')]
                    
                    if not batch_pmids:
                        break
                    
                    pmids.extend(batch_pmids)
                    current_count = len(pmids)
                    current_offset += len(batch_pmids)
            
            return pmids
            
        except Exception as e:
            logger.error(f"Error searching PMIDs: {e}")
            return []
    
    def _retrieve_paper_details(self, pmids: List[str]) -> List[Dict[str, Any]]:
        """Retrieve paper details using efetch in batches"""
        papers = []
        batch_size = 200  # Process in batches of 200 to avoid URL length limits
        
        for i in range(0, len(pmids), batch_size):
            batch_pmids = pmids[i:i + batch_size]
            
            try:
                time.sleep(self.rate_limit)
                
                params = {
                    'db': 'pubmed',
                    'id': ','.join(batch_pmids),
                    'retmode': 'xml',
                    'email': self.email
                }
                
                if self.api_key:
                    params['api_key'] = self.api_key
                
                response = requests.get(f"{self.base_url}efetch.fcgi", params=params)
                response.raise_for_status()
                
                # Parse XML and extract paper details
                batch_papers = self._parse_pubmed_xml(response.content)
                papers.extend(batch_papers)
                
                logger.info(f"Processed batch {i//batch_size + 1}, total papers: {len(papers)}")
                
            except Exception as e:
                logger.error(f"Error retrieving batch {i//batch_size + 1}: {e}")
                continue
        
        return papers
    
    def _parse_pubmed_xml(self, xml_content: bytes) -> List[Dict[str, Any]]:
        """Parse PubMed XML response and extract paper details"""
        papers = []
        
        try:
            root = ET.fromstring(xml_content)
            
            for article in root.findall('.//PubmedArticle'):
                try:
                    paper = self._extract_paper_info(article)
                    if paper:
                        papers.append(paper)
                except Exception as e:
                    logger.warning(f"Error parsing individual article: {e}")
                    continue
            
        except Exception as e:
            logger.error(f"Error parsing XML: {e}")
        
        return papers
    
    def _extract_paper_info(self, article) -> Optional[Dict[str, Any]]:
        """Extract paper information from PubMed article XML"""
        try:
            # Extract basic info
            title_elem = article.find('.//ArticleTitle')
            title = title_elem.text if title_elem is not None else "Unknown"
            
            # Clean title
            if title:
                title = re.sub(r'<[^>]+>', '', str(title))  # Remove HTML tags
                title = title.strip()
            
            # Extract abstract
            abstract_elem = article.find('.//AbstractText')
            abstract = abstract_elem.text if abstract_elem is not None else ""
            if abstract:
                abstract = re.sub(r'<[^>]+>', '', str(abstract))
                abstract = abstract.strip()
            
            # Extract publication year
            year_elem = article.find('.//PubDate/Year')
            if year_elem is None:
                year_elem = article.find('.//PubDate/MedlineDate')
                if year_elem is not None:
                    # Extract year from MedlineDate (e.g., "2023 Jan-Feb")
                    year_text = year_elem.text
                    year_match = re.search(r'\d{4}', year_text) if year_text else None
                    year = year_match.group() if year_match else "Unknown"
                else:
                    year = "Unknown"
            else:
                year = year_elem.text or "Unknown"
            
            # Extract DOI
            doi = ""
            for article_id in article.findall('.//ArticleId'):
                if article_id.get('IdType') == 'doi':
                    doi = article_id.text or ""
                    break
            
            # Extract PMID
            pmid_elem = article.find('.//PMID')
            pmid = pmid_elem.text if pmid_elem is not None else ""
            
            # Extract journal
            journal_elem = article.find('.//Journal/Title')
            if journal_elem is None:
                journal_elem = article.find('.//Journal/ISOAbbreviation')
            journal = journal_elem.text if journal_elem is not None else "Unknown"
            
            # Extract authors
            authors = []
            for author in article.findall('.//Author'):
                lastname_elem = author.find('LastName')
                firstname_elem = author.find('ForeName')
                
                if lastname_elem is not None:
                    lastname = lastname_elem.text or ""
                    firstname = firstname_elem.text if firstname_elem is not None else ""
                    
                    if firstname:
                        full_name = f"{firstname} {lastname}"
                    else:
                        full_name = lastname
                    
                    if full_name.strip():
                        authors.append(full_name.strip())
            
            # Extract keywords
            keywords = []
            for keyword in article.findall('.//Keyword'):
                if keyword.text:
                    keywords.append(keyword.text.strip())
            
            # Build download URL (PubMed Central if available)
            download_url = ""
            if pmid:
                download_url = f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/"
            
            paper = {
                'Title': title,
                'Abstract': abstract,
                'Year_Published': year,
                'Source': journal,
                'Doi': doi,
                'Download_URL': download_url,
                'Keywords': keywords,
                'Authors': authors,
                'PMID': pmid
            }
            
            return paper
            
        except Exception as e:
            logger.error(f"Error extracting paper info: {e}")
            return None


# Legacy alias for backward compatibility
OptimizedPubMedSearcher = PubMedService