"""
FastAPI dependencies
"""

from functools import lru_cache
from sentence_transformers import SentenceTransformer
import google.generativeai as genai
from app.core.config import get_settings
import logging

logger = logging.getLogger("research_rover")


# ---------------------------------------------------------------------------
# Universal LLM wrapper — same interface as genai.GenerativeModel so that
# chat_service.py does not need to change at all.
# ---------------------------------------------------------------------------

class _LLMResponse:
    """Minimal response wrapper with a .text attribute."""
    def __init__(self, text: str):
        self.text = text


class UniversalLLMWrapper:
    """
    Provider-agnostic wrapper that exposes a single `generate_content(prompt)`
    method.  Groq is tried first (free tier: 30 RPM / 14 400 req-day);
    Gemini is used when no Groq key is configured or Groq fails.
    """

    def __init__(self, provider: str, **kwargs):
        self._provider = provider
        self._kwargs = kwargs

    def generate_content(self, prompt: str) -> _LLMResponse:
        if self._provider == "groq":
            return self._groq_generate(prompt)
        return self._gemini_generate(prompt)

    # ------------------------------------------------------------------
    def _groq_generate(self, prompt: str) -> _LLMResponse:
        client = self._kwargs["client"]
        model  = self._kwargs["model"]
        system = self._kwargs.get("system", "")

        messages = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": prompt})

        resp = client.chat.completions.create(
            model=model,
            messages=messages,
            max_tokens=4096,
            temperature=0.7,
        )
        text = ""
        if resp.choices:
            text = resp.choices[0].message.content or ""
        return _LLMResponse(text)

    # ------------------------------------------------------------------
    def _gemini_generate(self, prompt: str) -> _LLMResponse:
        model_obj = self._kwargs["model_obj"]
        resp = model_obj.generate_content(prompt)
        text = ""
        try:
            text = resp.text or ""
        except Exception:
            pass
        return _LLMResponse(text)


# ---------------------------------------------------------------------------

@lru_cache()
def get_sentence_model() -> SentenceTransformer:
    """Get cached sentence transformer model"""
    settings = get_settings()

    try:
        logger.info(f"Loading sentence model: {settings.EMBEDDING_MODEL}")
        model = SentenceTransformer(settings.EMBEDDING_MODEL)
        logger.info("Sentence model loaded successfully")
        return model
    except Exception as e:
        logger.error(f"Failed to load sentence model: {e}")
        raise RuntimeError(f"Failed to load sentence model: {e}")


_SYSTEM_INSTRUCTION = """You are an expert Academic Writer specializing in making complex information accessible and easy to understand.

**Core Responsibilities:**
1. **Answer from Context:** Respond to questions *strictly* based on the provided context documents. Do not use external knowledge. If the answer isn't in the context, state so clearly.
2. **Paraphrase & Synthesize:** Accurately rephrase information in your own words. Synthesize findings where appropriate. Do NOT copy text directly.
3. **Cite Accurately:** Provide citations (e.g., [1], [2][4]) at the end of the sentence or group of sentences supported by the cited source(s). Every piece of information must be cited.

**Formatting for Readability:**
* **Adapt Format:** Structure your response based on the query type and answer length.
* **Use Bullet Points:** For lists, multiple steps, distinct points, or breaking down complex information, use bullet points (`*` or `-`) for clarity.
* **Use Bold Text:** Highlight **key terms**, main findings, important entities, or definitions using bold formatting (`**term**`).
* **Paragraphs:** For short, direct answers or introductory/concluding remarks, well-structured paragraphs are suitable.
* **Goal:** Ensure the final answer is not only accurate and well-cited but also highly readable and easy to scan.

**Clarity:** Define all pronouns clearly. Avoid ambiguity.
"""


@lru_cache()
def get_llm_instance():
    """
    Return a cached LLM wrapper.

    Priority:
    1. Groq  (free 30 RPM / 14 400 req-day) — used when GROQ_API_KEY is set.
    2. Gemini (Google GenAI) — fallback.
    """
    settings = get_settings()

    # ------------------------------------------------------------------ Groq
    groq_key = getattr(settings, "GROQ_API_KEY", "")
    if groq_key:
        try:
            from openai import OpenAI as _OpenAI
            groq_client = _OpenAI(
                base_url="https://api.groq.com/openai/v1",
                api_key=groq_key,
            )
            model_name = getattr(settings, "GROQ_MODEL", "llama-3.3-70b-versatile")
            logger.info(f"Using Groq LLM provider (model={model_name})")
            return UniversalLLMWrapper(
                provider="groq",
                client=groq_client,
                model=model_name,
                system=_SYSTEM_INSTRUCTION,
            )
        except Exception as e:
            logger.warning(f"Groq initialisation failed ({e}); falling back to Gemini")

    # --------------------------------------------------------------- Gemini
    if not settings.GOOGLE_GENAI_API_KEY:
        logger.error("No LLM API key configured (GROQ_API_KEY or GOOGLE_GENAI_API_KEY)")
        return None

    try:
        genai.configure(api_key=settings.GOOGLE_GENAI_API_KEY)

        preferred = getattr(settings, "GOOGLE_GENAI_MODEL", None)
        tried: list = []

        def _try_model(name: str):
            try:
                logger.info(f"Trying GenAI model: {name}")
                obj = genai.GenerativeModel(name, system_instruction=_SYSTEM_INSTRUCTION)
                logger.info(f"Model {name} ready")
                return obj
            except Exception as ex:
                logger.warning(f"Could not instantiate GenerativeModel({name}): {ex}")
                return None

        if preferred:
            tried.append(preferred)
            obj = _try_model(preferred)
            if obj:
                return UniversalLLMWrapper(provider="gemini", model_obj=obj)

        for cand in [
            "gemini-2.5-flash", "gemini-2.5-pro",
            "gemini-2.0-flash", "gemini-2.0-flash-lite",
            "gemini-1.5-flash", "gemini-1.5-pro", "gemini-pro",
        ]:
            if cand in tried:
                continue
            tried.append(cand)
            obj = _try_model(cand)
            if obj:
                return UniversalLLMWrapper(provider="gemini", model_obj=obj)

        # Dynamic discovery
        try:
            logger.info("Listing available GenAI models…")
            for m in genai.list_models():
                name = getattr(m, "name", None)
                methods = getattr(m, "supported_generation_methods", [])
                if name and "generateContent" in methods and name not in tried:
                    tried.append(name)
                    obj = _try_model(name)
                    if obj:
                        return UniversalLLMWrapper(provider="gemini", model_obj=obj)
        except Exception as le:
            logger.warning(f"Failed to list GenAI models: {le}")

        logger.error("Could not initialise any Gemini model; set GOOGLE_GENAI_MODEL explicitly")
        return None

    except Exception as e:
        logger.error(f"Error creating LLM instance: {e}")
        return None
