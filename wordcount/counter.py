import re
import unicodedata
from collections import Counter

WORD_RE = re.compile(r"[^\W_]+(?:['’][^\W_]+)*", re.UNICODE)


def tokenize(text):
    normalized = unicodedata.normalize("NFC", text).lower()
    return WORD_RE.findall(normalized)


def count_words(text):
    return len(tokenize(text))


def count_lines(text):
    return len(text.splitlines())


def most_frequent_words(text, limit=10):
    if limit is not None and limit < 0:
        raise ValueError("limit must be non-negative or None")
    counts = Counter(tokenize(text))
    ranked = sorted(counts.items(), key=lambda item: (-item[1], item[0]))
    if limit is None:
        return ranked
    return ranked[:limit]


def analyze_text(text, limit=10):
    return {
        "words": count_words(text),
        "lines": count_lines(text),
        "most_frequent": most_frequent_words(text, limit=limit),
    }
