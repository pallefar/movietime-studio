from copy import deepcopy
import unittest
from render import BASE, validate

class ForgeTests(unittest.TestCase):
    def test_timeline(self):
        self.assertEqual(sum(s['frames'] for s in validate(BASE)['shots']), 480)
        self.assertEqual([s['cast'] for s in BASE['shots']], [[5,4],[],[6],[],[4]])

    def test_retake(self):
        edited = deepcopy(BASE)
        edited['shots'][2].update(orbit=[-30,30],lens=1.5)
        self.assertEqual(validate(edited), edited)

    def test_reject(self):
        for key, value in [('cast', [6]),('frames',2),('id',21),('orbit',[31,0]),
                           ('lens',float('nan')),('lens',True),('path','other')]:
            edited = deepcopy(BASE)
            edited['shots'][0][key] = value
            with self.assertRaises(ValueError):
                validate(edited)
