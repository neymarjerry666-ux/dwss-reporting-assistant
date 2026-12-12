"""Offline collector tests. All output files are temporary and all HTTP is mocked."""
from contextlib import redirect_stderr, redirect_stdout
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import collect_llm_responses as collector
from run_eval import load_run


def reply(text, provider="openai", status=200):
    if provider == "openai":
        body = {"choices": [{"finish_reason": "stop", "message": {"content": text}}]}
    else:
        parts = [{"thought": True, "text": "ignored"}, {"text": text}]
        body = {"candidates": [{"finishReason": "STOP", "content": {"parts": parts}}]}
    response = io.BytesIO(json.dumps(body).encode())
    response.code = status
    return response


class CollectorTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.tasks = [dict(id=k, question="Count records", data={}) for k in ("a", "b")]
        self.digest = "0" * 64
        self.write_tasks()
        env = patch.dict(os.environ, {}, clear=True)
        env.start()
        self.addCleanup(env.stop)
        transport = patch.object(collector, "build_opener")
        self.send = transport.start().return_value.open
        self.addCleanup(transport.stop)
        self.key = os.urandom(16).hex()

    def write_tasks(self):
        (self.root / "tasks").write_text(json.dumps(
            dict(tasks=self.tasks, benchmark_sha256=self.digest)))

    def args(self, provider="openai", *extra):
        return collector.parse_args([
            "--tasks", str(self.root / "tasks"), "--out", str(self.root / provider),
            "--provider", provider, "--model", "test-model", *extra])

    def test_cli_and_credentials_fail_closed(self):
        with redirect_stderr(io.StringIO()):
            with self.assertRaises(SystemExit):
                collector.parse_args([])
            for flags in (("--timeout", "nan"), ("--timeout", "0"),
                          ("--base-url", "http://example.org"),
                          ("--base-url", "https://example.org/?q=1")):
                with self.assertRaises(SystemExit):
                    self.args("openai", *flags)
        os.environ["GEMINI_API_KEY"] = self.key
        with self.assertRaisesRegex(ValueError, "OPENAI_API_KEY"):
            collector.collect(self.args())
        self.send.assert_not_called()

    def test_rejects_answer_key_before_sending_any_task(self):
        os.environ["OPENAI_API_KEY"] = self.key
        self.tasks[-1]["answer"] = 3
        self.write_tasks()
        with self.assertRaises(ValueError):
            collector.collect(self.args())
        self.send.assert_not_called()

    def test_providers_and_scoring_envelope(self):
        rows = [dict(id=t["id"], answer=-1, source_ids=["wrong", "wrong"])
                for t in self.tasks]
        for provider, (var, _) in collector.PROVIDERS.items():
            with self.subTest(provider=provider):
                args = self.args(provider, "--base-url", "https://example.org/api/")
                os.environ[var] = self.key
                self.send.reset_mock()
                replies = [reply(json.dumps(r), provider) for r in rows]
                raw = [r.getvalue().decode() for r in replies]
                self.send.side_effect = replies
                with redirect_stdout(io.StringIO()):
                    collector.collect(args)
                with self.assertRaises(FileExistsError):
                    collector.collect(args)
                self.assertEqual(self.send.call_count, 2)
                for task, call in zip(self.tasks, self.send.call_args_list):
                    req, = call.args
                    self.assertEqual(call.kwargs["timeout"], 90)
                    message = collector.instructions() + "\n\n" + json.dumps(task)
                    body = json.loads(req.data)
                    if provider == "openai":
                        route = "/chat/completions"
                        self.assertEqual(req.get_header("Authorization"), "Bearer " + self.key)
                        self.assertEqual(body, dict(model=args.model, temperature=0,
                                         messages=[dict(role="user", content=message)]))
                    else:
                        route = "/models/test-model:generateContent"
                        self.assertEqual(req.get_header("X-goog-api-key"), self.key)
                        self.assertEqual(body, dict(generationConfig=dict(
                                         temperature=0,
                                         responseMimeType="application/json"),
                                         contents=[dict(role="user", parts=[dict(text=message)])]))
                    self.assertEqual(req.full_url, "https://example.org/api" + route)
                saved = args.out.read_text()
                self.assertNotIn(self.key, saved)
                run = json.loads(saved)
                self.assertEqual([a["raw_response"] for a in run["attempts"]], raw)
                meta, by_id = load_run(args.out, self.tasks, self.digest)
                self.assertEqual(meta["model"], provider + "/test-model")
                self.assertEqual(list(by_id.values()), rows)

    def test_format_failures_are_preserved_and_unscorable(self):
        os.environ["OPENAI_API_KEY"] = self.key
        args = self.args()
        malformed = ['{"id":"a","answer":1,"answer":2,"source_ids":[]}',
                     '{"id":"a","answer":1,"source_ids":[]}']
        self.send.side_effect = [reply(text) for text in malformed]
        with self.assertRaises(ValueError):
            collector.collect(args)
        run = json.loads(args.out.read_text())
        self.assertFalse(run["actual_run"])
        self.assertEqual(run["responses"], [])
        self.assertEqual(len(run["attempts"]), 2)
        for attempt, text in zip(run["attempts"], malformed):
            self.assertIn("format_error", attempt)
            raw = json.loads(attempt["raw_response"])
            self.assertEqual(raw["choices"][0]["message"]["content"], text)
        with self.assertRaises(ValueError):
            load_run(args.out, self.tasks, self.digest)

    def test_http_failure_stops_and_withholds_echoed_key(self):
        os.environ["OPENAI_API_KEY"] = self.key
        args = self.args()
        self.send.return_value = reply(self.key, status=401)
        with self.assertRaises(ValueError):
            collector.collect(args)
        self.send.assert_called_once()
        saved = args.out.read_text()
        self.assertNotIn(self.key, saved)
        self.assertEqual(json.loads(saved)["attempts"][0]["status"], 401)


if __name__ == "__main__":
    unittest.main()
