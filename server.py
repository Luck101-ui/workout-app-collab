"""Compatibility entry for local browser tests."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent / "backend"))
from backend.server import *
if __name__ == "__main__":
    main()
