"""Optional CPU multi-view pipeline. Video decoding and frame sampling happen in the browser."""
import base64
import io
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

WEIGHTS = Path(__file__).with_name('yolo11n-seg.pt')
FURNITURE = {'chair', 'couch', 'potted plant', 'bed', 'dining table', 'bench', 'tv',
             'laptop', 'vase', 'backpack', 'clock', 'book', 'refrigerator'}


def observations(image):
    for p in image.points2D:
        if p.has_point3D():
            yield int(p.point3D_id), p.xy


def segment(model, image_dir):
    """Associate mask observations through COLMAP's persistent 3D point IDs."""
    if not WEIGHTS.exists():
        return [], 'No segmentation weights installed.'
    from ultralytics import YOLO
    detector = YOLO(str(WEIGHTS))
    instances = []
    views = sorted(model.images.values(), key=lambda im: im.name)
    for image in views[::max(1, len(views)//10)]:
        result = detector.predict(str(image_dir/image.name), conf=.42, retina_masks=True,
                                  device='cpu', verbose=False)[0]
        if result.masks is None:
            continue
        features = list(observations(image))
        for mask, cls in zip(result.masks.data.cpu().numpy(), result.boxes.cls.tolist()):
            name = result.names[int(cls)]
            if name not in FURNITURE:
                continue
            ids = {key for key, (x, y) in features
                   if 0 <= x < mask.shape[1] and 0 <= y < mask.shape[0] and mask[int(y), int(x)] > .5}
            if len(ids) < 6:
                continue
            for label, existing in instances:
                if label == name and len(existing & ids) >= .15*min(len(existing), len(ids)):
                    existing.update(ids)
                    break
            else:
                instances.append((name, ids))
    return instances[:90], 'Furniture labels are estimates based on tracked mask features.'


def orient(model, xyz):
    """Use average camera up and the first camera's heading to define the viewer axes."""
    rotations = []
    for im in sorted(model.images.values(), key=lambda o: o.name):
        pose = im.cam_from_world
        pose = pose() if callable(pose) else pose
        rotations.append(pose.rotation.matrix())
    up = -np.mean([r[1] for r in rotations], axis=0)
    up /= max(np.linalg.norm(up), 1e-9)
    right = np.cross(rotations[0][2], up)
    if np.linalg.norm(right) < 1e-6:
        right = rotations[0][0] - np.dot(rotations[0][0], up) * up
    right /= max(np.linalg.norm(right), 1e-9)
    basis = np.stack([right, up, np.cross(right, up)])
    xyz = xyz @ basis.T
    xyz -= np.median(xyz, axis=0)
    lo, hi = np.percentile(xyz, [2, 98], axis=0)
    xyz[:, 1] -= lo[1]
    return xyz * 8/max(.01, np.max(hi-lo))


def package(model, instances, note):
    keys = np.array(list(model.points3D.keys()), dtype=np.int64)
    if len(keys) < 50:
        raise ValueError('Insufficient triangulated points')
    xyz = np.array([model.points3D[int(k)].xyz for k in keys])
    rgb = np.array([model.points3D[int(k)].color for k in keys])
    xyz = orient(model, xyz)
    keep = np.max(np.abs(xyz), axis=1) < 12
    xyz, keys, rgb = xyz[keep], keys[keep], rgb[keep]
    try:
        import open3d as o3d
    except ImportError:
        pass
    else:
        pc = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(xyz))
        _, idx = pc.remove_statistical_outlier(nb_neighbors=16, std_ratio=2.5)
        xyz, keys, rgb = xyz[idx], keys[idx], rgb[idx]
    if len(keys) > 160000:
        idx = np.random.default_rng(0).choice(len(keys), 160000, replace=False)
        xyz, keys, rgb = xyz[idx], keys[idx], rgb[idx]
    xyz = np.round(xyz, 5)
    claimed = np.zeros(len(keys), dtype=bool)
    parts = []
    for label, ids in [*instances, (None, None)]:
        mask = ~claimed
        if ids is not None:
            mask &= np.isin(keys, list(ids))
            if mask.sum() < 6:
                continue
        claimed |= mask
        values = np.concatenate([xyz[mask], rgb[mask]], axis=1)
        if len(values):
            parts.append({'label': label, 'points': values.ravel().tolist()})
    if not parts:
        raise ValueError('No valid points')
    return dict(parts=parts, engine='COLMAP', frames=len(model.images), count=len(keys),
                note='Sparse multi-view geometry. Scale is normalized to an estimated 8 m span. '+note)


def reconstruct(frames):
    import pycolmap
    if not isinstance(frames, list) or not 3 <= len(frames) <= 48:
        raise ValueError('Expected 3–48 frames')
    with tempfile.TemporaryDirectory(prefix='realityforge-') as tmp:
        base = Path(tmp)
        photos, sparse = base/'images', base/'sparse'
        photos.mkdir()
        sparse.mkdir()
        for i, frame in enumerate(frames):
            raw = base64.b64decode(frame, validate=True)
            with Image.open(io.BytesIO(raw), formats=['JPEG']) as im:
                if max(im.size) > 1120 or min(im.size) < 64:
                    raise ValueError('Invalid dimensions')
                im.convert('RGB').save(photos/f'{i:04d}.jpg', quality=93)
        db = str(base/'features.db')
        pycolmap.extract_features(database_path=db, image_path=str(photos),
                                  camera_mode=pycolmap.CameraMode.SINGLE,
                                  camera_model='SIMPLE_RADIAL', device=pycolmap.Device.cpu)
        pycolmap.match_sequential(database_path=db, device=pycolmap.Device.cpu)
        options = pycolmap.IncrementalPipelineOptions()
        options.min_model_size = 3
        models = pycolmap.incremental_mapping(database_path=db, image_path=str(photos),
                                             output_path=str(sparse), options=options)
        if not models:
            raise ValueError('No connected reconstruction')
        model = max(models.values(), key=lambda m: len(m.images))
        try:
            instances, note = segment(model, photos)
        except Exception as exc:
            print('Segmentation unavailable:', repr(exc), flush=True)
            instances, note = [], 'Segmentation failed. See the server log.'
        return package(model, instances, note)

