"""
Application configuration management
"""

from pydantic_settings import BaseSettings
from functools import lru_cache
import os
from typing import Set

class Settings(BaseSettings):
    """Application settings"""
    
    # API Configuration
    API_V1_STR: str = "/api/v1"
    PROJECT_NAME: str = "Research Rover API"
    VERSION: str = "2.0.0"
    
    # Directories
    DATA_FOLDER: str = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'data'))
    
    # Model Configuration
    EMBEDDING_MODEL: str = 'all-mpnet-base-v2'
    
    # API Keys — loaded from .env file, no hardcoded defaults
    GOOGLE_GENAI_API_KEY: str = ""
    EMAIL: str = ""
    PUBMED_API_KEY: str = ""
    CORE_API: str = ""
    GOOGLE_GENAI_MODEL: str | None = None

    # Groq — free tier: 30 req/min, 14 400 req/day, Llama 3.3 70B
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "llama-3.3-70b-versatile"
    
    # Search Configuration
    DEFAULT_MAX_RESULTS: int = 10
    DEFAULT_PER_PAGE: int = 10
    MAX_PER_PAGE: int = 100
    # CORE API page size for pagination (smaller sizes reduce load on CORE)
    CORE_PAGE_SIZE: int = 25
    
    # File Configuration
    MAX_FILE_SIZE: int = 100 * 1024 * 1024  # 100MB
    ALLOWED_EXTENSIONS: Set[str] = {".csv", ".json", ".zip"}
    
    # Embedding Configuration
    CHUNK_SIZE: int = 512
    CHUNK_OVERLAP: int = 50
    
    class Config:
        env_file = ".env"
        case_sensitive = True

@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance"""
    return Settings()