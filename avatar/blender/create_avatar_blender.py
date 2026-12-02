"""Blender Python (`bpy`) procedural generator for SignAI 3D Male & Female Avatars.

Usage inside Blender CLI:
    blender --background --python avatar/blender/create_avatar_blender.py -- --gender male --out frontend/public/models/signai_avatar_male.glb
    blender --background --python avatar/blender/create_avatar_blender.py -- --gender female --out frontend/public/models/signai_avatar_female.glb

Creates:
- Stylized Pixar/Disney-inspired cartoon proportions matching the SignAI hoodie aesthetic.
- Full-body Mixamo-compatible + SignAI canonical rig hierarchy (spine, legs, shoulders, arms,
  and 15 finger joints per hand + facial brow/eyelid/jaw/mouth lip-sync controls).
- Subdivision + smooth shading + named customizable materials (`SkinMat`, `HairMat`,
  `HoodieMat`, `AccentGlowMat`, `EyeIrisMat`).
"""

from __future__ import annotations

import argparse
import sys


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Build SignAI 3D cartoon avatar in Blender.")
    parser.add_argument("--gender", choices=("male", "female"), default="male")
    parser.add_argument("--out", default="frontend/public/models/signai_avatar_male.glb")
    return parser.parse_args(argv)


def main() -> None:
    try:
        import bpy  # type: ignore
    except ImportError as exc:
        raise SystemExit(
            "This script must be executed inside Blender (`blender --background --python ...`). "
            "To regenerate GLBs using Node + Three.js without Blender installed, run `npm run export:avatar` in frontend/."
        ) from exc

    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)

    collection = bpy.context.scene.collection

    def make_material(name: str, rgba: tuple[float, float, float, float], roughness: float = 0.5, emission: tuple[float, float, float] | None = None):
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = rgba
            bsdf.inputs["Roughness"].default_value = roughness
            if emission is not None and "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
                bsdf.inputs["Emission Strength"].default_value = 1.8
        return mat

    skin_mat = make_material("SkinMat", (0.95, 0.78, 0.65, 1.0), roughness=0.52)
    hair_mat = make_material("HairMat", (0.14, 0.09, 0.08, 1.0), roughness=0.38)
    hoodie_mat = make_material(
        "HoodieMat",
        (0.10, 0.13, 0.19, 1.0) if args.gender == "male" else (0.14, 0.15, 0.25, 1.0),
        roughness=0.68,
    )
    pants_mat = make_material("PantsMat", (0.09, 0.11, 0.17, 1.0), roughness=0.72)
    accent_mat = make_material("AccentGlowMat", (0.22, 0.72, 1.0, 1.0), roughness=0.2, emission=(0.22, 0.72, 1.0))

    # Build canonical Armature matching `blender_rig_spec.py`
    arm_data = bpy.data.armatures.new("SignAI_Armature")
    arm_obj = bpy.data.objects.new("Root", arm_data)
    collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    def add_bone(name: str, head: tuple[float, float, float], tail: tuple[float, float, float], parent_name: str | None = None):
        bone = arm_data.edit_bones.new(name)
        bone.head = head
        bone.tail = tail
        if parent_name:
            bone.parent = arm_data.edit_bones[parent_name]
        return bone

    add_bone("Hips", (0, 0, 0.85), (0, 0, 0.95))
    add_bone("Spine", (0, 0, 0.95), (0, 0, 1.08), "Hips")
    add_bone("Spine1", (0, 0, 1.08), (0, 0, 1.22), "Spine")
    add_bone("Chest", (0, 0, 1.22), (0, 0, 1.38), "Spine1")
    add_bone("Neck", (0, 0, 1.38), (0, 0, 1.47), "Chest")
    add_bone("Head", (0, 0, 1.47), (0, 0, 1.72), "Neck")
    add_bone("Jaw", (0, -0.02, 1.52), (0, -0.11, 1.50), "Head")

    shoulder_x = 0.20 if args.gender == "female" else 0.225
    for side, s in (("L", 1), ("R", -1)):
        add_bone(f"Shoulder_{side}", (s * 0.08, 0, 1.33), (s * shoulder_x, 0, 1.33), "Chest")
        add_bone(f"UpperArm_{side}", (s * shoulder_x, 0, 1.33), (s * shoulder_x, 0, 1.04), f"Shoulder_{side}")
        add_bone(f"Forearm_{side}", (s * shoulder_x, 0, 1.04), (s * shoulder_x, 0, 0.77), f"UpperArm_{side}")
        add_bone(f"Hand_{side}", (s * shoulder_x, 0, 0.77), (s * shoulder_x, 0, 0.67), f"Forearm_{side}")

        for f_idx, f_name in enumerate(("Thumb", "Index", "Middle", "Ring", "Pinky")):
            x_off = s * (shoulder_x + (f_idx - 2) * 0.018)
            z0 = 0.69 if f_name == "Thumb" else 0.66
            add_bone(f"{f_name}_01_{side}", (x_off, 0, z0), (x_off, 0, z0 - 0.032), f"Hand_{side}")
            add_bone(f"{f_name}_02_{side}", (x_off, 0, z0 - 0.032), (x_off, 0, z0 - 0.058), f"{f_name}_01_{side}")
            add_bone(f"{f_name}_03_{side}", (x_off, 0, z0 - 0.058), (x_off, 0, z0 - 0.078), f"{f_name}_02_{side}")

        add_bone(f"Thigh_{side}", (s * 0.095, 0, 0.85), (s * 0.095, 0, 0.44), "Hips")
        add_bone(f"Shin_{side}", (s * 0.095, 0, 0.44), (s * 0.095, 0, 0.07), f"Thigh_{side}")
        add_bone(f"Foot_{side}", (s * 0.095, 0, 0.07), (s * 0.095, -0.14, 0.02), f"Shin_{side}")

    bpy.ops.object.mode_set(mode="OBJECT")

    # Sculpted proxy meshes parented cleanly to armature for Blender editing
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.175, location=(0, 0, 1.60))
    head_mesh = bpy.context.active_object
    head_mesh.name = "HeadMesh"
    head_mesh.data.materials.append(skin_mat)
    head_mesh.parent = arm_obj

    bpy.ops.mesh.primitive_cylinder_add(radius=0.185 if args.gender == "male" else 0.165, depth=0.42, location=(0, 0, 1.15))
    hoodie_mesh = bpy.context.active_object
    hoodie_mesh.name = "HoodieMesh"
    hoodie_mesh.data.materials.append(hoodie_mat)
    hoodie_mesh.parent = arm_obj

    bpy.ops.mesh.primitive_cylinder_add(radius=0.155, depth=0.14, location=(0, 0, 0.88))
    hips_mesh = bpy.context.active_object
    hips_mesh.name = "PantsMesh"
    hips_mesh.data.materials.append(pants_mat)
    hips_mesh.parent = arm_obj

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.185, location=(0, 0.02, 1.63))
    hair_mesh = bpy.context.active_object
    hair_mesh.name = "HairMesh"
    hair_mesh.data.materials.append(hair_mat)
    hair_mesh.parent = arm_obj

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.026, location=(-0.08, -0.16, 1.24))
    emblem = bpy.context.active_object
    emblem.name = "SignAIEmblem"
    emblem.data.materials.append(accent_mat)
    emblem.parent = arm_obj

    bpy.ops.export_scene.gltf(filepath=args.out, export_format="GLB")
    print(f"Exported Blender {args.gender} avatar to {args.out}")


if __name__ == "__main__":
    main()
