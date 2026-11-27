from types import SimpleNamespace

import pytest

from app.services import pe_extractor


def test_extract_import_features_maps_known_api_names(monkeypatch):
    pe = SimpleNamespace()
    pe.DIRECTORY_ENTRY_IMPORT = [
        SimpleNamespace(
            imports=[
                SimpleNamespace(name=b"GetProcAddress"),
                SimpleNamespace(name=b"CreateProcessW"),
                SimpleNamespace(name=None),
            ]
        )
    ]

    def parse_data_directories(directories):
        assert directories == [
            pe_extractor.pefile.DIRECTORY_ENTRY["IMAGE_DIRECTORY_ENTRY_IMPORT"]
        ]

    pe.parse_data_directories = parse_data_directories
    monkeypatch.setattr(pe_extractor.pefile, "PE", lambda **kwargs: pe)

    features = pe_extractor.extract_import_features(
        b"MZtest", ["GetProcAddress", "CreateFileW", "CreateProcessW"]
    )

    assert features == {
        "GetProcAddress": 1.0,
        "CreateFileW": 0.0,
        "CreateProcessW": 1.0,
    }


def test_extract_import_features_rejects_non_pe_data():
    with pytest.raises(ValueError, match="not a Windows PE"):
        pe_extractor.extract_import_features(b"not an executable", ["GetProcAddress"])


def test_extract_import_features_rejects_unrecognized_imports(monkeypatch):
    pe = SimpleNamespace(
        DIRECTORY_ENTRY_IMPORT=[
            SimpleNamespace(imports=[SimpleNamespace(name=b"UnknownFunction")])
        ],
        parse_data_directories=lambda directories: None,
    )
    monkeypatch.setattr(pe_extractor.pefile, "PE", lambda **kwargs: pe)

    with pytest.raises(ValueError, match="No imported API features"):
        pe_extractor.extract_import_features(b"MZtest", ["GetProcAddress"])
