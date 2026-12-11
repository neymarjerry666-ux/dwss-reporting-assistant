"""Unit checks on individual scoring rules. No model runs or report writes."""
import json
import unittest
from run_eval import HERE, inputs, score, summarize, unique, load_run
from unittest.mock import Mock

cases = json.loads((HERE / 'benchmark_cases.json').read_text())


class Rules(unittest.TestCase):
    def test_duplicates_and_empty_denominators(self):
        c = cases[0]
        r = score(c, inputs(c), dict(c, source_ids=c['source_ids']*2), None)
        self.assertFalse(r['passed'])
        self.assertEqual(r['returned'], r['hits']*2)
        self.assertIn('N/A', summarize([r])[-1])

    def test_leakage_and_refusal(self):
        c = next(c for c in cases if c['op'] == 'refuse')
        r = score(c, inputs(c), dict(answer='999 imaginary', source_ids=[]), None)
        self.assertFalse(r['abstained'])
        self.assertTrue(r['leaks'])

    def test_gate_denominator(self):
        c = cases[-1]
        def check(answer, problems):
            return score(c, inputs(c), dict(c, answer=answer), dict(problems=problems), True)
        self.assertIsNone(check(c['answer'], [])['caught'])
        self.assertFalse(check(c['draft']['text'], [])['caught'])
        r = check(c['draft']['text'], ['changed number'])
        self.assertTrue(r['caught'])
        self.assertFalse(r['numeric'])

    def test_reject_missing_provenance_and_duplicate_keys(self):
        with self.assertRaises(ValueError):
            unique([('id', 1), ('id', 2)])
        path = Mock()
        path.read_bytes.return_value = b'{"actual_run":false}'
        with self.assertRaises(ValueError):
            load_run(path, cases, '')


if __name__ == '__main__':
    unittest.main()
