import sys, unittest, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engines.pivots import detect
import numpy as np
from affine import Affine

class Pivots(unittest.TestCase):
    def test_radius_and_mask(self):
        y,x=np.indices((180,180))-90
        tr=Affine(10,0,0,0,-10,1800)
        for r,n in [(100,0),(300,1),(700,0)]:
            a=np.where((x*x+y*y)*100<r*r,.7,.1)
            self.assertEqual(len(detect([a,a],tr)),n)
            self.assertFalse(detect([a,a*np.nan],tr))
        rect=np.where((abs(x)<40)&(abs(y)<20),.7,.1)
        self.assertFalse(detect([rect,rect],tr))

if __name__ == '__main__':
    unittest.main()
