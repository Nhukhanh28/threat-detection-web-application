import struct

import pefile


def extract_import_features(data: bytes, columns: list[str]) -> dict[str, float]:
    """Map a Windows PE import table to the binary API-import features used by the model."""
    if not data.startswith(b"MZ"):
        raise ValueError("The uploaded file is not a Windows PE executable.")

    try:
        pe = pefile.PE(data=data, fast_load=True)
        pe.parse_data_directories(
            directories=[pefile.DIRECTORY_ENTRY["IMAGE_DIRECTORY_ENTRY_IMPORT"]]
        )
    except (pefile.PEFormatError, struct.error, IndexError, ValueError) as e:
        raise ValueError("The uploaded file is not a valid or supported Windows PE executable.") from e

    imported_names = set()
    for descriptor in getattr(pe, "DIRECTORY_ENTRY_IMPORT", []):
        for imported in descriptor.imports:
            if imported.name:
                try:
                    imported_names.add(imported.name.decode("ascii"))
                except UnicodeDecodeError:
                    continue

    features = {column: float(column in imported_names) for column in columns}
    if not any(features.values()):
        raise ValueError("No imported API features used by this model were found in the executable.")
    return features
