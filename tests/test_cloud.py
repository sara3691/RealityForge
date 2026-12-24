import unittest
from types import SimpleNamespace as Object
import numpy as np
from reconstruct import package


class CloudTest(unittest.TestCase):
    def test_labels_and_normalization(self):
        points = {i: Object(xyz=[i%12, i//12, 3], color=[255, 0, 15]) for i in range(120)}
        pose = Object(rotation=Object(matrix=lambda: np.eye(3)))
        image = Object(name='1.jpg', cam_from_world=lambda: pose)
        model = Object(images={1: image}, points3D=points)
        data = package(model, [('chair', set(range(60)))], 'Test')
        self.assertEqual([p['label'] for p in data['parts']], ['chair', None])
        self.assertEqual(data['count']*6, sum(len(p['points']) for p in data['parts']))
        self.assertTrue(np.isfinite(data['parts'][0]['points']).all())

