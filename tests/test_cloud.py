import unittest
from types import SimpleNamespace as Object
import numpy as np
from reconstruct import orient, package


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

    def test_orient_vertical_camera(self):
        # Average up ([0, 0, 1]) is parallel to camera 0 forward ([0, 0, 1]); fallback must keep a valid basis.
        r0 = np.eye(3)
        r1 = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], dtype=float)
        r2 = np.array([[1, 0, 0], [0, -1, 0], [0, 0, -1]], dtype=float)
        images = {
            i: Object(name=f'{i}.jpg', cam_from_world=lambda r=r: Object(rotation=Object(matrix=lambda r=r: r)))
            for i, r in enumerate([r0, r1, r2], 1)
        }
        model = Object(images=images)
        pts = np.array([[0, 0, 0], [1, 0, 0], [0, 2, 0], [0, 0, 3]], dtype=float)
        out = orient(model, pts)
        self.assertEqual(out.shape, pts.shape)
        self.assertTrue(np.isfinite(out).all())
        self.assertGreater(np.ptp(out[:, 0]), 0.5)
        self.assertGreater(np.ptp(out[:, 2]), 0.5)

