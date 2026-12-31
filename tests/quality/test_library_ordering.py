"""The ordering review must contain complete, native-size paired evidence."""
from hashlib import sha256
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("ordering_capture", ROOT / "scripts/quality/library_ordering.py")
capture = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(capture)


class CaptureEvidenceTests(unittest.TestCase):
    def prepare(self, root):
        rows = []
        for surface in (*capture.LIBRARIES, *capture.CONSUMERS):
            for size, width, height in capture.SIZES:
                for theme in ("light", "dark"):
                    name = f"{surface}-{size}-{theme}.png"
                    data = b"\x89PNG\r\n\x1a\n" + b"\0\0\0\rIHDR" + width.to_bytes(4, "big") + height.to_bytes(4, "big")
                    (root / name).write_bytes(data)
                    rows.append({"library": surface, "size": size, "theme": theme,
                                 "width": width, "height": height, "file": name, "sha256": sha256(data).hexdigest()})
                    if size == "mobile-landscape":
                        rows[-1].update({"framing": {"targetTop": 116, "stickyHeaderClearance": 116},
                                         "detailViewport": {"width": 844, "height": 900}})
        (root / "manifest.json").write_text(json.dumps({"captures": rows}), encoding="utf8")
        (root / "selectors-manifest.json").write_text('{"captures": []}', encoding="utf8")
        containers = []
        for theme in ("light", "dark"):
            name = f"container-active-setup-desktop-{theme}.png"
            data = b"\x89PNG\r\n\x1a\n" + b"\0\0\0\rIHDR" + (1440).to_bytes(4, "big") + (900).to_bytes(4, "big")
            (root / name).write_bytes(data)
            containers.append({"library": "container-active-setup", "size": "desktop", "theme": theme,
                               "width": 1440, "height": 900, "file": name, "sha256": sha256(data).hexdigest()})
        (root / "containers-manifest.json").write_text(json.dumps({"captures": containers}), encoding="utf8")
        return rows

    def test_complete_matrix_includes_all_libraries_and_consumers(self):
        with tempfile.TemporaryDirectory() as directory:
            rows = self.prepare(Path(directory))
            self.assertEqual(len(capture.validate_captures(directory)), 170)
            self.assertEqual(len(rows), 168)

    def test_missing_narrow_dashboard_pair_blocks_evidence_acceptance(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            self.prepare(root)
            (root / "containers-manifest.json").unlink()
            with self.assertRaisesRegex(ValueError, "dashboard-card.*missing"):
                capture.validate_captures(root)

    def test_landscape_heading_occlusion_or_unlabelled_detail_blocks_acceptance(self):
        for defect in ("header", "detail"):
            with self.subTest(defect=defect), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                rows = self.prepare(root)
                landscape = next(row for row in rows if row["size"] == "mobile-landscape")
                if defect == "header":
                    landscape["framing"]["targetTop"] = 20
                else:
                    landscape["detailViewport"]["height"] = 390
                (root / "manifest.json").write_text(json.dumps({"captures": rows}), encoding="utf8")
                with self.assertRaisesRegex(ValueError, "Landscape"):
                    capture.validate_captures(root)

    def test_missing_or_duplicate_capture_blocks_evidence_acceptance(self):
        for duplicate in (False, True):
            with self.subTest(duplicate=duplicate), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                rows = self.prepare(root)
                rows = rows + rows[:1] if duplicate else rows[1:]
                (root / "manifest.json").write_text(json.dumps({"captures": rows}), encoding="utf8")
                with self.assertRaisesRegex(ValueError, "incomplete|duplicate"):
                    capture.validate_captures(root)

    def test_tall_synthetic_viewport_or_changed_png_is_rejected(self):
        for kind in ("viewport", "hash"):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                rows = self.prepare(root)
                target = root / rows[0]["file"]
                data = target.read_bytes()
                target.write_bytes(data[:20] + (2000).to_bytes(4, "big") if kind == "viewport" else data + b"changed")
                with self.assertRaisesRegex(ValueError, "native viewport|hash"):
                    capture.validate_captures(root)

    def test_gallery_includes_every_selector_without_broken_pending_images(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            capture.gallery(root)
            html = (root / "index.html").read_text(encoding="utf8")
            for surface in (*capture.LIBRARIES, *capture.CONSUMERS):
                self.assertIn(f'data-view="{surface}"', html)
            self.assertNotIn('<img ', html)
            self.assertIn('Capture pending', html)
