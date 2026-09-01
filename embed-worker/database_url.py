"""Database URL compatibility helpers for the Python worker."""

from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


_FOREIGN_QUERY_PARAMETERS = {"uselibpqcompat"}


def normalize_database_url(value: str) -> str:
    """Remove client-specific URI flags that psycopg cannot parse."""
    raw = str(value or "").strip()
    if not raw:
        return ""

    parsed = urlsplit(raw)
    query = [
        (key, item)
        for key, item in parse_qsl(parsed.query, keep_blank_values=True)
        if key.lower() not in _FOREIGN_QUERY_PARAMETERS
    ]
    return urlunsplit((
        parsed.scheme,
        parsed.netloc,
        parsed.path,
        urlencode(query),
        parsed.fragment,
    ))
