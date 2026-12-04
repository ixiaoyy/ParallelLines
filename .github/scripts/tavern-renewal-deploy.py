"""One reviewed role-renewal release; does not invoke a model or renew a room."""
import ast
import gzip
import hashlib
from ipaddress import IPv4Address
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess as sp
import sys
import tarfile
import tempfile
import time

OLD, NEW = "v0.13.2-pkce.16-loginfix.4", "v0.13.2-pkce.16-loginfix.6"
API = "pl-official-candidate-20261030-newapi-1"
SYNAPSE = "parallellines-entertainment-synapse-1"
ELEMENT = "parallellines-entertainment-element-1"
STATUS = "https://api.pingxingxian.space/api/status"
SITE = "https://tavern.pingxingxian.space"
MATRIX = "https://matrix.pingxingxian.space"
DISPATCH = Path("/data/deployment/parallellines-account-projection-v1/dispatch")
MODULE = Path("/data/services/parallellines-entertainment/data/synapse/tavern_flux.py")
OVERRIDE = Path("/data/deployment/parallellines-newapi-tavern-diagnostics-20261203/newapi-tavern-renewal.override.yaml")


def run(*args, capture=False, data=None, timeout=180):
    return sp.run([str(x) for x in args], input=data, check=True, timeout=timeout,
                  stdout=sp.PIPE if capture else None).stdout


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def http(url, output=None):
    args = ("curl", "--fail", "--silent", "--show-error", "--location", "--proto", "=https",
            "--proto-redir", "=https", "--connect-timeout", "10", "--max-time", "120")
    if output:
        run(*args, "--output", output, url)
        return None
    return run(*args, url, capture=True, timeout=125)


def inspect(container):
    return json.loads(run("docker", "inspect", container, capture=True))[0]


def version():
    return json.loads(http(STATUS))["data"]["version"]


def retry(check, description):
    for _ in range(30):
        try:
            if check():
                return
        except (sp.SubprocessError, ValueError, KeyError):
            pass
        time.sleep(3)
    raise RuntimeError(description)


def atomic(path, data, previous=None):
    if previous is None:
        require(not path.is_symlink(), "unsafe override file")
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(data)
        name = tmp.name
    try:
        if previous is not None:
            os.chmod(name, stat.S_IMODE(previous.st_mode))
            os.chown(name, previous.st_uid, previous.st_gid)
        os.replace(name, path)
    finally:
        if os.path.exists(name):
            os.unlink(name)


def with_version(data):
    text = data.decode()
    require(OLD in text, "unrecognized projection allowlist")
    if NEW in text:
        return data  # exact version staged by an earlier, failed container activation
    last = "v0.13.2-pkce.16-loginfix.4"
    found = [line for line in text.splitlines() if OLD in line and last in line]
    require(len(found) == 1, "projection allowlist occurs unexpectedly")
    line = found[0]
    match = re.search(r"""(['"])(parallellines-newapi:)?""" + re.escape(last) + r"\1", line)
    require(match is not None, "unrecognized projection allowlist quoting")
    end = match.end()
    before = line[:match.start()]
    tail = line[end:].lstrip()
    require(tail.startswith((",", "]", "}", ")")) and
            re.search(r"""(['"])(?:parallellines-newapi:)?""" + re.escape("v0.13.2-pkce.16-loginfix.3") + r"\1\s*,", before),
            "unrecognized projection allowlist structure")
    quote = match.group(1)
    changed = line[:end] + ", " + quote + (match.group(2) or "") + NEW + quote + line[end:]
    return text.replace(line, changed, 1).encode()


def finish_static(work, elem):
    """Resume only the public frontend after the backend and route are active."""
    require(elem["State"]["Running"], "Element is not running")
    result = run("curl", "-sS", "--max-time", "8", "-H", "Origin: " + SITE,
                 "-H", "Content-Type: application/json", "-d", "{}",
                 MATRIX + "/_synapse/client/tavern-flux/v1/renew", capture=True)
    require(json.loads(result).get("errcode") == "M_MISSING_TOKEN", "renewal route is not ready")
    before = run("docker", "exec", ELEMENT, "cat", "/app/index.html", capture=True)
    require(hashlib.sha256(before).hexdigest() == "acbdfdec0f052c9941d9e3cd7469253458cb82b35ca7439c8bef82132afeeec6",
            "Another frontend release appeared")
    archive_file = work / "static.tar.gz"
    http("https://github.com/ixiaoyy/parallellines-entertainment/releases/download/"
         "tavern-renewal-67c3de1/tavern-renewal-static.tar.gz", archive_file)
    require(digest(archive_file) == "8b1a54d0211b0f92b4e56c9cc131323731b2e6448614dd7e3bc44ba929163f89",
            "published static artifact mismatch")
    root = work / "web"
    root.mkdir()
    with tarfile.open(archive_file, "r:gz") as archive:
        require(all((m.isfile() or m.isdir()) and not m.name.startswith("/") and
                    ".." not in Path(m.name).parts for m in archive.getmembers()), "unsafe static archive")
        archive.extractall(root, filter="data")
    candidate = root / "index.html"
    data = candidate.read_bytes()
    require(not (root / "config.json").exists(), "runtime config must stay mounted")
    urls = re.findall(rb'["\']((?:\./)?bundles/[a-f0-9]{20}/[A-Za-z0-9_.-]+\.(?:js|css))["\']', data)
    require(urls and all((root / p.decode().removeprefix("./")).is_file() for p in urls),
            "static entry assets incomplete")
    (work / "next-index.html").write_bytes(data)
    (work / "before-index.html").write_bytes(before)
    candidate.unlink()
    run("docker", "cp", str(root) + "/.", f"{ELEMENT}:/app/")
    # The server's Element container runs the web process without write access
    # to /app. Only this exact static-file rename uses its existing root context.
    def switch(path):
        run("docker", "cp", path, f"{ELEMENT}:/app/.renewal-index.html")
        run("docker", "exec", "--user", "0:0", ELEMENT, "mv", "/app/.renewal-index.html", "/app/index.html")
    try:
        switch(work / "next-index.html")
        retry(lambda: http(SITE + "/") == data, "public Element entry did not switch")
        for url in urls:
            http(SITE + "/" + url.decode().removeprefix("./"), work / "check-asset")
        print("Sakana renewal deployment verified; no room or wallet was modified", flush=True)
    except BaseException:
        if run("docker", "exec", ELEMENT, "cat", "/app/index.html", capture=True) == data:
            switch(work / "before-index.html")
        raise


def release(work, patch, addon):
    live = inspect(API)
    syn = inspect(SYNAPSE)
    elem = inspect(ELEMENT)
    if live["Config"]["Image"] == "parallellines-newapi:" + NEW and version() == NEW:
        finish_static(work, elem)
        return
    labels = live["Config"]["Labels"]
    project = labels["com.docker.compose.project"]
    directory = labels["com.docker.compose.project.working_dir"]
    files = labels["com.docker.compose.project.config_files"].split(",")
    require(project == "pl-official-candidate-20261030" and directory == "/opt/pl-official-candidate-20261030" and
            labels["com.docker.compose.service"] == "newapi", "unexpected New API Compose identity")
    require(live["Config"]["Image"] == "parallellines-newapi:" + OLD and version() == OLD,
            "New API baseline changed; do not overwrite another release")
    target_tag = "parallellines-newapi:" + NEW
    override_bytes = f"services:\n  newapi:\n    image: {target_tag}\n".encode()
    require(all(Path(f).is_file() and f.startswith(("/data/deployment/", directory + "/")) for f in files)
            and str(OVERRIDE) not in files and
            (not OVERRIDE.exists() or (not OVERRIDE.is_symlink() and OVERRIDE.read_bytes() == override_bytes)),
            "unexpected Compose files")
    # Compose has historical interpolation variables not present in Actions.
    # Recover the already-running values in server memory only, never print or
    # export them from the host, and retain the same mounts and environment.
    live_env = dict(item.split("=", 1) for item in live["Config"]["Env"] if "=" in item)
    assignments = {}
    for file in files:
        for key, var in re.findall(r'^\s+([A-Z][A-Z0-9_]*):\s*["\']?\$\{([A-Z][A-Z0-9_]*)(?=[}:?-])',
                                   Path(file).read_text(), re.MULTILINE):
            if key in live_env and (var.startswith(("FLUX_", "TAVERN_RELEASE_", "WORKSPACE_AI_"))
                                    or key == "UMAMI_WEBSITE_ID"):
                require(var not in assignments or assignments[var] == live_env[key],
                        "ambiguous existing Compose interpolation")
                assignments[var] = live_env[key]
    os.environ.update(assignments)
    workspace_network = live["NetworkSettings"]["Networks"].get("parallellines-workspace-ai", {})
    workspace_ip = IPv4Address(workspace_network.get("IPAddress", ""))
    require(workspace_ip.is_private, "workspace network is not the existing private connection")
    os.environ["WORKSPACE_AI_NEW_API_IP"] = str(workspace_ip)
    compose = ["docker", "compose", "--project-name", project, "--project-directory", directory]
    for f in files:
        compose.extend(["-f", f])
    config = json.loads(run(*compose, "config", "--format", "json", capture=True))
    configured_env = config["services"]["newapi"].get("environment", {})
    mismatches = [key for key, value in configured_env.items() if str(value) != live_env.get(key)]
    require(not mismatches, "existing New API environment would change: " + ",".join(mismatches))
    require(any(m["Destination"] == "/data" and m["Source"] == str(MODULE.parent) for m in syn["Mounts"]),
            "Synapse module is not in the expected persistent mount")
    require(elem["State"]["Running"] and syn["State"]["Running"], "chat services not running")
    require(MODULE.is_file() and not MODULE.is_symlink() and DISPATCH.is_file() and not DISPATCH.is_symlink(),
            "unexpected runtime files")
    old_module, old_dispatch = MODULE.read_bytes(), DISPATCH.read_bytes()
    module_stat, dispatch_stat = MODULE.stat(), DISPATCH.stat()
    staged = work / "tavern_flux.py"
    try:
        run("patch", "--batch", "--forward", "--fuzz=0", "--silent", "-o", staged, MODULE, patch, capture=True)
    except sp.CalledProcessError:
        # Production has an additional local revision. Extend its verified
        # interface without replacing any function body or exporting its source.
        tree = ast.parse(old_module)
        classes = [node for node in tree.body if isinstance(node, ast.ClassDef) and node.name == "TavernFlux"]
        require(len(classes) == 1 and b"_renew_old_init" not in old_module, "unexpected Synapse module")
        methods = {node.name: node for node in classes[0].body if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))}
        require({"__init__", "model_options", "model_room", "room_events", "last_invite", "matches_invite", "subject"}
                .issubset(methods) and "renew" not in methods
                and "set_model" in {arg.arg for arg in methods["model_room"].args.kwonlyargs},
                "installed Synapse module lacks the known role contract")
        staged.write_bytes(old_module.rstrip(b"\n") + b"\n" + addon)
        print("Using the additive Synapse adapter; installed handlers preserved", flush=True)
    compile(staged.read_bytes(), "tavern_flux.py", "exec")
    next_dispatch = with_version(old_dispatch)
    if old_dispatch.startswith(b"#!/") and b"python" in old_dispatch.splitlines()[0]:
        compile(next_dispatch, "dispatch", "exec")
    else:
        run("bash", "-n", data=next_dispatch)
    before_index = run("docker", "exec", ELEMENT, "cat", "/app/index.html", capture=True)
    require(hashlib.sha256(before_index).hexdigest() == "acbdfdec0f052c9941d9e3cd7469253458cb82b35ca7439c8bef82132afeeec6",
            "Element index changed; leave the other frontend release intact")
    (work / "before-index.html").write_bytes(before_index)

    binary_url = "https://github.com/ixiaoyy/parallellines-new-api/releases/download/" + NEW + "/new-api-renew6-linux-amd64.gz"
    static_url = "https://github.com/ixiaoyy/parallellines-entertainment/releases/download/tavern-renewal-67c3de1/tavern-renewal-static.tar.gz"
    binary_archive, static_archive = work / "new-api.gz", work / "static.tar.gz"
    http(binary_url, binary_archive)
    http(static_url, static_archive)
    require(digest(binary_archive) == "e74f0fd45e2814ffbe9cedb6ae3c0fb83884c40e4d0ba32228491d5da94de2cb" and
            digest(static_archive) == "8b1a54d0211b0f92b4e56c9cc131323731b2e6448614dd7e3bc44ba929163f89",
            "published artifact mismatch")
    image_dir = work / "image"
    image_dir.mkdir()
    with gzip.open(binary_archive, "rb") as source, (image_dir / "new-api").open("wb") as dest:
        shutil.copyfileobj(source, dest)
    require(digest(image_dir / "new-api") == "2c38a628069357d41abdf69890720ce1d35c2eae7d5cede3fd987e57b0391e3d",
            "binary mismatch")
    static = work / "web"
    static.mkdir()
    with tarfile.open(static_archive, "r:gz") as archive:
        require(all((m.isfile() or m.isdir()) and not m.name.startswith("/") and
                    ".." not in Path(m.name).parts for m in archive.getmembers()), "unsafe static archive")
        archive.extractall(static, filter="data")
    index = static / "index.html"
    require(index.is_file() and (static / "bundles").is_dir() and not (static / "config.json").exists(),
            "static package missing build or includes runtime config")
    index_data = index.read_bytes()
    urls = re.findall(rb'["\']((?:\./)?bundles/[a-f0-9]{20}/[A-Za-z0-9_.-]+\.(?:js|css))["\']', index_data)
    require(urls and all((static / p.decode().removeprefix("./")).is_file() for p in urls), "static entry assets incomplete")

    require(re.fullmatch(r"sha256:[0-9a-f]{64}", live["Image"]) is not None, "invalid base image")
    base_tag = "parallellines-newapi:" + OLD
    require(run("docker", "image", "inspect", "--format", "{{.Id}}", base_tag, capture=True).decode().strip() == live["Image"],
            "rollback image tag changed")
    (image_dir / "Dockerfile").write_text(
        f"FROM {base_tag}\nCOPY --chmod=0755 new-api /new-api\nLABEL org.opencontainers.image.version={NEW}\n")
    run("docker", "build", "-t", target_tag, image_dir)
    require(MODULE.read_bytes() == old_module and DISPATCH.read_bytes() == old_dispatch
            and inspect(API)["Id"] == live["Id"], "production changed during staging")
    changed_api = changed_syn = changed_index = False
    try:
        atomic(OVERRIDE, override_bytes)
        atomic(DISPATCH, next_dispatch, dispatch_stat)
        changed_api = True
        run(*compose, "-f", OVERRIDE, "up", "-d", "--no-deps", "--no-build", "--force-recreate", "newapi")
        retry(lambda: version() == NEW, "new API did not report the release version")
        print("New API ready", flush=True)
        changed_syn = True
        atomic(MODULE, staged.read_bytes(), module_stat)
        run("docker", "restart", "--time", "15", SYNAPSE)
        def synapse_ready():
            result = run("curl", "-sS", "--max-time", "8", "-o", "/dev/null", "-w", "%{http_code}",
                         "-H", "Origin: " + SITE, "-H", "Content-Type: application/json", "-d", "{}",
                         MATRIX + "/_synapse/client/tavern-flux/v1/renew", capture=True)
            return result in (b"401", b"403")
        retry(synapse_ready, "Synapse did not expose the authenticated renewal route")
        print("Synapse ready", flush=True)
        # Keep old hashed assets and the mounted config; switch just the static entry atomically.
        index.unlink()
        run("docker", "cp", str(static) + "/.", f"{ELEMENT}:/app/")
        (work / "next-index.html").write_bytes(index_data)
        run("docker", "cp", work / "next-index.html", f"{ELEMENT}:/app/.renewal-index.html")
        changed_index = True
        run("docker", "exec", "--user", "0:0", ELEMENT, "mv", "/app/.renewal-index.html", "/app/index.html")
        retry(lambda: http(SITE + "/") == index_data, "public Element entry did not switch")
        for url in urls:
            http(SITE + "/" + url.decode().removeprefix("./"), work / "check-asset")
        print("Sakana renewal deployment verified; no room or wallet was modified", flush=True)
    except BaseException:
        if changed_index:
            run("docker", "cp", work / "before-index.html", f"{ELEMENT}:/app/.renewal-index.html")
            run("docker", "exec", "--user", "0:0", ELEMENT, "mv", "/app/.renewal-index.html", "/app/index.html")
        if changed_syn:
            atomic(MODULE, old_module, module_stat)
            run("docker", "restart", "--time", "15", SYNAPSE)
        try:
            if changed_api and inspect(API)["Id"] != live["Id"]:
                run(*compose, "up", "-d", "--no-deps", "--no-build", "--force-recreate", "newapi")
        finally:
            if DISPATCH.read_bytes() == next_dispatch:
                atomic(DISPATCH, old_dispatch, dispatch_stat)
            if OVERRIDE.is_file():
                OVERRIDE.unlink()
        raise


if __name__ == "__main__":
    import base64
    with tempfile.TemporaryDirectory(prefix="tavern-renewal-") as folder:
        work = Path(folder)
        patch = work / "renew.patch"
        patch.write_bytes(base64.b64decode(sys.argv[1], validate=True))
        addon = base64.b64decode(sys.argv[2], validate=True)
        release(work, patch, addon)
