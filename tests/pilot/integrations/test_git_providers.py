"""Tests for pilot.integrations.git - credential storage and URL helpers."""

from __future__ import annotations

import stat
import subprocess
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from pilot.integrations.git import (
    GitCredentialStore,
    GitHubProvider,
    GitProviderError,
    parse_github_owner_repo,
    resolve_app_name_from_repo,
)
from pilot.integrations.git.base import GitAuthError


def test_github_provider_omits_auth_header_without_token() -> None:
    assert "Authorization" not in GitHubProvider(token="")._headers()


def test_github_provider_sends_auth_header_with_token() -> None:
    assert GitHubProvider(token="ghp_token")._headers()["Authorization"] == "Bearer ghp_token"


def _ls_remote(returncode: int = 0, stdout: str = "", stderr: str = "") -> subprocess.CompletedProcess:
    return subprocess.CompletedProcess(args=["git"], returncode=returncode, stdout=stdout, stderr=stderr)


def test_list_branches_returns_every_head_from_one_ls_remote() -> None:
    stdout = (
        "aaa\trefs/heads/develop\n"
        "bbb\trefs/heads/l10n_version-16-hotfix\n"
        "ccc\trefs/heads/mergify/bp/version-13-hotfix/pr-26107\n"
        "ddd\trefs/heads/version-16-hotfix\n"
    )
    with patch("pilot.integrations.git.github.subprocess.run", return_value=_ls_remote(stdout=stdout)) as run:
        branches = GitHubProvider(token="").list_branches("frappe/erpnext")
    assert branches == [
        "develop",
        "l10n_version-16-hotfix",
        "mergify/bp/version-13-hotfix/pr-26107",
        "version-16-hotfix",
    ]
    assert run.call_args.args[0][:3] == ["git", "ls-remote", "--heads"]


def test_list_branches_offers_the_token_as_a_scoped_header() -> None:
    with patch("pilot.integrations.git.github.subprocess.run", return_value=_ls_remote()) as run:
        GitHubProvider(token="ghp_token").list_branches("acme/private")
    env = run.call_args.kwargs["env"]
    values = [env[key] for key in env if key.startswith("GIT_CONFIG_VALUE_")]
    assert any(value.startswith("Authorization: Basic ") for value in values)
    assert "ghp_token" not in run.call_args.args[0]


def test_list_branches_maps_a_rejected_token_to_auth_error() -> None:
    failed = _ls_remote(
        returncode=128, stderr="fatal: Authentication failed for 'https://github.com/acme/private/'"
    )
    with (
        patch("pilot.integrations.git.github.subprocess.run", return_value=failed),
        pytest.raises(GitAuthError),
    ):
        GitHubProvider(token="ghp_expired").list_branches("acme/private")


def test_list_branches_wraps_other_git_failures() -> None:
    missing = _ls_remote(returncode=128, stderr="fatal: repository 'https://github.com/acme/gone/' not found")
    with (
        patch("pilot.integrations.git.github.subprocess.run", return_value=missing),
        pytest.raises(GitProviderError),
    ):
        GitHubProvider(token="").list_branches("acme/gone")


def test_list_branches_wraps_a_timeout() -> None:
    timeout = subprocess.TimeoutExpired(cmd=["git"], timeout=30)
    with (
        patch("pilot.integrations.git.github.subprocess.run", side_effect=timeout),
        pytest.raises(GitProviderError),
    ):
        GitHubProvider(token="").list_branches("acme/slow")


def test_list_branches_wraps_a_missing_git_executable() -> None:
    with (
        patch("pilot.integrations.git.github.subprocess.run", side_effect=FileNotFoundError),
        pytest.raises(GitProviderError, match="Git is required"),
    ):
        GitHubProvider(token="").list_branches("acme/repo")


def test_stored_token_travels_as_git_config_not_in_the_url(tmp_path: Path) -> None:
    """A token in the clone URL lands in argv (/proc) and in .git/config; a header
    scoped to the host does neither."""
    from pilot.integrations.git import auth_config_for
    from pilot.integrations.git.credentials import GitCredentialStore

    GitCredentialStore(tmp_path).save("github", "ghp_secret")
    config = auth_config_for(tmp_path, "https://github.com/frappe/erpnext")

    assert list(config) == ["http.https://github.com/.extraHeader"]
    assert config["http.https://github.com/.extraHeader"].startswith("Authorization: Basic ")
    assert "ghp_secret" not in str(config)


def test_stored_token_is_not_offered_to_a_lookalike_host(tmp_path: Path) -> None:
    from pilot.integrations.git import auth_config_for
    from pilot.integrations.git.credentials import GitCredentialStore

    GitCredentialStore(tmp_path).save("github", "ghp_secret")

    assert auth_config_for(tmp_path, "https://github.com.attacker.example/frappe/erpnext") == {}
    assert auth_config_for(tmp_path, "https://notgithub.com/frappe/erpnext") == {}


def test_git_env_disables_the_ext_transport() -> None:
    from pilot.internal.git import git_env

    env = git_env()

    settings = {
        env[f"GIT_CONFIG_KEY_{index}"]: env[f"GIT_CONFIG_VALUE_{index}"]
        for index in range(int(env["GIT_CONFIG_COUNT"]))
    }
    assert settings["protocol.ext.allow"] == "never"


def test_git_env_resets_inherited_headers_before_its_own() -> None:
    """A CI checkout's .git/config holds an Authorization header too; GitHub refuses two with HTTP 400."""
    from pilot.internal.git import git_env

    key = "http.https://github.com/.extraHeader"
    env = git_env({key: "Authorization: Basic abc"})

    entries = [
        (env[f"GIT_CONFIG_KEY_{index}"], env[f"GIT_CONFIG_VALUE_{index}"])
        for index in range(int(env["GIT_CONFIG_COUNT"]))
    ]
    assert entries[-2:] == [(key, ""), (key, "Authorization: Basic abc")]


def test_credential_store_round_trip(tmp_path: Path) -> None:
    store = GitCredentialStore(tmp_path)
    assert store.load() is None

    record = store.save("github", "ghp_token", username="octocat")
    assert record["username"] == "octocat"
    assert store.load() == record


def test_credential_store_keeps_token_file_private(tmp_path: Path) -> None:
    store = GitCredentialStore(tmp_path)
    store.save("github", "ghp_token")
    assert stat.S_IMODE(store.path.stat().st_mode) == 0o600

    store.path.chmod(0o644)
    store.mark_invalid()
    assert stat.S_IMODE(store.path.stat().st_mode) == 0o600


def test_credential_store_save_keeps_username_when_omitted(tmp_path: Path) -> None:
    store = GitCredentialStore(tmp_path)
    store.save("github", "ghp_token", username="octocat")
    updated = store.save("github", "ghp_token_new")
    assert updated["username"] == "octocat"


def test_credential_store_mark_invalid_and_valid(tmp_path: Path) -> None:
    store = GitCredentialStore(tmp_path)
    store.save("github", "ghp_token")
    store.mark_invalid()
    assert store.load()["is_token_valid"] is False
    store.mark_valid()
    assert store.load()["is_token_valid"] is True


@pytest.mark.parametrize(
    "url,expected",
    [
        ("https://github.com/frappe/frappe", ("frappe", "frappe")),
        ("https://github.com/frappe/frappe.git", ("frappe", "frappe")),
        ("https://github.com/frappe/frappe/", ("frappe", "frappe")),
    ],
)
def test_parse_github_owner_repo(url: str, expected: tuple[str, str]) -> None:
    assert parse_github_owner_repo(url) == expected


@pytest.mark.parametrize(
    "url",
    [
        "not-a-url",
        "https://evil.example.com/frappe/frappe",
        "https://github.com/frappe/..%2f..%2fuser",
        "https://github.com/frappe/repo?x=1",
    ],
)
def test_parse_github_owner_repo_rejects_anything_but_a_github_owner_repo(url: str) -> None:
    with pytest.raises(GitProviderError):
        parse_github_owner_repo(url)


def test_resolve_app_name_requires_hooks_file(tmp_path: Path) -> None:
    provider = MagicMock()
    provider.fetch_raw_file.side_effect = [
        '[project]\nname = "myapp"\n',
        GitProviderError("myapp/hooks.py not found in repository."),
    ]
    with (
        patch("pilot.integrations.git.provider_for_repo", return_value=provider),
        pytest.raises(GitProviderError, match="doesn't look like a Frappe app"),
    ):
        resolve_app_name_from_repo(tmp_path, "https://github.com/acme/myapp")


def test_resolve_app_name_refuses_a_name_that_is_a_path(tmp_path: Path) -> None:
    provider = MagicMock()
    provider.fetch_raw_file.return_value = '[project]\nname = "../../other/repo/main"\n'
    with (
        patch("pilot.integrations.git.provider_for_repo", return_value=provider),
        pytest.raises(GitProviderError, match="must start with a letter"),
    ):
        resolve_app_name_from_repo(tmp_path, "https://github.com/acme/myapp")
    provider.fetch_raw_file.assert_called_once()


def test_resolve_app_name_succeeds_with_hooks_file(tmp_path: Path) -> None:
    provider = MagicMock()
    provider.fetch_raw_file.side_effect = [
        '[project]\nname = "myapp"\ndescription = "A demo app"\n',
        "app_name = 'myapp'\n",
    ]
    with patch("pilot.integrations.git.provider_for_repo", return_value=provider):
        resolved = resolve_app_name_from_repo(tmp_path, "https://github.com/acme/myapp")
    assert resolved == {"name": "myapp", "description": "A demo app", "commit": None}


def test_resolve_app_name_defaults_description_when_missing(tmp_path: Path) -> None:
    provider = MagicMock()
    provider.fetch_raw_file.side_effect = [
        '[project]\nname = "myapp"\n',
        "app_name = 'myapp'\n",
    ]
    with patch("pilot.integrations.git.provider_for_repo", return_value=provider):
        resolved = resolve_app_name_from_repo(tmp_path, "https://github.com/acme/myapp")
    assert resolved == {"name": "myapp", "description": "", "commit": None}


def _fake_git(heads: str = "", log: str = "", symref: str = ""):
    """A subprocess.run stand-in that answers the git commands the provider runs."""

    def run(args: list[str], **kwargs) -> subprocess.CompletedProcess:
        if "--symref" in args:
            return _ls_remote(stdout=symref)
        if "ls-remote" in args:
            return _ls_remote(stdout=heads)
        return _ls_remote(stdout=log)

    return run


def test_github_get_branch_commit_reads_sha_and_subject_through_git() -> None:
    fake = _fake_git(heads="abc1234def\trefs/heads/feature/x\n", log="abc1234def fix: thing\n")
    with patch("pilot.integrations.git.github.subprocess.run", side_effect=fake) as run:
        commit = GitHubProvider(token="").get_branch_commit("acme/myapp", "feature/x")

    assert commit == {"sha": "abc1234def", "message": "fix: thing"}
    commands = [call.args[0] for call in run.call_args_list]
    assert commands[0] == [
        "git",
        "ls-remote",
        "--heads",
        "https://github.com/acme/myapp",
        "refs/heads/feature/x",
    ]
    assert {"clone", "--filter=tree:0", "--branch", "feature/x"} <= set(commands[1])


def test_github_get_branch_commit_is_none_for_missing_branch() -> None:
    with patch("pilot.integrations.git.github.subprocess.run", side_effect=_fake_git()) as run:
        assert GitHubProvider(token="").get_branch_commit("acme/myapp", "nope") is None
    run.assert_called_once()


def test_github_get_branch_commit_raises_when_git_fails() -> None:
    failed = _ls_remote(returncode=128, stderr="fatal: unable to access")
    with (
        patch("pilot.integrations.git.github.subprocess.run", return_value=failed),
        pytest.raises(GitProviderError),
    ):
        GitHubProvider(token="").get_branch_commit("acme/myapp", "main")


@pytest.mark.parametrize(
    ("symref", "expected"),
    [("ref: refs/heads/develop\tHEAD\nabc\tHEAD\n", "develop"), ("abc\tHEAD\n", "")],
)
def test_github_get_default_branch_reads_the_head_symref(symref: str, expected: str) -> None:
    with patch("pilot.integrations.git.github.subprocess.run", side_effect=_fake_git(symref=symref)):
        assert GitHubProvider(token="").get_default_branch("acme/myapp") == expected


def test_a_git_failure_names_what_git_said() -> None:
    failed = _ls_remote(
        returncode=128, stderr="remote: Repository not found.\nfatal: unable to access 'x': 403\n"
    )
    with (
        patch("pilot.integrations.git.github.subprocess.run", return_value=failed),
        pytest.raises(GitProviderError, match="fatal: unable to access 'x': 403"),
    ):
        GitHubProvider(token="").list_branches("acme/gone")


def test_list_repos_passes_the_owner_avatar_through() -> None:
    repository = {"owner": {"avatar_url": "avatar.png"}}
    with patch.object(GitHubProvider, "_get_json", return_value=([repository], None)):
        assert GitHubProvider(token="").list_repos()[0]["owner_avatar_url"] == "avatar.png"


@pytest.mark.parametrize(
    "url",
    [
        "https://cnb.cool/group/subgroup/app",
        "https://cnb.cool/group/subgroup/app.git/",
        "git@cnb.cool:group/subgroup/app.git",
        "ssh://git@cnb.cool/group/subgroup/app.git",
    ],
)
def test_cnb_repository_names(url: str) -> None:
    from pilot.integrations.git import provider_for_repo, repository_name

    assert provider_for_repo(url).name == "cnb"
    assert repository_name(url) == "group/subgroup/app"


@pytest.mark.parametrize(
    "url",
    [
        "https://cnb.cool.attacker.example/group/repo",
        "https://cnb.cool/group/repo/../bad",
        "https://cnb.cool/group/%2e%2e/repo",
        "https://cnb.cool/group/repo?x=1",
        "https://cnb.cool/group/repo#branch",
        "https://user:token@cnb.cool/group/repo",
        "https://cnb.cool/group",
        "https://cnb.cool:1234/group/repo",
    ],
)
def test_cnb_rejects_invalid_repositories(url: str) -> None:
    from pilot.integrations.git import provider_for_repo

    assert provider_for_repo(url) is None


def test_cnb_app_resolution_and_git_auth_isolation(tmp_path: Path) -> None:
    from pilot.integrations.git import auth_config_for
    from pilot.integrations.git.cnb import CnbProvider

    url = "https://cnb.cool/group/subgroup/app"
    GitCredentialStore(tmp_path).save("github", "ghp_secret")
    with (
        patch.object(CnbProvider, "get_branch_commit", return_value={"sha": "abc", "message": "subject"}) as commit,
        patch.object(CnbProvider, "fetch_raw_file", side_effect=['[project]\nname = "myapp"\n', "hooks"]) as raw,
    ):
        assert resolve_app_name_from_repo(tmp_path, url, "develop") == {
            "name": "myapp", "description": "", "commit": {"sha": "abc", "message": "subject"},
        }
    commit.assert_called_once_with("group/subgroup/app", "develop")
    assert [call.args[1] for call in raw.call_args_list] == ["pyproject.toml", "myapp/hooks.py"]
    assert auth_config_for(tmp_path, url) == {}


def test_cnb_fetch_uses_bare_clone_and_reads_only_the_requested_file() -> None:
    from pilot.integrations.git.cnb import CnbProvider

    provider = CnbProvider()
    url = "https://cnb.cool/group/subgroup/app"
    with patch.object(provider, "run_git", side_effect=["", "project metadata"]) as git:
        assert provider.fetch_raw_file(url, "pyproject.toml", "feature/x") == "project metadata"
    clone, show = [call.args for call in git.call_args_list]
    assert clone[:3] == (url, "clone", "--quiet")
    assert "--bare" in clone and "--branch=feature/x" in clone
    assert show[-2:] == ("show", "HEAD:pyproject.toml")