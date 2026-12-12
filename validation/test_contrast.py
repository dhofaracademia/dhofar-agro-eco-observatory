import unittest,re
from pathlib import Path

def lum(hexcode):
    c=[x/255 for x in bytes.fromhex(hexcode)]
    return sum(w*(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for v,w in zip(c,[.2126,.7152,.0722]))

class Contrast(unittest.TestCase):
    def test_bulletin(self):
        colors=set(re.findall('#([0-9a-f]{6})',Path('satellite/pipeline/bulletin.py').read_text()))
        colors.remove('f7f4e8')
        self.assertTrue(colors)
        for color in colors:
            self.assertGreaterEqual((lum('f7f4e8')+.05)/(lum(color)+.05),4.5)
