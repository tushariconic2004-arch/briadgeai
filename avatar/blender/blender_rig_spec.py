"""Blender & Mixamo-compatible full-body armature and facial rig specification for SignAI.

Run inside Blender (Scripting tab or `blender --background --python create_avatar_blender.py`)
or verify rig node names via `python avatar/blender/blender_rig_spec.py`.
Matches both canonical SignAI node names and Mixamo (`mixamorig*`) animation mappings
consumed by `SignAvatar.tsx`.
"""

CANONICAL_BONES = {
    "torso_and_legs": [
        "Root",
        "Hips",
        "Spine",
        "Spine1",
        "Chest",
        "Neck",
        "Head",
        "Thigh_L",
        "Shin_L",
        "Foot_L",
        "Thigh_R",
        "Shin_R",
        "Foot_R",
    ],
    "facial": [
        "Brow_L",
        "Brow_R",
        "Eyelid_L",
        "Eyelid_R",
        "MouthGroup",
        "Jaw",
        "UpperLip",
        "LowerLip",
        "MouthCorner_L",
        "MouthCorner_R",
    ],
    "right_arm": ["Shoulder_R", "UpperArm_R", "Forearm_R", "Hand_R"],
    "left_arm": ["Shoulder_L", "UpperArm_L", "Forearm_L", "Hand_L"],
    "fingers_per_hand": [
        "Thumb_01", "Thumb_02", "Thumb_03",
        "Index_01", "Index_02", "Index_03",
        "Middle_01", "Middle_02", "Middle_03",
        "Ring_01", "Ring_02", "Ring_03",
        "Pinky_01", "Pinky_02", "Pinky_03",
    ],
}

MIXAMO_BONE_MAP = {
    "mixamorigHips": "Hips",
    "mixamorigSpine": "Spine",
    "mixamorigSpine1": "Spine1",
    "mixamorigSpine2": "Chest",
    "mixamorigNeck": "Neck",
    "mixamorigHead": "Head",
    "mixamorigLeftShoulder": "Shoulder_L",
    "mixamorigLeftArm": "UpperArm_L",
    "mixamorigLeftForeArm": "Forearm_L",
    "mixamorigLeftHand": "Hand_L",
    "mixamorigRightShoulder": "Shoulder_R",
    "mixamorigRightArm": "UpperArm_R",
    "mixamorigRightForeArm": "Forearm_R",
    "mixamorigRightHand": "Hand_R",
    "mixamorigLeftUpLeg": "Thigh_L",
    "mixamorigLeftLeg": "Shin_L",
    "mixamorigLeftFoot": "Foot_L",
    "mixamorigRightUpLeg": "Thigh_R",
    "mixamorigRightLeg": "Shin_R",
    "mixamorigRightFoot": "Foot_R",
    "mixamorigLeftHandThumb1": "Thumb_01_L",
    "mixamorigLeftHandThumb2": "Thumb_02_L",
    "mixamorigLeftHandThumb3": "Thumb_03_L",
    "mixamorigLeftHandIndex1": "Index_01_L",
    "mixamorigLeftHandIndex2": "Index_02_L",
    "mixamorigLeftHandIndex3": "Index_03_L",
    "mixamorigLeftHandMiddle1": "Middle_01_L",
    "mixamorigLeftHandMiddle2": "Middle_02_L",
    "mixamorigLeftHandMiddle3": "Middle_03_L",
    "mixamorigLeftHandRing1": "Ring_01_L",
    "mixamorigLeftHandRing2": "Ring_02_L",
    "mixamorigLeftHandRing3": "Ring_03_L",
    "mixamorigLeftHandPinky1": "Pinky_01_L",
    "mixamorigLeftHandPinky2": "Pinky_02_L",
    "mixamorigLeftHandPinky3": "Pinky_03_L",
    "mixamorigRightHandThumb1": "Thumb_01_R",
    "mixamorigRightHandThumb2": "Thumb_02_R",
    "mixamorigRightHandThumb3": "Thumb_03_R",
    "mixamorigRightHandIndex1": "Index_01_R",
    "mixamorigRightHandIndex2": "Index_02_R",
    "mixamorigRightHandIndex3": "Index_03_R",
    "mixamorigRightHandMiddle1": "Middle_01_R",
    "mixamorigRightHandMiddle2": "Middle_02_R",
    "mixamorigRightHandMiddle3": "Middle_03_R",
    "mixamorigRightHandRing1": "Ring_01_R",
    "mixamorigRightHandRing2": "Ring_02_R",
    "mixamorigRightHandRing3": "Ring_03_R",
    "mixamorigRightHandPinky1": "Pinky_01_R",
    "mixamorigRightHandPinky2": "Pinky_02_R",
    "mixamorigRightHandPinky3": "Pinky_03_R",
}


def list_all_bone_names() -> list[str]:
    names = list(CANONICAL_BONES["torso_and_legs"]) + list(CANONICAL_BONES["facial"])
    names += CANONICAL_BONES["right_arm"] + CANONICAL_BONES["left_arm"]
    for side in ("R", "L"):
        for finger_bone in CANONICAL_BONES["fingers_per_hand"]:
            names.append(f"{finger_bone}_{side}")
    return names


if __name__ == "__main__":
    all_bones = list_all_bone_names()
    print(f"SignAI canonical + Mixamo-mapped rig defines {len(all_bones)} named nodes/bones:")
    for bone in all_bones:
        print(f"  - {bone}")
