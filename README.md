# RealityForge

RealityForge is a local React and Three.js studio for walking through an editable classroom and exploring colour point clouds reconstructed from video. The classroom is a hand-built demonstration scene. No real classroom recording is included.

## Try it in two minutes

1. Extract the ZIP. Open **RealityForge.html** in Chrome or Edge with graphics acceleration enabled. The HTML contains the complete browser build and runs without an internet connection.
2. Choose **Walk**. Drag to look and press W, A, S or D to move. Use the on-screen arrows on a phone. Press Esc or choose **Orbit** to return.
3. Select any desk or chair. Try Rotate, Move, Replace or Remove. The chair icon in the left toolbar adds a new item. Click the floor to place it. Undo with Ctrl+Z.
4. Choose **New scan**, select **sample.webm**, keep Quick stereo and the default values, and press **Generate 3D scene**. The silent synthetic test video shows a building, sign and lamps moving at different speeds due to parallax.
5. Orbit slightly to see their depth. Use the scan region tool to drag a rectangle over unlabelled points. Select, remove, move or replace the resulting group. This selection goes through all depth layers, so change the viewing angle first when surfaces overlap.
6. Click **Export** to download a binary glTF file. The classroom exports as meshes. Scans retain their coloured points, so choose a viewer that supports glTF POINTS. The editor remembers four recent scans in memory. Switching scenes resets edits. Save your GLB before switching or closing the tab.

## Record your own video

**Quick stereo** runs entirely in the browser. Use landscape mode with a stationary, textured subject and even lighting. For a trial, mark a 25 cm path on a desk. Face the phone straight ahead and slide it to the right over the marked distance at a steady speed. Record only the movement. Avoid zoom, rotation, changing lenses, reflections and moving people. Use a short, browser-decodable H.264 MP4 or WebM with a known duration. Keep private information and people without permission out of the recording.

Enter the actual horizontal camera travel in metres and the lens's horizontal field of view. The defaults are 0.25 m and 65°. Five frames are sampled, with up to 432 pixels on the long edge. The matcher compares windows of pixel brightness at candidate horizontal disparities and filters uncertain estimates. The pinhole depth estimate uses the focal length in pixels multiplied by camera travel and divided by disparity. It assumes a level, constant-speed slide. Only points visible from the first frame can be recovered. An ordinary rotating panorama is unsuitable.

**Multi-view COLMAP** is the optional path for moving around a room or building. Capture sharp overlapping views of the same surfaces from different positions, keeping the phone upright. Move slowly. Use one continuous clip per area. Blank walls and repetitive patterns often fail to match. The browser sends up to 48 resized JPEG frames to your Python server and leaves the video on the device. COLMAP estimates cameras, tracks features and triangulates a sparse cloud. The largest connected model is oriented using the cameras and scaled to an initial 8 m span. Open3D removes statistical outliers if installed. Temporary reconstruction files are deleted when the job ends.

Neither engine creates a watertight mesh or fills surfaces behind furniture. Point gaps, depth errors and missing areas are expected. Walk mode is free navigation, with outer bounds for the classroom and no obstacle physics. Lighting changes affect the mesh scene and tint the scan points.

### Measure and calibrate

Choose the ruler and click two visible surfaces. A third click starts over. For a scan, pick the endpoints of a known length such as a door width. Select **Calibrate** and enter the real length in metres. The entire scene rescales, including any furniture already placed. Calibrate before placing new items. Measurements remain estimates and depend on the recovered geometry.

## Local Python server

Python 3.10 or newer is sufficient for the server and shared sessions. On Windows double-click **Start-RealityForge.bat**, or run the following from the extracted folder.

```sh
python server.py --open
```

The default address is http://127.0.0.1:8765/ . Use Ctrl+C in the terminal to stop it. If the port is busy, use `python server.py --open --port 8787`.

**Invite** creates a temporary session. Open the link in a second browser window to test. In Walk mode other visitors appear as blue markers. In Orbit mode the marker represents the orbit target. Visitors receive the initial scene and share positions, with independent edits and lighting. The server stores scenes in memory and removes expired entries on later requests after an hour of inactivity. Stale positions disappear after four seconds. Restarting the server clears all sessions.

For a trusted private network, bind to the computer's private network IP using `python server.py --host YOUR_PRIVATE_IP --open`. Use that address on both devices. The server is a prototype without accounts or transport encryption. Keep it off the public internet. Only share scenes you have permission to distribute. Anyone with a valid link and network access can see that scene.

**VR** uses immersive WebXR. Open the studio in a compatible headset browser in a secure context such as HTTPS or localhost. Choose VR and accept the device prompt. Use the headset's physical tracking within a cleared play area. Exit through the headset controls. A plain HTTP network link generally cannot start an immersive session. No headset controller locomotion is included.

## Optional multi-view and automatic recognition setup

Use 64-bit Python 3.11 or 3.12 in a virtual environment. An internet connection is needed for the packages. The launch script will prefer the local virtual environment. In Windows PowerShell run the following commands from the project folder.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe server.py --open
```

To enable Open3D filtering and automatic furniture labels, stop the server and run the commands below. The second command requests the official Ultralytics segmentation weights and saves them in the project directory. Model weights are not bundled. Use only trusted weights and review the upstream licences before redistributing a modified project.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-vision.txt
.\.venv\Scripts\python.exe -c "from ultralytics import YOLO; YOLO('yolo11n-seg.pt')"
.\.venv\Scripts\python.exe server.py --open
```

Choose **New scan → COLMAP** after installation. The backend runs on CPU. If `yolo11n-seg.pt` is beside `server.py`, segmentation masks identify supported furniture classes in registered views. Observations are linked by shared 3D feature IDs. At least six tracked points must fall within a mask. Small items may be missed, split or merged. The scene object list shows the resulting groups. Quick stereo uses manual selection only.

## Developer notes

The prebuilt HTML is ready to run. Source changes require rebuilding with Node.js and npm.

```sh
npm install
npm run build
npm test
npm run test:browser
python -m unittest discover -s tests -v
```

The browser test uses installed Chrome. Python cloud tests need NumPy and Pillow. The HTTP handler tests use in-memory requests and require no network connection.

| File | Responsibility |
| --- | --- |
| src/App.jsx and src/style.css | React interface, imports, tools and sessions |
| src/models.js | Procedural classroom geometry, textures and assets |
| src/studio.js | Three.js viewport, walking, editing, scale, GLB and WebXR |
| src/scan.js | Browser frame extraction and stereo matching |
| server.py | Local HTML server, shared position updates and reconstruction endpoint |
| reconstruct.py | PyCOLMAP, optional Open3D filtering and YOLO mask association |
| build.cjs | Single-file browser bundle and third-party notices |
| tests | Depth, browser, cloud packaging and two-user session tests |

## Verification scope

The offline build was exercised in Chrome with the supplied synthetic video, classroom editing, measuring, walking, lighting, region selection and binary glTF export. The depth test checks two ideal planes one metre apart. Python tests cover cloud packaging and in-memory HTTP session handling. Full COLMAP, Open3D, YOLO, live network multiplayer, physical headset use and real phone footage still need device-level testing.

