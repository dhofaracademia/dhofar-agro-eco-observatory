import unittest
from benchmark import metrics

class Metrics(unittest.TestCase):
    def test_wilson(self):
        self.assertNotIn('accuracy',metrics([('x','x')]*29,['x']))
        m=metrics([('x','x')]*30+[('y','x')]*10,['x','y'])
        self.assertEqual(m['accuracy']['value'],.75)
        self.assertLess(m['classes']['x']['precision']['lower'],.7)
        self.assertIsNone(m['classes']['y']['precision'])
