import sys, unittest, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engines.consistency import compare,geometry_id
class Reference(unittest.TestCase):
    def test_abstention_and_geometry_change(self):
        refs={'m':dict(source='s',year=2021,areas={geometry_id('g'):dict(crop_fraction=.6)})}
        units=[dict(aou_id=str(i),geometry=g,ag_class=c) for i,(g,c) in enumerate([
            ('g','likely'),('g','unlikely'),('g','possible'),('other','likely'),('g','unassessable')])]
        doc=compare(units,refs,'r')
        self.assertNotIn('agreement_pct',doc)
        self.assertEqual(doc['tables']['m']['skipped'],3)
        self.assertEqual(doc['tables']['m']['map_only'],1)
        self.assertEqual(compare(units[2:],refs,'r')['status'],'too_few_comparisons')

if __name__ == '__main__':
    unittest.main()
