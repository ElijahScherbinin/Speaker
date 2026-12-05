import re

CYRILLIC_RANGE_START = 0x0430
CYRILLIC_RANGE_END = 0x044F
CYRILLIC_IO_LETTER_CODE = 0x0451
CYRILLIC_LETTER_CLASS = (
    "["
    + chr(CYRILLIC_RANGE_START)
    + "-"
    + chr(CYRILLIC_RANGE_END)
    + chr(CYRILLIC_IO_LETTER_CODE)
    + "]"
)
CYRILLIC_LETTER_PATTERN = re.compile(CYRILLIC_LETTER_CLASS)
LATIN_LETTER_PATTERN = re.compile("[a-z]")


def is_cyrillic_dominant_text(text: str) -> bool:
    lowered_text = text.lower()
    cyrillic_letter_count = len(CYRILLIC_LETTER_PATTERN.findall(lowered_text))
    latin_letter_count = len(LATIN_LETTER_PATTERN.findall(lowered_text))
    return cyrillic_letter_count > 0 and cyrillic_letter_count > latin_letter_count
