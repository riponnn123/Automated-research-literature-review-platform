"""
Search API routes
"""

from fastapi import APIRouter, HTTPException, BackgroundTasks, Depends, Query
from typing import Optional
import asyncio
import time
import os
import re
import logging

from app.models.schemas import (
    SearchRequest, SearchResponse, SearchProgress,
    ErrorResponse, SearchSource
)
from app.core.config import get_settings
from app.services.search_service import SearchService
from app.services.keyword_service import KeywordService
from app.services.keyword_paper_map_service import KeywordPaperMapService
from app.core.dependencies import get_sentence_model

router = APIRouter()
logger = logging.getLogger("research_rover")

# Global progress tracking
search_progress_state = {
    "stage": 0,
    "sub_stage": 0,
    "message": "Not started",
    "timestamp": time.time(),
    "status": "idle",
    "progress": 0
}

@router.get("/progress", response_model=SearchProgress)
async def get_search_progress():
    """Get current search progress"""
    return SearchProgress(**search_progress_state)

async def _perform_search_with_progress(
    request: SearchRequest,
    settings
):
    """
    Perform search with proper progress tracking
    """
    global search_progress_state
    
    try:
        logger.info(f"Starting background search: {request.query}")
        
        # Remove only the files that belong to THIS query so that other
        # searches' CSVs and their embeddings/reports are preserved.
        search_progress_state = {
            "stage": 0,
            "sub_stage": 0,
            "message": "Clearing previous results for this query",
            "timestamp": time.time(),
            "status": "searching",
            "progress": 5
        }

        query_base = re.sub(r"[^a-zA-Z0-9]", "_", request.query)
        if os.path.exists(settings.DATA_FOLDER):
            for file in os.listdir(settings.DATA_FOLDER):
                if file.startswith(query_base):
                    file_path = os.path.join(settings.DATA_FOLDER, file)
                    try:
                        if os.path.isfile(file_path):
                            os.unlink(file_path)
                    except Exception as e:
                        logger.warning(f"Error clearing file {file_path}: {e}")
        
        # Add delay to show progress
        await asyncio.sleep(0.5)
        
        # Initialize search service
        search_service = SearchService(settings)
        
        # Update progress
        search_progress_state = {
            "stage": 1,
            "sub_stage": 0,
            "message": f"Querying {'PubMed' if request.search_source == SearchSource.PUBMED else 'CORE'} API",
            "timestamp": time.time(),
            "status": "searching",
            "progress": 15
        }
        
        # Add delay to show progress
        await asyncio.sleep(0.5)
        
        # Perform search
        results = await search_service.search_papers(
            query=request.query,
            max_results=request.max_results,
            start_year=request.start_year,
            end_year=request.end_year,
            search_source=request.search_source
        )
        
        if not results:
            search_progress_state = {
                "stage": 4,
                "sub_stage": 0,
                "message": "Search completed - no results found",
                "timestamp": time.time(),
                "status": "completed",
                "progress": 100
            }
            return None, None
        
        # Update progress
        search_progress_state = {
            "stage": 2,
            "sub_stage": 0,
            "message": f"Found {len(results)} papers, extracting metadata",
            "timestamp": time.time(),
            "status": "searching",
            "progress": 60
        }
        
        # Add delay to show progress
        await asyncio.sleep(0.5)
        
        # Generate CSV filename
        csv_filename = f'{re.sub(r"[^a-zA-Z0-9]", "_", request.query)}.csv'
        csv_path = os.path.join(settings.DATA_FOLDER, csv_filename)
        
        # Update progress
        search_progress_state = {
            "stage": 3,
            "sub_stage": 0,
            "message": "Processing and saving paper data",
            "timestamp": time.time(),
            "status": "searching",
            "progress": 80
        }
        
        # Add delay to show progress
        await asyncio.sleep(0.5)
        
        # Save to CSV and get processed results
        processed_results = await search_service.save_results_to_csv(results, csv_path)
        
        # Verify CSV creation
        if not os.path.exists(csv_path):
            search_progress_state = {
                "stage": -1,
                "sub_stage": 0,
                "message": "Failed to create CSV file",
                "timestamp": time.time(),
                "status": "error",
                "progress": 0
            }
            return None, None

        # Run keyword analysis on the saved CSV
        search_progress_state = {
            "stage": 3,
            "sub_stage": 1,
            "message": "Analysing keywords from results",
            "timestamp": time.time(),
            "status": "searching",
            "progress": 88
        }
        try:
            keyword_service = KeywordService(settings)
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, keyword_service.analyze_csv, csv_path)
        except Exception as kw_err:
            logger.warning(f"Keyword analysis failed (non-fatal): {kw_err}")

        # Build keyword → paper cross-reference map
        search_progress_state = {
            "stage": 3,
            "sub_stage": 2,
            "message": "Building keyword-paper cross-reference",
            "timestamp": time.time(),
            "status": "searching",
            "progress": 95
        }
        try:
            map_service = KeywordPaperMapService(settings)
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, map_service.build_map, csv_path)
        except Exception as map_err:
            logger.warning(f"Keyword-paper map failed (non-fatal): {map_err}")

        # Update progress
        search_progress_state = {
            "stage": 4,
            "sub_stage": 0,
            "message": f"Search complete - {len(processed_results)} papers saved",
            "timestamp": time.time(),
            "status": "completed",
            "progress": 100
        }

        return processed_results, csv_filename
        
    except Exception as e:
        logger.error(f"Background search error: {str(e)}")
        search_progress_state = {
            "stage": -1,
            "sub_stage": 0,
            "message": f"Error: {str(e)}",
            "timestamp": time.time(),
            "status": "error",
            "progress": 0
        }
        return None, None

@router.post("/", response_model=SearchResponse)
async def search_papers(
    request: SearchRequest,
    background_tasks: BackgroundTasks,
    settings = Depends(get_settings)
):
    """
    Search for research papers with background processing
    """
    global search_progress_state
    
    try:
        logger.info(f"Starting search: {request.query}")
        
        # Reset progress
        search_progress_state = {
            "stage": 0,
            "sub_stage": 0,
            "message": "Initializing search",
            "timestamp": time.time(),
            "status": "searching",
            "progress": 0
        }
        
        # Start background search
        processed_results, csv_filename = await _perform_search_with_progress(request, settings)
        
        if processed_results is None:
            # Check if it was an error or no results
            if search_progress_state["status"] == "error":
                raise HTTPException(status_code=500, detail=search_progress_state["message"])
            else:
                # No results found
                return SearchResponse(
                    results=[],
                    csv_filename="",
                    total_results=0,
                    current_page=1,
                    total_pages=0,
                    per_page=request.per_page,
                    search_source=request.search_source.value
                )
        
        # Calculate pagination
        total_results = len(processed_results)
        total_pages = (total_results + request.per_page - 1) // request.per_page
        start_idx = (request.page - 1) * request.per_page
        end_idx = min(start_idx + request.per_page, total_results)
        
        return SearchResponse(
            results=processed_results[start_idx:end_idx],
            csv_filename=csv_filename,
            total_results=total_results,
            current_page=request.page,
            total_pages=total_pages,
            per_page=request.per_page,
            search_source=request.search_source.value
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Search error: {str(e)}")
        search_progress_state = {
            "stage": -1,
            "sub_stage": 0,
            "message": f"Error: {str(e)}",
            "timestamp": time.time(),
            "status": "error",
            "progress": 0
        }
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/", response_model=SearchResponse)
async def search_papers_get(
    query: str = Query(..., description="Search query"),
    page: int = Query(1, ge=1, description="Page number"),
    per_page: int = Query(10, ge=1, description="Results per page"),
    max_results: int = Query(10, ge=1, description="Maximum results"),
    start_year: Optional[int] = Query(None, ge=1900, le=2030, description="Start year"),
    end_year: Optional[int] = Query(None, ge=1900, le=2030, description="End year"),
    search_source: SearchSource = Query(SearchSource.CORE, description="Search source"),
    background_tasks: BackgroundTasks = BackgroundTasks(),
    settings = Depends(get_settings)
):
    """
    Search for research papers (GET method for compatibility)
    """
    request = SearchRequest(
        query=query,
        page=page,
        per_page=per_page,
        max_results=max_results,
        start_year=start_year,
        end_year=end_year,
        search_source=search_source
    )
    
    return await search_papers(request, background_tasks, settings)