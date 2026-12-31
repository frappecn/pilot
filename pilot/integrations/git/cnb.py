"""Public CNB repositories, using the Git transport without a provider token."""

from __future__ import annotations

import re
import tempfile
import urllib.parse

from pilot.integrations.git.base import GitProviderError, normalize_to_https
from pilot.integrations.git.github import GitRemoteProvider


def parse_cnb_repository(repo_url: str) -> str:
    """A CNB repository slug, including nested groups."""
    try:
        parsed = urllib.parse.urlsplit(normalize_to_https(repo_url))
        if (
            parsed.scheme != "https"
            or parsed.netloc.lower() != "cnb.cool"
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError()
    except ValueError:
        raise GitProviderError("Enter a valid CNB repository URL.") from None
    path = parsed.path.rstrip("/").removesuffix(".git").removeprefix("/")
    parts = path.split("/")
    if len(parts) < 2 or any(not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", part) for part in parts):
        raise GitProviderError("Enter a valid CNB repository URL.")
    return path


class CnbProvider(GitRemoteProvider):
    name = "cnb"
    host = "cnb.cool"

    def validate(self) -> dict:
        raise GitProviderError("CNB access token connections are not supported.")

    def list_repos(self) -> list[dict]:
        raise GitProviderError("Enter the public CNB repository URL directly.")

    def auth_config(self, repo_url: str) -> dict[str, str]:
        return {}

    def fetch_raw_file(self, repo_url: str, path: str, ref: str = "HEAD") -> str:
        # Read only the requested branch and file, without checking out or executing code.
        url = f"https://{self.host}/{parse_cnb_repository(repo_url)}"
        with tempfile.TemporaryDirectory() as directory:
            branch = [] if ref == "HEAD" else [f"--branch={ref}"]
            self.run_git(
                url,
                "clone",
                "--quiet",
                "--bare",
                "--depth=1",
                "--filter=blob:none",
                "--single-branch",
                *branch,
                "--",
                url,
                directory,
            )
            return self.run_git(url, "-C", directory, "show", f"HEAD:{path}")