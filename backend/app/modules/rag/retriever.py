import math
import re
from dataclasses import dataclass
from typing import Optional

from sqlalchemy.orm import Session, joinedload

from app.db.models import PolicyChunk, PolicyDocument, Service
from app.modules.policies import policy_source_label, policy_title
from app.modules.rag.gemini_client import embed_text_with_gemini
from app.modules.support.catalogue import SERVICES

STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "campus", "can", "do", "does",
    "for", "from", "how", "i", "if", "in", "is", "it", "me", "my", "of",
    "on", "or", "please", "should", "tell", "that", "the", "this", "to",
    "was", "what", "when", "where", "which", "who", "will", "with", "you", "your",
}

SYNONYM_MAP = {
    "fee": {"fees", "tuition", "payment", "dues"},
    "fees": {"fee", "tuition", "payment", "dues"},
    "income": {"salary", "earnings", "family", "declaration"},
    "document": {"documents", "evidence", "upload", "file", "files", "proof"},
    "documents": {"document", "evidence", "upload", "file", "files", "proof"},
    "deadline": {"deadlines", "date", "last", "due"},
    "grant": {"relief", "assistance", "support", "scheme", "financial"},
    "relief": {"grant", "assistance", "support", "scheme", "financial"},
    "extension": {"delay", "postpone", "more", "time", "days"},
    "resubmit": {"resubmission", "needs_information", "missing", "upload"},
    "help": {"support", "welfare", "contact", "desk"},
    "eligible": {"eligibility", "enrolled"},
    "counseling": {"counselling"},
}

# Body counts more than the document title so section-specific chunks can rank above
# siblings that only share the scheme name in the title.
TITLE_WEIGHT = 0.25
BODY_WEIGHT = 0.75
HEADING_WEIGHT = 0.35
RETRIEVAL_THRESHOLD = 0.22


def _tokenize(text: str) -> set[str]:
    filtered = _query_terms(text)
    expanded = set(filtered)
    for tok in filtered:
        expanded.update(SYNONYM_MAP.get(tok, set()))
    return expanded


def _phrase(text: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", text.lower()))


def _query_terms(text: str) -> set[str]:
    return {word for word in _phrase(text).split() if word not in STOP_WORDS and len(word) > 1}


def _scope_query(query: str, scheme_names: list[str]) -> tuple[str, set[str], set[str]]:
    terms = f" {_phrase(query)} "
    all_schemes = set()
    requested = set()
    for name in sorted(map(_phrase, scheme_names), key=len, reverse=True):
        alias = name.removeprefix("campuscare ")
        if not alias:
            continue
        all_schemes.add(alias)
        for phrase in (name, alias) if name != alias else (name,):
            padded = f" {phrase} "
            if padded in terms:
                requested.add(alias)
                terms = terms.replace(padded, " ")
    return terms.strip(), requested, all_schemes


def _heading_text(chunk_text: str) -> str:
    """Use labelled section titles (text before ':') so headings count in matching."""
    first_line = chunk_text.split("\n", 1)[0].strip()
    if ":" not in first_line:
        return ""
    heading = first_line.split(":", 1)[0].strip()
    if not heading or len(heading) > 80:
        return ""
    if heading[0].islower():
        return ""
    return heading


def _lexical_score(query_tokens: set[str], text_tokens: set[str]) -> float:
    # Do not cap at 1.0 before ranking; stronger overlaps must still sort higher.
    return len(query_tokens & text_tokens) / max(1.0, math.sqrt(len(query_tokens) * 3.0))


def _policy_score(
    query_tokens: set[str], body: set[str], title: set[str], heading: set[str]
) -> float:
    body_score = _lexical_score(query_tokens, body)
    title_score = _lexical_score(query_tokens, title)
    heading_score = _lexical_score(query_tokens, heading)
    return BODY_WEIGHT * body_score + TITLE_WEIGHT * title_score + HEADING_WEIGHT * heading_score


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (norm_a * norm_b)))


@dataclass
class RetrievedChunk:
    chunk_id: str
    document_id: str
    document_title: str
    source_name: str
    version_label: str
    chunk_text: str
    score: float
    chunk_index: int = 0


def retrieve_approved_chunks(db: Session, query: str, top_k: int = 4) -> list[RetrievedChunk]:
    """Retrieve relevant chunks strictly from approved policy documents."""
    rows = (
        db.query(PolicyChunk)
        .join(PolicyDocument, PolicyChunk.policy_document_id == PolicyDocument.id)
        .options(joinedload(PolicyChunk.document))
        .filter(PolicyDocument.approved == True)  # noqa: E712
        .all()
    )
    if not rows:
        return []

    query_tokens = _tokenize(query)
    if not query_tokens:
        return []

    # Scheme names select the relevant policies. Rank those passages by the
    # actual question so an overview cannot outrank a specific answer just
    # because it repeats the name.
    scheme_names = [name for (name,) in db.query(Service.name).all()]
    scheme_names.extend(service.name for service in SERVICES.values())
    topic, requested_schemes, all_schemes = _scope_query(query, scheme_names)
    topic_tokens = _tokenize(topic) if requested_schemes and len(_query_terms(topic)) > 1 else set()
    # A shared word like "hostel" is weak evidence for a longer question about an unnamed service.
    require_multiple_matches = not requested_schemes and len(_query_terms(query)) >= 3

    query_embedding: Optional[list[float]] = None
    if any(r.embedding_json for r in rows):
        query_embedding = embed_text_with_gemini(query)

    scored: list[RetrievedChunk] = []
    for chunk in rows:
        doc = chunk.document
        if requested_schemes:
            title = f" {_phrase(doc.title)} "
            document_schemes = {scheme for scheme in all_schemes if f" {scheme} " in title}
            if document_schemes and document_schemes.isdisjoint(requested_schemes):
                continue
        body_tokens = _tokenize(chunk.chunk_text)
        title_tokens = _tokenize(doc.title)
        if require_multiple_matches and len(query_tokens & (body_tokens | title_tokens)) < 2:
            continue
        heading_tokens = _tokenize(_heading_text(chunk.chunk_text)) - title_tokens

        lexical_score = _policy_score(query_tokens, body_tokens, title_tokens, heading_tokens)
        if lexical_score == 0:
            continue
        if topic_tokens:
            topic_score = _policy_score(topic_tokens, body_tokens, title_tokens, heading_tokens)
            if topic_score < RETRIEVAL_THRESHOLD:
                continue
            lexical_score = 0.3 * lexical_score + 0.7 * topic_score

        vector_score = 0.0
        if query_embedding and chunk.embedding_json:
            vector_score = _cosine_similarity(query_embedding, chunk.embedding_json)

        combined = (
            (0.65 * vector_score + 0.35 * lexical_score)
            if (query_embedding and chunk.embedding_json)
            else lexical_score
        )
        if combined >= RETRIEVAL_THRESHOLD:
            scored.append(
                RetrievedChunk(
                    chunk_id=chunk.id,
                    document_id=doc.id,
                    document_title=policy_title(doc.title),
                    source_name=policy_source_label(doc.source_name),
                    version_label=doc.version_label,
                    chunk_text=chunk.chunk_text,
                    score=combined,
                    chunk_index=chunk.chunk_index,
                )
            )

    scored.sort(
        key=lambda item: (-item.score, item.document_id, item.chunk_index, item.chunk_id)
    )
    return scored[:top_k]
