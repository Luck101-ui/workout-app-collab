"""Versioned target catalogue for the future exercise attributor; no runtime writes."""
from .catalogue import load_catalogue, validate_catalogue
from .proposals import load_proposals, proposal_roles

__all__ = ['load_catalogue', 'validate_catalogue', 'load_proposals', 'proposal_roles']
