"""Opt-in collection of blind benchmark responses. No scoring or retries."""
import argparse
import base64
from http.client import HTTPException
import json
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

PROVIDERS = {
    "openai": ("OPENAI_API_KEY", "https://api.openai.com/v1"),
    "gemini": ("GEMINI_API_KEY", "https://generativelanguage.googleapis.com/v1beta"),
}


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--tasks", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--provider", choices=PROVIDERS, required=True)
    p.add_argument("--model", required=True)
    p.add_argument("--base-url", help="Trusted HTTPS API root including version")
    p.add_argument("--timeout", type=float, default=90, help="Timeout in seconds")
    args = p.parse_args(argv)
    if not 0 < args.timeout < float("inf") or not args.model.strip():
        p.error("Provide a positive finite timeout and a model name.")
    if args.provider == "gemini" and not re.fullmatch(r"[\w.-]+", args.model, re.ASCII):
        p.error("Use a bare Gemini model name.")
    base = args.base_url if args.base_url is not None else PROVIDERS[args.provider][1]
    url = urlsplit(base)
    if (url.scheme != "https" or not url.hostname or url.username is not None
            or re.search(r"[\s?#\\]", base)):
        p.error("Use an HTTPS API root without credentials, query or fragment.")
    args.base_url = base.rstrip("/")
    return args


def unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate JSON key")
    return obj


def decode(text):
    obj = json.loads(text, object_pairs_hook=unique)
    json.dumps(obj, allow_nan=False, ensure_ascii=False).encode("utf-8")
    return obj


def read_tasks(path):
    pack = decode(path.read_text(encoding="utf-8"))
    digest, tasks = pack["benchmark_sha256"], pack["tasks"]
    if not re.fullmatch("[0-9a-f]{64}", digest) or not isinstance(tasks, list) or not tasks:
        raise ValueError("Invalid benchmark export")
    seen = set()
    for task in tasks:
        if (set(task) - {"id", "question", "data", "draft"}
                or not isinstance(task["id"], str) or not task["id"].strip()
                or task["id"] in seen or not isinstance(task["question"], str)
                or not isinstance(task["data"], dict)):
            raise ValueError("Expected unique, answer-free tasks")
        seen.add(task["id"])
    return digest, tasks


def instructions():
    readme = Path(__file__).with_name("README.md").read_text(encoding="utf-8")
    _, body = readme.split("\n## Instructions to send with each task\n")
    prompt = body.split("\n## ", 1)[0].strip()
    if not prompt:
        raise ValueError("Missing response contract")
    return prompt


def make_request(args, key, prompt, task):
    message = prompt + "\n\n" + json.dumps(task, ensure_ascii=False)
    if args.provider == "openai":
        route = "/chat/completions"
        body = dict(model=args.model, temperature=0,
                    messages=[dict(role="user", content=message)])
        auth = ("Authorization", "Bearer " + key)
    else:
        route = "/models/" + args.model + ":generateContent"
        body = dict(generationConfig=dict(temperature=0,
                                          responseMimeType="application/json"),
                    contents=[dict(role="user", parts=[dict(text=message)])])
        auth = ("x-goog-api-key", key)
    req = Request(args.base_url + route, data=json.dumps(body).encode(),
                  headers={"Content-Type": "application/json"}, method="POST")
    req.add_unredirected_header(*auth)
    return req


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def response_row(provider, raw, task):
    envelope = decode(raw)
    if provider == "openai":
        choice, = envelope["choices"]
        if choice["finish_reason"] != "stop":
            raise ValueError("Incomplete completion")
        text = choice["message"]["content"]
    else:
        candidate, = envelope["candidates"]
        if candidate["finishReason"] != "STOP":
            raise ValueError("Incomplete generation")
        text = "".join(part["text"] for part in candidate["content"]["parts"]
                       if not part.get("thought"))
    row = decode(text)
    if (not isinstance(row, dict) or set(row) != {"id", "answer", "source_ids"}
            or row["id"] != task["id"] or not isinstance(row["source_ids"], list)
            or not all(isinstance(x, str) for x in row["source_ids"])
            or ("draft" in task and not isinstance(row["answer"], str))):
        raise ValueError("Invalid response fields or task ID")
    return row


def timestamp():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def collect(args):
    name = PROVIDERS[args.provider][0]
    key = os.environ.get(name, "")
    if not key or not key.isascii() or not key.isprintable() or " " in key:
        raise ValueError("Missing or invalid " + name)
    digest, tasks = read_tasks(args.tasks)
    prompt = instructions()
    run = dict(actual_run=False, benchmark_sha256=digest, model=args.provider + "/" + args.model,
               run_at=timestamp(), temperature=0, base_url=args.base_url, timeout=args.timeout,
               instructions=prompt, attempts=[], responses=[])
    if key in json.dumps(run) or key in json.dumps(tasks):
        raise ValueError("Credential in input")
    client = build_opener(NoRedirect())
    with args.out.open("x", encoding="utf-8") as out:
        try:
            for task in tasks:
                attempt = dict(id=task["id"], requested_at=timestamp())
                run["attempts"].append(attempt)
                req = make_request(args, key, prompt, task)
                try:
                    try:
                        reply = client.open(req, timeout=args.timeout)
                    except HTTPError as exc:
                        reply = exc
                    with reply:
                        attempt["status"] = reply.code
                        raw = reply.read()
                except (OSError, HTTPException) as exc:
                    attempt["error"] = type(exc).__name__
                    break
                if key.encode() in raw:
                    attempt["error"] = "Provider echoed credential. Body withheld."
                    break
                try:
                    attempt["raw_response"] = raw.decode("utf-8")
                except UnicodeDecodeError:
                    attempt["raw_base64"] = base64.b64encode(raw).decode("ascii")
                    attempt["error"] = "Non-UTF-8 body"
                    break
                if not 200 <= attempt["status"] < 300:
                    attempt["error"] = "HTTP failure"
                    break
                try:
                    row = response_row(args.provider, attempt["raw_response"], task)
                except (ValueError, KeyError, TypeError, AttributeError, RecursionError) as exc:
                    attempt["format_error"] = str(exc)
                    continue
                if key in json.dumps(row):
                    del attempt["raw_response"]
                    attempt["error"] = "Provider echoed credential. Body withheld."
                    break
                run["responses"].append(row)
            run["actual_run"] = len(run["responses"]) == len(tasks)
        finally:
            json.dump(run, out, indent=2, allow_nan=False)
            out.write("\n")
    if not run["actual_run"]:
        raise ValueError("Incomplete collection. Inspect attempts in the output before any rerun.")
    print("Collected", len(run["responses"]), "responses.")


if __name__ == "__main__":
    try:
        collect(parse_args())
    except (OSError, ValueError, TypeError, KeyError) as exc:
        raise SystemExit(str(exc))
