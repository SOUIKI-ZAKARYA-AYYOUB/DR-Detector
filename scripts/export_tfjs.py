"""
Export RetinaGuard's trained Keras 3 MobileNetV2 model (model/dr_full_model.keras)
to TensorFlow.js LayersModel format (public/model/model.json + float32 shards)
for 100% on-device browser inference without requiring a Python backend.
"""

from __future__ import annotations

import json
import math
import os
import zipfile
from pathlib import Path

os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"

import keras
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
KERAS_MODEL_PATH = ROOT / "model" / "dr_full_model.keras"
OUT_DIR = ROOT / "public" / "model"
SHARD_SIZE_BYTES = 4 * 1024 * 1024  # 4 MB per shard


def clean_initializer(obj):
    if obj is None:
        return None
    if isinstance(obj, dict):
        cls = obj.get("class_name")
        cfg = obj.get("config", {})
        if cls in ("GlorotUniform", "Zeros", "Ones"):
            return {"class_name": cls, "config": {}}
        return {"class_name": cls, "config": cfg}
    return obj


def convert_inbound_nodes(inbound_nodes):
    if not inbound_nodes:
        return []
    out = []
    for node in inbound_nodes:
        args = node.get("args", [])
        tensors = []
        for arg in args:
            if isinstance(arg, list):
                tensors.extend(arg)
            elif isinstance(arg, dict):
                tensors.append(arg)
        node_refs = []
        for t in tensors:
            hist = t["config"]["keras_history"]
            node_refs.append([hist[0], hist[1], hist[2], {}])
        out.append(node_refs)
    return out


def convert_layer_to_tfjs(layer_dict: dict) -> dict:
    cls = layer_dict["class_name"]
    cfg = dict(layer_dict["config"])
    name = cfg["name"]

    # Flatten Keras 3 DTypePolicy to "float32"
    if isinstance(cfg.get("dtype"), dict):
        cfg["dtype"] = cfg["dtype"].get("config", {}).get("name", "float32")

    # Remove Keras-3-only fields that TFJS LayersModel does not expect
    for drop_key in ("quantization_config", "optional", "synchronized", "groups"):
        cfg.pop(drop_key, None)

    if cls == "InputLayer":
        batch_shape = cfg.pop("batch_shape", [None, 224, 224, 3])
        cfg = {
            "batch_input_shape": batch_shape,
            "dtype": "float32",
            "sparse": False,
            "name": name,
        }
    elif cls == "BatchNormalization":
        if cfg.get("axis") == -1:
            cfg["axis"] = [3]
        for init_key in (
            "beta_initializer",
            "gamma_initializer",
            "moving_mean_initializer",
            "moving_variance_initializer",
        ):
            if init_key in cfg:
                cfg[init_key] = clean_initializer(cfg[init_key])
    elif cls in ("Conv2D", "DepthwiseConv2D", "Dense"):
        for init_key in ("kernel_initializer", "depthwise_initializer", "bias_initializer"):
            if init_key in cfg:
                cfg[init_key] = clean_initializer(cfg[init_key])

    return {
        "name": name,
        "class_name": cls,
        "config": cfg,
        "inbound_nodes": convert_inbound_nodes(layer_dict.get("inbound_nodes", [])),
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for old in OUT_DIR.glob("*"):
        old.unlink()

    with zipfile.ZipFile(KERAS_MODEL_PATH) as zf:
        raw_cfg = json.loads(zf.read("config.json").decode("utf-8"))

    seq_layers = raw_cfg["config"]["layers"]
    mnet_dict = next(l for l in seq_layers if l["config"]["name"] == "mobilenetv2_1.00_224")
    gap_dict = next(l for l in seq_layers if l["class_name"] == "GlobalAveragePooling2D")
    dense_dict = next(l for l in seq_layers if l["class_name"] == "Dense")

    # Build flat Functional topology: MobileNetV2 layers -> GlobalAveragePooling2D -> Dense(5)
    tfjs_layers = [convert_layer_to_tfjs(l) for l in mnet_dict["config"]["layers"]]
    last_mnet_layer = tfjs_layers[-1]["name"]  # out_relu

    gap_tfjs = convert_layer_to_tfjs(gap_dict)
    gap_tfjs["inbound_nodes"] = [[[last_mnet_layer, 0, 0, {}]]]
    tfjs_layers.append(gap_tfjs)

    dense_tfjs = convert_layer_to_tfjs(dense_dict)
    dense_tfjs["inbound_nodes"] = [[[gap_tfjs["name"], 0, 0, {}]]]
    tfjs_layers.append(dense_tfjs)

    input_layer_name = tfjs_layers[0]["name"]
    output_layer_name = dense_tfjs["name"]

    model_topology = {
        "keras_version": "2.15.0",
        "backend": "tensorflow",
        "model_config": {
            "class_name": "Functional",
            "config": {
                "name": "retinaguard_mobilenetv2",
                "layers": tfjs_layers,
                "input_layers": [[input_layer_name, 0, 0]],
                "output_layers": [[output_layer_name, 0, 0]],
            },
        },
    }

    # Extract exact trained float32 weights from Keras 3 model
    model = keras.models.load_model(KERAS_MODEL_PATH, compile=False)
    mnet_model = model.get_layer("mobilenetv2_1.00_224")
    dense_layer = model.get_layer(output_layer_name)

    all_layers = list(mnet_model.layers) + [dense_layer]
    weight_specs = []
    weight_buffers = []

    for layer in all_layers:
        for w in layer.weights:
            short_name = w.name.split("/")[-1].split(":")[0]
            # Keras 3 names DepthwiseConv2D kernel as "kernel", TFJS expects "depthwise_kernel"
            if layer.__class__.__name__ == "DepthwiseConv2D" and short_name == "kernel":
                short_name = "depthwise_kernel"
            tfjs_weight_name = f"{layer.name}/{short_name}"
            arr = np.ascontiguousarray(w.numpy().astype("<f4"))
            weight_specs.append(
                {
                    "name": tfjs_weight_name,
                    "shape": list(arr.shape),
                    "dtype": "float32",
                }
            )
            weight_buffers.append(arr.tobytes())

    combined = b"".join(weight_buffers)
    num_shards = max(1, math.ceil(len(combined) / SHARD_SIZE_BYTES))
    shard_paths = []
    for idx in range(num_shards):
        start = idx * SHARD_SIZE_BYTES
        end = min(len(combined), start + SHARD_SIZE_BYTES)
        shard_name = f"group1-shard{idx + 1}of{num_shards}.bin"
        (OUT_DIR / shard_name).write_bytes(combined[start:end])
        shard_paths.append(shard_name)

    model_json = {
        "format": "layers-model",
        "generatedBy": "RetinaGuard Keras3-to-TFJS exporter",
        "convertedBy": "scripts/export_tfjs.py",
        "modelTopology": model_topology,
        "weightsManifest": [
            {
                "paths": shard_paths,
                "weights": weight_specs,
            }
        ],
    }

    (OUT_DIR / "model.json").write_text(json.dumps(model_json), encoding="utf-8")
    print(
        f"Exported {len(tfjs_layers)} layers and {len(weight_specs)} weight tensors "
        f"({len(combined) / (1024 * 1024):.2f} MB across {num_shards} shards) to {OUT_DIR}"
    )


if __name__ == "__main__":
    main()
