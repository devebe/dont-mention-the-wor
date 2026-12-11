import pytest

from wor_graph import neo4j_load


class FakeDriver:
    def __init__(self):
        self.queries = []
        self.nodes = 0
        self.edges = 0
        self.wipes = 0

    def execute_query(self, query, params=None, database_=None):
        self.queries.append((query, params or {}))
        if "DETACH DELETE" in query:
            self.wipes += 1
            return [{"deleted": 5 if self.wipes == 1 else 0}], None, None
        if "CREATE (n:Node" in query:
            self.nodes += len(params["rows"])
        if "CREATE (a)-[r" in query:
            self.edges += len(params["rows"])
        if "count(n) AS nodes" in query:
            return [{"nodes": self.nodes}], None, None
        if "count(r) AS edges" in query:
            return [{"edges": self.edges}], None, None
        return [], None, None


NODES = [{"id": "wor:art:1", "label": "Article", "number": "1", "missing": None},
         {"id": "ecli:X", "label": "Ruling", "procedures": ["Cassatie", None]}]
EDGES = [{"type": "CITES_PROVISION", "from": "ecli:X", "to": "wor:art:1", "layer": "pattern", "outcome": None}]


def test_load_wipes_then_creates_and_verifies():
    driver = FakeDriver()
    counts = neo4j_load.load(driver, NODES, EDGES, {"law_version": "v", "nodes": {"x": 1}})
    assert counts == {"nodes": 2, "relationships": 1}
    texts = [q for q, _ in driver.queries]
    assert texts[0].startswith("CREATE CONSTRAINT")
    assert driver.wipes == 2  # deletes until nothing is left
    node_rows = [p["rows"] for q, p in driver.queries if "CREATE (n:Node:`Ruling`)" in q][0]
    assert node_rows[0]["props"] == {"id": "ecli:X", "procedures": ["Cassatie"]}  # nulls dropped
    meta = [p["meta"] for q, p in driver.queries if "GraphBuild" in q][0]
    assert meta == {"law_version": "v"}  # only simple values


def test_refuses_unknown_labels():
    with pytest.raises(ValueError, match="unknown label"):
        neo4j_load.load(FakeDriver(), [{"id": "x", "label": "Robert'); DROP"}], [], {})


def test_connection_settings_from_env_file(tmp_path):
    env = tmp_path / ".env"
    env.write_text("# Aura\nNEO4J_URI=neo4j+s://abc.databases.neo4j.io\nNEO4J_USERNAME=u\nNEO4J_PASSWORD=p\n")
    settings = neo4j_load.connection_settings(environ={"NEO4J_USERNAME": "from-env"}, env_file=env)
    assert settings["NEO4J_URI"].startswith("neo4j+s://")
    assert settings["NEO4J_USERNAME"] == "from-env"  # real environment wins


def test_missing_settings_are_reported(tmp_path):
    with pytest.raises(neo4j_load.ConfigError, match="NEO4J_PASSWORD"):
        neo4j_load.connection_settings(environ={"NEO4J_URI": "x", "NEO4J_USERNAME": "y"},
                                       env_file=tmp_path / "none")
