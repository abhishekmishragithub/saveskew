"""Generate independent before/after observations with the Python Protobuf runtime.
Run from repo root. Writes one deterministic JSON file, with no SaveSkew imports.
"""
import json
from pathlib import Path

from google.protobuf import __version__, descriptor_pb2, descriptor_pool, json_format, message_factory

if __version__ != "6.33.5":
    raise RuntimeError("Use protobuf==6.33.5 for a reproducible run")


def schema(version):
    # One field per version in v1. v2 adds three independent optional values.
    file = descriptor_pb2.FileDescriptorProto(name="mix.proto", syntax="proto3")
    message = file.message_type.add(name="Episode")
    for number, name in enumerate(["title", "transcript", "language", "rights"][:1 if version == 1 else 4], 1):
        message.field.add(name=name, number=number, type=descriptor_pb2.FieldDescriptorProto.TYPE_STRING,
                          label=descriptor_pb2.FieldDescriptorProto.LABEL_OPTIONAL)
    pool = descriptor_pool.DescriptorPool()
    pool.Add(file)
    return message_factory.GetMessageClass(pool.FindMessageTypeByName("Episode"))


old, current = schema(1), schema(2)
extras = {"transcript": "All aboard.", "language": "en", "rights": "Studio use only"}
cases = []
for mask in range(8):
    extra = {key: value for bit, (key, value) in enumerate(extras.items()) if mask & (1 << bit)}
    source = current(title="Draft", **extra)
    wire = source.SerializeToString()
    client = old.FromString(wire)
    client.title = "Final"
    # Same old client and same rename. Only the serialization path changes.
    for route in ("binary", "json"):
        if route == "binary":
            reopened = current.FromString(client.SerializeToString())
        else:
            reopened = json_format.Parse(json_format.MessageToJson(client), current())
        cases.append(dict(mask=mask, route=route, before=json_format.MessageToDict(source),
                          after=json_format.MessageToDict(reopened)))

output = Path(__file__).with_name("observations.json")
output.write_text(json.dumps(cases, indent=2, sort_keys=True) + "\n", encoding="utf8")
print(f"protobuf {__version__} wrote {len(cases)} observations")
