import re

_WORD_CHAR = re.compile(r"[A-Za-z0-9]")
_SENTENCE_END = re.compile(r"[.!?][\"']?(?=\s|$)")


def _is_word_char(char: str) -> bool:
    return bool(_WORD_CHAR.match(char))


def _snap_start_to_word_boundary(text: str, index: int) -> int:
    """Move a window start so it never begins in the middle of a word."""
    length = len(text)
    if index <= 0:
        return 0
    if index >= length:
        return length
    if text[index].isspace():
        while index < length and text[index].isspace():
            index += 1
        return index
    if _is_word_char(text[index]) and _is_word_char(text[index - 1]):
        while index > 0 and _is_word_char(text[index - 1]):
            index -= 1
    return index


def _snap_end_to_boundary(text: str, start: int, max_chars: int, overlap: int) -> int:
    """Prefer paragraph, then sentence, then word boundaries within the window."""
    length = len(text)
    hard_end = min(start + max_chars, length)
    if hard_end >= length or (length - hard_end) <= overlap:
        return length

    window = text[start:hard_end]
    min_keep = max(1, max_chars // 3)

    para_break = window.rfind("\n\n")
    if para_break >= min_keep:
        return start + para_break

    sentence_ends = [
        match.end()
        for match in _SENTENCE_END.finditer(window)
        if match.end() >= max_chars // 2
    ]
    if sentence_ends:
        return start + sentence_ends[-1]

    whitespace_ends = [
        idx for idx, char in enumerate(window) if char.isspace() and idx >= min_keep
    ]
    if whitespace_ends:
        return start + whitespace_ends[-1]

    while hard_end > start and hard_end < length and _is_word_char(text[hard_end - 1]) and _is_word_char(text[hard_end]):
        hard_end -= 1
    return hard_end


def _advance_start(text: str, start: int, end: int, overlap: int) -> int:
    raw_next = max(end - overlap, start + 1)
    next_start = _snap_start_to_word_boundary(text, raw_next)
    if next_start <= start:
        next_start = _snap_start_to_word_boundary(text, start + 1)
    if next_start <= start:
        next_start = min(len(text), end if end > start else start + 1)
    return next_start


def split_text_into_chunks(text: str, max_chars: int = 450, overlap: int = 60) -> list[str]:
    """Split policy text into overlapping paragraph-aware chunks for retrieval."""
    cleaned = re.sub(r"\r\n?", "\n", text).strip()
    if not cleaned:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n{2,}", cleaned) if p.strip()]
    chunks: list[str] = []

    for para in paragraphs:
        if len(para) <= max_chars:
            chunks.append(para)
            continue

        start = 0
        while start < len(para):
            end = _snap_end_to_boundary(para, start, max_chars, overlap)
            if end <= start:
                end = min(start + max_chars, len(para))
            piece = para[start:end].strip()
            if piece:
                chunks.append(piece)
            if end >= len(para):
                break
            start = _advance_start(para, start, end, overlap)

    return chunks
