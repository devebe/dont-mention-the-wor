import io
import json
import urllib.error

import pytest

from chat_index import cli
from chat_index.cloudflare import Client, CloudflareError, settings
from chat_index.passages import Passage, citation, passage_text, passages, vector_id

NODES = [
    {"id": "wor", "label": "Law", "title": "Wet op de ondernemingsraden"},
    {"id": "wor:art:27", "label": "Article", "number": "27", "text": "1. De ondernemer behoeft de instemming ..."},
    {"id": "wor:art:27:lid:1:onder:b", "label": "Item", "letter": "b", "text": "een regeling op het gebied van de werk- en rusttijden;"},
    {"id": "wor:art:4", "label": "Article", "number": "4", "repealed": True, "text": ""},
    {"id": "term:ondernemer", "label": "Term", "term": "ondernemer", "definition": "degene die een onderneming in stand houdt"},
    {"id": "ecli:ECLI:NL:RBMNE:2024:1726", "label": "Ruling", "court": "Rechtbank Midden-Nederland",
     "decision_date": "2024-04-17", "summary": "Maandrooster niet instemmingsplichtig."},
    {"id": "ecli:ECLI:NL:RBMNE:2015:1348", "label": "Ruling", "stub": True},
    {"id": "party:x:1", "label": "Party", "name": "X B.V."},
]


@pytest.mark.parametrize("node_id, expected", [
    ("wor:art:27", "artikel 27 WOR"),
    ("wor:art:27:lid:1:onder:b", "artikel 27 lid 1 onder b WOR"),
    ("wor:art:1:lid:1:onder:a:1", "artikel 1 lid 1 onder a 1° WOR"),
    ("wor:h:IVA", "hoofdstuk IVA WOR"),
    ("ecli:ECLI:NL:HR:2023:1514", "ECLI:NL:HR:2023:1514"),
])
def test_citation(node_id, expected):
    assert citation({"id": node_id}) == expected


def test_ruling_passage_citation_and_text():
    node = {"id": "ecli:ECLI:NL:HR:2023:1514:p:7", "label": "RulingPassage", "numbers": ["3.4", "3.6"],
            "section": "reasoning", "court": "Hoge Raad", "decision_date": "2023-10-27", "text": "3.4 De Hoge Raad ..."}
    assert citation(node) == "ECLI:NL:HR:2023:1514, r.o. 3.4–3.6"
    assert passage_text(node) == "Uitspraak Hoge Raad, 2023-10-27, ECLI:NL:HR:2023:1514, r.o. 3.4–3.6 (beoordeling): 3.4 De Hoge Raad ..."


def test_passages_skip_structure_stubs_and_repealed():
    got = {p.node_id: p for p in passages(NODES)}
    assert set(got) == {"wor:art:27", "wor:art:27:lid:1:onder:b", "term:ondernemer", "ecli:ECLI:NL:RBMNE:2024:1726"}
    assert got["wor:art:27:lid:1:onder:b"].text.startswith("artikel 27 lid 1 onder b WOR: een regeling")
    assert got["ecli:ECLI:NL:RBMNE:2024:1726"].text == (
        "Uitspraak Rechtbank Midden-Nederland, 2024-04-17, ECLI:NL:RBMNE:2024:1726: Maandrooster niet instemmingsplichtig.")
    assert got["term:ondernemer"].metadata() == {"node_id": "term:ondernemer", "label": "Term"}


def test_long_ids_are_hashed_within_the_vectorize_limit():
    long_id = "wor:art:27:lid:1:onder:b:" + "x" * 60
    assert len(vector_id(long_id).encode()) <= 64
    assert vector_id("wor:art:27") == "wor:art:27"


def test_interpretation_nodes_use_their_text():
    assert passage_text({"id": "lq:1", "label": "LegalQuestion", "text": "Is een maandrooster instemmingsplichtig?"}) == (
        "Is een maandrooster instemmingsplichtig?")


class FakeClient:
    def __init__(self, dims=4):
        self.embedded, self.upserted, self.deleted, self.dims = [], [], [], dims

    def embed(self, model, texts):
        self.embedded.extend(texts)
        return [[0.1] * self.dims for _ in texts]

    def upsert(self, index, vectors):
        self.upserted.extend(vectors)

    def delete(self, index, ids):
        self.deleted.extend(ids)


def test_push_only_embeds_changes_and_deletes_vanished(tmp_path):
    manifest = tmp_path / "manifest.json"
    current = passages(NODES)
    first = FakeClient()
    assert cli.push(first, "wor-chat", current, manifest)["embed"] == 4
    assert {v["id"] for v in first.upserted} == {p.vector_id for p in current}
    assert all("_fingerprint" not in v for v in first.upserted)

    # one text changes, one node disappears
    changed = [Passage(p.vector_id, p.node_id, p.label, p.text + " (gewijzigd)") if p.node_id == "wor:art:27" else p
               for p in current if p.node_id != "term:ondernemer"]
    second = FakeClient()
    counts = cli.push(second, "wor-chat", changed, manifest)
    assert counts == {"passages": 3, "embed": 1, "delete": 1}
    assert second.deleted == ["term:ondernemer"]
    saved = json.loads(manifest.read_text())
    assert set(saved["vectors"]) == {p.vector_id for p in changed} and saved["dimensions"] == 4

    # nothing changed: nothing to do; --all re-embeds everything; a dry run touches nothing
    assert cli.push(FakeClient(), "wor-chat", changed, manifest)["embed"] == 0
    assert cli.push(FakeClient(), "wor-chat", changed, manifest, dry_run=True, everything=True)["embed"] == 3


def test_push_refuses_a_dimension_change(tmp_path):
    manifest = tmp_path / "manifest.json"
    current = passages(NODES)
    cli.push(FakeClient(dims=4), "wor-chat", current, manifest)
    with pytest.raises(CloudflareError, match="dimensions"):
        cli.push(FakeClient(dims=8), "wor-chat", current, manifest, everything=True)


def test_settings_require_account_and_token(tmp_path):
    with pytest.raises(CloudflareError, match="CLOUDFLARE_ACCOUNT_ID"):
        settings(environ={}, env_file=tmp_path / "missing")
    env = tmp_path / ".env"
    env.write_text("CLOUDFLARE_ACCOUNT_ID=acc\nCLOUDFLARE_API_TOKEN=tok\n")
    assert settings(environ={}, env_file=env)["VECTORIZE_INDEX"] == "wor-chat"


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def test_client_calls_the_documented_endpoints_and_retries():
    requests = []
    answers = [
        urllib.error.HTTPError("u", 429, "busy", {}, io.BytesIO(b"")),
        FakeResponse(json.dumps({"success": True, "result": {"data": [[1.0, 2.0]], "shape": [1, 2]}}).encode()),
        FakeResponse(json.dumps({"success": True, "result": {"mutationId": "m1"}}).encode()),
        FakeResponse(json.dumps({"success": True, "result": {"mutationId": "m2"}}).encode()),
    ]

    def opener(request):
        requests.append(request)
        answer = answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer

    client = Client("acc", "tok", opener=opener, sleep=lambda s: None)
    assert client.embed("@cf/baai/bge-m3", ["a"]) == [[1.0, 2.0]]
    assert client.upsert("wor-chat", [{"id": "x", "values": [1.0, 2.0]}]) == "m1"
    assert client.delete("wor-chat", ["x"]) == "m2"
    urls = [r.full_url for r in requests]
    base = "https://api.cloudflare.com/client/v4/accounts/acc"
    assert urls == [f"{base}/ai/run/@cf/baai/bge-m3"] * 2 + [
        f"{base}/vectorize/v2/indexes/wor-chat/upsert", f"{base}/vectorize/v2/indexes/wor-chat/delete_by_ids"]
    assert requests[2].get_header("Content-type") == "application/x-ndjson"
    assert requests[0].get_header("Authorization") == "Bearer tok"


def test_client_reports_api_errors():
    def opener(request):
        return FakeResponse(json.dumps({"success": False, "errors": [{"message": "bad"}]}).encode())

    with pytest.raises(CloudflareError, match="bad"):
        Client("acc", "tok", opener=opener).embed("m", ["a"])
