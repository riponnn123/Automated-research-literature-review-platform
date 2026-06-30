"""
Pydantic models for request/response schemas
"""

from pydantic import BaseModel, Field, validator
from typing import List, Optional, Dict, Any, Union
from enum import Enum
import re

class SearchSource(str, Enum):
    """Available search sources"""
    CORE = "core"
    PUBMED = "pubmed"

class SearchRequest(BaseModel):
    """Search request model"""
    query: str = Field(..., min_length=1, max_length=500, description="Search query")
    page: int = Field(1, ge=1, description="Page number")
    per_page: int = Field(10, ge=1, description="Results per page")
    max_results: int = Field(10, ge=1, description="Maximum results to fetch")
    start_year: Optional[int] = Field(None, ge=1900, le=2030, description="Start year filter")
    end_year: Optional[int] = Field(None, ge=1900, le=2030, description="End year filter")
    search_source: SearchSource = Field(SearchSource.CORE, description="Search source")
    
    @validator('end_year')
    def validate_year_range(cls, v, values):
        if v and 'start_year' in values and values['start_year']:
            if v < values['start_year']:
                raise ValueError('end_year must be greater than or equal to start_year')
        return v

class Paper(BaseModel):
    """Paper model"""
    source: str = Field(..., description="Paper source")
    title: str = Field(..., description="Paper title")
    download_url: Optional[str] = Field(None, description="Download URL")
    year: Optional[str] = Field(None, description="Publication year")
    keywords: List[str] = Field(default_factory=list, description="Paper keywords")
    doi: Optional[str] = Field(None, description="DOI")
    authors: Optional[List[str]] = Field(default_factory=list, description="Authors")
    abstract: Optional[str] = Field(None, description="Abstract")

class SearchResponse(BaseModel):
    """Search response model"""
    results: List[Paper]
    csv_filename: str
    total_results: int
    current_page: int
    total_pages: int
    per_page: int
    search_source: str

class SearchProgress(BaseModel):
    """Search progress model"""
    stage: int = Field(..., description="Current stage (0-4, -1 for error)")
    sub_stage: int = Field(0, description="Sub-stage within current stage")
    message: str = Field(..., description="Progress message")
    timestamp: float = Field(..., description="Timestamp")
    status: str = Field("idle", description="Status: idle, searching, completed, error")
    progress: int = Field(0, description="Progress percentage (0-100)")

class EmbeddingProgress(BaseModel):
    """Embedding progress model"""
    stage: int = Field(..., description="Current stage (0-3, -1 for error)")
    message: str = Field(..., description="Progress message")
    timestamp: float = Field(..., description="Timestamp")

class ChatRequest(BaseModel):
    """Chat request model"""
    message: str = Field(..., min_length=1, max_length=1000, description="Chat message")
    filename: Optional[str] = Field(None, description="CSV filename for context")

class ChatResponse(BaseModel):
    """Chat response model"""
    response: str = Field(..., description="AI response")
    sources: List[Dict[str, Any]] = Field(default_factory=list, description="Source citations")
    query: str = Field(..., description="Original query")

class FileInfo(BaseModel):
    """File information model"""
    filename: str
    size: int
    created_at: float
    file_type: str

class ErrorResponse(BaseModel):
    """Error response model"""
    error: str = Field(..., description="Error message")
    detail: Optional[str] = Field(None, description="Error details")
    code: Optional[str] = Field(None, description="Error code")

class SuccessResponse(BaseModel):
    """Generic success response"""
    message: str = Field(..., description="Success message")
    data: Optional[Dict[str, Any]] = Field(None, description="Additional data")

class PaginatedResponse(BaseModel):
    """Paginated response model"""
    results: List[Paper]
    total_results: int
    current_page: int
    total_pages: int
    per_page: int


# ── Analytics models ─────────────────────────────────────────────────

class YearEntry(BaseModel):
    year: str
    count: int

class SourceEntry(BaseModel):
    source: str
    count: int

class AuthorEntry(BaseModel):
    author: str
    count: int

class KeywordEntry(BaseModel):
    keyword: str
    count: int

class PaperRef(BaseModel):
    title: str
    year: str
    doi: str
    source: str

class KeywordPaperEntry(BaseModel):
    keyword: str
    total_count: int
    paper_count: int
    papers: List[PaperRef]

class KeywordAnalysis(BaseModel):
    unique_keywords: int
    total_occurrences: int
    top_keywords: List[KeywordEntry]
    from_nlp_report: bool = False

class AnalyticsResponse(BaseModel):
    filename: str
    total_papers: int
    with_abstract: int
    with_keywords: int
    with_doi: int
    with_full_text: int
    avg_abstract_length: int
    year_distribution: List[YearEntry]
    source_distribution: List[SourceEntry]
    top_authors: List[AuthorEntry]
    keyword_analysis: KeywordAnalysis
    keyword_paper_map: List[KeywordPaperEntry]
    has_keyword_report: bool
    has_paper_map: bool