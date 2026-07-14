from datetime import datetime, timezone


def ensure_aware(value: datetime | None) -> datetime | None:
    """Treat a naive datetime as UTC. pymongo returns naive datetimes, so this
    lets us safely compare stored values against timezone-aware ones."""
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def to_iso_utc(value: datetime | None) -> str | None:
    """Serialize a datetime to an ISO-8601 string with an explicit UTC offset.

    MongoDB stores datetimes in UTC, but pymongo returns them *naive* (no
    tzinfo) by default. A naive isoformat string has no offset, so browsers
    parse it as local time and skip the UTC->local conversion. Coercing to
    aware UTC here guarantees the "+00:00" offset is always present, so the
    client (`new Date(iso)`) converts it to the viewer's timezone correctly.
    """
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat()
