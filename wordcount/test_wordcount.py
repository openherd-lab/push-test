import unittest

from wordcount import (
    analyze_text,
    count_lines,
    count_words,
    most_frequent_words,
    tokenize,
)


class TokenizeTests(unittest.TestCase):
    def test_lowercases_and_splits_on_punctuation(self):
        self.assertEqual(tokenize("Hello, WORLD! hello"), ["hello", "world", "hello"])

    def test_keeps_contractions_and_unicode(self):
        self.assertEqual(tokenize("Don't café naïve"), ["don't", "café", "naïve"])

    def test_ignores_punctuation_only_text(self):
        self.assertEqual(tokenize("... -- !!!"), [])

    def test_normalizes_decomposed_unicode(self):
        nfc = "café naïve"
        nfd = "cafe\u0301 nai\u0308ve"
        self.assertEqual(tokenize(nfd), ["café", "naïve"])
        self.assertEqual(tokenize(nfd), tokenize(nfc))
        self.assertEqual(count_words(nfd), 2)


class CountWordsTests(unittest.TestCase):
    def test_counts_words(self):
        self.assertEqual(count_words("one two three"), 3)

    def test_empty_text_has_no_words(self):
        self.assertEqual(count_words(""), 0)

    def test_whitespace_only_has_no_words(self):
        self.assertEqual(count_words("  \n\t  "), 0)

    def test_counts_words_with_punctuation(self):
        self.assertEqual(count_words("one, two; three."), 3)


class CountLinesTests(unittest.TestCase):
    def test_empty_text_has_no_lines(self):
        self.assertEqual(count_lines(""), 0)

    def test_single_line(self):
        self.assertEqual(count_lines("just one line"), 1)

    def test_trailing_newline_does_not_add_a_line(self):
        self.assertEqual(count_lines("one\ntwo\n"), 2)

    def test_blank_lines_count(self):
        self.assertEqual(count_lines("one\n\ntwo"), 3)


class MostFrequentWordsTests(unittest.TestCase):
    def test_ranks_by_count_then_alphabetically(self):
        text = "b b a c c a d"
        self.assertEqual(
            most_frequent_words(text),
            [("a", 2), ("b", 2), ("c", 2), ("d", 1)],
        )

    def test_respects_limit(self):
        text = "a a b b c"
        self.assertEqual(most_frequent_words(text, limit=2), [("a", 2), ("b", 2)])

    def test_limit_zero_returns_empty(self):
        self.assertEqual(most_frequent_words("a b", limit=0), [])

    def test_limit_none_returns_all(self):
        self.assertEqual(
            most_frequent_words("b a a", limit=None),
            [("a", 2), ("b", 1)],
        )

    def test_negative_limit_raises(self):
        with self.assertRaises(ValueError):
            most_frequent_words("a", limit=-1)

    def test_empty_text_returns_empty(self):
        self.assertEqual(most_frequent_words(""), [])


class AnalyzeTextTests(unittest.TestCase):
    def test_returns_summary(self):
        text = "The cat and the dog\nthe end"
        self.assertEqual(
            analyze_text(text, limit=2),
            {
                "words": 7,
                "lines": 2,
                "most_frequent": [("the", 3), ("and", 1)],
            },
        )


if __name__ == "__main__":
    unittest.main()
