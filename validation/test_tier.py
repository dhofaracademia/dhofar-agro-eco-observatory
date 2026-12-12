import unittest
from validation.benchmark import decision_tier

class Tier(unittest.TestCase):
    def test_gate(self):
        good=dict(n=100,value=.80,lower=.70)
        self.assertEqual(decision_tier(good),1)
        self.assertEqual(decision_tier(good,published=True),2)
        for bad in [dict(lower=.69),dict(value=.79),dict(n=29)]:
            self.assertEqual(decision_tier({**good,**bad},published=True),1)
