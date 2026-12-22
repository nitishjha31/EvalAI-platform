"""Fetch a public GitHub repository as a zip archive (no token required)."""
import re
import urllib.error
import urllib.request
from typing import Optional

MAX_REPO_BYTES = 15 * 1024 * 1024
_URL_RE = re.compile(r"^https?://(www\.)?github\.com/([\w.-]+)/([\w.-]+?)(?:\.git)?(?:/tree/([\w./-]+))?/?$")


def parse_repo_url(url: str) -> Optional[tuple[str, str, Optional[str]]]:
    m = _URL_RE.match(url.strip())
    if not m:
        return None
    return m.group(2), m.group(3), m.group(4)


def download_repo_zip(url: str) -> bytes:
    parsed = parse_repo_url(url)
    if not parsed:
        raise ValueError("Not a valid GitHub repository URL")
    owner, repo, branch = parsed
    ref = f"refs/heads/{branch}" if branch else "HEAD"
    archive = f"https://github.com/{owner}/{repo}/archive/{ref}.zip"
    req = urllib.request.Request(archive, headers={"User-Agent": "EvalAI/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = resp.read(MAX_REPO_BYTES + 1)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            raise ValueError("Repository not found or not public") from exc
        raise ValueError(f"GitHub returned HTTP {exc.code}") from exc
    except urllib.error.URLError as exc:
        raise ValueError(f"Could not reach GitHub: {exc.reason}") from exc
    if len(data) > MAX_REPO_BYTES:
        raise ValueError("Repository is larger than 15 MB")
    return data
