from __future__ import annotations

import json
from typing import Any
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

__all__ = ["Memo", "MemoError"]


class MemoError(Exception):
    def __init__(self, status: int, message: str, field: str | None = None):
        super().__init__(message)
        self.status = status
        self.field = field


class Memo:
    def __init__(self, key: str, url: str = "https://memo.does.rest", timeout: float = 60):
        self._key = key
        self._url = url.rstrip("/")
        self._timeout = timeout
        self.facts = _Facts(self)
        self.topics = _Topics(self)

    def request(self, method: str, path: str, *, query: dict[str, Any] | None = None, body: dict[str, Any] | None = None) -> Any:
        chosen = {name: value for name, value in (query or {}).items() if value is not None}
        given = {name: value for name, value in (body or {}).items() if value is not None}
        request = Request(
            f"{self._url}/v1{path}{'?' + urlencode(chosen) if chosen else ''}",
            method=method,
            data=json.dumps(given).encode() if body is not None else None,
            headers={"Authorization": f"Bearer {self._key}", "Content-Type": "application/json"},
        )
        try:
            with urlopen(request, timeout=self._timeout) as response:
                return json.load(response)
        except HTTPError as error:
            raise _to_error(error) from None


def _to_error(error: HTTPError) -> MemoError:
    try:
        details = json.load(error)["error"]
    except (ValueError, KeyError):
        details = {}
    message = details.get("message", f"The server answered with status {error.code}.")
    return MemoError(error.code, message, details.get("field"))


class _Part:
    def __init__(self, client: Memo):
        self._request = client.request


class _Facts(_Part):
    def remember(self, text: str, *, topic: str | None = None, source: str | None = None, author: str | None = None, expires_in_days: int | None = None, replaces: str | None = None) -> dict[str, Any]:
        return self._request("POST", "/facts", body={"text": text, "topic": topic, "source": source, "author": author, "expiresInDays": expires_in_days, "replaces": replaces})

    def recall(self, query: str, *, topic: str | None = None, limit: int | None = None) -> list[dict[str, Any]]:
        return self._request("GET", "/recall", query={"query": query, "topic": topic, "limit": limit})["facts"]

    def learn(self, text: str, *, source: str | None = None, author: str | None = None) -> list[dict[str, Any]]:
        return self._request("POST", "/learn", body={"text": text, "source": source, "author": author})["facts"]

    def get(self, fact: str) -> dict[str, Any]:
        return self._request("GET", f"/facts/{quote(fact, safe='')}")

    def list(self, *, topic: str | None = None, past: bool | None = None, before: int | None = None, limit: int | None = None) -> list[dict[str, Any]]:
        return self._request("GET", "/facts", query={"topic": topic, "past": past, "before": before, "limit": limit})["facts"]

    def forget(self, fact: str) -> bool:
        return self._request("POST", f"/facts/{quote(fact, safe='')}/forget")["forgotten"]

    def restore(self, fact: str) -> dict[str, Any]:
        return self._request("POST", f"/facts/{quote(fact, safe='')}/restore")

    def erase(self, fact: str) -> bool:
        return self._request("DELETE", f"/facts/{quote(fact, safe='')}")["erased"]


class _Topics(_Part):
    def list(self) -> list[dict[str, Any]]:
        return self._request("GET", "/topics")["topics"]
