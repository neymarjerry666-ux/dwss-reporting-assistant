"""Check the static site's literal asset references before a Pages upload."""
import hashlib
from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

root = Path("dist").resolve()
references = []
patterns = re.compile(
    r"localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\]|api[_ -]?key|"
    r"sk-[\w-]{16,}|AIza[\w-]{30,}|AKIA[A-Z0-9]{16}|gh[pousr]_[\w]{20,}|"
    r"github_pat_[\w]{20,}|Bearer\s+[\w.-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY",
    re.I,
)


def asset(source, ref):
    if ref.startswith("#") or ref == "data:,":
        return
    parts = urlsplit(ref)
    path = unquote(parts.path)
    target = (source.parent / path).resolve()
    if (parts.scheme or parts.netloc or not path or path.startswith("/")
            or "\\" in path or not target.is_relative_to(root) or not target.is_file()):
        raise SystemExit(f"Invalid asset in {source.relative_to(root)}: {ref}")
    references.append(target)


class Assets(HTMLParser):
    def handle_starttag(self, tag, attrs):
        if tag == "base":
            raise SystemExit("Unexpected HTML base URL")
        for key, value in attrs:
            if key in ("src", "href", "poster", "action"):
                asset(self.source, value or "")
            elif key == "srcset":
                for variant in value.split(","):
                    asset(self.source, variant.split()[0])


count = 0
for source in sorted(root.rglob("*")):
    if source.is_symlink():
        raise SystemExit(f"Symlink in dist: {source.name}")
    if not source.is_file():
        continue
    count += 1
    text = source.read_bytes().decode("utf-8", errors="replace")
    if patterns.search(text):
        raise SystemExit(f"Possible credential or local host in {source.name}")
    # Bundled JSDoc imports, XML namespace URIs and documentation links are inert.
    # Require a fresh review if the checked-in library changes.
    if source == root / "vendor/docx.iife.js":
        if hashlib.sha256(source.read_bytes()).hexdigest() != "ecef72931c98461fc327aa6e95867820aced5db4c3d971ac5ad38ccda21dd360":
            raise SystemExit("Review the changed Word bundle and update its checksum")
        continue
    if source.suffix == ".html":
        parser = Assets()
        parser.source = source
        parser.feed(text)
    if source.suffix in (".css", ".html"):
        for ref in re.findall(r"""(?:url\(\s*['"]?|@import\s+['"])([^'"\s)]+)""", text, re.I):
            asset(source, ref)
    if source.suffix in (".js", ".mjs", ".html"):
        for ref in re.findall(r"""(?:\bfrom\s+|\bimport\s*|\b(?:fetch|import|new URL)\s*\(\s*)['"\x60]([^'"\x60]+)['"\x60]""", text):
            asset(source, ref)
    if re.search(r"\b(?:https?|wss?)://", text, re.I):
        raise SystemExit(f"External URL in {source.name}")

if not references or not (root / "index.html").is_file():
    raise SystemExit("Missing site entry point or assets")
print(f"Static check passed: {count} files, {len(references)} relative references, "
      f"{len(set(references))} distinct targets.")
