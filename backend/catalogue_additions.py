"""Seed additions shared with the offline package. Never re-key existing records."""
import json
from pathlib import Path
import unicodedata


ADDITION_IDS = tuple(json.loads(
    (Path(__file__).resolve().parents[1] / 'database/seeds/exercise_additions.json').read_text()
))


def normalised_name(label):
    """Same ordered word key as the identity bundle, used only to avoid duplicates."""
    text = unicodedata.normalize('NFKD', label).lower()
    text = ''.join(c for c in text if not unicodedata.category(c).startswith('M'))
    return ' '.join(''.join(c if c.isalnum() else ' ' for c in text).split())
